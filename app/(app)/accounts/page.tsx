'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Info,
  KeyRound,
  Link2,
  Mail,
  Plug,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unplug,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  ProviderMark,
  Skeleton,
} from '@/components/ui';
import { api, useApi } from '@/lib/client';
import { formatRelative, percent } from '@/lib/format';
import { cn, providerLabel } from '@/lib/shared';
import type { AccountDTO } from '@/lib/types';

type AccountsResponse = {
  accounts: AccountDTO[];
  limit: number;
  oauth: { gmail: boolean; outlook: boolean };
};

type Tab = 'oauth' | 'demo' | 'smtp';

function AccountStatus({ account }: { account: AccountDTO }) {
  if (account.status === 'disconnected') {
    return (
      <Badge tone="rose" dot>
        Disconnected
      </Badge>
    );
  }
  if (account.health === 'error') {
    return (
      <Badge tone="rose" dot>
        Error
      </Badge>
    );
  }
  if (account.health === 'warning') {
    return (
      <Badge tone="amber" dot>
        Near limit
      </Badge>
    );
  }
  return (
    <Badge tone="emerald" dot>
      Healthy
    </Badge>
  );
}

function AccountsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data, error, loading, refresh } = useApi<AccountsResponse>('/api/accounts', { refreshInterval: 15000 });
  const [connectOpen, setConnectOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('oauth');
  const [origin, setOrigin] = useState('');

  const [demoEmail, setDemoEmail] = useState('');
  const [demoName, setDemoName] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);

  const [smtp, setSmtp] = useState({
    email: '',
    displayName: '',
    host: '',
    port: '587',
    secure: false,
    user: '',
    pass: '',
    imapHost: '',
    imapPort: '993',
  });
  const [smtpLoading, setSmtpLoading] = useState(false);

  const [actionId, setActionId] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<AccountDTO | null>(null);
  const [disconnectLoading, setDisconnectLoading] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    const connected = searchParams.get('connected');
    const oauthError = searchParams.get('error');
    if (connected) {
      toast.success(`${connected} connected`, { description: 'Inbox sync has started. Replies will appear in your unified inbox.' });
      void refresh(true);
      router.replace('/accounts');
    } else if (oauthError) {
      toast.error('Could not connect the account', { description: oauthError });
      router.replace('/accounts');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accounts = data?.accounts || [];
  const activeAccounts = accounts.filter((account) => account.status === 'active' && account.health !== 'error');
  const limit = data?.limit || 20;
  const slotsFull = accounts.length >= limit;
  const sentToday = accounts.reduce((sum, account) => sum + account.sentToday, 0);
  const dailyCapacity = activeAccounts.reduce((sum, account) => sum + account.dailyLimit, 0);
  const hasDemo = accounts.some((account) => account.isDemo);

  function openConnect(initialTab: Tab = 'oauth') {
    if (slotsFull) {
      toast.error(`All ${limit} account slots are in use`, { description: 'Disconnect and remove an old account before connecting another.' });
      return;
    }
    setTab(initialTab);
    setConnectOpen(true);
  }

  async function handleDemoConnect(event: React.FormEvent) {
    event.preventDefault();
    setDemoLoading(true);
    try {
      await api('/api/accounts/demo', { method: 'POST', json: { email: demoEmail, displayName: demoName } });
      toast.success('Demo inbox connected', { description: `${demoEmail} can now send simulated campaigns and receive sample replies.` });
      setDemoEmail('');
      setDemoName('');
      setConnectOpen(false);
      await refresh(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not connect the demo inbox.');
    } finally {
      setDemoLoading(false);
    }
  }

  async function handleSmtpConnect(event: React.FormEvent) {
    event.preventDefault();
    setSmtpLoading(true);
    try {
      await api('/api/accounts/smtp', {
        method: 'POST',
        json: {
          email: smtp.email,
          displayName: smtp.displayName,
          host: smtp.host,
          port: Number(smtp.port),
          secure: smtp.secure,
          user: smtp.user,
          pass: smtp.pass,
          imapHost: smtp.imapHost,
          imapPort: Number(smtp.imapPort || 993),
        },
      });
      toast.success('SMTP / IMAP account connected', { description: `${smtp.email} is encrypted and ready to send.` });
      setSmtp({ email: '', displayName: '', host: '', port: '587', secure: false, user: '', pass: '', imapHost: '', imapPort: '993' });
      setConnectOpen(false);
      await refresh(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not connect the account.');
    } finally {
      setSmtpLoading(false);
    }
  }

  async function handleDisconnect() {
    if (!disconnectTarget) return;
    setDisconnectLoading(true);
    try {
      await api(`/api/accounts/${disconnectTarget.id}`, { method: 'PATCH', json: { action: 'disconnect' } });
      toast.success(`${disconnectTarget.email} disconnected`);
      setDisconnectTarget(null);
      await refresh(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not disconnect the account.');
    } finally {
      setDisconnectLoading(false);
    }
  }

  async function handleReconnect(account: AccountDTO) {
    setActionId(account.id);
    try {
      const result = await api<{ account?: AccountDTO; requiresOAuth?: boolean; url?: string; requiresCredentials?: boolean; email?: string }>(
        `/api/accounts/${account.id}`,
        { method: 'PATCH', json: { action: 'reconnect' } },
      );
      if (result.url) {
        window.location.href = result.url;
        return;
      }
      if (result.requiresCredentials) {
        setSmtp((current) => ({ ...current, email: result.email || account.email }));
        setTab('smtp');
        if (slotsFull) {
          // Reconnecting reuses the existing slot, so the modal is still allowed.
        }
        setConnectOpen(true);
        toast.info('Enter fresh SMTP and IMAP credentials to reconnect this account.');
      } else {
        toast.success(`${account.email} reconnected`);
        await refresh(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reconnect the account.');
    } finally {
      setActionId(null);
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Copy failed. Select the address and copy it manually.');
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Email Accounts"
        description="Connect the inboxes you send from. MegaScout rotates across them, respects provider limits, and watches each one for replies."
        actions={
          <>
            <Button variant="secondary" size="md" icon={RefreshCw} onClick={() => void refresh()} loading={loading && Boolean(data)}>
              Refresh
            </Button>
            <Button variant="primary" size="md" icon={Plus} onClick={() => openConnect()} disabled={slotsFull}>
              Connect account
            </Button>
          </>
        }
      />

      {error && !data ? <ErrorState message={error} onRetry={() => void refresh()} /> : null}

      {!data && loading ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-[104px]" />
            ))}
          </div>
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-[142px]" />
          ))}
        </div>
      ) : null}

      {data ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="flex items-center gap-4 p-4 sm:p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Wifi className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-slate-500">Active sending accounts</p>
                <p className="mt-0.5 text-2xl font-bold leading-none tracking-tight text-navy-900">
                  {activeAccounts.length}
                  <span className="ml-1.5 text-sm font-medium text-slate-400">of {accounts.length} connected</span>
                </p>
              </div>
            </Card>
            <Card className="flex items-center gap-4 p-4 sm:p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <Plug className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-500">Account slots used</p>
                  <span className="text-xs font-bold text-navy-900">{accounts.length} / {limit}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500 transition-all" style={{ width: `${percent(accounts.length, limit)}%` }} />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">{limit - accounts.length} slot{limit - accounts.length === 1 ? '' : 's'} left</p>
              </div>
            </Card>
            <Card className="flex items-center gap-4 p-4 sm:p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
                <Mail className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-500">Sent today</p>
                <p className="mt-0.5 text-2xl font-bold leading-none tracking-tight text-navy-900">
                  {sentToday}
                  <span className="ml-1.5 text-sm font-medium text-slate-400">of {dailyCapacity} daily capacity</span>
                </p>
              </div>
            </Card>
          </div>

          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3.5 text-[13px] leading-relaxed text-slate-600">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <p>
              <span className="font-semibold text-navy-900">Demo inboxes are safe sandboxes.</span> They simulate delivery, bounces, and replies inside MegaScout and never send real email. Connect Gmail, Outlook, or SMTP when you are ready to reach real recipients.
              {hasDemo ? ' Some accounts below use demo mode.' : ''}
            </p>
          </div>

          <div className="mt-5 space-y-3.5">
            {accounts.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Mail}
                  title="Connect your first sending account"
                  description="Add Gmail or Outlook with OAuth, connect a custom SMTP/IMAP inbox, or start with a demo inbox. You can connect up to 20 accounts."
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="primary" icon={Plus} onClick={() => openConnect('oauth')}>
                        Connect account
                      </Button>
                      <Button variant="secondary" icon={Sparkles} onClick={() => openConnect('demo')}>
                        Try a demo inbox
                      </Button>
                    </div>
                  }
                />
              </Card>
            ) : (
              accounts.map((account) => {
                const usage = percent(account.sentToday, account.dailyLimit);
                const isActive = account.status === 'active' && account.health !== 'error';
                return (
                  <Card key={account.id} className={cn('p-4 transition-shadow hover:shadow-lift sm:p-5', account.status === 'disconnected' && 'bg-slate-50/60')}>
                    <div className="flex flex-col gap-5 xl:flex-row xl:items-center">
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <ProviderMark provider={account.provider} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                            <h3 className="truncate text-[15px] font-semibold text-navy-900">{account.email}</h3>
                            <AccountStatus account={account} />
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{providerLabel(account.provider)}</span>
                            {account.isDemo ? <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-600">Demo</span> : null}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {account.displayName} · Connected {formatRelative(account.createdAt)}
                          </p>
                          {account.status === 'disconnected' ? (
                            <p className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-2 text-xs leading-relaxed text-rose-700">
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{account.lastError || 'This account is disconnected. Reconnect it to resume sending and reply sync.'}</span>
                            </p>
                          ) : account.lastError ? (
                            <p className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs leading-relaxed text-amber-800">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{account.lastError}</span>
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:w-[420px]">
                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-500">Daily sending limit</span>
                            <span className="font-bold text-navy-900">
                              {account.sentToday} <span className="font-medium text-slate-400">/ {account.dailyLimit}</span>
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={cn('h-full rounded-full transition-all', usage >= 90 ? 'bg-rose-500' : usage >= 70 ? 'bg-amber-500' : 'bg-gradient-to-r from-brand-500 to-violet-500')}
                              style={{ width: `${usage}%` }}
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-400">{Math.max(0, account.dailyLimit - account.sentToday)} sends left today · {account.hourlyLimit}/hr cap</p>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 text-[11px]">
                            {isActive ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5 text-rose-400" />}
                            <span className="font-semibold text-slate-500">Inbox sync</span>
                          </div>
                          <p className="mt-2 text-xs font-medium text-slate-700">{account.lastSyncAt ? `Checked ${formatRelative(account.lastSyncAt)}` : 'Waiting for first sync'}</p>
                          <p className="mt-1 text-[11px] text-slate-400">{isActive ? 'Replies are checked about once a minute.' : 'Reconnect to resume reply tracking.'}</p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 xl:justify-end">
                        {account.status === 'disconnected' || account.health === 'error' ? (
                          <Button variant="primary" size="sm" icon={RefreshCw} loading={actionId === account.id} onClick={() => void handleReconnect(account)}>
                            Reconnect
                          </Button>
                        ) : (
                          <Button variant="secondary" size="sm" icon={Unplug} onClick={() => setDisconnectTarget(account)}>
                            Disconnect
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="grid gap-0 md:grid-cols-3">
              {[
                {
                  icon: ShieldCheck,
                  title: 'Secure by design',
                  text: 'OAuth tokens are encrypted with AES-256-GCM. MegaScout never sees or stores your email password for Gmail or Outlook.',
                },
                {
                  icon: ActivityIcon,
                  title: 'Limits that protect deliverability',
                  text: 'Each account has daily and hourly caps. Campaigns pause automatically instead of exceeding them.',
                },
                {
                  icon: Link2,
                  title: 'Replies stay matched',
                  text: 'Every reply is linked to its sender, campaign, and the account that received it — even when you rotate senders.',
                },
              ].map((item, index) => (
                <div key={item.title} className={cn('p-5 sm:p-6', index > 0 && 'border-t border-slate-100 md:border-l md:border-t-0')}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-navy-900">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{item.text}</p>
                </div>
              ))}
            </div>
          </Card>
        </>
      ) : null}

      {/* Connect account modal */}
      <Modal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        title="Connect an email account"
        description="Choose how you want to connect. You can mix providers and manage up to 20 accounts."
        size="lg"
      >
        <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              { id: 'oauth', label: 'OAuth', icon: ShieldCheck },
              { id: 'demo', label: 'Demo inbox', icon: Sparkles },
              { id: 'smtp', label: 'SMTP / IMAP', icon: KeyRound },
            ] as { id: Tab; label: string; icon: typeof ShieldCheck }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition',
                tab === item.id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'oauth' ? (
          <div className="space-y-3.5">
            {(
              [
                { id: 'gmail' as const, name: 'Gmail', description: 'Send through the Gmail API and read replies from your inbox.', color: 'text-[#ea4335]', mark: 'M' },
                { id: 'outlook' as const, name: 'Outlook', description: 'Use Microsoft Graph for sending and reply sync.', color: 'text-[#0f6cbd]', mark: 'O' },
              ]
            ).map((provider) => {
              const configured = data?.oauth[provider.id];
              return (
                <div key={provider.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-start gap-3.5">
                    <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-base font-extrabold shadow-sm ring-1 ring-slate-200', provider.color)}>
                      {provider.mark}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-navy-900">{provider.name}</h3>
                        {configured ? (
                          <Badge tone="emerald"><CheckCircle2 className="h-3 w-3" /> Ready</Badge>
                        ) : (
                          <Badge tone="amber"><KeyRound className="h-3 w-3" /> Setup needed</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">{provider.description}</p>
                      {configured ? (
                        <a href={`/api/accounts/oauth/${provider.id}`} className="mt-3 inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-xs font-semibold text-white transition hover:bg-navy-800">
                          Continue with {provider.name}
                          <Link2 className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <div className="mt-3 rounded-xl bg-slate-50 p-3 text-[11.5px] leading-relaxed text-slate-500">
                          <p>
                            Add <code className="rounded bg-white px-1 py-0.5 font-mono text-[10.5px] text-slate-700">{provider.id === 'gmail' ? 'GOOGLE_CLIENT_ID' : 'MICROSOFT_CLIENT_ID'}</code> and{' '}
                            <code className="rounded bg-white px-1 py-0.5 font-mono text-[10.5px] text-slate-700">{provider.id === 'gmail' ? 'GOOGLE_CLIENT_SECRET' : 'MICROSOFT_CLIENT_SECRET'}</code> to your project secrets, then restart.
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold text-slate-600">Redirect URI</span>
                            <code className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-[10.5px] text-slate-600">
                              {origin || 'http://localhost:3000'}/api/accounts/callback/{provider.id}
                            </code>
                            <button
                              type="button"
                              onClick={() => void copyText(`${origin || window.location.origin}/api/accounts/callback/${provider.id}`, 'Redirect URI')}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-800"
                              aria-label={`Copy ${provider.name} redirect URI`}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-slate-400">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              MegaScout requests permission to send mail and read your inbox so replies can be matched. Access tokens are refreshed automatically and stored encrypted.
            </p>
          </div>
        ) : null}

        {tab === 'demo' ? (
          <form onSubmit={handleDemoConnect} className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 p-4">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <p className="text-[12.5px] leading-relaxed text-slate-600">
                A demo inbox works exactly like a connected account inside MegaScout: you can send campaigns from it, hit limits, and receive simulated replies. <span className="font-semibold text-navy-900">No external email is sent.</span>
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="demo-email" required>Inbox email address</FieldLabel>
                <Input id="demo-email" type="email" placeholder="you@demo.megascout.app" value={demoEmail} onChange={(event) => setDemoEmail(event.target.value)} required />
              </div>
              <div>
                <FieldLabel htmlFor="demo-name">Sender name</FieldLabel>
                <Input id="demo-name" type="text" placeholder="Alex Morgan" value={demoName} onChange={(event) => setDemoName(event.target.value)} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setConnectOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" icon={Sparkles} loading={demoLoading}>Connect demo inbox</Button>
            </div>
          </form>
        ) : null}

        {tab === 'smtp' ? (
          <form onSubmit={handleSmtpConnect} className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <p className="text-[12px] leading-relaxed text-slate-500">
                Use an app password from your provider — never your main account password. Credentials are encrypted at rest and never shown again.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="smtp-email" required>Email address</FieldLabel>
                <Input id="smtp-email" type="email" placeholder="hello@yourdomain.com" value={smtp.email} onChange={(event) => setSmtp({ ...smtp, email: event.target.value })} required />
              </div>
              <div>
                <FieldLabel htmlFor="smtp-name">Sender name</FieldLabel>
                <Input id="smtp-name" placeholder="Your name or team" value={smtp.displayName} onChange={(event) => setSmtp({ ...smtp, displayName: event.target.value })} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
              <div>
                <FieldLabel htmlFor="smtp-host" required>SMTP host</FieldLabel>
                <Input id="smtp-host" placeholder="smtp.yourdomain.com" value={smtp.host} onChange={(event) => setSmtp({ ...smtp, host: event.target.value })} required />
              </div>
              <div>
                <FieldLabel htmlFor="smtp-port" required>Port</FieldLabel>
                <Input id="smtp-port" type="number" value={smtp.port} onChange={(event) => setSmtp({ ...smtp, port: event.target.value })} required />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-slate-600">
              <input type="checkbox" checked={smtp.secure} onChange={(event) => setSmtp({ ...smtp, secure: event.target.checked })} className="h-4 w-4 rounded" />
              Use implicit TLS (usually port 465). Leave off for STARTTLS on port 587.
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="smtp-user" required>SMTP username</FieldLabel>
                <Input id="smtp-user" autoComplete="off" placeholder=" Usually your email address" value={smtp.user} onChange={(event) => setSmtp({ ...smtp, user: event.target.value })} required />
              </div>
              <div>
                <FieldLabel htmlFor="smtp-pass" required>App password</FieldLabel>
                <Input id="smtp-pass" type="password" autoComplete="new-password" placeholder="••••••••••••" value={smtp.pass} onChange={(event) => setSmtp({ ...smtp, pass: event.target.value })} required />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
              <div>
                <FieldLabel htmlFor="imap-host" hint="For reply sync">IMAP host</FieldLabel>
                <Input id="imap-host" placeholder="imap.yourdomain.com" value={smtp.imapHost} onChange={(event) => setSmtp({ ...smtp, imapHost: event.target.value })} />
              </div>
              <div>
                <FieldLabel htmlFor="imap-port">IMAP port</FieldLabel>
                <Input id="imap-port" type="number" value={smtp.imapPort} onChange={(event) => setSmtp({ ...smtp, imapPort: event.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setConnectOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" icon={Plug} loading={smtpLoading}>Connect SMTP account</Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Disconnect confirmation modal */}
      <Modal
        open={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        title="Disconnect this account?"
        description="Sending and reply sync stop for this inbox until you reconnect it. Existing campaigns and conversations stay in your history."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDisconnectTarget(null)}>Keep connected</Button>
            <Button variant="danger" icon={Unplug} loading={disconnectLoading} onClick={() => void handleDisconnect()}>
              Disconnect account
            </Button>
          </>
        }
      >
        {disconnectTarget ? (
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3.5">
            <ProviderMark provider={disconnectTarget.provider} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-navy-900">{disconnectTarget.email}</p>
              <p className="text-xs text-slate-500">{providerLabel(disconnectTarget.provider)} · {disconnectTarget.displayName}</p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function ActivityIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12h4l2-7 4 14 2-7h6" />
    </svg>
  );
}

export default function AccountsPage() {
  return (
    <Suspense fallback={<div className="space-y-4"><Skeleton className="h-16 w-80" /><Skeleton className="h-[142px]" /><Skeleton className="h-[142px]" /></div>}>
      <AccountsContent />
    </Suspense>
  );
}
