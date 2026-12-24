# Continuous optimization log — 2026-12-24

## Objective

Review the FlandreTiamat dashboard, collect practical improvement ideas, implement
the strongest low-risk ones locally, and leave the deployment decision to the
owner. The initial pass stopped at **2026-12-24 05:00 Asia/Shanghai** with no
remote deployment or D1 migration.

## Owner follow-up

After reviewing the first pass, the owner requested custom focus durations, an
explicit zero-state explanation, default 5-second wallpaper rotation, and
deployment/push. Those changes are included below; the initial pass ended at
05:00, and this follow-up was applied during the next review session.

A later review changed default rotation to **15 seconds** and fixed two wallpaper
UX issues:

- On a cold page load, the wallpaper picker chunk was lazy-loaded with a 2-second
  polling timeout. Clicking the header button while the chunk took longer than
  2 seconds to arrive (or while `wallpapersLoading` was true) dropped the click
  entirely. `WallpaperPicker` is now bundled in the main entry and mounted on
  startup, so the header button opens synchronously on the first click.
- Wallpaper crossfades previously started CSS opacity transitions before the
  new image finished downloading/decoding, and faded/unmounted the old image
  at the same time. `desktop.js` now decodes the next image before updating
  the displayed URL, and `CrossfadeImage.vue` keeps the previous `<img>` opaque
  underneath the incoming `<img>` until its crossfade finishes, removing it via
  a JS timer after the transition duration rather than unmounting it early.

## Review method

- Inspected the production Vue build, Worker asset policy, dashboard documentation,
  and the dated [site review](SITE-REVIEW-2026-12-16.md).
- Used the production build with deterministic API fixtures for browser checks
  and an isolated synthetic preview at `http://127.0.0.1:8790` for manual review.
  The tracked local D1 state was left untouched.
- Kept personal media browser-only. No new audio or image collection is uploaded
  to Worker, D1, KV, R2, or Static Assets.
- Checked each change with the production build and the existing Playwright
  dashboard suite, including accessibility and responsive-width checks.

## Suggestions and disposition

| # | Suggestion | Why it matters | Status |
| --- | --- | --- | --- |
| 1 | Wallpaper picker with thumbnails, favorites, fixed selection, and remembered choice | Replaces blind cycling; makes the visual identity intentional and persistent. | Implemented |
| 2 | Music sleep timer, loop modes, shuffle, favorites, remembered track, and Media Session integration | Supports quiet listening, varied playback, and operating-system media controls without uploading audio. | Implemented |
| 3 | Shareable activity card rendered locally | Turns existing statistics into a useful visual artifact; export stays in the browser. | Implemented |
| 4 | Playlist search for larger personal libraries | The player supports up to 100 browser resources; finding a track by title or artist should not require scrolling. | Implemented |
| 5 | Default-on automatic wallpaper rotation with a visible pause control | Default rotation (settled at 15 seconds after review); a visible pause control remains in the picker and command palette. | Implemented |
| 6 | Focus timer with custom duration, break phase, and optional ambient playback | Connects the music dock to a small productivity workflow; browser-only. | Implemented |
| 7 | System-following theme mode | Avoids forcing dark mode when the operating system already expresses a preference. | Implemented |
| 8 | CSV export for the selected history page and the sleep trend | Useful for offline analysis; history export states its page limit and sleep export uses Beijing clock times. | Implemented |
| 9 | Command palette for section jumps and local tools | Long dashboards benefit from keyboard-first navigation and discoverability of new tools. | Implemented |
| 10 | Open Graph image and richer share metadata | Improves link previews; requires a stable public image asset. | Implemented |
| 11 | Current-page history search | The default history page can hold up to 80 rows; filtering by window, device, or network text is faster than scanning. | Implemented |
| 12 | Remove unused font packages | Space Grotesk and Pixelify Sans were declared but not referenced; their public license files were extra static assets. | Implemented |
| 13 | Web app manifest, generated app icons, and section shortcuts | Gives mobile and desktop browsers a proper name, theme color, home-screen icon, and quick section entries. | Implemented |
| 14 | Preload the bundled font and hero mascot | Both are needed for the initial dashboard and can be discovered earlier. | Implemented |
| 15 | Lazy-load the authenticated resource panel | Anonymous visitors do not need its component or styles; it now loads after sign-in. | Implemented |
| 16 | Defer dialog-only component code | Settings, wallpaper, share, and command-palette code is used only after an explicit action; splitting it reduces the initial script and stylesheet. | Implemented |
| 17 | Friend links / guest messages | Existing chat already covers guest messages; friend links need maintained content. | Deferred |

