// All dates are handled as YYYY-MM-DD strings in UTC to avoid timezone drift.

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmtDate(d);
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthDays(month: string): string[] {
  const n = daysInMonth(month);
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

export function between(s: string, start: string, end: string): boolean {
  return s >= start && s <= end;
}

export function prettyDate(s: string, locale = 'en-US'): string {
  return parseDate(s).toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
