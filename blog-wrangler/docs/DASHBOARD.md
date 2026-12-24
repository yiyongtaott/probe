# Dashboard analytics and presence

## Presentation

The Vue dashboard stores the theme in `probe_theme` and respects reduced motion. Wide screens use a sticky header and narrow screens use bottom navigation. The two landscapes and device sprites are reproducible with `npm --prefix frontend run art`. The bundle includes Lucide icons and the self-hosted JetBrains Mono variable font; its license ships in `frontend/public/`. A web app manifest and generated app icons are served as static assets; no service worker is registered.

Open a device or a history row for details. History and activity charts share device and time filters. Select a device in the donut to pin its share, expand a day to see its breakdown, or inspect a night on the sleep band. The daily brief opens in a dialog. A manual AI result stays available until the selection or account changes.

The visitor list separates foreground and background time for both this session and the visitor lifetime. Online visitors are excluded from the recent list. Chat and device updates have separate tabs. Account resources load automatically for signed-in users.

The production build checks file count and individual file sizes against the [Workers Free static asset limits](https://developers.cloudflare.com/workers/platform/limits/#static-assets). Check the independent Worker bundle size with `wrangler deploy --dry-run`.

## Features

See [daily statistics](DAILY-STATISTICS.md) for caching, backfill and deployment verification.

- Daily public activity summaries run at 07:00 Asia/Shanghai (`0 23 * * *` UTC). The query window ends at the scheduled timestamp and covers the preceding 24 hours. Results are persisted in D1. Manual summaries remain transient; refresh restores the latest successful scheduled result.
- The daily brief dialog can copy the raw summary text to the clipboard; no server request is involved.
- Activity statistics use the selected devices and range, defaulting to seven days. Overlapping intervals within a device are not counted twice. Device totals can exceed elapsed wall time when multiple devices are used simultaneously.
- Chart colors are keyed by device: notebook orange (`#fb923c`), phone blue (`#60a5fa`), desktop green (`#4ade80`), private phone purple (`#a78bfa`), other devices gray. App/window rankings distinguish `(device, title)` pairs and display the device label. Daily bars stack each device's duration in these same colors; overall bar length represents the daily total. Segment tooltips show device duration and share. The stats API retains aggregate `apps`/`days` fields and adds `appsByDevice`/`daysByDevice` for this breakdown, using the same filtering, deduplication, and Shanghai midnight boundaries.
- Activity timestamps are validated before range clipping. Future endpoints beyond two minutes of clock tolerance, reversed intervals, nonfinite timestamps, and individual sessions longer than 24 hours are excluded from statistics, history, AI inputs, and sleep inputs. Existing malformed rows remain stored for inspection. Single/batch ingestion acknowledges and skips invalid timed sessions to avoid retry loops. Contiguous same-title reports may merge; idle gaps are not filled.
- `unknown` and generic online status are not foreground applications and do not contribute usage time. Historical sessions with plausible timestamps still reflect the client's reports; missing past screen-state observations cannot reconstruct exact real-world usage.
- Activity charts and scheduled summaries subtract recorded inactive intervals, including the last state before the requested range. A delayed completed session does not reopen live screen-state coverage; only status/keepalive reports provide current state evidence.
- The statistics heading offers a browser-rendered 1080 x 1350 activity card with the current range, total duration, device shares, and top five applications/windows. It can be downloaded as PNG, copied as text, or passed to the browser's file-share sheet when supported; the anonymous `/map-*` snapshots do not render the action.
- Activity history can filter the currently loaded page by window, device, WiFi, LAN, or battery text and export the filtered result as UTF-8 CSV. LAN is available only to signed-in visitors, matching the table column. The export does not trigger a server query or claim to include later pages.
- The header wallpaper picker provides thumbnail selection, favorites, a remembered fixed choice, theme-following defaults, and default 15-second rotation with a visible pause control. It is bundled in the main entry and mounted on startup so the header button responds on the first click. New wallpaper images are decoded before switching and crossfade over the previous image to avoid a dark flash. The appearance settings add a system-following theme mode. The focus timer provides 15/25/50/90-minute presets plus a custom 1–240-minute duration, an optional task label, today's completed-session count, a break phase (5/10/15 minutes, default 5), restores active state from browser storage, and can request the music dock to play. Break time is not counted as focus time. At zero the timer stops and marks the phase complete; only a focus phase is added to today's count, and a notification is sent only when enabled and permitted. Nothing auto-starts and the focus timer does not stop the music dock.
- `Ctrl+K` / `Cmd+K` or the header search button opens a command palette for section navigation and local tools. It is a browser-only navigation aid and does not call a write API.
- Sleep estimates use screen-state coverage and historical activity gaps. Candidates last 3–14 hours, require fewer than ten computer foreground changes, and start after any observed computer activity. One gradient band spans bedtime and wake time on a shared Beijing time axis. Hover, tap, or use the arrow keys for daily estimates. Missing dates break the band and are excluded from average duration. Historical gaps and missing coverage are low confidence, not proof of sleep.
- The sleep trend can export its valid nights as UTF-8 CSV (Beijing clock times, duration, confidence, and source) without another server request.
- Visitors receive a random persistent browser credential for profile ownership. Clearing storage creates a new credential. Fingerprint-assisted display grouping can associate sufficiently matching same-browser credentials without transferring ownership; see the fingerprint section below.
- A Durable Object coordinates per-tab WebSocket connections. A foreground tab takes precedence over background tabs. Normal visibility and close events are pushed immediately. Missing confirmations become unknown after three seconds; suspended connections are eventually removed. Observation time includes confirmed foreground/background intervals and is counted once per visitor, regardless of tab count.
- Visitors can choose one of eight presets or upload JPEG, PNG, or WebP files up to 5 MB. The browser crops to a 128-pixel square PNG with a 64 KB limit. The server verifies the signature, dimensions, size, and owner credential. D1 stores the image.
- Anonymous JSON and WebSocket responses omit IP fields. Login sessions control privileged views; logout revokes existing privileged WebSocket connections. The browser clears privileged state on authentication changes.
- The hidden-tab companion changes the document title with one of several prompts, shows time-aware return cards, calls the same-origin `/api/geo` aggregation endpoint on the second and later returns, and may replace a card with a low-battery warning when the browser reports under 10% while discharging. The Worker combines VORE, Taobao, Tencent IP2City, zxinc, ipwho.is, IP2Location, api.ip.sb and Cloudflare `request.cf`, selecting the best-supported city by weighted consensus; BigDataCloud reverse geocoding of IP.SB coordinates (with an OpenStreetMap Nominatim fallback) adds an agreeing district and postal code. A load-time WebRTC STUN probe reports public ICE candidates; if one differs from `/api/ip` and is not merely a dual-stack IPv4/IPv6 exit on the same network/place, the popup and visitor email show a proxy/VPN warning with both exits and their locations. A parallel DNS probe triggers bash.ws lookups and reads the result through the Worker; a resolver country mismatch adds a DNS-leak warning and DNS exit rows to the popup and email, with mixed resolvers labelled partial. It is not mounted in the anonymous `/map-*` snapshots. See the project README for the copy and privacy behavior.
- New or returning visitors (30-minute per-visitor window) send one Resend email to `2314063607@qq.com` by default. The message is rendered with a light palette and explicit `color-scheme: light` guards so its text remains readable in QQ Mail dark mode. The IP shown is the connection that triggered the alert; another IPv4/IPv6 connection from the same device can differ. Signed-in accounts can change the toggle and recipient under `个人设置 → 邮箱提醒`; the Worker secret `RESEND_API_KEY` is required for delivery. The D1 tables are additive in `0010_email_notifications.sql`.

## Required deployment changes

Apply outstanding migrations through [0007](DAILY-STATISTICS.md) before publishing the Worker. This migration is additive and preserves existing history and legacy visitor records. Legacy visit counts cannot be converted into elapsed observation time.

The Worker exports `PresenceRoom` and requires the `PRESENCE` Durable Object binding with the `presence-v1` SQLite migration declared in `wrangler.jsonc`. The implementation uses active WebSockets and a one-second timer. Active connections consume Durable Object duration; do not treat the mechanism as zero-cost hibernation.

The default scheduled-summary account is `FlandreTiamat`. Override it with `DAILY_SUMMARY_USER` if needed. Save its external AI provider, model, base URL, and API key using the existing account configuration UI. An unavailable or missing provider leaves the previous successful summary intact and records an error. The public scheduled summary excludes private devices.

Authenticated users can use `POST /api/admin/daily-summary` to generate or retry the latest scheduled 07:00 window. Successful results are reused rather than regenerated.

Configure these Worker secrets/variables for the resource panel:

- `CF_ANALYTICS_TOKEN`: a read-only Cloudflare API token with account analytics and D1 read access.
- `CF_ACCOUNT_ID`: the account to inspect.
- `CF_RESOURCE_LIMITS`: optional JSON mapping metric labels to the current account's limits. Supported labels include `Workers`, `D1 reads`, `D1 writes`, `D1 storage`, `KV reads`, `KV writes`, `KV storage`, `Durable Objects`, and `Workers AI` (neurons). Daily counters use UTC days; storage counters represent current/recent storage. Do not configure a limit with a different unit or scope.

The panel requests account-wide metrics, caches successful results for five minutes, and marks unsupported, unauthorized, or unconfigured values unavailable. Workers AI usage comes from GraphQL `aiInferenceAdaptiveGroups.sum.totalNeurons`, filtered from UTC midnight to the current time. An authorized empty result means zero usage; denied requests or missing metric fields remain unavailable. Google AI calls are not Cloudflare consumption. No hard-coded free-plan balance is presented. The [Workers AI free allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/) is 10,000 neurons per day, resetting at 00:00 UTC (08:00 Asia/Shanghai).

Sources used for the API adapter: [Workers analytics](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/), [D1 analytics](https://developers.cloudflare.com/d1/observability/metrics-analytics/), [KV analytics](https://developers.cloudflare.com/kv/observability/metrics-analytics/), and [Durable Objects analytics](https://developers.cloudflare.com/durable-objects/observability/graphql-analytics/). Verify account access and limits before relying on remaining-balance figures.

## Validation

Run `npm run build` in `frontend`, `node --test tests/geo.test.mjs tests/email-notifications.test.mjs tests/dashboard.test.mjs tests/resources.test.mjs tests/activity-time.test.mjs` in this directory, and `npx wrangler deploy --dry-run` to validate packaging. The dashboard companion tests are `node frontend/tests/tab-presence.test.mjs`, `node frontend/tests/tab-presence.mjs`, and `node frontend/tests/email-settings.mjs`.

For integration tests, apply the new migration to a prepared local database, start `npx wrangler dev --local --test-scheduled`, and set `PROBE_TEST_ORIGIN=http://127.0.0.1:8787` before running the test file. The integration tests create local visitor fixtures. The existing repository tracks a local Wrangler database; prefer an isolated `--persist-to` directory for future runs.

Run the fixture-based Playwright tests from the project directory after installing frontend dependencies. They use the built assets and intercept API calls. Chromium also runs axe-core accessibility checks.

```powershell
npm --prefix frontend run build
node frontend/node_modules/playwright/cli.js install chromium webkit firefox
npm --prefix frontend run test:ui
```

Set `PROBE_BROWSER` to `webkit` or `firefox` for the other engines. Set `PROBE_CHANNEL=msedge` only with Chromium to use installed Microsoft Edge. Set `PROBE_SCREENSHOTS=true` to save local previews in `.wrangler/ui/`.

On 2026-12-13, local unit/integration checks, frontend production build, browser smoke checks, and deployment dry-run were exercised. Local Wrangler 4.97.0 required `--compatibility-date 2026-06-08` because its bundled runtime is older than the repository's deployment compatibility date; the deployment configuration was left unchanged. Cloudflare `whoami` failed while refreshing the OAuth token with HTTP 400 and reported not logged in. No remote migration, deployment, real Google AI call, or live account metrics verification was performed during this validation.

### Subsequent live verification

After the user renewed OAuth, remote migration `0005_dashboard.sql` was applied. Migration `0004` was recorded as applied only after verifying its existing column and index. Worker version `087c8949-089c-4583-b9ef-dceb0f22dc4e` was deployed with both cron schedules. Monitoring secrets were installed from the user-provided local credential file without copying secret values into source or documentation.

The user confirmed the Free plan. `CF_RESOURCE_LIMITS` now specifies Workers 100,000 requests/day, D1 5,000,000 rows read/day and 100,000 rows written/day, D1 storage 5 GB, KV 100,000 reads/day and 1,000 writes/day, KV storage 1 GB, and Durable Objects 100,000 requests/day. Storage uses decimal GB. These are configured plan limits, not an automatic billing-plan discovery; update them if the plan changes. Sources: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [KV pricing](https://developers.cloudflare.com/kv/platform/pricing/), and [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

Live checks on the custom domain passed for public routes, anonymous admin rejection, authenticated resource metrics and remaining limits, WebSocket presence, shared browser identity across tabs, logout, and mobile rendering. The first persisted daily summary was successfully generated using the saved Google configuration. `tests/live-smoke.cjs` records the browser scenario. Workers AI usage was unavailable in that initial deployment.

After the token's billing permission was updated, the subscriptions endpoint became readable. It returned Free plan subscriptions without billing-period start/end values; this does not establish a paid Workers billing cycle. The configured daily limits continue to follow the user's confirmed Free plan. The same token successfully queried `aiInferenceAdaptiveGroups.sum.totalNeurons`; no additional Workers AI execution key is required for this analytics query.

Worker version `5fe16bf0-2c5c-4184-b072-47bce28cfca9` added neuron usage, with `Workers AI: 10000` added to the deployed limits configuration. The frontend build and eleven unit tests passed; the optional local integration case was skipped for this update. Live browser verification on the custom domain confirmed the Workers AI row was available with 0 used and 10,000 remaining, alongside all eight existing metrics. Login/logout, presence, and mobile layout checks also passed. These values describe the verification time, not a permanent account balance.

### Activity timestamp correction

The phone chart investigation found stored Settings sessions spanning years, including future endpoints. Clipping these rows before validation filled every selected range and obscured ordinary application sessions. Generic `unknown` rows and delayed sessions spanning known screen-off periods also inflated usage.

Version `023e1443-cd6c-457b-8d22-be9db25effcf` added timestamp validation, excluded unknown application labels, preserved idle gaps during ingestion merges, and subtracted recorded screen-off intervals from charts and scheduled summaries. Existing raw rows were preserved. Nineteen unit tests and the frontend build passed; the optional local integration case was skipped. `tests/live-activity.cjs` verified chart rendering and live API results: Settings and unknown usage were zero in the reproduced one-hour range, and the known screen-off subrange had zero device usage. The broader presence smoke test timed out while waiting for a foreground visitor, before reaching resource checks; it did not establish a presence regression or pass for this update. Historical periods without screen-state evidence remain limited by the original client reports.

### Device colors and daily breakdowns

Version `5c1d5fbf-f7e2-492c-9dba-4b69546713f6` deployed fixed device colors, device-specific application rankings, and daily stacked bars. Twenty unit tests passed, including same-name applications on different devices and Shanghai midnight splits; the optional local integration case was skipped. The production build passed. `tests/chart-colors.cjs` passed locally and against deployed assets with intercepted chart fixtures, checking all three public device colors, application labels, 50/25/25 stack proportions, and mobile overflow. A separate live API check verified application/device totals and daily breakdown totals against actual data.

## Fingerprint-assisted visitor grouping

FingerprintJS 5.3.0 is pinned, bundled locally, and licensed under MIT. Its optional monitoring is disabled. Collection runs asynchronously with a eight-second timeout; two independent acquisitions must agree for each strong group. Canvas, WebGL, offline audio, and font/measurement results are SHA-256 hashed before submission. Error/status values and unavailable sources do not count as matching evidence. Environment hints are hashed separately; no canvas image, audio recording, or font list is uploaded.

`POST /api/visitor/fingerprint` requires the existing visitor credential, accepts version 1 component digests with a 4 KB payload limit, and permits one submission per credential per minute. The Worker adds its own browser/platform parsing and available Cloudflare HTTP/TLS, ASN, country and client-hint diagnostics. Network information never establishes identity and is not a matching requirement. JA3/JA4 and commercial APIs are not required. The server HMACs client digests using `FINGERPRINT_HMAC_KEY` before storage.

At least three strong groups must exactly match a unique reference with the same browser family and OS, without any conflict in the available strong groups. Indexed lookup stops at 51 candidates and declines ambiguous/excessive sets. No transitive matching is performed. Only the reference's original credential can refresh it; matched members cannot expand the group's baseline. This is heuristic association, not authentication or a calibrated probability. Spoofed client attributes cannot be made trustworthy by hashing them.

`FINGERPRINT_MODE` supports `diagnostic` (collect and evaluate without changing public grouping), `enabled` (group display and union counting), and any other value (disabled). Missing HMAC configuration disables submissions. An additive migration, `0006_fingerprint_groups.sql`, must precede deployment. Install a randomly generated server secret; never reuse the documented local test key. Keep the mode disabled if migration is unavailable. Returning to disabled restores credential-based display without deleting profiles.

The presence coordinator serializes matching/splitting, tracks group time once per confirmed one-second tick, and retains the original per-credential counters. Durable checkpoints apply profile and group increments idempotently. Group time starts after association; prior per-member time is labeled historical and not summed into the group. Historical groups are not retrospectively redistributed after a split. Recent visitors are ranked by group before applying the list limit. IP access remains authenticated, including nested WebSocket members.

Administrator-only `GET /api/visitor/fingerprint/details?groupId=...` exposes member/profile and request-context diagnostics, not credentials or component digests. `POST /api/visitor/fingerprint/split` accepts `visitorId`, removes membership and permanently blocks automatic reassociation for that credential. These operations are API-only. Same-browser matching never restores login, nickname editing, or avatar ownership. Preexisting profiles without fingerprints remain independent, even when IP addresses match.

The scheduled cleanup retains observations for 90 days; each credential has at most three stored versions. Expired matching baselines lose their component data while group counters and member history remain. Per-credential rate limiting does not prevent a client from obtaining new credentials; this feature is not an anti-bot system. Identical managed devices and browser spoofing can still collide; private modes that randomize/suppress enough features remain separate.

Validation: run the existing unit tests plus `tests/fingerprint-match.test.mjs`. `tests/fingerprint-integration.mjs` uses `PROBE_TEST_ORIGIN` (default isolated local port 8791) and exercises actual D1/DO grouping, throttling, ownership, privacy, union timing and administrator split. It creates synthetic visitors, so prefer the isolated local database. `tests/fingerprint-browser.cjs` uses `PROBE_PLAYWRIGHT` and Edge to test real signal collection, new private contexts, group continuity and mobile layout. A real VPN change and browser-version upgrade require separate manual environments and are not inferred from these tests.


### Fingerprint rollout verification

Version `ddc7d0d3-3115-4c94-9ded-8f0ba11d8847` enabled fingerprint grouping after migration 0006 and a successful diagnostic deployment (`47cd2663-8f3b-48a8-ad7c-0e8cbafffb6e`). The HMAC secret was generated locally and installed without writing it into source. The production build, deployment dry-run, 25 unit cases, separate existing local presence/privacy integration, and the new D1/DO fingerprint integration passed. Real Edge private-context recreation passed against both isolated local storage and the live custom domain, including actual component collection and mobile layout. Diagnostic production D1 inspection confirmed stored observations before activation. Actual VPN changes, browser upgrades and other browser engines were not exercised.

The new collector chunk is 36.02 KiB (15.98 KiB gzip) and loads asynchronously. Matching occurs once per page session with a one-minute credential throttle; existing one-second presence broadcasts remain the dominant ongoing realtime workload. No claim of zero cost or measured long-term free-tier fit is made from this short verification. The bundled MIT notice is served at `/fingerprintjs-LICENSE.txt`.

- The Cloudflare resource panel shows each configured usage limit as a donut chart. The colored arc is the used share, the muted arc is the remaining share, and each card retains used, total, and remaining values. Usage beyond a limit is marked. When a limit is missing or a metric cannot be fetched, the chart shows unavailable rather than implying zero usage.


### Visit duration and address display

Apply migration `0009_visitor_visit.sql` before deployment. The coordinator counts foreground and background separately per browser credential and matched group. Foreground takes priority across tabs. Unknown time is excluded. Legacy totals remain unsplit. Gaps over 30 seconds start a new visit. The latest visit is saved with the existing observation checkpoint. Older profiles show a dash until timed. Signed-in viewers can see the last IPv4 observed for the same credential alongside an IPv6 connection. This historical address may belong to another network. No external IP lookup is performed.
