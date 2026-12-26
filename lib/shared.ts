import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const EMAIL_RE = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase().replace(/^mailto:/, '').replace(/[<>]/g, '');
}

export function isValidEmail(value: string): boolean {
  const email = normalizeEmail(value);
  if (!email || email.length > 254) return false;
  if (email.includes('..') || email.startsWith('.') || email.includes('.@')) return false;
  return EMAIL_RE.test(email);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

export function renderTemplate(template: string, vars: Record<string, string | undefined>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const value = vars[key];
    return value ? escapeHtml(value) : '';
  });
}

export function templateVars(input: { email?: string; first_name?: string; last_name?: string; company?: string }) {
  const firstName = (input.first_name || '').trim();
  const lastName = (input.last_name || '').trim();
  return {
    first_name: firstName || 'there',
    last_name: lastName,
    full_name: [firstName, lastName].filter(Boolean).join(' ') || 'there',
    email: input.email || '',
    company: (input.company || '').trim(),
  };
}

export function initials(nameOrEmail: string): string {
  const base = (nameOrEmail || '?').split('@')[0].replace(/[._-]+/g, ' ').trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] || email;
  return local
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

export function providerLabel(provider: string): string {
  switch (provider) {
    case 'gmail':
      return 'Gmail';
    case 'outlook':
      return 'Outlook';
    case 'smtp':
      return 'SMTP / IMAP';
    case 'demo':
      return 'Demo inbox';
    default:
      return provider;
  }
}

export function providerTone(provider: string): string {
  switch (provider) {
    case 'gmail':
      return 'bg-rose-50 text-rose-600 ring-rose-100';
    case 'outlook':
      return 'bg-sky-50 text-sky-600 ring-sky-100';
    case 'smtp':
      return 'bg-violet-50 text-violet-600 ring-violet-100';
    default:
      return 'bg-slate-100 text-slate-600 ring-slate-200';
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function truncate(value: string, max = 120): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}
