'use client';
import { useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, YAxis } from 'recharts';
import { usd } from '@/lib/format';
import type { Alert } from '@/lib/types';
import { SEV_COLOR } from './ui';

export interface Tile {
  label: string;
  value: string;
  sub: string;
  delta?: { text: string; good: boolean | null };
  spark: number[];
}

export function MetricTile({ t }: { t: Tile }) {
  const data = t.spark.map((v, i) => ({ i, v }));
  const id = `g-${t.label.replace(/\W/g, '')}`;
  return (
    <div className="bg-pit-panel border border-pit-line rounded-xl shadow-card p-4 flex flex-col min-h-[148px]">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] text-pit-mute">{t.label}</span>
        {t.delta && (
          <span
            className="text-[12px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap"
            style={{
              background: t.delta.good === null ? '#F3F4F1' : t.delta.good ? '#EEF8D6' : '#FDECE9',
              color: t.delta.good === null ? '#6B6F66' : t.delta.good ? '#3F6600' : '#B42E1C',
            }}
          >
            {t.delta.text}
          </span>
        )}
      </div>
      <div className="num text-[34px] leading-none mt-2">{t.value}</div>
      <div className="text-[13px] text-pit-mute mt-1">{t.sub}</div>
      <div className="h-10 mt-auto -mx-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#95D600" stopOpacity={0.45} />
                <stop offset="100%" stopColor="#95D600" stopOpacity={0} />
              </linearGradient>
            </defs>
            <YAxis hide domain={['dataMin', 'dataMax']} />
            <Area dataKey="v" type="monotone" stroke="#5E9A00" strokeWidth={1.75} fill={`url(#${id})`} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export type Decision = 'approved' | 'dismissed';

const TYPE_LABEL: Record<Alert['type'], string> = {
  underspend: 'Underspend',
  overspend: 'Overspend',
  stall: 'Delivery stalled',
  fatigue: 'Creative fatigue',
  cpm: 'CPM',
  missing: 'Missing data',
};

export function Actions({ alerts, decisions, decide }: { alerts: Alert[]; decisions: Record<string, Decision>; decide: (id: string, d: Decision | null) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const pending = alerts.filter((a) => a.severity !== 'info' && !decisions[a.id]);
  const done = alerts.filter((a) => decisions[a.id]);
  const explained = alerts.filter((a) => a.severity === 'info');
  return (
    <div>
      {pending.length === 0 && <p className="px-5 pb-4 text-[14px] text-pit-mute">All caught up. Nothing is waiting for a decision.</p>}
      <ul className="divide-y divide-pit-line border-t border-pit-line">
        {(all ? pending : pending.slice(0, 3)).map((a) => (
          <li key={a.id} className="px-5 py-3.5">
            <div className="flex items-start gap-3">
              <span className="mt-[7px] w-2 h-2 rounded-full shrink-0" style={{ background: SEV_COLOR[a.severity] }} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[12px] font-medium" style={{ color: SEV_COLOR[a.severity] }}>{TYPE_LABEL[a.type]}</span>
                  <span className="num text-[16px] whitespace-nowrap">{usd(a.impactUSD)} <span className="font-sans text-[12px] text-pit-mute">at stake</span></span>
                </div>
                <p className="font-medium leading-snug">{a.title}</p>
                <p className={`text-[14px] mt-1 ${open === a.id ? '' : 'line-clamp-2'}`}><span className="text-volt-ink font-semibold">Proposed: </span>{a.action}</p>
                {open === a.id && <p className="text-[13px] text-pit-mute mt-1.5">{a.why}</p>}
                <div className="flex flex-wrap items-center gap-2 mt-2.5">
                  <button onClick={() => decide(a.id, 'approved')} className="px-3 py-1.5 rounded-md bg-pit-text text-white text-[13px] font-semibold hover:bg-black">Approve</button>
                  <button onClick={() => decide(a.id, 'dismissed')} className="px-3 py-1.5 rounded-md border border-pit-line text-[13px] hover:border-pit-mute">Dismiss</button>
                  <button onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id} className="text-[13px] text-pit-mute underline hover:text-pit-text">
                    {open === a.id ? 'Hide reason' : 'Why?'}
                  </button>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {pending.length > 3 && (
        <button onClick={() => setAll(!all)} className="w-full px-5 py-2.5 border-t border-pit-line text-[13px] font-medium text-left hover:bg-pit-raised">
          {all ? 'Show fewer' : `Show ${pending.length - 3} more`}
        </button>
      )}
      {done.length > 0 && (
        <div className="px-5 py-3 border-t border-pit-line">
          <p className="text-[12px] text-pit-mute mb-1.5">Decided today</p>
          <ul className="space-y-1.5">
            {done.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 text-[14px]">
                <span className="truncate">
                  <span className={decisions[a.id] === 'approved' ? 'text-volt-ink font-semibold' : 'text-pit-mute'}>
                    {decisions[a.id] === 'approved' ? 'Approved' : 'Dismissed'}
                  </span>{' '}
                  {a.title.split(':')[0]}
                </span>
                <button onClick={() => decide(a.id, null)} className="text-[12px] text-pit-mute underline hover:text-pit-text">Undo</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {explained.length > 0 && (
        <div className="px-5 py-3 border-t border-pit-line">
          <p className="text-[12px] text-pit-mute mb-1">Explained, no action needed</p>
          {explained.map((a) => (
            <p key={a.id} className="text-[14px]">{a.title}</p>
          ))}
        </div>
      )}
    </div>
  );
}
