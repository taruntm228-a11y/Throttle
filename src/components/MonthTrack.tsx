'use client';
import { Area, Bar, ComposedChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { addDays, prettyDate } from '@/lib/dates';
import { usd } from '@/lib/format';
import { FxState, toUSD } from '@/lib/fx';
import type { EngineResult, Moment } from '@/lib/types';

export function MonthTrack({ res, moments, fx }: { res: EngineResult; moments: Moment[]; fx: FxState }) {
  const days = res.rows[0]?.days ?? [];
  const data = days.map((d, i) => {
    let planned = 0, actual = 0, hasActual = false;
    for (const r of res.rows) {
      const p = r.days[i];
      planned += toUSD(p.planned, r.currency, fx);
      if (p.actual !== null) { actual += toUSD(p.actual, r.currency, fx); hasActual = true; }
    }
    return { day: Number(d.date.slice(-2)), date: d.date, planned, actual: hasActual && d.date <= res.asOf ? actual : null };
  });
  const asOfDay = Number(res.asOf.slice(-2));
  const monthStart = `${res.month}-01`;
  const monthEnd = `${res.month}-${String(res.daysInMonth).padStart(2, '0')}`;
  const visible = moments
    .map((m) => {
      const from = addDays(m.start, -m.rampDays);
      if (m.end < monthStart || from > monthEnd) return null;
      const a = from < monthStart ? 1 : Number(from.slice(-2));
      const b = m.end > monthEnd ? res.daysInMonth : Number(m.end.slice(-2));
      return { m, a, b };
    })
    .filter(Boolean)
    .sort((x, y) => x!.a - y!.a) as { m: Moment; a: number; b: number; row?: number }[];
  // Stagger labels that would collide
  let lastA = -99, lastRow = 1;
  for (const v of visible) { v.row = v.a - lastA < 8 && lastRow === 0 ? 1 : 0; if (v.a - lastA >= 8) v.row = 0; lastA = v.a; lastRow = v.row; }

  return (
    <div>
      <div className="h-[216px] -ml-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 44, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <pattern id="hold" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="#3a3d34" strokeWidth="3" />
              </pattern>
            </defs>
            {visible.map(({ m, a, b, row }) => (
              <ReferenceArea
                key={m.id}
                x1={a - 0.5}
                x2={b + 0.5}
                fill={m.kind === 'push' ? '#95D600' : 'url(#hold)'}
                fillOpacity={m.kind === 'push' ? 0.12 : 1}
                ifOverflow="extendDomain"
                label={{ value: m.name, position: 'insideTopLeft', fill: m.kind === 'push' ? '#95D600' : '#8A8D84', fontSize: 12, dy: row ? -20 : -38 }}
              />
            ))}
            <XAxis dataKey="day" type="number" domain={[0.5, res.daysInMonth + 0.5]} ticks={[1, 5, 10, 15, 20, 25, res.daysInMonth]} tickLine={false} axisLine={{ stroke: '#2A2D25' }} />
            <YAxis hide />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              contentStyle={{ background: '#1A1C17', border: '1px solid #2A2D25', borderRadius: 4 }}
              labelFormatter={(d) => prettyDate(`${res.month}-${String(d).padStart(2, '0')}`)}
              formatter={(v, n) => [usd(Number(v)), n === 'planned' ? 'Plan' : 'Spent']}
            />
            <Area dataKey="planned" type="stepAfter" stroke="#8A8D84" strokeWidth={1.5} fill="#F2F3EE" fillOpacity={0.05} isAnimationActive={false} />
            <Bar dataKey="actual" fill="#95D600" barSize={10} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            <ReferenceLine x={asOfDay + 0.5} stroke="#F2F3EE" strokeDasharray="3 3" label={{ value: 'Today', position: 'insideTopRight', fill: '#F2F3EE', fontSize: 12 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-pit-mute mt-2">
        <span className="inline-flex items-center gap-2"><span className="w-3 h-3 bg-volt rounded-sm" /> Spent per day (USD)</span>
        <span className="inline-flex items-center gap-2"><span className="w-4 border-t-2 border-pit-mute" /> Plan per day</span>
        <span className="inline-flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: 'rgba(149,214,0,.25)' }} /> Push: plan spends more</span>
        <span className="inline-flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: 'repeating-linear-gradient(45deg,#3a3d34 0 3px,transparent 3px 6px)' }} /> Hold: plan spends less</span>
      </div>
    </div>
  );
}
