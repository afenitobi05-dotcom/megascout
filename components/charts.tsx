'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type ActivityPoint = { date: string; label: string; sent: number; replies: number };

function ActivityTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { dataKey?: string; value?: number; color?: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const sent = payload.find((item) => item.dataKey === 'sent')?.value ?? 0;
  const replies = payload.find((item) => item.dataKey === 'replies')?.value ?? 0;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xl">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <div className="space-y-1 text-xs">
        <div className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="h-2 w-2 rounded-full bg-brand-600" />
            Emails sent
          </span>
          <span className="font-bold text-navy-900">{sent}</span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="h-2 w-2 rounded-full bg-violet-400" />
            Replies
          </span>
          <span className="font-bold text-navy-900">{replies}</span>
        </div>
      </div>
    </div>
  );
}

export function ActivityChart({ data }: { data: ActivityPoint[] }) {
  return (
    <div className="h-[270px] w-full px-2 pb-2 pt-2 sm:px-3">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id="sentFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.26} />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="replyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.24} />
              <stop offset="100%" stopColor="#a78bfa" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 5" vertical={false} stroke="#e9eef5" />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tickMargin={10} />
          <YAxis allowDecimals={false} axisLine={false} tickLine={false} width={42} tickMargin={4} />
          <Tooltip content={<ActivityTooltip />} cursor={{ stroke: '#c7d2fe', strokeWidth: 1, strokeDasharray: '4 4' }} />
          <Area
            type="monotone"
            dataKey="sent"
            stroke="#4f46e5"
            strokeWidth={2.5}
            fill="url(#sentFill)"
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: '#4f46e5' }}
            dot={false}
          />
          <Area
            type="monotone"
            dataKey="replies"
            stroke="#a78bfa"
            strokeWidth={2.5}
            fill="url(#replyFill)"
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: '#a78bfa' }}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DeliveryDonut({ data }: { data: { name: string; value: number; color: string }[] }) {
  const visible = data.filter((item) => item.value > 0);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  return (
    <div>
      <div className="relative mx-auto h-[196px] w-full max-w-[260px]">
        {total > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={visible}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={62}
                outerRadius={86}
                paddingAngle={3}
                cornerRadius={5}
                stroke="none"
              >
                {visible.map((item) => (
                  <Cell key={item.name} fill={item.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${value}`, '']}
                contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
              />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="flex h-[172px] w-[172px] items-center justify-center rounded-full border-[24px] border-slate-100 text-center">
              <span className="text-xs text-slate-400">No sends yet</span>
            </div>
          </div>
        )}
        {total > 0 ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[28px] font-bold leading-none tracking-tight text-navy-900">{total}</span>
            <span className="mt-1 text-[11px] font-medium text-slate-400">campaign emails</span>
          </div>
        ) : null}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-3">
        {data.map((item) => (
          <div key={item.name} className="flex items-center justify-between rounded-xl bg-slate-50/80 px-3 py-2">
            <span className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
            <span className="text-xs font-bold text-navy-900">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
