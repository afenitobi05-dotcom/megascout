import { getDb, nowIso } from './db';
import { newId } from './crypto';

export function logEvent(input: {
  userId?: string | null;
  level?: 'info' | 'warn' | 'error';
  event: string;
  message: string;
  meta?: unknown;
}) {
  try {
    getDb()
      .prepare(
        `INSERT INTO logs (id, user_id, level, event, message, meta, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        newId('log'),
        input.userId || null,
        input.level || 'info',
        input.event,
        input.message.slice(0, 2000),
        input.meta === undefined ? null : JSON.stringify(input.meta).slice(0, 8000),
        nowIso(),
      );
  } catch (error) {
    console.error('[megascout:log]', input.event, input.message, error);
  }
  if (input.level === 'error') {
    console.error(`[megascout:${input.event}]`, input.message);
  }
}
