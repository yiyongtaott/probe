// Regenerate the installable app icons from the pixel Probe mark.
// Requires a locally installed Chromium/Edge; set PROBE_CHANNEL=msedge to use Edge.
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const frontend = join(dirname(fileURLToPath(import.meta.url)), '..')
const mark = readFileSync(join(frontend, 'public/probe.svg')).toString('base64')
const output = join(frontend, 'public/icons')
mkdirSync(output, { recursive: true })
const browser = await chromium.launch(process.env.PROBE_CHANNEL ? { channel: process.env.PROBE_CHANNEL } : {})
try {
  for (const { name, size, scale } of [
    { name: 'icon-512.png', size: 512, scale: 0.72 },
    { name: 'icon-192.png', size: 192, scale: 0.72 },
    { name: 'apple-touch-icon.png', size: 180, scale: 0.74 },
  ]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
    await page.setContent(`<!doctype html>
<html><head><style>
  * { box-sizing: border-box; }
  html, body { width: ${size}px; height: ${size}px; margin: 0; overflow: hidden; }
  body { display: grid; place-items: center; background:
    radial-gradient(circle at 50% 42%, #252541 0%, #121425 58%, #0d101c 100%); }
  img { width: ${Math.round(size * scale)}px; height: ${Math.round(size * scale)}px; image-rendering: auto; }
</style></head><body><img src="data:image/svg+xml;base64,${mark}" alt=""></body></html>`)
    await page.locator('img').evaluate(image => image.decode())
    await page.screenshot({ path: join(output, name), type: 'png' })
    await page.close()
  }
} finally {
  await browser.close()
}
console.log('Generated frontend/public/icons/{icon-512,icon-192,apple-touch-icon}.png')
