import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { getDb, nowIso } from './db';
import { getValidAccessToken } from './oauth';
import { decryptCredentials, isDemoAccount, markAccountError, type AccountRow, type AccountCredentials } from './accounts';
import { htmlToText } from './shared';
import { logEvent } from './log';

export type MailAttachment = {
  name: string;
  mimeType: string;
  contentBase64: string;
};

export type SendMailInput = {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: MailAttachment[];
};

function encodeHeader(value: string): string {
  if (/^[\x20-\x7E]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function formatAddress(email: string, name?: string): string {
  if (!name) return `<${email}>`;
  const safe = name.replace(/["\\\r\n]/g, ' ').trim();
  return `"${encodeHeader(safe)}" <${email}>`;
}

function splitBase64(base64: string): string {
  return base64.replace(/(.{76})/g, '$1\r\n');
}

function buildRawMime(fromEmail: string, fromName: string, mail: SendMailInput): string {
  const boundary = `mc_${crypto.randomBytes(12).toString('hex')}`;
  const altBoundary = `mc_alt_${crypto.randomBytes(8).toString('hex')}`;
  const text = mail.text || htmlToText(mail.html);
  const headers = [
    `From: ${formatAddress(fromEmail, fromName)}`,
    `To: ${formatAddress(mail.to, mail.toName)}`,
    `Subject: ${encodeHeader(mail.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${fromEmail.split('@')[1] || 'megascout.local'}>`,
    'MIME-Version: 1.0',
  ];
  const parts: string[] = [];
  const alt = [
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    splitBase64(Buffer.from(text, 'utf8').toString('base64')),
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    splitBase64(Buffer.from(mail.html, 'utf8').toString('base64')),
    `--${altBoundary}--`,
  ].join('\r\n');

  if (!mail.attachments?.length) {
    headers.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`, '', alt);
    return headers.join('\r\n');
  }

  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`, '');
  parts.push(`--${boundary}`, 'Content-Type: multipart/alternative; boundary="' + altBoundary + '"', '', alt);
  for (const attachment of mail.attachments) {
    parts.push(
      `--${boundary}`,
      `Content-Type: ${attachment.mimeType || 'application/octet-stream'}; name="${encodeHeader(attachment.name)}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${encodeHeader(attachment.name)}"`,
      '',
      splitBase64(attachment.contentBase64),
    );
  }
  parts.push(`--${boundary}--`);
  return headers.join('\r\n') + parts.join('\r\n');
}

async function sendViaGmail(row: AccountRow, mail: SendMailInput): Promise<string> {
  const attempt = async (forceRefresh: boolean) => {
    const token = await getValidAccessToken(row, forceRefresh);
    const raw = buildRawMime(row.email, row.display_name || row.email, mail).replace(/\r?\n/g, '\r\n');
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: Buffer.from(raw, 'utf8').toString('base64url') }),
      cache: 'no-store',
    });
    if (response.status === 401 && !forceRefresh) return null;
    const data = (await response.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!response.ok || !data.id) throw new Error(data.error?.message || `Gmail rejected the message (${response.status}).`);
    return data.id;
  };
  const id = (await attempt(false)) ?? (await attempt(true));
  if (!id) throw new Error('Gmail authentication failed. Reconnect the account.');
  return id;
}

async function sendViaOutlook(row: AccountRow, mail: SendMailInput): Promise<string> {
  const attempt = async (forceRefresh: boolean) => {
    const token = await getValidAccessToken(row, forceRefresh);
    const payload = {
      message: {
        subject: mail.subject,
        body: { contentType: 'HTML', content: mail.html },
        toRecipients: [{ emailAddress: { address: mail.to, name: mail.toName || mail.to } }],
        attachments: (mail.attachments || []).map((attachment) => ({
          '@odata.type': '#microsoft.graph.fileAttachment',
          name: attachment.name,
          contentType: attachment.mimeType || 'application/octet-stream',
          contentBytes: attachment.contentBase64,
        })),
      },
      saveToSentItems: true,
    };
    const response = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
    if (response.status === 401 && !forceRefresh) return null;
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
      throw new Error(data.error?.message || `Outlook rejected the message (${response.status}).`);
    }
    return `outlook-${crypto.randomUUID()}`;
  };
  const id = (await attempt(false)) ?? (await attempt(true));
  if (!id) throw new Error('Outlook authentication failed. Reconnect the account.');
  return id;
}

