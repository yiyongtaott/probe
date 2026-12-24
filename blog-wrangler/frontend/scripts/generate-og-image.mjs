// Regenerate the social preview after changing the default dark artwork.
// Requires a locally installed Chromium/Edge; set PROBE_CHANNEL=msedge to use Edge.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const frontend = join(dirname(fileURLToPath(import.meta.url)), '..')
const artwork = readFileSync(join(frontend, 'media/images/twilight.webp')).toString('base64')
const browser = await chromium.launch(process.env.PROBE_CHANNEL ? { channel: process.env.PROBE_CHANNEL } : {})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  await page.setContent(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  html, body { width: 1200px; height: 630px; margin: 0; overflow: hidden; background: #0d101c; }
  body { position: relative; color: #f2f4ff; font-family: "Microsoft YaHei", "Segoe UI", sans-serif; }
  .art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 38%; }
  .shade { position: absolute; inset: 0; background:
    linear-gradient(90deg, rgba(8,10,20,.94) 0%, rgba(8,10,20,.78) 42%, rgba(8,10,20,.16) 76%, rgba(8,10,20,.28) 100%),
    linear-gradient(0deg, rgba(8,10,20,.62), transparent 42%); }
  .copy { position: absolute; left: 64px; top: 74px; width: 620px; }
  .eyebrow { color: #f38ba8; font: 700 20px/1.3 "JetBrains Mono", Consolas, monospace; letter-spacing: .08em; }
  .rule { width: 72px; height: 4px; margin: 26px 0 30px; background: #f38ba8; border-radius: 99px; }
  h1 { margin: 0; font-size: 70px; line-height: 1.12; letter-spacing: -.04em; }
  .sub { margin: 24px 0 0; color: #c7cce2; font-size: 27px; line-height: 1.5; }
  .meta { position: absolute; left: 64px; bottom: 54px; display: grid; gap: 8px; }
  .url { color: #f38ba8; font: 700 22px/1.2 "JetBrains Mono", Consolas, monospace; }
  .credit { color: #9ca3bd; font-size: 15px; }
  .badge { position: absolute; right: 48px; bottom: 48px; padding: 12px 18px; border: 1px solid rgba(243,139,168,.45);
    border-radius: 14px; background: rgba(13,16,28,.7); color: #f2f4ff; font: 600 17px/1.2 "JetBrains Mono", Consolas, monospace; }
</style>
</head>
<body>
  <img class="art" src="data:image/webp;base64,${artwork}" alt="">
  <div class="shade"></div>
  <div class="copy">
    <div class="eyebrow">FLANDRE.SYS / PROBE</div>
    <div class="rule"></div>
    <h1>跨设备活动监控</h1>
    <p class="sub">Windows · Android · Web<br>Cloudflare Worker</p>
  </div>
  <div class="meta">
    <div class="url">flandretiamat.dpdns.org</div>
    <div class="credit">Kiki · Tyson Tan · CC BY-SA 4.0</div>
  </div>
  <div class="badge">实时同步 · 活动统计 · AI 总结</div>
</body>
</html>`)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('.art').evaluate(image => image.decode())
  await page.screenshot({ path: join(frontend, 'public/og-image.jpg'), type: 'jpeg', quality: 88 })
} finally {
  await browser.close()
}
console.log('Generated frontend/public/og-image.jpg')
