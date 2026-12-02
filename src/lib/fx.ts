// Units of local currency per 1 USD.
// Fallback values are approximate and only used when the live rate can't be fetched.
export const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  MXN: 18.5,
  BRL: 5.4,
  COP: 4000,
  CLP: 940,
};

export interface FxState {
  rates: Record<string, number>;
  source: 'live' | 'fallback';
  asOf?: string;
}

export const FALLBACK_FX: FxState = { rates: FALLBACK_RATES, source: 'fallback' };

export function toUSD(amount: number, currency: string, fx: FxState): number {
  const r = fx.rates[currency] ?? FALLBACK_RATES[currency];
  return r ? amount / r : amount;
}

/** Free, keyless endpoint that covers MXN, BRL, COP and CLP. */
export async function fetchLiveFx(): Promise<FxState> {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD');
    if (!res.ok) throw new Error(String(res.status));
    const j = await res.json();
    if (j.result !== 'success') throw new Error('bad response');
    const rates: Record<string, number> = { USD: 1 };
    for (const c of Object.keys(FALLBACK_RATES)) if (j.rates?.[c]) rates[c] = j.rates[c];
    return { rates: { ...FALLBACK_RATES, ...rates }, source: 'live', asOf: j.time_last_update_utc };
  } catch {
    return FALLBACK_FX;
  }
}