async function sendViaSmtp(row: AccountRow, mail: SendMailInput): Promise<string> {
  const creds = decryptCredentials(row);
  if (!creds.host || !creds.port || !creds.user || !creds.pass) {
    throw new Error('SMTP credentials are missing. Reconnect this account.');
  }
  const transporter = nodemailer.createTransport({
    host: creds.host,
    port: creds.port,
    secure: Boolean(creds.secure),
    auth: { user: creds.user, pass: creds.pass },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 25_000,
  });
  try {
    const info = await transporter.sendMail({
      from: { name: row.display_name || row.email, address: row.email },
      to: mail.toName ? { name: mail.toName, address: mail.to } : mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text || htmlToText(mail.html),
      attachments: (mail.attachments || []).map((attachment) => ({
        filename: attachment.name,
        contentType: attachment.mimeType,
        content: Buffer.from(attachment.contentBase64, 'base64'),
      })),
    });
    return info.messageId || `smtp-${crypto.randomUUID()}`;
  } finally {
    transporter.close();
  }
}

export async function sendMailWithAccount(row: AccountRow, mail: SendMailInput): Promise<{ providerMessageId: string }> {
  try {
    if (isDemoAccount(row)) {
      // Demo inboxes never contact an external mail server.
      return { providerMessageId: `demo-${crypto.randomUUID()}` };
    }
    let providerMessageId: string;
    if (row.provider === 'gmail') providerMessageId = await sendViaGmail(row, mail);
    else if (row.provider === 'outlook') providerMessageId = await sendViaOutlook(row, mail);
    else if (row.provider === 'smtp') providerMessageId = await sendViaSmtp(row, mail);
    else throw new Error(`Unsupported email provider: ${row.provider}`);
    return { providerMessageId };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown sending error.';
    if (row.provider !== 'smtp' || /auth|credentials|login/i.test(message)) {
      markAccountError(row.id, message);
    }
    logEvent({ userId: row.user_id, level: 'error', event: 'send_failed', message, meta: { accountId: row.id } });
    throw error;
  }
}

type SmtpConfig = {
  host?: string;
  port?: string;
  secure?: string;
  user?: string;
  pass?: string;
  from?: string;
};

export function passwordResetEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<boolean> {
  if (!passwordResetEmailConfigured()) return false;
  const cfg: SmtpConfig = {
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT || '587',
    secure: process.env.SMTP_SECURE || 'false',
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM || 'MegaScout <no-reply@megascout.app>',
  };
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: Number(cfg.port),
    secure: cfg.secure === 'true',
    auth: { user: cfg.user, pass: cfg.pass },
  });
  try {
    await transporter.sendMail({
      from: cfg.from,
      to,
      subject: 'Reset your MegaScout password',
      text: `Reset your MegaScout password using this link (valid for 30 minutes):\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.6"><h2>Reset your password</h2><p>Use the button below to choose a new password. This link expires in 30 minutes.</p><p><a href="${resetUrl}" style="display:inline-block;background:#0b1736;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none">Reset password</a></p><p style="color:#64748b;font-size:12px">If you did not request this, you can ignore this email.</p></div>`,
    });
    return true;
  } catch (error) {
    logEvent({ level: 'error', event: 'password_reset_email', message: error instanceof Error ? error.message : 'send error' });
    return false;
  } finally {
    transporter.close();
  }
}

export function getDbTimestamp(): string {
  return nowIso();
}

export function credentialsForDebug(row: AccountRow): AccountCredentials {
  return decryptCredentials(row);
}
