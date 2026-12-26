'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquareText,
  Send,
  Settings,
  SquarePen,
  UsersRound,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Brand } from './brand';
import { Avatar, Badge, Button, buttonStyles } from './ui';
import { api, useApi } from '@/lib/client';
import { cn } from '@/lib/shared';
import type { SessionUser } from '@/lib/types';
import { toast } from 'sonner';

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  repliesBadge?: boolean;
  notificationsBadge?: boolean;
};

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Workspace',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/accounts', label: 'Email Accounts', icon: Mail },
      { href: '/recipients', label: 'Recipient Manager', icon: UsersRound },
      { href: '/compose', label: 'Compose Email', icon: SquarePen },
      { href: '/campaigns', label: 'Campaigns', icon: Send },
      { href: '/replies', label: 'Replies & Conversations', icon: MessageSquareText, repliesBadge: true },
    ],
  },
  {
    section: 'Account',
    items: [
      { href: '/notifications', label: 'Notifications', icon: Bell, notificationsBadge: true },
      { href: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const PAGE_TITLES: { match: (path: string) => boolean; title: string; section: string }[] = [
  { match: (p) => p === '/dashboard', title: 'Dashboard', section: 'Overview' },
  { match: (p) => p.startsWith('/accounts'), title: 'Email Accounts', section: 'Workspace' },
  { match: (p) => p.startsWith('/recipients'), title: 'Recipient Manager', section: 'Workspace' },
  { match: (p) => p.startsWith('/compose'), title: 'Compose Email', section: 'Workspace' },
  { match: (p) => p === '/campaigns', title: 'Campaigns', section: 'Workspace' },
  { match: (p) => p.startsWith('/campaigns/'), title: 'Campaign details', section: 'Campaigns' },
  { match: (p) => p.startsWith('/replies'), title: 'Replies & Conversations', section: 'Inbox' },
  { match: (p) => p.startsWith('/notifications'), title: 'Notifications', section: 'Account' },
  { match: (p) => p.startsWith('/settings'), title: 'Settings', section: 'Account' },
];

type SidebarData = {
  unreadReplies: number;
  unreadNotifications: number;
  totalAccounts: number;
  activeAccounts: number;
  accountLimit: number;
};

export function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { data: sidebar, refresh: refreshSidebar } = useApi<SidebarData>('/api/sidebar', { refreshInterval: 15000 });
  const page = PAGE_TITLES.find((entry) => entry.match(pathname || '')) || { title: 'MegaScout', section: 'Workspace' };

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Refresh badges when the user navigates (for example after reading a reply).
  useEffect(() => {
    void refreshSidebar(true);
  }, [pathname, refreshSidebar]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await api('/api/auth/logout', { method: 'POST' });
      window.location.replace('/login');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not sign out.');
      setLoggingOut(false);
    }
  }

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-[72px] items-center justify-between px-5">
        <Link href="/dashboard" aria-label="MegaScout dashboard">
          <Brand dark />
        </Link>
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 pt-3">
        <Link
          href="/compose"
          className="group flex w-full items-center justify-between rounded-xl bg-gradient-to-r from-brand-500 to-indigo-500 px-3.5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/30 transition hover:from-brand-400 hover:to-indigo-400"
        >
          <span className="inline-flex items-center gap-2.5">
            <SquarePen className="h-4 w-4" />
            New campaign
          </span>
          <ChevronRight className="h-4 w-4 opacity-70 transition group-hover:translate-x-0.5" />
        </Link>
      </div>

      <nav className="no-scrollbar mt-5 flex-1 overflow-y-auto px-3 pb-4">
        {NAV.map((group) => (
          <div key={group.section} className="mb-5">
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{group.section}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = item.href === '/campaigns' ? pathname === '/campaigns' : pathname === item.href || pathname?.startsWith(item.href + '/');
                const count = item.repliesBadge ? sidebar?.unreadReplies || 0 : item.notificationsBadge ? sidebar?.unreadNotifications || 0 : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors',
                      active ? 'bg-white/[0.11] text-white shadow-sm' : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100',
                    )}
                  >
                    {active ? <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-indigo-400" /> : null}
                    <item.icon className={cn('h-[17px] w-[17px] shrink-0 transition-colors', active ? 'text-indigo-300' : 'text-slate-500 group-hover:text-slate-300')} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {count > 0 ? (
                      <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-indigo-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        {count > 99 ? '99+' : count}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mx-4 mb-4 rounded-2xl border border-white/[0.08] bg-white/[0.05] p-4">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Zap className="h-3.5 w-3.5 text-indigo-300" />
            Sending capacity
          </span>
          <span className="text-[11px] font-semibold text-slate-400">
            {sidebar?.activeAccounts ?? '—'} / {sidebar?.accountLimit ?? 20}
          </span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-violet-400 transition-all duration-500"
            style={{ width: `${Math.min(100, ((sidebar?.activeAccounts || 0) / (sidebar?.accountLimit || 20)) * 100)}%` }}
          />
        </div>
        <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
          {sidebar
            ? sidebar.totalAccounts < sidebar.accountLimit
              ? `You can connect ${sidebar.accountLimit - sidebar.totalAccounts} more account${sidebar.accountLimit - sidebar.totalAccounts === 1 ? '' : 's'}.`
              : `All ${sidebar.accountLimit} account slots are in use.`
            : 'Checking account capacity…'}
        </p>
        <Link href="/accounts" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-300 hover:text-indigo-200">
          Manage accounts <ChevronRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="border-t border-white/[0.07] px-4 py-4">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-white">{user.name}</p>
            <p className="truncate text-[11px] text-slate-400">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] overflow-hidden bg-navy-950 lg:block">
        <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-brand-600/20 blur-[90px]" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-violet-600/10 blur-[90px]" />
        <div className="relative h-full">{navContent}</div>
      </aside>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div className="fixed inset-0 z-[60] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button
              type="button"
              aria-label="Close navigation"
              className="absolute inset-0 bg-navy-950/55 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              className="relative h-full w-[280px] max-w-[86vw] overflow-hidden bg-navy-950 shadow-2xl"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'tween', duration: 0.22, ease: 'easeOut' }}
            >
              <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-brand-600/20 blur-[90px]" />
              <div className="relative h-full">{navContent}</div>
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-[#f5f7fb]/85 backdrop-blur-xl">
          <div className="mx-auto flex h-[64px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-4 w-4" />
              </button>
              <Link href="/dashboard" className="lg:hidden" aria-label="MegaScout dashboard">
                <Brand size="sm" />
              </Link>
              <div className="hidden min-w-0 sm:block">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <span>{page.section}</span>
                  <ChevronRight className="h-3 w-3" />
                  <span className="truncate text-slate-600">{page.title}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 md:inline-flex">
                <span className="h-1.5 w-1.5 animate-soft-pulse rounded-full bg-emerald-500" />
                Live sync
              </span>
              <Link
                href="/compose"
                className={buttonStyles('primary', 'sm', 'hidden h-9 sm:inline-flex')}
              >
                <SquarePen className="h-3.5 w-3.5" />
                Compose
              </Link>
              <Link
                href="/notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-slate-300 hover:text-navy-900"
                aria-label={`Notifications${sidebar?.unreadNotifications ? `, ${sidebar.unreadNotifications} unread` : ''}`}
              >
                <Bell className="h-4 w-4" />
                {sidebar?.unreadNotifications ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-[#f5f7fb]">
                    {sidebar.unreadNotifications > 9 ? '9+' : sidebar.unreadNotifications}
                  </span>
                ) : null}
              </Link>
              <Link href="/settings" aria-label="Account settings" className="hidden rounded-full ring-offset-2 transition hover:ring-2 hover:ring-brand-300 sm:inline-flex">
                <Avatar name={user.name} size="sm" />
              </Link>
            </div>
          </div>
        </header>

        <main className="hero-gradient mx-auto w-full max-w-[1440px] px-4 pb-14 pt-6 sm:px-6 lg:px-8 lg:pt-7">{children}</main>
      </div>
    </div>
  );
}
