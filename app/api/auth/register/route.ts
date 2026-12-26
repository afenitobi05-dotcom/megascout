import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSession, errorResponse, hashPassword, ApiError } from '@/lib/auth';
import { getDb, nowIso } from '@/lib/db';
import { newId } from '@/lib/crypto';
import { DEFAULT_SETTINGS } from '@/lib/types';
import { normalizeEmail } from '@/lib/shared';
import { logEvent } from '@/lib/log';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(80, 'Name is too long.'),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(200, 'Password is too long.')
    .regex(/[A-Za-z]/, 'Password must include a letter.')
    .regex(/[0-9]/, 'Password must include a number.'),
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const email = normalizeEmail(body.email);
    const db = getDb();
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      throw new ApiError(409, 'An account with this email already exists. Sign in instead.');
    }
    const id = newId('usr');
    db.prepare(
      'INSERT INTO users (id, name, email, password_hash, signature, settings, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, body.name, email, hashPassword(body.password), '', JSON.stringify(DEFAULT_SETTINGS), nowIso());
    await createSession(id);
    logEvent({ userId: id, event: 'user_registered', message: `New account created for ${email}.` });
    return NextResponse.json({
      user: { id, name: body.name, email, signature: '', settings: DEFAULT_SETTINGS, createdAt: nowIso() },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
