import type { PlanRow, SpendRow } from './types';

/** A file the person loaded. Several plan files (one per market, say) are combined into one plan. */
export interface LoadedFile<T> {
  id: string;
  name: string;
  rows: T[];
}

/** Add a file, or replace the one with the same name (re-uploading a fixed file shouldn't double it). */
export function addFile<T>(files: LoadedFile<T>[], name: string, rows: T[]): LoadedFile<T>[] {
  const existing = files.find((f) => f.name === name);
  if (existing) return files.map((f) => (f.name === name ? { ...f, rows } : f));
  return [...files, { id: `${name}-${files.length}-${rows.length}`, name, rows }];
}

/** Combine plan files. A line (market + platform + month) in a later file replaces the same line in an earlier one. */
export function mergePlans(files: LoadedFile<PlanRow>[]): PlanRow[] {
  const byKey = new Map<string, PlanRow>();
  for (const f of files) for (const r of f.rows) byKey.set(`${r.market}|${r.platform}|${r.month}`, r);
  return [...byKey.values()];
}

/** Combine delivery files. The same ad on the same day is counted once: the later file wins. */
export function mergeSpend(files: LoadedFile<SpendRow>[]): SpendRow[] {
  const byKey = new Map<string, SpendRow>();
  for (const f of files) for (const r of f.rows) byKey.set(`${r.date}|${r.market}|${r.platform}|${r.campaign}|${r.ad}`, r);
  return [...byKey.values()];
}
