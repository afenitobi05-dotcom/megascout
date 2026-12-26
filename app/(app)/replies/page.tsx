'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CheckCheck,
  Inbox,
  Mail,
  MessageSquareText,
  RefreshCw,
  Reply,
  Search,
  Send,
  Star,
  UserRound,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConversationStatusBadge,
  EmptyState,
  ErrorState,
  Input,
  ProviderMark,
  Skeleton,
  buttonStyles,
} from '@/components/ui';
import { api, useApi } from '@/lib/client';
import { formatDateTime, formatRelative, formatShortDateTime } from '@/lib/format';
import { cn, htmlToText, providerLabel, textToHtml } from '@/lib/shared';
import type { AccountDTO, ConversationDetail, ConversationSummary } from '@/lib/types';

type ConversationCounts = { all: number; unread: number; read: number; replied: number; needs_attention: number };
type ListResponse = { conversations: ConversationSummary[]; counts: ConversationCounts };
type FilterId = 'all' | 'unread' | 'replied' | 'needs_attention' | 'read';

const FILTERS: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'read', label: 'Read' },
  { id: 'replied', label: 'Replied' },
  { id: 'needs_attention', label: 'Needs attention' },
];

function RepliesContent() {
  const searchParams = useSearchParams();
  const initialConversation = searchParams.get('conversation');
  const initialFilter = searchParams.get('filter') as FilterId | null;

  const listApi = useApi<ListResponse>('/api/conversations', { refreshInterval: 5000 });
  const accountsApi = useApi<{ accounts: AccountDTO[] }>('/api/accounts', { refreshInterval: 30000 });
  const [filter, setFilter] = useState<FilterId>(initialFilter && FILTERS.some((item) => item.id === initialFilter) ? initialFilter : 'all');
  const [selectedId, setSelectedId] = useState<string | null>(initialConversation);
  const [search, setSearch] = useState('');
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [flagging, setFlagging] = useState(false);
  const [marking, setMarking] = useState(false);

  const detailApi = useApi<{ conversation: ConversationDetail }>(selectedId ? `/api/conversations/${selectedId}` : null, { refreshInterval: 5000 });
  const detail = detailApi.data?.conversation && detailApi.data.conversation.id === selectedId ? detailApi.data.conversation : null;
  const setDetail = detailApi.setData;
  const refreshList = listApi.refresh;

  const threadRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const markedRef = useRef('');
  const lastMessageCountRef = useRef(0);
  const lastThreadIdRef = useRef('');

  const conversations = listApi.data?.conversations || [];
  const counts = listApi.data?.counts || { all: 0, unread: 0, read: 0, replied: 0, needs_attention: 0 };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((conversation) => {
      if (filter !== 'all' && conversation.status !== filter) return false;
      if (!q) return true;
      return (
        conversation.contactName.toLowerCase().includes(q) ||
        conversation.contactEmail.toLowerCase().includes(q) ||
        conversation.subject.toLowerCase().includes(q) ||
        (conversation.campaignName || '').toLowerCase().includes(q) ||
        conversation.preview.toLowerCase().includes(q)
      );
    });
  }, [conversations, filter, search]);

  const scrollToBottom = useCallback((smooth = false) => {
    const node = threadRef.current;
    if (!node) return;
    window.requestAnimationFrame(() => {
      node.scrollTo({ top: node.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    });
  }, []);

  // Open each conversation at the top so the original campaign email and sender are visible.
  // When a new message arrives in the open thread (a reply is sent or polled in), scroll to it.
  useEffect(() => {
    if (!detail) return;
    if (lastThreadIdRef.current !== detail.id) {
      lastThreadIdRef.current = detail.id;
      lastMessageCountRef.current = detail.messages.length;
      if (threadRef.current) threadRef.current.scrollTop = 0;
      window.requestAnimationFrame(() => {
        if (threadRef.current) threadRef.current.scrollTop = 0;
      });
      return;
    }
    if (detail.messages.length > lastMessageCountRef.current) {
      lastMessageCountRef.current = detail.messages.length;
      scrollToBottom(true);
    }
  }, [detail, scrollToBottom]);

  // Mark unread replies as read as soon as they are opened. A new inbound reply marks it unread again.
  useEffect(() => {
    if (!detail || !selectedId) return;
    if (detail.status !== 'unread') return;
    const key = `${detail.id}:${detail.lastMessageAt}`;
    if (markedRef.current === key) return;
    markedRef.current = key;
    setMarking(true);
    api<{ conversation: ConversationDetail }>(`/api/conversations/${detail.id}`, { method: 'PATCH', json: { markRead: true } })
      .then((result) => {
        if (result.conversation.id === selectedId) {
          setDetail(result);
          void refreshList(true);
        }
      })
      .catch(() => {
        markedRef.current = '';
      })
      .finally(() => setMarking(false));
  }, [detail, selectedId, setDetail, refreshList]);

  const selectedAccount = useMemo(
    () => (accountsApi.data?.accounts || []).find((account) => account.id === detail?.accountId),
    [accountsApi.data, detail?.accountId],
  );
  const canReply = Boolean(selectedAccount && selectedAccount.status === 'active' && selectedAccount.health !== 'error');

  function selectConversation(id: string) {
    if (id === selectedId) return;
    setSelectedId(id);
    setReplyText('');
    setReplyError('');
  }

  function closeConversation() {
    setSelectedId(null);
    setReplyText('');
    setReplyError('');
  }

  async function handleFlag() {
    if (!detail || flagging) return;
    setFlagging(true);
    const next = detail.status !== 'needs_attention';
    try {
      const result = await api<{ conversation: ConversationDetail }>(`/api/conversations/${detail.id}`, {
        method: 'PATCH',
        json: { needsAttention: next },
      });
      setDetail(result);
      void refreshList(true);
      toast.success(next ? 'Marked as needing attention' : 'Attention flag removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the conversation.');
    } finally {
      setFlagging(false);
    }
  }

  async function handleSendReply() {
    if (!detail || sendingReply) return;
    const text = replyText.trim();
    if (!text) {
      setReplyError('Write a reply first.');
      return;
    }
    if (!canReply) {
      setReplyError('This inbox is not available for sending. Reconnect it first.');
      return;
    }
    setSendingReply(true);
    setReplyError('');
    try {
      const bodyHtml = textToHtml(text);
      const result = await api<{ conversation: ConversationDetail }>(`/api/conversations/${detail.id}/reply`, {
        method: 'POST',
        json: { bodyHtml, bodyText: text },
      });
      setDetail({ conversation: result.conversation });
      setReplyText('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      void refreshList(true);
      void accountsApi.refresh(true);
      toast.success('Reply sent', { description: `Your message to ${detail.contactEmail} was sent from ${detail.accountEmail || 'your connected account'}.` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The reply could not be sent.';
      setReplyError(message);
      toast.error('Reply not sent', { description: message });
    } finally {
      setSendingReply(false);
    }
  }

  function handleTextareaChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
    setReplyText(event.target.value);
    setReplyError('');
    const node = event.target;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 220)}px`;
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:mb-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Inbox</div>
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-navy-900 sm:text-[30px]">Replies &amp; Conversations</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">
            Every response from every connected inbox, matched to the person who wrote it and the campaign that started it.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge tone={counts.unread > 0 ? 'indigo' : 'emerald'} dot>
            {counts.unread > 0 ? `${counts.unread} unread` : 'Inbox is clear'}
          </Badge>
          <Badge tone="slate">{counts.all} conversation{counts.all === 1 ? '' : 's'}</Badge>
          <Button variant="secondary" size="sm" icon={RefreshCw} loading={listApi.loading && Boolean(listApi.data)} onClick={() => { void listApi.refresh(); void detailApi.refresh(true); }}>
            Refresh
          </Button>
        </div>
      </div>

      {listApi.error && !listApi.data ? <ErrorState message={listApi.error} onRetry={() => void listApi.refresh()} /> : null}

      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Conversation list */}
        <Card className={cn('flex min-h-[520px] flex-col overflow-hidden lg:h-[calc(100vh-236px)] lg:max-h-[860px] lg:min-h-[560px]', selectedId ? 'hidden lg:flex' : 'flex')}>
          <div className="border-b border-slate-100 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search people, campaigns, or replies..."
                className="h-10 pl-9 text-[13px]"
                aria-label="Search conversations"
              />
            </div>
            <div className="no-scrollbar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition',
                    filter === item.id ? 'bg-navy-900 text-white shadow-sm' : 'bg-slate-100 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800',
                  )}
                >
                  {item.label}
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[9.5px] font-bold leading-none', filter === item.id ? 'bg-white/15 text-white' : 'bg-white text-slate-500')}>
                    {counts[item.id]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {listApi.loading && !listApi.data ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="flex gap-3">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-1/2" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-3/4" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title={conversations.length === 0 ? 'No replies yet' : search ? 'No matches found' : 'Nothing in this view'}
                description={
                  conversations.length === 0
                    ? 'When a recipient replies to one of your campaigns, it lands here with the sender and campaign attached.'
                    : search
                      ? 'Try a different name, email address, or campaign.'
                      : filter === 'needs_attention'
                        ? 'Flag a conversation with the star to keep it in this view.'
                        : 'Choose another filter to see the rest of your inbox.'
                }
                className="py-10"
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {filtered.map((conversation) => {
                  const active = conversation.id === selectedId;
                  const unread = conversation.status === 'unread';
                  return (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => selectConversation(conversation.id)}
                      className={cn(
                        'group relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors',
                        active ? 'bg-brand-50/70' : unread ? 'bg-brand-50/25 hover:bg-slate-50' : 'hover:bg-slate-50/80',
                      )}
                    >
                      {active ? <span className="absolute inset-y-0 left-0 w-[3px] bg-brand-600" /> : null}
                      <div className="relative shrink-0">
                        <Avatar name={conversation.contactName} size="sm" />
                        {unread ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand-500 ring-2 ring-white" /> : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className={cn('truncate text-[13px]', unread ? 'font-bold text-navy-900' : 'font-semibold text-slate-700')}>{conversation.contactName}</p>
                          <span className="shrink-0 pt-0.5 text-[10.5px] text-slate-400">{formatShortDateTime(conversation.lastMessageAt)}</span>
                        </div>
                        <p className="truncate text-[11px] text-slate-500">{conversation.contactEmail}</p>
                        <p className="mt-1.5 truncate text-[11.5px] font-medium text-slate-600">{conversation.subject}</p>
                        <p className={cn('mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed', unread ? 'text-slate-600' : 'text-slate-400')}>{conversation.preview}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                          <ConversationStatusBadge status={conversation.status} />
                          {conversation.campaignName ? (
                            <span className="max-w-[130px] truncate text-[10px] font-medium text-slate-400">{conversation.campaignName}</span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 flex items-center gap-1.5 truncate text-[10px] text-slate-400">
                          <Inbox className="h-3 w-3 shrink-0 text-slate-300" />
                          Received by <span className="truncate font-medium text-slate-500">{conversation.accountEmail || 'unknown account'}</span>
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        {/* Conversation detail */}
        <Card className={cn('flex min-h-[560px] min-w-0 flex-col overflow-hidden lg:h-[calc(100vh-236px)] lg:max-h-[860px] lg:min-h-[560px]', selectedId ? 'flex' : 'hidden lg:flex')}>
          {!selectedId ? (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState
                icon={MessageSquareText}
                title="Pick a conversation to read"
                description="Every reply shows who wrote it, the campaign it belongs to, and which connected inbox received it. You can answer from the same screen."
              />
            </div>
          ) : detailApi.error && !detail ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6">
              <ErrorState message={detailApi.error} onRetry={() => void detailApi.refresh()} />
              <Button variant="secondary" size="sm" icon={ArrowLeft} className="mt-4" onClick={closeConversation}>
                Back to conversations
              </Button>
            </div>
          ) : !detail ? (
            <div className="flex flex-1 flex-col">
              <div className="space-y-3 border-b border-slate-100 p-5">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-12 w-12 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3 w-56" />
                  </div>
                </div>
                <Skeleton className="h-16 w-full" />
              </div>
              <div className="flex-1 space-y-4 bg-slate-50/60 p-5">
                <Skeleton className="h-28 w-3/4" />
                <Skeleton className="ml-auto h-32 w-3/4" />
              </div>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="shrink-0 border-b border-slate-100 bg-white p-4 sm:px-5 sm:py-4">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={closeConversation}
                    className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-navy-900 lg:hidden"
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <Avatar name={detail.contactName} size="md" className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <h2 className="truncate text-base font-bold tracking-tight text-navy-900">{detail.contactName}</h2>
                      <ConversationStatusBadge status={detail.status} />
                      {marking ? <span className="text-[10px] font-medium text-slate-400">Marking read…</span> : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {detail.contactEmail} <span className="mx-1 text-slate-300">·</span> {detail.subject}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleFlag()}
                    disabled={flagging}
                    className={cn(
                      'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition disabled:opacity-50',
                      detail.status === 'needs_attention'
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800',
                    )}
                    title={detail.status === 'needs_attention' ? 'Remove attention flag' : 'Mark as needing attention'}
                  >
                    <Star className={cn('h-3.5 w-3.5', detail.status === 'needs_attention' ? 'fill-amber-500 text-amber-500' : '')} />
                    <span className="hidden sm:inline">{detail.status === 'needs_attention' ? 'Flagged' : 'Needs attention'}</span>
                  </button>
                </div>

                <div className="mt-3.5 grid gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-slate-400">
                      <UserRound className="h-3 w-3" /> Reply from
                    </p>
                    <p className="mt-1 truncate text-[11.5px] font-semibold text-navy-900" title={detail.contactEmail}>{detail.contactEmail}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-slate-400">
                      <Inbox className="h-3 w-3" /> Received by
                    </p>
                    <p className="mt-1 truncate text-[11.5px] font-semibold text-navy-900" title={detail.accountEmail || ''}>{detail.accountEmail || 'Unknown account'}</p>
                    {detail.accountProvider ? <p className="mt-0.5 text-[10px] text-slate-400">{providerLabel(detail.accountProvider)} inbox</p> : null}
                  </div>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-slate-400">
                      <Mail className="h-3 w-3" /> Original campaign
                    </p>
                    {detail.campaignId ? (
                      <Link href={`/campaigns/${detail.campaignId}`} className="mt-1 flex items-center gap-1 truncate text-[11.5px] font-semibold text-brand-600 hover:text-brand-700" title={detail.campaignName || ''}>
                        <span className="truncate">{detail.campaignName || 'View campaign'}</span>
                        <ArrowUpRight className="h-3 w-3 shrink-0" />
                      </Link>
                    ) : (
                      <p className="mt-1 text-[11.5px] font-semibold text-slate-400">Campaign removed</p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-slate-400">Last message</p>
                    <p className="mt-1 truncate text-[11.5px] font-semibold text-navy-900">{formatDateTime(detail.lastMessageAt)}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">{formatRelative(detail.lastMessageAt)}</p>
                  </div>
                </div>
              </div>

              {/* Messages */}
              <div ref={threadRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#f7f8fc] p-4 sm:p-5">
                {detail.messages.map((message) => {
                  const outbound = message.direction === 'outbound';
                  const firstOutboundId = detail.messages.find((item) => item.direction === 'outbound')?.id;
                  const isCampaignEmail = outbound && message.id === firstOutboundId;
                  return (
                    <div key={message.id} className={cn('flex flex-col', outbound ? 'items-end' : 'items-start')}>
                      <div
                        className={cn(
                          'w-full max-w-[94%] overflow-hidden rounded-2xl border shadow-sm sm:max-w-[88%]',
                          outbound ? 'border-brand-100 bg-brand-50/70' : 'border-slate-200 bg-white',
                        )}
                      >
                        <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-2.5', outbound ? 'border-brand-100/80 bg-brand-50' : 'border-slate-100 bg-slate-50/70')}>
                          <div className="flex min-w-0 items-center gap-2">
                            {outbound ? (
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                                <Reply className="h-2.5 w-2.5" />
                              </span>
                            ) : null}
                            <p className="truncate text-[11px] font-semibold text-slate-700">
                              {outbound ? (
                                <>You via <span className="text-brand-700">{message.fromEmail}</span> <span className="font-normal text-slate-400">→ {message.toEmail}</span></>
                              ) : (
                                <><span className="text-navy-900">{detail.contactName}</span> <span className="font-normal text-slate-500">&lt;{message.fromEmail}&gt;</span></>
                              )}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] font-medium text-slate-400" title={formatDateTime(message.createdAt)}>{formatDateTime(message.createdAt)}</span>
                        </div>
                        <div className="px-4 py-3.5">
                          {outbound && isCampaignEmail ? (
                            <p className="mb-2 inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-500 ring-1 ring-slate-200">
                              Original campaign email
                            </p>
                          ) : null}
                          <div className="email-content" dangerouslySetInnerHTML={{ __html: message.bodyHtml || `<p>${message.bodyText}</p>` }} />
                        </div>
                      </div>
                      {!outbound ? (
                        <p className="mt-1.5 px-1 text-[10px] text-slate-400">
                          Received by <span className="font-medium text-slate-500">{detail.accountEmail || 'unknown inbox'}</span>
                        </p>
                      ) : (
                        <p className="mt-1.5 px-1 text-[10px] text-slate-400">
                          Sent from <span className="font-medium text-slate-500">{message.fromEmail}</span>
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Reply composer */}
              <div className="shrink-0 border-t border-slate-100 bg-white p-4 sm:px-5">
                {accountsApi.data && !canReply ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="flex items-start gap-2 text-xs leading-relaxed text-amber-900">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        <span className="font-semibold">{detail.accountEmail || 'This inbox'}</span> is not available for sending. Reconnect it to reply from MegaScout.
                      </span>
                    </p>
                    <Link href="/accounts" className={buttonStyles('secondary', 'sm', 'shrink-0')}>
                      Reconnect account
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-600">
                        <Reply className="h-3.5 w-3.5 text-brand-600" />
                        Reply to {detail.contactName}
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        Sending from <span className="font-medium text-slate-500">{detail.accountEmail || '…'}</span> · signature added automatically
                      </p>
                    </div>
                    <div className={cn('overflow-hidden rounded-2xl border bg-white transition focus-within:ring-4 focus-within:ring-brand-500/10', replyError ? 'border-rose-300' : 'border-slate-200 focus-within:border-brand-300')}>
                      <textarea
                        ref={textareaRef}
                        value={replyText}
                        onChange={handleTextareaChange}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                            event.preventDefault();
                            void handleSendReply();
                          }
                        }}
                        rows={3}
                        placeholder={`Hi ${detail.contactName.split(' ')[0] || 'there'},\n\nWrite your reply here...`}
                        className="block max-h-[220px] min-h-[86px] w-full resize-none border-0 bg-transparent px-3.5 py-3 text-[13px] leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none"
                        aria-label="Reply message"
                        disabled={sendingReply || !accountsApi.data}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-3 py-2">
                        <span className="text-[10px] text-slate-400">Subject: {/^re:/i.test(detail.subject) ? detail.subject : `Re: ${detail.subject}`}</span>
                        <div className="flex items-center gap-2">
                          <span className="hidden text-[10px] text-slate-400 sm:inline">Ctrl / ⌘ + Enter to send</span>
                          <Button
                            variant="primary"
                            size="sm"
                            icon={Send}
                            loading={sendingReply}
                            disabled={!replyText.trim() || !canReply || !accountsApi.data}
                            onClick={() => void handleSendReply()}
                          >
                            Send reply
                          </Button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
                {replyError ? (
                  <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {replyError}
                  </p>
                ) : null}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function RepliesPage() {
  return (
    <Suspense
      fallback={
        <div>
          <div className="mb-7 space-y-2">
            <Skeleton className="h-9 w-80" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
            <Skeleton className="h-[620px]" />
            <Skeleton className="h-[620px]" />
          </div>
        </div>
      }
    >
      <RepliesContent />
    </Suspense>
  );
}
