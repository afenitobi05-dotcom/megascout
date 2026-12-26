'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  FileText,
  Plus,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  Button,
  CampaignStatusBadge,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
  buttonStyles,
} from '@/components/ui';
import { useApi } from '@/lib/client';
import { formatDate, formatRelative } from '@/lib/format';
import { cn } from '@/lib/shared';
import type { CampaignSummary } from '@/lib/types';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'sending', label: 'Sending' },
  { id: 'paused', label: 'Paused' },
  { id: 'completed', label: 'Completed' },
  { id: 'draft', label: 'Drafts' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

type FilterId = (typeof FILTERS)[number]['id'];

function Progress({ campaign }: { campaign: CampaignSummary }) {
  const processed = campaign.sentCount + campaign.failedCount + campaign.bouncedCount;
  const pct = campaign.totalRecipients ? Math.round((processed / campaign.totalRecipients) * 100) : 0;
  return (
    <div className="min-w-[96px]">
      <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
        <span>{campaign.status === 'completed' ? 'Processed' : 'Progress'}</span>
        <span>{pct}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-500',
            campaign.status === 'paused' ? 'bg-amber-400' : campaign.status === 'sending' ? 'bg-gradient-to-r from-brand-500 to-violet-500' : campaign.status === 'completed' ? 'bg-emerald-500' : 'bg-slate-300',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function CampaignsPage() {
  const router = useRouter();
  const { data, error, loading, refresh } = useApi<{ campaigns: CampaignSummary[] }>('/api/campaigns', { refreshInterval: 6000 });
  const [filter, setFilter] = useState<FilterId>('all');
  const [query, setQuery] = useState('');
  const campaigns = data?.campaigns || [];

  const counts = useMemo(() => {
    const base: Record<string, number> = { all: campaigns.length };
    for (const campaign of campaigns) base[campaign.status] = (base[campaign.status] || 0) + 1;
    return base;
  }, [campaigns]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return campaigns.filter((campaign) => {
      if (filter !== 'all' && campaign.status !== filter) return false;
      if (!q) return true;
      return (
        campaign.name.toLowerCase().includes(q) ||
        campaign.subject.toLowerCase().includes(q) ||
        campaign.accountEmails.some((email) => email.toLowerCase().includes(q)) ||
        (campaign.listName || '').toLowerCase().includes(q)
      );
    });
  }, [campaigns, filter, query]);

  const totals = useMemo(
    () =>
      campaigns.reduce(
        (acc, campaign) => {
          acc.sent += campaign.sentCount;
          acc.replies += campaign.replyCount;
          return acc;
        },
        { sent: 0, replies: 0 },
      ),
    [campaigns],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Campaigns"
        description="Every campaign you have drafted, sent, paused, or completed — with delivery and reply performance in one place."
        actions={
          <Link href="/compose" className={buttonStyles('primary', 'md')}>
            <Plus className="h-4 w-4" />
            New campaign
          </Link>
        }
      />

      {error && !data ? <ErrorState message={error} onRetry={() => void refresh()} /> : null}

      {!data && loading ? (
        <div className="space-y-4">
          <div className="flex gap-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-9 w-24" />
            ))}
          </div>
          <Skeleton className="h-[430px]" />
        </div>
      ) : null}

      {data ? (
        <>
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200/70">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition',
                    filter === item.id ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
                  )}
                >
                  {item.label}
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none', filter === item.id ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500')}>
                    {counts[item.id] || 0}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search campaigns..."
                  className="h-10 pl-9"
                  aria-label="Search campaigns"
                />
              </div>
              <div className="hidden shrink-0 items-center gap-3 text-[11px] font-medium text-slate-400 xl:flex">
                <span>{totals.sent} sent</span>
                <span className="h-1 w-1 rounded-full bg-slate-300" />
                <span>{totals.replies} replies</span>
              </div>
            </div>
          </div>

          <Card className="overflow-hidden">
            {filtered.length === 0 ? (
              campaigns.length === 0 ? (
                <EmptyState
                  icon={Send}
                  title="No campaigns yet"
                  description="Create a campaign, choose a recipient list and a sending account, then watch delivery and replies roll in."
                  action={
                    <Link href="/compose" className={buttonStyles('primary', 'md')}>
                      <Sparkles className="h-4 w-4" /> Compose your first campaign
                    </Link>
                  }
                />
              ) : (
                <EmptyState
                  icon={FileText}
                  title="No campaigns match"
                  description="Try another filter or clear your search to see everything again."
                  action={
                    <Button variant="secondary" onClick={() => { setFilter('all'); setQuery(''); }}>
                      Clear filters
                    </Button>
                  }
                />
              )
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full min-w-[980px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70">
                        {['Campaign', 'Sending account', 'Recipients', 'Sent', 'Bounced', 'Replies', 'Status', 'Created'].map((heading) => (
                          <th key={heading} className="whitespace-nowrap px-5 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 first:pl-6 last:pr-6">
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filtered.map((campaign) => (
                        <tr
                          key={campaign.id}
                          onClick={() => router.push(`/campaigns/${campaign.id}`)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') router.push(`/campaigns/${campaign.id}`);
                          }}
                          tabIndex={0}
                          className="group cursor-pointer transition-colors hover:bg-slate-50/80 focus-visible:bg-slate-50 focus-visible:outline-none"
                        >
                          <td className="max-w-[300px] px-5 py-4 pl-6">
                            <div className="flex items-start gap-3">
                              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700 transition group-hover:bg-brand-50 group-hover:text-brand-600">
                                <Send className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-[13.5px] font-semibold text-navy-900 group-hover:text-brand-700">{campaign.name}</p>
                                <p className="mt-0.5 truncate text-xs text-slate-500">{campaign.subject || <span className="italic text-slate-400">No subject yet</span>}</p>
                              </div>
                            </div>
                          </td>
                          <td className="max-w-[210px] px-5 py-4">
                            {campaign.accountEmails.length === 0 ? (
                              <span className="text-xs text-slate-400">Not selected</span>
                            ) : (
                              <>
                                <p className="truncate text-xs font-medium text-slate-700">{campaign.accountEmails[0]}</p>
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {campaign.accountEmails.length > 1 ? `+${campaign.accountEmails.length - 1} more · Smart rotation` : campaign.sendingMode === 'single' ? 'Single sender' : 'One account'}
                                </p>
                              </>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-[13px] font-semibold text-navy-900">{campaign.totalRecipients || <span className="font-normal text-slate-400">—</span>}</td>
                          <td className="whitespace-nowrap px-5 py-4 text-[13px] font-semibold text-emerald-700">{campaign.sentCount}</td>
                          <td className="whitespace-nowrap px-5 py-4 text-[13px] font-semibold text-amber-700">{campaign.bouncedCount}</td>
                          <td className="whitespace-nowrap px-5 py-4 text-[13px] font-semibold text-brand-700">{campaign.replyCount}</td>
                          <td className="px-5 py-4">
                            <CampaignStatusBadge status={campaign.status} />
                            {(campaign.status === 'sending' || campaign.status === 'paused' || campaign.status === 'completed') && campaign.totalRecipients > 0 ? (
                              <div className="mt-2">
                                <Progress campaign={campaign} />
                              </div>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 pr-6">
                            <p className="text-xs font-medium text-slate-600">{formatDate(campaign.createdAt)}</p>
                            <p className="mt-0.5 text-[11px] text-slate-400">{formatRelative(campaign.updatedAt)}</p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="divide-y divide-slate-100 lg:hidden">
                  {filtered.map((campaign) => (
                    <Link key={campaign.id} href={`/campaigns/${campaign.id}`} className="group block p-4 transition hover:bg-slate-50/70 sm:p-5">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                          <Send className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <p className="text-sm font-semibold text-navy-900">{campaign.name}</p>
                            <CampaignStatusBadge status={campaign.status} />
                          </div>
                          <p className="mt-1 truncate text-xs text-slate-500">{campaign.subject || 'No subject yet'}</p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {formatDate(campaign.createdAt)}</span>
                            <span className="h-1 w-1 rounded-full bg-slate-300" />
                            <span>{campaign.accountEmails[0] || 'No sending account'}{campaign.accountEmails.length > 1 ? ` +${campaign.accountEmails.length - 1}` : ''}</span>
                          </p>
                        </div>
                        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300" />
                      </div>
                      <div className="mt-3.5 grid grid-cols-4 gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-center">
                        {[
                          { label: 'Recipients', value: campaign.totalRecipients, className: 'text-navy-900' },
                          { label: 'Sent', value: campaign.sentCount, className: 'text-emerald-700' },
                          { label: 'Bounced', value: campaign.bouncedCount, className: 'text-amber-700' },
                          { label: 'Replies', value: campaign.replyCount, className: 'text-brand-700' },
                        ].map((stat) => (
                          <div key={stat.label}>
                            <p className={cn('text-sm font-bold', stat.className)}>{stat.value}</p>
                            <p className="mt-0.5 text-[10px] font-medium text-slate-400">{stat.label}</p>
                          </div>
                        ))}
                      </div>
                      {(campaign.status === 'sending' || campaign.status === 'paused' || campaign.status === 'completed') && campaign.totalRecipients > 0 ? (
                        <div className="mt-3">
                          <Progress campaign={campaign} />
                        </div>
                      ) : null}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </Card>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
            <span>Showing {filtered.length} of {campaigns.length} campaign{campaigns.length === 1 ? '' : 's'}. Click any campaign to see its full performance.</span>
            <Link href="/recipients" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700">
              Manage recipient lists <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
