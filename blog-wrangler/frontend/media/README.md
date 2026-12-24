# Image and music resources

This directory owns the dashboard artwork, track catalog, and browser resource library.

| Path | Purpose |
| --- | --- |
| `images/` | Bundled wallpaper and mascot images, with `credits.txt` preserving artwork attribution. |
| `catalog.json` | Default dark/light wallpaper names, mascot, and externally hosted music metadata. |
| `music/` | Optional local staging folder for your own audio. Files here are not bundled or uploaded to Workers. |
| `library.js` | Loads the catalog and manages personal links and temporary browser files. |
| `visual-preview.html` | Standalone visual direction comparison using external official images; emitted to `/visual-preview.html` by the Vite build. |

## Add a wallpaper for all visitors

Copy PNG, JPEG, WebP, GIF, or AVIF files into `images/`. They automatically join the wallpaper rotation when rebuilt. Set `images.dark`, `images.light`, or `images.mascot` in `catalog.json` to a filename or an external HTTPS URL to replace a default. Keep attribution for existing artwork in `images/credits.txt`; add credits for your own additions where appropriate. Bundled images are deployed as Static Assets, separately from the Worker script and D1/KV. For images that must occupy no deployed asset storage, use external URLs or the browser settings instead.

## Add music for all visitors

Keep your source audio in `music/` if desired. Publish it to an external host and add an entry to `catalog.json` under `music`:

```json
{
  "id": "my-track",
  "title": "My song",
  "artist": "My artist",
  "mood": "My collection",
  "url": "https://media.example.com/my-song.mp3",
  "creditUrl": "https://example.com/credits"
}
```

Only metadata enters the frontend build. Never import audio files into frontend code or put them in `public/`: those approaches would upload audio to Static Assets. Rebuild to publish catalog changes. The player downloads media directly from the external origin only after playback is requested. Verify HTTPS redirects, range requests and hotlink restrictions at the chosen host.

The default catalog contains seven tracks by Fontainebleau from [The NOexistenceN of you AND me](https://store.steampowered.com/app/2873080/_/?l=schinese), in this order: **A Joyful Moment**, **Unease**, **Mind's Journey**, **Time for Small Talk**, **Just You**, **May This Moment Last Forever**, and **ED The Final Act**. They appear in the [official soundtrack DLC track list](https://store.steampowered.com/app/3639130/) (the final track is listed as "The Final Act"). The first and last positions follow the user's [Bilibili collection](https://www.bilibili.com/video/BV1n9gwzHEXD/): part 1 is "A Joyful Moment" with a 56-second video, and part 5 is "ED The Final Act" with a 203-second video. The matching external soundtrack recordings are NetEase IDs `2697688537` (about 55 seconds) and `2697688545` (about 202 seconds); video/container duration may differ slightly. The player displays actual media duration rather than forcing video lengths.

Unease was identified by comparing the official gameplay trailer audio with the soundtrack and then confirmed by the user during local playback. The other selections carry no claim about a specific room scene. Audio remains on the external music host; only track metadata is bundled. Personal links and local audio files remain supported in settings. The selected track is remembered in browser storage; a new browser starts with the first song. Audio still requires a playback action.

## Add personal resources in the browser

Open the account/settings button, then select `图片与音乐`. Enter a name and an HTTPS direct link, or select a local image/audio file. Added images can be applied immediately and music joins the player playlist. The page can remove added resources.

The header image button opens the wallpaper picker. It shows bundled and personal images as thumbnails, stores favorites and a fixed selection in this browser, and rotates by default every 15 seconds. Images are decoded before the crossfade so background swaps do not flash dark. Local object-URL images are not persisted.

External links are stored only in this browser's localStorage. Selected local files use object URLs, are never uploaded or persisted, and must be selected again after refreshing. Removing a local file releases its object URL. Neither option changes the catalog for other visitors. To share a resource site-wide, update the catalog as described above.
