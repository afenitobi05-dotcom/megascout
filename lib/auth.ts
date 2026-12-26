import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { getDb, nowIso, parseJson } from './db';
import { randomToken, sha256 } from './crypto';
import { DEFAULT_SETTINGS, type SessionUser, type UserSettings } from './types';

export const SESSION_COOKIE = 'megascout_session';
const SESSION_DAYS = 30;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(password, hash);
  } catch {
    return false;
  }
}

export function mergeSettings(raw: unknown): UserSettings {
  const parsed = parseJson<Partial<UserSettings>>(raw, {});
  return {
    notifications: {
      ...DEFAULT_SETTINGS.notifications,
      ...(parsed.notifications || {}),
    },
  };
}

type UserRow = {
  id: string;
  name: string;
  email: string;
  signature: string;
  settings: string;
  created_at: string;
};

function toSessionUser(row: UserRow): SessionUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    signature: row.signature || '',
    settings: mergeSettings(row.settings),
    createdAt: row.created_at,
  };
}

export async function createSession(userId: string): Promise<void> {
  const token = randomToken(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  getDb()
    .prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .run(sha256(token), userId, expires.toISOString(), nowIso());

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires,
  });
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const db = getDb();
    const session = db
      .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
      .get(sha256(token)) as { user_id: string; expires_at: string } | undefined;
    if (!session) return null;
    if (session.expires_at < nowIso()) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
      return null;
    }
    const user = db
      .prepare('SELECT id, name, email, signature, settings, created_at FROM users WHERE id = ?')
      .get(session.user_id) as UserRow | undefined;
    return user ? toSessionUser(user) : null;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, 'Your session has expired. Please sign in again.');
  return user;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  }
  store.delete(SESSION_COOKIE);
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json({ error: error.issues[0]?.message || 'Invalid request.' }, { status: 400 });
  }
  const message = error instanceof Error ? error.message : 'Unexpected error.';
  if (/UNIQUE constraint failed/i.test(message)) {
    return NextResponse.json({ error: 'That record already exists.' }, { status: 409 });
  }
  console.error('[megascout:api]', error);
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}
