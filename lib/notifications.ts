import { getDb, nowIso, parseJson } from './db';
import { newId } from './crypto';
import { DEFAULT_SETTINGS, type UserSettings } from './types';
import type { NotificationDTO } from './types';

export type NotificationType =
  | 'reply'
  | 'bounce'
  | 'account_disconnected'
  | 'account_error'
  | 'campaign_finished'
  | 'sending_error';

function settingFor(type: NotificationType, settings: UserSettings): boolean {
  const n = settings.notifications;
  switch (type) {
    case 'reply':
      return n.replies;
    case 'bounce':
      return n.bounces;
    case 'account_disconnected':
    case 'account_error':
      return n.accountIssues;
    case 'campaign_finished':
      return n.campaignUpdates;
    case 'sending_error':
      return n.sendingErrors;
    default:
      return true;
  }
}

export function notify(input: {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}): void {
  try {
    const db = getDb();
    const row = db.prepare('SELECT settings FROM users WHERE id = ?').get(input.userId) as { settings: string } | undefined;
    const parsed = parseJson<Partial<UserSettings>>(row?.settings, {});
    const settings: UserSettings = {
      notifications: { ...DEFAULT_SETTINGS.notifications, ...(parsed.notifications || {}) },
    };
    if (!settingFor(input.type, settings)) return;
    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    ).run(newId('ntf'), input.userId, input.type, input.title, input.body || '', input.link || '', nowIso());
  } catch (error) {
    console.error('[megascout:notify]', error);
  }
}

export function mapNotification(row: {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  is_read: number;
  created_at: string;
}): NotificationDTO {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}