## Implemented details

### Wallpaper picker

- `frontend/media/library.js` now owns a stable wallpaper catalog, a persisted
  fixed selection, and persisted favorites. Theme defaults remain first in the
  automatic rotation, so the previous dark -> light -> extra-artwork order is
  preserved.
- Automatic rotation is enabled by default at a 15-second interval. Selecting a
  wallpaper or following the theme stops rotation; the picker and command
  palette can resume or pause it.
- `WallpaperPicker.vue` exposes thumbnail selection, favorite filtering,
  "follow theme", and random selection. Fixed selections survive refresh;
  local object-URL images are intentionally session-only.
- The header image button opens the picker. `MediaSettings.vue` uses the same
  selection API, so "use" in personal media and the picker cannot diverge.

### Music player

- Added list/single/off loop modes, shuffle with a remaining-track queue,
  per-track favorites with a favorites-only filter, a 15/30/60/90-minute sleep
  timer, an "end of track" timer, and a visible countdown.
- Selected track, loop mode, shuffle, and favorites are remembered in browser
  storage. The player still never requests audio until a playback action.
- Added Media Session metadata and play/pause/previous/next/seek handlers.
- Added playlist search when more than seven tracks are present.

### Activity share card

- `ActivityShareDialog.vue` renders a 1080 x 1350 PNG locally with the current
  range, total duration, device shares, and top five applications/windows.
- The card offers PNG download, a copyable text summary, and a clear statement
  that no data is uploaded. It also offers the browser file-share sheet when
  available. The anonymous `/map-*` snapshots do not show the action.

### Additional polish

- The history heading exports the currently loaded page as UTF-8 CSV with a
  BOM, escaped fields, a Beijing timestamp, and the device label. The action is
  disabled until rows are available.
- The sleep trend exports valid nights as UTF-8 CSV with Beijing clock times,
  duration in minutes and hours, confidence, and source. Missing nights are
  excluded rather than emitted as misleading zero-length rows.
- Appearance settings add dark, light, and system-following modes. The inline
  head script resolves the stored mode before Vue mounts, avoiding a wrong-theme
  flash. The header theme toggle remains a one-click dark/light switch.
- The focus timer persists its phase, focus and break durations, remaining time,
  running state, and notification preference, plus an optional task label and
  recent completed focus sessions. A finished focus session offers a break
  (5/10/15 minutes, default 5); break time is not counted as focus time. It can
  request the music dock to play through a same-page event.
- Focus and break durations accept a custom 1–240-minute value in addition to
  the presets. At zero the timer stops and marks the phase complete; a focus
  phase is added to today's count and minutes, a break phase is not. A browser
  notification is sent only when enabled and permitted. Nothing auto-starts and
  the music player is not stopped by the focus timer.
- The command palette (`Ctrl/Cmd+K` or the header search button) filters section
  jumps and local tools, supports arrow-key selection and Enter, and never
  performs a server write. It can also open the activity share card and the
  appearance or media settings tabs directly, and toggle wallpaper rotation.
- `OverlayDialog` ignores duplicate open/close calls, and the command palette
  keeps the active option scrolled into view during keyboard navigation.
