import sanitizeHtml from 'sanitize-html';
import { getDb, nowIso, parseJson } from './db';
import { newId } from './crypto';
import { notify } from './notifications';
import { escapeHtml, htmlToText, renderTemplate, templateVars, textToHtml, truncate } from './shared';
import type { AccountRow } from './accounts';

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'div', 'span', 'a', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 'blockquote',
    'h1', 'h2', 'h3', 'h4', 'hr', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'td', 'th',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    td: ['colspan', 'rowspan'],
    th: ['colspan', 'rowspan'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: { ...attribs, target: '_blank', rel: 'noopener noreferrer nofollow' },
    }),
  },
};

export function sanitizeEmailHtml(html: string): string {
  return sanitizeHtml(html || '', SANITIZE_OPTIONS);
}

export type InboundEmail = {
  userId: string;
  account: AccountRow;
  fromEmail: string;
  fromName?: string;
  subject?: string;
  html?: string;
  text?: string;
  providerMessageId?: string | null;
  receivedAt?: string;
};

const UNSUBSCRIBE_RE = /\b(unsubscribe|remove me|take me off|stop emailing|opt out|opt-out)\b/i;

export function ingestInboundEmail(input: InboundEmail): { ingested: boolean; conversationId?: string; reason?: string } {
  return ingestInboundEmailUnsafe(input);
}

