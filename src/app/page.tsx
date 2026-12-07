'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DataPanel } from '@/components/DataPanel';
import { MarketView } from '@/components/MarketView';
import { MonthTrack } from '@/components/MonthTrack';
import { RaceBoard } from '@/components/RaceBoard';
import { MomentsPanel, RulesPanel } from '@/components/Settings';
import { Actions, Decision, MetricTile, Tile } from '@/components/Summary';
import { Panel } from '@/components/ui';
import { parseDate, prettyDate } from '@/lib/dates';
import { runEngine } from '@/lib/engine';
import { pct, signedPct, usd } from '@/lib/format';
import { FALLBACK_FX, FxState, fetchLiveFx, toUSD } from '@/lib/fx';
import { SAMPLE_MOMENTS } from '@/lib/moments';
import { SAMPLE_PLAN, generateSampleSpend } from '@/lib/sample';
import { DEFAULT_RULES, type EngineResult, type Moment, type PlanRow, type Rules, type SpendRow } from '@/lib/types';
import { dailyUpdate, type Lang } from '@/lib/update';
import { addFile, mergePlans, mergeSpend, type LoadedFile } from '@/lib/files';

type Tab = 'summary' | 'markets' | 'update' | 'rules' | 'data';
const NAV: { id: Tab; label: string; icon: string }[] = [
  { id: 'summary', label: 'Summary', icon: 'M3 3h7v7H3zM14 3h7v4h-7zM14 11h7v10h-7zM3 14h7v7H3z' },
  { id: 'markets', label: 'Markets', icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20M12 2c3 3 3 17 0 20M12 2c-3 3-3 17 0 20' },
  { id: 'update', label: 'Daily update', icon: 'M4 5h16v11H8l-4 4z' },
  { id: 'rules', label: 'Rules and moments', icon: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 4v6M8 14v6' },
  { id: 'data', label: 'Data', icon: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3' },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden>
        <rect width="28" height="28" rx="7" fill="#95D600" />
        <path d="M8 8l6 6-6 6M14 8l6 6-6 6" stroke="#0A0A0A" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-display font-bold text-[26px] leading-none tracking-wide text-white">Throttle</span>
    </div>
  );
}

function buildTiles(res: EngineResult, spend: SpendRow[], fx: FxState, pendingImpact: number, pendingCount: number): Tile[] {
  const days = (res.rows[0]?.days ?? []).filter((d) => d.date <= res.asOf);
  const dailyActual = days.map((_, i) => res.rows.reduce((s, r) => s + (r.days[i].actual !== null ? toUSD(r.days[i].actual!, r.currency, fx) : 0), 0));
  const dailyPlan = days.map((_, i) => res.rows.reduce((s, r) => s + toUSD(r.days[i].planned, r.currency, fx), 0));
  let c = 0;
  const cum = dailyActual.map((v) => (c += v));

  const byDay = new Map<string, { sp: number; im: number; cl: number }>();
  for (const s of spend) {
    if (s.date > res.asOf || !s.date.startsWith(res.month)) continue;
    const d = byDay.get(s.date) ?? { sp: 0, im: 0, cl: 0 };
    d.sp += toUSD(s.spend, s.currency, fx); d.im += s.impressions; d.cl += s.clicks;
    byDay.set(s.date, d);
  }
  const ds = [...byDay.keys()].sort();
  const cpmD = ds.map((d) => { const x = byDay.get(d)!; return x.im ? (x.sp / x.im) * 1000 : 0; });
  const ctrD = ds.map((d) => { const x = byDay.get(d)!; return x.im ? x.cl / x.im : 0; });
  const agg = (keys: string[]) => keys.reduce((a, k) => { const x = byDay.get(k)!; return { sp: a.sp + x.sp, im: a.im + x.im, cl: a.cl + x.cl }; }, { sp: 0, im: 0, cl: 0 });
  const all = agg(ds), rec = agg(ds.slice(-3)), base = agg(ds.slice(-17, -3));
  const cpm = (x: { sp: number; im: number }) => (x.im ? (x.sp / x.im) * 1000 : 0);
  const ctr = (x: { cl: number; im: number }) => (x.im ? x.cl / x.im : 0);
  const cpmChg = cpm(base) ? cpm(rec) / cpm(base) - 1 : 0;
  const ctrChg = ctr(base) ? ctr(rec) / ctr(base) - 1 : 0;

  const t = res.totals;
  const pace = t.actualUSD / t.expectedUSD - 1;
  const projGap = t.projectedUSD - t.budgetUSD;
  const onPace = res.rows.filter((r) => r.status === 'green').length;

  return [
    { label: 'Spend to date', value: usd(t.actualUSD), sub: `of ${usd(t.expectedUSD)} planned`, delta: { text: `${signedPct(pace)} vs plan`, good: Math.abs(pace) <= 0.05 }, spark: dailyActual },
    { label: 'Month-end, projected', value: pct(t.projectedUSD / t.budgetUSD), sub: `of ${usd(t.budgetUSD)} budget`, delta: { text: `${projGap >= 0 ? '+' : '−'}${usd(Math.abs(projGap))}`, good: Math.abs(projGap) / t.budgetUSD <= 0.05 }, spark: cum },
    { label: 'Lines on pace', value: `${onPace}/${res.rows.length}`, sub: `${res.rows.length - onPace} need a look`, delta: { text: `Day ${res.elapsedDays}/${res.daysInMonth}`, good: null }, spark: dailyActual.map((a, i) => (dailyPlan[i] ? a / dailyPlan[i] : 1)) },
    { label: 'Money at stake', value: usd(pendingImpact), sub: `${pendingCount} action${pendingCount === 1 ? '' : 's'} waiting`, delta: pendingCount ? { text: 'Review', good: false } : { text: 'Clear', good: true }, spark: dailyActual.map((a, i) => Math.abs(a - dailyPlan[i])) },
    { label: 'Blended CPM', value: `$${cpm(all).toFixed(2)}`, sub: 'per 1,000 impressions, USD', delta: { text: `${signedPct(cpmChg)} last 3 days`, good: cpmChg <= 0.05 }, spark: cpmD },
    { label: 'Blended CTR', value: pct(ctr(all), 2), sub: `${(all.cl / 1000).toFixed(0)}K clicks this month`, delta: { text: `${signedPct(ctrChg)} last 3 days`, good: ctrChg >= -0.05 }, spark: ctrD },
  ];
}

export default function Page() {
  const [planFiles, setPlanFiles] = useState<LoadedFile<PlanRow>[]>([]);
  const [spendFiles, setSpendFiles] = useState<LoadedFile<SpendRow>[]>([]);
  const plan = useMemo(() => mergePlans(planFiles), [planFiles]);
  const spend = useMemo(() => mergeSpend(spendFiles), [spendFiles]);
  const [moments, setMoments] = useState<Moment[]>(SAMPLE_MOMENTS);
  const [rules, setRules] = useState<Rules>(DEFAULT_RULES);
  const [fx, setFx] = useState<FxState>(FALLBACK_FX);
  const [source, setSource] = useState<'sample' | 'uploaded' | 'empty'>('empty');
  const [tab, setTab] = useState<Tab>('summary');
  const [market, setMarket] = useState<string>('Mexico');
  const [lang, setLang] = useState<Lang>('en');
  const [copied, setCopied] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});

  useEffect(() => { fetchLiveFx().then(setFx); }, []);

  const { res, error } = useMemo((): { res: EngineResult | null; error: string | null } => {
    if (!plan.length || !spend.length) return { res: null, error: null };
    try {
      return { res: runEngine({ plan, spend, moments, rules, fx }), error: null };
    } catch (e) {
      return { res: null, error: (e as Error).message };
    }
  }, [plan, spend, moments, rules, fx]);

  const alerts = res?.alerts ?? [];
  const pending = alerts.filter((a) => a.severity !== 'info' && !decisions[a.id]);
  const pendingImpact = pending.reduce((s, a) => s + a.impactUSD, 0);
  const tiles = useMemo(() => (res ? buildTiles(res, spend, fx, pendingImpact, pending.length) : []), [res, spend, fx, pendingImpact, pending.length]);
  const update = res ? dailyUpdate(res, moments, lang, decisions) : '';
  const monthName = res ? parseDate(`${res.month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const decide = (id: string, d: Decision | null) =>
    setDecisions((prev) => { const n = { ...prev }; if (d) n[id] = d; else delete n[id]; return n; });
  const pick = (m: string) => { setMarket(m); setTab('markets'); };
  const fromSample = (f: { id: string }) => f.id.startsWith('sample-');
  // Loading your own file clears the sample month, so the two never mix.
  const onPlan = (r: PlanRow[], name: string) => { setPlanFiles((fs) => addFile(fs.filter((f) => !fromSample(f)), name, r)); setSpendFiles((fs) => fs.filter((f) => !fromSample(f))); setSource('uploaded'); setDecisions({}); };
  const onSpend = (r: SpendRow[], name: string) => { setSpendFiles((fs) => addFile(fs.filter((f) => !fromSample(f)), name, r)); setPlanFiles((fs) => fs.filter((f) => !fromSample(f))); setSource('uploaded'); setDecisions({}); };
  const onRemove = (kind: 'plan' | 'spend', id: string) => {
    const left = (kind === 'plan' ? planFiles : spendFiles).filter((f) => f.id !== id);
    if (kind === 'plan') setPlanFiles(left as LoadedFile<PlanRow>[]); else setSpendFiles(left as LoadedFile<SpendRow>[]);
    const other = kind === 'plan' ? spendFiles : planFiles;
    if (!left.length && !other.length) setSource('empty');
    setDecisions({});
  };
  const onClear = () => { setPlanFiles([]); setSpendFiles([]); setSource('empty'); setDecisions({}); };
  const onSample = () => {
    setPlanFiles([{ id: 'sample-plan', name: 'Sample media plan (November 2026)', rows: SAMPLE_PLAN }]);
    setSpendFiles([{ id: 'sample-spend', name: 'Sample delivery export (Nov 1-19)', rows: generateSampleSpend() }]);
    setMoments(SAMPLE_MOMENTS); setSource('sample'); setDecisions({}); setTab('summary');
  };
  // Once both files are in, go straight to the Summary.
  // Only on the moment both are first in place: removing a file shouldn't throw you off the Data page.
  const ready = source === 'uploaded' && plan.length > 0 && spend.length > 0;
  const wasReady = useRef(false);
  useEffect(() => { if (ready && !wasReady.current) setTab('summary'); wasReady.current = ready; }, [ready]);
  const title = NAV.find((n) => n.id === tab)!.label;

  return (
    <div className="min-h-screen lg:flex">
      <aside className="bg-[#0A0A0A] text-white lg:w-[232px] lg:shrink-0 lg:h-screen lg:sticky lg:top-0 flex flex-col">
        <div className="px-5 pt-5 pb-4 lg:pb-8"><Logo /></div>
        <nav aria-label="Sections" className="flex lg:flex-col gap-1 px-3 overflow-x-auto pb-3 lg:pb-0">
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              aria-current={tab === n.id ? 'page' : undefined}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-[14px] whitespace-nowrap text-left ${tab === n.id ? 'bg-[#1F1F1F] text-white font-medium' : 'text-[#A3A3A3] hover:text-white'}`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={tab === n.id ? '#95D600' : 'currentColor'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={n.icon} /></svg>
              {n.label}
              {n.id === 'summary' && pending.length > 0 && <span className="ml-auto num text-[13px] bg-[#95D600] text-black rounded-full px-1.5 leading-[18px]">{pending.length}</span>}
            </button>
          ))}
        </nav>
        <div className="hidden lg:block mt-auto px-5 py-5 text-[12px] text-[#8A8A8A] space-y-1 border-t border-[#1F1F1F]">
          <p>{source === 'sample' ? 'Sample month, made-up numbers' : source === 'uploaded' ? 'Your data' : 'No data loaded yet'}</p>
          <p title={fx.asOf}>{plan.length && plan.every((p) => p.currency === 'USD') ? 'All amounts in USD' : fx.source === 'live' ? 'Live exchange rates' : 'Approximate exchange rates'}</p>
          <p>Built by Tarun Mishra</p>
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-10 bg-pit-bg/90 backdrop-blur border-b border-pit-line">
          <div className="max-w-[1240px] mx-auto px-5 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] font-semibold leading-tight">{title}</h1>
              <p className="text-[13px] text-pit-mute">Paid media pacing across Mexico, Brazil, Colombia and Chile</p>
            </div>
            {res && (
              <div className="flex items-center gap-2 text-[13px]">
                <span className="bg-white border border-pit-line rounded-lg px-3 py-1.5">{prettyDate(`${res.month}-01`)} – {prettyDate(res.asOf)}, 2026</span>
                <span className="bg-white border border-pit-line rounded-lg px-3 py-1.5">Day {res.elapsedDays} of {res.daysInMonth}</span>
              </div>
            )}
          </div>
        </header>

        <main className="max-w-[1240px] mx-auto px-5 lg:px-8 py-6 space-y-5">
          {error && <p className="text-flag-red">Can't run the numbers: {error} Load a media plan in Data.</p>}

          {!res && !error && tab !== 'rules' && tab !== 'data' && (
            <>
              <Panel>
                <div className="p-6 lg:p-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center">
                  <div>
                    <h2 className="text-[28px] font-semibold leading-tight">Start with this month's media plan</h2>
                    <p className="text-pit-mute mt-2 max-w-[52ch]">
                      Throttle paces every market and platform against the plan, flags what is drifting, and proposes the fix. Nothing changes in the ad accounts until you approve it.
                    </p>
                    <button onClick={onSample} className="mt-5 px-4 py-2 rounded-lg bg-pit-text text-white text-[14px] font-semibold">Explore the sample month</button>
                  </div>
                  <ol className="space-y-3">
                    {[
                      ['Load the media plan', 'Excel or CSV: market, platform, month, currency and budget for each line.'],
                      ['Load the delivery data', 'Daily spend, impressions, clicks and reach per ad. Exported from each platform, or pulled through its API.'],
                      ['Act on what matters', 'Throttle paces each line against the plan and ranks the fixes by money at stake.'],
                    ].map(([t, d], i) => (
                      <li key={t} className="flex gap-3 bg-pit-raised border border-pit-line rounded-lg p-3.5">
                        <span className="num text-[20px] w-7 h-7 shrink-0 rounded-md bg-[#95D600] text-black grid place-items-center leading-none">{i + 1}</span>
                        <div><p className="font-medium">{t}</p><p className="text-[13px] text-pit-mute">{d}</p></div>
                      </li>
                    ))}
                  </ol>
                </div>
              </Panel>
              <DataPanel source={source} plan={plan} spend={spend} planFiles={planFiles} spendFiles={spendFiles} onPlan={onPlan} onSpend={onSpend} onRemove={onRemove} onClear={onClear} onSample={onSample} />
            </>
          )}

          {res && tab === 'summary' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {tiles.map((t) => <MetricTile key={t.label} t={t} />)}
              </div>
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] items-start">
                <Panel title={`${monthName} pacing`} note="All markets, USD">
                  <div className="px-5 pb-5"><MonthTrack res={res} moments={moments} fx={fx} /></div>
                </Panel>
                <Panel title="Actions to approve" note={pending.length ? `${pending.length} waiting, biggest first` : 'All clear'}>
                  <Actions alerts={alerts} decisions={decisions} decide={decide} />
                </Panel>
              </div>
              <Panel title="Every line, every market" note="Bar shows projected month-end. Tick is 100% of budget.">
                <RaceBoard res={res} alerts={alerts} onPick={pick} />
              </Panel>
            </>
          )}

          {res && tab === 'markets' && <MarketView res={res} alerts={alerts} spend={spend} market={market} setMarket={setMarket} />}

          {res && tab === 'update' && (
            <Panel title="Daily update" note="Built from the same numbers and your approvals. Nothing is written by AI.">
              <div className="px-5 pb-5">
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  {(['en', 'es', 'pt'] as Lang[]).map((l) => (
                    <button key={l} onClick={() => setLang(l)} className={`px-3 py-1 rounded-full text-[13px] border ${lang === l ? 'bg-pit-text text-white border-pit-text font-medium' : 'bg-white border-pit-line'}`}>
                      {{ en: 'English', es: 'Español', pt: 'Português' }[l]}
                    </button>
                  ))}
                  <button
                    onClick={() => { navigator.clipboard?.writeText(update).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                    className="ml-auto px-3 py-1.5 rounded-md bg-pit-text text-white text-[13px] font-semibold"
                  >
                    {copied ? 'Copied' : 'Copy text'}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-[15px] leading-relaxed bg-pit-raised border border-pit-line rounded-lg p-5 max-w-[78ch]">{update}</pre>
              </div>
            </Panel>
          )}

          {tab === 'rules' && (
            <div className="grid gap-5 2xl:grid-cols-2 items-start">
              <RulesPanel rules={rules} setRules={setRules} />
              <MomentsPanel moments={moments} setMoments={setMoments} />
            </div>
          )}

          {tab === 'data' && (
            <DataPanel
              source={source}
              plan={plan}
              spend={spend}
              planFiles={planFiles}
              spendFiles={spendFiles}
              onPlan={onPlan}
              onSpend={onSpend}
              onRemove={onRemove}
              onClear={onClear}
              onSample={onSample}
            />
          )}
        </main>
      </div>
    </div>
  );
}
