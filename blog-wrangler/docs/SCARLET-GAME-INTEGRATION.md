# Scarlet Game Integration

## Current behavior

The dashboard plays its independently implemented entrance scene on the current page. A single animation clock drives both the procedural graphics and an interpolated scarlet palette. Palette colors are sampled once; paused Web Animations on visible page elements follow the scene clock. This avoids updating inherited root palette variables every frame and recalculating off-screen charts. The fog renderer uses a smaller resolution budget when overlaid on the dashboard; vector graphics and text keep their native resolution. The underlying dashboard stays visible and inert; canceling restores its captured colors and launcher focus. The light/dark preference and document metadata are preserved. On completion, the current tab navigates to Sprite Fusion with the corresponding public anonymous game map. A cached browser return cancels the scene and restores the dashboard.

Underlying dashboard animations and backdrop blur are temporarily suspended during the entrance to reduce paint costs. Cancellation or return restores the normal presentation. No new artwork, audio, database storage or Worker API is required for this effect.

## External interface review: 2026-12-16

The inspected game endpoint was [Sprite Fusion's destroy game](https://destroy.spritefusion.com/x?from=badge&url=flandretiamat.dpdns.org%2Fmap-dark). It referenced `/_app/index-0d7fxhp1.js`, a 454,813-byte published JavaScript bundle with SHA-256 `4ce4635fc5d2996f8ff38d36880764b5a7437dba554a557118ec70eb0726c3de`. Temporary inspection files are under `.wrangler/game-interface/` and are not included in the dashboard build.

The response declared:

```text
Content-Security-Policy: frame-ancestors 'self' https://spritefusion.com https://*.spritefusion.com http://localhost:*
```

The dashboard's public domain and its `127.0.0.1` preview are excluded. The game's website-embed UI generates an outbound badge anchor, rather than a parent-frame game interface. The reviewed bundle has two literal `postMessage` calls, both sending extraction requests to its own website-extraction iframe. Its `daw:progress` handler reports website loading/extraction, not destruction. The real destruction fraction is calculated internally by `destruction()` and used for the game's HUD and telemetry; the reviewed code does not expose it to the dashboard or accept a dashboard theme-control command.

These findings come from direct response-header inspection and focused text inspection of the published entry bundle. REA's structural analysis timed out after 20 seconds and retained partial evidence (`ev_f47833c40a0cbe37f11dc7a51b4d339204d6ddaf12520336f1aef84074a5d434`); it did not establish complete semantic or runtime coverage. Its local checkpoint is `.wrangler/game-interface/rea-evidence.json`. The conclusion is limited to the currently reviewed integration surface, rather than every possible internal or future API.

## In-game color recovery

The dashboard cannot observe or recolor the remote game through the current interface. Therefore it does not simulate destruction progress with elapsed time and does not claim to restore the game's palette as objects are destroyed. The original `/map-light` or `/map-dark` target is retained.

True progress-driven recovery needs a provider-supported destruction callback and palette API, or a game implementation maintained within this project. Embedding or proxying the remote game does not supply those interfaces or remove browser origin restrictions. No changes were made to the third-party bundle or its security policy.

## Validation

Build with `npm --prefix frontend run build`. With Wrangler running on port 8787, run `npm --prefix frontend run test:ui` and `node frontend/tests/scarlet-entry.mjs`. Both suites intercept game navigation. The dashboard suite checks the actual page palette in both themes, cancellation, focus, saved preferences, document metadata, cached-page restoration, full playback time and same-tab destinations. The standalone suite covers continuous rendering, visibility timing, replay, responsive layouts and the Canvas fallback.
