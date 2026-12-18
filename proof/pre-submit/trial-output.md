# ID8NXT trial

## Files and result

- data/derived-daily.json
- proof/pre-submit/expected.json
- proof/pre-submit/trial-output.md

Trial pass for traceability. No application code created. No raw data edited. Tests below are proposed build tests, not executed application tests.

## Provenance

Raw SHA-256 `b819e48538d09905f4a7a8b7c9cafab2da390ae0dc642480c698ec87220412c3`

241 raw event rows, 236 retained, 236 service × UTC day rows. Dates 2026-10-01 through 2026-10-30. Eight services. Derived rows SHA-256 `df538494feea18e4e5edd604f61afa2978f8c0f9bf12c16db682972656bb0a87`. Hash compact UTF-8 JSON with recursively sorted object keys and preserved array order. Rows sorted by service then date.

## Treatment

Exact case-sensitive service names inferred from lowercase names. Exclude the later exact duplicate, rows with missing fields, negative numeric values, invalid dates, bad types and unknown services. Payments-API is unknown. No date or type failures found. Exclusions by zero-based raw index are 37 and 113 missing p95, 66 negative cost, 90 duplicate and 151 unknown service. Outlier fences use linear quartiles of retained requests per service, Q1 − 1.5 IQR and Q3 + 1.5 IQR. Flag and retain. No outliers found. Affected unique rows 5. Clean rows = 100 × (1 − 5/241) = 97.9%.

Usage is requests summed per service and day. Error is mean raw errors per event row for that day, not latency or error rate. Missing days remain absent. The source has no event ID, so complete canonical row equality identifies duplicates.

## Decision formulas

D is the latest date in the modal 30-day span. Recent D−2..D, prior D−9..D−3. Means use present days only. Change = 100 × (recent mean − prior mean)/prior mean. Zero prior with positive recent is new activity, both zero gives null change. Usage baseline is the service median over D−29..D−3 with at least 14 days. Error baseline is linearly interpolated p90 over D−29..D−7 with at least 14 present errors.

Attention requires at least 2 recent and 5 prior days, with absolute usage change ≥25% and recent mean ≥ baseline median, or error strictly above p90 on 2 of the last 3 days. Insufficient baseline or present days yields insufficient data. Rank Attention, New activity, Stable, Insufficient data, then descending absolute change, volume and ascending name. Volume is total retained requests.

Worst compares D−6..D with D−13..D−7, requiring 5 days in each, selecting maximum absolute percent change with volume and name ties. Below 10% label No clear worsening. Insight requires 5 days in each window, absolute mean difference ≥ 10% of the mean of all present service-day usage and recent week mean ≥ service baseline median. Select greatest absolute percent change with volume and name ties. No qualifying insight returns null.

## Expected results

Two attention services, search and ledger. Search ranks first for error above p90 on 3 of 3 days. Ledger exceeds p90 on 2 of 3. Six stable services. Worst service auth-api, +5.6%, No clear worsening. Insight null. Full means, thresholds, ranks and flags are in expected.json. Percentages rounded to one decimal, API tolerance 0.01.

## API and layout

GET /api/health, /api/summary, /api/services and /api/usage. Summary carries attentionCount, worstService, worstChangePercent, worstLabel, cleanRowsPercent, dataQualityIssues, affectedRows, totalRows, insight and generatedAt. Services carry rank, name, status, reason, recentMean, priorMean, changePercent, volume, presentDays and qualityFlags. Usage carries service, date, usage, error and flags, with rows, total, limit, offset and truncated envelope. Default limit 500 and offset 0. Validate service, date bounds and pagination. Unknown service returns 404 NOT_FOUND, invalid query returns 400 VALIDATION with error code and message.

Desktop banner shows count, top reason and Review top service owner today, or No services need attention. Three cards show Attention, Worst 7-day change and Clean rows. Service and status filters combine with AND. Ranked table shows rank, service, status, reason, recent, prior, change, volume, present days and flags. Rank one selects the chart initially, click or Enter changes selection. Preserve selected service outside filters with a label. Chart shows daily usage with gaps, date and request axes and a text alternative. Narrow 390px layout prioritizes rank, service, status and reason with expandable details. Include footer, keyboard focus, accessible status text and AA contrast. Local VITE_STATE_DEMO states cover loading, empty, error and partial.

