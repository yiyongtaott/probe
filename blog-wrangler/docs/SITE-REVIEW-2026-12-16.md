# Dashboard and anime visual review

## Scope and evidence

Reviewed the current local dashboard at `http://127.0.0.1:8787/` on 2026-12-16, including desktop, 390-pixel mobile, dark/light themes, personal media settings and long playlists. Local database contents are development data; empty device/history states do not establish the production site's state.

The existing design is coherent: Kiki artwork, terminal title bars, pixel device sprites, dark glass surfaces and pink accents. The first local visit requested the current wallpaper (about 194 KB transferred), mascot (about 32 KB) and site icon; it did not request audio or unused wallpapers. This is already a useful loading policy.

## Fixes made during this review

| Finding | Change | Validation |
| --- | --- | --- |
| A 35-track playlist on a 390 x 600 viewport made the music dock 2,149 pixels tall, with its top at approximately -1,559 pixels. | Constrain playlist height and scroll its contents; keep the transport controls outside that scroll area. | After the fix the dock is approximately 405 pixels tall and stays within the screen. Browser tests cover portrait and landscape, including keyboard focus on the final track. |
| Selecting tracks by array index could change the current song when an earlier personal track was removed. | Track the selected song by its stable ID. | Remove an earlier personal song and confirm the current title stays selected. |
| Reselecting the same song cleared duration without guaranteeing another metadata event. | Restore available metadata and restart its position on selection. | Reselect the same song and confirm seeking remains available. |
| Personal media management was only available behind the account button. | Add a direct `管理资源` action in the playlist, opening the existing `图片与音乐` tab. | Browser test opens the tab from the playlist and manages personal audio. |

These changes keep external audio delivery, browser-only personal resources, and the current artwork intact.

## Recommended next features

| Priority | Feature | User benefit | Storage approach |
| --- | --- | --- | --- |
| 1 | Wallpaper picker with thumbnails, favorites and remembered selection | Replace blind cycling with an intentional choice; restore the preferred atmosphere after refresh. | Catalog metadata and browser preferences; use external image links for new collections. |
| 1 | Music sleep timer, loop mode and remembered song | Support quiet reading or evening listening without manual stopping. | Browser state only; no audio uploads. |
| 2 | A real personal profile section | The current `档案` navigation targets the small identity area. Add a short introduction, interests and current activities. | A small maintained JSON configuration or frontend content. |
| 2 | Game/anime collection with status and short reviews | Give visitors personal content beyond the monitoring dashboard; distinguish playing, completed and planned items. | Metadata plus external cover URLs. |
| 2 | Shareable daily activity card | Turn existing activity statistics into a compact visual artifact. Let the owner choose what to include. | Render/export in the browser; upload nothing automatically. |
| 3 | Focus timer with matching ambient playlist | Connect personal productivity and music without another service. | Browser timer and preferences; external audio. |
| 3 | Friend links / guest messages | Improve the personal-blog character of the site. Existing visitor and chat features already cover part of this need. | Static friend-link metadata; reuse existing chat rather than add duplicate message storage. |

A thumbnail picker and a richer personal profile have the strongest visible benefit. Keep navigation short and avoid adding new full-screen panels for every feature.

## Visual material directions

The standalone comparison page is [`frontend/media/visual-preview.html`](../frontend/media/visual-preview.html), emitted by the Vite build and available locally at `/visual-preview.html`. It uses external official image URLs and original sample UI; it does not change the dashboard theme. The preview's sample cards are illustrative, and its music icon is not a second player.

| Direction | Source and fit |
| --- | --- |
| Kiki, pink/purple desktop | Best continuity with the existing device sprites and terminal windows. [Krita's official mascot gallery](https://krita.org/en/about/mascot/) includes full-size and transparent artwork, with artist and license information. |
| Hatsune Miku, teal/silver music theme | Good for a site emphasizing playlists and music collections. [Piapro's official character page](https://piapro.net/intl/en_character.html) provides the original character illustration. |
| Kagamine Rin, warm yellow daily theme | A brighter direction for daily notes, game lists and progress. The same official character page supplies her original illustration. |
| Megurine Luka, rose/violet evening theme | A quieter direction for reading, music and personal archives. The same official character page supplies her original illustration. |

Piapro's [creator guidance](https://piapro.net/intl/en_for_creators.html) applies CC BY-NC 3.0 to its original character illustrations, with attribution and noncommercial conditions. It explicitly distinguishes those illustrations from third-party fan art and music. Retain each image's own source and conditions; a character name alone does not establish permission for other artwork. Kiki's official gallery lists its artwork under GPL and Creative Commons BY-SA.

For future collections, maintain source, artist and license metadata alongside each image. New full-size media can remain on an external host, preserving the user's requirement not to store additional music or image collections in Worker/D1/KV storage.

## Validation

The production frontend build and static asset check passed. Browser checks cover both themes, 18 widths, media management, playback controls, stable selection after removal, repeated selection and long playlists. Local preview remains available; this review did not deploy to Cloudflare.
