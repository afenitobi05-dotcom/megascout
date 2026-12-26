'use client';

import React, { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  Loader2,
  MailCheck,
  Pause,
  Send,
  Star,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn, initials } from '@/lib/shared';

/* ---------------------------------- Button --------------------------------- */

type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'soft';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export function buttonStyles(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 disabled:pointer-events-none disabled:opacity-55',
    {
      'bg-navy-900 text-white shadow-sm hover:bg-navy-800 active:translate-y-px': variant === 'primary',
      'bg-brand-600 text-white shadow-sm shadow-brand-600/20 hover:bg-brand-700 active:translate-y-px': variant === 'accent',
      'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900':
        variant === 'secondary',
      'text-slate-600 hover:bg-slate-100 hover:text-slate-900': variant === 'ghost',
      'bg-rose-600 text-white shadow-sm hover:bg-rose-700': variant === 'danger',
      'bg-brand-50 text-brand-700 hover:bg-brand-100': variant === 'soft',
    },
    {
      'h-8 px-3 text-xs': size === 'sm',
      'h-10 px-4 text-sm': size === 'md',
      'h-12 px-5 text-sm': size === 'lg',
      'h-10 w-10 p-0': size === 'icon',
    },
    className,
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  children,
  className,
  disabled,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <button type={type} className={buttonStyles(variant, size, className)} disabled={disabled || loading} {...props}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

/* ----------------------------------- Card ---------------------------------- */

export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-2xl border border-slate-200/80 bg-white shadow-card', className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 px-5 pb-1 pt-5 sm:px-6 sm:pt-6', className)}>
      <div className="min-w-0">
        <h3 className="text-base font-semibold tracking-tight text-navy-900">{title}</h3>
        {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/* ---------------------------------- Badge ---------------------------------- */

export type BadgeTone = 'slate' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'navy';

const badgeTones: Record<BadgeTone, string> = {
  slate: 'bg-slate-100 text-slate-600 ring-slate-200/70',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200/80',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200/70',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200/70',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200/70',
  navy: 'bg-navy-50 text-navy-800 ring-navy-200/70',
};

export function Badge({
  tone = 'slate',
  children,
  className,
  dot = false,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none ring-1 ring-inset',
        badgeTones[tone],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" /> : null}
      {children}
    </span>
  );
}

export function CampaignStatusBadge({ status }: { status: string }) {
  const map: Record<string, { tone: BadgeTone; label: string }> = {
    draft: { tone: 'slate', label: 'Draft' },
    sending: { tone: 'indigo', label: 'Sending' },
    paused: { tone: 'amber', label: 'Paused' },
    cancelled: { tone: 'rose', label: 'Cancelled' },
    completed: { tone: 'emerald', label: 'Completed' },
    failed: { tone: 'rose', label: 'Failed' },
  };
  const config = map[status] || { tone: 'slate' as BadgeTone, label: status };
  return (
    <Badge tone={config.tone} dot>
      {config.label}
    </Badge>
  );
}

export function ConversationStatusBadge({ status }: { status: string }) {
  const map: Record<string, { tone: BadgeTone; label: string; icon: LucideIcon }> = {
    unread: { tone: 'indigo', label: 'Unread', icon: Inbox },
    read: { tone: 'slate', label: 'Read', icon: Eye },
    replied: { tone: 'emerald', label: 'Replied', icon: MailCheck },
    needs_attention: { tone: 'amber', label: 'Needs attention', icon: Star },
  };
  const config = map[status] || { tone: 'slate' as BadgeTone, label: status, icon: Eye };
  const Icon = config.icon;
  return (
    <Badge tone={config.tone}>
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
}

export function DeliveryStatusBadge({ status }: { status: string }) {
  const map: Record<string, { tone: BadgeTone; label: string; icon: LucideIcon }> = {
    sent: { tone: 'emerald', label: 'Sent', icon: CheckCircle2 },
    pending: { tone: 'slate', label: 'Queued', icon: Clock },
    failed: { tone: 'rose', label: 'Failed', icon: XCircle },
    bounced: { tone: 'amber', label: 'Bounced', icon: AlertTriangle },
    skipped: { tone: 'slate', label: 'Not sent', icon: XCircle },
  };
  const config = map[status] || { tone: 'slate' as BadgeTone, label: status, icon: Clock };
  const Icon = config.icon;
  return (
    <Badge tone={config.tone}>
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
}

/* ---------------------------------- Inputs --------------------------------- */

export function FieldLabel({
  children,
  htmlFor,
  hint,
  required,
}: {
  children: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  required?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-center justify-between gap-3 text-[13px] font-semibold text-slate-700">
      <span>
        {children}
        {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
      </span>
      {hint ? <span className="text-xs font-normal text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('field-input', className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('field-input resize-y leading-relaxed', className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('field-input cursor-pointer appearance-none bg-[length:16px] pr-9', className)} {...props}>
      {children}
    </select>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 disabled:opacity-50',
        checked ? 'bg-brand-600' : 'bg-slate-300',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-6' : 'translate-x-1',
        )}
      />
    </button>
  );
}

/* ---------------------------------- Avatar --------------------------------- */

const avatarGradients = [
  'from-indigo-500 to-blue-500',
  'from-violet-500 to-fuchsia-500',
  'from-sky-500 to-cyan-500',
  'from-emerald-500 to-teal-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-navy-700 to-indigo-500',
];

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const gradient = avatarGradients[hash % avatarGradients.length];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-sm',
        gradient,
        {
          'h-7 w-7 text-[10px]': size === 'xs',
          'h-8 w-8 text-[11px]': size === 'sm',
          'h-10 w-10 text-xs': size === 'md',
          'h-12 w-12 text-sm': size === 'lg',
          'h-16 w-16 text-lg': size === 'xl',
        },
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function ProviderMark({ provider, className }: { provider: string; className?: string }) {
  if (provider === 'gmail') {
    return (
      <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[15px] font-extrabold text-[#ea4335] shadow-sm ring-1 ring-slate-200', className)}>
        M
      </span>
    );
  }
  if (provider === 'outlook') {
    return (
      <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0f6cbd] text-sm font-extrabold text-white shadow-sm', className)}>
        O
      </span>
    );
  }
  if (provider === 'smtp') {
    return (
      <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 shadow-sm ring-1 ring-violet-100', className)}>
        <Send className="h-[18px] w-[18px]" />
      </span>
    );
  }
  return (
    <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 shadow-sm ring-1 ring-slate-200', className)}>
      <Inbox className="h-[18px] w-[18px]" />
    </span>
  );
}

/* ---------------------------------- Modal ---------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-navy-950/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className={cn(
          'relative z-10 flex max-h-[92vh] w-full animate-scale-in flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl',
          {
            'sm:max-w-md': size === 'sm',
            'sm:max-w-lg': size === 'md',
            'sm:max-w-2xl': size === 'lg',
            'sm:max-w-4xl': size === 'xl',
          },
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-navy-900">{title}</h2>
            {description ? <p className="mt-1 text-sm leading-relaxed text-slate-500">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-6">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/* -------------------------------- Page helpers ------------------------------ */

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-7 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">{eyebrow}</div> : null}
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-navy-900 sm:text-[30px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-slate-100 text-brand-600 ring-1 ring-brand-100">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-navy-900">{title}</h3>
      {description ? <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-slate-200/70', className)} />;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-100 bg-rose-50/60 px-6 py-10 text-center">
      <AlertTriangle className="mb-2 h-6 w-6 text-rose-500" />
      <p className="text-sm font-medium text-rose-800">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-brand-600', className)} />;
}

export function PausedIcon() {
  return <Pause className="h-4 w-4" />;
}
