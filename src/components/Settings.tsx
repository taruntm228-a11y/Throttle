'use client';
import { useState } from 'react';
import type { Moment, Rules } from '@/lib/types';
import { DEFAULT_RULES } from '@/lib/types';
import { Panel } from './ui';

const RULE_TEXT: { key: keyof Rules; label: string; help: string; pct?: boolean }[] = [
  { key: 'greenTolerance', label: 'On pace within', help: 'Projected month-end within this % of budget shows green.', pct: true },
  { key: 'amberTolerance', label: 'Act now beyond', help: 'Projected month-end beyond this % of budget shows red. In between is watch.', pct: true },
  { key: 'runRateDays', label: 'Run-rate window (days)', help: 'How many recent days set the speed used to project month-end.' },
  { key: 'stallRatio', label: 'Stall below', help: "Yesterday's spend under this share of the prior week's daily average is a stall.", pct: true },
  { key: 'fatigueCtrDrop', label: 'Fatigue: CTR drop of at least', help: 'Last 3 days vs the 7 days before.', pct: true },
  { key: 'fatigueFreqRise', label: 'Fatigue: frequency rise of at least', help: 'Both must happen together. A CTR dip alone is usually noise.', pct: true },
  { key: 'fatigueMinImpressions', label: 'Fatigue: minimum impressions', help: 'In each window. Below this there is not enough data to judge.' },
  { key: 'fatiguePValue', label: 'Fatigue: significance (p below)', help: 'Two-proportion z-test on CTR. Lower means stricter.' },
  { key: 'cpmRise', label: 'CPM spike of at least', help: 'Last 3 days vs the 14 normal days before. Clutter moments are left out of the baseline.', pct: true },
  { key: 'cpmMinImpressions', label: 'CPM: minimum impressions', help: 'In the last 3 days.' },
];

export function RulesPanel({ rules, setRules }: { rules: Rules; setRules: (r: Rules) => void }) {
  return (
    <Panel title="Rules" note={<button className="underline hover:text-pit-text" onClick={() => setRules(DEFAULT_RULES)}>Reset to defaults</button>}>
      <ul className="divide-y divide-pit-line">
        {RULE_TEXT.map((r) => {
          const v = rules[r.key];
          return (
            <li key={r.key} className="px-5 py-3 grid grid-cols-[1fr_auto] gap-4 items-center">
              <div>
                <label htmlFor={r.key} className="font-medium">{r.label}</label>
                <p className="text-[13px] text-pit-mute">{r.help}</p>
              </div>
              <div className="flex items-center gap-1">
                <input
                  id={r.key}
                  type="number"
                  step={r.pct ? 1 : r.key === 'fatiguePValue' ? 0.001 : 1}
                  value={r.pct ? Math.round(v * 100) : v}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) setRules({ ...rules, [r.key]: r.pct ? n / 100 : n });
                  }}
                  className="num text-[17px] w-24 bg-white border border-pit-line rounded-md px-2 py-1 text-right"
                />
                <span className="text-pit-mute w-4">{r.pct ? '%' : ''}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const blank = (): Moment => ({
  id: `m${Date.now()}`, name: 'New moment', markets: ['ALL'], start: '2026-11-20', end: '2026-11-20',
  rampDays: 3, weight: 1.5, kind: 'push', clutter: false, category: 'Custom', source: 'Added in app',
});

export function MomentsPanel({ moments, setMoments }: { moments: Moment[]; setMoments: (m: Moment[]) => void }) {
  const [, force] = useState(0);
  const upd = (i: number, patch: Partial<Moment>) => {
    const next = moments.slice();
    next[i] = { ...next[i], ...patch };
    if (patch.weight !== undefined) next[i].kind = patch.weight >= 1 ? 'push' : 'hold';
    setMoments(next);
    force((x) => x + 1);
  };
  const inp = 'bg-white border border-pit-line rounded-md px-2 py-1';
  return (
    <Panel title="Moments" note="Weight above 1 spends more, below 1 holds back">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-[14px]">
          <thead className="text-pit-mute text-[13px] text-left">
            <tr>
              <th className="font-normal px-5 py-2">Moment</th><th className="font-normal px-2">Markets</th><th className="font-normal px-2">Starts</th>
              <th className="font-normal px-2">Ends</th><th className="font-normal px-2">Ramp days</th><th className="font-normal px-2">Weight</th>
              <th className="font-normal px-2">CPMs expected up</th><th />
            </tr>
          </thead>
          <tbody>
            {moments.map((m, i) => (
              <tr key={m.id} className="border-t border-pit-line">
                <td className="px-5 py-2">
                  <input aria-label="Moment name" className={`${inp} w-48`} value={m.name} onChange={(e) => upd(i, { name: e.target.value })} />
                  <div className="text-[12px] text-pit-mute mt-1">{m.category}. Source: {m.source}</div>
                </td>
                <td className="px-2"><input aria-label="Markets" className={`${inp} w-32`} value={m.markets.join(', ')} onChange={(e) => upd(i, { markets: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} /></td>
                <td className="px-2"><input aria-label="Start" type="date" className={inp} value={m.start} onChange={(e) => upd(i, { start: e.target.value })} /></td>
                <td className="px-2"><input aria-label="End" type="date" className={inp} value={m.end} onChange={(e) => upd(i, { end: e.target.value })} /></td>
                <td className="px-2"><input aria-label="Ramp days" type="number" min={0} className={`${inp} w-16 num`} value={m.rampDays} onChange={(e) => upd(i, { rampDays: Math.max(0, Number(e.target.value)) })} /></td>
                <td className="px-2"><input aria-label="Weight" type="number" step={0.1} min={0.1} className={`${inp} w-20 num`} value={m.weight} onChange={(e) => upd(i, { weight: Math.max(0.1, Number(e.target.value)) })} /></td>
                <td className="px-2"><input aria-label="Clutter" type="checkbox" className="accent-[#5E9A00] w-4 h-4" checked={m.clutter} onChange={(e) => upd(i, { clutter: e.target.checked })} /></td>
                <td className="px-2"><button className="text-pit-mute hover:text-flag-red" onClick={() => setMoments(moments.filter((_, j) => j !== i))}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-5 py-3 border-t border-pit-line">
        <button className="text-volt-ink font-medium hover:underline" onClick={() => setMoments([...moments, blank()])}>Add a moment</button>
      </div>
    </Panel>
  );
}
