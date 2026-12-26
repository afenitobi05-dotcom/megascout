'use client';

import type { FormEvent } from 'react';
import { AlertCircle, ArrowRight, FlaskConical, Info, Link2, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, ProviderMark, Select } from '@/components/ui';
import { cn } from '@/lib/shared';
import type { AccountDTO, RecipientDTO, RecipientListSummary } from '@/lib/types';

type ComposeDialogsProps = {
  previewOpen: boolean;
  setPreviewOpen: (open: boolean) => void;
  previewDoc: string;
  renderedSubject: string;
  sampleLabel: string;
  sample?: RecipientDTO;
  selectedActive: AccountDTO[];
  onReview: () => void;
  linkOpen: boolean;
  setLinkOpen: (open: boolean) => void;
  linkUrl: string;
  setLinkUrl: (value: string) => void;
  linkText: string;
  setLinkText: (value: string) => void;
  linkError: string;
  setLinkError: (value: string) => void;
  insertLink: () => void;
  testOpen: boolean;
  setTestOpen: (open: boolean) => void;
  handleSendTest: (event: FormEvent) => void | Promise<void>;
  testAccountId: string;
  setTestAccountId: (value: string) => void;
  activeAccounts: AccountDTO[];
  testTo: string;
  setTestTo: (value: string) => void;
  testing: boolean;
  attachmentCount: number;
  testAccount?: AccountDTO;
  testError: string;
};