function ingestInboundEmailUnsafe(input: InboundEmail): { ingested: boolean; conversationId?: string; reason?: string } {
  const db = getDb();
  const fromEmail = input.fromEmail.trim().toLowerCase();
  const account = input.account;
  if (!fromEmail || fromEmail === account.email.toLowerCase()) return { ingested: false, reason: 'self' };

  const providerId = input.providerMessageId ? String(input.providerMessageId) : null;
  if (providerId) {
    const duplicate = db.prepare('SELECT id FROM conversation_messages WHERE provider_message_id = ?').get(providerId);
    if (duplicate) return { ingested: false, reason: 'duplicate' };
  }

  const campaignRecipient = db
    .prepare(
      `SELECT cr.id, cr.campaign_id, cr.first_name, cr.last_name, cr.sent_at, cr.status AS delivery_status,
              c.name AS campaign_name, c.subject AS campaign_subject, c.body_html, c.status AS campaign_status
       FROM campaign_recipients cr
       JOIN campaigns c ON c.id = cr.campaign_id
       WHERE cr.user_id = ? AND cr.email = ? AND cr.status IN ('sent', 'bounced')
       ORDER BY cr.sent_at DESC LIMIT 1`,
    )
    .get(input.userId, fromEmail) as
    | {
        id: string;
        campaign_id: string;
        first_name: string;
        last_name: string;
        sent_at: string | null;
        delivery_status: string;
        campaign_name: string;
        campaign_subject: string;
        body_html: string;
        campaign_status: string;
      }
    | undefined;

  if (!campaignRecipient) return { ingested: false, reason: 'no_campaign_match' };

  const receivedAt = input.receivedAt || nowIso();
  const text = (input.text || (input.html ? htmlToText(input.html) : '')).trim();
  const safeHtml = input.html ? sanitizeEmailHtml(input.html) : textToHtml(text);
  const recipientVars = templateVars({
    email: fromEmail,
    first_name: campaignRecipient.first_name,
    last_name: campaignRecipient.last_name,
  });
  const renderedCampaignSubject = renderTemplate(campaignRecipient.campaign_subject, recipientVars)
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
  const rawSubject = (input.subject || '').trim() || `Re: ${renderedCampaignSubject}`;
  const contactName =
    (input.fromName || '').trim() ||
    [campaignRecipient.first_name, campaignRecipient.last_name].filter(Boolean).join(' ') ||
    fromEmail.split('@')[0];

  let conversation = db
    .prepare(
      'SELECT id, status FROM conversations WHERE campaign_id = ? AND account_id = ? AND contact_email = ?',
    )
    .get(campaignRecipient.campaign_id, account.id, fromEmail) as { id: string; status: string } | undefined;
  let isNew = false;

  if (!conversation) {
    const id = newId('cnv');
    db.prepare(
      `INSERT INTO conversations (id, user_id, campaign_id, account_id, contact_email, contact_name, subject, status, last_message_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'unread', ?, ?, ?)`,
    ).run(id, input.userId, campaignRecipient.campaign_id, account.id, fromEmail, contactName, rawSubject, receivedAt, nowIso(), nowIso());
    conversation = { id, status: 'unread' };
    isNew = true;

    // Keep the original campaign email at the top of the thread for context.
    const originalHtml = renderTemplate(campaignRecipient.body_html, recipientVars);
    db.prepare(
      `INSERT OR IGNORE INTO conversation_messages (id, conversation_id, user_id, direction, from_email, to_email, account_id, subject, body_html, body_text, provider_message_id, created_at)
       VALUES (?, ?, ?, 'outbound', ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      newId('msg'),
      conversation.id,
      input.userId,
      account.email,
      fromEmail,
      account.id,
      renderedCampaignSubject,
      originalHtml,
      htmlToText(originalHtml),
      `orig:${campaignRecipient.id}`,
      campaignRecipient.sent_at || receivedAt,
    );
  }

  const wantsUnsubscribe = UNSUBSCRIBE_RE.test(text) || UNSUBSCRIBE_RE.test(rawSubject);
  if (wantsUnsubscribe) {
    db.prepare(
      `INSERT INTO suppressions (id, user_id, email, reason, created_at) VALUES (?, ?, ?, 'unsubscribed', ?)
       ON CONFLICT(user_id, email) DO NOTHING`,
    ).run(newId('sup'), input.userId, fromEmail, nowIso());
  }

  const nextStatus = wantsUnsubscribe ? 'needs_attention' : 'unread';
  const messageId = providerId || `in-${newId('msg')}`;

  db.prepare(
    `INSERT INTO conversation_messages (id, conversation_id, user_id, direction, from_email, to_email, account_id, subject, body_html, body_text, provider_message_id, created_at)
     VALUES (?, ?, ?, 'inbound', ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    newId('msg'),
    conversation.id,
    input.userId,
    fromEmail,
    account.email,
    account.id,
    rawSubject,
    safeHtml,
    text || htmlToText(safeHtml),
    messageId,
    receivedAt,
  );

  db.prepare('UPDATE conversations SET status = ?, last_message_at = ?, updated_at = ? WHERE id = ?').run(
    nextStatus,
    receivedAt,
    nowIso(),
    conversation.id,
  );
  db.prepare('UPDATE campaigns SET reply_count = reply_count + 1, updated_at = ? WHERE id = ?').run(
    nowIso(),
    campaignRecipient.campaign_id,
  );

  notify({
    userId: input.userId,
    type: 'reply',
    title: `${contactName} replied`,
    body: wantsUnsubscribe
      ? `${campaignRecipient.campaign_name}: asked to unsubscribe. ${truncate(text, 80)}`
      : `${campaignRecipient.campaign_name}: ${truncate(text || 'New reply', 100)}`,
    link: `/replies?conversation=${conversation.id}`,
  });

  return { ingested: true, conversationId: conversation.id };
}

export function ingestInboundEmailSafe(input: InboundEmail): { ingested: boolean; conversationId?: string; reason?: string } {
  try {
    return ingestInboundEmailUnsafe(input);
  } catch (error) {
    console.error('[megascout:inbox] failed to ingest message', error);
    return { ingested: false, reason: 'error' };
  }
}

export function ensureUnsubscribeFooter(html: string, footerHtml: string): string {
  if (!footerHtml) return html;
  return `${html}\n<div style="margin-top:28px;padding-top:16px;border-top:1px solid #e2e8f0;color:#64748b;font-family:Arial,sans-serif;font-size:12px;line-height:1.6">${footerHtml}</div>`;
}

export function loadCampaignAccountIds(campaignRow: { account_ids: string }): string[] {
  return parseJson<string[]>(campaignRow.account_ids, []);
}

export function unsubscribeFooter(userId: string, email: string, token: string): string {
  const url = `${process.env.APP_URL || 'http://localhost:3000'}/unsubscribe?token=${encodeURIComponent(token)}`;
  return `<p style="margin:0 0 6px">You are receiving this email because you gave permission to ${escapeHtml('the sender')} to contact you.</p><p style="margin:0"><a href="${escapeHtml(url)}" style="color:#4f46e5">Unsubscribe</a> · <a href="${escapeHtml(url)}" style="color:#4f46e5">Manage preferences</a></p>`;
}
