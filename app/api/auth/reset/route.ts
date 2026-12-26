import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, hashPassword } from '@/lib/auth';
import { getDb, nowIso } from '@/lib/db';
import { sha256 } from '@/lib/crypto';
import { logEvent } from '@/lib/log';

const schema = z.object({
  token: z.string().min(10, 'This reset link is invalid.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[A-Za-z]/, 'Password must include a letter.')
    .regex(/[0-9]/, 'Password must include a number.'),
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const db = getDb();
    const hash = sha256(body.token);
    const reset = db
      .prepare('SELECT token_hash, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?')
      .get(hash) as { token_hash: string; user_id: string; expires_at: string; used_at: string | null } | undefined;
    if (!reset || reset.used_at || reset.expires_at < nowIso()) {
      throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.');
    }
    const tx = db.transaction(() => {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(body.password), reset.user_id);
      db.prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ?').run(nowIso(), hash);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(reset.user_id);
      db.prepare('DELETE FROM password_resets WHERE user_id = ? AND token_hash != ?').run(reset.user_id, hash);
    });
    tx();
    logEvent({ userId: reset.user_id, event: 'password_reset', message: 'Password was reset.' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
