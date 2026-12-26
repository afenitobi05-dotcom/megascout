'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react';
import { AuthShell } from '@/components/auth-shell';
import { Button, Input, FieldLabel } from '@/components/ui';
import { api } from '@/lib/client';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api('/api/auth/login', { method: 'POST', json: { email, password } });
      window.location.assign('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
      setLoading(false);
    }
  }

  async function handleDemo() {
    setError('');
    setDemoLoading(true);
    try {
      await api('/api/auth/demo', { method: 'POST' });
      window.location.assign('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the demo workspace.');
      setDemoLoading(false);
    }
  }

  return (
    <AuthShell>
      <div>
        <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-700">
          Welcome back
        </div>
        <h2 className="text-[28px] font-bold tracking-tight text-navy-900">Sign in to MegaScout</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Pick up where you left off — your inboxes, campaigns, and replies are waiting.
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
            <FieldLabel htmlFor="password">
              Password
            </FieldLabel>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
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

          <div className="flex items-center justify-between pt-0.5 text-[13px]">
            <label className="flex cursor-pointer items-center gap-2 text-slate-500">
              <input type="checkbox" defaultChecked className="h-3.5 w-3.5 rounded border-slate-300" />
              Keep me signed in
            </label>
            <Link href="/forgot-password" className="font-semibold text-brand-600 transition hover:text-brand-700">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" variant="primary" size="lg" loading={loading} className="mt-1 w-full">
            Sign in
            {!loading ? <ArrowRight className="h-4 w-4" /> : null}
          </Button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">or try it first</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <Button type="button" variant="secondary" size="lg" loading={demoLoading} onClick={handleDemo} icon={Sparkles} className="w-full">
          Explore the demo workspace
        </Button>
        <p className="mt-2.5 text-center text-xs leading-relaxed text-slate-400">
          No sign-up needed. Loads sample inboxes, campaigns, and replies.
        </p>

        <p className="mt-7 text-center text-sm text-slate-500">
          New to MegaScout?{' '}
          <Link href="/register" className="font-semibold text-brand-600 transition hover:text-brand-700">
            Create a free account
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
