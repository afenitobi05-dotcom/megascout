'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  ListChecks,
  MessageSquareText,
  Pause,
  Play,
  RefreshCw,
  Send,
  SquarePen,
  UsersRound,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  CampaignStatusBadge,
  Card,
  CardHeader,
  DeliveryStatusBadge,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  ProviderMark,
  Skeleton,
} from '@/components/ui';
import { api, useApi } from '@/lib/client';
import { formatDate, formatDateTime, formatRelative, formatShortDateTime, percent } from '@/lib/format';
import { cn, providerLabel } from '@/lib/shared';
import type { AccountDTO, CampaignDetail } from '@/lib/types';

type DeliveryFilter = 'all' | 'sent' | 'bounced' | 'failed' | 'pending' | 'skipped';

const DELIVERY_LABELS: Record<string, string> = {
  all: 'All',
  sent: 'Sent',
  bounced: 'Bounced',
  failed: 'Failed',
  pending: 'Queued',
  skipped: 'Not sent',
};

export default function CampaignDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === 'string' ? params.id : '';
  const { data, error, loading, refresh, setData } = useApi<{ campaign: CampaignDetail }>(id ? `/api/campaigns/${id}` : null, { refreshInterval: 3000 });
  const [actionLoading, setActionLoading] = useState<'pause' | 'resume' | 'cancel' | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deliveryFilter, setDeliveryFilter] = useState<DeliveryFilter>('all');

  const campaign = data?.campaign;

  const accountsApi = useApi<{ accounts: AccountDTO[] }>('/api/accounts');
  const accountMap = useMemo(() => {
    const map = new Map<string, AccountDTO>();
    for (const account of accountsApi.data?.accounts || []) map.set(account.id, account);
    return map;
  }, [accountsApi.data]);

  const previewDoc = useMemo(() => {
    const content = campaign?.bodyHtml?.trim()
      ? campaign.bodyHtml
      : '<p style="color:#94a3b8">This draft has no message yet. Open the draft in Compose Email to write it.</p>';
    return `<!doctype html><html><head><meta charset="utf-8" /><style>body{margin:26px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.7;color:#334155;background:#fff}p{margin:0 0 .8em}a{color:#4f46e5}ul,ol{padding-left:1.4em}h1,h2,h3{color:#0f172a;font-weight:700;margin:.6em 0 .4em}blockquote{border-left:3px solid #cbd5e1;margin:.7em 0;padding-left:.9em;color:#475569}</style></head><body>${content}</body></html>`;
  }, [campaign?.bodyHtml]);

  const deliveryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: campaign?.recipients.length || 0 };
    for (const recipient of campaign?.recipients || []) counts[recipient.status] = (counts[recipient.status] || 0) + 1;
    return counts;
  }, [campaign?.recipients]);

  const visibleRecipients = useMemo(() => {
    if (!campaign) return [];
    if (deliveryFilter === 'all') return campaign.recipients;
    return campaign.recipients.filter((recipient) => recipient.status === deliveryFilter);
  }, [campaign, deliveryFilter]);

  async function runAction(action: 'pause' | 'resume' | 'cancel') {
    if (!id) return;
    setActionLoading(action);
    try {
      const result = await api<{ campaign: CampaignDetail }>(`/api/campaigns/${id}`, { method: 'PATCH', json: { action } });
      setData(result);
      if (action === 'pause') toast.success('Campaign paused', { description: 'No new messages will be sent until you resume.' });
      if (action === 'resume') toast.success('Campaign resumed', { description: 'Sending continues from the next queued recipient.' });
      if (action === 'cancel') toast.success('Campaign cancelled', { description: 'Recipients who have not received a message yet were skipped.' });
      setCancelOpen(false);
      void refresh(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the campaign.');
    } finally {
      setActionLoading(null);
    }
  }

  if (error && !campaign) {
    return (
      <div>
        <Link href="/campaigns" className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-navy-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to campaigns
        </Link>
        <ErrorState message={error} onRetry={() => void refresh()} />
      </div>
    );
  }

  if (loading && !campaign) {
    return (
      <div>
        <Skeleton className="mb-6 h-5 w-32" />
        <div className="mb-7 space-y-2">
          <Skeleton className="h-9 w-80 max-w-full" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="mb-5 h-20" />
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-[112px]" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-[280px] lg:col-span-2" />
          <Skeleton className="h-[280px]" />
        </div>
      </div>
    );
  }

  if (!campaign) return null;

  const processed = campaign.sentCount + campaign.failedCount + campaign.bouncedCount;
  const queued = Math.max(0, campaign.totalRecipients - processed);
  const progress = percent(processed, campaign.totalRecipients);
  const isActive = campaign.status === 'sending' || campaign.status === 'paused';

  const stats = [
    {
      label: 'Recipients',
      value: campaign.totalRecipients,
      icon: UsersRound,
      iconWrap: 'bg-brand-50 text-brand-600',
      sub: campaign.listName || 'No list attached',
    },
    {
      label: 'Sent',
      value: campaign.sentCount,
      icon: CheckCircle2,
      iconWrap: 'bg-emerald-50 text-emerald-600',
      sub: 'Accepted by provider',
    },
    {
      label: 'Bounced',
      value: campaign.bouncedCount,
      icon: AlertTriangle,
      iconWrap: 'bg-amber-50 text-amber-600',
      sub: 'Mailbox unavailable',
    },
    {
      label: 'Failed',
      value: campaign.failedCount,
      icon: XCircle,
      iconWrap: 'bg-rose-50 text-rose-600',
      sub: 'Not accepted',
    },
    {
      label: 'Replies',
      value: campaign.replyCount,
      icon: MessageSquareText,
      iconWrap: 'bg-violet-50 text-violet-600',
      sub: 'Matched to this campaign',
    },
  ];

  return (
    <div>
      <Link href="/campaigns" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-navy-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to campaigns
      </Link>

      <PageHeader
        eyebrow="Campaign details"
        title={campaign.name}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{campaign.subject || 'No subject yet'}</span>
            <span className="hidden h-1 w-1 rounded-full bg-slate-300 sm:inline-block" />
            <span>Created {formatDate(campaign.createdAt)}</span>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" size="icon" icon={RefreshCw} onClick={() => void refresh()} aria-label="Refresh campaign" title="Refresh" loading={loading && Boolean(campaign)} />
            {campaign.status === 'draft' ? (
              <Link
                href={`/compose?draft=${campaign.id}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800"
              >
                <SquarePen className="h-4 w-4" /> Edit draft
              </Link>
            ) : null}
            {campaign.status === 'sending' ? (
              <Button variant="secondary" icon={Pause} loading={actionLoading === 'pause'} onClick={() => void runAction('pause')}>
                Pause campaign
              </Button>
            ) : null}
            {campaign.status === 'paused' ? (
              <Button variant="primary" icon={Play} loading={actionLoading === 'resume'} onClick={() => void runAction('resume')}>
                Resume campaign
              </Button>
            ) : null}
            {isActive ? (
              <Button variant="ghost" icon={Ban} onClick={() => setCancelOpen(true)} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700">
                Cancel
              </Button>
            ) : null}
            <Button variant="secondary" icon={Eye} onClick={() => setPreviewOpen(true)}>
              Preview email
            </Button>
          </>
        }
      />

      {campaign.status === 'sending' ? (
        <div className="mb-5 overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-r from-navy-900 via-navy-900 to-indigo-900 p-4 text-white shadow-lift sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-indigo-200">
                <Send className="h-[18px] w-[18px]" />
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-soft-pulse rounded-full bg-emerald-400 ring-2 ring-navy-900" />
              </span>
              <div>
                <p className="text-sm font-semibold">Sending in progress</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                  {processed} of {campaign.totalRecipients} processed · {queued} still in queue. This page refreshes automatically.
                </p>
              </div>
            </div>
            <div className="w-full sm:w-64">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
                <span>Overall progress</span>
                <span>{progress}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-violet-400 transition-all duration-700" style={{ width: `${progress}%` }} />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {campaign.status === 'paused' ? (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Pause className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-amber-900">This campaign is paused</p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
                {queued} recipient{queued === 1 ? '' : 's'} are still queued. Resume when your sending accounts are ready.
              </p>
            </div>
          </div>
          {queued > 0 ? (
            <Button variant="primary" size="sm" icon={Play} loading={actionLoading === 'resume'} onClick={() => void runAction('resume')}>
              Resume sending
            </Button>
          ) : null}
        </div>
      ) : null}

      {campaign.status === 'completed' ? (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-emerald-900">Campaign completed {formatRelative(campaign.completedAt)}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-emerald-800">
              {campaign.sentCount} message{campaign.sentCount === 1 ? '' : 's'} sent successfully. Replies are still being tracked in your unified inbox.
            </p>
          </div>
        </div>
      ) : null}

      {campaign.status === 'cancelled' ? (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-600">
            <Ban className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-800">Campaign cancelled {formatRelative(campaign.completedAt)}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              Messages already sent are still tracked. {queued > 0 ? `${queued} queued recipient${queued === 1 ? ' was' : 's were'} not contacted.` : ''}
            </p>
          </div>
        </div>
      ) : null}

      {campaign.status === 'draft' ? (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-navy-900">This campaign is a draft</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">Review the message, then open it in Compose Email to choose recipients, confirm permission, and send.</p>
            </div>
          </div>
          <Link href={`/compose?draft=${campaign.id}`} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700">
            <SquarePen className="h-4 w-4" /> Continue editing
          </Link>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-5">
        {stats.map((stat) => (
          <Card key={stat.label} className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
                <p className="mt-2 text-[28px] font-bold leading-none tracking-tight text-navy-900">{stat.value}</p>
              </div>
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', stat.iconWrap)}>
                <stat.icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 truncate text-[11px] text-slate-400">{stat.sub}</p>
          </Card>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Delivery performance" description="How this campaign is progressing across its recipients." action={<CampaignStatusBadge status={campaign.status} />} />
          <div className="p-5 pt-4 sm:p-6 sm:pt-5">
            {campaign.totalRecipients > 0 ? (
              <>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>{processed} of {campaign.totalRecipients} processed</span>
                  <span>{progress}%</span>
                </div>
                <div className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="bg-emerald-500 transition-all duration-700" style={{ width: `${percent(campaign.sentCount, campaign.totalRecipients)}%` }} />
                  <div className="bg-amber-400 transition-all duration-700" style={{ width: `${percent(campaign.bouncedCount, campaign.totalRecipients)}%` }} />
                  <div className="bg-rose-500 transition-all duration-700" style={{ width: `${percent(campaign.failedCount, campaign.totalRecipients)}%` }} />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: 'Sent', value: campaign.sentCount, dot: 'bg-emerald-500', text: 'text-emerald-700' },
                    { label: 'Bounced', value: campaign.bouncedCount, dot: 'bg-amber-400', text: 'text-amber-700' },
                    { label: 'Failed', value: campaign.failedCount, dot: 'bg-rose-500', text: 'text-rose-700' },
                    { label: 'Still queued', value: queued, dot: 'bg-slate-300', text: 'text-slate-600' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl bg-slate-50/80 px-3.5 py-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <span className={cn('h-2 w-2 rounded-full', item.dot)} /> {item.label}
                      </div>
                      <p className={cn('mt-1.5 text-xl font-bold leading-none', item.text)}>{item.value}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
                <ListChecks className="mb-2.5 h-6 w-6 text-slate-300" />
                <p className="text-sm font-semibold text-navy-900">No delivery data yet</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">Delivery tracking begins when you send this campaign. Recipients are added to the queue at that moment.</p>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Campaign settings" />
          <div className="space-y-3 p-5 text-xs sm:p-6 sm:pt-4">
            {[
              { label: 'Status', value: <CampaignStatusBadge status={campaign.status} /> },
              { label: 'Recipient list', value: campaign.listName || 'No list attached' },
              { label: 'Sending mode', value: campaign.sendingMode === 'single' ? 'Single sender' : 'Smart rotation' },
              { label: 'Created', value: formatDateTime(campaign.createdAt) },
              { label: 'Started', value: campaign.startedAt ? formatDateTime(campaign.startedAt) : 'Not started' },
              { label: 'Completed', value: campaign.completedAt ? formatDateTime(campaign.completedAt) : 'Not yet' },
              { label: 'Recipient permission', value: campaign.consentConfirmed ? 'Confirmed before sending' : 'Not confirmed yet' },
            ].map((row) => (
              <div key={row.label} className="flex items-start justify-between gap-3 border-b border-slate-50 pb-3 last:border-0 last:pb-0">
                <span className="shrink-0 text-slate-400">{row.label}</span>
                <span className="text-right font-medium text-slate-700">{row.value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Sending accounts" description="Messages are allocated across these connected inboxes." />
          {campaign.accountIds.length === 0 ? (
            <EmptyState icon={Send} title="No sending account selected" description="Open the draft and choose at least one active account." className="py-8" />
          ) : (
            <div className="space-y-2.5 p-5 pt-3 sm:p-6 sm:pt-4">
              {campaign.accountIds.map((accountId, index) => {
                const email = campaign.accountEmails[index] || 'Unavailable account';
                const account = accountMap.get(accountId);
                const sentByAccount = campaign.recipients.filter((recipient) => recipient.accountId === accountId && (recipient.status === 'sent' || recipient.status === 'bounced')).length;
                return (
                  <div key={accountId} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3.5 py-3">
                    <ProviderMark provider={account?.provider || 'demo'} className="h-9 w-9 rounded-lg text-xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-navy-900">{email}</p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {account ? `${providerLabel(account.provider)} · ${account.displayName}` : 'Account is no longer connected'}
                        {account?.isDemo ? ' · Demo inbox' : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold leading-none text-navy-900">{sentByAccount}</p>
                      <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">Sent here</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Message"
            action={
              <Button variant="ghost" size="sm" icon={Eye} onClick={() => setPreviewOpen(true)}>
                Open preview
              </Button>
            }
          />
          <div className="p-5 pt-3 sm:p-6 sm:pt-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Subject</p>
            <p className="mt-1 text-sm font-semibold leading-snug text-navy-900">{campaign.subject || 'No subject yet'}</p>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Attachments</p>
              {campaign.attachments.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-400">No attachments</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {campaign.attachments.map((attachment) => (
                    <p key={attachment.id} className="flex items-center gap-2 text-xs text-slate-600">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-brand-500" />
                      <span className="truncate">{attachment.name}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
            {campaign.status === 'draft' ? (
              <div className="mt-4 rounded-xl bg-amber-50 px-3.5 py-3 text-[11.5px] leading-relaxed text-amber-800">
                This is the draft copy. Variables are filled in and the unsubscribe footer is added when the campaign is sent.
              </div>
            ) : null}
          </div>
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <CardHeader
          title="Recipient delivery"
          description={campaign.recipients.length ? 'The delivery status for every recipient in this campaign.' : 'Recipients appear here once the campaign is sent.'}
        />
        {campaign.recipients.length === 0 ? (
          <EmptyState
            icon={UsersRound}
            title={campaign.status === 'draft' ? 'No recipients queued yet' : 'No recipients in this campaign'}
            description={campaign.status === 'draft' ? 'Edit this draft and confirm sending to add recipients to the queue.' : 'This campaign has no recipient records.'}
            action={
              campaign.status === 'draft' ? (
                <Link href={`/compose?draft=${campaign.id}`} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800">
                  <SquarePen className="h-4 w-4" /> Edit draft
                </Link>
              ) : undefined
            }
            className="py-10"
          />
        ) : (
          <>
            <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto border-b border-slate-100 px-5 sm:px-6">
              {(['all', 'sent', 'bounced', 'failed', 'pending', 'skipped'] as DeliveryFilter[])
                .filter((key) => key === 'all' || (deliveryCounts[key] || 0) > 0)
                .map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDeliveryFilter(key)}
                    className={cn(
                      'relative shrink-0 px-3 pb-3 pt-1 text-xs font-semibold transition',
                      deliveryFilter === key ? 'text-brand-700' : 'text-slate-400 hover:text-slate-700',
                    )}
                  >
                    {DELIVERY_LABELS[key]} <span className="ml-1 text-[10px] font-bold opacity-70">{deliveryCounts[key] || 0}</span>
                    {deliveryFilter === key ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand-600" /> : null}
                  </button>
                ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60">
                    {['Recipient', 'Name', 'Sending account', 'Status', 'Sent at', 'Details'].map((heading) => (
                      <th key={heading} className="whitespace-nowrap px-5 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 first:pl-6 last:pr-6">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRecipients.map((recipient) => (
                    <tr key={recipient.id} className="transition-colors hover:bg-slate-50/60">
                      <td className="max-w-[240px] px-5 py-3.5 pl-6 text-[13px] font-medium text-navy-900"><span className="block truncate">{recipient.email}</span></td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">{[recipient.firstName, recipient.lastName].filter(Boolean).join(' ') || '—'}</td>
                      <td className="max-w-[220px] px-5 py-3.5 text-xs text-slate-500"><span className="block truncate">{recipient.accountEmail || '—'}</span></td>
                      <td className="whitespace-nowrap px-5 py-3.5"><DeliveryStatusBadge status={recipient.status} /></td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">{recipient.sentAt ? formatShortDateTime(recipient.sentAt) : '—'}</td>
                      <td className="max-w-[260px] px-5 py-3.5 pr-6 text-xs text-slate-500">
                        {recipient.error ? (
                          <span className={cn('block truncate', recipient.status === 'bounced' ? 'text-amber-700' : 'text-rose-700')} title={recipient.error}>{recipient.error}</span>
                        ) : recipient.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 text-slate-400"><Clock className="h-3 w-3" /> Waiting in queue</span>
                        ) : recipient.status === 'skipped' ? (
                          'Skipped when campaign was cancelled'
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 md:hidden">
              {visibleRecipients.map((recipient) => (
                <div key={recipient.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-navy-900">{recipient.email}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{[recipient.firstName, recipient.lastName].filter(Boolean).join(' ') || 'No name'}</p>
                    </div>
                    <DeliveryStatusBadge status={recipient.status} />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                    <span>From {recipient.accountEmail || '—'}</span>
                    <span>{recipient.sentAt ? formatShortDateTime(recipient.sentAt) : 'Not sent yet'}</span>
                  </div>
                  {recipient.error ? <p className={cn('mt-1.5 text-[11px]', recipient.status === 'bounced' ? 'text-amber-700' : 'text-rose-700')}>{recipient.error}</p> : null}
                </div>
              ))}
            </div>
            {visibleRecipients.length === 0 ? <p className="px-6 py-8 text-center text-sm text-slate-400">No recipients with this status.</p> : null}
          </>
        )}
      </Card>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5"><AlertCircle className="h-3 w-3" /> Bounced addresses stay in your history and are excluded only when you mark them unsubscribed.</span>
        <span>View matched replies in <Link href="/replies" className="font-semibold text-brand-600 hover:text-brand-700">Replies &amp; Conversations</Link>.</span>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => { if (!actionLoading) setCancelOpen(false); }}
        title="Cancel this campaign?"
        description="Messages already sent stay in your history. Recipients still waiting in the queue will not be contacted, and this cannot be undone."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)} disabled={Boolean(actionLoading)}>Keep sending</Button>
            <Button variant="danger" icon={Ban} loading={actionLoading === 'cancel'} onClick={() => void runAction('cancel')}>
              Cancel campaign
            </Button>
          </>
        }
      >
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-sm font-semibold text-navy-900">{campaign.name}</p>
          <p className="mt-1 text-xs text-slate-500">{queued} of {campaign.totalRecipients} recipient{campaign.totalRecipients === 1 ? '' : 's'} have not been processed yet.</p>
        </div>
      </Modal>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Email preview"
        description={campaign.subject || 'No subject yet'}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setPreviewOpen(false)}>Close preview</Button>}
      >
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
          <div className="border-b border-slate-200 bg-white px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Subject</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">{campaign.subject || 'No subject yet'}</p>
            <p className="mt-1 text-[11px] text-slate-400">
              {campaign.accountEmails[0] ? `From ${campaign.accountEmails[0]}${campaign.accountEmails.length > 1 ? ` + ${campaign.accountEmails.length - 1} more` : ''}` : 'Sending account not selected yet'}
            </p>
          </div>
          <iframe title="Campaign email preview" sandbox="" srcDoc={previewDoc} className="h-[440px] w-full bg-white" />
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
          {campaign.status === 'draft'
            ? 'Draft preview. Variables, your signature, and the unsubscribe footer are added when the campaign is sent.'
            : 'Sent copy. Personalization variables and the unsubscribe footer are shown as recipients received them.'}
        </p>
      </Modal>
    </div>
  );
}
