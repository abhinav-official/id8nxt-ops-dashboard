import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadData, validDate } from './data.js';
import { calculate } from './metrics.js';
import type { Dataset, QualityEvent } from '../shared/types.js';

export async function createApp(options: { dataset?: { data: Dataset; events: QualityEvent[] }; staticFiles?: boolean } = {}) {
  const app = Fastify({ logger: false });
  let loaded: { data: Dataset; events: QualityEvent[] } | undefined;
  try { loaded = options.dataset ?? await loadData(); } catch { /* Readiness reports unavailable data. */ }
  const result = loaded ? calculate(loaded.data, loaded.events) : undefined;
  app.get('/api/health', async (_request, reply) => loaded
    ? { status: 'ok', services: loaded.data.meta.services.length }
    : reply.code(503).send({ error: { code: 'DATA_UNAVAILABLE', message: 'Derived data is unavailable' } }));
  const unavailable = { error: { code: 'DATA_UNAVAILABLE', message: 'Derived data is unavailable' } };
  app.get('/api/summary', async (_request, reply) => result ? result.summary : reply.code(503).send(unavailable));
  app.get('/api/services', async (_request, reply) => result ? result.services : reply.code(503).send(unavailable));
  app.get('/api/usage', async (request, reply) => {
    if (!loaded) return reply.code(503).send(unavailable);
    const q = request.query as Record<string, unknown>;
    const fail = (message: string) => reply.code(400).send({ error: { code: 'VALIDATION', message } });
    if (Object.keys(q).some(k => !['service', 'from', 'to', 'limit', 'offset'].includes(k))) return fail('Unknown query parameter');
    if (Object.values(q).some(v => typeof v !== 'string')) return fail('Query values must be strings');
    const { service, from, to } = q as Record<string, string>;
    if ((from !== undefined && !validDate(from)) || (to !== undefined && !validDate(to))) return fail('Dates must be valid UTC dates');
    if (from && to && from > to) return fail('from must be on or before to');
    const integer = (v: string | undefined, fallback: number) => v === undefined ? fallback : /^\d+$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v) : NaN;
    const limit = integer(q.limit as string | undefined, 500), offset = integer(q.offset as string | undefined, 0);
    if (!Number.isFinite(limit) || limit < 1 || limit > 500 || !Number.isFinite(offset)) return fail('limit must be 1 to 500 and offset a nonnegative integer');
    if (service !== undefined && !loaded.data.meta.services.includes(service)) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Service not found' } });
    const rows = loaded.data.rows.filter(r => (service === undefined || r.service === service) && (!from || r.date >= from) && (!to || r.date <= to));
    return { rows: rows.slice(offset, offset + limit), total: rows.length, limit, offset, truncated: offset + limit < rows.length };
  });
  app.get('/api/*', async (_request, reply) => reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Endpoint not found' } }));
  if (options.staticFiles !== false && existsSync(resolve('dist/client/index.html'))) {
    await app.register(fastifyStatic, { root: resolve('dist/client'), wildcard: false,
      setHeaders: (res, path) => { res.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'); } });
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/')) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Endpoint not found' } });
      if (request.method === 'GET' && !request.url.includes('.')) return reply.sendFile('index.html');
      return reply.code(404).send();
    });
  }
  return app;
}
