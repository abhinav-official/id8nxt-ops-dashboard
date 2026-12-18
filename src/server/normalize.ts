import { canonical, validDate } from './data.js';
import { quantile } from './metrics.js';
import type { Flag, QualityEvent, UsageRow } from '../shared/types.js';

const fields = ['date', 'service', 'region', 'requests', 'errors', 'p95_ms', 'cost_usd'];
type Event = { service: string; date: string; requests: number; errors: number; flags: Flag[] };
export function normalize(raw: unknown[], services: string[]): { rows: UsageRow[]; events: QualityEvent[] } {
  const events: QualityEvent[] = [], retained: Event[] = [], seen = new Set<string>();
  for (const [index, value] of raw.entries()) {
    if (!value || typeof value !== 'object' || fields.some(k => !(k in value))) throw new Error('Raw schema mismatch');
    const r = value as Record<string, unknown>;
    const service = typeof r.service === 'string' ? r.service : '';
    const date = typeof r.date === 'string' ? r.date.slice(0, 10) : '';
    const exclude = (flag: Flag) => { events.push({ rawIndex: index, service, date, flag }); };
    const key = canonical(r);
    if (seen.has(key)) { exclude('duplicate'); continue; }
    seen.add(key);
    if (fields.some(k => r[k] === null || r[k] === undefined || r[k] === '')) { exclude('missing'); continue; }
    if (typeof r.date !== 'string' || !validDate(date) || Number.isNaN(Date.parse(r.date))) { exclude('bad_date'); continue; }
    const numeric = [r.requests, r.errors, r.p95_ms, r.cost_usd];
    if (typeof r.service !== 'string' || typeof r.region !== 'string' || numeric.some(n => typeof n !== 'number' || !Number.isFinite(n))) { exclude('bad_type'); continue; }
    if (numeric.some(n => (n as number) < 0)) { exclude('negative'); continue; }
    if (!services.includes(service)) { exclude('unknown_service'); continue; }
    retained.push({ service, date: new Date(r.date).toISOString().slice(0, 10), requests: r.requests as number, errors: r.errors as number, flags: [] });
  }
  for (const service of services) {
    const group = retained.filter(r => r.service === service);
    const values = group.map(r => r.requests), q1 = quantile(values, .25), q3 = quantile(values, .75);
    if (q1 === null || q3 === null) continue;
    const iqr = q3 - q1;
    for (const r of group) if (r.requests < q1 - 1.5 * iqr || r.requests > q3 + 1.5 * iqr) r.flags.push('outlier');
  }
  const groups = new Map<string, Event[]>();
  for (const r of retained) {
    const key = r.service + '/' + r.date;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const rows = [...groups.values()].map(group => ({
    service: group[0].service, date: group[0].date,
    usage: group.reduce((sum, r) => sum + r.requests, 0),
    error: group.reduce((sum, r) => sum + r.errors, 0) / group.length,
    flags: [...new Set(group.flatMap(r => r.flags))].sort()
  })).sort((a,b) => a.service.localeCompare(b.service) || a.date.localeCompare(b.date));
  return { rows, events };
}
