'use client';
import { useEffect, useMemo, useState } from 'react';
import { Alerts } from '@/components/Alerts';
import { DataPanel } from '@/components/DataPanel';
import { MarketView } from '@/components/MarketView';
import { MonthTrack } from '@/components/MonthTrack';
import { RaceBoard } from '@/components/RaceBoard';
import { MomentsPanel, RulesPanel } from '@/components/Settings';
import { Panel } from '@/components/ui';
import { parseDate, prettyDate } from '@/lib/dates';
import { runEngine } from '@/lib/engine';
import { pct, usd } from '@/lib/format';
import { FALLBACK_FX, FxState, fetchLiveFx } from '@/lib/fx';
import { SAMPLE_MOMENTS } from '@/lib/moments';
import { SAMPLE_PLAN, generateSampleSpend } from '@/lib/sample';
import { DEFAULT_RULES, type EngineResult, type Moment, type PlanRow, type Rules, type SpendRow } from '@/lib/types';
import { dailyUpdate, type Lang } from '@/lib/update';

type Tab = 'overview' | 'markets' | 'update' | 'rules' | 'data';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'markets', label: 'Markets' },
  { id: 'update', label: 'Daily update' },
  { id: 'rules', label: 'Rules and moments' },
  { id: 'data', label: 'Data' },
];

