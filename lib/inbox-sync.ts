import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { getDb, nowIso } from './db';
import { getValidAccessToken } from './oauth';
import { decryptCredentials, type AccountRow } from './accounts';
import { ingestInboundEmailSafe, sanitizeEmailHtml } from './inbox';
import { notify } from './notifications';
import { logEvent } from './log';

type FoundMessage = {
  fromEmail: string;
  fromName?: string;
  subject: string;
  html: string;
  text: string;
  providerMessageId: string;
  receivedAt: string;
};

function syncStart(row: AccountRow): Date {
  const now = Date.now();
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
  if (!row.last_sync_at) return new Date(thirtyDaysAgo);
  return new Date(Math.max(thirtyDaysAgo, new Date(row.last_sync_at).getTime() - 120_000));
}

function parseFromHeader(value: string): { email: string; name: string } {
  const raw = (value || '').trim();
  const bracket = raw.match(/<([^>]+)>/);
  const email = (bracket ? bracket[1] : raw).trim().toLowerCase();
  let name = bracket ? raw.slice(0, bracket.index).trim() : '';
  name = name.replace(/^"|"$/g, '').replace(/\\"/g, '"');
  if (/=\?/.test(name)) name = '';
  return { email, name };
}

function findHeader(headers: { name: string; value: string }[], key: string): string {
  return headers.find((header) => header.name.toLowerCase() === key.toLowerCase())?.value || '';
}

type GmailPart = {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
};

function extractGmailBody(part: GmailPart | undefined, acc: { html?: string; text?: string }): void {
  if (!part) return;
  const mime = (part.mimeType || '').toLowerCase();
  if (part.body?.data) {
    const decoded = Buffer.from(part.body.data, 'base64url').toString('utf8');
    if (mime === 'text/html' && !acc.html) acc.html = decoded;
    if (mime === 'text/plain' && !acc.text) acc.text = decoded;
  }
  for (const child of part.parts || []) extractGmailBody(child, acc);
}

async function gmailGet(path: string, row: AccountRow, forceRefresh = false): Promise<Response> {
  const token = await getValidAccessToken(row, forceRefresh);
  return fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}

async function fetchGmailMessages(row: AccountRow, since: Date): Promise<FoundMessage[]> {
  const after = Math.floor(since.getTime() / 1000);
  const query = encodeURIComponent(`in:inbox after:${after}`);
  let listResponse = await gmailGet(`messages?q=${query}&maxResults=25`, row);
  if (listResponse.status === 401) listResponse = await gmailGet(`messages?q=${query}&maxResults=25`, row, true);
  if (!listResponse.ok) {
    const error = await listResponse.text().catch(() => '');
    throw new Error(`Gmail inbox request failed (${listResponse.status}). ${error.slice(0, 200)}`);
  }
  const list = (await listResponse.json()) as { messages?: { id: string }[] };
  const found: FoundMessage[] = [];

  for (const item of list.messages || []) {
    let response = await gmailGet(`messages/${item.id}?format=full`, row);
    if (response.status === 401) response = await gmailGet(`messages/${item.id}?format=full`, row, true);
    if (!response.ok) continue;
    const message = (await response.json()) as {
      id: string;
      internalDate?: string;
      payload?: { headers?: { name: string; value: string }[]; parts?: GmailPart[]; body?: { data?: string }; mimeType?: string };
    };
    const headers = message.payload?.headers || [];
    const from = parseFromHeader(findHeader(headers, 'From'));
    if (!from.email) continue;
    const body: { html?: string; text?: string } = {};
    extractGmailBody(message.payload as GmailPart, body);
    if (!body.html && !body.text && message.payload?.body?.data) {
      const decoded = Buffer.from(message.payload.body.data, 'base64url').toString('utf8');
      if ((message.payload.mimeType || '').toLowerCase() === 'text/html') body.html = decoded;
      else body.text = decoded;
    }
    const received = message.internalDate ? new Date(Number(message.internalDate)).toISOString() : nowIso();
    found.push({
      fromEmail: from.email,
      fromName: from.name,
      subject: findHeader(headers, 'Subject'),
      html: body.html || '',
      text: body.text || '',
      providerMessageId: `gmail:${message.id}`,
      receivedAt: received,
    });
  }
  return found;
}

async function fetchOutlookMessages(row: AccountRow, since: Date): Promise<FoundMessage[]> {
  const sinceIso = since.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const params = new URLSearchParams({
    $top: '25',
    $orderby: 'receivedDateTime desc',
    $filter: `receivedDateTime ge ${sinceIso}`,
    $select: 'id,subject,from,receivedDateTime,body,internetMessageId',
  });
  const run = async (forceRefresh = false) => {
    const token = await getValidAccessToken(row, forceRefresh);
    return fetch(`https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
  };
  let response = await run();
  if (response.status === 401) response = await run(true);
  if (!response.ok) {
    const error = await response.text().catch(() => '');
    throw new Error(`Outlook inbox request failed (${response.status}). ${error.slice(0, 200)}`);
  }
  const data = (await response.json()) as {
    value?: {
      id: string;
      subject?: string;
      internetMessageId?: string;
      receivedDateTime?: string;
      from?: { emailAddress?: { address?: string; name?: string } };
      body?: { contentType?: string; content?: string };
    }[];
  };
  return (data.value || [])
    .map((message) => {
      const email = message.from?.emailAddress?.address || '';
      const content = message.body?.content || '';
      const isHtml = (message.body?.contentType || '').toLowerCase() === 'html';
      return {
        fromEmail: email.toLowerCase(),
        fromName: message.from?.emailAddress?.name || '',
        subject: message.subject || '',
        html: isHtml ? content : '',
        text: isHtml ? '' : content,
        providerMessageId: `graph:${message.internetMessageId || message.id}`,
        receivedAt: message.receivedDateTime ? new Date(message.receivedDateTime).toISOString() : nowIso(),
      };
    })
    .filter((message) => Boolean(message.fromEmail));
}

async function fetchImapMessages(row: AccountRow, since: Date): Promise<FoundMessage[]> {
  const creds = decryptCredentials(row);
  if (!creds.imap_host || !creds.user || !creds.pass) throw new Error('IMAP settings are missing. Reconnect this account.');
  const client = new ImapFlow({
    host: creds.imap_host,
    port: creds.imap_port || 993,
    secure: true,
    auth: { user: creds.user, pass: creds.pass },
    logger: false,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  const found: FoundMessage[] = [];
  await client.connect();
  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      const searchSince = new Date(since.getTime() - 24 * 60 * 60 * 1000);
      const uids = (await client.search({ since: searchSince }, { uid: true })) || [];
      const recent = (Array.isArray(uids) ? uids : []).slice(-25);
      if (recent.length === 0) return found;
      for await (const message of client.fetch(recent.join(','), { source: true, internalDate: true }, { uid: true })) {
        if (!message.source) continue;
        const parsed = await simpleParser(message.source);
        const address = parsed.from?.value?.[0];
        if (!address?.address) continue;
        const html = typeof parsed.html === 'string' ? parsed.html : '';
        const received =
          parsed.date instanceof Date
            ? parsed.date.toISOString()
            : message.internalDate instanceof Date
              ? message.internalDate.toISOString()
              : nowIso();
        found.push({
          fromEmail: address.address.toLowerCase(),
          fromName: address.name || '',
          subject: parsed.subject || '',
          html,
          text: parsed.text || '',
          providerMessageId: `imap:${parsed.messageId || `${row.id}:${received}`}`,
          receivedAt: received,
        });
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
  return found;
}

export async function syncAccountInbox(row: AccountRow): Promise<{ newReplies: number; scanned: number }> {
  if (row.status !== 'active' || !['gmail', 'outlook', 'smtp'].includes(row.provider)) return { newReplies: 0, scanned: 0 };
  const since = syncStart(row);
  let messages: FoundMessage[];
  if (row.provider === 'gmail') messages = await fetchGmailMessages(row, since);
  else if (row.provider === 'outlook') messages = await fetchOutlookMessages(row, since);
  else messages = await fetchImapMessages(row, since);

  let newReplies = 0;
  for (const message of messages) {
    const html = message.html ? sanitizeEmailHtml(message.html) : '';
    const result = ingestInboundEmailSafe({
      userId: row.user_id,
      account: row,
      fromEmail: message.fromEmail,
      fromName: message.fromName,
      subject: message.subject,
      html,
      text: message.text,
      providerMessageId: message.providerMessageId,
      receivedAt: message.receivedAt,
    });
    if (result.ingested) newReplies += 1;
  }

  getDb()
    .prepare(
      `UPDATE accounts SET last_sync_at = ?, last_error = NULL,
         health = CASE WHEN health = 'warning' AND status = 'active' THEN 'healthy' ELSE health END,
         updated_at = ? WHERE id = ?`,
    )
    .run(nowIso(), nowIso(), row.id);
  logEvent({ userId: row.user_id, event: 'inbox_sync', message: `Scanned ${messages.length} messages, ${newReplies} new replies.`, meta: { accountId: row.id } });
  return { newReplies, scanned: messages.length };
}

export function handleSyncFailure(row: AccountRow, error: unknown): void {
  const message = error instanceof Error ? error.message : 'Inbox sync failed.';
  const authProblem = /reconnect|expired|invalid_grant|401|authentication|auth|login|credential/i.test(message);
  const db = getDb();
  if (authProblem) {
    db.prepare(`UPDATE accounts SET status = 'disconnected', health = 'error', last_error = ?, updated_at = ? WHERE id = ?`).run(
      message.slice(0, 500),
      nowIso(),
      row.id,
    );
    if (row.status !== 'disconnected') {
      notify({
        userId: row.user_id,
        type: 'account_disconnected',
        title: `${row.email} was disconnected`,
        body: 'MegaScout could not sign in to this inbox. Reconnect it to resume syncing replies.',
        link: '/accounts',
      });
    }
  } else {
    db.prepare(`UPDATE accounts SET health = 'warning', last_error = ?, updated_at = ? WHERE id = ?`).run(
      message.slice(0, 500),
      nowIso(),
      row.id,
    );
  }
  logEvent({ userId: row.user_id, level: 'error', event: 'inbox_sync_failed', message, meta: { accountId: row.id } });
}
