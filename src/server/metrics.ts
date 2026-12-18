import type { Dataset, QualityEvent, Service, Summary, UsageRow, Status, Flag } from '../shared/types.js';

export const round = (n: number): number => Math.round((n + Number.EPSILON) * 10) / 10;
export const mean = (values: number[]): number => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
export function quantile(values: number[], p: number, minimum = 1): number | null {
  if (values.length < minimum) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index);
  return sorted[low] + (sorted[Math.ceil(index)] - sorted[low]) * (index - low);
}
export function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}
export function modalEnd(dates: string[]): string {
  const unique = [...new Set(dates)].sort();
  if (!unique.length) throw new Error('No dates');
  return unique.map(end => ({
    end, count: dates.filter(d => d >= shiftDate(end, -29) && d <= end).length
  })).sort((a, b) => b.count - a.count || b.end.localeCompare(a.end))[0].end;
}
export function windowRows(rows: UsageRow[], end: string, from: number, to: number): UsageRow[] {
  const start = shiftDate(end, from), finish = shiftDate(end, to);
  return rows.filter(r => r.date >= start && r.date <= finish);
}
export function changePercent(recent: number, prior: number): number | null {
  return prior === 0 ? null : round(100 * (recent - prior) / prior);
}
export function evaluateService(name: string, rows: UsageRow[], end: string, flags: Flag[]): Service {
  const recent = windowRows(rows, end, -2, 0), prior = windowRows(rows, end, -9, -3);
  const recentMean = mean(recent.map(r => r.usage)), priorMean = mean(prior.map(r => r.usage));
  const rawChange = priorMean ? 100 * (recentMean - priorMean) / priorMean : null;
  const change = changePercent(recentMean, priorMean);
  const median = quantile(windowRows(rows, end, -29, -3).map(r => r.usage), .5, 14);
  const p90 = quantile(windowRows(rows, end, -29, -7).flatMap(r => r.error === null ? [] : [r.error]), .9, 14);
  const breaches = recent.filter(r => r.error !== null && p90 !== null && r.error > p90).length;
  let status: Status = 'Stable', reason = 'Within thresholds recent 3 vs prior 7';
  if (recent.length < 2 || prior.length < 5 || median === null || p90 === null) {
    status = 'Insufficient data'; reason = 'Insufficient present days';
  } else if (priorMean === 0 && recentMean > 0) {
    status = 'New activity'; reason = 'New activity no prior usage';
  } else if (breaches >= 2) {
    status = 'Attention'; reason = `${name} error above p90 ${breaches} of last 3`;
  } else if (rawChange !== null && Math.abs(rawChange) >= 25 && recentMean >= median) {
    status = 'Attention'; reason = `${name} usage ${rawChange >= 0 ? 'increase' : 'decrease'} ${Math.abs(change!)}% recent 3 vs prior 7`;
  }
  return { rank: 0, name, status, reason, recentMean, priorMean, changePercent: change,
    volume: rows.reduce((a, r) => a + r.usage, 0), presentDays: { recent: recent.length, prior: prior.length },
    qualityFlags: [...new Set([...flags, ...rows.flatMap(r => r.flags)])].sort() };
}
export function rankServices(services: Service[]): Service[] {
  const order: Record<Status, number> = { Attention: 0, 'New activity': 1, Stable: 2, 'Insufficient data': 3 };
  return [...services].sort((a, b) => order[a.status] - order[b.status]
    || Math.abs(b.changePercent ?? 0) - Math.abs(a.changePercent ?? 0)
    || b.volume - a.volume || a.name.localeCompare(b.name)).map((s, i) => ({ ...s, rank: i + 1 }));
}
export function calculate(data: Dataset, events: QualityEvent[], generatedAt = new Date().toISOString()): { services: Service[]; summary: Summary } {
  const end = modalEnd(data.rows.map(r => r.date));
  const services = rankServices(data.meta.services.map(name => evaluateService(name,
    data.rows.filter(r => r.service === name), end, events.filter(e => e.service === name).map(e => e.flag))));
  const weeks = services.flatMap(s => {
    const rows = data.rows.filter(r => r.service === s.name);
    const recent = windowRows(rows, end, -6, 0), prior = windowRows(rows, end, -13, -7);
    if (recent.length < 5 || prior.length < 5) return [];
    const r = mean(recent.map(x => x.usage)), p = mean(prior.map(x => x.usage));
    return [{ service: s, recent: r, prior: p, change: p ? 100 * (r - p) / p : null }];
  });
  const eligible = weeks.filter(w => w.change !== null || (w.prior === 0 && w.recent > 0))
    .sort((a, b) => Number(b.change === null) - Number(a.change === null)
      || Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) || b.service.volume - a.service.volume || a.service.name.localeCompare(b.service.name));
  const worst = eligible[0];
  const datasetMean = mean(data.rows.map(r => r.usage));
  const insight = eligible.find(w => {
    const median = quantile(windowRows(data.rows.filter(r => r.service === w.service.name), end, -29, -3).map(r => r.usage), .5, 14);
    return median !== null && Math.abs(w.recent - w.prior) >= .1 * datasetMean && w.recent >= median;
  });
  const pct = worst?.change == null ? null : round(worst.change);
  const summary: Summary = {
    attentionCount: services.filter(s => s.status === 'Attention').length,
    worstService: worst?.service.name ?? null, worstChangePercent: pct,
    worstLabel: worst && worst.change === null ? 'New activity' : pct !== null && Math.abs(pct) >= 10 ? 'Worst 7-day change' : 'No clear worsening',
    cleanRowsPercent: round(100 * (1 - data.meta.affectedRows / data.meta.rawRows)),
    dataQualityIssues: data.meta.affectedRows, affectedRows: data.meta.affectedRows, totalRows: data.meta.rawRows,
    insight: insight ? { service: insight.service.name, changePercent: insight.change === null ? null : round(insight.change),
      text: `${insight.service.name} weekly usage changed ${insight.change === null ? 'from zero' : round(insight.change) + '%'}` } : null,
    generatedAt
  };
  return { services, summary };
}
