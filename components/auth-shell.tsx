import Link from 'next/link';
import { CheckCircle2, Inbox, MessageSquareText, ShieldCheck, UsersRound, Zap } from 'lucide-react';
import { Brand, BrandMark } from './brand';

const features = [
  { icon: Inbox, title: 'Up to 20 inboxes, one view', text: 'Gmail, Outlook, and custom SMTP accounts side by side.' },
  { icon: UsersRound, title: 'Clean lists in seconds', text: 'Paste or upload recipients. Duplicates and bad addresses are removed.' },
  { icon: MessageSquareText, title: 'Every reply, matched', text: 'See who replied, what they said, and which campaign started it.' },
];

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[1.04fr_0.96fr]">
      <aside className="relative hidden overflow-hidden bg-navy-950 lg:flex lg:flex-col lg:justify-between">
        <div className="bg-grid-dark absolute inset-0 opacity-70" />
        <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-brand-600/25 blur-[130px]" />
        <div className="absolute -bottom-52 -right-24 h-[560px] w-[560px] rounded-full bg-violet-600/20 blur-[140px]" />
        <div className="ring-orbit -right-36 top-28 h-[420px] w-[420px]" />
        <div className="ring-orbit -right-20 top-44 h-[300px] w-[300px]" />
        <div className="ring-orbit -right-4 top-60 h-[180px] h-[180px] w-[180px] border-indigo-400/25" />

        <div className="relative z-10 flex items-center justify-between px-10 pt-10 xl:px-16 xl:pt-12">
          <Brand dark />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-slate-300 backdrop-blur">
            <span className="h-1.5 w-1.5 animate-soft-pulse rounded-full bg-emerald-400" />
            Built for focused teams
          </span>
        </div>

        <div className="relative z-10 max-w-[560px] px-10 py-10 xl:px-16">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-400/25 bg-indigo-400/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-200">
            <Zap className="h-3.5 w-3.5" />
            Outbound without the chaos
          </div>
          <h1 className="text-[42px] font-bold leading-[1.08] tracking-tight text-white xl:text-[50px]">
            Every reply.
            <br />
            Every account.
            <br />
            <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-sky-300 bg-clip-text text-transparent">One clear view.</span>
          </h1>
          <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-slate-300">
            MegaScout brings your sending accounts, recipient lists, campaigns, and responses into one calm workspace — so you can focus on the conversations that move your work forward.
          </p>

          <div className="mt-9 space-y-4">
            {features.map((feature) => (
              <div key={feature.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.07] text-indigo-300 backdrop-blur">
                  <feature.icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{feature.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-400">{feature.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 px-10 pb-10 xl:px-16 xl:pb-12">
          <div className="max-w-[520px] rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Live workspace</p>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Syncing
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2.5">
              {[
                { label: 'Inboxes', value: '3', icon: Inbox },
                { label: 'Sent', value: '60', icon: CheckCircle2 },
                { label: 'Replies', value: '10', icon: MessageSquareText },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-white/[0.07] bg-navy-950/40 px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <stat.icon className="h-3 w-3" />
                    {stat.label}
                  </div>
                  <p className="mt-1 text-xl font-bold tracking-tight text-white">{stat.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-start gap-3 rounded-xl border border-white/[0.07] bg-navy-950/40 px-3.5 py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-[11px] font-bold text-white">
                SC
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <p className="text-[13px] font-semibold text-white">Sarah Chen replied</p>
                  <span className="text-[11px] text-slate-500">2 min ago</span>
                </div>
                <p className="mt-0.5 truncate text-[12px] text-slate-400">&ldquo;How does MegaScout match a reply to the original campaign?&rdquo;</p>
                <p className="mt-1 text-[10px] text-slate-500">Received by alex@northstarstudio.co · Q1 Product Launch</p>
              </div>
            </div>
          </div>
          <div className="mt-5 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5" />
            OAuth connections. Encrypted tokens. Your workspace is private.
          </div>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8 lg:hidden">
          <Link href="/" aria-label="MegaScout home">
            <Brand />
          </Link>
          <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
            <BrandMark size="sm" className="hidden" />
          </span>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-10 pt-2 sm:px-8 lg:py-12">
          <div className="w-full max-w-[430px]">{children}</div>
        </div>
        <p className="px-5 pb-6 text-center text-[11px] text-slate-400 sm:px-8">
          © {new Date().getFullYear()} MegaScout · Private by design · Built for responsible outreach
        </p>
      </main>
    </div>
  );
}
