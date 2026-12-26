import { getDb } from './db';
import { isValidEmail, normalizeEmail } from './shared';
import type { RecipientInput } from './types';

export function cleanRecipients(input: RecipientInput[]): RecipientInput[] {
  const seen = new Set<string>();
  const clean: RecipientInput[] = [];
  for (const raw of input) {
    const email = normalizeEmail(raw.email || '');
    if (!isValidEmail(email) || seen.has(email)) continue;
    seen.add(email);
    clean.push({
      email,
      first_name: (raw.first_name || '').trim().slice(0, 80),
      last_name: (raw.last_name || '').trim().slice(0, 80),
      company: (raw.company || '').trim().slice(0, 120),
    });
  }
  return clean;
}

export function listSummaries(userId: string) {
  return getDb()
    .prepare(
      `SELECT l.id, l.name, l.created_at, l.updated_at, COUNT(r.id) AS total
       FROM recipient_lists l LEFT JOIN recipients r ON r.list_id = l.id
       WHERE l.user_id = ? GROUP BY l.id ORDER BY l.updated_at DESC`,
    )
    .all(userId) as { id: string; name: string; created_at: string; updated_at: string; total: number }[];
}
