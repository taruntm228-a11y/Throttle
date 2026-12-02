'use client';
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';
import { money, pct } from '@/lib/format';
import type { Alert, EngineResult, RowPacing } from '@/lib/types';
import { STATUS_COLOR, StatusPill } from './ui';

function PaceBar({ r }: { r: RowPacing }) {
  const max = 1.4;
  const w = Math.min(r.projectedRatio, max) / max;
  return (
    <div className="relative h-2 w-full bg-pit-raised rounded-sm" title={`Projected ${pct(r.projectedRatio)} of budget`}>
      <div className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${w * 100}%`, background: STATUS_COLOR[r.status] }} />
      <div className="absolute -top-1 -bottom-1 w-px bg-pit-text" style={{ left: `${(1 / max) * 100}%` }} />
    </div>
  );
}

function Spark({ r, asOf }: { r: RowPacing; asOf: string }) {
  const data = r.days.filter((d) => d.date <= asOf).map((d) => ({ p: d.planned, a: d.actual }));
  return (
    <div className="h-8 w-28">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <YAxis hide domain={[0, 'dataMax']} />
          <Line dataKey="p" type="stepAfter" stroke="#4a4d44" strokeWidth={1} dot={false} isAnimationActive={false} />
          <Line dataKey="a" stroke={STATUS_COLOR[r.status]} strokeWidth={1.5} dot={false} isAnimationActive={false} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RaceBoard({ res, alerts, onPick }: { res: EngineResult; alerts: Alert[]; onPick: (market: string) => void }) {
  const markets = [...new Set(res.rows.map((r) => r.market))];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse min-w-[720px]">
        <thead>
          <tr className="text-[13px] text-pit-mute">
            <th className="font-normal px-5 py-2.5">Platform</th>
            <th className="font-normal px-3 py-2.5">Status</th>
            <th className="font-normal px-3 py-2.5 text-right">Spent / plan to date</th>
            <th className="font-normal px-3 py-2.5 w-[22%]">Month-end vs budget</th>
            <th className="font-normal px-3 py-2.5">Daily: spend vs plan</th>
          </tr>
        </thead>
        {markets.map((m) => {
          const rows = res.rows.filter((r) => r.market === m);
          return (
            <tbody key={m} className="border-t border-pit-line">
              <tr>
                <td colSpan={5} className="px-5 pt-4 pb-1">
                  <button onClick={() => onPick(m)} className="font-display text-[19px] font-semibold tracking-wide hover:text-volt">
                    {m} <span className="text-pit-mute font-sans text-[13px] font-normal ml-1">{rows[0].currency}</span>
                  </button>
                </td>
              </tr>
              {rows.map((r) => {
                const n = alerts.filter((a) => a.market === r.market && a.platform === r.platform && a.severity !== 'info').length;
                const late = r.lastDataDate && r.lastDataDate < res.asOf;
                return (
                  <tr key={r.key} onClick={() => onPick(m)} className="cursor-pointer hover:bg-pit-raised/60">
                    <td className="px-5 py-2">
                      <span>{r.platform}</span>
                      {n > 0 && <span className="ml-2 text-[12px] text-pit-mute">{n} alert{n > 1 ? 's' : ''}</span>}
                    </td>
                    <td className="px-3 py-2">
                      <StatusPill status={r.status} />
                      {late && <span className="block text-[12px] text-flag-amber">Data late</span>}
                    </td>
                    <td className="px-3 py-2 text-right num text-[17px]">
                      {money(r.actual, r.currency)} <span className="text-pit-mute">/ {money(r.expected, r.currency)}</span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-3">
                        <PaceBar r={r} />
                        <span className="num text-[17px] w-12 text-right" style={{ color: STATUS_COLOR[r.status] }}>{pct(r.projectedRatio)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-1"><Spark r={r} asOf={res.asOf} /></td>
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
