import { addDays, monthDays, prettyDate } from './dates';
import { money, pct, signedPct, usd, num } from './format';
import { FxState, toUSD } from './fx';
import { dailyPlan, inClutter } from './plan';
import { mean, proportionDropPValue, sum } from './stats';
import type { Alert, DayPoint, EngineResult, Moment, PlanRow, RowPacing, Rules, SpendRow, Status } from './types';

const key = (market: string, platform: string) => `${market}|${platform}`;
const SEV_ORDER = { red: 0, amber: 1, info: 2 } as const;

interface Input {
  plan: PlanRow[];
  spend: SpendRow[];
  moments: Moment[];
  rules: Rules;
  fx: FxState;
  month?: string;
  asOf?: string; // defaults to the latest date in the spend data
}

export function runEngine({ plan, spend, moments, rules, fx, month, asOf }: Input): EngineResult {
  const m = month ?? plan[0]?.month;
  if (!m) throw new Error('Media plan is empty.');
  const monthPlan = plan.filter((p) => p.month === m);
  const monthSpend = spend.filter((s) => s.date.startsWith(m));
  const dataEnd = asOf ?? monthSpend.reduce((mx, s) => (s.date > mx ? s.date : mx), `${m}-01`);
  const days = monthDays(m);
  const elapsed = days.filter((d) => d <= dataEnd).length;

  // Group spend by row and by ad
  const byRow = new Map<string, SpendRow[]>();
  for (const s of monthSpend) {
    if (s.date > dataEnd) continue;
    const k = key(s.market, s.platform);
    if (!byRow.has(k)) byRow.set(k, []);
    byRow.get(k)!.push(s);
  }

  const rows: RowPacing[] = [];
  const alerts: Alert[] = [];

  for (const p of monthPlan) {
    const k = key(p.market, p.platform);
    const rowSpend = byRow.get(k) ?? [];
    const lastDataDate = rowSpend.reduce<string | null>((mx, s) => (!mx || s.date > mx ? s.date : mx), null);
    // Pace each row only through its own last data date, so a late export doesn't look like zero spend.
    const rowEnd = lastDataDate && lastDataDate < dataEnd ? lastDataDate : dataEnd;

    const planDays = dailyPlan(p.budget, m, p.market, moments);
    const actualByDay = new Map<string, number>();
    for (const s of rowSpend) actualByDay.set(s.date, (actualByDay.get(s.date) ?? 0) + s.spend);

    let cumP = 0, cumA = 0;
    const dayPoints: DayPoint[] = planDays.map((d, i) => {
      cumP += d.planned;
      const has = d.date <= rowEnd && lastDataDate !== null;
      const a = has ? actualByDay.get(d.date) ?? 0 : null;
      if (a !== null) cumA += a;
      return {
        date: d.date,
        weight: d.weight,
        planned: d.planned,
        actual: a,
        cumPlanned: cumP,
        cumFlat: (p.budget * (i + 1)) / days.length,
        cumActual: a !== null ? cumA : null,
      };
    });

    const toDate = dayPoints.filter((d) => d.date <= rowEnd);
    const actual = sum(toDate.map((d) => d.actual ?? 0));
    const expected = sum(toDate.map((d) => d.planned));
    const flatExpected = (p.budget * toDate.length) / days.length;
    const remaining = dayPoints.filter((d) => d.date > rowEnd);
    const remainingPlanned = sum(remaining.map((d) => d.planned));

    const recent = toDate.slice(-rules.runRateDays);
    const recentPlanned = sum(recent.map((d) => d.planned));
    const recentActual = sum(recent.map((d) => d.actual ?? 0));
    const runRate = recentPlanned > 0 ? Math.min(3, recentActual / recentPlanned) : 1;
    const projected = actual + remainingPlanned * runRate;
    const projectedRatio = p.budget > 0 ? projected / p.budget : 1;

    // Tomorrow's budget that lands the month on plan, respecting the moment curve.
    const remainingWeight = sum(remaining.map((d) => d.weight));
    const recommendedDaily =
      remaining.length > 0 && remainingWeight > 0 ? (Math.max(0, p.budget - actual) * remaining[0].weight) / remainingWeight : null;

    const dev = Math.abs(projectedRatio - 1);
    let status: Status = dev <= rules.greenTolerance ? 'green' : dev <= rules.amberTolerance ? 'amber' : 'red';
    if (toDate.length < 3 && status === 'red') status = 'amber';
    if (!lastDataDate) status = 'nodata';

    const row: RowPacing = {
      key: k,
      market: p.market,
      platform: p.platform,
      currency: p.currency,
      budget: p.budget,
      actual,
      expected,
      flatExpected,
      projected,
      projectedRatio,
      paceRatio: expected > 0 ? actual / expected : 1,
      flatPaceRatio: flatExpected > 0 ? actual / flatExpected : 1,
      runRate,
      avgDailyRecent: recent.length ? recentActual / recent.length : 0,
      recommendedDaily,
      status,
      lastDataDate,
      days: dayPoints,
      ads: [...new Set(rowSpend.map((s) => s.ad))],
    };
    rows.push(row);

    const label = `${p.market} ${p.platform}`;
    const cur = p.currency;

    // --- Missing data -------------------------------------------------------
    if (!lastDataDate) {
      alerts.push({
        id: `missing:${k}`,
        type: 'missing',
        severity: 'amber',
        market: p.market,
        platform: p.platform,
        title: `${label}: no delivery data this month`,
        why: `The plan has ${money(p.budget, cur)} for ${p.platform} in ${p.market}, but the upload has no rows for it.`,
        action: 'Check the export includes this account, or confirm the campaign was never launched.',
        impactUSD: toUSD(expected, cur, { ...fx }),
        metrics: {},
      });
      continue;
    }
    const missingToday = lastDataDate < dataEnd;
    if (missingToday) {
      const gapDays = days.filter((d) => d > lastDataDate && d <= dataEnd);
      alerts.push({
        id: `missing:${k}`,
        type: 'missing',
        severity: 'amber',
        market: p.market,
        platform: p.platform,
        title: `${label}: no data for ${prettyDate(dataEnd)}`,
        why: `Last row is ${prettyDate(lastDataDate)}. Every other account reported through ${prettyDate(dataEnd)}. Pacing for this row stops at ${prettyDate(lastDataDate)} so a missing file isn't mistaken for zero spend.`,
        action: 'Re-pull the export. If the data is really zero, treat it as a stall and check the campaign.',
        impactUSD: toUSD(sum(planDays.filter((d) => gapDays.includes(d.date)).map((d) => d.planned)), cur, fx),
        metrics: { lastDataDate },
      });
    }

    // --- Stall --------------------------------------------------------------
    let stalled = false;
    if (!missingToday && toDate.length >= 8) {
      const last = toDate[toDate.length - 1];
      const prior = toDate.slice(-8, -1).map((d) => d.actual ?? 0);
      const priorAvg = mean(prior);
      if (last.planned > 0 && priorAvg > 0 && (last.actual ?? 0) < rules.stallRatio * priorAvg) {
        stalled = true;
        row.status = 'red';
        const next3 = sum(remaining.slice(0, 3).map((d) => d.planned));
        alerts.push({
          id: `stall:${k}`,
          type: 'stall',
          severity: 'red',
          market: p.market,
          platform: p.platform,
          title: `${label}: delivery stalled`,
          why: `Spent ${money(last.actual ?? 0, cur)} on ${prettyDate(last.date)} vs about ${money(priorAvg, cur)}/day the week before (${signedPct((last.actual ?? 0) / priorAvg - 1)}).`,
          action: 'Check for rejected ads, billing or payment holds, ended ad sets, or a paused campaign. Fix today.',
          impactUSD: toUSD(next3, cur, fx),
          metrics: { yesterday: last.actual ?? 0, priorAvg },
        });
      }
    }

    // --- Under / overspend ---------------------------------------------------
    if (toDate.length >= 3 && !stalled && dev > rules.greenTolerance) {
      const under = projectedRatio < 1;
      const sev = dev > rules.amberTolerance ? 'red' : 'amber';
      const gap = Math.abs(p.budget - projected);
      alerts.push({
        id: `${under ? 'underspend' : 'overspend'}:${k}`,
        type: under ? 'underspend' : 'overspend',
        severity: sev,
        market: p.market,
        platform: p.platform,
        title: `${label}: heading ${pct(dev)} ${under ? 'under' : 'over'} budget`,
        why: `Spent ${money(actual, cur)} vs ${money(expected, cur)} planned to date (${pct(row.paceRatio)} of plan). The last ${recent.length} days ran at ${pct(runRate)} of plan, so the month ends near ${money(projected, cur)} of ${money(p.budget, cur)}.`,
        action:
          recommendedDaily !== null
            ? `${under ? 'Raise' : 'Lower'} tomorrow's budget to about ${money(recommendedDaily, cur)} (recent average ${money(row.avgDailyRecent, cur)}/day).${under ? ' If budget is not the limit, check audience size, bid caps and ad approvals.' : ' Platform caps protect the platform setting, not the plan, so this needs a manual fix.'}`
            : 'Month is over: note the variance for the next plan.',
        impactUSD: toUSD(gap, cur, fx),
        metrics: { projectedRatio, runRate },
      });
    }

    // --- CPM spike -------------------------------------------------------------
    if (!missingToday) {
      const imps = new Map<string, number>();
      for (const s of rowSpend) imps.set(s.date, (imps.get(s.date) ?? 0) + s.impressions);
      const recentDays = toDate.slice(-rules.cpmRecentDays).map((d) => d.date);
      const baseDays = toDate
        .slice(-(rules.cpmRecentDays + rules.cpmBaselineDays), -rules.cpmRecentDays)
        .map((d) => d.date)
        .filter((d) => !inClutter(d, p.market, moments)); // baseline = normal days only
      const cpm = (ds: string[]) => {
        const sp = sum(ds.map((d) => actualByDay.get(d) ?? 0));
        const im = sum(ds.map((d) => imps.get(d) ?? 0));
        return { cpm: im > 0 ? (sp / im) * 1000 : 0, imps: im, spend: sp };
      };
      const r = cpm(recentDays), b = cpm(baseDays);
      if (baseDays.length >= 5 && b.cpm > 0 && r.imps >= rules.cpmMinImpressions && r.cpm / b.cpm - 1 >= rules.cpmRise) {
        const clutter = recentDays.map((d) => inClutter(d, p.market, moments)).find(Boolean) ?? null;
        const excess = ((r.cpm - b.cpm) * r.imps) / 1000;
        alerts.push({
          id: `cpm:${k}`,
          type: 'cpm',
          severity: clutter ? 'info' : 'amber',
          market: p.market,
          platform: p.platform,
          title: clutter ? `${label}: CPMs up during ${clutter.name} (expected)` : `${label}: CPM spike`,
          why: `CPM over the last ${recentDays.length} days is ${money(r.cpm, cur)} vs ${money(b.cpm, cur)} on normal days before (${signedPct(r.cpm / b.cpm - 1)}).`,
          action: clutter
            ? `${clutter.name} is marked as a clutter moment in the plan, so this is expected. No action unless it continues after the event.`
            : 'Check for new competition or a narrower audience. Consider shifting spend to cheaper placements or platforms in this market until CPMs settle.',
          impactUSD: toUSD(excess, cur, fx),
          metrics: { recentCpm: r.cpm, baseCpm: b.cpm },
        });
      }
    }

    // --- Creative fatigue (ad level) -----------------------------------------
    if (!missingToday) {
      for (const ad of row.ads) {
        const adRows = rowSpend.filter((s) => s.ad === ad);
        const byDay = new Map(adRows.map((s) => [s.date, s]));
        const recentDays = toDate.slice(-rules.fatigueRecentDays).map((d) => d.date);
        const baseDays = toDate
          .slice(-(rules.fatigueRecentDays + rules.fatigueBaselineDays), -rules.fatigueRecentDays)
          .map((d) => d.date);
        const agg = (ds: string[]) => {
          const rs = ds.map((d) => byDay.get(d)).filter(Boolean) as SpendRow[];
          const im = sum(rs.map((r) => r.impressions));
          const cl = sum(rs.map((r) => r.clicks));
          const freq = mean(rs.filter((r) => r.reach > 0).map((r) => r.impressions / r.reach));
          return { im, cl, ctr: im > 0 ? cl / im : 0, freq, spend: sum(rs.map((r) => r.spend)), n: rs.length };
        };
        const r = agg(recentDays), b = agg(baseDays);
        if (r.n < rules.fatigueRecentDays || b.n < rules.fatigueBaselineDays - 1) continue;
        if (r.im < rules.fatigueMinImpressions || b.im < rules.fatigueMinImpressions || b.ctr === 0 || b.freq === 0) continue;
        const ctrDrop = 1 - r.ctr / b.ctr;
        const freqRise = r.freq / b.freq - 1;
        const pValue = proportionDropPValue(b.cl, b.im, r.cl, r.im);
        if (ctrDrop >= rules.fatigueCtrDrop && freqRise >= rules.fatigueFreqRise && pValue < rules.fatiguePValue) {
          alerts.push({
            id: `fatigue:${k}:${ad}`,
            type: 'fatigue',
            severity: ctrDrop >= 0.35 ? 'red' : 'amber',
            market: p.market,
            platform: p.platform,
            ad,
            title: `${label}: "${ad}" is wearing out`,
            why: `CTR fell from ${pct(b.ctr, 2)} to ${pct(r.ctr, 2)} (${signedPct(-ctrDrop)}) while frequency rose from ${b.freq.toFixed(1)} to ${r.freq.toFixed(1)} (${signedPct(freqRise)}). Based on ${num(r.im + b.im)} impressions, so it's not noise (p ${pValue < 0.001 ? '< 0.001' : '= ' + pValue.toFixed(3)}).`,
            action: 'Swap in a fresh version (new hook in the first 2 seconds) or widen the audience. Keep it live until the new one is approved.',
            impactUSD: toUSD(r.spend, cur, fx),
            metrics: { ctrDrop, freqRise, pValue, recentCtr: r.ctr, baseCtr: b.ctr, recentFreq: r.freq, baseFreq: b.freq },
          });
        }
      }
    }
  }

  alerts.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || b.impactUSD - a.impactUSD);

  const totals = rows.reduce(
    (t, r) => ({
      budgetUSD: t.budgetUSD + toUSD(r.budget, r.currency, fx),
      actualUSD: t.actualUSD + toUSD(r.actual, r.currency, fx),
      expectedUSD: t.expectedUSD + toUSD(r.expected, r.currency, fx),
      projectedUSD: t.projectedUSD + toUSD(r.projected, r.currency, fx),
    }),
    { budgetUSD: 0, actualUSD: 0, expectedUSD: 0, projectedUSD: 0 },
  );

  return { month: m, asOf: dataEnd, daysInMonth: days.length, elapsedDays: elapsed, rows, alerts, totals };
}

export { usd, addDays };
