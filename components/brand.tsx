import { Send } from 'lucide-react';
import { cn } from '@/lib/shared';

export function BrandMark({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-gradient-to-br from-brand-500 via-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-900/25',
        {
          'h-8 w-8 rounded-[10px]': size === 'sm',
          'h-10 w-10': size === 'md',
          'h-12 w-12 rounded-2xl': size === 'lg',
        },
        className,
      )}
    >
      <span className="absolute inset-0 bg-[radial-gradient(circle_at_25%_15%,rgba(255,255,255,0.4),transparent_45%)]" />
      <Send className={cn('relative -rotate-12', size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-[18px] w-[18px]')} strokeWidth={2.4} />
    </span>
  );
}

export function Brand({ dark = false, size = 'md' }: { dark?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark size={size} />
      <span className="flex flex-col leading-none">
        <span className={cn('font-bold tracking-tight', dark ? 'text-white' : 'text-navy-900', size === 'lg' ? 'text-[22px]' : size === 'sm' ? 'text-base' : 'text-[19px]')}>
          Mega<span className={dark ? 'text-indigo-300' : 'text-brand-600'}>Scout</span>
        </span>
        {size !== 'sm' ? (
          <span className={cn('mt-1 text-[9px] font-bold uppercase tracking-[0.2em]', dark ? 'text-slate-400' : 'text-slate-400')}>
            Outreach command center
          </span>
        ) : null}
      </span>
    </span>
  );
}
