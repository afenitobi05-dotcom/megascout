'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  Signature,
  Sparkles,
  UserRound,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  ErrorState,
  FieldLabel,
  Input,
  PageHeader,
  Skeleton,
  Switch,
  Textarea,
} from '@/components/ui';
import { api, useApi } from '@/lib/client';
import { formatDate } from '@/lib/format';
import type { NotificationSettings, SessionUser } from '@/lib/types';

const NOTIFICATION_OPTIONS: { key: keyof NotificationSettings; title: string; description: string }[] = [
  { key: 'replies', title: 'New replies', description: 'A recipient answers one of your campaigns.' },
  { key: 'bounces', title: 'Email bounces', description: 'A message cannot be delivered because the mailbox is unavailable.' },
  { key: 'accountIssues', title: 'Account problems', description: 'A connected inbox disconnects or needs to be reconnected.' },
  { key: 'campaignUpdates', title: 'Campaign finishes', description: 'A campaign has processed every recipient in its queue.' },
  { key: 'sendingErrors', title: 'Sending errors', description: 'A message fails to send, or a campaign pauses unexpectedly.' },
];

export default function SettingsPage() {
  const { data, error, loading, refresh, setData } = useApi<{ user: SessionUser }>('/api/auth/me');
  const user = data?.user;

  const [name, setName] = useState('');
  const [signature, setSignature] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [prefs, setPrefs] = useState<NotificationSettings | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setSignature(user.signature || '');
    setPrefs({ ...user.settings.notifications });
  }, [user]);

  const prefsDirty = useMemo(() => {
    if (!user || !prefs) return false;
    return NOTIFICATION_OPTIONS.some((option) => prefs[option.key] !== user.settings.notifications[option.key]);
  }, [prefs, user]);

  async function handleSaveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      toast.error('Enter your full name.');
      return;
    }
    setSavingProfile(true);
    try {
      const result = await api<{ user: SessionUser }>('/api/settings', {
        method: 'PATCH',
        json: { name: name.trim(), signature },
      });
      setData(result);
      toast.success('Profile updated', { description: 'Your name and email signature are saved.' });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSavePrefs() {
    if (!prefs) return;
    setSavingPrefs(true);
    try {
      const result = await api<{ user: SessionUser }>('/api/settings', {
        method: 'PATCH',
        json: { notifications: prefs },
      });
      setData(result);
      toast.success('Notification preferences saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save notification preferences.');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handlePasswordChange(event: React.FormEvent) {
    event.preventDefault();
    setPasswordError('');
    if (!currentPassword || !newPassword) {
      setPasswordError('Enter your current password and a new password.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPasswordError('New password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('The new passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await api('/api/settings/password', { method: 'POST', json: { currentPassword, newPassword } });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed', { description: 'Use your new password the next time you sign in.' });
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not change your password.');
    } finally {
      setSavingPassword(false);
    }
  }

  if (error && !user) {
    return (
      <div>
        <PageHeader title="Settings" description="Manage your profile, signature, notifications, and security." />
        <ErrorState message={error} onRetry={() => void refresh()} />
      </div>
    );
  }

  if (loading && !user) {
    return (
      <div>
        <div className="mb-7 space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-52" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <Skeleton className="h-[350px]" />
            <Skeleton className="h-[360px]" />
            <Skeleton className="h-[280px]" />
          </div>
          <div className="space-y-5">
            <Skeleton className="h-[230px]" />
            <Skeleton className="h-[260px]" />
          </div>
        </div>
      </div>
    );
  }

  if (!user || !prefs) return null;

  return (
    <div>
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Manage your profile, email signature, notification preferences, and password."
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader title="Profile & signature" description="Your name appears across the workspace. Your signature is added to every outgoing email." />
            <form onSubmit={handleSaveProfile} className="space-y-4 p-5 pt-3 sm:p-6 sm:pt-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="settings-name" required>Full name</FieldLabel>
                  <Input id="settings-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
                </div>
                <div>
                  <FieldLabel htmlFor="settings-email" hint="Email cannot be changed here">Sign-in email</FieldLabel>
                  <Input id="settings-email" value={user.email} disabled readOnly />
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="settings-signature" hint={`${signature.length} / 1200`}>
                  Email signature
                </FieldLabel>
                <Textarea
                  id="settings-signature"
                  rows={4}
                  value={signature}
                  onChange={(event) => setSignature(event.target.value.slice(0, 1200))}
                  placeholder={'Alex Morgan\nFounder, Northstar Studio\nmegascout.app'}
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  Plain text with line breaks. It is added automatically to campaigns, test emails, and replies sent from MegaScout.
                </p>
              </div>
              {signature.trim() ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                  <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    <Signature className="h-3 w-3" /> Signature preview
                  </p>
                  <p className="whitespace-pre-line text-[13px] leading-relaxed text-slate-600">{signature}</p>
                </div>
              ) : null}
              <div className="flex justify-end">
                <Button type="submit" variant="primary" icon={Save} loading={savingProfile}>Save profile</Button>
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader title="Notifications" description="Choose which events create an in-app notification. Changes do not affect emails already in your workspace." />
            <div className="p-5 pt-3 sm:p-6 sm:pt-4">
              <div className="divide-y divide-slate-100">
                {NOTIFICATION_OPTIONS.map((option) => (
                  <div key={option.key} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                        <Bell className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-navy-900">{option.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{option.description}</p>
                      </div>
                    </div>
                    <Switch
                      checked={prefs[option.key]}
                      onChange={(value) => setPrefs({ ...prefs, [option.key]: value })}
                      label={option.title}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-[11px] text-slate-400">{prefsDirty ? 'You have unsaved notification changes.' : 'Preferences are up to date.'}</p>
                <Button variant="primary" icon={Save} loading={savingPrefs} disabled={!prefsDirty} onClick={() => void handleSavePrefs()}>
                  Save preferences
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Password" description="Change the password used to sign in to MegaScout." />
            <form onSubmit={handlePasswordChange} className="space-y-4 p-5 pt-3 sm:p-6 sm:pt-4" noValidate>
              <div>
                <FieldLabel htmlFor="current-password" required>Current password</FieldLabel>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => { setCurrentPassword(event.target.value); setPasswordError(''); }}
                    className="pl-10"
                    placeholder="Enter current password"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="new-password" required>New password</FieldLabel>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => { setNewPassword(event.target.value); setPasswordError(''); }}
                    placeholder="At least 8 characters"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="confirm-password" required>Confirm new password</FieldLabel>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => { setConfirmPassword(event.target.value); setPasswordError(''); }}
                    placeholder="Repeat new password"
                  />
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">Use at least 8 characters, including a letter and a number. You stay signed in on this device after changing it.</p>
              {passwordError ? (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {passwordError}
                </div>
              ) : null}
              <div className="flex justify-end">
                <Button type="submit" variant="primary" icon={KeyRound} loading={savingPassword}>Update password</Button>
              </div>
            </form>
          </Card>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-[88px]">
          <Card className="overflow-hidden">
            <div className="relative bg-gradient-to-br from-navy-950 via-navy-900 to-indigo-900 px-5 pb-10 pt-6">
              <div className="bg-grid-dark absolute inset-0 opacity-60" />
              <div className="relative flex items-start justify-between">
                <Avatar name={user.name} size="xl" className="ring-4 ring-white/10" />
                {user.email === 'demo@megascout.app' ? (
                  <Badge tone="indigo" className="bg-white/10 text-indigo-100 ring-white/15"><Sparkles className="h-3 w-3" /> Demo workspace</Badge>
                ) : (
                  <Badge tone="emerald" className="bg-white/10 text-emerald-200 ring-white/15"><CheckCircle2 className="h-3 w-3" /> Active</Badge>
                )}
              </div>
              <p className="relative mt-4 truncate text-lg font-bold tracking-tight text-white">{user.name}</p>
              <p className="relative mt-0.5 truncate text-xs text-slate-300">{user.email}</p>
            </div>
            <div className="-mt-4 space-y-3 rounded-t-2xl bg-white p-5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Member since</span>
                <span className="font-medium text-slate-700">{formatDate(user.createdAt)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Workspace</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700"><UserRound className="h-3.5 w-3.5 text-brand-500" /> Private to you</span>
              </div>
              <Link href="/accounts" className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3 font-semibold text-brand-600 transition hover:bg-brand-50">
                Manage email accounts <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Security &amp; privacy
            </h3>
            <ul className="mt-3.5 space-y-3 text-xs leading-relaxed text-slate-500">
              <li className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                Passwords are stored as one-way bcrypt hashes. MegaScout cannot read them.
              </li>
              <li className="flex items-start gap-2.5">
                <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                OAuth tokens and SMTP app passwords are encrypted at rest with AES-256-GCM.
              </li>
              <li className="flex items-start gap-2.5">
                <UserRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                Every account, list, campaign, and reply belongs to one workspace. Other users cannot see it.
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                Unsubscribe requests are recorded automatically and skipped in future campaigns.
              </li>
            </ul>
          </Card>

          <div className="rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3.5 text-[11.5px] leading-relaxed text-slate-500">
            Need to switch workspaces or sign out? Use your profile at the bottom of the sidebar.
          </div>
        </aside>
      </div>
    </div>
  );
}
