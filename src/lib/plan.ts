import { addDays, between, monthDays } from './dates';
import type { Moment } from './types';

export function momentApplies(m: Moment, market: string): boolean {
  return m.markets.includes('ALL') || m.markets.includes(market);
}

/** The window in which a moment changes the plan: ramp start through event end. */
export function momentWindow(m: Moment): { from: string; to: string } {
  return { from: addDays(m.start, -m.rampDays), to: m.end };
}

/** Daily weight for a market: 1 by default, multiplied by every moment active that day. */
export function dayWeight(date: string, market: string, moments: Moment[]): number {
  let w = 1;
  for (const m of moments) {
    if (!momentApplies(m, market)) continue;
    const { from, to } = momentWindow(m);
    if (between(date, from, to)) w *= m.weight;
  }
  return w;
}

/**
 * Spread a monthly budget across days according to the moment weights.
 * The daily plan always sums back to the budget exactly.
 */
export function dailyPlan(budget: number, month: string, market: string, moments: Moment[]) {
  const days = monthDays(month);
  const weights = days.map((d) => dayWeight(d, market, moments));
  const total = weights.reduce((a, b) => a + b, 0);
  return days.map((date, i) => ({ date, weight: weights[i], planned: (budget * weights[i]) / total }));
}

/** Is this date inside a clutter window (expected CPM inflation) for the market? */
export function inClutter(date: string, market: string, moments: Moment[]): Moment | null {
  for (const m of moments) {
    if (!m.clutter || !momentApplies(m, market)) continue;
    const { from, to } = momentWindow(m);
    if (between(date, from, to)) return m;
  }
  return null;
}
