import { getDb, nowIso, parseJson } from './db';
import { newId } from './crypto';
import {
  accountHasCapacity,
  getAccountRow,
  isDemoAccount,
  recordAccountSend,
  type AccountRow,
} from './accounts';
import { sendMailWithAccount } from './mailer';
import {
  buildCampaignEmailHtml,
  loadAttachmentsForCampaign,
  type CampaignRow,
} from './campaigns';
import { ingestInboundEmailSafe } from './inbox';
import { handleSyncFailure, syncAccountInbox } from './inbox-sync';
import { notify } from './notifications';
import { logEvent } from './log';
import { htmlToText, renderTemplate, templateVars, truncate } from './shared';

type CampaignRecipientRow = {
  id: string;
  campaign_id: string;
  user_id: string;
  recipient_id: string | null;
  email: string;
  first_name: string;
  last_name: string;
  status: string;
  account_id: string | null;
  provider_message_id: string | null;
  error: string | null;
  sent_at: string | null;
  created_at: string;
};

type SimEventRow = {
  id: string;
  campaign_recipient_id: string;
  user_id: string;
  type: string;
  due_at: string;
  processed_at: string | null;
};

const workerState = globalThis as unknown as {
  __megascoutWorker?: { started: boolean; running: boolean; timer?: ReturnType<typeof setInterval> };
};

function state() {
  if (!workerState.__megascoutWorker) workerState.__megascoutWorker = { started: false, running: false };
  return workerState.__megascoutWorker;
}

