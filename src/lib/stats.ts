// Standard normal CDF via the Abramowitz-Stegun erf approximation (error < 1.5e-7).
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
      Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/**
 * One-sided two-proportion z-test: is rate 2 (recent) significantly LOWER than rate 1 (baseline)?
 * Returns the p-value. Small p = the drop is unlikely to be noise.
 */
export function proportionDropPValue(clicks1: number, n1: number, clicks2: number, n2: number): number {
  if (n1 <= 0 || n2 <= 0) return 1;
  const p1 = clicks1 / n1;
  const p2 = clicks2 / n2;
  const pooled = (clicks1 + clicks2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  if (se === 0) return 1;
  const z = (p1 - p2) / se;
  return 1 - normCdf(z);
}

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
