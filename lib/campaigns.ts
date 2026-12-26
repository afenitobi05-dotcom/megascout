import { getDb, nowIso, parseJson } from './db';
import { newId, unsubscribeToken } from './crypto';
import { ApiError } from './auth';
import {
  accountHasCapacity,
  ensureUsageFresh,
  getAccountRow,
  listAccountRows,
  recordAccountSend,
  requireAccountRow,
  type AccountRow,
} from './accounts';
import { sendMailWithAccount, type MailAttachment } from './mailer';
import { sanitizeEmailHtml } from './inbox';
import { escapeHtml, htmlToText, normalizeEmail, renderTemplate, templateVars } from './shared';
import { logEvent } from './log';
import { notify } from './notifications';
import type {
  CampaignDetail,
  CampaignRecipientDTO,
  CampaignSummary,
  SessionUser,
} from './types';

export type CampaignRow = {
  id: string;
  user_id: string;
  name: string;
  subject: string;
  body_html: string;
  status: string;
  list_id: string | null;
  account_ids: string;
  sending_mode: string;
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  bounced_count: number;
  reply_count: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  consent_confirmed: number;
  list_name?: string | null;
};

export function accountEmailMap(userId: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of listAccountRows(userId)) map.set(row.id, row.email);
  return map;
}

