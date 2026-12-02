export type Currency = 'MXN' | 'BRL' | 'COP' | 'CLP' | 'USD' | string;

/** One line of the approved media plan: monthly budget for a market x platform. */
export interface PlanRow {
  market: string;
  platform: string;
  month: string; // YYYY-MM
  currency: Currency;
  budget: number; // local currency, whole month
}

/** One day of delivery for one ad, as exported from the platform. */
export interface SpendRow {
  date: string; // YYYY-MM-DD
  market: string;
  platform: string;
  campaign: string;
  ad: string;
  currency: Currency;
  spend: number;
  impressions: number;
  clicks: number;
  reach: number;
}

/**
 * A planned moment that changes how a budget should be spread across the month.
 * kind "push": spend more in the ramp window (e.g. a race weekend).
 * kind "hold": spend less (e.g. a retail sale where auctions get expensive).
 * clutter: CPMs are expected to rise, so CPM spikes in this window are expected.
 */
export interface Moment {
  id: string;
  name: string;
  markets: string[]; // ['ALL'] or list of market names
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD
  rampDays: number; // days before start that the weighting begins
  weight: number; // multiplier on daily plan inside the window
  kind: 'push' | 'hold';
  clutter: boolean;
  category: string;
  source: string;
}

export interface Rules {
  /** |projected/budget - 1| at or under this = green */
  greenTolerance: number;
  /** above greenTolerance and at or under this = amber; above = red */
  amberTolerance: number;
  /** days used to measure the recent run rate for projections */
  runRateDays: number;
  /** yesterday's spend below this share of the prior-7-day average = stall */
  stallRatio: number;
  /** fatigue: recent window days / baseline window days */
  fatigueRecentDays: number;
  fatigueBaselineDays: number;
  /** fatigue: CTR must drop at least this much (relative) */
  fatigueCtrDrop: number;
  /** fatigue: frequency must rise at least this much (relative) */
  fatigueFreqRise: number;
  /** fatigue: minimum impressions in each window */
  fatigueMinImpressions: number;
  /** fatigue: CTR drop must be significant at this p-value (one-sided) */
  fatiguePValue: number;
  /** CPM spike: recent window days / baseline window days */
  cpmRecentDays: number;
  cpmBaselineDays: number;
  /** CPM spike: recent CPM at least this much above baseline (relative) */
  cpmRise: number;
  cpmMinImpressions: number;
}

export const DEFAULT_RULES: Rules = {
  greenTolerance: 0.1,
  amberTolerance: 0.2,
  runRateDays: 5,
  stallRatio: 0.35,
  fatigueRecentDays: 3,
  fatigueBaselineDays: 7,
  fatigueCtrDrop: 0.2,
  fatigueFreqRise: 0.15,
  fatigueMinImpressions: 30000,
  fatiguePValue: 0.01,
  cpmRecentDays: 3,
  cpmBaselineDays: 14,
  cpmRise: 0.3,
  cpmMinImpressions: 50000,
};

export type Status = 'green' | 'amber' | 'red' | 'nodata';

export interface DayPoint {
  date: string;
  weight: number;
  planned: number;
  actual: number | null; // null = after the data date
  cumPlanned: number;
  cumFlat: number;
  cumActual: number | null;
}

export interface RowPacing {
  key: string;
  market: string;
  platform: string;
  currency: Currency;
  budget: number;
  actual: number;
  expected: number; // weighted plan to date
  flatExpected: number; // straight-line plan to date
  projected: number;
  projectedRatio: number; // projected / budget
  paceRatio: number; // actual / expected
  flatPaceRatio: number; // actual / flatExpected
  runRate: number; // recent actual / recent planned
  avgDailyRecent: number;
  recommendedDaily: number | null;
  status: Status;
  lastDataDate: string | null;
  days: DayPoint[];
  ads: string[];
}

export type AlertType = 'underspend' | 'overspend' | 'stall' | 'fatigue' | 'cpm' | 'missing';
export type Severity = 'red' | 'amber' | 'info';

export interface Alert {
  id: string;
  type: AlertType;
  severity: Severity;
  market: string;
  platform: string;
  ad?: string;
  title: string;
  why: string;
  action: string;
  impactUSD: number;
  metrics: Record<string, number | string>;
}

export interface EngineResult {
  month: string;
  asOf: string;
  daysInMonth: number;
  elapsedDays: number;
  rows: RowPacing[];
  alerts: Alert[];
  totals: { budgetUSD: number; actualUSD: number; expectedUSD: number; projectedUSD: number };
}
