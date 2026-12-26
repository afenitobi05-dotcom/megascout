'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { AuthShell } from '@/components/auth-shell';
import { Button, Input, FieldLabel } from '@/components/ui';
import { api } from '@/lib/client';
import { cn } from '@/lib/shared';

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const rules = useMemo(
    () => [
      { label: 'At least 8 characters', ok: password.length >= 8 },
      { label: 'Includes a letter and a number', ok: /[A-Za-z]/.test(password) && /[0-9]/.test(password) },
      { label: 'Passwords match', ok: password.length > 0 && password === confirm },
    ],
    [password, confirm],
  );

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (!token) {
      setError('This reset link is missing a token. Request a new link.');
      return;
    }
    if (!rules.every((rule) => rule.ok)) {
      setError('Check the password requirements below.');
      return;
    }
    setLoading(true);
    try {
      await api('/api/auth/reset', { method: 'POST', json: { token, password } });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset your password.');
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <h2 className="text-[28px] font-bold tracking-tight text-navy-900">Password updated</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Your password is changed and old sessions are signed out. Sign in with your new password to open your workspace.
        </p>
        <Button variant="primary" size="lg" className="mt-6 w-full" onClick={() => router.push('/login')}>
          Continue to sign in
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
        <Lock className="h-5 w-5" />
      </div>
      <h2 className="text-[28px] font-bold tracking-tight text-navy-900">Choose a new password</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">Make it strong and unique to MegaScout.</p>

      {!token ? (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This link is missing its reset token.{' '}
            <Link href="/forgot-password" className="font-semibold underline">
              Request a new link
            </Link>
            .
          </span>
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <FieldLabel htmlFor="password">New password</FieldLabel>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="pl-10 pr-11"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-700"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div>
          <FieldLabel htmlFor="confirm">Confirm new password</FieldLabel>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repeat your new password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className="pl-10"
              required
            />
          </div>
        </div>
        <div className="space-y-1.5">
          {rules.map((rule) => (
            <span key={rule.label} className={cn('flex items-center gap-2 text-xs', rule.ok ? 'font-medium text-emerald-600' : 'text-slate-400')}>
              <span className={cn('flex h-4 w-4 items-center justify-center rounded-full', rule.ok ? 'bg-emerald-100' : 'bg-slate-100')}>
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
              {rule.label}
            </span>
          ))}
        </div>
        <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
          Update password
          {!loading ? <ArrowRight className="h-4 w-4" /> : null}
        </Button>
      </form>

      <Link href="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand-600 transition hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" />
        Back to sign in
      </Link>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-slate-100" />}>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
