'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Mail, MailCheck } from 'lucide-react';
import { AuthShell } from '@/components/auth-shell';
import { Button, Input, FieldLabel, buttonStyles } from '@/components/ui';
import { api } from '@/lib/client';

type ForgotResponse = { ok: boolean; resetUrl?: string; emailConfigured: boolean; message: string };

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ForgotResponse | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await api<ForgotResponse>('/api/auth/forgot', { method: 'POST', json: { email } });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request a reset link.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell>
      {result ? (
        <div>
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
            <MailCheck className="h-5 w-5" />
          </div>
          <h2 className="text-[28px] font-bold tracking-tight text-navy-900">Check your inbox</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            If an account exists for <span className="font-semibold text-slate-700">{email}</span>, a password reset link is ready. The link expires in 30 minutes.
          </p>

          {result.resetUrl ? (
            <div className="mt-5 rounded-2xl border border-brand-100 bg-brand-50/70 p-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <div>
                  <p className="text-sm font-semibold text-navy-900">Email delivery is not set up on this server</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                    For this local workspace, open the reset link directly. In production, add SMTP settings and the link is emailed instead.
                  </p>
                </div>
              </div>
              <Link href={result.resetUrl.replace(/^https?:\/\/[^/]+/, '')} className={buttonStyles('primary', 'md', 'mt-3.5 w-full')}>
                Open reset link
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : null}

          <Link href="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand-600 transition hover:text-brand-700">
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>
        </div>
      ) : (
        <div>
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
            <Mail className="h-5 w-5" />
          </div>
          <h2 className="text-[28px] font-bold tracking-tight text-navy-900">Reset your password</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            Enter the email linked to your workspace. We will send you a secure link to choose a new password.
          </p>

          {error ? (
            <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <FieldLabel htmlFor="email">Work email</FieldLabel>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="pl-10"
                  required
                />
              </div>
            </div>
            <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
              Send reset link
              {!loading ? <ArrowRight className="h-4 w-4" /> : null}
            </Button>
          </form>

          <Link href="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand-600 transition hover:text-brand-700">
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
