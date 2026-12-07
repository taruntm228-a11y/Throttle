import { describe, expect, it } from 'vitest';
import { runEngine } from './engine';
import { FALLBACK_FX } from './fx';
import { SAMPLE_MOMENTS } from './moments';
import { dailyPlan } from './plan';
import { parsePlan, parseSpend, toCsv } from './parse';
import { PLANTED, SAMPLE_PLAN, generateSampleSpend } from './sample';
import { proportionDropPValue } from './stats';
import { DEFAULT_RULES } from './types';

const run = (spend = generateSampleSpend(), moments = SAMPLE_MOMENTS) =>
  runEngine({ plan: SAMPLE_PLAN, spend, moments, rules: DEFAULT_RULES, fx: FALLBACK_FX });

describe('daily plan', () => {
  it('always sums back to the monthly budget', () => {
    for (const p of SAMPLE_PLAN) {
      const total = dailyPlan(p.budget, p.month, p.market, SAMPLE_MOMENTS).reduce((a, d) => a + d.planned, 0);
      expect(total).toBeCloseTo(p.budget, 4);
    }
  });

  it('spends more during a push moment and less during a hold', () => {
    const br = dailyPlan(30000, '2026-11', 'Brazil', SAMPLE_MOMENTS);
    const day = (d: string) => br.find((x) => x.date === d)!.planned;
    expect(day('2026-11-07')).toBeCloseTo(day('2026-11-15') * 2, 6); // GP ramp = 2x
    expect(day('2026-11-25')).toBeCloseTo(day('2026-11-15') * 0.8, 6); // Black Friday hold
  });
});

describe('planted problems in the sample month', () => {
  const res = run();
  const actionable = res.alerts.filter((a) => a.severity !== 'info');

  for (const p of PLANTED) {
    it(`catches ${p.type} on ${p.market} ${p.platform}`, () => {
      const hit = actionable.find(
        (a) => a.type === p.type && a.market === p.market && a.platform === p.platform && (!('ad' in p) || a.ad === p.ad),
      );
      expect(hit, JSON.stringify(actionable.map((a) => a.id))).toBeTruthy();
    });
  }

  it('raises no false alarms: every actionable alert is a planted problem', () => {
    const planted = new Set(PLANTED.map((p) => `${p.type}|${p.market}|${p.platform}`));
    const extra = actionable.filter((a) => !planted.has(`${a.type}|${a.market}|${a.platform}`));
    expect(extra.map((a) => a.id)).toEqual([]);
  });

  it('explains the Buen Fin CPM rise instead of alarming on it', () => {
    const mx = res.alerts.find((a) => a.type === 'cpm' && a.market === 'Mexico' && a.platform === 'YouTube');
    expect(mx?.severity).toBe('info');
  });

  it('does not treat a missing export as zero spend', () => {
    const snap = res.rows.find((r) => r.market === 'Mexico' && r.platform === 'Snapchat')!;
    expect(snap.lastDataDate).toBe('2026-11-18');
    expect(res.alerts.find((a) => a.type === 'stall' && a.platform === 'Snapchat')).toBeUndefined();
  });

  it('keeps Brazil YouTube green even though straight-line pacing says it is running hot', () => {
    const yt = res.rows.find((r) => r.market === 'Brazil' && r.platform === 'YouTube')!;
    expect(yt.status).toBe('green');
    expect(yt.flatPaceRatio).toBeGreaterThan(1.1); // a flat pacing tool would have flagged this
  });

  it('ranks alerts red first, then by dollars at stake', () => {
    const order = { red: 0, amber: 1, info: 2 };
    for (let i = 1; i < res.alerts.length; i++) {
      const a = res.alerts[i - 1], b = res.alerts[i];
      expect(order[a.severity] < order[b.severity] || (order[a.severity] === order[b.severity] && a.impactUSD >= b.impactUSD)).toBe(true);
    }
  });

  it('recommends a daily budget that would land the month exactly on plan', () => {
    const row = res.rows.find((r) => r.market === 'Mexico' && r.platform === 'TikTok')!;
    const remaining = row.days.filter((d) => d.date > res.asOf);
    const wsum = remaining.reduce((a, d) => a + d.weight, 0);
    const landed = row.actual + remaining.reduce((a, d) => a + ((row.budget - row.actual) * d.weight) / wsum, 0);
    expect(landed).toBeCloseTo(row.budget, 4);
    expect(row.recommendedDaily!).toBeLessThan(row.avgDailyRecent);
  });
});

