'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Mail,
  MessageSquareText,
  RefreshCw,
  Send,
  Settings,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui';
import { api, useApi } from '@/lib/client';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/shared';
import type { NotificationDTO } from '@/lib/types';

type NotificationsResponse = { notifications: NotificationDTO[]; unreadCount: number };
type FilterId = 'all' | 'unread';

const TYPE_CONFIG: Record<string, { icon: LucideIcon; wrap: string; label: string }> = {
  reply: { icon: MessageSquareText, wrap: 'bg-brand-50 text-brand-600 ring-brand-100', label: 'Reply' },
  bounce: { icon: AlertTriangle, wrap: 'bg-amber-50 text-amber-600 ring-amber-100', label: 'Bounce' },
  account_disconnected: { icon: WifiOff, wrap: 'bg-rose-50 text-rose-600 ring-rose-100', label: 'Account' },
  account_error: { icon: WifiOff, wrap: 'bg-rose-50 text-rose-600 ring-rose-100', label: 'Account' },
  campaign_finished: { icon: CheckCircle2, wrap: 'bg-emerald-50 text-emerald-600 ring-emerald-100', label: 'Campaign' },
  sending_error: { icon: AlertCircle, wrap: 'bg-rose-50 text-rose-600 ring-rose-100', label: 'Sending' },
};

export default function NotificationsPage() {
  const router = useRouter();
  const { data, error, loading, refresh, setData } = useApi<NotificationsResponse>('/api/notifications', { refreshInterval: 12000 });
  const [filter, setFilter] = useState<FilterId>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  const filtered = useMemo(
    () => (filter === 'all' ? notifications : notifications.filter((notification) => !notification.isRead)),
    [notifications, filter],
  );

  function applyLocalRead(id?: string) {
    if (!data) return;
    const next = data.notifications.map((notification) =>
      id ? (notification.id === id ? { ...notification, isRead: true } : notification) : { ...notification, isRead: true },
    );
    setData({ notifications: next, unreadCount: next.filter((notification) => !notification.isRead).length });
  }

  async function handleOpen(notification: NotificationDTO) {
    if (busyId) return;
    if (!notification.isRead) {
      setBusyId(notification.id);
      applyLocalRead(notification.id);
      try {
        await api(`/api/notifications/${notification.id}`, { method: 'PATCH', json: { isRead: true } });
      } catch {
        // Navigation is more useful than blocking on a read receipt; the next poll corrects state.
      } finally {
        setBusyId(null);
      }
    }
    if (notification.link) router.push(notification.link);
    else void refresh(true);
  }

  async function handleMarkRead(notification: NotificationDTO) {
    if (busyId || notification.isRead) return;
    setBusyId(notification.id);
    applyLocalRead(notification.id);
    try {
      await api(`/api/notifications/${notification.id}`, { method: 'PATCH', json: { isRead: true } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the notification.');
      void refresh(true);
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAll() {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await api('/api/notifications/read-all', { method: 'POST' });
      applyLocalRead();
      toast.success('All notifications marked as read');
      void refresh(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not mark notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Account"
        title="Notifications"
        description="Stay close to what matters: new replies, bounces, account problems, finished campaigns, and sending errors."
        actions={
          <>
            <Button variant="secondary" size="md" icon={RefreshCw} loading={loading && Boolean(data)} onClick={() => void refresh()}>
              Refresh
            </Button>
            <Button variant="primary" size="md" icon={CheckCheck} loading={markingAll} disabled={unreadCount === 0} onClick={() => void handleMarkAll()}>
              Mark all as read
            </Button>
          </>
        }
      />

      {error && !data ? <ErrorState message={error} onRetry={() => void refresh()} /> : null}

      {!data && loading ? (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 p-4">
            <Skeleton className="h-9 w-56" />
          </div>
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex gap-4 border-b border-slate-100 p-5 last:border-0">
              <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-64 max-w-full" />
                <Skeleton className="h-3 w-full max-w-lg" />
                <Skeleton className="h-3 w-28" />
              </div>
            </div>
          ))}
        </Card>
      ) : null}

      {data ? (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex w-fit items-center gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200/70">
              {(
                [
                  { id: 'all' as FilterId, label: 'All', count: notifications.length },
                  { id: 'unread' as FilterId, label: 'Unread', count: unreadCount },
                ]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition',
                    filter === item.id ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
                  )}
                >
                  {item.label}
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none', filter === item.id ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500')}>
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[11.5px] text-slate-400">
              {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : 'You are all caught up.'}
            </p>
          </div>

          <Card className="overflow-hidden">
            {filtered.length === 0 ? (
              <EmptyState
                icon={filter === 'unread' ? CheckCheck : Bell}
                title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
                description={
                  filter === 'unread'
                    ? 'You have read everything. Switch to All to look back at earlier activity.'
                    : 'When a recipient replies, an email bounces, an account disconnects, a campaign finishes, or a sending error happens, you will see it here.'
                }
                action={
                  filter === 'unread' ? (
                    <Button variant="secondary" onClick={() => setFilter('all')}>View all notifications</Button>
                  ) : (
                    <Link href="/compose" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800">
                      <Send className="h-4 w-4" /> Start a campaign
                    </Link>
                  )
                }
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {filtered.map((notification) => {
                  const config = TYPE_CONFIG[notification.type] || { icon: Bell, wrap: 'bg-slate-100 text-slate-600 ring-slate-200', label: 'Update' };
                  const Icon = config.icon;
                  return (
                    <div key={notification.id} className={cn('flex items-start gap-3 px-4 py-4 transition sm:gap-4 sm:px-6', !notification.isRead ? 'bg-brand-50/35' : 'bg-white')}>
                      <span className={cn('mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1', config.wrap)}>
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <button type="button" onClick={() => void handleOpen(notification)} className="group min-w-0 flex-1 text-left focus-visible:outline-none">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          {!notification.isRead ? <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" /> : null}
                          <p className={cn('text-[13.5px]', notification.isRead ? 'font-medium text-slate-700' : 'font-bold text-navy-900 group-hover:text-brand-700')}>{notification.title}</p>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">{config.label}</span>
                        </div>
                        {notification.body ? <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">{notification.body}</p> : null}
                        <p className="mt-1.5 text-[11px] text-slate-400" title={formatDateTime(notification.createdAt)}>
                          {formatRelative(notification.createdAt)} <span className="mx-1 text-slate-300">·</span> {formatDateTime(notification.createdAt)}
                        </p>
                      </button>
                      {!notification.isRead ? (
                        <button
                          type="button"
                          onClick={() => void handleMarkRead(notification)}
                          disabled={busyId === notification.id}
                          className="mt-0.5 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-500 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
                          title="Mark as read"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Mark read</span>
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3.5 text-[11.5px] leading-relaxed text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2">
              <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              Notifications appear here in near real time while you use MegaScout. Reply, bounce, account, campaign, and sending alerts can each be turned on or off.
            </p>
            <Link href="/settings" className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700">
              <Settings className="h-3.5 w-3.5" /> Notification settings
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