function chooseSender(campaign: CampaignRow, batchExcluded: Set<string> = new Set()): { account: AccountRow | null; reason?: string } {
  const db = getDb();
  const accountIds = parseJson<string[]>(campaign.account_ids, []);
  const rows = accountIds
    .map((id) => getAccountRow(campaign.user_id, id))
    .filter((row): row is AccountRow => Boolean(row));

  if (rows.length === 0) return { account: null, reason: 'No sending accounts are attached to this campaign.' };
  const active = rows.filter((row) => row.status === 'active' && row.health !== 'error' && !batchExcluded.has(row.id));
  if (active.length === 0) {
    return { account: null, reason: 'All selected sending accounts are disconnected or have an error. Reconnect an account, then resume the campaign.' };
  }
  const eligible = active.filter((row) => accountHasCapacity(row));
  if (eligible.length === 0) {
    return { account: null, reason: 'The selected accounts reached their sending limit for now. Resume the campaign later.' };
  }
  if (campaign.sending_mode === 'single' || eligible.length === 1) return { account: eligible[0] };

  const counts = db
    .prepare(
      `SELECT account_id, COUNT(*) AS count FROM campaign_recipients
       WHERE campaign_id = ? AND account_id IS NOT NULL AND status IN ('sent','bounced','failed')
       GROUP BY account_id`,
    )
    .all(campaign.id) as { account_id: string; count: number }[];
  const countMap = new Map(counts.map((row) => [row.account_id, row.count]));
  let best = eligible[0];
  let bestCount = countMap.get(best.id) || 0;
  for (const candidate of eligible.slice(1)) {
    const count = countMap.get(candidate.id) || 0;
    if (count < bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return { account: best };
}

function pauseCampaign(campaign: CampaignRow, reason: string): void {
  const db = getDb();
  const result = db
    .prepare("UPDATE campaigns SET status = 'paused', updated_at = ? WHERE id = ? AND status = 'sending'")
    .run(nowIso(), campaign.id);
  if (result.changes === 0) return;
  notify({
    userId: campaign.user_id,
    type: 'sending_error',
    title: 'Campaign paused',
    body: `"${campaign.name}" was paused. ${reason}`,
    link: `/campaigns/${campaign.id}`,
  });
  logEvent({ userId: campaign.user_id, level: 'warn', event: 'campaign_paused', message: reason, meta: { campaignId: campaign.id } });
}

function completeCampaign(campaignId: string): void {
  const db = getDb();
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId) as CampaignRow | undefined;
  if (!campaign || campaign.status !== 'sending') return;
  const pending = (db.prepare("SELECT COUNT(*) AS count FROM campaign_recipients WHERE campaign_id = ? AND status = 'pending'").get(campaignId) as { count: number }).count;
  if (pending > 0) return;
  db.prepare("UPDATE campaigns SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ? AND status = 'sending'").run(
    nowIso(),
    nowIso(),
    campaignId,
  );
  notify({
    userId: campaign.user_id,
    type: 'campaign_finished',
    title: 'Campaign finished',
    body: `"${campaign.name}" was sent to ${campaign.sent_count} recipient${campaign.sent_count === 1 ? '' : 's'}${campaign.failed_count ? `, with ${campaign.failed_count} failed` : ''}.`,
    link: `/campaigns/${campaignId}`,
  });
  logEvent({
    userId: campaign.user_id,
    event: 'campaign_completed',
    message: `Campaign "${campaign.name}" completed.`,
    meta: { campaignId, sent: campaign.sent_count, failed: campaign.failed_count, bounced: campaign.bounced_count, replies: campaign.reply_count },
  });
}

function scheduleDemoEvents(campaign: CampaignRow, recipient: CampaignRecipientRow, account: AccountRow): void {
  if (!isDemoAccount(account)) return;
  const index = campaign.sent_count;
  const total = campaign.total_recipients;
  const db = getDb();
  const insert = db.prepare(
    `INSERT INTO sim_events (id, campaign_recipient_id, user_id, type, due_at, processed_at) VALUES (?, ?, ?, ?, ?, NULL)`,
  );

  if (total >= 8 && index === 8) {
    insert.run(newId('sim'), recipient.id, campaign.user_id, 'bounce', new Date(Date.now() + 2_500 + Math.random() * 2_000).toISOString());
    return;
  }
  if (index === total || index % 3 === 0) {
    insert.run(newId('sim'), recipient.id, campaign.user_id, 'reply', new Date(Date.now() + 5_000 + Math.random() * 5_000).toISOString());
  }
}

async function sendOne(campaignId: string): Promise<boolean> {
  const db = getDb();
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId) as CampaignRow | undefined;
  if (!campaign || campaign.status !== 'sending') return false;

  const recipient = db
    .prepare("SELECT * FROM campaign_recipients WHERE campaign_id = ? AND status = 'pending' ORDER BY rowid ASC LIMIT 1")
    .get(campaignId) as CampaignRecipientRow | undefined;
  if (!recipient) {
    completeCampaign(campaignId);
    return false;
  }

  const { account, reason } = chooseSender(campaign);
  if (!account) {
    pauseCampaign(campaign, reason || 'No sending account is available.');
    return false;
  }

  const now = nowIso();
  try {
    const vars = templateVars(recipient);
    const subject = renderTemplate(campaign.subject, vars).replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    const senderName = account.display_name || account.email.split('@')[0];
    const html = buildCampaignEmailHtml(campaign, recipient, senderName);
    const attachments = loadAttachmentsForCampaign(campaign.id);
    const result = await sendMailWithAccount(account, {
      to: recipient.email,
      toName: [recipient.first_name, recipient.last_name].filter(Boolean).join(' ') || undefined,
      subject,
      html,
      text: htmlToText(html),
      attachments,
    });

    const update = db.transaction(() => {
      db.prepare(
        `UPDATE campaign_recipients SET status = 'sent', account_id = ?, provider_message_id = ?, sent_at = ?, error = NULL
         WHERE id = ? AND status = 'pending'`,
      ).run(account.id, result.providerMessageId, now, recipient.id);
      db.prepare('UPDATE campaigns SET sent_count = sent_count + 1, updated_at = ? WHERE id = ?').run(now, campaign.id);
    });
    update();
    recordAccountSend(account.id);

    const freshCampaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId) as CampaignRow;
    const freshRecipient = db.prepare('SELECT * FROM campaign_recipients WHERE id = ?').get(recipient.id) as CampaignRecipientRow;
    scheduleDemoEvents(freshCampaign, freshRecipient, account);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown sending error.';
    db.prepare("UPDATE campaign_recipients SET status = 'failed', error = ?, account_id = ? WHERE id = ? AND status = 'pending'").run(
      truncate(message, 400),
      account.id,
      recipient.id,
    );
    db.prepare('UPDATE campaigns SET failed_count = failed_count + 1, updated_at = ? WHERE id = ?').run(nowIso(), campaign.id);
    notify({
      userId: campaign.user_id,
      type: 'sending_error',
      title: 'A message could not be sent',
      body: `"${campaign.name}" → ${recipient.email} from ${account.email}: ${truncate(message, 120)}`,
      link: `/campaigns/${campaign.id}`,
    });
    logEvent({
      userId: campaign.user_id,
      level: 'error',
      event: 'campaign_send_failed',
      message,
      meta: { campaignId: campaign.id, recipient: recipient.email, accountId: account.id },
    });
    return true;
  }
}