describe('guards', () => {
  it('needs statistical significance before calling fatigue', () => {
    // 40% CTR drop on tiny volume is noise, not fatigue
    expect(proportionDropPValue(10, 1000, 6, 1000)).toBeGreaterThan(0.01);
    expect(proportionDropPValue(1000, 100000, 600, 100000)).toBeLessThan(0.001);
  });

  it('clean data with no problems produces no actionable alerts', () => {
    const clean = generateSampleSpend().filter(
      (s) => !['Brazil|Meta', 'Mexico|TikTok', 'Colombia|YouTube', 'Brazil|TikTok', 'Chile|Meta', 'Mexico|Snapchat'].includes(`${s.market}|${s.platform}`),
    );
    const res = runEngine({
      plan: SAMPLE_PLAN.filter((p) => clean.some((s) => s.market === p.market && s.platform === p.platform)),
      spend: clean,
      moments: SAMPLE_MOMENTS,
      rules: DEFAULT_RULES,
      fx: FALLBACK_FX,
    });
    expect(res.alerts.filter((a) => a.severity !== 'info')).toEqual([]);
  });
});

describe('CSV round trip', () => {
  it('parses what it exports and rejects bad files with a clear message', () => {
    const spend = generateSampleSpend();
    expect(parseSpend(toCsv(spend)).rows.length).toBe(spend.length);
    expect(parsePlan(toCsv(SAMPLE_PLAN)).rows).toEqual(SAMPLE_PLAN);
    const bad = parseSpend('date,market,spend\n2026-11-01,Mexico,100');
    expect(bad.rows).toEqual([]);
    expect(bad.errors[0]).toMatch(/missing column/);
  });
});

describe('real-world plan files', () => {
  it('reads a plan with a title block, $ amounts, extra columns and a total row', () => {
    const csv = [
      'LATAM Always-On November 2026 Media Plan,,,,,',
      'Prepared by Tarun,,,,,',
      ',,,,,',
      'Market,Platform,Month,Currency,Budget,Objective',
      'Mexico,Meta,2026-11,USD,"$45,000",Awareness',
      'Brazil,TikTok,2026-11,USD,"$40,000",Reach',
      'Total,,,,"$85,000",',
    ].join('\n');
    const r = parsePlan(csv);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { market: 'Mexico', platform: 'Meta', month: '2026-11', currency: 'USD', budget: 45000 },
      { market: 'Brazil', platform: 'TikTok', month: '2026-11', currency: 'USD', budget: 40000 },
    ]);
  });
});

describe('several files', () => {
  it('combines market plans, replaces a re-uploaded file, and never double counts', async () => {
    const { addFile, mergePlans, mergeSpend } = await import('./files');
    const mx = SAMPLE_PLAN.filter((p) => p.market === 'Mexico');
    const br = SAMPLE_PLAN.filter((p) => p.market === 'Brazil');
    let files = addFile([], 'mexico.xlsx', mx);
    files = addFile(files, 'brazil.xlsx', br);
    expect(mergePlans(files).length).toBe(mx.length + br.length);
    files = addFile(files, 'mexico.xlsx', mx.slice(0, 2));
    expect(files.length).toBe(2);
    expect(mergePlans(files).length).toBe(2 + br.length);
    const spend = generateSampleSpend();
    expect(mergeSpend([{ id: 'a', name: 'a', rows: spend }, { id: 'b', name: 'b', rows: spend }]).length).toBe(spend.length);
    expect(mergePlans(files.filter((f) => f.name !== 'brazil.xlsx')).every((p) => p.market === 'Mexico')).toBe(true);
  });
});
