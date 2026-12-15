# Homepage Game Maps

The two public map routes preserve the homepage's current dark/light artwork, profile avatar, mascot, navigation, music dock, public chat and visitor panels. The external game converts this presentation into a destructible static level. Its buttons and music dock do not remain interactive inside that level.

## Snapshot behavior

`src/game-page.js` reads the public APIs using fresh anonymous GET requests. Caller cookies, authorization, visitor tokens and query parameters are not forwarded. The snapshot includes at most 20 history rows, 30 recent public chat messages and six recent visitors. Visitor fields are explicitly projected and public uploaded avatars use the existing PNG endpoint; missing avatars retain their preset fallback.

The frontend's `gameMap` flag controls snapshot data and side effects, rather than hiding the homepage presentation. The workspace is inert. Login restoration, visitor registration, fingerprint reporting, heartbeats, WebSockets and audio downloads do not start. Personal browser media is excluded. Component animations and transitions are frozen, and `data-game-ready` is set after data, fonts and images are ready.

Live online presence is not inferred from recent-visitor data. The frozen map can show unknown online state while retaining public visitor totals and recent rows. Browser-local files, preferences and login state do not transfer to the game's separate origin.

The game normally limits desktop extraction to about 2,600 CSS pixels in height. Map-only styles shorten the history, application ranking, daily bars, sleep plot and community scroll areas so the chat and visitor panels enter the captured level. Normal homepage spacing stays unchanged. The map retains the same components and data, with shorter visible lists.

## Artwork and storage

Directly targeting the root homepage was tested during assessment: a level was generated, but relative wallpaper/avatar URLs resolved against the game origin and returned 404. The map routes avoid this by embedding the selected current wallpaper and mascot as data URLs, along with available public visitor avatars.

Vite emits a small `game-media.json` containing the current build identifier and dark/light/mascot asset URLs. The Worker reads the selected artwork from `ASSETS`; trusted external HTTPS catalog artwork is also supported. It does not bundle the image bytes into its script. Embedded artwork is limited to 8 MiB per catalog image, while existing public visitor avatars remain limited to 64 KiB. Supported image types are PNG, JPEG, WebP, GIF and AVIF.

Anonymous data uses the shared `/__cache/game/v2` cache for five minutes. Incomplete API snapshots are not cached. Artwork uses a separate one-day edge cache keyed by the build manifest and theme, so deployment changes invalidate it. HTML responses use `Cache-Control: no-store`. No additional image copies or audio files are deployed; no media is written to D1, KV or R2. The manifest is metadata, and audio remains externally hosted.

The normal homepage continues to use the existing resource catalog and personal media controls. The map's background and profile use the same default catalog artwork instead of the former Worker-imported pixel landscapes.

## Verification

Run `npm --prefix frontend run build`, `node --test tests/game-page.test.mjs tests/game-artwork.test.mjs` and, with Wrangler available on port 8787, `npm --prefix frontend run test:ui`. Set `PROBE_CHANNEL=msedge` to use the installed Edge browser.

The Worker tests cover anonymous requests, public projections, script-safe JSON, bounded data, inline artwork, both themes, cache reuse and build invalidation. Browser tests check both map presentations, all image decodes, full navigation, public chat/visitor content, music metadata and the absence of map API/audio requests. A production game check should additionally confirm that the Sprite Fusion proxy produces a level from the new homepage presentation and reports no missing artwork.

## Production verification: 2026-12-16

Build, Worker snapshot tests and the Edge dashboard regression suite passed. Real public data rendered without overflow at widths 1440, 1024 and 390 in both themes. On desktop, the community panels ended at approximately 2,509 CSS pixels, within the game's 2,600-pixel capture.

Deployed Worker version `d44f54e8-cc5b-4103-a90a-a023ca4a532b` with `npx wrangler deploy --keep-vars`. The uncompressed Worker was 132.03 KiB, reduced from the prior 217.07 KiB by removing imported pixel landscapes. Static Assets contained 21 deployable files totaling approximately 1,009.73 KiB; no audio files were added.

The real Sprite Fusion proxy loaded the current wallpaper, profile avatar, mascot, seven navigation items, music dock, public chat and visitor sections in both themes. All images decoded, the dock had no audio source, and no page errors or HTTP failures were reported. Each generated level was 1424 by 2600 and contained 1401 glyphs; its glyph data included the player title, chat heading and recent-visitor heading. The check waited for the game's `.stage.playing` state before taking screenshots, since receiving extraction data precedes the game's font/image preparation and world initialization.

These are dated release observations. Existing open game sessions need a reload to build a new level; they do not update in place when the website is deployed.
