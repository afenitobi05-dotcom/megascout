'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Papa from 'papaparse';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  FileSpreadsheet,
  FileUp,
  Info,
  ListPlus,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
  UserMinus,
  UsersRound,
  X,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Skeleton,
} from '@/components/ui';
import { api, useApi } from '@/lib/client';
import { formatDate, formatRelative } from '@/lib/format';
import { cn, isValidEmail, normalizeEmail } from '@/lib/shared';
import type { RecipientDTO, RecipientListSummary } from '@/lib/types';

type Entry = { email: string; firstName: string; lastName: string; company: string };
type Rejected = { value: string; reason: string };
type ListDetailResponse = {
  list: {
    id: string;
    name: string;
    total: number;
    createdAt: string;
    updatedAt: string;
    recipients: RecipientDTO[];
  };
};

const PAGE_SIZE = 8;
const SAMPLE_PASTE = 'ava.brooks@example.com\nliam.carter@example.com\nava.brooks@example.com\nnot-an-email\nnoah.reed@example.com';

function classify(
  incoming: Entry[],
  existing: Entry[],
  duplicates: Rejected[],
  invalid: Rejected[],
): { added: Entry[]; duplicates: Rejected[]; invalid: Rejected[] } {
  const existingSet = new Set(existing.map((entry) => entry.email));
  const duplicateSet = new Set(duplicates.map((item) => item.value));
  const invalidSet = new Set(invalid.map((item) => item.value.toLowerCase()));
  const added: Entry[] = [];
  const nextDuplicates = [...duplicates];
  const nextInvalid = [...invalid];
  const addedSet = new Set<string>();

  for (const raw of incoming) {
    const email = normalizeEmail(raw.email || '');
    if (!email || !isValidEmail(email)) {
      const shown = (raw.email || '').trim() || '(blank)';
      if (!invalidSet.has(shown.toLowerCase())) {
        invalidSet.add(shown.toLowerCase());
        nextInvalid.push({ value: shown, reason: 'Not a valid email address' });
      }
      continue;
    }
    if (existingSet.has(email) || addedSet.has(email)) {
      if (!duplicateSet.has(email)) {
        duplicateSet.add(email);
        nextDuplicates.push({ value: email, reason: existingSet.has(email) ? 'Already in this list' : 'Repeated in your input' });
      }
      continue;
    }
    addedSet.add(email);
    added.push({
      email,
      firstName: (raw.firstName || '').trim(),
      lastName: (raw.lastName || '').trim(),
      company: (raw.company || '').trim(),
    });
  }
  return { added, duplicates: nextDuplicates, invalid: nextInvalid };
}

function parseCsv(text: string): Entry[] {
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: 'greedy' });
  const rows = (parsed.data || []).map((row) => row.map((cell) => String(cell ?? '').trim()));
  if (rows.length === 0) return [];
  const first = rows[0];
  const hasHeader = !first.some((cell) => cell.includes('@'));
  const headers = hasHeader ? first.map((cell) => cell.toLowerCase().replace(/[\s-]+/g, '_')) : [];
  const body = hasHeader ? rows.slice(1) : rows;

  const findIndex = (candidates: string[]) => headers.findIndex((header) => candidates.includes(header));
  const emailIndex = hasHeader
    ? (() => {
        const idx = findIndex(['email', 'email_address', 'e_mail', 'mail', 'work_email', 'e-mail'.replace('-', '_')]);
        return idx >= 0 ? idx : 0;
      })()
    : 0;
  const firstIndex = hasHeader ? findIndex(['first_name', 'firstname', 'fname', 'first', 'given_name']) : 1;
  const lastIndex = hasHeader ? findIndex(['last_name', 'lastname', 'lname', 'last', 'surname', 'family_name']) : 2;
  const companyIndex = hasHeader ? findIndex(['company', 'company_name', 'organization', 'organisation', 'org', 'business']) : 3;

  return body.map((row) => ({
    email: row[emailIndex] || '',
    firstName: firstIndex >= 0 ? row[firstIndex] || '' : '',
    lastName: lastIndex >= 0 ? row[lastIndex] || '' : '',
    company: companyIndex >= 0 ? row[companyIndex] || '' : '',
  }));
}

