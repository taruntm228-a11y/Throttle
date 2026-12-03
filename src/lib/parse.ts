import Papa from 'papaparse';
import { z } from 'zod';
import type { PlanRow, SpendRow } from './types';

// Accepts 45000, "45,000" and "$45,000" so a plan exported from Excel or Sheets loads as-is.
const num = z.preprocess((v) => (typeof v === 'string' ? Number(v.replace(/[$,\s]/g, '')) : v), z.number().finite().nonnegative());
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');
const text = z.string().trim().min(1);

export const PlanSchema = z.object({
  market: text,
  platform: text,
  month: z.string().regex(/^\d{4}-\d{2}$/, 'month must be YYYY-MM'),
  currency: text,
  budget: num,
});

export const SpendSchema = z.object({
  date,
  market: text,
  platform: text,
  campaign: text,
  ad: text,
  currency: text,
  spend: num,
  impressions: num,
  clicks: num,
  reach: num,
});

export interface ParseResult<T> {
  rows: T[];
  errors: string[];
}

/** Real media plans often have a title block above the table: start at the header row. */
function fromHeaderRow(csv: string): string {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  const i = lines.findIndex((l) => /(^|,)\s*"?market"?\s*(,|$)/i.test(l) && /(^|,)\s*"?platform"?\s*(,|$)/i.test(l));
  return (i > 0 ? lines.slice(i) : lines).join('\n');
}

function parseCsv<T>(csv: string, schema: z.ZodType<T>, label: string): ParseResult<T> {
  const res = Papa.parse<Record<string, string>>(fromHeaderRow(csv).trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  const errors: string[] = [];
  const shape = (schema as unknown as z.ZodObject<z.ZodRawShape>).shape;
  const required = Object.keys(shape);
  const missing = required.filter((c) => !res.meta.fields?.includes(c));
  if (missing.length) {
    return { rows: [], errors: [`${label}: missing column(s) ${missing.join(', ')}. Expected: ${required.join(', ')}.`] };
  }
  const rows: T[] = [];
  res.data.forEach((raw, i) => {
    // Skip blank, total and note rows: a real line always names a market and a platform.
    const market = String(raw.market ?? '').trim();
    if (!market || !String(raw.platform ?? '').trim() || /^total/i.test(market)) return;
    const r = schema.safeParse(raw);
    if (r.success) rows.push(r.data);
    else if (errors.length < 8) errors.push(`${label} row ${i + 2}: ${r.error.issues.map((x) => `${x.path.join('.')} ${x.message}`).join('; ')}`);
  });
  return { rows, errors };
}

export const parsePlan = (csv: string) => parseCsv<PlanRow>(csv, PlanSchema as z.ZodType<PlanRow>, 'Media plan');
export const parseSpend = (csv: string) => parseCsv<SpendRow>(csv, SpendSchema as z.ZodType<SpendRow>, 'Spend export');

export function toCsv<T extends object>(rows: T[]): string {
  return Papa.unparse(rows as object[]);
}