async function processCampaigns(): Promise<void> {
  const db = getDb();
  const campaigns = db.prepare("SELECT id FROM campaigns WHERE status = 'sending' ORDER BY started_at ASC").all() as {
    id: string;
  }[];
  for (const { id } of campaigns) {
    // Small batches keep the UI responsive while still giving live progress.
    for (let i = 0; i < 2; i += 1) {
      const current = db.prepare('SELECT status FROM campaigns WHERE id = ?').get(id) as { status: string } | undefined;
      if (!current || current.status !== 'sending') break;
      const progressed = await sendOne(id);
      if (!progressed) break;
    }
  }
}

const REPLY_TEMPLATES = [
  (name: string, sender: string) =>
    `Hi ${sender},\n\nThanks for reaching out — this is actually great timing. We have been looking at ways to make our outreach less fragmented, and a single dashboard for every inbox sounds useful.\n\nCould you share a little more about how the reply tracking works?\n\nBest,\n${name}`,
  (name: string, sender: string) =>
    `Hi ${sender},\n\nThanks for the note. I am interested, but I would like to understand pricing and how many sending accounts we could connect before we book a call.\n\nWould you have 15 minutes on Thursday?\n\n${name}`,
  (name: string, sender: string) =>
    `Hello ${sender},\n\nThis looks relevant for our team. We currently manage four different inboxes manually, so the consolidation angle makes sense.\n\nPlease send over the one-page overview you mentioned.\n\nRegards,\n${name}`,
  (name: string, sender: string) =>
    `Hi ${sender},\n\nThanks for following up. I have looped in our operations lead, and she may have more questions. Is it okay if she joins the next conversation?\n\nAppreciate it,\n${name}`,
];