export default function RecipientsPage() {
  const { data: listData, error: listsError, loading: listsLoading, refresh: refreshLists } = useApi<{ lists: RecipientListSummary[] }>('/api/lists');
  const lists = listData?.lists || [];

  const [listId, setListId] = useState<string | null>(null);
  const [listName, setListName] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [duplicates, setDuplicates] = useState<Rejected[]>([]);
  const [invalid, setInvalid] = useState<Rejected[]>([]);
  const [pasteText, setPasteText] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [page, setPage] = useState(1);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadTokenRef = useRef(0);

  const totalPages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageEntries = useMemo(() => entries.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE), [entries, safePage]);
  const selectedSummary = lists.find((list) => list.id === listId);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  function startNewList() {
    loadTokenRef.current += 1;
    setListId(null);
    setListName('');
    setEntries([]);
    setDuplicates([]);
    setInvalid([]);
    setPasteText('');
    setPage(1);
  }

  async function openList(id: string) {
    if (listId === id && !loadingList) return;
    const token = ++loadTokenRef.current;
    setListId(id);
    setLoadingList(true);
    setDuplicates([]);
    setInvalid([]);
    setPasteText('');
    setPage(1);
    try {
      const result = await api<ListDetailResponse>(`/api/lists/${id}`);
      if (token !== loadTokenRef.current) return;
      setListName(result.list.name);
      setEntries(
        result.list.recipients.map((recipient) => ({
          email: recipient.email,
          firstName: recipient.firstName,
          lastName: recipient.lastName,
          company: recipient.company,
        })),
      );
    } catch (err) {
      if (token !== loadTokenRef.current) return;
      toast.error(err instanceof Error ? err.message : 'Could not open the list.');
      startNewList();
    } finally {
      if (token === loadTokenRef.current) setLoadingList(false);
    }
  }

  function addIncoming(incoming: Entry[], sourceLabel: string) {
    const hadExisting = new Set(entries.map((entry) => entry.email));
    const result = classify(incoming, entries, duplicates, invalid);
    setEntries((current) => [...current, ...result.added]);
    setDuplicates(result.duplicates);
    setInvalid(result.invalid);
    const addedCount = result.added.length;
    const removedCount = result.duplicates.length + result.invalid.length - duplicates.length - invalid.length;
    if (addedCount > 0) {
      toast.success(`${addedCount} recipient${addedCount === 1 ? '' : 's'} added`, {
        description: removedCount > 0 ? `${removedCount} duplicate or invalid entr${removedCount === 1 ? 'y was' : 'ies were'} set aside.` : `${sourceLabel} validated.`,
      });
    } else if (removedCount > 0) {
      toast.info('No new recipients were added', { description: 'Every entry was a duplicate or was not a valid email address.' });
    } else {
      toast.info('Nothing to add', { description: 'Paste at least one email address first.' });
    }
    // Keep the variable meaningful for callers that care about existing list membership.
    return hadExisting;
  }

  function handleAddPaste(event: React.FormEvent) {
    event.preventDefault();
    const tokens = pasteText
      .split(/[\s,;]+/)
      .map((token) => token.trim())
      .filter(Boolean);
    if (tokens.length === 0) {
      toast.info('Paste email addresses first');
      return;
    }
    addIncoming(tokens.map((email) => ({ email, firstName: '', lastName: '', company: '' })), 'Pasted addresses');
    setPasteText('');
    setPage(1);
  }

  async function handleCsvUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('CSV is too large', { description: 'Keep files under 5 MB (about 50,000 rows).' });
      return;
    }
    setUploading(true);
    try {
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length === 0) {
        toast.error('No rows found in that CSV');
        return;
      }
      addIncoming(rows, file.name);
      setPage(1);
      toast.message(`Parsed ${file.name}`, { description: 'Duplicate and invalid rows were removed automatically.' });
    } catch {
      toast.error('Could not read that CSV', { description: 'Check that the file is a valid comma-separated text file.' });
    } finally {
      setUploading(false);
    }
  }

  function removeEntry(email: string) {
    setEntries((current) => current.filter((entry) => entry.email !== email));
  }

  async function handleSave() {
    const name = listName.trim();
    if (!name) {
      toast.error('Give this list a name before saving.');
      return;
    }
    if (entries.length === 0) {
      toast.error('Add at least one valid recipient before saving.');
      return;
    }
    setSaving(true);
    const payload = {
      name,
      recipients: entries.map((entry) => ({
        email: entry.email,
        first_name: entry.firstName,
        last_name: entry.lastName,
        company: entry.company,
      })),
    };
    try {
      if (listId) {
        await api(`/api/lists/${listId}`, { method: 'PUT', json: payload });
        toast.success('List updated', { description: `${entries.length} valid recipient${entries.length === 1 ? '' : 's'} saved in "${name}".` });
      } else {
        const result = await api<{ id: string }>('/api/lists', { method: 'POST', json: payload });
        setListId(result.id);
        toast.success('List saved', { description: `${entries.length} valid recipient${entries.length === 1 ? '' : 's'} saved in "${name}".` });
      }
      await refreshLists(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the list.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!listId) return;
    setDeleting(true);
    try {
      await api(`/api/lists/${listId}`, { method: 'DELETE' });
      toast.success('List deleted');
      setDeleteOpen(false);
      startNewList();
      await refreshLists(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the list.');
    } finally {
      setDeleting(false);
    }
  }

  const hasIssues = duplicates.length + invalid.length > 0;

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Recipient Manager"
        description="Paste addresses or upload a CSV. MegaScout removes duplicates, checks every format, and saves clean lists for your campaigns."
        actions={
          <>
            <Button variant="secondary" size="md" icon={ListPlus} onClick={startNewList}>
              New list
            </Button>
            {listId ? (
              <Link
                href={`/compose?list=${listId}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700"
              >
                Use in campaign <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Button variant="primary" size="md" icon={Save} loading={saving} onClick={() => void handleSave()} disabled={entries.length === 0}>
                Save list
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-[88px] lg:self-start">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-4 pb-2 pt-4">
              <div>
                <h2 className="text-sm font-semibold text-navy-900">Saved lists</h2>
                <p className="mt-0.5 text-[11px] text-slate-400">{lists.length} list{lists.length === 1 ? '' : 's'} ready for campaigns</p>
              </div>
              <button
                type="button"
                onClick={startNewList}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600 transition hover:bg-brand-100"
                aria-label="Create new list"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[340px] space-y-1 overflow-y-auto px-2 pb-3">
              {listsLoading && !listData ? (
                <>
                  <Skeleton className="h-14" />
                  <Skeleton className="h-14" />
                </>
              ) : lists.length === 0 ? (
                <div className="px-3 py-6 text-center">
                  <p className="text-xs leading-relaxed text-slate-400">No saved lists yet. Paste or upload recipients, then save your first list.</p>
                </div>
              ) : (
                lists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => void openList(list.id)}
                    className={cn(
                      'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition',
                      listId === list.id ? 'bg-navy-900 text-white shadow-sm' : 'hover:bg-slate-50',
                    )}
                  >
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', listId === list.id ? 'bg-white/10 text-indigo-200' : 'bg-slate-100 text-slate-500')}>
                      <UsersRound className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block truncate text-[13px] font-semibold', listId === list.id ? 'text-white' : 'text-navy-900')}>{list.name}</span>
                      <span className={cn('mt-0.5 block text-[11px]', listId === list.id ? 'text-slate-300' : 'text-slate-400')}>
                        {list.total} recipient{list.total === 1 ? '' : 's'} · {formatRelative(list.updatedAt)}
                      </span>
                    </span>
                    <ChevronRight className={cn('h-3.5 w-3.5 shrink-0', listId === list.id ? 'text-indigo-300' : 'text-slate-300 group-hover:text-slate-500')} />
                  </button>
                ))
              )}
            </div>
          </Card>

          <Card className="mt-4 bg-gradient-to-br from-navy-900 to-navy-800 p-4 text-white">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-200">
              <Sparkles className="h-3.5 w-3.5" />
              Personalize at send time
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              When your CSV includes <span className="font-mono text-[11px] text-indigo-200">first_name</span>, <span className="font-mono text-[11px] text-indigo-200">last_name</span>, or <span className="font-mono text-[11px] text-indigo-200">company</span>, you can use variables like{' '}
              <span className="rounded bg-white/10 px-1 py-0.5 font-mono text-[11px] text-white">{'{{first_name}}'}</span> in your subject and message.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-indigo-300 transition hover:text-indigo-200"
            >
              <FileUp className="h-3.5 w-3.5" /> Upload a CSV with names
            </button>
          </Card>
        </aside>

        <div className="min-w-0 space-y-5">
          {listsError && !listData ? <ErrorState message={listsError} onRetry={() => void refreshLists()} /> : null}

          <Card className="p-4 sm:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div className="min-w-0 flex-1">
                <FieldLabel htmlFor="list-name" required hint={listId ? 'Editing a saved list' : 'New list'}>
                  List name
                </FieldLabel>
                <Input
                  id="list-name"
                  placeholder="e.g. SaaS Founders — Q2"
                  value={listName}
                  onChange={(event) => setListName(event.target.value)}
                  maxLength={80}
                  className="max-w-xl"
                />
              </div>
              {listId ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setDeleteOpen(true)} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700">
                    Delete
                  </Button>
                  <Button variant="secondary" size="md" icon={Save} loading={saving} onClick={() => void handleSave()}>
                    Save changes
                  </Button>
                  <Link
                    href={`/compose?list=${listId}`}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700"
                  >
                    Use in campaign <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <Button variant="primary" size="md" icon={Save} loading={saving} onClick={() => void handleSave()} disabled={entries.length === 0}>
                  Save list
                </Button>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Valid recipients', value: entries.length, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-600' },
                { label: 'Duplicates removed', value: duplicates.length, icon: Copy, tone: 'bg-amber-50 text-amber-600' },
                { label: 'Invalid removed', value: invalid.length, icon: AlertCircle, tone: 'bg-rose-50 text-rose-600' },
                { label: 'Saved lists', value: lists.length, icon: UsersRound, tone: 'bg-brand-50 text-brand-600' },
              ].map((stat) => (
                <div key={stat.label} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', stat.tone)}>
                    <stat.icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[18px] font-bold leading-none text-navy-900">{stat.value}</p>
                    <p className="mt-1 truncate text-[10.5px] font-medium text-slate-400">{stat.label}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="flex flex-col p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                    <ClipboardPaste className="h-4 w-4 text-brand-600" />
                    Paste email addresses
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">One per line, or separated by commas. Duplicates are removed automatically.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPasteText(SAMPLE_PASTE)}
                  className="shrink-0 text-[11px] font-semibold text-brand-600 transition hover:text-brand-700"
                >
                  Try sample
                </button>
              </div>
              <form onSubmit={handleAddPaste} className="mt-3 flex flex-1 flex-col">
                <textarea
                  aria-label="Paste email addresses"
                  value={pasteText}
                  onChange={(event) => setPasteText(event.target.value)}
                  placeholder={'sarah@example.com\nmarcus@example.org\npriya@example.net'}
                  className="field-input min-h-[148px] flex-1 resize-y font-mono text-[12.5px] leading-relaxed"
                  spellCheck={false}
                />
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400">{pasteText.trim() ? `${pasteText.trim().split(/[\s,;]+/).filter(Boolean).length} entries in the box` : 'Names can be added with CSV upload'}</span>
                  <Button type="submit" variant="primary" size="sm" icon={ListPlus} disabled={!pasteText.trim()}>
                    Validate &amp; add
                  </Button>
                </div>
              </form>
            </Card>

            <Card
              className={cn(
                'flex flex-col items-center justify-center border-dashed p-5 text-center transition',
                uploading ? 'border-brand-300 bg-brand-50/40' : 'border-slate-300 bg-slate-50/40 hover:border-brand-300 hover:bg-brand-50/30',
              )}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files?.[0];
                if (!file) return;
                const transfer = new DataTransfer();
                transfer.items.add(file);
                if (fileInputRef.current) {
                  fileInputRef.current.files = transfer.files;
                  fileInputRef.current.dispatchEvent(new Event('change', { bubbles: true }));
                }
              }}
            >
              <input ref={fileInputRef} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(event) => void handleCsvUpload(event)} />
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
                <UploadCloud className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-sm font-semibold text-navy-900">Upload a CSV file</h2>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                Drop a file here or choose one. We detect <span className="font-mono text-[11px]">email</span> and optional name and company columns.
              </p>
              <Button variant="secondary" size="sm" icon={FileSpreadsheet} className="mt-3" loading={uploading} onClick={() => fileInputRef.current?.click()}>
                Choose CSV file
              </Button>
              <p className="mt-2.5 flex items-center gap-1.5 text-[10.5px] text-slate-400">
                <Info className="h-3 w-3" /> Up to 5,000 recipients · max 5 MB
              </p>
            </Card>
          </div>

          {hasIssues ? (
            <Card className="overflow-hidden border-amber-200/70">
              <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50/70 px-4 py-3 sm:px-5">
                <AlertCircle className="h-4 w-4 text-amber-600" />
                <h3 className="text-[13px] font-semibold text-amber-900">Removed during cleanup</h3>
                <span className="ml-auto text-[11px] font-medium text-amber-700">{duplicates.length + invalid.length} entries</span>
              </div>
              <div className="grid gap-0 sm:grid-cols-2">
                <div className="border-b border-slate-100 p-4 sm:border-b-0 sm:border-r sm:p-5">
                  <p className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <Copy className="h-3.5 w-3.5 text-amber-500" /> Duplicates
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">{duplicates.length}</span>
                  </p>
                  {duplicates.length === 0 ? (
                    <p className="text-xs text-slate-400">No duplicates found.</p>
                  ) : (
                    <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                      {duplicates.map((item) => (
                        <div key={item.value} className="flex items-center justify-between gap-2 rounded-lg bg-amber-50/60 px-2.5 py-1.5">
                          <span className="truncate font-mono text-[11px] text-slate-700">{item.value}</span>
                          <span className="shrink-0 text-[10px] text-amber-700">{item.reason}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="p-4 sm:p-5">
                  <p className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <AlertCircle className="h-3.5 w-3.5 text-rose-500" /> Invalid addresses
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">{invalid.length}</span>
                  </p>
                  {invalid.length === 0 ? (
                    <p className="text-xs text-slate-400">Every address passed the format check.</p>
                  ) : (
                    <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                      {invalid.map((item) => (
                        <div key={item.value} className="flex items-center justify-between gap-2 rounded-lg bg-rose-50/60 px-2.5 py-1.5">
                          <span className="truncate font-mono text-[11px] text-slate-700">{item.value}</span>
                          <span className="shrink-0 text-[10px] text-rose-700">{item.reason}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ) : null}

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
              <div>
                <h2 className="text-sm font-semibold text-navy-900">Valid recipients</h2>
                <p className="mt-0.5 text-[11.5px] text-slate-400">
                  {selectedSummary && listId ? `Loaded from "${selectedSummary.name}"${entries.length !== selectedSummary.total ? ' · unsaved changes' : ''}` : 'Everyone who will receive this campaign.'}
                </p>
              </div>
              {entries.length > 0 ? <Badge tone="emerald">{entries.length} valid</Badge> : null}
            </div>

            {loadingList ? (
              <div className="space-y-2 px-4 pb-5 sm:px-5">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-12" />
                ))}
              </div>
            ) : entries.length === 0 ? (
              <EmptyState
                icon={UsersRound}
                title="No valid recipients yet"
                description="Paste a few email addresses or upload a CSV. Valid entries will appear here, ready to save and send."
                className="py-10"
              />
            ) : (
              <>
                <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_44px] gap-4 border-y border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 sm:grid">
                  <span>Email address</span>
                  <span>Name</span>
                  <span>Company</span>
                  <span className="sr-only">Remove</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {pageEntries.map((entry) => (
                    <div key={entry.email} className="grid grid-cols-[minmax(0,1fr)_36px] items-center gap-3 px-4 py-3 transition hover:bg-slate-50/60 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_44px] sm:gap-4 sm:px-5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={`${entry.firstName} ${entry.lastName}`.trim() || entry.email} size="xs" />
                        <span className="truncate text-[13px] font-medium text-navy-900">{entry.email}</span>
                      </div>
                      <div className="col-start-1 row-start-2 min-w-0 pl-[38px] text-xs text-slate-500 sm:col-start-auto sm:row-start-auto sm:pl-0">
                        {entry.firstName || entry.lastName ? (
                          <span className="sm:hidden">{[entry.firstName, entry.lastName].filter(Boolean).join(' ')}{entry.company ? ` · ${entry.company}` : ''}</span>
                        ) : (
                          <span className="text-slate-300 sm:hidden">No name</span>
                        )}
                        <span className="hidden truncate sm:block">{[entry.firstName, entry.lastName].filter(Boolean).join(' ') || <span className="text-slate-300">—</span>}</span>
                      </div>
                      <div className="hidden min-w-0 sm:block">
                        <span className="block truncate text-xs text-slate-500">{entry.company || <span className="text-slate-300">—</span>}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry.email)}
                        className="col-start-2 row-start-1 inline-flex h-8 w-8 items-center justify-center justify-self-end rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 sm:col-start-auto sm:row-start-auto"
                        aria-label={`Remove ${entry.email}`}
                        title="Remove recipient"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-5">
                  <p className="text-[11.5px] text-slate-400">
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, entries.length)} of {entries.length}
                  </p>
                  {totalPages > 1 ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPage((value) => Math.max(1, value - 1))}
                        disabled={safePage === 1}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="px-2 text-xs font-semibold text-slate-600">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                        disabled={safePage === totalPages}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
                        aria-label="Next page"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete "${listName || 'this list'}"?`}
        description="The list is removed from your workspace. Campaigns that already used it keep their own recipient snapshot, so their history is not changed."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>Keep list</Button>
            <Button variant="danger" icon={Trash2} loading={deleting} onClick={() => void handleDelete()}>
              Delete list
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          This list has <span className="font-semibold text-navy-900">{entries.length}</span> valid recipient{entries.length === 1 ? '' : 's'}.
        </p>
      </Modal>
    </div>
  );
}
