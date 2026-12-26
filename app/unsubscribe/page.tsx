'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, MailX, ShieldCheck } from 'lucide-react';
import { Brand } from '@/components/brand';
import { Button, Spinner } from '@/components/ui';
import { api } from '@/lib/client';

function UnsubscribeContent() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error' | 'cancelled'>('idle');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');

  async function handleUnsubscribe() {
    if (!token) {
      setStatus('error');
      setMessage('This unsubscribe link is missing its token. Use the link from the email you received.');
      return;
    }
    setStatus('loading');
    setMessage('');
    try {
      const result = await api<{ ok: boolean; email: string }>('/api/unsubscribe', { method: 'POST', json: { token } });
      setEmail(result.email);
      setStatus('done');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'This unsubscribe link is invalid or has expired.');
      setStatus('error');
    }
  }

  return (
    <div className="bg-grid-light relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#f5f7fb] px-4 py-10">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[620px] -translate-x-1/2 rounded-full bg-brand-100/60 blur-[100px]" />
      <div className="relative w-full max-w-[520px]">
        <div className="mb-6 flex justify-center">
          <Brand size="md" />
        </div>
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-lift sm:p-9">
          {status === 'done' ? (
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-navy-900">You are unsubscribed</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                <span className="font-semibold text-slate-700">{email}</span> has been removed from future campaigns sent through this workspace.
              </p>
              <div className="mt-5 rounded-2xl bg-slate-50 px-4 py-3.5 text-left text-xs leading-relaxed text-slate-500">
                The sender may still contact you about an active conversation or a request you make directly. This change can take effect immediately for all new campaigns.
              </div>
              <p className="mt-6 text-xs text-slate-400">You can close this page now.</p>
            </div>
          ) : status === 'cancelled' ? (
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-navy-900">No changes made</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">You will stay subscribed to this sender. You can close this page.</p>
            </div>
          ) : (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
                <MailX className="h-7 w-7" />
              </div>
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-navy-900">Unsubscribe from these emails?</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                Confirm below and the sender will not include you in future campaigns. You do not need an account, and you will not be asked to log in.
              </p>

              {status === 'error' ? (
                <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{message}</span>
                </div>
              ) : null}

              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
                <Button variant="secondary" size="lg" className="flex-1" onClick={() => setStatus('cancelled')} disabled={status === 'loading'}>
                  Keep me subscribed
                </Button>
                <Button variant="danger" size="lg" className="flex-1" loading={status === 'loading'} onClick={() => void handleUnsubscribe()}>
                  {status === 'loading' ? 'Unsubscribing…' : 'Unsubscribe me'}
                </Button>
              </div>
              <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                This link is unique to one email address and expires after one year. Every campaign sent through MegaScout includes this option.
              </p>
            </>
          )}
        </div>
        <p className="mt-5 text-center text-[11px] text-slate-400">Powered by MegaScout · Responsible outreach starts with an easy way out.</p>
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb]">
          <Spinner />
        </div>
      }
    >
      <UnsubscribeContent />
    </Suspense>
  );
}
