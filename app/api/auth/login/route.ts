import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSession, errorResponse, verifyPassword, ApiError, mergeSettings } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { normalizeEmail } from '@/lib/shared';
import { logEvent } from '@/lib/log';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const email = normalizeEmail(body.email);
    const user = getDb()
      .prepare('SELECT id, name, email, password_hash, signature, settings, created_at FROM users WHERE email = ?')
      .get(email) as
      | { id: string; name: string; email: string; password_hash: string; signature: string; settings: string; created_at: string }
      | undefined;
    if (!user || !verifyPassword(body.password, user.password_hash)) {
      throw new ApiError(401, 'Email or password is incorrect.');
    }
    await createSession(user.id);
    logEvent({ userId: user.id, event: 'user_login', message: `${email} signed in.` });
    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, signature: user.signature, settings: mergeSettings(user.settings), createdAt: user.created_at },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
