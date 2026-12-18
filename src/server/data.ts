import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import type { Dataset, QualityEvent } from '../shared/types.js';

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    return '{' + Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([k, v]) => JSON.stringify(k) + ':' + canonical(v)).join(',') + '}';
  }
  return JSON.stringify(value);
}
export function validDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date + 'T00:00:00Z'))
    && new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date;
}
export function validateDataset(data: Dataset): void {
  if (!data?.meta || !Array.isArray(data.rows) || !Array.isArray(data.meta.services)
    || !Number.isInteger(data.meta.rawRows) || data.meta.rawRows <= 0
    || !Number.isInteger(data.meta.affectedRows) || data.meta.affectedRows < 0
    || data.meta.affectedRows > data.meta.rawRows || data.rows.length !== data.meta.derivedRows) throw new Error('Invalid dataset metadata');
  const seen = new Set<string>();
  const flags = new Set(['duplicate', 'missing', 'bad_date', 'negative', 'outlier', 'unknown_service', 'bad_type']);
  for (const r of data.rows) {
    const key = r.service + '/' + r.date;
    if (!data.meta.services.includes(r.service) || !validDate(r.date) || !Number.isFinite(r.usage) || r.usage < 0
      || (r.error !== null && (!Number.isFinite(r.error) || r.error < 0)) || !Array.isArray(r.flags)
      || r.flags.some(f => !flags.has(f)) || seen.has(key)) throw new Error('Invalid daily row');
    seen.add(key);
  }
  if (createHash('sha256').update(canonical(data.rows)).digest('hex') !== data.meta.rowsSha256) throw new Error('Derived hash mismatch');
}
export async function loadData(): Promise<{ data: Dataset; events: QualityEvent[] }> {
  const data = JSON.parse(await readFile('data/derived-daily.json', 'utf8')) as Dataset;
  const events = JSON.parse(await readFile('data/quality-events.json', 'utf8')) as QualityEvent[];
  validateDataset(data);
  if (!Array.isArray(events) || new Set(events.map(e => e.rawIndex)).size !== data.meta.affectedRows) throw new Error('Invalid quality events');
  return { data, events };
}
