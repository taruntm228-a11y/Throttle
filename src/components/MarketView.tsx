'use client';
import { useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { prettyDate } from '@/lib/dates';
import { money, pct } from '@/lib/format';
import type { Alert, EngineResult, SpendRow } from '@/lib/types';
import { AlertCard } from './Alerts';
import { Chip, Panel, StatusPill } from './ui';

const PLATFORM_COLOR: Record<string, string> = {
  Meta: '#95D600',
  TikTok: '#F2F3EE',
  YouTube: '#FF4D3D',
  Snapchat: '#FFB547',
  Twitch: '#9F8CFF',
};
const pc = (p: string) => PLATFORM_COLOR[p] ?? '#8A8D84';
const tip = { contentStyle: { background: '#1A1C17', border: '1px solid #2A2D25', borderRadius: 4 }, labelStyle: { color: '#F2F3EE' } };
const day = (d: string) => Number(d.slice(-2));

export function MarketView({ res, alerts, spend, market, setMarket }: { res: EngineResult; alerts: Alert[]; spend: SpendRow[]; market: string; setMarket: (m: string) => void }) {
  const markets = [...new Set(res.rows.map((r) => r.market))];
  const rows = res.rows.filter((r) => r.market === market);
  const [platform, setPlatform] = useState<string>('All');
  const cur = rows[0]?.currency ?? 'USD';
  const mAlerts = alerts.filter((a) => a.market === market);

  const cumulative = useMemo(() => {
    const sel = platform === 'All' ? rows : rows.filter((r) => r.platform === platform);
    if (!sel.length) return [];
    return sel[0].days.map((d, i) => {
      const point: Record<string, number | null | string> = { day: day(d.date), date: d.date };
      point.plan = sel.reduce((s, r) => s + r.days[i].cumPlanned, 0);
      point.flat = sel.reduce((s, r) => s + r.days[i].cumFlat, 0);
      const acts = sel.map((r) => r.days[i].cumActual);
      point.actual = acts.every((a) => a !== null) ? acts.reduce<number>((s, a) => s + (a ?? 0), 0) : null;
      return point;
    });
  }, [rows, platform]);

  const daily = useMemo(() => {
    if (!rows.length) return [];
    return rows[0].days.filter((d) => d.date <= res.asOf).map((d, i) => {
      const point: Record<string, number | string> = { day: day(d.date) };
      let plan = 0;
      for (const r of rows) {
        point[r.platform] = r.days[i].actual ?? 0;
        plan += r.days[i].planned;
      }
      point.plan = plan;
      return point;
    });
  }, [rows, res.asOf]);

  const cpm = useMemo(() => {
    const ms = spend.filter((s) => s.market === market && s.date <= res.asOf);
    const dates = [...new Set(ms.map((s) => s.date))].sort();
    return dates.map((dt) => {
      const point: Record<string, number> = { day: day(dt) };
      for (const r of rows) {
        const xs = ms.filter((s) => s.date === dt && s.platform === r.platform);
        const sp = xs.reduce((a, s) => a + s.spend, 0), im = xs.reduce((a, s) => a + s.impressions, 0);
        if (im > 0) point[r.platform] = (sp / im) * 1000;
      }
      return point;
    });
  }, [spend, market, rows, res.asOf]);

  const fatigueAds = mAlerts.filter((a) => a.type === 'fatigue');
  const fatigueData = (ad: string) =>
    spend
      .filter((s) => s.ad === ad && s.date <= res.asOf)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((s) => ({ day: day(s.date), ctr: (s.clicks / s.impressions) * 100, freq: s.impressions / s.reach }));

  const fmtAxis = (v: number) => money(v, cur).replace(/^[^\d]+/, '');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {markets.map((m) => (
          <Chip key={m} active={m === market} onClick={() => { setMarket(m); setPlatform('All'); }}>{m}</Chip>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Cumulative spend" note={`${cur}, ${market}`} className="lg:col-span-2">
          <div className="px-5 pt-3 flex flex-wrap gap-2">
            {['All', ...rows.map((r) => r.platform)].map((p) => (
              <Chip key={p} active={platform === p} onClick={() => setPlatform(p)}>{p}</Chip>
            ))}
          </div>
          <div className="h-[280px] px-2 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={cumulative} margin={{ top: 10, right: 16, bottom: 0, left: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={fmtAxis} tickLine={false} axisLine={false} width={56} />
                <Tooltip {...tip} labelFormatter={(d) => prettyDate(`${res.month}-${String(d).padStart(2, '0')}`)} formatter={(v, n) => [money(Number(v), cur), n]} />
                <Legend wrapperStyle={{ fontSize: 13 }} />
                <Line name="Straight-line plan" dataKey="flat" stroke="#4a4d44" strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                <Line name="Plan with moments" dataKey="plan" stroke="#8A8D84" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line name="Actual" dataKey="actual" stroke="#95D600" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="px-5 pb-4 text-[13px] text-pit-mute max-w-[70ch]">
            Pacing is judged against the plan with moments, not the straight line. A market that front-loads for a race weekend looks over budget on a straight line but is exactly where it should be.
          </p>
        </Panel>

        <Panel title="Lines" note={`Day ${res.elapsedDays} of ${res.daysInMonth}`}>
          <ul className="divide-y divide-pit-line">
            {rows.map((r) => (
              <li key={r.key} className="px-5 py-3">
                <div className="flex justify-between items-baseline">
                  <span className="font-medium">{r.platform}</span>
                  <StatusPill status={r.status} />
                </div>
                <dl className="grid grid-cols-3 gap-2 mt-1.5 text-[12px] text-pit-mute">
                  <div><dt>Spent</dt><dd className="num text-[16px] text-pit-text">{money(r.actual, cur)}</dd></div>
                  <div><dt>Month-end</dt><dd className="num text-[16px] text-pit-text">{pct(r.projectedRatio)}</dd></div>
                  <div><dt>Tomorrow</dt><dd className="num text-[16px] text-pit-text">{r.recommendedDaily !== null ? money(r.recommendedDaily, cur) : '—'}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Daily spend by platform" note="Bars: actual. Line: plan.">
          <div className="h-[240px] px-2 pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={daily} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={fmtAxis} tickLine={false} axisLine={false} width={56} />
                <Tooltip {...tip} formatter={(v, n) => [money(Number(v), cur), n === 'plan' ? 'Plan' : n]} />
                {rows.map((r) => (
                  <Bar key={r.platform} dataKey={r.platform} stackId="s" fill={pc(r.platform)} isAnimationActive={false} />
                ))}
                <Line dataKey="plan" type="stepAfter" stroke="#F2F3EE" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="CPM by platform" note={`${cur} per 1,000 impressions`}>
          <div className="h-[240px] px-2 pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={cpm} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={fmtAxis} tickLine={false} axisLine={false} width={56} />
                <Tooltip {...tip} formatter={(v, n) => [money(Number(v), cur), n]} />
                <Legend wrapperStyle={{ fontSize: 13 }} />
                {rows.map((r) => (
                  <Line key={r.platform} dataKey={r.platform} stroke={pc(r.platform)} strokeWidth={1.75} dot={false} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {fatigueAds.map((a) => (
        <Panel key={a.id} title={`Creative check: ${a.ad}`} note="CTR falling while frequency climbs = fatigue">
          <div className="h-[240px] px-2 pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={fatigueData(a.ad!)} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis yAxisId="ctr" tickFormatter={(v) => `${v.toFixed(1)}%`} tickLine={false} axisLine={false} width={48} />
                <YAxis yAxisId="freq" orientation="right" tickFormatter={(v) => v.toFixed(1)} tickLine={false} axisLine={false} width={36} />
                <Tooltip {...tip} formatter={(v, n) => [n === 'CTR' ? `${Number(v).toFixed(2)}%` : Number(v).toFixed(2), n]} />
                <Legend wrapperStyle={{ fontSize: 13 }} />
                <Line yAxisId="ctr" name="CTR" dataKey="ctr" stroke="#95D600" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line yAxisId="freq" name="Frequency" dataKey="freq" stroke="#FF4D3D" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      ))}

      <Panel title={`Alerts in ${market}`} note={mAlerts.length ? `${mAlerts.length}` : 'None'}>
        {mAlerts.length ? (
          <ul className="p-4 grid gap-2.5 md:grid-cols-2">{mAlerts.map((a) => <AlertCard key={a.id} a={a} />)}</ul>
        ) : (
          <p className="p-5 text-pit-mute text-[14px]">Every line in {market} is inside its rules.</p>
        )}
      </Panel>
    </div>
  );
}