export function ComposeDialogs({
  previewOpen,
  setPreviewOpen,
  previewDoc,
  renderedSubject,
  sampleLabel,
  sample,
  selectedActive,
  onReview,
  linkOpen,
  setLinkOpen,
  linkUrl,
  setLinkUrl,
  linkText,
  setLinkText,
  linkError,
  setLinkError,
  insertLink,
  testOpen,
  setTestOpen,
  handleSendTest,
  testAccountId,
  setTestAccountId,
  activeAccounts,
  testTo,
  setTestTo,
  testing,
  attachmentCount,
  testAccount,
  testError,
}: ComposeDialogsProps) {
  return (
    <>
      {/* Email preview modal */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Email preview"
        description={`Sample recipient: ${sampleLabel}${sample ? ` · ${sample.email}` : ' · connect a list with names for a real sample'}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewOpen(false)}>Close preview</Button>
            <Button variant="primary" icon={ArrowRight} onClick={() => { setPreviewOpen(false); onReview(); }} className="flex-row-reverse">
              Continue to review
            </Button>
          </>
        }
      >
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
          <div className="border-b border-slate-200 bg-white px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Subject</p>
            <p className="mt-0.5 text-sm font-semibold text-navy-900">{renderedSubject}</p>
            <p className="mt-1 text-[11px] text-slate-400">
              From {selectedActive[0]?.email || 'your selected sending account'}{selectedActive.length > 1 ? ` + ${selectedActive.length - 1} more` : ''} · {sampleLabel} &lt;{sample?.email || 'sarah.chen@example.com'}&gt;
            </p>
          </div>
          <iframe title="Email preview" sandbox="" srcDoc={previewDoc} className="h-[430px] w-full bg-white" />
        </div>
        <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Preview only. Your signature and unsubscribe footer are added to every sent email. All links open in a new tab for recipients.
        </p>
      </Modal>

      {/* Insert link modal */}
      <Modal
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title="Insert a link"
        description="Add a web address or email link. If you selected text in the editor, it becomes the clickable text."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setLinkOpen(false)}>Cancel</Button>
            <Button variant="primary" icon={Link2} onClick={insertLink}>Insert link</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="link-url" required>Web address</FieldLabel>
            <Input id="link-url" placeholder="https://example.com/page" value={linkUrl} onChange={(event) => { setLinkUrl(event.target.value); setLinkError(''); }} autoFocus />
          </div>
          <div>
            <FieldLabel htmlFor="link-text" hint="Optional when text is selected">Link text</FieldLabel>
            <Input id="link-text" placeholder="Read the full story" value={linkText} onChange={(event) => setLinkText(event.target.value)} />
          </div>
          {linkError ? <p className="text-xs font-medium text-rose-600">{linkError}</p> : null}
        </div>
      </Modal>

      {/* Test email modal */}
      <Modal
        open={testOpen}
        onClose={() => setTestOpen(false)}
        title="Send a test email"
        description="Check the layout, links, signature, and attachments before you send to your list."
        size="md"
      >
        <form onSubmit={handleSendTest} className="space-y-4">
          <div>
            <FieldLabel htmlFor="test-account" required>Send from</FieldLabel>
            <Select id="test-account" value={testAccountId} onChange={(event) => setTestAccountId(event.target.value)}>
              {activeAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.email}{account.isDemo ? ' (demo inbox)' : ''}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="test-to" required>Send test to</FieldLabel>
            <Input id="test-to" type="email" placeholder="you@company.com" value={testTo} onChange={(event) => setTestTo(event.target.value)} required />
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
            <p><span className="font-semibold text-slate-700">Subject:</span> [Test] {renderedSubject}</p>
            <p className="mt-1">Sample data for variables: {sampleLabel}{sample ? `, ${sample.company || 'no company'}` : ''}. {attachmentCount ? `${attachmentCount} attachment${attachmentCount === 1 ? '' : 's'} included.` : 'No attachments.'}</p>
          </div>
          {testAccount?.isDemo ? (
            <div className="flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50/70 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
              This is a demo inbox. The test is simulated and no real email leaves MegaScout.
            </div>
          ) : null}
          {testError ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-700">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {testError}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setTestOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" icon={FlaskConical} loading={testing}>Send test</Button>
          </div>
        </form>
      </Modal>

    </>
  );
}

type ComposeReviewDialogProps = {
  reviewOpen: boolean;
  setReviewOpen: (open: boolean) => void;
  sending: boolean;
  reviewName: string;
  setReviewName: (value: string) => void;
  renderedSubject: string;
  previewDoc: string;
  consent: boolean;
  setConsent: (value: boolean) => void;
  reviewError: string;
  setReviewError: (value: string) => void;
  selectedList: RecipientListSummary | null;
  selectedActive: AccountDTO[];
  sendingMode: 'round_robin' | 'single';
  attachmentCount: number;
  onlyDemoSelected: boolean;
  handleConfirmSend: () => void | Promise<void>;
};

export function ComposeReviewDialog({
  reviewOpen,
  setReviewOpen,
  sending,
  reviewName,
  setReviewName,
  renderedSubject,
  previewDoc,
  consent,
  setConsent,
  reviewError,
  setReviewError,
  selectedList,
  selectedActive,
  sendingMode,
  attachmentCount,
  onlyDemoSelected,
  handleConfirmSend,
}: ComposeReviewDialogProps) {
  return (
    <>
      {/* Review and confirm modal */}
      <Modal
        open={reviewOpen}
        onClose={() => { if (!sending) setReviewOpen(false); }}
        title="Review your campaign"
        description="Check every detail, confirm you have permission to email these recipients, then send."
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReviewOpen(false)} disabled={sending}>Back to edit</Button>
            <Button variant="primary" icon={Send} loading={sending} disabled={!consent || sending} onClick={() => void handleConfirmSend()}>
              Confirm &amp; send campaign
            </Button>
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-4">
            <div>
              <FieldLabel htmlFor="review-name" required>Campaign name</FieldLabel>
              <Input id="review-name" value={reviewName} onChange={(event) => setReviewName(event.target.value)} maxLength={100} />
            </div>
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="border-b border-slate-200 bg-white px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Subject</p>
                <p className="mt-1 text-sm font-semibold text-navy-900">{renderedSubject}</p>
              </div>
              <iframe title="Campaign review preview" sandbox="" srcDoc={previewDoc} className="h-[300px] w-full bg-white" />
            </div>
            <label className={cn('flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition', consent ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50/60 hover:border-slate-300')}>
              <input type="checkbox" checked={consent} onChange={(event) => { setConsent(event.target.checked); setReviewError(''); }} className="mt-0.5 h-4 w-4 shrink-0 rounded" />
              <span className="text-[12.5px] leading-relaxed text-slate-600">
                <span className="font-semibold text-navy-900">I confirm these recipients gave permission to receive email from me, or I have another lawful basis to contact them.</span>{' '}
                I will not use MegaScout to bypass provider restrictions or spam protections. Every message includes an unsubscribe link, and unsubscribed addresses are skipped automatically.
              </span>
            </label>
            {reviewError ? (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{reviewError}</span>
              </div>
            ) : null}
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">Campaign summary</h3>
              <dl className="mt-3 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Recipients</dt>
                  <dd className="text-right font-semibold text-navy-900">{selectedList?.total || 0}<span className="block text-[10.5px] font-normal text-slate-400">{selectedList?.name}</span></dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Sending accounts</dt>
                  <dd className="text-right font-semibold text-navy-900">{selectedActive.length}<span className="block text-[10.5px] font-normal text-slate-400">{sendingMode === 'single' ? 'Single sender' : 'Smart rotation'}</span></dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Attachments</dt>
                  <dd className="text-right font-semibold text-navy-900">{attachmentCount || 'None'}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Unsubscribe link</dt>
                  <dd className="text-right font-semibold text-emerald-700">Included</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">Messages will send from</h3>
              <div className="mt-3 space-y-2.5">
                {selectedActive.map((account) => (
                  <div key={account.id} className="flex items-center gap-2.5">
                    <ProviderMark provider={account.provider} className="h-8 w-8 rounded-lg text-xs" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-900">{account.email}</p>
                      <p className="text-[10.5px] text-slate-400">{account.isDemo ? 'Demo inbox · simulated' : `${account.displayName} · ${Math.max(0, account.dailyLimit - account.sentToday)} sends left today`}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {onlyDemoSelected ? (
              <div className="flex items-start gap-2 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-xs leading-relaxed text-slate-600">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <span><span className="font-semibold text-navy-900">Demo mode:</span> all selected accounts are demo inboxes. Delivery and replies are simulated inside MegaScout, and no real email is sent.</span>
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-500">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                Sending starts right away. You can pause, resume, or cancel from the campaign page.
              </div>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