async function processSimEvents(): Promise<void> {
  const db = getDb();
  const events = db
    .prepare('SELECT * FROM sim_events WHERE processed_at IS NULL AND due_at <= ? ORDER BY due_at ASC LIMIT 20')
    .all(nowIso()) as SimEventRow[];

  for (const event of events) {
    const recipient = db.prepare('SELECT * FROM campaign_recipients WHERE id = ?').get(event.campaign_recipient_id) as CampaignRecipientRow | undefined;
    const campaign = recipient
      ? (db.prepare('SELECT * FROM campaigns WHERE id = ?').get(recipient.campaign_id) as CampaignRow | undefined)
      : undefined;
    if (!recipient || !campaign) {
      db.prepare('UPDATE sim_events SET processed_at = ? WHERE id = ?').run(nowIso(), event.id);
      continue;
    }

    if (event.type === 'bounce') {
      if (recipient.status === 'sent') {
        const tx = db.transaction(() => {
          db.prepare("UPDATE campaign_recipients SET status = 'bounced', error = 'Mailbox not found (550 5.1.1)' WHERE id = ?").run(recipient.id);
          db.prepare(
            'UPDATE campaigns SET sent_count = MAX(0, sent_count - 1), bounced_count = bounced_count + 1, updated_at = ? WHERE id = ?',
          ).run(nowIso(), campaign.id);
        });
        tx();
        notify({
          userId: campaign.user_id,
          type: 'bounce',
          title: 'Email bounced',
          body: `${recipient.email} bounced for "${campaign.name}" (mailbox not found).`,
          link: `/campaigns/${campaign.id}`,
        });
        logEvent({ userId: campaign.user_id, level: 'warn', event: 'email_bounced', message: `${recipient.email} bounced.`, meta: { campaignId: campaign.id, recipientId: recipient.id } });
      }
    } else if (event.type === 'reply') {
      const account = recipient.account_id ? getAccountRow(campaign.user_id, recipient.account_id) : undefined;
      if (account && recipient.status === 'sent') {
        const senderName = account.display_name || account.email.split('@')[0];
        const template = REPLY_TEMPLATES[(recipient.email.charCodeAt(0) + recipient.email.length) % REPLY_TEMPLATES.length];
        const contactName = [recipient.first_name, recipient.last_name].filter(Boolean).join(' ') || recipient.email.split('@')[0];
        const text = template(contactName, senderName);
        const renderedSubject = renderTemplate(campaign.subject, templateVars(recipient))
          .replace(/&amp;/g, '&')
          .replace(/&#39;/g, "'")
          .replace(/&quot;/g, '"')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>');
        const html = text
          .split(/\n{2,}/)
          .map((paragraph) => `<p>${paragraph.replace(/\n/g, '<br />')}</p>`)
          .join('');
        ingestInboundEmailSafe({
          userId: campaign.user_id,
          account,
          fromEmail: recipient.email,
          fromName: contactName,
          subject: /^re:/i.test(renderedSubject) ? renderedSubject : `Re: ${renderedSubject}`,
          html,
          text,
          providerMessageId: `demo-in:${event.id}`,
          receivedAt: nowIso(),
        });
      }
    }
    db.prepare('UPDATE sim_events SET processed_at = ? WHERE id = ?').run(nowIso(), event.id);
  }
}

async function processSyncs(): Promise<void> {
  const db = getDb();
  const cutoff = new Date(Date.now() - 60_000).toISOString();
  const rows = db
    .prepare(
      `SELECT * FROM accounts
       WHERE status = 'active' AND provider IN ('gmail','outlook','smtp')
         AND (last_sync_at IS NULL OR last_sync_at < ?)
       ORDER BY last_sync_at IS NOT NULL, last_sync_at ASC LIMIT 6`,
    )
    .all(cutoff) as AccountRow[];
  for (const row of rows) {
    if (isDemoAccount(row)) {
      db.prepare('UPDATE accounts SET last_sync_at = ? WHERE id = ?').run(nowIso(), row.id);
      continue;
    }
    try {
      await syncAccountInbox(row);
    } catch (error) {
      db.prepare('UPDATE accounts SET last_sync_at = ? WHERE id = ?').run(nowIso(), row.id);
      handleSyncFailure(row, error);
    }
  }
}

async function tick(): Promise<void> {
  const s = state();
  if (s.running) return;
  s.running = true;
  try {
    await processCampaigns();
    await processSimEvents();
    await processSyncs();
  } catch (error) {
    logEvent({ level: 'error', event: 'worker_tick', message: error instanceof Error ? error.message : 'Worker tick failed.' });
    console.error('[megascout:worker]', error);
  } finally {
    s.running = false;
  }
}

export function startWorker(): void {
  if (process.env.ENABLE_WORKER === 'false') return;
  if (process.env.NEXT_PHASE === 'phase-production-build' || process.env.npm_lifecycle_event === 'build') return;
  const s = state();
  if (s.started) return;
  s.started = true;
  const initial = setTimeout(() => void tick(), 1800);
  initial.unref?.();
  s.timer = setInterval(() => void tick(), 1300);
  s.timer.unref?.();
  console.log('[megascout] background worker started');
}

export function wakeWorker(): void {
  if (state().running) return;
  setTimeout(() => void tick(), 50).unref?.();
}

export async function runTickOnce(): Promise<void> {
  await tick();
}
