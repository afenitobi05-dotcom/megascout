import { getDb } from './db';
import { truncate } from './shared';
import type {
  ConversationDetail,
  ConversationMessageDTO,
  ConversationStatus,
  ConversationSummary,
} from './types';

type ConversationRow = {
  id: string;
  contact_email: string;
  contact_name: string;
  subject: string;
  status: string;
  last_message_at: string;
  campaign_id: string | null;
  campaign_name: string | null;
  account_id: string | null;
  account_email: string | null;
  account_provider: string | null;
  preview: string | null;
};

const SELECT_BASE = `
  SELECT cv.id, cv.contact_email, cv.contact_name, cv.subject, cv.status, cv.last_message_at, cv.campaign_id,
         c.name AS campaign_name, cv.account_id, a.email AS account_email, a.provider AS account_provider,
         COALESCE((SELECT m.body_text FROM conversation_messages m WHERE m.conversation_id = cv.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1), '') AS preview
  FROM conversations cv
  LEFT JOIN campaigns c ON c.id = cv.campaign_id
  LEFT JOIN accounts a ON a.id = cv.account_id
`;

function mapSummary(row: ConversationRow): ConversationSummary {
  return {
    id: row.id,
    contactEmail: row.contact_email,
    contactName: row.contact_name || row.contact_email.split('@')[0],
    subject: row.subject,
    status: (row.status as ConversationStatus) || 'read',
    lastMessageAt: row.last_message_at,
    campaignId: row.campaign_id,
    campaignName: row.campaign_name,
    accountId: row.account_id,
    accountEmail: row.account_email,
    accountProvider: row.account_provider,
    preview: truncate((row.preview || '').replace(/\s+/g, ' ').trim(), 150),
  };
}

export function conversationCounts(userId: string): { all: number; unread: number; read: number; replied: number; needs_attention: number } {
  const rows = getDb()
    .prepare('SELECT status, COUNT(*) AS count FROM conversations WHERE user_id = ? GROUP BY status')
    .all(userId) as { status: string; count: number }[];
  const counts = { all: 0, unread: 0, read: 0, replied: 0, needs_attention: 0 };
  for (const row of rows) {
    counts.all += row.count;
    if (row.status in counts) counts[row.status as keyof typeof counts] += row.count;
  }
  return counts;
}

export function listConversationSummaries(userId: string, filter = 'all', limit?: number): ConversationSummary[] {
  const db = getDb();
  const valid = ['unread', 'read', 'replied', 'needs_attention'];
  const params: unknown[] = [userId];
  let where = 'WHERE cv.user_id = ?';
  if (valid.includes(filter)) {
    where += ' AND cv.status = ?';
    params.push(filter);
  }
  const rows = db
    .prepare(`${SELECT_BASE} ${where} ORDER BY cv.last_message_at DESC ${limit ? 'LIMIT ' + Number(limit) : ''}`)
    .all(...params) as ConversationRow[];
  return rows.map(mapSummary);
}

export function getConversationDetail(userId: string, conversationId: string): ConversationDetail | null {
  const db = getDb();
  const row = db.prepare(`${SELECT_BASE} WHERE cv.id = ? AND cv.user_id = ?`).get(conversationId, userId) as
    | ConversationRow
    | undefined;
  if (!row) return null;
  const messageRows = db
    .prepare(
      `SELECT id, direction, from_email, to_email, account_id, subject, body_html, body_text, created_at
       FROM conversation_messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC`,
    )
    .all(conversationId) as {
    id: string;
    direction: string;
    from_email: string;
    to_email: string;
    account_id: string | null;
    subject: string;
    body_html: string;
    body_text: string;
    created_at: string;
  }[];
  const messages: ConversationMessageDTO[] = messageRows.map((m) => ({
    id: m.id,
    direction: m.direction,
    fromEmail: m.from_email,
    toEmail: m.to_email,
    accountId: m.account_id,
    subject: m.subject,
    bodyHtml: m.body_html,
    bodyText: m.body_text,
    createdAt: m.created_at,
  }));
  return { ...mapSummary(row), messages };
}
