'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowRight,
  Bold,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  FileText,
  FlaskConical,
  Italic,
  Link2,
  List,
  ListOrdered,
  Mail,
  Paperclip,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Underline,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  ErrorState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  ProviderMark,
  Select,
  Skeleton,
} from '@/components/ui';
import { ComposeDialogs, ComposeReviewDialog } from '@/components/compose-dialogs';
import { api, useApi } from '@/lib/client';
import { formatBytes } from '@/lib/format';
import { cn, escapeHtml, htmlToText, normalizeEmail, renderTemplate, templateVars } from '@/lib/shared';
import type { AccountDTO, CampaignDetail, RecipientDTO, RecipientListSummary, SessionUser } from '@/lib/types';

type Attachment = { id?: string; name: string; mimeType: string; size: number; contentBase64: string };
type SendingMode = 'round_robin' | 'single';
type ListDetail = {
  list: { id: string; name: string; total: number; recipients: RecipientDTO[] };
};

const MAX_FILES = 3;
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const MAX_TOTAL_BYTES = 6 * 1024 * 1024;

function decodeBasic(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

function ComposeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftParam = searchParams.get('draft');
  const listParam = searchParams.get('list');

  const listsApi = useApi<{ lists: RecipientListSummary[] }>('/api/lists');
  const accountsApi = useApi<{ accounts: AccountDTO[]; limit: number }>('/api/accounts', { refreshInterval: 20000 });
  const meApi = useApi<{ user: SessionUser }>('/api/auth/me');
  const lists = listsApi.data?.lists || [];
  const accounts = accountsApi.data?.accounts || [];
  const activeAccounts = accounts.filter((account) => account.status === 'active' && account.health !== 'error');
  const signature = meApi.data?.user.signature || '';

  const [draftId, setDraftId] = useState<string | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(Boolean(draftParam));
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [listId, setListId] = useState<string | null>(null);
  const [accountIds, setAccountIds] = useState<string[]>([]);
  const [sendingMode, setSendingMode] = useState<SendingMode>('round_robin');
  const [bodyHtml, setBodyHtml] = useState('');
  const [initialHtml, setInitialHtml] = useState('');
  const [editorKey, setEditorKey] = useState(1);
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  const [savingDraft, setSavingDraft] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState('');

  const [testOpen, setTestOpen] = useState(false);
  const [testAccountId, setTestAccountId] = useState('');
  const [testTo, setTestTo] = useState('');
  const [testError, setTestError] = useState('');
  const [testing, setTesting] = useState(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewName, setReviewName] = useState('');
  const [consent, setConsent] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [sending, setSending] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const listPrefillRef = useRef(false);

  const selectedList = lists.find((list) => list.id === listId) || null;
  const listDetail = useApi<ListDetail>(listId ? `/api/lists/${listId}` : null);
  const sample = listDetail.data?.list.recipients?.[0];

  // Load an existing draft when ?draft= is present.
  useEffect(() => {
    if (!draftParam) return;
    let cancelled = false;
    setLoadingDraft(true);
    api<{ campaign: CampaignDetail }>(`/api/campaigns/${draftParam}`)
      .then(({ campaign }) => {
        if (cancelled) return;
        if (campaign.status !== 'draft') {
          toast.info('That campaign was already sent', { description: 'Opening its performance page instead.' });
          router.replace(`/campaigns/${campaign.id}`);
          return;
        }
        setDraftId(campaign.id);
        setName(campaign.name === 'Untitled campaign' ? '' : campaign.name);
        setSubject(campaign.subject);
        setListId(campaign.listId);
        setAccountIds(campaign.accountIds);
        setSendingMode(campaign.sendingMode === 'single' ? 'single' : 'round_robin');
        setAttachments(
          campaign.attachments.map((attachment) => ({
            id: attachment.id,
            name: attachment.name,
            mimeType: attachment.mimeType,
            size: Math.round((attachment.contentBase64.length * 3) / 4),
            contentBase64: attachment.contentBase64,
          })),
        );
        setInitialHtml(campaign.bodyHtml);
        setBodyHtml(campaign.bodyHtml);
        setEditorKey((key) => key + 1);
        setLoadingDraft(false);
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(err instanceof Error ? err.message : 'Could not load the draft.');
        setLoadingDraft(false);
        router.replace('/compose');
      });
    return () => {
      cancelled = true;
    };
  }, [draftParam, router]);

  // Pre-select a recipient list when arriving from the Recipient Manager.
  useEffect(() => {
    if (draftParam || listPrefillRef.current) return;
    if (listParam && lists.some((list) => list.id === listParam)) {
      listPrefillRef.current = true;
      setListId(listParam);
    }
  }, [draftParam, listParam, lists]);

  // Put draft HTML into the editor only when a draft is loaded. The editor is otherwise
  // uncontrolled so typing and cursor position are never overwritten by React re-renders.
  useEffect(() => {
    const node = editorRef.current;
    if (node) node.innerHTML = initialHtml;
  }, [editorKey, initialHtml, loadingDraft]);

  useEffect(() => {
    setTestAccountId((current) => {
      if (current && activeAccounts.some((account) => account.id === current)) return current;
      const preferred = accountIds.find((id) => activeAccounts.some((account) => account.id === id));
      return preferred || activeAccounts[0]?.id || '';
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountsApi.data]);

  const selectedActive = accountIds
    .map((id) => activeAccounts.find((account) => account.id === id))
    .filter((account): account is AccountDTO => Boolean(account));
  const selectedInactiveCount = accountIds.filter((id) => !activeAccounts.some((account) => account.id === id)).length;
  const onlyDemoSelected = selectedActive.length > 0 && selectedActive.every((account) => account.isDemo);
  const bodyText = htmlToText(bodyHtml).trim();

  const previewVars = useMemo(() => {
    if (sample) {
      return templateVars({
        email: sample.email,
        first_name: sample.firstName,
        last_name: sample.lastName,
        company: sample.company,
      });
    }
    return templateVars({ email: 'sarah.chen@example.com', first_name: 'Sarah', last_name: 'Chen', company: 'Lumen Labs' });
  }, [sample]);

  const previewHtml = useMemo(() => {
    const rendered = bodyHtml.trim()
      ? renderTemplate(bodyHtml, previewVars)
      : '<p style="color:#94a3b8">Your message preview will appear here as you type.</p>';
    const signatureHtml = signature.trim()
      ? `<div style="margin-top:20px;color:#334155;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">${escapeHtml(signature.trim()).replace(/\n/g, '<br />')}</div>`
      : '';
    const footer = `<div style="margin-top:28px;padding-top:16px;border-top:1px solid #e2e8f0;color:#64748b;font-family:Arial,sans-serif;font-size:12px;line-height:1.6"><p style="margin:0 0 6px">You are receiving this email because you gave the sender permission to contact you.</p><p style="margin:0"><a href="https://megascout.app/unsubscribe?token=preview" style="color:#4f46e5">Unsubscribe</a></p></div>`;
    return `${rendered}${signatureHtml}${footer}`;
  }, [bodyHtml, previewVars, signature]);

  const previewDoc = useMemo(
    () =>
      `<!doctype html><html><head><meta charset="utf-8" /><style>body{margin:26px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.7;color:#334155;background:#fff}p{margin:0 0 .8em}a{color:#4f46e5}ul,ol{padding-left:1.4em}h1,h2,h3{color:#0f172a;font-weight:700;margin:.6em 0 .4em}blockquote{border-left:3px solid #cbd5e1;margin:.7em 0;padding-left:.9em;color:#475569}</style></head><body>${previewHtml}</body></html>`,
    [previewHtml],
  );
  const renderedSubject = decodeBasic(renderTemplate(subject.trim() || 'Your subject line', previewVars));
  const sampleLabel = sample
    ? sample.firstName
      ? `${sample.firstName} ${sample.lastName}`.trim()
      : sample.email
    : 'Sarah Chen';

  function validate(): string[] {
    const issues: string[] = [];
    if (!subject.trim()) issues.push('Add a subject line.');
    if (bodyText.length < 5) issues.push('Write a message before continuing.');
    if (!listId) issues.push('Choose a saved recipient list.');
    else if (!selectedList) issues.push('The selected recipient list is no longer available.');
    else if (selectedList.total === 0) issues.push('The selected recipient list is empty.');
    if (accountIds.length === 0 || selectedActive.length === 0) {
      issues.push('Select at least one active sending account.');
    } else if (selectedInactiveCount > 0) {
      issues.push('Remove unavailable or disconnected sending accounts, or reconnect them first.');
    } else if (sendingMode === 'single' && selectedActive.length !== 1) {
      issues.push('Single sender mode needs exactly one active account.');
    }
    return issues;
  }

  function syncEditor() {
    setBodyHtml(editorRef.current?.innerHTML || '');
  }

  function exec(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncEditor();
  }

  function insertVariable(variable: string) {
    editorRef.current?.focus();
    document.execCommand('insertText', false, `{{${variable}}}`);
    syncEditor();
  }

  function openLinkModal() {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0 && editorRef.current?.contains(selection.anchorNode)) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange();
      setLinkText(selection.toString());
    } else {
      savedRangeRef.current = null;
      setLinkText('');
    }
    setLinkUrl('');
    setLinkError('');
    setLinkOpen(true);
  }

  function insertLink() {
    let url = linkUrl.trim();
    if (!url) {
      setLinkError('Enter a web address.');
      return;
    }
    if (!/^(https?:\/\/|mailto:)/i.test(url)) url = `https://${url}`;
    editorRef.current?.focus();
    const selection = window.getSelection();
    if (savedRangeRef.current && selection) {
      selection.removeAllRanges();
      selection.addRange(savedRangeRef.current);
    }
    if (linkText.trim() && savedRangeRef.current && !savedRangeRef.current.collapsed) {
      document.execCommand('createLink', false, url);
    } else {
      document.execCommand('insertHTML', false, `<a href="${escapeHtml(url)}">${escapeHtml(linkText.trim() || url)}</a>&nbsp;`);
    }
    syncEditor();
    setLinkOpen(false);
  }

  function selectList(nextId: string) {
    setListId(nextId || null);
  }

  function changeMode(mode: SendingMode) {
    setSendingMode(mode);
    if (mode === 'single') {
      setAccountIds((current) => {
        const firstActive = current.find((id) => activeAccounts.some((account) => account.id === id));
        return firstActive ? [firstActive] : current.slice(0, 1);
      });
    }
  }

  function toggleAccount(accountId: string) {
    if (sendingMode === 'single') {
      setAccountIds([accountId]);
      return;
    }
    setAccountIds((current) => (current.includes(accountId) ? current.filter((id) => id !== accountId) : [...current, accountId]));
  }

  async function handleAttachmentFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    let next = [...attachments];
    const incoming = Array.from(files);
    if (incoming.length > MAX_FILES - next.length) {
      toast.error(`You can attach up to ${MAX_FILES} files`);
    }
    for (const file of incoming) {
      if (next.length >= MAX_FILES) break;
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`"${file.name}" is too large`, { description: 'Each attachment must be 3 MB or smaller.' });
        continue;
      }
      const total = next.reduce((sum, item) => sum + item.size, 0) + file.size;
      if (total > MAX_TOTAL_BYTES) {
        toast.error('Attachments are too large', { description: 'Keep all attachments under 6 MB in total.' });
        continue;
      }
      try {
        const contentBase64 = await readFileBase64(file);
        next = [
          ...next,
          { name: file.name.slice(0, 180), mimeType: file.type || 'application/octet-stream', size: file.size, contentBase64 },
        ];
      } catch {
        toast.error(`Could not read "${file.name}".`);
      }
    }
    setAttachments(next);
    if (attachmentInputRef.current) attachmentInputRef.current.value = '';
  }

  function removeAttachment(index: number) {
    setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function attachmentPayload() {
    return attachments.map((attachment) => ({
      name: attachment.name,
      mimeType: attachment.mimeType,
      contentBase64: attachment.contentBase64,
    }));
  }

  async function handleSaveDraft() {
    if (loadingDraft) return;
    if (selectedInactiveCount > 0) {
      toast.error('Remove unavailable sending accounts before saving.');
      return;
    }
    setSavingDraft(true);
    try {
      const result = await api<{ id: string }>('/api/campaigns', {
        method: 'POST',
        json: {
          id: draftId,
          name: name.trim(),
          subject: subject.trim(),
          bodyHtml,
          listId: listId || null,
          accountIds: selectedActive.map((account) => account.id),
          sendingMode,
          attachments: attachmentPayload(),
          consentConfirmed: false,
        },
      });
      setDraftId(result.id);
      toast.success('Draft saved', { description: 'You can finish and send it whenever you are ready.' });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the draft.');
    } finally {
      setSavingDraft(false);
    }
  }

  function handleReviewClick() {
    if (loadingDraft) return;
    const issues = validate();
    if (issues.length > 0) {
      toast.error('One moment — a few details are missing', { description: issues[0] });
      return;
    }
    setReviewName(name.trim() || subject.trim().slice(0, 70) || 'Untitled campaign');
    setConsent(false);
    setReviewError('');
    setReviewOpen(true);
  }

  async function handleConfirmSend() {
    if (!consent) {
      setReviewError('Confirm recipient permission before sending.');
      return;
    }
    setSending(true);
    setReviewError('');
    try {
      const saved = await api<{ id: string }>('/api/campaigns', {
        method: 'POST',
        json: {
          id: draftId,
          name: reviewName.trim() || subject.trim().slice(0, 70) || 'Untitled campaign',
          subject: subject.trim(),
          bodyHtml,
          listId: listId || null,
          accountIds: selectedActive.map((account) => account.id),
          sendingMode,
          attachments: attachmentPayload(),
          consentConfirmed: true,
        },
      });
      setDraftId(saved.id);
      await api(`/api/campaigns/${saved.id}/send`, { method: 'POST' });
      toast.success('Campaign is on its way', { description: 'Watch live progress on the campaign page.' });
      router.push(`/campaigns/${saved.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not start the campaign.';
      setReviewError(message);
      setSending(false);
    }
  }

  function openTestModal() {
    const preferred = selectedActive[0]?.id || activeAccounts[0]?.id;
    if (!preferred) {
      toast.error('Connect an active sending account first.');
      return;
    }
    setTestAccountId(preferred);
    setTestTo(meApi.data?.user.email || '');
    setTestError('');
    setTestOpen(true);
  }

  async function handleSendTest(event: React.FormEvent) {
    event.preventDefault();
    if (!testAccountId || !testTo.trim()) {
      setTestError('Choose an account and enter a destination email.');
      return;
    }
    setTesting(true);
    setTestError('');
    try {
      const result = await api<{ sentTo: string; from: string }>('/api/campaigns/test', {
        method: 'POST',
        json: {
          accountId: testAccountId,
          toEmail: testTo.trim(),
          subject: subject.trim(),
          bodyHtml,
          listId: listId || null,
          attachments: attachmentPayload(),
        },
      });
      const account = activeAccounts.find((item) => item.id === testAccountId);
      setTestOpen(false);
      if (account?.isDemo) {
        toast.success('Test simulated', { description: `Demo inbox ${result.from} does not contact real mail servers. No email was sent to ${result.sentTo}.` });
      } else {
        toast.success('Test email sent', { description: `Sent to ${result.sentTo} from ${result.from}.` });
      }
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Could not send the test email.');
    } finally {
      setTesting(false);
    }
  }

  const checklist = [
    { label: 'Subject line added', ok: subject.trim().length > 0 },
    { label: 'Message written', ok: bodyText.length >= 5 },
    { label: 'Recipient list selected', ok: Boolean(listId && selectedList && selectedList.total > 0) },
    { label: 'Sending account selected', ok: selectedActive.length > 0 && selectedInactiveCount === 0 && (sendingMode !== 'single' || selectedActive.length === 1) },
  ];
  const readyCount = checklist.filter((item) => item.ok).length;
  const testAccount = activeAccounts.find((account) => account.id === testAccountId);

  if (loadingDraft) {
    return (
      <div>
        <PageHeader eyebrow="Workspace" title="Compose Email" description="Loading your draft..." />
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-[620px]" />
          <div className="space-y-5">
            <Skeleton className="h-40" />
            <Skeleton className="h-72" />
          </div>
        </div>
      </div>
    );
  }

  const canAttempt = listsApi.data && accountsApi.data;

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title={draftId ? 'Edit draft' : 'Compose Email'}
        description="Write once, personalize with variables, and send from one or several connected accounts."
        actions={
          <>
            <Button variant="secondary" size="md" icon={Eye} onClick={() => setPreviewOpen(true)}>
              Preview
            </Button>
            <Button variant="secondary" size="md" icon={Save} loading={savingDraft} onClick={() => void handleSaveDraft()}>
              Save draft
            </Button>
            <Button variant="secondary" size="md" icon={FlaskConical} onClick={openTestModal}>
              Send test
            </Button>
            <Button variant="primary" size="md" icon={ArrowRight} onClick={handleReviewClick} disabled={!canAttempt} className="flex-row-reverse">
              Continue to review
            </Button>
          </>
        }
      />

      {listsApi.error && !listsApi.data ? (
        <ErrorState message={listsApi.error} onRetry={() => void listsApi.refresh()} />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-5">
            <Card className="overflow-hidden">
              <div className="space-y-4 p-4 sm:p-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="campaign-name" hint="Optional — defaults to the subject">
                      Campaign name
                    </FieldLabel>
                    <Input
                      id="campaign-name"
                      placeholder="e.g. Q2 Founder Outreach"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={100}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="subject" required hint={`${subject.length}/250`}>
                      Subject line
                    </FieldLabel>
                    <Input
                      id="subject"
                      placeholder="e.g. {{first_name}}, a faster way to manage outbound?"
                      value={subject}
                      onChange={(event) => setSubject(event.target.value.slice(0, 250))}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="text-[13px] font-semibold text-slate-700">
                      Message <span className="text-rose-500">*</span>
                    </span>
                    <span className="text-xs text-slate-400">Rich text · links supported</span>
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-500/10">
                    <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-100 bg-slate-50/70 px-2.5 py-2">
                      {[
                        { command: 'bold', icon: Bold, label: 'Bold' },
                        { command: 'italic', icon: Italic, label: 'Italic' },
                        { command: 'underline', icon: Underline, label: 'Underline' },
                      ].map((tool) => (
                        <button
                          key={tool.command}
                          type="button"
                          title={tool.label}
                          aria-label={tool.label}
                          onMouseDown={(event) => {
                            event.preventDefault();
                            exec(tool.command);
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-navy-900 hover:shadow-sm"
                        >
                          <tool.icon className="h-4 w-4" />
                        </button>
                      ))}
                      <span className="mx-1 h-5 w-px bg-slate-200" />
                      <button
                        type="button"
                        title="Heading"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          exec('formatBlock', 'h2');
                        }}
                        className="inline-flex h-8 items-center justify-center rounded-lg px-2 text-xs font-bold text-slate-500 transition hover:bg-white hover:text-navy-900 hover:shadow-sm"
                      >
                        H2
                      </button>
                      <button
                        type="button"
                        title="Bulleted list"
                        aria-label="Bulleted list"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          exec('insertUnorderedList');
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-navy-900 hover:shadow-sm"
                      >
                        <List className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Numbered list"
                        aria-label="Numbered list"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          exec('insertOrderedList');
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-navy-900 hover:shadow-sm"
                      >
                        <ListOrdered className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Insert link"
                        aria-label="Insert link"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          openLinkModal();
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-navy-900 hover:shadow-sm"
                      >
                        <Link2 className="h-4 w-4" />
                      </button>
                      <span className="mx-1 h-5 w-px bg-slate-200" />
                      <button
                        type="button"
                        title="Clear formatting"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          exec('removeFormat');
                        }}
                        className="inline-flex h-8 items-center justify-center rounded-lg px-2 text-[11px] font-semibold text-slate-500 transition hover:bg-white hover:text-navy-900 hover:shadow-sm"
                      >
                        Clear
                      </button>
                    </div>
                    <div
                      key={editorKey}
                      ref={editorRef}
                      contentEditable
                      suppressContentEditableWarning
                      role="textbox"
                      aria-multiline="true"
                      aria-label="Message body"
                      data-placeholder="Hi {{first_name}},&#10;&#10;Write a short, useful message here..."
                      className="rich-editor px-4 py-4 sm:px-5"
                      onInput={syncEditor}
                      onBlur={syncEditor}
                    />
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                      <Sparkles className="h-3 w-3 text-brand-500" /> Personalize:
                    </span>
                    {[
                      { key: 'first_name', label: 'First name' },
                      { key: 'last_name', label: 'Last name' },
                      { key: 'company', label: 'Company' },
                      { key: 'email', label: 'Email' },
                    ].map((variable) => (
                      <button
                        key={variable.key}
                        type="button"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          insertVariable(variable.key);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[10.5px] font-medium text-slate-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
                        title={`Insert {{${variable.key}}}`}
                      >
                        {`{{${variable.key}}}`}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                    Variables work in the subject and message. Missing first names fall back to &ldquo;there&rdquo;. Add names by uploading a CSV in the{' '}
                    <Link href="/recipients" className="font-semibold text-brand-600 hover:text-brand-700">Recipient Manager</Link>.
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                    <Paperclip className="h-4 w-4 text-brand-600" />
                    Attachments
                    {attachments.length > 0 ? <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">{attachments.length}</span> : null}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Up to {MAX_FILES} files, 3 MB each (6 MB total). Supported for Gmail, Outlook, and SMTP accounts.
                  </p>
                </div>
                <input
                  ref={attachmentInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(event) => void handleAttachmentFiles(event.target.files)}
                />
                <Button variant="secondary" size="sm" icon={Plus} onClick={() => attachmentInputRef.current?.click()} disabled={attachments.length >= MAX_FILES}>
                  Attach files
                </Button>
              </div>
              {attachments.length > 0 ? (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {attachments.map((attachment, index) => (
                    <div key={`${attachment.name}-${index}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-navy-900">{attachment.name}</p>
                        <p className="mt-0.5 text-[10.5px] text-slate-400">{formatBytes(attachment.size)} · {attachment.mimeType || 'file'}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttachment(index)}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Remove ${attachment.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-3 text-center text-xs text-slate-400">
                  No attachments yet. You can send a test to check how they look.
                </div>
              )}
            </Card>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-[11.5px] leading-relaxed text-slate-400">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                Your signature from Settings is added automatically. Every sent email includes an unsubscribe link.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="secondary" size="md" icon={Save} loading={savingDraft} onClick={() => void handleSaveDraft()}>
                  Save draft
                </Button>
                <Button variant="primary" size="md" icon={ArrowRight} onClick={handleReviewClick} className="flex-row-reverse">
                  Review &amp; send
                </Button>
              </div>
            </div>
          </div>

          <aside className="min-w-0 space-y-5 xl:sticky xl:top-[88px]">
            <Card className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                  <UsersRound className="h-4 w-4 text-brand-600" />
                  Recipients
                </h2>
                <Link href="/recipients" className="text-[11px] font-semibold text-brand-600 hover:text-brand-700">
                  Manage lists
                </Link>
              </div>
              <div className="mt-3">
                <FieldLabel htmlFor="list-select">Saved recipient list</FieldLabel>
                <Select id="list-select" value={listId || ''} onChange={(event) => selectList(event.target.value)} disabled={listsApi.loading && !listsApi.data}>
                  <option value="">{listsApi.loading && !listsApi.data ? 'Loading lists...' : 'Choose a saved list'}</option>
                  {lists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.name} ({list.total})
                    </option>
                  ))}
                </Select>
              </div>
              {lists.length === 0 && listsApi.data ? (
                <Link href="/recipients" className="mt-3 flex items-center justify-between rounded-xl border border-dashed border-brand-200 bg-brand-50/50 px-3 py-2.5 text-xs font-medium text-brand-700 transition hover:bg-brand-50">
                  No saved lists yet — create one
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : null}
              {selectedList ? (
                <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3">
                  <div>
                    <p className="text-xs font-semibold text-navy-900">{selectedList.total} valid recipient{selectedList.total === 1 ? '' : 's'}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">Unsubscribed addresses are skipped automatically.</p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
                    <Mail className="h-4 w-4" />
                  </span>
                </div>
              ) : (
                <p className="mt-3 text-[11.5px] leading-relaxed text-slate-400">Pick a list to see how many people will receive this campaign.</p>
              )}
            </Card>

            <Card className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                  <Send className="h-4 w-4 text-brand-600" />
                  Sending accounts
                </h2>
                <Link href="/accounts" className="text-[11px] font-semibold text-brand-600 hover:text-brand-700">
                  Manage
                </Link>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => changeMode('round_robin')}
                  className={cn('rounded-lg px-2 py-2 text-[11.5px] font-semibold transition', sendingMode === 'round_robin' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}
                >
                  Smart rotation
                </button>
                <button
                  type="button"
                  onClick={() => changeMode('single')}
                  className={cn('rounded-lg px-2 py-2 text-[11.5px] font-semibold transition', sendingMode === 'single' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}
                >
                  Single sender
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                {sendingMode === 'round_robin'
                  ? 'Sends are spread evenly across the selected accounts. The campaign pauses if every selected account hits its limit.'
                  : 'Every message is sent from the one account you select below.'}
              </p>

              {!accountsApi.data ? (
                <div className="mt-3 space-y-2">
                  <Skeleton className="h-14" />
                  <Skeleton className="h-14" />
                </div>
              ) : accounts.length === 0 ? (
                <Link href="/accounts" className="mt-3 flex items-center justify-between rounded-xl border border-dashed border-brand-200 bg-brand-50/50 px-3 py-3 text-xs font-medium text-brand-700 transition hover:bg-brand-50">
                  Connect a sending account first
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <div className="mt-3 space-y-2">
                  {accounts.map((account) => {
                    const eligible = account.status === 'active' && account.health !== 'error';
                    const selected = accountIds.includes(account.id);
                    return (
                      <button
                        key={account.id}
                        type="button"
                        disabled={!eligible}
                        onClick={() => toggleAccount(account.id)}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2.5 text-left transition',
                          selected && eligible
                            ? 'border-brand-300 bg-brand-50/60 shadow-[0_0_0_3px_rgba(99,102,241,0.08)]'
                            : 'border-slate-200 bg-white hover:border-slate-300',
                          !eligible && 'cursor-not-allowed opacity-55',
                        )}
                        aria-pressed={selected}
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center border bg-white transition',
                            sendingMode === 'single' ? 'rounded-full' : 'rounded',
                            selected && eligible ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300',
                          )}
                        >
                          {selected && eligible ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                        </span>
                        <ProviderMark provider={account.provider} className="h-8 w-8 rounded-lg text-xs" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-navy-900">{account.email}</span>
                            {account.isDemo ? <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-brand-600">Demo</span> : null}
                          </span>
                          <span className="mt-0.5 block truncate text-[10.5px] text-slate-400">
                            {eligible ? `${account.sentToday} / ${account.dailyLimit} sent today · ${account.displayName}` : account.status === 'disconnected' ? 'Disconnected — reconnect first' : 'Account error — reconnect first'}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  {selectedInactiveCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setAccountIds((current) => current.filter((id) => activeAccounts.some((account) => account.id === id)))}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left text-[11px] font-medium text-amber-800 transition hover:bg-amber-100"
                    >
                      <span>{selectedInactiveCount} unavailable account{selectedInactiveCount === 1 ? ' is' : 's are'} still selected.</span>
                      <span className="shrink-0 font-semibold underline">Remove</span>
                    </button>
                  ) : null}
                </div>
              )}
            </Card>

            <Card className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-navy-900">Ready to send?</h2>
                <span className={cn('rounded-full px-2.5 py-1 text-[10.5px] font-bold', readyCount === checklist.length ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                  {readyCount} / {checklist.length}
                </span>
              </div>
              <div className="mt-3 space-y-2.5">
                {checklist.map((item) => (
                  <div key={item.label} className="flex items-center gap-2.5 text-xs">
                    {item.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <Circle className="h-4 w-4 shrink-0 text-slate-300" />}
                    <span className={cn(item.ok ? 'font-medium text-slate-700' : 'text-slate-400')}>{item.label}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                You will confirm recipient permission and review everything before any message is sent.
              </div>
            </Card>
          </aside>
        </div>
      )}

      <ComposeDialogs
        previewOpen={previewOpen}
        setPreviewOpen={setPreviewOpen}
        previewDoc={previewDoc}
        renderedSubject={renderedSubject}
        sampleLabel={sampleLabel}
        sample={sample}
        selectedActive={selectedActive}
        onReview={handleReviewClick}
        linkOpen={linkOpen}
        setLinkOpen={setLinkOpen}
        linkUrl={linkUrl}
        setLinkUrl={setLinkUrl}
        linkText={linkText}
        setLinkText={setLinkText}
        linkError={linkError}
        setLinkError={setLinkError}
        insertLink={insertLink}
        testOpen={testOpen}
        setTestOpen={setTestOpen}
        handleSendTest={handleSendTest}
        testAccountId={testAccountId}
        setTestAccountId={setTestAccountId}
        activeAccounts={activeAccounts}
        testTo={testTo}
        setTestTo={setTestTo}
        testing={testing}
        attachmentCount={attachments.length}
        testAccount={testAccount}
        testError={testError}
      />

      <ComposeReviewDialog
        reviewOpen={reviewOpen}
        setReviewOpen={setReviewOpen}
        sending={sending}
        reviewName={reviewName}
        setReviewName={setReviewName}
        renderedSubject={renderedSubject}
        previewDoc={previewDoc}
        consent={consent}
        setConsent={setConsent}
        reviewError={reviewError}
        setReviewError={setReviewError}
        selectedList={selectedList}
        selectedActive={selectedActive}
        sendingMode={sendingMode}
        attachmentCount={attachments.length}
        onlyDemoSelected={onlyDemoSelected}
        handleConfirmSend={handleConfirmSend}
      />
    </div>
  );
}

export default function ComposePage() {
  return (
    <Suspense
      fallback={
        <div>
          <div className="mb-7 space-y-2">
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <Skeleton className="h-[600px]" />
            <Skeleton className="h-[420px]" />
          </div>
        </div>
      }
    >
      <ComposeContent />
    </Suspense>
  );
}
