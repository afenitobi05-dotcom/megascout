'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, Check, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { AuthShell } from '@/components/auth-shell';
import { Button, Input, FieldLabel } from '@/components/ui';
import { api } from '@/lib/client';
import { cn } from '@/lib/shared';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const rules = useMemo(
    () => [
      { label: 'At least 8 characters', ok: password.length >= 8 },
      { label: 'Includes a letter and a number', ok: /[A-Za-z]/.test(password) && /[0-9]/.test(password) },
    ],
    [password],
  );

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (!rules.every((rule) => rule.ok)) {
      setError('Choose a password that meets both requirements.');
      return;
    }
    setLoading(true);
    try {
      await api('/api/auth/register', { method: 'POST', json: { name, email, password } });
      window.location.assign('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account.');
      setLoading(false);
    }
  }

  return (
    <AuthShell>
      <div>
        <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-700">
          Start free
        </div>
        <h2 className="text-[28px] font-bold tracking-tight text-navy-900">Create your workspace</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          One private dashboard for every sending account, campaign, and reply.
        </p>

        {error ? (
          <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <FieldLabel htmlFor="name">Full name</FieldLabel>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="name"
                name="name"
                autoComplete="name"
                placeholder="Alex Morgan"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="pl-10"
                required
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="email">Work email</FieldLabel>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="email"
                name="email"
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
          <div>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="password"
                name="password"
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
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
              {rules.map((rule) => (
                <span
                  key={rule.label}
                  className={cn('inline-flex items-center gap-1.5 text-xs', rule.ok ? 'font-medium text-emerald-600' : 'text-slate-400')}
                >
                  <span className={cn('flex h-3.5 w-3.5 items-center justify-center rounded-full', rule.ok ? 'bg-emerald-100' : 'bg-slate-100')}>
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                  {rule.label}
                </span>
              ))}
            </div>
          </div>

          <Button type="submit" variant="primary" size="lg" loading={loading} className="mt-1 w-full">
            Create free account
            {!loading ? <ArrowRight className="h-4 w-4" /> : null}
          </Button>
        </form>

        <p className="mt-4 text-center text-[11.5px] leading-relaxed text-slate-400">
          By creating an account you agree to use MegaScout for permission-based or otherwise lawful email outreach only.
        </p>

        <p className="mt-5 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-brand-600 transition hover:text-brand-700">
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
