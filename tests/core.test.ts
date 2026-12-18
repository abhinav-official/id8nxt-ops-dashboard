import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadData, canonical, validDate, validateDataset } from '../src/server/data.js';
import { calculate, changePercent, evaluateService, modalEnd, quantile, windowRows, shiftDate, rankServices } from '../src/server/metrics.js';
import { normalize } from '../src/server/normalize.js';
import { createApp } from '../src/server/app.js';
import type { UsageRow } from '../src/shared/types.js';

const { data, events } = await loadData();
const expected = JSON.parse(readFileSync('proof/pre-submit/expected.json', 'utf8'));
const result = calculate(data, events, '2026-12-18T00:00:00.000Z');
const event = { date: '2026-10-01', service: 'a', region: 'r', requests: 10, errors: 2, p95_ms: 1, cost_usd: 1 };
const run = (rows: unknown[]) => normalize(rows, ['a']);
const app = await createApp({ dataset: { data, events }, staticFiles: false });
afterAll(async () => { await app.close(); });

describe('data and quality', () => {
  it('1 reconciles hashes and row counts', () => {
    expect(createHash('sha256').update(canonical(data.rows)).digest('hex')).toBe(data.meta.rowsSha256);
    expect(data.rows.length + events.length).toBe(data.meta.rawRows);
    if (existsSync('data/raw-dataset.json')) {
      expect(createHash('sha256').update(readFileSync('data/raw-dataset.json')).digest('hex')).toBe(data.meta.rawSha256);
      const raw = JSON.parse(readFileSync('data/raw-dataset.json', 'utf8'));
      expect(raw).toHaveLength(data.meta.rawRows);
      const normalized = normalize(raw, data.meta.services);
      expect(normalized.rows).toEqual(data.rows);
      expect(normalized.events).toEqual(events);
    }
  });
  it('2 rejects schema and type mismatches', () => {
    expect(() => run([{ service: 'a' }])).toThrow('schema');
    expect(run([{ ...event, requests: '10' }]).events[0].flag).toBe('bad_type');
    expect(() => validateDataset({ ...data, meta: { ...data.meta, rowsSha256: 'bad' } })).toThrow('hash');
  });
  it('3 excludes later duplicates', () => {
    expect(run([event, { ...event }]).events[0].flag).toBe('duplicate');
    expect(run([event, event]).rows[0].usage).toBe(10);
  });
  it('4 excludes missing fields', () => {
    expect(run([{ ...event, p95_ms: null }]).events[0].flag).toBe('missing');
  });
  it('5 excludes invalid dates', () => {
    expect(validDate('2026-02-30')).toBe(false);
    expect(run([{ ...event, date: '2026-02-30' }]).events[0].flag).toBe('bad_date');
  });
  it('6 excludes negative numeric values', () => {
    expect(run([{ ...event, cost_usd: -1 }]).events[0].flag).toBe('negative');
  });
  it('7 excludes unknown services case sensitively', () => {
    expect(run([{ ...event, service: 'A' }]).events[0].flag).toBe('unknown_service');
  });
  it('8 flags and retains IQR outliers', () => {
    const rows = [10,10,10,10,10,10,1000].map((requests,i) => ({ ...event, requests, region: String(i) }));
    const normalized = run(rows);
    expect(normalized.rows[0].usage).toBe(1060);
    expect(normalized.rows[0].flags).toContain('outlier');
  });
  it('9 sums usage by UTC day', () => {
    const normalized = run([event, { ...event, date: '2026-10-02T01:00:00+02:00', requests: 20 }]);
    expect(normalized.rows).toHaveLength(1);
    expect(normalized.rows[0].usage).toBe(30);
  });
  it('10 averages daily errors', () => {
    expect(run([event, { ...event, region: 's', errors: 6 }]).rows[0].error).toBe(4);
  });
});
describe('decision metrics', () => {
  it('11 uses inclusive UTC windows and latest modal end', () => {
    const end = modalEnd(data.rows.map(r => r.date));
    expect(end).toBe('2026-10-30');
    expect(shiftDate(end, -9)).toBe('2026-10-21');
    expect(windowRows(data.rows.filter(r => r.service === 'search'), end, -2, 0)).toHaveLength(3);
  });
  it('12 requires 14 baseline days for median', () => {
    expect(quantile(Array(13).fill(5), .5, 14)).toBeNull();
    expect(quantile([1, 2, 3, 4], .5)).toBe(2.5);
  });
  it('13 interpolates p90 with minimum present errors', () => {
    expect(quantile([0, 10, 20], .9)).toBe(18);
    expect(quantile([1, 2], .9, 14)).toBeNull();
  });
  const synthetic = (recent: number, error: number | null): UsageRow[] => Array.from({length:30}, (_,i) => ({
    service: 'a', date: shiftDate('2026-10-30', i-29), usage: i >= 27 ? recent : 100,
    error: i >= 27 ? error : 10, flags: []
  }));
  it('14 applies usage attention at 25 percent with median gate', () => {
    expect(evaluateService('a', synthetic(125, 10), '2026-10-30', [])).toMatchObject({ status: 'Attention', reason: 'a usage increase 25% recent 3 vs prior 7' });
    expect(evaluateService('a', synthetic(124, 10), '2026-10-30', []).status).toBe('Stable');
    expect(evaluateService('a', synthetic(50, 10), '2026-10-30', []).status).toBe('Stable');
  });
  it('15 requires two errors strictly above p90', () => {
    expect(evaluateService('a', synthetic(100, 11), '2026-10-30', [])).toMatchObject({ status: 'Attention', reason: 'a error above p90 3 of last 3' });
    expect(evaluateService('a', synthetic(100, 10), '2026-10-30', []).status).toBe('Stable');
  });
  it('16 handles zero prior and insufficient days', () => {
    expect(changePercent(5, 0)).toBeNull();
    expect(evaluateService('a', [], '2026-10-30', []).status).toBe('Insufficient data');
    const rows = synthetic(5, 10).map(r => ({ ...r, usage: r.date <= '2026-10-27' ? 0 : 5 }));
    expect(evaluateService('a', rows, '2026-10-30', []).status).toBe('New activity');
  });
  it('17 matches ranking, summary and weekly selection', () => {
    expect(result.services).toEqual(expected.services);
    expect(result.summary).toMatchObject({ attentionCount: 2, worstService: 'auth-api', worstChangePercent: 5.6, worstLabel: 'No clear worsening', cleanRowsPercent: 97.9, insight: null });
    expect(rankServices([...result.services].reverse())[0].name).toBe('search');
  });
});
describe('HTTP API', () => {
  it('18 validates queries, routes and pagination', async () => {
    for (const url of ['/api/health','/api/summary','/api/services','/api/usage?service=search&limit=5']) {
      expect((await app.inject(url)).statusCode).toBe(200);
    }
    const page = (await app.inject('/api/usage?service=search&limit=5&offset=2')).json();
    expect(page).toMatchObject({ limit: 5, offset: 2, truncated: true });
    expect(page.rows).toHaveLength(5);
    for (const query of ['from=2026-02-30','from=2026-10-20&to=2026-10-01','offset=-1','limit=1.5','limit=0','unknown=1','limit=1&limit=2']) {
      const response = await app.inject('/api/usage?' + query);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION');
    }
    expect((await app.inject('/api/usage?service=missing')).statusCode).toBe(404);
    expect((await app.inject('/api/missing')).statusCode).toBe(404);
  });
});
