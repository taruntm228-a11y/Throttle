'use client';
import { useState } from 'react';
import type { LoadedFile } from '@/lib/files';
import { usd } from '@/lib/format';
import { parsePlan, parseSpend, toCsv } from '@/lib/parse';
import { SAMPLE_PLAN, generateSampleSpend } from '@/lib/sample';
import type { PlanRow, SpendRow } from '@/lib/types';
import { Panel } from './ui';

type Kind = 'plan' | 'spend';

export function DataPanel({
  source, plan, spend, planFiles, spendFiles, onPlan, onSpend, onRemove, onClear, onSample,
}: {
  source: 'sample' | 'uploaded' | 'empty';
  plan: PlanRow[];
  spend: SpendRow[];
  planFiles: LoadedFile<PlanRow>[];
  spendFiles: LoadedFile<SpendRow>[];
  onPlan: (rows: PlanRow[], name: string) => void;
  onSpend: (rows: SpendRow[], name: string) => void;
  onRemove: (kind: Kind, id: string) => void;
  onClear: () => void;
  onSample: () => void;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const [msg, setMsg] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState(false);

  const readOne = async (file: File, kind: Kind): Promise<string> => {
    let text: string;
    if (/\.xlsx?$/i.test(file.name)) {
      // Excel: read the "Media plan" tab if there is one, otherwise the first tab.
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer());
      const name = wb.SheetNames.find((n) => /media\s*plan|delivery|export/i.test(n)) ?? wb.SheetNames[0];
      text = XLSX.utils.sheet_to_csv(wb.Sheets[name]);
    } else text = await file.text();
    const r = kind === 'plan' ? parsePlan(text) : parseSpend(text);
    setErrors((prev) => [...prev, ...r.errors.map((e) => `${file.name}: ${e}`)]);
    if (!r.rows.length || r.errors.some((e) => e.includes('missing column'))) return '';
    if (kind === 'plan') {
      const rows = r.rows as PlanRow[];
      onPlan(rows, file.name);
      const total = rows.reduce((a, p) => a + p.budget, 0);
      const markets = new Set(rows.map((p) => p.market)).size;
      return `${file.name}: ${rows.length} lines across ${markets} market${markets === 1 ? '' : 's'}, ${total.toLocaleString()} ${rows[0].currency}.`;
    }
    onSpend(r.rows as SpendRow[], file.name);
    return `${file.name}: ${r.rows.length.toLocaleString()} delivery rows.`;
  };

  const read = async (list: FileList, kind: Kind) => {
    setErrors([]);
    const done: string[] = [];
    for (const f of Array.from(list)) {
      const m = await readOne(f, kind);
      if (m) done.push(m);
    }
    const next = kind === 'plan' ? (spend.length ? '' : ' Now load the delivery export.') : plan.length ? '' : ' Now load the media plan.';
    setMsg(done.length ? `Loaded ${done.join(' ')}${next}` : '');
  };

  const months = [...new Set(plan.map((p) => p.month))];
  const dates = spend.map((s) => s.date).sort();
  const allUsd = plan.length > 0 && plan.every((p) => p.currency === 'USD');
  const total = plan.reduce((a, p) => a + p.budget, 0);

  const planDetail = (f: LoadedFile<PlanRow>) => `${f.rows.length} lines · ${[...new Set(f.rows.map((r) => r.market))].join(', ')}`;
  const spendDetail = (f: LoadedFile<SpendRow>) => {
    const ds = f.rows.map((r) => r.date).sort();
    return `${f.rows.length.toLocaleString()} rows · ${ds[0]} to ${ds[ds.length - 1]}`;
  };

  const fileRow = (kind: Kind, id: string, name: string, detail: string) => (
    <li key={id} className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="font-medium truncate" title={name}>{name}</p>
        <p className="text-[13px] text-pit-mute truncate">{detail}</p>
      </div>
      <button
        onClick={() => { onRemove(kind, id); setMsg(`Removed ${name}.`); setErrors([]); }}
        aria-label={`Remove ${name}`}
        className="shrink-0 px-2.5 py-1 rounded-md border border-pit-line bg-white text-[13px] hover:border-flag-red hover:text-flag-red"
      >
        Remove
      </button>
    </li>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2 items-start">
      <Panel title="Load your data" note="Files never leave your browser">
        <div className="p-5 pt-1 space-y-5">
          {[
            { kind: 'plan' as const, label: 'Media plan', cols: 'market, platform, month, currency, budget', file: 'media-plan.csv', more: 'Load one file, or one per market.' },
            { kind: 'spend' as const, label: 'Daily delivery export', cols: 'date, market, platform, campaign, ad, currency, spend, impressions, clicks, reach', file: 'spend-export.csv', more: 'Load one file, or one per platform.' },
          ].map((f) => (
            <div key={f.kind}>
              <label htmlFor={`up-${f.kind}`} className="font-medium block">{f.label}</label>
              <p className="text-[13px] text-pit-mute mb-2">CSV or Excel. Needs: {f.cols}. Extra columns are fine. {f.more}</p>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  id={`up-${f.kind}`}
                  type="file"
                  multiple
                  accept=".csv,.xlsx,text/csv"
                  onChange={(e) => { if (e.target.files?.length) read(e.target.files, f.kind); e.target.value = ''; }}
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
          <button onClick={() => { onSample(); setErrors([]); setMsg('Loaded the sample month.'); }} className="text-[14px] text-pit-text border border-pit-line rounded px-3 py-1.5 hover:border-pit-mute">
            Use sample data
          </button>
        </div>
      </Panel>

      <Panel
        title="Loaded files"
        note={
          planFiles.length + spendFiles.length === 0 ? null : confirmClear ? (
            <span className="flex flex-wrap items-center justify-end gap-2">
              Remove every file?
              <button onClick={() => { onClear(); setConfirmClear(false); setMsg('Removed all files.'); setErrors([]); }} className="font-semibold text-flag-red underline">Yes, remove all</button>
              <button onClick={() => setConfirmClear(false)} className="underline">Cancel</button>
            </span>
          ) : (
            <button onClick={() => setConfirmClear(true)} className="underline hover:text-flag-red">Remove all</button>
          )
        }
      >
        <div className="px-5 pb-5">
          <p className="text-[13px] text-pit-mute mt-1">Media plan</p>
          {planFiles.length ? (
            <ul className="divide-y divide-pit-line">{planFiles.map((f) => fileRow('plan', f.id, f.name, planDetail(f)))}</ul>
          ) : (
            <p className="py-2.5 text-[14px] text-pit-mute">No plan loaded yet.</p>
          )}
          <p className="text-[13px] text-pit-mute mt-4">Delivery data</p>
          {spendFiles.length ? (
            <ul className="divide-y divide-pit-line">{spendFiles.map((f) => fileRow('spend', f.id, f.name, spendDetail(f)))}</ul>
          ) : (
            <p className="py-2.5 text-[14px] text-pit-mute">No delivery data loaded yet.</p>
          )}

          <dl className="mt-5 pt-4 border-t border-pit-line grid grid-cols-2 gap-y-3 gap-x-6 text-[14px]">
            <div><dt className="text-pit-mute text-[13px]">Source</dt><dd>{source === 'sample' ? 'Sample month (made-up numbers)' : source === 'uploaded' ? 'Your files' : 'Nothing yet'}</dd></div>
            <div><dt className="text-pit-mute text-[13px]">Plan month</dt><dd>{months.join(', ') || 'None'}</dd></div>
            <div><dt className="text-pit-mute text-[13px]">Plan lines</dt><dd><span className="num text-[18px]">{plan.length}</span>{allUsd && <span className="text-pit-mute"> · {usd(total)}</span>}</dd></div>
            <div><dt className="text-pit-mute text-[13px]">Delivery dates</dt><dd>{dates.length ? `${dates[0]} to ${dates[dates.length - 1]}` : 'None'}</dd></div>
          </dl>
          <p className="mt-4 text-[13px] text-pit-mute max-w-[70ch]">
            Several files are combined into one view. If two files hold the same line (market, platform and month) or the same ad on the same day, the file loaded last wins, so nothing is counted twice. Loading a file with the same name replaces the old one.
          </p>
        </div>
      </Panel>
    </div>
  );
}
