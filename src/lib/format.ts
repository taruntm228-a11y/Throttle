const SYMBOL: Record<string, string> = { MXN: 'MX$', BRL: 'R$', COP: 'COL$', CLP: 'CLP$', USD: '$' };

export function money(n: number, currency: string): string {
  const sym = SYMBOL[currency] ?? `${currency} `;
  const abs = Math.abs(n);
  let s: string;
  if (abs >= 1e9) s = `${(n / 1e9).toFixed(2)}B`;
  else if (abs >= 1e6) s = `${(n / 1e6).toFixed(abs >= 1e8 ? 0 : 2)}M`;
  else if (abs >= 1e4) s = `${(n / 1e3).toFixed(0)}K`;
  else if (abs >= 1e3) s = `${(n / 1e3).toFixed(1)}K`;
  else if (abs < 100 && abs !== 0) s = n.toFixed(2);
  else s = n.toFixed(0);
  return `${sym}${s}`;
}

export function usd(n: number): string {
  return money(n, 'USD');
}

export function pct(r: number, digits = 0): string {
  return `${(r * 100).toFixed(digits)}%`;
}

export function signedPct(r: number, digits = 0): string {
  const v = Number((r * 100).toFixed(digits));
  if (v === 0) return `${(0).toFixed(digits)}%`;
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

export function num(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
  return n.toFixed(0);
}
