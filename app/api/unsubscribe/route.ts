import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse } from '@/lib/auth';
import { verifyUnsubscribeToken } from '@/lib/crypto';
import { getDb, nowIso } from '@/lib/db';
import { newId } from '@/lib/crypto';
import { logEvent } from '@/lib/log';

const schema = z.object({ token: z.string().min(10, 'This unsubscribe link is invalid.') });

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const payload = verifyUnsubscribeToken(body.token);
    if (!payload) throw new ApiError(400, 'This unsubscribe link is invalid or has expired.');
    getDb()
      .prepare(
        `INSERT INTO suppressions (id, user_id, email, reason, created_at) VALUES (?, ?, ?, 'unsubscribed', ?)
         ON CONFLICT(user_id, email) DO NOTHING`,
      )
      .run(newId('sup'), payload.userId, payload.email, nowIso());
    logEvent({ userId: payload.userId, event: 'recipient_unsubscribed', message: `${payload.email} unsubscribed.` });
    return NextResponse.json({ ok: true, email: payload.email });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, 'This unsubscribe link is invalid.'));
    return errorResponse(error);
  }
}
