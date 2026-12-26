import crypto from 'node:crypto';

const DEV_FALLBACK_SECRET = 'megascout-local-development-secret-change-me';

export function appSecret(): string {
  return process.env.APP_SECRET || DEV_FALLBACK_SECRET;
}

export function appUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

function encryptionKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (raw) {
    try {
      const decoded = Buffer.from(raw, 'base64');
      if (decoded.length === 32) return decoded;
    } catch {
      // Fall through to the derived key.
    }
  }
  return crypto.createHash('sha256').update(`${appSecret()}:credentials`).digest();
}

export function encryptJson(value: unknown): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join('.');
}

export function decryptJson<T>(payload: string | null | undefined): T | null {
  if (!payload) return null;
  try {
    const [version, ivRaw, tagRaw, dataRaw] = payload.split('.');
    if (version !== 'v1' || !ivRaw || !tagRaw || !dataRaw) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivRaw, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagRaw, 'base64url'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataRaw, 'base64url')), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(9).toString('hex')}`;
}

function sign(value: string): string {
  return crypto.createHmac('sha256', appSecret()).update(value).digest('base64url');
}

export function signedToken(payload: Record<string, unknown>): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${data}.${sign(data)}`;
}

export function verifySignedToken<T extends Record<string, unknown>>(token: string | null | undefined): T | null {
  if (!token) return null;
  const [data, signature] = token.split('.');
  if (!data || !signature) return null;
  const expected = sign(data);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function createOAuthState(input: { userId: string; provider: string; reconnect?: boolean }): string {
  return signedToken({ ...input, kind: 'oauth', exp: Date.now() + 10 * 60 * 1000, nonce: randomToken(8) });
}

export function verifyOAuthState(token: string | null) {
  const payload = verifySignedToken<{
    kind?: string;
    userId?: string;
    provider?: string;
    reconnect?: boolean;
    exp?: number;
  }>(token);
  if (!payload || payload.kind !== 'oauth' || !payload.userId || !payload.provider) return null;
  if (!payload.exp || payload.exp < Date.now()) return null;
  return payload as { userId: string; provider: string; reconnect?: boolean };
}

export function unsubscribeToken(userId: string, email: string): string {
  return signedToken({ kind: 'unsub', u: userId, e: email.toLowerCase(), exp: Date.now() + 1000 * 60 * 60 * 24 * 365 });
}

export function verifyUnsubscribeToken(token: string | null | undefined): { userId: string; email: string } | null {
  const payload = verifySignedToken<{ kind?: string; u?: string; e?: string; exp?: number }>(token);
  if (!payload || payload.kind !== 'unsub' || !payload.u || !payload.e) return null;
  if (!payload.exp || payload.exp < Date.now()) return null;
  return { userId: payload.u, email: payload.e };
}
