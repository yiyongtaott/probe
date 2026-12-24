# Probe Worker and Dashboard

Cloudflare Worker API and Vue 3 dashboard for cross-device activity monitoring, chat, history, visitor statistics, and AI summaries. Reports arrive from the [Windows reporter](../c/README.md) and [Flutter Probe client](../flutter/README.md).

## Layout

| Path | Responsibility |
| --- | --- |
| `worker.js` | Re-exports the Worker implementation. |
| `src/worker-core.js` | API handlers, route dispatch, D1 access, session merging, and scheduled cleanup. |
| `src/statistics.js` | Daily settlement, historical corrections, backfill and chart queries. |
| `frontend/src/` | Vue components and composables for the [dashboard](docs/DASHBOARD.md#presentation). |
| `frontend/media/` | [Image/music catalog, artwork, and personal resource management](frontend/media/README.md). |
| `frontend/art/` | Reproducible pixel landscapes and device sprites. |
| `frontend/tests/` | Static asset limits and browser tests. |
| `frontend/dist/` | Generated dashboard assets served by the `ASSETS` binding. |
| `frontend/public/` | Static assets, including robots.txt and sitemap.xml. |
| `migrations/` | D1 schema migrations. |
| `wrangler.jsonc` | Worker name, bindings, asset configuration, and four Cron schedules. |

## Local development

Run from this directory. Install Node.js/npm and make Wrangler available through `npx`.

```powershell
Push-Location frontend
npm ci
npm run build
Pop-Location
npx wrangler dev
```

For hot reload, keep Wrangler running on port 8787 and run `npm run dev` in `frontend/` in a second terminal. Vite proxies `/api` to Wrangler. Build `frontend/dist/` before starting Wrangler with the asset binding.

A fresh local D1 database needs the base schema. The repository includes `flandre-db.sql`, a data export rather than a schema-only fixture; inspect it before importing locally. Apply subsequent migrations according to that database's existing schema. See the [development guide](docs/DEVELOPMENT.md) for storage and migration details.

## Image storage and Cloudflare Free limits

Keep public artwork in `frontend/src/assets/` for Vite imports or in `frontend/public/` for stable URLs such as `/images/banner.webp`. Build and deploy to publish changes. The `ASSETS` binding serves the files in `frontend/dist/` separately from the Worker script. A collection of images can exceed 64 MiB in total. [Direct static asset requests](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) are free and unlimited and use no D1 reads.

| Resource | Free limit | Project measurement on 2026-12-15 |
| --- | --- | --- |
| [Worker bundle](https://developers.cloudflare.com/workers/platform/limits/#worker-size) | 64 MiB uncompressed | 125.32 KiB |
| [Static assets](https://developers.cloudflare.com/workers/platform/limits/#static-assets) | 20,000 files per version, 25 MiB per file | 15 files totaling 383.54 KiB, largest 163.72 KiB |
| [D1 storage](https://developers.cloudflare.com/d1/platform/limits/) | 500 MB per database, 5 GB per account | 53 MB in `flandre-db` |
| [D1 reads and writes](https://developers.cloudflare.com/d1/platform/pricing/) | 5 million rows read and 100,000 rows written per account per day | 1,242,575 rows read and 19,607 rows written in `flandre-db` over the preceding 24 hours |

The 2026-12-24 production build contains 33 files under `frontend/dist/`
(about 1.38 MiB), largest 246 KiB. `wrangler deploy --dry-run` reported a
173.79 KiB Worker upload (45.36 KiB gzip) with the new social image, manifest,
and generated app icons present. These are local build measurements, not a
remote deployment.

D1 daily quotas reset at 00:00 UTC (08:00 Beijing time). The rolling 24-hour sample above covers one database. Use the signed-in resource panel for account-wide usage since the reset.

Uploaded avatars use D1. The dashboard crops them to 128 × 128 PNGs with a 64 KB cap. D1 limits each row, string or BLOB to 2,000,000 bytes. For a future gallery with frequent uploads, consider [R2 object storage](https://developers.cloudflare.com/r2/pricing/) and keep image metadata in D1. This project has no R2 binding.

Run these checks from this directory. The build checks asset count and individual file sizes. Wrangler reports the uncompressed bundle as `Total Upload`. The last command requires Cloudflare access and reads database statistics.

```powershell
npm --prefix frontend run build
npx wrangler deploy --dry-run
npx wrangler d1 info flandre-db
```

## Bottom music player

The main dashboard includes `frontend/src/components/MusicPlayer.vue`, a Sakura-inspired glass music dock with a rotating record, playlist, playback controls, seek bar and volume. It follows the light/dark theme and supports a compact mobile layout and reduced motion. Game-map pages display the same dock as part of the captured homepage; they never load or play audio.

The music bar displays only the track title and artist, without the station/game tagline. Main navigation labels are Chinese at every screen size.

The playlist supports list/single-track/off loop modes, shuffle, per-track favorites with a favorites-only filter, a 15/30/60/90-minute sleep timer, an end-of-track timer, and search once more than seven tracks are available. The selected track, loop mode, shuffle preference, and favorites are remembered in browser storage. Media Session metadata and play/pause/previous/next/seek handlers expose the same controls to the operating system. A sleep-timer countdown is shown beside the current track, and playback still requires a user action.

Images and music metadata are managed together in [`frontend/media/`](frontend/media/README.md). The default playlist contains seven tracks from Steam App 2873080. "A Joyful Moment" is the default first track; "ED The Final Act" is the last default track. Between them are "Unease", "Mind's Journey", "Time for Small Talk", "Just You" and "May This Moment Last Forever". The user confirmed Unease after listening and specified the new first/last tracks through [this Bilibili soundtrack collection](https://www.bilibili.com/video/BV1n9gwzHEXD/). Personal audio can still be added in settings. Design reference: [Sakura blog theme](https://github.com/mashirozx/Sakura).

The `图片与音乐` settings tab accepts personal HTTPS links and local image/audio files. Links persist only in the current browser; local files last until refresh and are not uploaded. The player does not request audio before a playback action and never proxies or stores music in Worker, D1, KV, R2, or Static Assets. Only its UI and catalog metadata are bundled. See the resource guide for adding artwork and music for all visitors.

The playlist includes a direct resource-management action and scrolls within the available screen height. Selection follows the song's ID, so removing an earlier personal song preserves the current track. A separate `/visual-preview.html` page compares official illustration and color directions without changing the main dashboard; its images remain external.

## Wallpaper, appearance, focus, and local tools

The header image button opens a wallpaper picker with bundled artwork and personal images. The picker is part of the main bundle and stays mounted so the header button opens immediately on a cold page load. A chosen wallpaper is fixed across refreshes, favorites can be filtered, and "follow theme" restores the light/dark defaults. Auto-rotation is on by default, advances every 15 seconds while the page is visible, and can be stopped from the same dialog or the command palette. Before switching, the next wallpaper image is decoded and crossfades over the current background so the page does not flash dark while an image loads. Local object-URL images remain session-only.

`个人设置 → 外观` offers dark, light, and system-following themes. The inline head script resolves the stored mode before Vue mounts so the initial paint does not flash the wrong palette. The header theme button switches to an explicit dark/light mode.

`专注计时` in the header provides 15/25/50/90-minute presets plus a custom 1–240-minute duration, a progress ring, an optional task label, today's completed-session count, pause/reset, optional browser notifications, and a button that asks the existing music dock to start playback. A completed focus session offers a break (five minutes by default, adjustable to 5/10/15), and a completed break offers the next focus round; break time is never counted as focus time. At zero the timer stops and marks the phase complete; a focus phase is added to today's count and minutes, a break phase is not. A browser notification is sent only when enabled and permitted; nothing auto-starts and the focus timer does not stop music. Closing the page does not ring in the background; reopening after the deadline records the completion. Active state and recent sessions are restored from browser storage after a refresh.

The activity statistics heading can render a 1080 x 1350 report card locally. It supports PNG download, a text summary, and the browser's file-share sheet when available; nothing is uploaded by the dashboard.

The history and sleep sections export UTF-8 CSV locally; the daily brief dialog can copy its raw summary. LAN details remain hidden from anonymous history search and export until sign-in.

`Ctrl+K` / `Cmd+K` or the header search button opens a command palette for section jumps and local tools: wallpaper picker and auto-rotation, focus timer, settings, appearance and media settings, activity share card, theme switch, zen mode, and music play/pause. Arrow keys and Enter operate the list; it never performs a server write.

The build also ships `/manifest.webmanifest` with history, statistics, sleep, and chat shortcuts, 192/512 PNG app icons, and an Apple touch icon generated from the pixel Probe mark. No service worker is registered; API data remains network-only.

## Scarlet game entrance

The `摧毁本站` button plays the lazy-loaded `ScarletEntry.vue` directly over the current dashboard. Its transparent scene preserves the visible page while `src/scarlet/theme.js` continuously blends the actual card, navigation, player and wallpaper colors toward a scarlet palette. It samples the two palettes once, then drives paused Web Animations on visible elements from the scene clock, avoiding per-frame invalidation of inherited palette variables throughout off-screen charts. The saved light/dark preference stays intact. Escape or the cancel action restores the palette and launcher focus; keyboard focus remains within the scene during playback. The sequence enters the existing Sprite Fusion game in the same tab after 2 seconds of visible playback, with the full animation timeline compressed proportionally, preserving the public anonymous `/map-dark` or `/map-light` snapshot as its game target. Returning through the browser's back/forward cache restores the original dashboard colors. Timing begins after the first rendered frames and pauses while the tab is hidden. A skip link is available throughout.

The animation depicts scarlet mist, crystal wings, a targeted eye, and a fractured boundary. Use `/scarlet-entry?theme=dark&preview=1&motion=full` for a separate persistent preview with replay and an explicit game link. The dashboard launcher requests full animation; a visible control allows reduced motion. Direct entry URLs without `motion=full` honor the system preference while preserving the same viewing time. Embedded playback preserves the dashboard's title and robots metadata. This is a themed interpretation, not a claim about the original story's cause of the Scarlet Mist Incident.

The external game currently provides no supported destruction-progress or theme-control interface to this dashboard, and its frame policy excludes the public dashboard origin. Consequently, in-game color recovery based on real destruction progress is not implemented. Loading/extraction progress is not used as a substitute. See [integration findings and limitations](docs/SCARLET-GAME-INTEGRATION.md).

The `/map-dark` and `/map-light` targets now render the homepage presentation: current artwork, avatar, mascot, full navigation, music dock, public chat and visitor panels. They remain anonymous snapshots with no login restoration, reporting, WebSocket or audio requests. Artwork comes from Static Assets through the generated `game-media.json` manifest and is embedded in the snapshot, fixing relative image URLs under the game's proxy. Original pixel landscapes are no longer imported into the Worker. See [homepage game maps](docs/GAME-MAPS.md) for caching, resource limits and verification.

The entrance is rendered on every animation frame from one continuous clock. `src/scarlet/renderer.js` draws procedural fog, embers, lens movement and an expanding shockwave with WebGL2, with a Canvas 2D fallback. `src/scarlet/choreography.js` continuously reveals the wings, rotates the magic circles, targets and collapses the eye, grows crack paths and disperses shards. Four stage classes only control status text. Background resolution is bounded and can decrease after sustained slow frames; vector art and UI remain sharp. There are no new image/audio files or database calls.

Architecture reference: [FrostNovaOrg/world-execute-web](https://github.com/FrostNovaOrg/world-execute-web), commit `29aefca50e40c14498420e1c6e1f3a1037727e17`, whose README credits Claude Opus 5.5 Max. The separate local checkout is at `../reference-world-execute-web/` and is not part of this dashboard's Git commit or deployment. The reviewed parts are `src/player/player.js` (frame clock), `src/engine/timeline.js` and `math.js` (time sampling and interpolation), and `src/player/quality.js` (resolution budgets). The dashboard renderer is independently implemented and does not import the reference project, its assets, music or scene code.

After building, run `npm --prefix frontend run test:ui` and `node frontend/tests/scarlet-entry.mjs` with Wrangler available on port 8787; set `PROBE_CHANNEL=msedge` when using the installed Edge browser. Dashboard tests verify same-page playback, visible underlying content, continuous palette changes in both themes, focus containment, cancellation, metadata preservation, restoration after cached navigation and both same-tab game destinations. The standalone test checks replay, responsive layouts, full viewing time, visibility pause/resume, actual pixel changes within a status stage even with system CSS animation reduced, the Canvas fallback and the absence of dashboard API requests. External game navigation is intercepted in both suites.

## Tab presence companion and visitor email alerts

The main dashboard mounts `TabPresence.vue` (not the anonymous `/map-*` snapshots). When the tab becomes hidden, `document.title` switches to one of several playful variants such as `别走…`, `回来。` or `我在你身后`, and restores on return. The first return shows a glass card with high-resolution Priestess artwork (`frontend/src/assets/priestess.webp`, a 1280 × 720 WebP adapted from the [Bilibili artwork post](https://www.bilibili.com/opus/1054482430477467655)) and a message chosen from local-time categories (late night, breakfast, lunch, dinner, or daytime). On the second and later returns, the browser calls the same-origin `GET /api/geo` endpoint (no geolocation permission). The Worker queries VORE, Taobao, Tencent IP2City, zxinc, ipwho.is, IP2Location and api.ip.sb in parallel, adds Cloudflare `request.cf` as a local candidate, and selects the best-supported city by weighted consensus with provider-priority tie-breaking. When IP.SB supplies coordinates, BigDataCloud reverse geocoding (with an OpenStreetMap Nominatim fallback) adds a district and postal code when they agree with the winning city; reverse lookups are cached at the edge by coordinates. The endpoint uses `CF-Connecting-IP` by default and accepts a validated public `ip` query only for WebRTC leak lookups; private/reserved addresses are rejected. It caches per IP for ten minutes and returns a merged Chinese place, district and network detail when available; failures fall back to generic messages.

At page load the browser also runs a best-effort WebRTC ICE/STUN probe (`frontend/src/utils/webrtcLeak.js`) and sends only public candidate IPs with the visitor-init request. If any candidate differs from the HTTP exit (`GET /api/ip`) and its geolocation/network indicates a different exit rather than a dual-stack IPv4/IPv6 address on the same network/place, the site treats it as a proxy/VPN leak: the popup replaces the normal card with a `开着梯子访问被发现了`-style warning that lists both the access exit and the WebRTC exit with their IP addresses and aggregated locations. The visitor email does the same, including both exits and a clear proxy/VPN warning. Private, loopback and placeholder addresses are discarded. This detects split-tunnel/WebRTC leaks; a full-tunnel VPN, blocked STUN, or a browser without WebRTC can legitimately expose only one exit. In parallel, `frontend/src/utils/dnsLeak.js` requests a fresh test ID through `GET /api/dnsleak/id`, triggers a few unique `*.bash.ws` DNS lookups from the browser, and polls `GET /api/dnsleak/result?id=...`; the Worker reads the bash.ws report and keeps at most two public resolver IPs. When both matching and mismatching resolvers are seen, one of each is returned so the warning is labelled partial instead of implying all DNS is outside the access country. Only resolver IPs are sent with visitor init. The Worker looks up each resolver and compares its country with the access exit; a mismatch is reported as a DNS leak. The popup and email then list the access exit and DNS resolver exits with their addresses and a DNS-leak warning. Browser DNS lookups go directly to the unique bash.ws probe labels; result polling goes through the Worker. Browsers using DoH, blocked probes, or resolvers in the same country can return no distinct DNS-leak evidence. If `navigator.getBattery()` reports a level below 10% while not charging, a probabilistic battery warning replaces that return's time or location card. Cards auto-dismiss, can be closed manually, use the existing theme variables and honor reduced motion, and the copy catalog lives in `frontend/src/utils/tabPresence.js`.

Visitor arrival emails are sent from the Worker through Resend. A new visitor profile or a returning profile unseen for at least 30 minutes triggers one notification to `2314063607@qq.com` by default; `visitor_notify_state` throttles repeats per visitor for 30 minutes. The email includes visitor name, Asia/Shanghai time, IP, Cloudflare-provided region/city/postal code, network/organization, browser/OS summary and referrer. When WebRTC reveals another public exit, the email subject and body include a proxy/VPN warning plus both the access exit and the WebRTC exit with their looked-up locations. A DNS leak (resolver country differs from the access exit) adds DNS resolver rows and a DNS warning; when a WebRTC leak is already present, DNS resolver rows are included as additional context. Mixed matching/mismatching resolvers are labelled as a partial DNS leak. The HTML message uses an explicit light palette, a `color-scheme: light` declaration and dark-mode media-query guards so QQ Mail does not render dark text on a dark card. It also states that the displayed IP is the connection that triggered the alert, which can differ from another IPv4/IPv6 connection used by the same device. Signed-in users can open `个人设置 → 邮箱提醒` to toggle notifications and change the recipient; settings live per account in `user_email_settings`. Configure the Worker secret `RESEND_API_KEY` (and optionally `RESEND_FROM`, default `FlandreTiamat <probe@flandretiamat.dpdns.org>`). Without the secret, visitor initialization still succeeds and email delivery is skipped. `src/email.js` owns schema creation, validation and delivery; `migrations/0010_email_notifications.sql` records the two additive tables. Privacy note: the WebRTC probe contacts STUN servers directly from the browser and reports only public candidate IPs; the DNS probe contacts unique bash.ws labels directly from the browser, while the Worker reads the test report and receives only public resolver IPs; third-party IP provider requests are made by the Worker, not directly by the browser. For district detail the Worker sends the queried IP to Tencent IP2City and sends IP.SB's approximate coordinates to BigDataCloud, or OpenStreetMap Nominatim when BigDataCloud fails, for reverse geocoding.

## Configuration and deployment

The checked-in configuration names the Worker `blog`, uses compatibility date `2026-06-15` with `nodejs_compat`, and runs four jobs listed in [Daily statistics](docs/DAILY-STATISTICS.md). Bindings are `DB` (D1 database `flandre-db`), `AI` (Workers AI), `ASSETS`, and `CHAT_KV`/`DEVICE_KV` (both configured for the same KV namespace). Read actual identifiers from `wrangler.jsonc`.

Clients and frontend metadata reference [the public dashboard](https://flandretiamat.dpdns.org/). Cloudflare manages the custom domain mapping outside `wrangler.jsonc`.

Before publishing, verify that the live D1 schema supports migrations through `0010_email_notifications.sql`; the new tables are also created lazily by the Worker when first needed. Migration tracking can differ from the schema after manual updates; inspect existing columns before repeating non-idempotent `ALTER TABLE` statements. Build the dashboard and deploy the Worker with existing variables preserved. Put the Resend key in a Worker secret rather than source:

```powershell
npx wrangler secret put RESEND_API_KEY
npx wrangler deploy --keep-vars
```

```powershell
Push-Location frontend
npm run build
Pop-Location
npx wrangler deploy --keep-vars
```

Deployment and D1 migration are separate operations. A normal frontend change does not require a remote migration or data reset.

## Further reading

- [2026-12-16 release and production verification](docs/RELEASE-2026-12-16.md)
- [Site review, visual material sources, and suggested features](docs/SITE-REVIEW-2026-12-16.md)
- [Continuous optimization log, 2026-12-24](docs/OPTIMIZATION-LOG-2026-12-24.md)
- [Seeded local preview](docs/LOCAL-PREVIEW.md)
- [API, storage, validation, and troubleshooting](docs/DEVELOPMENT.md)
- [Dashboard analytics, presence, and deployment configuration](docs/DASHBOARD.md)
- [SEO maintenance](seo.md)
- [Workspace directory](../要求/README.md)