- The history page can filter the currently loaded rows by window, device,
  WiFi, LAN, or battery text. CSV export follows the visible filtered result.
  The LAN field remains hidden from anonymous search and CSV output until the
  visitor signs in, matching the existing table column policy.
- A generated 1200 x 630 Open Graph / Twitter image uses the default dark
  artwork and site copy. The generation script is optional; the JPEG is
  committed and served as a static asset.
- Decorative images now use asynchronous decoding; the activity card and
  wallpaper thumbnails keep lazy loading where appropriate.
- Removed the unused Space Grotesk and Pixelify Sans font dependencies and
  their public license files. JetBrains Mono remains the only bundled font.
- Added `/manifest.webmanifest`, 192/512 PNG icons, and an Apple touch icon
  generated from the Probe mark, plus history/statistics/sleep/chat shortcuts.
  No service worker is registered; API data remains network-only.
- The Vite build now preloads the hashed JetBrains Mono WOFF2 file and the
  hero mascot image from the generated HTML.
- The resource panel is an async component rendered only for signed-in users;
  its script and CSS load after authentication.
- The chat input is capped at 500 characters on the client; the Worker remains
  the authority for accepted message content.
- The daily brief dialog can copy its raw summary text without another API
  request.
- Settings, activity-share, and command-palette code loads on first use;
  wallpaper-picker code is bundled and mounted immediately so the header
  button responds on the first cold-load click. The initial production script
  dropped from 260.48 KB to 243.18 KB (99.73 KB to 93.54 KB gzip), and the initial
  stylesheet dropped from 69.71 KB to 61.20 KB (13.24 KB gzip). The focus timer
  stays mounted because it owns background timing; the command palette's global
  shortcut listener lives in `App.vue`.

## Validation

Run from `blog-wrangler/frontend`:

```powershell
npm run build
$env:PROBE_BROWSER='chromium'
$env:PROBE_CHANNEL='msedge'
node tests/dashboard.mjs
```

The dashboard suite exercises the wallpaper picker, default 15-second rotation,
favorites persistence, music loop, shuffle and sleep controls, playlist search,
the generated activity card, history and sleep CSV downloads, system-theme
changes, custom focus durations and zero state, the break phase, the daily-brief
copy action, the command palette, manifest shortcuts, first-click wallpaper
opening, slow-image decode-before-swap, 15-second rotation timing, and the
existing responsive, accessibility, API, and game-snapshot checks.

`npx wrangler deploy --dry-run` was also run from `blog-wrangler/`; it reported
a 173.79 KiB Worker upload (45.36 KiB gzip) and did not deploy.

The backend unit run passed 56 of 57 cases with the optional local integration
case skipped; the frontend unit run passed all 17 cases. The dashboard suite
also passed with `PROBE_SCREENSHOTS=true`. The visitor-email settings,
tab-presence, and standalone Scarlet entry browser checks also passed. The
standalone Scarlet check now waits only for the stable final stage in its
real-time pass; deterministic paused-page checks cover the intermediate phase
transitions. This avoids headless browser animation-frame stalls.

The seeded preview returned HTTP 200 for `/api/sync`, `/api/history`,
`/api/activity-stats`, `/api/sleep`, `/api/visitor-stats`, and
`/api/daily-summary`; the dashboard loaded with three synthetic devices online
and no console errors.

## Open questions for the owner

- Should a fixed wallpaper override the light/dark theme defaults indefinitely,
  or should switching the theme return to the theme default?
- Should the browser-local share card adopt the same layout as the generated
  Open Graph image, or remain a separate report format?
- Would a focus timer belong in the header, the music dock, or a separate small
  page?

## Review checklist

The review session used an isolated synthetic preview on
`http://127.0.0.1:8790`; [LOCAL-PREVIEW.md](LOCAL-PREVIEW.md) documents how to
recreate it. The tracked local D1 file was left untouched.

1. Open the local dashboard and press `Ctrl+K`; jump to a section and open the
   wallpaper picker from the command list.
