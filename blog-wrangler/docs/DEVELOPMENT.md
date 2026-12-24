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
| IP geolocation | `GET /api/ip`, `GET /api/geo` (caller IP by default; optional validated public `ip` for WebRTC leak candidates) |
| DNS leak test ID | `GET /api/dnsleak/id` (Worker creates a fresh bash.ws test ID) |
| DNS leak report | `GET /api/dnsleak/result?id=...` (Worker polls bash.ws; returns pending or up to two resolvers) |
| AI | `POST /api/ai-summary`, `GET /api/ai-data`, `GET /api/ai-usage`, `POST /api/models` |
| Accounts | `POST /api/auth/login`, `POST /api/auth/logout`, `GET` / `POST /api/user/ai-config`, `GET` / `POST /api/user/email-config` |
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
| `visitor_profiles`, `presence_tickets` | Browser visitor credentials, profiles, and WebSocket presence tickets. |
| `user_email_settings`, `visitor_notify_state` | Per-account visitor email alert settings and per-visitor delivery throttle state. |

New history rows use dictionary IDs with empty legacy text columns. Reads use dictionary values with `COALESCE` fallback for older rows. Preserve support for both formats. Cleanup removes unreferenced dictionary entries; intern caches are local to a Worker isolate.

Migrations are `0001_user_ai_profiles.sql`, `0002_dict_compression.sql`, `0003_visitor_stats.sql`, `0004_fingerprint_identity.sql`, `0005_dashboard.sql`, `0006_fingerprint_groups.sql`, `0007_daily_statistics.sql`, `0008_visitor_display.sql`, `0009_visitor_visit.sql`, and `0010_email_notifications.sql`. Some tables are lazily created by runtime helpers, but dictionary columns and other schema changes still require their migrations. Inspect SQL and the target schema before applying changes; runtime creation is not a replacement for migration review.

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

Visitor email notifications use Resend and require the `RESEND_API_KEY` Worker secret; `RESEND_FROM` optionally overrides the default verified sender `FlandreTiamat <probe@flandretiamat.dpdns.org>`. `src/email.js` defines defaults (`2314063607@qq.com`, 30-minute per-visitor throttle), validates the configured recipient, and treats missing configuration as a silent skip so visitor initialization is never blocked. Unit coverage lives in `tests/email-notifications.test.mjs`; the tab-presence copy and IP lookup helpers are covered by `frontend/tests/tab-presence.test.mjs`.

`GET /api/geo` aggregates public IP geolocation providers in `src/geo.js`: VORE, Taobao, Tencent IP2City, zxinc, ipwho.is, IP2Location and api.ip.sb, with Cloudflare `request.cf` as a local candidate. City selection uses weighted votes (VORE/Taobao 3, Tencent/zxinc/ipwho.is 2, IP2Location/api.ip.sb/Cloudflare 1) and provider priority breaks ties; district/postal/ISP fields are then merged from matching candidates. When api.ip.sb provides latitude/longitude, the Worker calls BigDataCloud reverse geocoding (`localityLanguage=zh-Hans`) and falls back to OpenStreetMap Nominatim reverse geocoding; the resulting `locality` becomes the district (and its postcode becomes the postal code) only when the reverse-geocoded city matches the winning city. Candidate matching also compares that reverse city so Chinese and English city spellings can contribute the same winning district. Successful reverse results are cached at the edge by rounded coordinates. Tencent IP2City is queried for IPv4 only and ignores responses whose echoed address differs from the requested one. Placeholder answers such as `XX` are discarded, and Chinese-focused databases receive a reduced weight for foreign addresses. Results are cached in the Worker for ten minutes and failures for one minute. `GET /api/ip` returns the caller's normalized `CF-Connecting-IP`; `GET /api/geo?ip=` accepts one validated public address (private, loopback and documentation ranges return 400) so the page can locate WebRTC-leaked exits. Unit coverage lives in `tests/geo.test.mjs`.

`frontend/src/utils/webrtcLeak.js` collects public `host`/`srflx` ICE candidates from STUN and ignores private or mDNS addresses. `frontend/src/utils/dnsLeak.js` obtains a fresh test ID through `GET /api/dnsleak/id`, requests a few unique `*.bash.ws` labels, then polls `GET /api/dnsleak/result?id=...` until the Worker returns resolvers or the short deadline expires. The Worker reads `bash.ws/dnsleak/test/<id>?json`, filters invalid entries, and uses `request.cf.country` plus each resolver's bash.ws country to return at most two IPs; if matching and mismatching resolvers both exist it returns one of each for a partial-leak label. Frontend keeps only public resolver IPs and caches the probe; a test-only `__PROBE_DNS_LEAK_DISABLED__` flag keeps browser fixtures offline. `useHeartbeat.js` awaits both probes before `/api/visitor/init` and includes `webrtcIps` and `dnsIps`; `visitors.js` validates both lists with `normalizePublicIps` (each capped at two addresses to bound email lookup subrequests). When a WebRTC entry differs from the HTTP exit, `email.js` looks up both exits through `lookupGeo` and suppresses dual-stack IPv4/IPv6 candidates that share the same country/place or ISP; it also looks up DNS resolvers and compares `countryKey` values with the access exit, marking mixed resolvers as partial. `TabPresence.vue` shows the combined exit/DNS facts in the leak popup. `tests/webrtc-leak.test.mjs` covers candidate parsing/collection; `tests/dns-leak.test.mjs` covers resolver polling/caching; `tests/email-notifications.test.mjs` covers WebRTC and DNS emails; the browser suite mocks a leaking `RTCPeerConnection` and a bash.ws DNS report. Full-tunnel VPNs, blocked STUN, DoH-only browsers or resolvers in the same country may produce no distinct leak warning.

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
