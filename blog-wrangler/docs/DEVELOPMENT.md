# Worker Development Guide

[Project overview](../README.md)

## Routing and ownership

Implement backend handlers in `src/worker-core.js`. Register exact routes in `ROUTES`; parameterized report and device routes are handled before the exact route table. Non-API requests fall back to `env.ASSETS.fetch`. The scheduler dispatches the four [daily jobs](DAILY-STATISTICS.md) by exact Cron expression.

The dashboard lives in `frontend/src/`, including its composables. Update corresponding callers when changing an endpoint. The old embedded-page implementation was removed; maintain the Vue SPA rather than restoring duplicate frontend code in the Worker.

| Area | Endpoints |
| --- | --- |
| Reports and history | `POST /api/report/{device_id}`, `GET /api/sync`, `GET /api/history` |
| Daily statistics | `GET /api/sleep`, `GET /api/activity-stats`, `GET /api/daily-summary` |
| Chat and presence | `POST /api/chat`, `POST /api/heartbeat`, `GET /api/visitor-stats` |
| AI | `POST /api/ai-summary`, `GET /api/ai-data`, `GET /api/ai-usage`, `POST /api/models` |
| Accounts | `POST /api/auth/login`, `POST /api/auth/logout`, `GET` / `POST /api/user/ai-config` |
| Device administration | `DELETE /api/device/{id}`, `DELETE /api/devices` |

## Report contract

`POST /api/report/{device_id}` accepts a single JSON object or an array of completed sessions. Both native C and Flutter retry queues use arrays. Preserve compatibility with both consumers.

A session uses `window`, `lan`, `wifi`, `battery`, `start`, `end`, and `dur`. Session timestamps and duration are milliseconds. A typical completed session is:

```json
{
  "window": "Editor - example.txt",
  "lan": "192.168.1.10",
  "wifi": "ExampleNetwork",
  "battery": "80%",
  "start": 1781827200000,
  "end": 1781827260000,
  "dur": 60000
}
```

`keepalive: 1` updates live device state without adding a history row. Screen-off/locked states are live status rather than activity history. A native Android screen-off ping can omit vitals; unknown/missing values must preserve previous LAN/Wi-Fi/battery values. Keep exact runtime state labels aligned with the clients.

Offline arrays use `ingestReportBatch` and `DB.batch()`. Review session order, retry behavior, and device identity whenever ingestion changes.

## Storage and schema

| Tables | Purpose |
| --- | --- |
| `devices`, `activity_history` | Live device state and completed activity. |
| `dict_titles`, `dict_vitals` | Interned titles and LAN/Wi-Fi/battery combinations. |
| `messages`, `online_users` | Chat and presence. |
| `ai_usage`, `user_ai_profiles`, `user_sessions` | Usage accounting, saved AI configuration, and login sessions. |
| `visitor_stats`, `visitor_daily` | Visitor totals and daily statistics. |

New history rows use dictionary IDs with empty legacy text columns. Reads use dictionary values with `COALESCE` fallback for older rows. Preserve support for both formats. Cleanup removes unreferenced dictionary entries; intern caches are local to a Worker isolate.

Migrations are `0001_user_ai_profiles.sql`, `0002_dict_compression.sql`, `0003_visitor_stats.sql`, `0004_fingerprint_identity.sql`, `0005_dashboard.sql`, `0006_fingerprint_groups.sql`, and `0007_daily_statistics.sql`. Some tables are lazily created by runtime helpers, but dictionary columns and other schema changes still require their migrations. Inspect SQL and the target schema before applying changes; runtime creation is not a replacement for migration review.

For an intended local migration:

```powershell
npx wrangler d1 migrations list flandre-db --local
npx wrangler d1 migrations apply flandre-db --local
```

Use `--remote` only when the task calls for changing the remote schema. The checked-in SQL export is not an empty-database bootstrap and may already include migrated structures.

## AI session aggregation

`mergeSessions` groups intervals by device and title, merging adjacent segments within a gap (default five minutes). It is not fixed half-hour bucketing. Frontend `regap` increases the gap through 5, 10, 20, 30, and 60 minutes when payloads exceed provider limits. Merging should preserve summed activity duration even when the enclosing time span includes gaps.

## Validation and troubleshooting

For dashboard changes, run `npm run build` in `frontend/`. For backend changes, use Wrangler locally with a prepared local D1 database and exercise affected endpoints. No backend test script is declared in the frontend package. Check single and batched reports, live-only keepalive, dictionary fallback, history pagination, and AI aggregation as relevant to the change.

The Flutter WebView displays this dashboard, so shared UI changes may require a WebView smoke check without rebuilding the native app.

Read-only examples for an explicitly selected server:

```powershell
$probeBase = 'http://localhost:8787'
curl.exe -s "$probeBase/api/sync?since=0"
$probeEnd = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
$probeStart = $probeEnd - 1800000
curl.exe -s "$probeBase/api/history?device=phone&start=$probeStart&end=$probeEnd&pageSize=20"
```

For duplicate or unexpected sessions, compare client device IDs and query `activity_history` by `device_id` and `recorded_at`. Review `dur` in milliseconds and distinguish recorded activity duration from the interval span. Check browser Network timing for slow API calls. For deployed Worker logs, use `npx wrangler tail blog` when live investigation is requested.