export function toCampaignSummary(row: CampaignRow, emails: Map<string, string>): CampaignSummary {
  const accountIds = parseJson<string[]>(row.account_ids, []);
  return {
    id: row.id,
    name: row.name,
    subject: row.subject,
    status: row.status,
    listId: row.list_id,
    listName: row.list_name || null,
    accountIds,
    accountEmails: accountIds.map((id) => emails.get(id) || 'Disconnected account'),
    sendingMode: row.sending_mode,
    totalRecipients: row.total_recipients,
    sentCount: row.sent_count,
    failedCount: row.failed_count,
    bouncedCount: row.bounced_count,
    replyCount: row.reply_count,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getCampaignRow(userId: string, campaignId: string): CampaignRow | undefined {
  return getDb()
    .prepare(
      `SELECT c.*, rl.name AS list_name FROM campaigns c
       LEFT JOIN recipient_lists rl ON rl.id = c.list_id
       WHERE c.id = ? AND c.user_id = ?`,
    )
    .get(campaignId, userId) as CampaignRow | undefined;
}

export function requireCampaignRow(userId: string, campaignId: string): CampaignRow {
  const row = getCampaignRow(userId, campaignId);
  if (!row) throw new ApiError(404, 'Campaign not found.');
  return row;
}

export function listCampaignSummaries(userId: string, limit?: number): CampaignSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*, rl.name AS list_name FROM campaigns c
       LEFT JOIN recipient_lists rl ON rl.id = c.list_id
       WHERE c.user_id = ? ORDER BY c.updated_at DESC ${limit ? 'LIMIT ' + Number(limit) : ''}`,
    )
    .all(userId) as CampaignRow[];
  const emails = accountEmailMap(userId);
  return rows.map((row) => toCampaignSummary(row, emails));
}

export function getCampaignDetail(userId: string, campaignId: string): CampaignDetail {
  const db = getDb();
  const row = requireCampaignRow(userId, campaignId);
  const emails = accountEmailMap(userId);
  const summary = toCampaignSummary(row, emails);
  const recipientRows = db
    .prepare(
      `SELECT cr.id, cr.email, cr.first_name, cr.last_name, cr.status, cr.account_id, cr.error, cr.sent_at,
              a.email AS account_email
       FROM campaign_recipients cr
       LEFT JOIN accounts a ON a.id = cr.account_id
       WHERE cr.campaign_id = ? ORDER BY cr.created_at ASC, cr.rowid ASC`,
    )
    .all(campaignId) as {
    id: string;
    email: string;
    first_name: string;
    last_name: string;
    status: string;
    account_id: string | null;
    error: string | null;
    sent_at: string | null;
    account_email: string | null;
  }[];
  const recipients: CampaignRecipientDTO[] = recipientRows.map((r) => ({
    id: r.id,
    email: r.email,
    firstName: r.first_name,
    lastName: r.last_name,
    status: r.status,
    accountId: r.account_id,
    accountEmail: r.account_email || (r.account_id ? emails.get(r.account_id) || null : null),
    error: r.error,
    sentAt: r.sent_at,
  }));
  const attachments = (
    db
      .prepare('SELECT id, name, mime_type, size, content_base64 FROM campaign_attachments WHERE campaign_id = ? ORDER BY created_at ASC')
      .all(campaignId) as { id: string; name: string; mime_type: string; size: number; content_base64: string }[]
  ).map((a) => ({ id: a.id, name: a.name, mimeType: a.mime_type, size: a.size, contentBase64: a.content_base64 }));

  return {
    ...summary,
    bodyHtml: row.body_html,
    consentConfirmed: Boolean(row.consent_confirmed),
    recipients,
    attachments,
  };
}

export function signatureBlock(signature: string): string {
  const trimmed = (signature || '').trim();
  if (!trimmed) return '';
  return `<div style="margin-top:20px;color:#334155;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">${escapeHtml(trimmed).replace(/\n/g, '<br />')}</div>`;
}

export function loadAttachmentsForCampaign(campaignId: string): MailAttachment[] {
  const rows = getDb()
    .prepare('SELECT name, mime_type, content_base64 FROM campaign_attachments WHERE campaign_id = ? ORDER BY created_at ASC')
    .all(campaignId) as { name: string; mime_type: string; content_base64: string }[];
  return rows.map((row) => ({ name: row.name, mimeType: row.mime_type, contentBase64: row.content_base64 }));
}

export function buildCampaignEmailHtml(
  row: CampaignRow,
  recipient: { email: string; first_name: string; last_name: string; company?: string },
  senderName: string,
): string {
  const vars = templateVars(recipient);
  let html = renderTemplate(row.body_html, vars);
  const token = unsubscribeToken(row.user_id, normalizeEmail(recipient.email));
  const url = `${(process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '')}/unsubscribe?token=${encodeURIComponent(token)}`;
  const footer = `<div style="margin-top:28px;padding-top:16px;border-top:1px solid #e2e8f0;color:#64748b;font-family:Arial,sans-serif;font-size:12px;line-height:1.6"><p style="margin:0 0 6px">You are receiving this email because you gave ${escapeHtml(senderName)} permission to contact you.</p><p style="margin:0"><a href="${escapeHtml(url)}" style="color:#4f46e5">Unsubscribe</a></p></div>`;
  html += footer;
  return html;
}

export function queueCampaign(userId: string, campaignId: string): { queued: number; skipped: number } {
  const db = getDb();
  const campaign = requireCampaignRow(userId, campaignId);
  if (campaign.status !== 'draft') throw new ApiError(409, 'Only draft campaigns can be sent.');
  if (!campaign.list_id) throw new ApiError(400, 'Select a saved recipient list before sending.');
  if (!campaign.subject.trim()) throw new ApiError(400, 'Add a subject before sending.');
  if (htmlToText(campaign.body_html).length < 5) throw new ApiError(400, 'Write a message before sending.');
  if (!campaign.consent_confirmed) {
    throw new ApiError(400, 'Confirm that recipients gave permission or that you have a lawful basis to email them.');
  }

  const accountIds = Array.from(new Set(parseJson<string[]>(campaign.account_ids, [])));
  if (accountIds.length === 0) throw new ApiError(400, 'Select at least one connected sending account.');
  const accounts = accountIds.map((id) => getAccountRow(userId, id)).filter(Boolean) as AccountRow[];
  if (accounts.length !== accountIds.length) throw new ApiError(400, 'One or more selected sending accounts no longer exist.');
  const unavailable = accounts.filter((account) => account.status !== 'active' || account.health === 'error');
  if (unavailable.length > 0) {
    throw new ApiError(400, `Reconnect or fix these accounts before sending: ${unavailable.map((a) => a.email).join(', ')}.`);
  }

  const list = db.prepare('SELECT id FROM recipient_lists WHERE id = ? AND user_id = ?').get(campaign.list_id, userId);
  if (!list) throw new ApiError(400, 'The selected recipient list was removed. Choose another list.');

  const allRecipients = db
    .prepare('SELECT id, email, first_name, last_name, company FROM recipients WHERE list_id = ? AND user_id = ? ORDER BY created_at ASC')
    .all(campaign.list_id, userId) as { id: string; email: string; first_name: string; last_name: string; company: string }[];
  if (allRecipients.length === 0) throw new ApiError(400, 'This recipient list is empty.');

  const suppressed = new Set(
    (db.prepare('SELECT email FROM suppressions WHERE user_id = ?').all(userId) as { email: string }[]).map((row) => row.email),
  );
  const recipients = allRecipients.filter((recipient) => !suppressed.has(normalizeEmail(recipient.email)));
  const skipped = allRecipients.length - recipients.length;
  if (recipients.length === 0) throw new ApiError(400, 'Every recipient on this list has unsubscribed.');

  const capacity = accounts.reduce((sum, account) => {
    const fresh = ensureUsageFresh(account);
    return sum + Math.max(0, fresh.daily_limit - fresh.sent_today);
  }, 0);
  if (recipients.length > capacity) {
    throw new ApiError(
      400,
      `The selected accounts can send ${capacity} more message${capacity === 1 ? '' : 's'} today. This list has ${recipients.length} recipients. Add another sending account or shorten the list.`,
    );
  }

  const now = nowIso();
  const owner = db.prepare('SELECT signature FROM users WHERE id = ?').get(userId) as { signature: string } | undefined;
  const finalBodyHtml = campaign.body_html + signatureBlock(owner?.signature || '');
  const startTransaction = db.transaction(() => {
    db.prepare(
      `UPDATE campaigns SET status = 'sending', account_ids = ?, body_html = ?, total_recipients = ?, sent_count = 0, failed_count = 0,
         bounced_count = 0, reply_count = 0, started_at = ?, completed_at = NULL, updated_at = ? WHERE id = ? AND user_id = ?`,
    ).run(JSON.stringify(accountIds), finalBodyHtml, recipients.length, now, now, campaignId, userId);
    db.prepare('DELETE FROM campaign_recipients WHERE campaign_id = ?').run(campaignId);
    const insert = db.prepare(
      `INSERT INTO campaign_recipients (id, campaign_id, user_id, recipient_id, email, first_name, last_name, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    );
    for (const recipient of recipients) {
      insert.run(newId('cr'), campaignId, userId, recipient.id, normalizeEmail(recipient.email), recipient.first_name, recipient.last_name, now);
    }
  });
  startTransaction();

  logEvent({
    userId,
    event: 'campaign_started',
    message: `Queued "${campaign.name}" for ${recipients.length} recipients.`,
    meta: { campaignId, accounts: accountIds, skipped, suppressed: skipped },
  });
  return { queued: recipients.length, skipped };
}

