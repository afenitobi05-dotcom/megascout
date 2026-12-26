import { appUrl, createOAuthState } from './crypto';
import { getDb, nowIso } from './db';
import { ApiError } from './auth';
import { encryptCredentials, decryptCredentials, type AccountRow, type AccountCredentials } from './accounts';

export type OAuthProvider = 'gmail' | 'outlook';

export function oauthConfigured(provider: OAuthProvider): boolean {
  if (provider === 'gmail') return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET);
}

export function redirectUri(provider: OAuthProvider): string {
  return `${appUrl()}/api/accounts/callback/${provider}`;
}

export function buildAuthUrl(provider: OAuthProvider, userId: string, reconnect = false): string {
  if (!oauthConfigured(provider)) {
    throw new ApiError(
      400,
      provider === 'gmail'
        ? 'Gmail OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable it.'
        : 'Outlook OAuth is not configured yet. Add MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET to enable it.',
    );
  }
  const state = createOAuthState({ userId, provider, reconnect });
  if (provider === 'gmail') {
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      redirect_uri: redirectUri('gmail'),
      response_type: 'code',
      scope: 'openid email profile https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly',
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }
  const tenant = process.env.MICROSOFT_TENANT_ID || 'common';
  const params = new URLSearchParams({
    client_id: process.env.MICROSOFT_CLIENT_ID!,
    redirect_uri: redirectUri('outlook'),
    response_type: 'code',
    response_mode: 'query',
    scope: 'offline_access User.Read Mail.Send Mail.Read',
    state,
  });
  return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${params.toString()}`;
}

async function tokenRequest(provider: OAuthProvider, body: Record<string, string>): Promise<AccountCredentials> {
  const url =
    provider === 'gmail'
      ? 'https://oauth2.googleapis.com/token'
      : `https://login.microsoftonline.com/${process.env.MICROSOFT_TENANT_ID || 'common'}/oauth2/v2.0/token`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
    cache: 'no-store',
  });
  const data = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `${provider} token request failed.`);
  }
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in || 3600) * 1000,
    scope: data.scope,
  };
}

export async function exchangeOAuthCode(
  provider: OAuthProvider,
  code: string,
): Promise<{ email: string; displayName: string; credentials: AccountCredentials }> {
  if (!oauthConfigured(provider)) throw new Error('OAuth is not configured.');
  let tokens: AccountCredentials;
  if (provider === 'gmail') {
    tokens = await tokenRequest('gmail', {
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri('gmail'),
      grant_type: 'authorization_code',
    });
    const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      cache: 'no-store',
    });
    const profile = (await response.json().catch(() => ({}))) as { email?: string; name?: string };
    if (!profile.email) throw new Error('Could not read the Google account email.');
    return { email: profile.email.toLowerCase(), displayName: profile.name || profile.email, credentials: tokens };
  }

  tokens = await tokenRequest('outlook', {
    code,
    client_id: process.env.MICROSOFT_CLIENT_ID!,
    client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
    redirect_uri: redirectUri('outlook'),
    grant_type: 'authorization_code',
  });
  const response = await fetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,displayName', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    cache: 'no-store',
  });
  const profile = (await response.json().catch(() => ({}))) as {
    mail?: string;
    userPrincipalName?: string;
    displayName?: string;
  };
  const email = profile.mail || profile.userPrincipalName;
  if (!email) throw new Error('Could not read the Microsoft account email.');
  return { email: email.toLowerCase(), displayName: profile.displayName || email, credentials: tokens };
}

export async function getValidAccessToken(row: AccountRow, forceRefresh = false): Promise<string> {
  const provider = row.provider as OAuthProvider;
  if (provider !== 'gmail' && provider !== 'outlook') throw new ApiError(400, 'This account does not use OAuth.');
  const creds = decryptCredentials(row);
  if (!forceRefresh && creds.access_token && creds.expires_at && creds.expires_at > Date.now() + 60_000) {
    return creds.access_token;
  }
  if (!creds.refresh_token) {
    throw new Error(`${provider === 'gmail' ? 'Gmail' : 'Outlook'} access expired and no refresh token is stored. Reconnect the account.`);
  }
  if (!oauthConfigured(provider)) throw new Error(`${provider === 'gmail' ? 'Gmail' : 'Outlook'} OAuth is not configured.`);

  const refreshed =
    provider === 'gmail'
      ? await tokenRequest('gmail', {
          client_id: process.env.GOOGLE_CLIENT_ID!,
          client_secret: process.env.GOOGLE_CLIENT_SECRET!,
          refresh_token: creds.refresh_token,
          grant_type: 'refresh_token',
        })
      : await tokenRequest('outlook', {
          client_id: process.env.MICROSOFT_CLIENT_ID!,
          client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
          refresh_token: creds.refresh_token,
          grant_type: 'refresh_token',
          scope: 'offline_access User.Read Mail.Send Mail.Read',
        });

  const merged: AccountCredentials = {
    ...creds,
    ...refreshed,
    refresh_token: refreshed.refresh_token || creds.refresh_token,
  };
  getDb()
    .prepare('UPDATE accounts SET encrypted_credentials = ?, updated_at = ? WHERE id = ?')
    .run(encryptCredentials(merged), nowIso(), row.id);
  return merged.access_token!;
}
