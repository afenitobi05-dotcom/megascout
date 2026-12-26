'use client';

import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Inbox,
  Mail,
  MessageSquareText,
  Plus,
  Send,
  Sparkles,
  UsersRound,
} from 'lucide-react';
import { ActivityChart, DeliveryDonut } from '@/components/charts';
import {
  Avatar,
  Badge,
  Button,
  CampaignStatusBadge,
  Card,
  CardHeader,
  ConversationStatusBadge,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  buttonStyles,
} from '@/components/ui';
import { useApi } from '@/lib/client';
import { formatDate, formatRelative } from '@/lib/format';
import type { DashboardData } from '@/lib/types';
import { cn } from '@/lib/shared';

const statStyles = [
  { icon: Mail, wrap: 'bg-brand-50 text-brand-600', accent: 'group-hover:bg-brand-100' },
  { icon: UsersRound, wrap: 'bg-sky-50 text-sky-600', accent: 'group-hover:bg-sky-100' },
  { icon: Send, wrap: 'bg-violet-50 text-violet-600', accent: 'group-hover:bg-violet-100' },
  { icon: CheckCircle2, wrap: 'bg-emerald-50 text-emerald-600', accent: 'group-hover:bg-emerald-100' },
];

export default function DashboardPage() {
  const { data, error, loading, refresh } = useApi<DashboardData>('/api/dashboard', { refreshInterval: 8000 });

  if (error && !data) {
    return (
      <div>
        <PageHeader title="Dashboard" description="A live view of your outreach workspace." />
        <ErrorState message={error} onRetry={() => void refresh()} />
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div>
        <div className="mb-7 space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[132px]" />
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-[132px] lg:col-span-4" />
          <Skeleton className="h-[132px] lg:col-span-4" />
          <Skeleton className="h-[132px] lg:col-span-4" />
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-[390px] lg:col-span-2" />
          <Skeleton className="h-[390px]" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { stats, activity, breakdown, recentCampaigns, recentConversations } = data;
  const topStats = [
    {
      label: 'Connected accounts',
      value: stats.connectedAccounts,
      sub: `${stats.activeAccounts} active · up to 20 allowed`,
      href: '/accounts',
      linkLabel: 'Manage accounts',
    },
    {
      label: 'Total recipients',
      value: stats.totalRecipients,
      sub: 'Saved across your recipient lists',
      href: '/recipients',
      linkLabel: 'Open recipient manager',
    },
    {
      label: 'Campaigns',
      value: stats.totalCampaigns,
      sub: 'Drafts, active, and completed',
      href: '/campaigns',
      linkLabel: 'View all campaigns',
    },
    {
      label: 'Emails sent',
      value: stats.sent,
      sub: 'Successfully handed off to providers',
      href: '/campaigns',
      linkLabel: 'See campaign history',
    },
  ];
  const failedTotal = stats.failed + stats.bounced;
  const secondaryStats = [
    {
      label: 'Failed or bounced',
      value: failedTotal,
      sub: `${stats.failed} failed · ${stats.bounced} bounced`,
      icon: AlertTriangle,
      iconWrap: 'bg-amber-50 text-amber-600',
      href: '/campaigns',
    },
    {
      label: 'Replies received',
      value: stats.replies,
      sub: 'Matched to their original campaigns',
      icon: MessageSquareText,
      iconWrap: 'bg-brand-50 text-brand-600',
      href: '/replies',
    },
    {
      label: 'Unread replies',
      value: stats.unreadReplies,
      sub: stats.unreadReplies > 0 ? 'Waiting for your response' : 'You are all caught up',
      icon: Inbox,
      iconWrap: 'bg-violet-50 text-violet-600',
      href: '/replies?filter=unread',
      highlight: true,
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title="Welcome back, Alex"
        description="Here is what is happening across your inboxes, campaigns, and conversations today."
        actions={
          <>
            <span className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-500 shadow-sm sm:inline-flex">
              {formatDate(new Date())}
            </span>
            <Link href="/compose" className={buttonStyles('primary', 'md')}>
              <Plus className="h-4 w-4" />
              New campaign
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
        {topStats.map((stat, index) => {
          const style = statStyles[index];
          const Icon = style.icon;
          return (
            <Link key={stat.label} href={stat.href} className="group">
              <Card className="h-full p-4 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-brand-200 group-hover:shadow-lift sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
                    <p className="mt-2 text-[28px] font-bold leading-none tracking-tight text-navy-900 sm:text-[32px]">{stat.value}</p>
                  </div>
                  <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors', style.wrap, style.accent)}>
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                </div>
                <p className="mt-3 line-clamp-1 text-[11.5px] text-slate-400">{stat.sub}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand-600 opacity-0 transition-opacity group-hover:opacity-100">
                  {stat.linkLabel} <ArrowUpRight className="h-3 w-3" />
                </span>
              </Card>
            </Link>
          );
        })}
      </div>

      <div className="mt-3.5 grid gap-3.5 sm:gap-4 lg:grid-cols-12">
        {secondaryStats.map((stat) => (
          <Link key={stat.label} href={stat.href} className="group lg:col-span-4">
            <Card
              className={cn(
                'flex h-full items-center gap-4 p-4 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lift sm:p-5',
                stat.highlight ? 'border-violet-200/70 bg-gradient-to-br from-white via-white to-violet-50/70' : 'group-hover:border-brand-200',
              )}
            >
              <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl', stat.iconWrap)}>
                <stat.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-[28px] font-bold leading-none tracking-tight text-navy-900">{stat.value}</span>
                  {stat.highlight && stat.value > 0 ? <Badge tone="violet">New</Badge> : null}
                </div>
                <p className="mt-1.5 truncate text-[11.5px] text-slate-400">{stat.sub}</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Sending activity"
            description="Emails sent and replies received over the last 7 days."
            action={
              <div className="flex items-center gap-4 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-brand-600" /> Sent
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-violet-400" /> Replies
                </span>
              </div>
            }
          />
          <ActivityChart data={activity} />
        </Card>

        <Card>
          <CardHeader title="Delivery breakdown" description="All campaigns, all time." />
          <div className="px-5 pb-5 pt-3 sm:px-6 sm:pb-6">
            <DeliveryDonut data={breakdown} />
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader
            title="Recent campaigns"
            description="Your latest activity, newest first."
            action={
              <Link href="/campaigns" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 transition hover:text-brand-700">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {recentCampaigns.length === 0 ? (
            <EmptyState
              icon={Send}
              title="No campaigns yet"
              description="Create your first campaign to start reaching the people on your list."
              action={
                <Link href="/compose" className={buttonStyles('primary', 'md')}>
                  <Sparkles className="h-4 w-4" /> Compose your first email
                </Link>
              }
            />
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {recentCampaigns.map((campaign) => {
                const processed = campaign.sentCount + campaign.failedCount + campaign.bouncedCount;
                const progress = campaign.totalRecipients ? Math.round((processed / campaign.totalRecipients) * 100) : 0;
                return (
                  <Link
                    key={campaign.id}
                    href={`/campaigns/${campaign.id}`}
                    className="group flex items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50/80 sm:gap-4 sm:px-6"
                  >
                    <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700 sm:flex">
                      <Send className="h-[17px] w-[17px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="truncate text-sm font-semibold text-navy-900 group-hover:text-brand-700">{campaign.name}</p>
                        <CampaignStatusBadge status={campaign.status} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">{campaign.subject || 'No subject yet'}</p>
                      <p className="mt-1 truncate text-[11px] text-slate-400">
                        {campaign.accountEmails.length ? campaign.accountEmails.join(', ') : 'No sending account selected'}
                      </p>
                      {campaign.status === 'sending' || campaign.status === 'paused' ? (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1.5 w-full max-w-[170px] overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500 transition-all" style={{ width: `${progress}%` }} />
                          </div>
                          <span className="text-[10px] font-semibold text-slate-400">{progress}%</span>
                        </div>
                      ) : null}
                    </div>
                    <div className="hidden shrink-0 items-center gap-6 text-right md:flex">
                      <div>
                        <p className="text-sm font-bold text-navy-900">
                          {campaign.sentCount}
                          <span className="text-xs font-medium text-slate-400"> / {campaign.totalRecipients}</span>
                        </p>
                        <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Sent</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-navy-900">{campaign.replyCount}</p>
                        <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Replies</p>
                      </div>
                    </div>
                    <div className="hidden shrink-0 text-right lg:block">
                      <p className="text-[11px] text-slate-400">{formatDate(campaign.updatedAt)}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
                  </Link>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            title="Recent conversations"
            description="Latest replies from your recipients."
            action={
              <Link href="/replies" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 transition hover:text-brand-700">
                Open inbox <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {recentConversations.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No replies yet"
              description="When someone answers a campaign, the conversation appears here with the sender and campaign."
            />
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {recentConversations.map((conversation) => (
                <Link
                  key={conversation.id}
                  href={`/replies?conversation=${conversation.id}`}
                  className={cn(
                    'group flex items-start gap-3 px-5 py-3.5 transition hover:bg-slate-50/80 sm:px-6',
                    conversation.status === 'unread' && 'bg-brand-50/30',
                  )}
                >
                  <div className="relative">
                    <Avatar name={conversation.contactName} size="sm" />
                    {conversation.status === 'unread' ? (
                      <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand-500 ring-2 ring-white" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn('truncate text-[13px]', conversation.status === 'unread' ? 'font-bold text-navy-900' : 'font-semibold text-slate-700')}>
                        {conversation.contactName}
                      </p>
                      <span className="shrink-0 text-[10.5px] text-slate-400">{formatRelative(conversation.lastMessageAt)}</span>
                    </div>
                    <p className="truncate text-[11.5px] text-slate-500">{conversation.contactEmail}</p>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">{conversation.preview || conversation.subject}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <ConversationStatusBadge status={conversation.status} />
                      {conversation.campaignName ? <span className="max-w-[140px] truncate text-[10.5px] text-slate-400">{conversation.campaignName}</span> : null}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
