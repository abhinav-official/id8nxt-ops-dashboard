# ID8NXT Operations Dashboard

[Live dashboard](https://id8nxt-ops-dashboard.onrender.com)

A service monitoring console for reviewing daily request usage, error signals and data quality. The snapshot covers 1 to 30 October 2026 across eight services.

## Run locally

Use Node.js 20 and npm.

```sh
npm run start
```

Open http://localhost:3000. Set `PORT` to change the listening port. The start command installs dependencies when needed, builds the client and server, and serves the application.

```sh
npm run build
npm run serve
npm run typecheck
npm test
```

For client development, run the built server on port 3000 and run `npx vite` in another terminal. Set `VITE_STATE_DEMO` to `loading`, `empty`, `error` or `partial` when starting Vite to inspect local demonstration states. These switches are unavailable in production builds.

## Architecture

- React and Vite render the responsive console. The service selection drives a daily usage chart and its accessible data table.
- Fastify serves the API, the built client and SPA routes. API paths return JSON errors for unknown endpoints.
- TypeScript metrics calculate service status, rankings and weekly summaries from `data/derived-daily.json`.
- The server validates the derived row hash and reports unavailable data with HTTP 503 if loading fails.
- `data/quality-events.json` records exclusion attribution from the trial. The raw source is gitignored. The derived snapshot and quality attribution are included in the project.

## Decision rules

D is the latest end date of the densest 30-day span. Recent usage is the mean of present days from D−2 through D. Prior usage uses D−9 through D−3. Percent change is 100 × (recent − prior) / prior. A positive recent mean with zero prior usage is new activity. A zero denominator produces a null change.

Attention requires at least two recent days and five prior days, plus sufficient baselines. Usage attention requires an absolute change of at least 25% and a recent mean at or above the service median over D−29 through D−3. Error attention requires at least two recent daily error values strictly above the linearly interpolated p90 over D−29 through D−7. Both baselines require 14 present values. Services with insufficient data receive that status.

Rank order is Attention, New activity, Stable, Insufficient data, then descending absolute change, descending volume and ascending service name. Volume is total retained requests. Weekly change compares D−6 through D with D−13 through D−7, requiring five days in each window. The largest absolute change is displayed. Changes below 10% receive the label No clear worsening.

An insight requires a weekly mean difference of at least 10% of the mean across all present service-day usage values, and a recent weekly mean at or above the service baseline median. The greatest eligible absolute change is selected, with volume and name as tie breakers. No qualifying insight returns null.

## Data quality and limitations

The trial retained 236 of 241 raw events. Two rows lacked p95, one had negative cost, one was a duplicate and one used an unknown case-sensitive service name. Five unique affected rows give 97.9% clean rows. The allowlist was inferred from the eight lowercase service names and should be confirmed against a production registry.

Daily usage sums requests and daily error is the mean of raw event error counts. Missing days remain absent. Per-service request values outside the 1.5 IQR fences are flagged and retained. Raw schema mismatches stop normalization. The normalization helper supports auditing the trial when the raw file is available. Tests check its reconciliation against the committed snapshot when that file is present.

This is a fixed historical snapshot. Error counts are sensitive to traffic volume and do not represent an error rate. The console has no live ingestion, ownership registry or authentication.

## API

| Endpoint | Response |
| --- | --- |
| GET /api/health | Readiness status and service count |
| GET /api/summary | Attention count, weekly change, quality counts, insight and generation time |
| GET /api/services | Ranked services with status, reason, means, change, volume, present days and flags |
| GET /api/usage | Daily rows with total, limit, offset and truncated |

Usage accepts `service`, `from`, `to`, `limit` and `offset`. Dates use YYYY-MM-DD and are inclusive. The default limit is 500 and offset is 0. Limits range from 1 to 500. Invalid queries return HTTP 400 with `VALIDATION`. Unknown services return HTTP 404 with `NOT_FOUND`. Errors have an `error` object containing `code` and `message`.

```sh
curl -s http://localhost:3000/api/health
curl -s http://localhost:3000/api/summary
curl -s http://localhost:3000/api/services
curl -s 'http://localhost:3000/api/usage?service=search&limit=5'
```

## Verification

The Vitest checks cover reconciliation, quality treatments, aggregation, date windows, baselines, thresholds, ranking and API validation. The expected trial results are in `proof/pre-submit/expected.json`.

## Next

Potential extensions include a service registry, owner assignments, configurable thresholds and forecasts with confidence limits.
