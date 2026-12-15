# Daily statistics

## Pre-deployment baseline

The approved plan sampled the top 40 statements in a rolling 24-hour Insights window including test traffic. The 13,649,797 reads consisted of 10,076,592 sleep, 1,600,312 history, 1,134,068 charts, 546,834 retention, 113,025 chat and 178,966 other reads. Compare a complete post-release window separately from backfill. The steady-state target is under one million daily reads.

On December 13, 2026, remote D1 reported migrations through 0006, a maximum history ID of 302127 (one read), a device/time index and a title reference index. EXPLAIN showed a full history scan for vitals references.

A second pre-release sample at 19:35 Beijing time on December 13 returned 13,650,852 reads and 18,130 writes across 14,318 executions of the top 40 statements ranked by reads. This rolling sample includes test traffic. An incremental message query with an embedded maximum ID lookup read two rows. EXPLAIN confirmed the prior-state query uses the composite device and timestamp primary key.

## Scheduled jobs

| Beijing | UTC Cron | Work |
| --- | --- | --- |
| 00:10 | `10 16 * * *` | Previous calendar day and pending activity days |
| 07:00 | `0 23 * * *` | Public AI summary of the previous 24 hours |
| 11:17 | `17 3 * * *` | History, dictionary, visitor and fingerprint maintenance |
| 18:10 | `10 10 * * *` | Sleep days ending at 18:00 and per-phone KV snapshots |

Only scheduled events infer sleep. A job claims a date and algorithm version, prioritizes the latest day and delayed reports, then fills the recent 30-day window from newest to oldest. Each run handles up to four dates. Completed rows including empty results serve as checkpoints. The job record tracks pending days, status and measured D1 costs. A failed or abandoned claim can be retried. A second successful delivery for the same day skips work.

Sleep uses the previous 14 hours of context and shares one input across both phones and four computer combinations. Public and private snapshots have separate KV keys. The private phone requires a valid session even on a KV hit. A failed KV read falls back to daily rows. Daily AI uses a separate public snapshot and preserves the last successful result on model failure.

Activity requests accept exact `start` and `end` milliseconds or a rolling `range` in milliseconds. Complete calendar days use saved totals and the full per-device distribution in chunks. Each request can repair up to two missing or dirty complete days plus partial boundaries. Check `pending` before interpreting a partial result. Activity charts share five-minute snapshot boundaries across the page and Worker. Rolling ranges end at the boundary, while exact intervals retain their endpoints. The public selection uses the default edge cache. The restricted phone uses a separate named cache scoped to the authenticated account. Every restricted request checks the session before cache access. A partial hit queries only missing devices. A cold request reads both groups together. Edge entries are local to the serving data center. Single and batch reports mark affected saved days in the same D1 batch as the history mutation.

The first history page loads above the activity charts on mount and after an account change. Both sections reload automatically 300 ms after a filter change. In-page caches reuse matching history and chart requests for five minutes and sleep requests for 24 hours. Further pages and manual AI analysis require explicit actions. Recent visitors load independently of WebSocket success. The browser waits one minute before repeating recognition for the same stored credential. Account resources load on sign-in and successful measurements are reused for five minutes per Worker instance. The ten-second device and chat poll stops in hidden tabs. WebSocket presence continues. Quota error 7500 pauses retries through the next UTC midnight and leaves loaded data visible. The Worker logs timings, SQL counts, D1 row totals, computed and reused dates, and cache hits without logging request values.

Retention keeps the existing 1,095-day, three-million per-device and 8.5-million global thresholds with a 7.5-million low-water target. The maximum history ID gates expensive checks. A conservative allowance of 12,000 writes limits raw deletions to 3,000 with three secondary indexes. Title collection checks 128 candidates using the reference index. Vitals collection advances by 20,000 history IDs per cleanup and removes new references from the candidate set with triggers. This avoids building a full reference index under the free write budget.

## Local verification

Use an empty isolated Wrangler persistence directory, the synthetic base in `tests/base-statistics.sql`, then migrations in order. Build the frontend and start Wrangler with `--test-scheduled` and the same persistence directory. For fingerprint tests set local `FINGERPRINT_MODE` to `enabled` and supply a local fixture HMAC key. The installed local runtime required a compatibility override of `2026-06-08`. The release configuration retains `2026-06-15`.

For integration tests set `PROBE_TEST_ORIGIN` to your isolated local Worker. Use a Node version that supports `node:sqlite`. See [dashboard validation](DASHBOARD.md#validation) for the browser setup.

```powershell
node --test tests/*.test.mjs
npm --prefix frontend run build
npm --prefix frontend run test:ui
```

December 13 local validation passed 31 tests, the fingerprint integration and four browser scripts. The local sleep replay used one claim query, zero writes and zero recomputed dates. A 100-request fixture read no raw sleep inputs. A simulated 30-minute background interval produced no sync polls and a single sync on return. Synthetic tests cover successful AI generation. The local Worker had no external AI account configured and exercised the failure path.

## Release checks

The pre-release Worker version was `ddc7d0d3-3115-4c94-9ded-8f0ba11d8847`. The migration preflight returned Cloudflare error 7500 on December 13. Confirm only 0007 is pending and the previous version remains current before applying it.

```powershell
npx wrangler d1 migrations list flandre-db --remote
npx wrangler d1 migrations apply flandre-db --remote
npx wrangler deploy --keep-vars
npx wrangler deployments status
```

Verify all four schedules, the existing presence binding and fingerprint mode, then check public reads, private access denial and the chart cache. After scheduled settlement inspect `statistics_jobs` and the daily counts. After a complete 24-hour release window compare the resource panel and `npx wrangler d1 insights flandre-db --time-period 1d --sort-by reads --limit 40 --json` with the baseline. Report backfill separately.