## Planned checks

18 build tests are listed in expected.json. Verify hashes and reconciliation, validation and all quality treatments, UTC aggregation, window boundaries, median and interpolated p90 minimums, thresholds, zero denominators, ranking, week selection and API validation and pagination. Independently recalculate counts from raw and derived during build verification. Trial performed JSON parsing, hash calculation, row reconciliation and metric generation. Build, browser, deployment and submission remain outside this trial.

## Trial RA evidence

Error values below are daily mean errors. Baseline p90 uses October 1–23 present days, linear interpolation. A breach is strictly greater than p90.

| Service | p90 | Oct 28 | Oct 29 | Oct 30 | Breach dates | Result |
|---|---:|---:|---:|---:|---|---|
| search | 2762.6 | 5561 | 8486 | 9911 | 28, 29, 30 | Attention |
| ledger | 161.8 | 183 | 167 | 116 | 28, 29 | Attention |

Auth-api has the largest absolute eligible weekly change. October 24–30 mean 164285.43 requests, 7 present days. October 17–23 mean 155632.57 requests, 7 present days. Change +5.6%, below the 10% clear-change threshold.

### Insight candidates

Dataset mean 185250.43 requests per present service-day. Minimum absolute difference 18525.04. All candidates meet the five-day minimum. All recent means fall below their service baseline median, so every candidate is rejected. Two also clear the absolute difference threshold.

| Service | Recent/prior days | Recent mean | Prior mean | Absolute difference | Baseline median | Rejection |
|---|---|---:|---:|---:|---:|---|
| auth-api | 7/7 | 164285.43 | 155632.57 | 8652.86 | 169623 | Both gates |
| ledger | 7/7 | 62354.86 | 61630.43 | 724.43 | 65822 | Both gates |
| media-resize | 7/7 | 49787 | 48957.29 | 829.71 | 51989 | Both gates |
| notifications | 7/7 | 343020.43 | 361733.43 | 18713 | 379075 | Below median |
| payments-api | 7/7 | 79798.71 | 82145.86 | 2347.14 | 90260 | Both gates |
| reports | 7/7 | 10614.71 | 10461.71 | 153 | 11237 | Both gates |
| search | 7/7 | 223454.57 | 229366.86 | 5912.29 | 243324 | Both gates |
| web-gateway | 7/6 | 560131 | 540161.50 | 19969.50 | 578862 | Below median |

### Duplicate and reconciliation

Raw zero-based indexes 89 and 90 are identical across all seven fields. Both contain 2026-10-12, payments-api, ap-south-1, 92895 requests, 280 errors, 167 p95_ms and 92.04 cost_usd. Keep 89 and exclude 90. The raw file has no ID.

241 raw minus 2 missing p95 rows, 1 negative cost, 1 later duplicate and 1 unknown service = 236 retained events. No outliers. Each retained event maps to a unique service-day, giving 236 derived rows. Eight services across 30 dates allow 240 cells, with four absent cells. Excluded raw indexes are 37, 66, 90, 113 and 151.

The eight-service brief and eight lowercase names define the trial allowlist. Payments-API at index 151 differs in case from payments-api. Exact matching excludes it as unknown_service and preserves eight services. Case folding would merge its 588035 requests into payments-api without an explicit alias rule. The source provides no service registry, so this allowlist is inferred and should be confirmed before production use.

### Exact UI copy

Banner count “2 services need attention”. Reason “search error above p90 3 of last3”. Action “Review top service owner today”.

Cards “Attention” with “2”, “Worst 7-day change” with “+5.6%” and “auth-api · No clear worsening”, and “Clean rows” with “97.9%”.

Ranked reasons “search error above p90 3 of last3” and “ledger error above p90 2 of last3”. All six stable services use “Within thresholds recent3 vs prior7”. Zero-attention banner copy is “No services need attention”.
