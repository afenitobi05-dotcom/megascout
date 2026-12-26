import { NextResponse } from 'next/server';
import { ApiError, errorResponse } from '@/lib/auth';
import { ACCOUNT_LIMIT, accountLimitFor, encryptCredentials } from '@/lib/accounts';
import { verifyOAuthState } from '@/lib/crypto';
import { exchangeOAuthCode, type OAuthProvider } from '@/lib/oauth';
import { getDb, nowIso } from '@/lib/db';
import { newId } from '@/lib/crypto';
import { wakeWorker } from '@/lib/worker';
import { logEvent } from '@/lib/log';

export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  const origin = new URL(request.url).origin;
  const fail = (message: string) => NextResponse.redirect(`${origin}/accounts?error=${encodeURIComponent(message)}`);

  try {
    if (provider !== 'gmail' && provider !== 'outlook') return fail('Unsupported email provider.');
    const url = new URL(request.url);
    const oauthError = url.searchParams.get('error');
    if (oauthError) return fail(url.searchParams.get('error_description') || `Sign-in was cancelled (${oauthError}).`);
    const code = url.searchParams.get('code');
    const state = verifyOAuthState(url.searchParams.get('state'));
    if (!code || !state || state.provider !== provider) return fail('The sign-in request expired. Please try again.');

    const result = await exchangeOAuthCode(provider as OAuthProvider, code);
    const db = getDb();
    const email = result.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM accounts WHERE user_id = ? AND email = ?').get(state.userId, email) as
      | { id: string }
      | undefined;
    const limits = accountLimitFor(provider);
    const now = nowIso();

    if (existing) {
      db.prepare(
        `UPDATE accounts SET provider = ?, display_name = ?, status = 'active', health = 'healthy', encrypted_credentials = ?,
           daily_limit = ?, hourly_limit = ?, last_error = NULL, last_sync_at = NULL, updated_at = ? WHERE id = ? AND user_id = ?`,
      ).run(provider, result.displayName, encryptCredentials(result.credentials), limits.daily, limits.hourly, now, existing.id, state.userId);
      logEvent({ userId: state.userId, event: 'account_reconnected', message: `${email} connected through ${provider} OAuth.`, meta: { accountId: existing.id } });
    } else {
      const count = (db.prepare('SELECT COUNT(*) AS count FROM accounts WHERE user_id = ?').get(state.userId) as { count: number }).count;
      if (count >= ACCOUNT_LIMIT) return fail(`You can connect up to ${ACCOUNT_LIMIT} email accounts. Disconnect one before adding another.`);
      const id = newId('acc');
      db.prepare(
        `INSERT INTO accounts (id, user_id, provider, email, display_name, status, health, encrypted_credentials,
           daily_limit, hourly_limit, usage_day, usage_hour, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'active', 'healthy', ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        state.userId,
        provider,
        email,
        result.displayName,
        encryptCredentials(result.credentials),
        limits.daily,
        limits.hourly,
        now.slice(0, 10),
        now.slice(0, 13),
        now,
        now,
      );
      logEvent({ userId: state.userId, event: 'account_connected', message: `${email} connected through ${provider} OAuth.`, meta: { accountId: id } });
    }

    wakeWorker();
    return NextResponse.redirect(`${origin}/accounts?connected=${encodeURIComponent(email)}`);
  } catch (error) {
    const message = error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Could not connect the account.';
    return fail(message);
  }
}