2. Open the wallpaper picker from the header; favorite a wallpaper, apply it,
   reload, and confirm the fixed choice survives. Confirm the default 15-second
   rotation, then pause and resume it.
3. Open the playlist; check search with a personal library, cycle loop modes,
   toggle shuffle, favorite a track, start a 15-minute timer, and try "end of
   track".
4. Open `个人设置 → 外观`; switch to system-following mode and change the
   browser/OS color scheme.
5. Open the focus timer; set a task, try a custom duration, start/pause/reset,
   and check the today counter after a completed session. Confirm the zero-state
   copy and that no next round auto-starts. Start a break from the completed
   state and confirm the focus counter does not increase.
6. In activity history, filter the current page and export the filtered CSV.
7. In activity statistics, generate the share card and download the PNG.
8. In the sleep trend, inspect a night and export the valid nights as CSV.
9. Inspect the generated social metadata for `/og-image.jpg` in the production
   build.
10. Inspect `/manifest.webmanifest` and the generated app icons in the
   production build.

## Deployment boundary

- The initial local pass made no remote Worker deployment, remote D1 migration,
  or secret change. The owner follow-up above deploys the Worker and pushes the
  git commit.
- The new behavior is frontend-only plus static assets (`og-image.jpg`,
  `manifest.webmanifest`, and generated icons). No new audio or image collection
  is stored in Worker, D1, KV, or R2.
- The standard local Worker may report unavailable endpoints when its local D1
  schema is incomplete. The isolated synthetic preview and the fixture browser
  suite are the authoritative validation for the new UI states.

## Change map

- New UI: `WallpaperPicker.vue`, `FocusTimer.vue`, `ActivityShareDialog.vue`,
  `AppearanceSettings.vue`, and `CommandPalette.vue`.
- New browser state: `composables/appearance.js` and the wallpaper/music/focus
  entries in `media/library.js` and component-local storage.
- Updated UI: `App.vue`, `MusicPlayer.vue`, `HistoryPanel.vue`,
  `SleepCharts.vue`, `ChatPanel.vue`, `DailyBrief.vue`, `ActivityCharts.vue`,
  `SettingsDialog.vue`, `StatusHeader.vue`, `MediaSettings.vue`, `Panorama.vue`,
  `DesktopDecor.vue`, and `TabPresence.vue`.
- New static assets: `public/og-image.jpg`, `public/manifest.webmanifest`, and
  `public/icons/`.
- New maintenance scripts: `scripts/generate-og-image.mjs` and
  `scripts/generate-app-icons.mjs`.
- Local review helper: `tests/preview-seed.mjs` and `docs/LOCAL-PREVIEW.md`
  create an isolated synthetic preview without touching the tracked local D1
  file.
- Validation: `frontend/tests/dashboard.mjs`; existing backend and frontend
  unit suites were rerun without failures.

## Further ideas not implemented

- Manifest shortcuts that open the wallpaper picker or focus timer directly;
  would need a small query/hash command handler.
- A history date-range search or a server-backed search endpoint; the current
  filter is intentionally limited to the loaded page.
- A high-contrast theme and a color-blind-safe chart palette; both need an
  accessibility review across every chart and status color.
- Shareable filter links that encode the selected devices and range in the URL;
  URLs can leak selection state, so this needs an explicit privacy decision.
- Persisting history page size and search text across reloads; the search text
  may contain LAN or battery details, so browser storage needs review first.
- A chart table view for narrow screens and assistive technology; the data is
  already available in the statistics payload.
- A lightweight first-visit tour for the new tools; should be dismissible and
  must not add modal fatigue.
- A copyable plain-text sleep summary; the CSV export already covers the raw
  data use case.
- A service worker for an offline shell; deliberately skipped because API data
  must stay fresh and a stale cache could misrepresent live activity.
- Lighthouse CI budgets for the production build; the current local measurements
  are recorded manually.
