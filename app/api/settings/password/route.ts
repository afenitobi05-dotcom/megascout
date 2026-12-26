import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, hashPassword, requireUser, verifyPassword } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { logEvent } from '@/lib/log';

const schema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .regex(/[A-Za-z]/, 'New password must include a letter.')
    .regex(/[0-9]/, 'New password must include a number.'),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = schema.parse(await request.json());
    const db = getDb();
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string };
    if (!verifyPassword(body.currentPassword, row.password_hash)) {
      throw new ApiError(400, 'Current password is incorrect.');
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(body.newPassword), user.id);
    logEvent({ userId: user.id, event: 'password_changed', message: 'Password changed from settings.' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Invalid password.'));
    return errorResponse(error);
  }
}