export default function Page() {
  const [plan, setPlan] = useState<PlanRow[]>(SAMPLE_PLAN);
  const [spend, setSpend] = useState<SpendRow[]>(() => generateSampleSpend());
  const [moments, setMoments] = useState<Moment[]>(SAMPLE_MOMENTS);
  const [rules, setRules] = useState<Rules>(DEFAULT_RULES);
  const [fx, setFx] = useState<FxState>(FALLBACK_FX);
  const [source, setSource] = useState<'sample' | 'uploaded'>('sample');
  const [tab, setTab] = useState<Tab>('overview');
  const [market, setMarket] = useState<string>('Mexico');
  const [lang, setLang] = useState<Lang>('en');
  const [copied, setCopied] = useState(false);

  useEffect(() => { fetchLiveFx().then(setFx); }, []);

  const { res, error } = useMemo((): { res: EngineResult | null; error: string | null } => {
    try {
      return { res: runEngine({ plan, spend, moments, rules, fx }), error: null };
    } catch (e) {
      return { res: null, error: (e as Error).message };
    }
  }, [plan, spend, moments, rules, fx]);

  const alerts = res?.alerts ?? [];
  const act = alerts.filter((a) => a.severity === 'red').length;
  const update = res ? dailyUpdate(res, moments, lang) : '';
  const monthName = res ? parseDate(`${res.month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';

  const pick = (m: string) => { setMarket(m); setTab('markets'); };

  return (
    <div className="min-h-screen">
      <header className="border-b border-pit-line">
        <div className="max-w-[1320px] mx-auto px-5 lg:px-8 pt-6 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-end gap-4">
            <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden>
              <rect x="2" y="2" width="30" height="30" rx="3" fill="none" stroke="#95D600" strokeWidth="2.5" />
              <path d="M9 24 L15 10 M17 24 L23 10" stroke="#95D600" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <div>
              <h1 className="font-display font-bold text-[40px] leading-[0.85] tracking-wide">Pit Wall</h1>
              <p className="text-pit-mute text-[14px] mt-1">Paid media pacing for Latin America</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-pit-mute">
            <span>{source === 'sample' ? 'Sample month, made-up numbers' : 'Your data'}</span>
            <span title={fx.asOf}>{fx.source === 'live' ? 'Live exchange rates' : 'Offline exchange rates (approximate)'}</span>
            {res && <span className="text-pit-text">Data through {prettyDate(res.asOf)}</span>}
          </div>
        </div>
        <nav className="max-w-[1320px] mx-auto px-5 lg:px-8 mt-5 flex gap-6 overflow-x-auto" aria-label="Sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`pb-3 text-[15px] whitespace-nowrap border-b-2 -mb-px ${tab === t.id ? 'border-volt text-pit-text font-semibold' : 'border-transparent text-pit-mute hover:text-pit-text'}`}
            >
              {t.label}
              {t.id === 'overview' && act > 0 && <span className="ml-2 num text-[14px] text-flag-red">{act}</span>}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-[1320px] mx-auto px-5 lg:px-8 py-7 space-y-5">
        {error && <p className="text-flag-red">Can't run the numbers: {error} Load a media plan in Data.</p>}

        {res && tab === 'overview' && (
          <>
            <Panel>
              <div className="px-5 pt-5 flex flex-wrap items-end justify-between gap-6">
                <div>
                  <h2 className="font-display font-semibold text-[34px] leading-none tracking-wide">{monthName}</h2>
                  <p className="text-pit-mute text-[14px] mt-1">Day {res.elapsedDays} of {res.daysInMonth}, all markets in USD</p>
                </div>
                <dl className="flex flex-wrap gap-x-10 gap-y-3">
                  <div>
                    <dt className="text-[13px] text-pit-mute">Spent vs plan to date</dt>
                    <dd className="num text-[30px] leading-tight">{usd(res.totals.actualUSD)} <span className="text-pit-mute text-[20px]">/ {usd(res.totals.expectedUSD)}</span></dd>
                  </div>
                  <div>
                    <dt className="text-[13px] text-pit-mute">Month-end, projected</dt>
                    <dd className="num text-[30px] leading-tight">{pct(res.totals.projectedUSD / res.totals.budgetUSD)} <span className="text-pit-mute text-[20px]">of {usd(res.totals.budgetUSD)}</span></dd>
                  </div>
                  <div>
                    <dt className="text-[13px] text-pit-mute">Lines on pace</dt>
                    <dd className="num text-[30px] leading-tight">{res.rows.filter((r) => r.status === 'green').length} <span className="text-pit-mute text-[20px]">of {res.rows.length}</span></dd>
                  </div>
                </dl>
              </div>
              <div className="px-5 pb-5 pt-2">
                <MonthTrack res={res} moments={moments} fx={fx} />
              </div>
            </Panel>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] items-start">
              <Panel title="Every line, every market" note="Bar = projected month-end. Tick = 100% of budget.">
                <RaceBoard res={res} alerts={alerts} onPick={pick} />
              </Panel>
              <Panel title="Box, box" note="What to fix today, biggest first">
                <Alerts alerts={alerts} />
              </Panel>
            </div>
          </>
        )}

        {res && tab === 'markets' && <MarketView res={res} alerts={alerts} spend={spend} market={market} setMarket={setMarket} />}

        {res && tab === 'update' && (
          <Panel title="Daily update" note="Built from the same numbers. Nothing is written by AI.">
            <div className="p-5">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                {(['en', 'es', 'pt'] as Lang[]).map((l) => (
                  <button key={l} onClick={() => setLang(l)} className={`px-3 py-1 rounded-full text-[13px] border ${lang === l ? 'bg-volt text-black border-volt font-semibold' : 'border-pit-line'}`}>
                    {{ en: 'English', es: 'Español', pt: 'Português' }[l]}
                  </button>
                ))}
                <button
                  onClick={() => { navigator.clipboard.writeText(update); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                  className="ml-auto px-3 py-1 rounded border border-pit-line text-[13px] hover:border-pit-mute"
                >
                  {copied ? 'Copied' : 'Copy text'}
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[15px] leading-relaxed bg-pit-raised border border-pit-line rounded p-5 max-w-[78ch]">{update}</pre>
            </div>
          </Panel>
        )}

        {tab === 'rules' && (
          <div className="grid gap-5 xl:grid-cols-2 items-start">
            <RulesPanel rules={rules} setRules={setRules} />
            <MomentsPanel moments={moments} setMoments={setMoments} />
          </div>
        )}

        {tab === 'data' && (
          <DataPanel
            source={source}
            plan={plan}
            spend={spend}
            onPlan={(r) => { setPlan(r); setSource('uploaded'); }}
            onSpend={(r) => { setSpend(r); setSource('uploaded'); }}
            onSample={() => { setPlan(SAMPLE_PLAN); setSpend(generateSampleSpend()); setMoments(SAMPLE_MOMENTS); setSource('sample'); }}
          />
        )}
      </main>

      <footer className="max-w-[1320px] mx-auto px-5 lg:px-8 py-8 text-[13px] text-pit-mute">
        Pacing and alerts are rules and math you can read in Rules. Data stays in your browser. Built by Tarun Mishra.
      </footer>
    </div>
  );
}
