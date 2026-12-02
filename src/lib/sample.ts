import { monthDays } from './dates';
import { dailyPlan } from './plan';
import { SAMPLE_MOMENTS } from './moments';
import type { PlanRow, SpendRow } from './types';

// Deterministic PRNG so the sample (and the tests) are identical on every run.
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SAMPLE_MONTH = '2026-11';
export const SAMPLE_AS_OF = '2026-11-19';

// Monthly budgets sized at roughly $10K-$35K USD per line.
export const SAMPLE_PLAN: PlanRow[] = [
  { market: 'Mexico', platform: 'Meta', month: SAMPLE_MONTH, currency: 'MXN', budget: 650_000 },
  { market: 'Mexico', platform: 'TikTok', month: SAMPLE_MONTH, currency: 'MXN', budget: 520_000 },
  { market: 'Mexico', platform: 'YouTube', month: SAMPLE_MONTH, currency: 'MXN', budget: 370_000 },
  { market: 'Mexico', platform: 'Snapchat', month: SAMPLE_MONTH, currency: 'MXN', budget: 185_000 },
  { market: 'Brazil', platform: 'Meta', month: SAMPLE_MONTH, currency: 'BRL', budget: 175_000 },
  { market: 'Brazil', platform: 'TikTok', month: SAMPLE_MONTH, currency: 'BRL', budget: 140_000 },
  { market: 'Brazil', platform: 'YouTube', month: SAMPLE_MONTH, currency: 'BRL', budget: 97_000 },
  { market: 'Brazil', platform: 'Twitch', month: SAMPLE_MONTH, currency: 'BRL', budget: 54_000 },
  { market: 'Colombia', platform: 'Meta', month: SAMPLE_MONTH, currency: 'COP', budget: 88_000_000 },
  { market: 'Colombia', platform: 'TikTok', month: SAMPLE_MONTH, currency: 'COP', budget: 64_000_000 },
  { market: 'Colombia', platform: 'YouTube', month: SAMPLE_MONTH, currency: 'COP', budget: 48_000_000 },
  { market: 'Chile', platform: 'Meta', month: SAMPLE_MONTH, currency: 'CLP', budget: 17_000_000 },
  { market: 'Chile', platform: 'TikTok', month: SAMPLE_MONTH, currency: 'CLP', budget: 13_000_000 },
  { market: 'Chile', platform: 'YouTube', month: SAMPLE_MONTH, currency: 'CLP', budget: 9_400_000 },
];

// Baseline CPM (local currency) and CTR by platform, plus a per-market CPM scale.
const PLATFORM = {
  Meta: { cpmUsd: 2.2, ctr: 0.011, freq: 1.35 },
  TikTok: { cpmUsd: 1.8, ctr: 0.014, freq: 1.4 },
  YouTube: { cpmUsd: 3.0, ctr: 0.006, freq: 1.3 },
  Snapchat: { cpmUsd: 1.5, ctr: 0.008, freq: 1.5 },
  Twitch: { cpmUsd: 4.0, ctr: 0.005, freq: 1.6 },
} as const;
const FX: Record<string, number> = { MXN: 18.5, BRL: 5.4, COP: 4000, CLP: 940 };
const CODE: Record<string, string> = { Mexico: 'MX', Brazil: 'BR', Colombia: 'CO', Chile: 'CL' };
const PCODE: Record<string, string> = { Meta: 'META', TikTok: 'TT', YouTube: 'YT', Snapchat: 'SC', Twitch: 'TW' };

const ADS: Record<string, { name: string; share: number }[]> = {
  Meta: [{ name: 'Reel_RaceDay', share: 0.5 }, { name: 'Story_Ultra', share: 0.3 }, { name: 'Feed_Static', share: 0.2 }],
  TikTok: [{ name: 'GrauHook_v1', share: 0.45 }, { name: 'CreatorDuet', share: 0.35 }, { name: 'Spark_Athlete', share: 0.2 }],
  YouTube: [{ name: 'Bumper6s', share: 0.4 }, { name: 'Skippable15s', share: 0.6 }],
  Snapchat: [{ name: 'Lens_Ultra', share: 0.6 }, { name: 'Story_Ad', share: 0.4 }],
  Twitch: [{ name: 'Preroll_Gaming', share: 1 }],
};

