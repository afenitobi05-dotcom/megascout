import { getDb, nowIso } from './db';
import { decryptJson, encryptJson, newId } from './crypto';
import { ApiError } from './auth';
import type { AccountDTO } from './types';
import { isValidEmail, normalizeEmail } from './shared';

export const ACCOUNT_LIMIT = 20;

export type AccountRow = {
  id: string;
  user_id: string;
  provider: string;
  email: string;
  display_name: string;
  status: string;
  health: string;
  encrypted_credentials: string | null;
  daily_limit: number;
  hourly_limit: number;
  sent_today: number;
  sent_hour: number;
  usage_day: string | null;
  usage_hour: string | null;
  last_sync_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

export type AccountCredentials = {
  mode?: string;
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
  scope?: string;
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  pass?: string;
  imap_host?: string;
  imap_port?: number;
};

export function toAccountDTO(row: AccountRow): AccountDTO {
  return {
    id: row.id,
    provider: row.provider,
    email: row.email,
    displayName: row.display_name || row.email.split('@')[0],
    status: row.status,
    health: row.health,
    dailyLimit: row.daily_limit,
    hourlyLimit: row.hourly_limit,
    sentToday: row.sent_today,
    sentHour: row.sent_hour,
    lastSyncAt: row.last_sync_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    needsReauth: row.status === 'disconnected' && row.provider !== 'demo',
    isDemo: isDemoAccount(row),
  };
}

export function getAccountRow(userId: string, accountId: string): AccountRow | undefined {
  return getDb().prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?').get(accountId, userId) as
    | AccountRow
    | undefined;
}

export function requireAccountRow(userId: string, accountId: string): AccountRow {
  const row = getAccountRow(userId, accountId);
  if (!row) throw new ApiError(404, 'Email account not found.');
  return row;
}

export function listAccountRows(userId: string): AccountRow[] {
  return getDb().prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY created_at ASC').all(userId) as AccountRow[];
}

export function ensureUsageFresh(row: AccountRow): AccountRow {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const hour = now.toISOString().slice(0, 13);
  let { sent_today, sent_hour } = row;
  const updates: string[] = [];
  const params: unknown[] = [];

  if (row.usage_day !== day) {
    sent_today = 0;
    updates.push('sent_today = 0', 'usage_day = ?');
    params.push(day);
  }
  if (row.usage_hour !== hour) {
    sent_hour = 0;
    updates.push('sent_hour = 0', 'usage_hour = ?');
    params.push(hour);
  }
  if (updates.length > 0) {
    params.push(row.id);
    getDb().prepare(`UPDATE accounts SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    return { ...row, sent_today, sent_hour, usage_day: day, usage_hour: hour };
  }
  return row;
}

export function recordAccountSend(accountId: string): void {
  const row = getDb().prepare('SELECT * FROM accounts WHERE id = ?').get(accountId) as AccountRow | undefined;
  if (!row) return;
  const fresh = ensureUsageFresh(row);
  const sentToday = fresh.sent_today + 1;
  const sentHour = fresh.sent_hour + 1;
  const health = fresh.health === 'error' ? 'healthy' : sentToday / fresh.daily_limit >= 0.8 ? 'warning' : 'healthy';
  getDb()
    .prepare(
      `UPDATE accounts
       SET sent_today = ?, sent_hour = ?, usage_day = ?, usage_hour = ?, health = ?, last_error = NULL, updated_at = ?
       WHERE id = ?`,
    )
    .run(sentToday, sentHour, new Date().toISOString().slice(0, 10), new Date().toISOString().slice(0, 13), health, nowIso(), accountId);
}

export function accountHasCapacity(row: AccountRow): boolean {
  if (row.status !== 'active' || row.health === 'error') return false;
  const fresh = ensureUsageFresh(row);
  return fresh.sent_today < fresh.daily_limit && fresh.sent_hour < fresh.hourly_limit;
}

export function accountLimitFor(provider: string): { daily: number; hourly: number } {
  if (provider === 'gmail') return { daily: 400, hourly: 45 };
  if (provider === 'outlook') return { daily: 300, hourly: 40 };
  if (provider === 'demo') return { daily: 300, hourly: 40 };
  return { daily: 250, hourly: 35 };
}

export function decryptCredentials(row: AccountRow): AccountCredentials {
  return decryptJson<AccountCredentials>(row.encrypted_credentials) || {};
}

export function isDemoAccount(row: Pick<AccountRow, 'provider' | 'encrypted_credentials'>): boolean {
  if (row.provider === 'demo') return true;
  return decryptJson<AccountCredentials>(row.encrypted_credentials)?.mode === 'demo';
}

export function encryptCredentials(credentials: AccountCredentials): string {
  return encryptJson(credentials);
}

export function createDemoAccount(
  userId: string,
  input: { email: string; displayName?: string; dailyLimit?: number },
): AccountDTO {
  const db = getDb();
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) throw new ApiError(400, 'Enter a valid email address for the demo inbox.');
  const count = (db.prepare('SELECT COUNT(*) as count FROM accounts WHERE user_id = ?').get(userId) as { count: number }).count;
  if (count >= ACCOUNT_LIMIT) throw new ApiError(400, `You can connect up to ${ACCOUNT_LIMIT} email accounts.`);
  const exists = db.prepare('SELECT id FROM accounts WHERE user_id = ? AND email = ?').get(userId, email);
  if (exists) throw new ApiError(409, 'That email account is already connected.');

  const limits = accountLimitFor('demo');
  const now = nowIso();
  const id = newId('acc');
  db.prepare(
    `INSERT INTO accounts (id, user_id, provider, email, display_name, status, health, encrypted_credentials,
       daily_limit, hourly_limit, usage_day, usage_hour, created_at, updated_at)
     VALUES (?, ?, 'demo', ?, ?, 'active', 'healthy', ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    email,
    input.displayName?.trim() || email.split('@')[0],
    encryptJson({ mode: 'demo' }),
    input.dailyLimit || limits.daily,
    limits.hourly,
    new Date().toISOString().slice(0, 10),
    new Date().toISOString().slice(0, 13),
    now,
    now,
  );
  return toAccountDTO(getAccountRow(userId, id)!);
}

export function createSmtpAccount(
  userId: string,
  input: {
    email: string;
    displayName?: string;
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    imapHost: string;
    imapPort: number;
  },
): AccountDTO {
  const db = getDb();
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) throw new ApiError(400, 'Enter a valid email address.');
  const existing = db.prepare('SELECT id, status FROM accounts WHERE user_id = ? AND email = ?').get(userId, email) as
    | { id: string; status: string }
    | undefined;
  if (existing && existing.status !== 'disconnected') {
    throw new ApiError(409, 'That email account is already connected.');
  }
  if (!existing) {
    const count = (db.prepare('SELECT COUNT(*) as count FROM accounts WHERE user_id = ?').get(userId) as { count: number }).count;
    if (count >= ACCOUNT_LIMIT) throw new ApiError(400, `You can connect up to ${ACCOUNT_LIMIT} email accounts.`);
  }
  if (!input.host.trim() || !input.user.trim() || !input.pass) {
    throw new ApiError(400, 'SMTP host, username and app password are required.');
  }
  const limits = accountLimitFor('smtp');
  const now = nowIso();
  const id = existing?.id || newId('acc');
  const displayName = input.displayName?.trim() || email.split('@')[0];
  const encrypted = encryptJson({
    host: input.host.trim(),
    port: input.port,
    secure: input.secure,
    user: input.user.trim(),
    pass: input.pass,
    imap_host: input.imapHost.trim() || `imap.${email.split('@')[1]}`,
    imap_port: input.imapPort || 993,
  });
  if (existing) {
    db.prepare(
      `UPDATE accounts SET provider = 'smtp', display_name = ?, status = 'active', health = 'healthy',
         encrypted_credentials = ?, daily_limit = ?, hourly_limit = ?, last_error = NULL, updated_at = ? WHERE id = ? AND user_id = ?`,
    ).run(displayName, encrypted, limits.daily, limits.hourly, now, id, userId);
  } else {
    db.prepare(
      `INSERT INTO accounts (id, user_id, provider, email, display_name, status, health, encrypted_credentials,
         daily_limit, hourly_limit, usage_day, usage_hour, created_at, updated_at)
       VALUES (?, ?, 'smtp', ?, ?, 'active', 'healthy', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      userId,
      email,
      displayName,
      encrypted,
      limits.daily,
      limits.hourly,
      new Date().toISOString().slice(0, 10),
      new Date().toISOString().slice(0, 13),
      now,
      now,
    );
  }
  return toAccountDTO(getAccountRow(userId, id)!);
}

export function markAccountError(accountId: string, message: string): void {
  getDb()
    .prepare(`UPDATE accounts SET health = 'error', last_error = ?, updated_at = ? WHERE id = ?`)
    .run(message.slice(0, 500), nowIso(), accountId);
}

export function setAccountSyncTime(accountId: string): void {
  getDb().prepare('UPDATE accounts SET last_sync_at = ?, updated_at = ? WHERE id = ?').run(nowIso(), nowIso(), accountId);
}