export async function sendTestEmail(
  user: SessionUser,
  input: { accountId: string; toEmail: string; subject: string; bodyHtml: string; listId?: string | null; attachments?: MailAttachment[] },
): Promise<{ sentTo: string; from: string }> {
  const db = getDb();
  const account = requireAccountRow(user.id, input.accountId);
  if (account.status !== 'active') throw new ApiError(400, 'The selected sending account is disconnected. Reconnect it first.');
  if (account.health === 'error') throw new ApiError(400, 'The selected sending account has a connection error. Reconnect it first.');
  if (!accountHasCapacity(account)) throw new ApiError(429, 'This account reached its sending limit. Try again later or pick another account.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.toEmail)) throw new ApiError(400, 'Enter a valid test email address.');
  if (!input.subject.trim()) throw new ApiError(400, 'Add a subject first.');

  let vars = templateVars({});
  if (input.listId) {
    const sample = db
      .prepare('SELECT email, first_name, last_name, company FROM recipients WHERE list_id = ? AND user_id = ? ORDER BY created_at ASC LIMIT 1')
      .get(input.listId, user.id) as { email: string; first_name: string; last_name: string; company: string } | undefined;
    if (sample) vars = templateVars(sample);
  }
  let html = renderTemplate(input.bodyHtml, vars);
  html += signatureBlock(user.signature);
  const safeHtml = sanitizeEmailHtml(html);
  const result = await sendMailWithAccount(account, {
    to: input.toEmail,
    subject: `[Test] ${input.subject}`,
    html: safeHtml,
    text: htmlToText(safeHtml),
    attachments: input.attachments,
  });
  recordAccountSend(account.id);
  logEvent({ userId: user.id, event: 'test_email_sent', message: `Test email sent to ${input.toEmail} from ${account.email}.`, meta: { accountId: account.id, messageId: result.providerMessageId } });
  return { sentTo: input.toEmail, from: account.email };
}

export async function sendConversationReply(
  user: SessionUser,
  conversationId: string,
  input: { bodyHtml: string; bodyText: string },
): Promise<{ messageId: string; status: 'replied' }> {
  const db = getDb();
  const conversation = db
    .prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?')
    .get(conversationId, user.id) as
    | {
        id: string;
        campaign_id: string | null;
        account_id: string | null;
        contact_email: string;
        contact_name: string;
        subject: string;
        status: string;
      }
    | undefined;
  if (!conversation) throw new ApiError(404, 'Conversation not found.');
  if (!conversation.account_id) throw new ApiError(400, 'This conversation is not linked to a connected account.');
  const account = requireAccountRow(user.id, conversation.account_id);
  if (account.status !== 'active') throw new ApiError(400, `${account.email} is disconnected. Reconnect it before replying.`);
  if (account.health === 'error') throw new ApiError(400, `${account.email} has a connection error. Reconnect it before replying.`);
  if (!accountHasCapacity(account)) throw new ApiError(429, `${account.email} reached its sending limit. Try again later or reply from another account.`);

  const cleanHtml = sanitizeEmailHtml(input.bodyHtml || '');
  const fullHtml = cleanHtml + signatureBlock(user.signature);
  const subject = /^re:/i.test(conversation.subject) ? conversation.subject : `Re: ${conversation.subject}`;
  let providerMessageId: string;
  try {
    const result = await sendMailWithAccount(account, {
      to: conversation.contact_email,
      toName: conversation.contact_name,
      subject,
      html: fullHtml,
      text: input.bodyText || htmlToText(fullHtml),
    });
    providerMessageId = result.providerMessageId;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The reply could not be sent.';
    notify({
      userId: user.id,
      type: 'sending_error',
      title: 'Reply could not be sent',
      body: `${conversation.contact_email}: ${message}`,
      link: `/replies?conversation=${conversation.id}`,
    });
    throw new ApiError(502, message);
  }

  const now = nowIso();
  const id = newId('msg');
  db.prepare(
    `INSERT INTO conversation_messages (id, conversation_id, user_id, direction, from_email, to_email, account_id, subject, body_html, body_text, provider_message_id, created_at)
     VALUES (?, ?, ?, 'outbound', ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    conversation.id,
    user.id,
    account.email,
    conversation.contact_email,
    account.id,
    subject,
    fullHtml,
    input.bodyText || htmlToText(fullHtml),
    providerMessageId,
    now,
  );
  db.prepare("UPDATE conversations SET status = 'replied', last_message_at = ?, updated_at = ? WHERE id = ?").run(
    now,
    now,
    conversation.id,
  );
  recordAccountSend(account.id);
  logEvent({
    userId: user.id,
    event: 'reply_sent',
    message: `Replied to ${conversation.contact_email} from ${account.email}.`,
    meta: { conversationId: conversation.id, accountId: account.id },
  });
  return { messageId: id, status: 'replied' };
}