/** The problems planted in the sample. The test suite checks Pit Wall finds exactly these. */
export const PLANTED = [
  { type: 'underspend', market: 'Brazil', platform: 'Meta', story: 'Delivery fell to ~62% of plan from Nov 10 (audience too narrow after a targeting change).' },
  { type: 'overspend', market: 'Mexico', platform: 'TikTok', story: "Daily budget wasn't lowered for the Buen Fin hold and kept running ~45% hot from Nov 14." },
  { type: 'stall', market: 'Colombia', platform: 'YouTube', story: 'Ads disapproved on Nov 18; spend collapsed.' },
  { type: 'fatigue', market: 'Brazil', platform: 'TikTok', ad: 'BR_TT_GrauHook_v1', story: 'Same hook running for weeks: frequency climbs, CTR slides.' },
  { type: 'cpm', market: 'Chile', platform: 'Meta', story: 'A competitor launch pushes CPMs up 50% from Nov 17.' },
  { type: 'missing', market: 'Mexico', platform: 'Snapchat', story: "Nov 19 export didn't arrive." },
] as const;

export function generateSampleSpend(): SpendRow[] {
  const rnd = mulberry32(20261119);
  const noise = (amp: number) => 1 + (rnd() * 2 - 1) * amp;
  const out: SpendRow[] = [];
  const days = monthDays(SAMPLE_MONTH).filter((d) => d <= SAMPLE_AS_OF);

  for (const p of SAMPLE_PLAN) {
    const plan = dailyPlan(p.budget, SAMPLE_MONTH, p.market, SAMPLE_MOMENTS);
    const pf = PLATFORM[p.platform as keyof typeof PLATFORM];
    const baseCpm = pf.cpmUsd * FX[p.currency];
    const campaign = `${CODE[p.market]}_${PCODE[p.platform]}_Nov26_Always-On`;

    for (const day of days) {
      const dn = Number(day.slice(-2));
      if (p.market === 'Mexico' && p.platform === 'Snapchat' && day === SAMPLE_AS_OF) continue; // missing export

      let spendMult = noise(0.07);
      let cpmMult = noise(0.08);
      const planned = plan.find((d) => d.date === day)!.planned;

      if (p.market === 'Brazil' && p.platform === 'Meta' && dn >= 10) spendMult *= 0.62;
      if (p.market === 'Mexico' && p.platform === 'TikTok' && dn >= 14) spendMult *= 1.45;
      if (p.market === 'Colombia' && p.platform === 'YouTube' && dn === 18) spendMult *= 0.25;
      if (p.market === 'Colombia' && p.platform === 'YouTube' && dn === 19) spendMult *= 0.03;
      if (p.market === 'Chile' && p.platform === 'Meta' && dn >= 17) cpmMult *= 1.5;
      // Expected clutter: Buen Fin pushes Mexico YouTube CPMs up. Should be explained, not alarmed.
      if (p.market === 'Mexico' && p.platform === 'YouTube' && dn >= 13 && dn <= 18) cpmMult *= 1.6;

      const rowSpend = planned * spendMult;
      for (const ad of ADS[p.platform]) {
        const adName = `${CODE[p.market]}_${PCODE[p.platform]}_${ad.name}`;
        const spend = rowSpend * ad.share * noise(0.03);
        const impressions = Math.round((spend / (baseCpm * cpmMult)) * 1000);
        let ctr = pf.ctr * noise(0.08);
        let freq = pf.freq * noise(0.05);
        if (adName === 'BR_TT_GrauHook_v1') {
          const ctrCurve: Record<number, number> = { 15: 0.92, 16: 0.85, 17: 0.72, 18: 0.64, 19: 0.58 };
          const freqCurve: Record<number, number> = { 15: 1.7, 16: 1.9, 17: 2.2, 18: 2.4, 19: 2.6 };
          if (ctrCurve[dn]) { ctr = pf.ctr * ctrCurve[dn]; freq = freqCurve[dn]; }
        }
        out.push({
          date: day,
          market: p.market,
          platform: p.platform,
          campaign,
          ad: adName,
          currency: p.currency,
          spend: Math.round(spend * 100) / 100,
          impressions,
          clicks: Math.round(impressions * ctr),
          reach: Math.max(1, Math.round(impressions / freq)),
        });
      }
    }
  }
  return out;
}
