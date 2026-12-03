'use client';
import { useState } from 'react';
import { parsePlan, parseSpend, toCsv } from '@/lib/parse';
import { SAMPLE_PLAN, generateSampleSpend } from '@/lib/sample';
import type { PlanRow, SpendRow } from '@/lib/types';
import { Panel } from './ui';

export function DataPanel({
  source, plan, spend, onPlan, onSpend, onSample,
}: {
  source: 'sample' | 'uploaded' | 'empty';
  plan: PlanRow[];
  spend: SpendRow[];
  onPlan: (rows: PlanRow[]) => void;
  onSpend: (rows: SpendRow[]) => void;
  onSample: () => void;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const [msg, setMsg] = useState<string>('');

  const read = async (file: File, kind: 'plan' | 'spend') => {
    let text: string;
    if (/\.xlsx?$/i.test(file.name)) {
      // Excel: read the "Media plan" tab if there is one, otherwise the first tab.
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer());
      const name = wb.SheetNames.find((n) => /media\s*plan|delivery|export/i.test(n)) ?? wb.SheetNames[0];
      text = XLSX.utils.sheet_to_csv(wb.Sheets[name]);
    } else text = await file.text();
    const r = kind === 'plan' ? parsePlan(text) : parseSpend(text);
    setErrors(r.errors);
    if (r.rows.length && !r.errors.some((e) => e.includes('missing column'))) {
      if (kind === 'plan') onPlan(r.rows as PlanRow[]);
      else onSpend(r.rows as SpendRow[]);
      const total = kind === 'plan' ? (r.rows as PlanRow[]).reduce((a, p) => a + p.budget, 0) : 0;
      const markets = kind === 'plan' ? new Set((r.rows as PlanRow[]).map((p) => p.market)).size : 0;
      setMsg(
        kind === 'plan'
          ? `Media plan loaded: ${r.rows.length} lines across ${markets} markets, ${total.toLocaleString()} ${(r.rows as PlanRow[])[0].currency} in total.${spend.length ? '' : ' Now load the delivery export.'}`
          : `Delivery export loaded: ${r.rows.length.toLocaleString()} rows.${plan.length ? '' : ' Now load the media plan.'}`,
      );
    } else setMsg('');
  };

  const months = [...new Set(plan.map((p) => p.month))];
  const dates = spend.map((s) => s.date).sort();

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Load your data" note="Files never leave your browser">
        <div className="p-5 space-y-5">
          {[
            { kind: 'plan' as const, label: 'Media plan', cols: 'market, platform, month, currency, budget', file: 'media-plan.csv' },
            { kind: 'spend' as const, label: 'Daily delivery export', cols: 'date, market, platform, campaign, ad, currency, spend, impressions, clicks, reach', file: 'spend-export.csv' },
          ].map((f) => (
            <div key={f.kind}>
              <label className="font-medium block">{f.label}</label>
              <p className="text-[13px] text-pit-mute mb-2">CSV or Excel. Needs: {f.cols}. Extra columns are fine.</p>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept=".csv,.xlsx,text/csv"
                  aria-label={`Upload ${f.label}`}
                  onChange={(e) => e.target.files?.[0] && read(e.target.files[0], f.kind)}
                  className="text-[13px] file:mr-3 file:px-3 file:py-1.5 file:rounded file:border-0 file:bg-pit-text file:text-white file:font-semibold file:cursor-pointer"
                />
                <button
                  onClick={() => {
                    const csv = f.kind === 'plan' ? toCsv(SAMPLE_PLAN) : toCsv(generateSampleSpend());
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
                    a.download = f.file;
                    a.click();
                  }}
                  className="text-[13px] text-pit-mute underline hover:text-pit-text"
                >
                  Download sample
                </button>
              </div>
            </div>
          ))}
          {msg && <p className="text-volt-ink text-[14px]">{msg}</p>}
          {errors.length > 0 && (
            <ul className="text-[13px] text-flag-amber space-y-1">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
          )}
          <button onClick={() => { onSample(); setErrors([]); setMsg('Back on the sample month.'); }} className="text-[14px] text-pit-text border border-pit-line rounded px-3 py-1.5 hover:border-pit-mute">
            Use sample data
          </button>
        </div>
      </Panel>

      <Panel title="What's loaded">
        <dl className="p-5 grid grid-cols-2 gap-y-4 gap-x-6 text-[14px]">
          <div><dt className="text-pit-mute">Source</dt><dd>{source === 'sample' ? 'Sample month (made-up numbers)' : source === 'uploaded' ? 'Your files' : 'Nothing yet'}</dd></div>
          <div><dt className="text-pit-mute">Plan month</dt><dd>{months.join(', ') || 'None'}</dd></div>
          <div><dt className="text-pit-mute">Plan lines</dt><dd className="num text-[18px]">{plan.length}</dd></div>
          <div><dt className="text-pit-mute">Delivery rows</dt><dd className="num text-[18px]">{spend.length.toLocaleString()}</dd></div>
          <div className="col-span-2"><dt className="text-pit-mute">Delivery dates</dt><dd>{dates.length ? `${dates[0]} to ${dates[dates.length - 1]}` : 'None'}</dd></div>
        </dl>
        <div className="px-5 pb-5 text-[13px] text-pit-mute space-y-2 max-w-[70ch]">
          <p>Export daily data at ad level from each platform with the date, spend, impressions, clicks and reach columns, then stack the files into one CSV. Market and platform names must match the media plan.</p>
          <p>The sample month has six problems planted in it. The test suite checks that Throttle flags all six and nothing else.</p>
        </div>
      </Panel>
    </div>
  );
}
