import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse } from '@/lib/auth';
import { getDb, nowIso } from '@/lib/db';
import { appUrl, randomToken, sha256 } from '@/lib/crypto';
import { passwordResetEmailConfigured, sendPasswordResetEmail } from '@/lib/mailer';
import { normalizeEmail } from '@/lib/shared';
import { logEvent } from '@/lib/log';

const schema = z.object({ email: z.string().trim().email('Enter a valid email address.') });

export async function POST(request: Request) {
  try {
    const { email: rawEmail } = schema.parse(await request.json());
    const email = normalizeEmail(rawEmail);
    const db = getDb();
    const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email) as { id: string; email: string } | undefined;
    const response: { ok: true; resetUrl?: string; emailConfigured: boolean; message: string } = {
      ok: true,
      emailConfigured: passwordResetEmailConfigured(),
      message: 'If an account exists for that email, a reset link has been created.',
    };

    if (user) {
      const token = randomToken(32);
      db.prepare(
        'INSERT INTO password_resets (token_hash, user_id, expires_at, used_at, created_at) VALUES (?, ?, ?, NULL, ?)',
      ).run(sha256(token), user.id, new Date(Date.now() + 30 * 60 * 1000).toISOString(), nowIso());
      const resetUrl = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
      let emailed = false;
      if (passwordResetEmailConfigured()) emailed = await sendPasswordResetEmail(email, resetUrl);
      const exposeLink = process.env.NODE_ENV !== 'production' || process.env.EXPOSE_RESET_LINK === 'true';
      if (!emailed && exposeLink) response.resetUrl = resetUrl;
      logEvent({ userId: user.id, event: 'password_reset_requested', message: emailed ? 'Reset email sent.' : 'Reset link generated (email delivery not configured).' });
    }
    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Enter a valid email address.'));
    return errorResponse(error);
  }
}
