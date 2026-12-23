// Browser checks for tab-title changes, time-aware return cards, IP lookup and battery override.
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { chromium, webkit, firefox } from 'playwright'
import { TITLE_VARIANTS } from '../src/utils/tabPresence.js'

const path = relative => fileURLToPath(new URL(relative, import.meta.url))
const browserName = process.env.PROBE_BROWSER || 'chromium'
const engine = { chromium, webkit, firefox }[browserName]
const browser = await engine.launch(process.env.PROBE_CHANNEL ? { channel: process.env.PROBE_CHANNEL } : {})
const origin = 'http://127.0.0.1:8787'
const issues = []
const geo = { requests: 0 }
const initBodies = []
const now = Date.now()
let observedGeo = {
  place: '中国 · 河北 · 邯郸 · 峰峰矿区（邮编 056100）',
  detail: '运营商 示例运营商',
  country: '中国', region: '河北', city: '邯郸', district: '峰峰矿区',
}

async function capture(page, name) {
  if (!process.env.PROBE_SCREENSHOTS) return
  const out = path('../../.wrangler/ui/')
  await mkdir(out, { recursive: true })
  await page.screenshot({ path: out + browserName + '-' + name + '.png' })
}

async function mock(route) {
  const request = route.request()
  const url = new URL(request.url())
  if (url.origin !== origin) {
    issues.push('Off-site request ' + url.origin)
    return route.abort()
  }
  const p = url.pathname
  if (p === '/' || p.startsWith('/assets/') || p === '/probe.svg') {
    return route.fulfill({ path: path('../dist' + (p === '/' ? '/index.html' : p)) })
  }
  if (!p.startsWith('/api/')) return route.fulfill({ status: 404, body: '' })
  const ok = json => route.fulfill({ json })
  switch (p) {
    case '/api/sync':
      return ok({ deviceData: { devices: { desktop: 'Studio' }, times: {}, lastSeen: { desktop: now }, extra: {} }, chatHistory: [] })
    case '/api/history':
      return ok({ history: [], done: true })
    case '/api/activity-stats':
      return ok({ start: now - 86400000, end: now, updatedAt: now, selected: [], devices: {}, appsByDevice: {}, days: {}, daysByDevice: {} })
    case '/api/sleep':
      return ok({ days: [], updatedAt: now })
    case '/api/daily-summary':
      return ok({ latest: null })
    case '/api/visitor-stats':
      return ok({ totalVisitors: 0, todayVisitors: 0, recentVisitors: [], dailyHistory: [] })
    case '/api/visitor/init':
      initBodies.push(request.postDataJSON())
      return ok({ token: 'presence-test-token', profile: { id: 'presence-visitor', name: '访客', preset: 0, avatarVersion: 0, observedMs: 0 } })
    case '/api/visitor/ticket':
      return ok({ ticket: 'presence-ticket' })
    case '/api/visitor/fingerprint':
    case '/api/visitor/leave':
      return ok({})
    case '/api/ai-usage':
      return ok({ usage: {} })
    case '/api/ip':
      return ok({ ip: '142.249.39.201' })
    case '/api/geo': {
      geo.requests++
      if (url.searchParams.get('ip') === '101.28.223.209') {
        return ok({
          ip: '101.28.223.209',
          place: '中国 · 河北 · 邯郸（邮编 056000）',
          detail: '运营商 中国联通',
          country: '中国', region: '河北', city: '邯郸', district: '',
        })
      }
      return ok({
        ip: '142.249.39.201',
        ...observedGeo,
      })
    }
    default:
      return ok({})
  }
}

async function makePage(time, setup) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 860 },
    reducedMotion: 'reduce',
    timezoneId: 'Asia/Shanghai',
  })
  page.setDefaultTimeout(6500)
  page.on('pageerror', error => issues.push(error.message))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getBattery', { configurable: true, value: undefined })
    window.RTCPeerConnection = undefined
    window.__PROBE_DNS_LEAK_DISABLED__ = true
  })
  if (setup) await page.addInitScript(setup)
  await page.clock.install({ time: new Date(time) })
  await page.route('**/*', mock)
  await page.routeWebSocket('**/api/presence**', () => {})
  await page.goto(origin)
  await page.locator('.music-dock').waitFor()
  await page.evaluate(() => {
    window.__presenceSetHidden = hidden => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
  return page
}

const setHidden = (page, hidden) => page.evaluate(value => window.__presenceSetHidden(value), hidden)
const toastText = page => page.locator('.presence-toast').innerText()

try {
  // Late-night first return, then IP lookup on the second return.
  const page = await makePage('2026-12-22T23:42:00+08:00')
  const originalTitle = await page.title()
  await setHidden(page, true)
  const hiddenTitle = await page.title()
  assert.ok(TITLE_VARIANTS.includes(hiddenTitle), 'Hidden title should use one of the playful variants: ' + hiddenTitle)
  assert.notEqual(hiddenTitle, originalTitle)
  await setHidden(page, false)
  await page.locator('.presence-toast').waitFor()
  assert.equal(await page.title(), originalTitle, 'Returning should restore the original title')
  const lateText = await toastText(page)
  assert.match(lateText, /深夜/)
  assert.match(lateText, /23:42/)
  assert.match(lateText, /视奸|夜|睡|凌晨/)
  const art = page.locator('.presence-toast .presence-art img')
  assert.equal(await art.evaluate(image => image.complete && image.naturalWidth >= 1280), true,
    'The Priestess popup artwork must load at full resolution')
  assert.ok((await art.boundingBox()).height >= 120)
  await capture(page, 'presence-late')
  assert.equal(geo.requests, 0, 'The first return must not query IP location')

  await setHidden(page, true)
  await setHidden(page, false)
  await page.waitForFunction(() => document.querySelector('.presence-toast')?.textContent.includes('邯郸'))
  const locationText = await toastText(page)
  assert.match(locationText, /中国 · 河北 · 邯郸 · 峰峰矿区/)
  assert.match(locationText, /056100/)
  assert.match(locationText, /运营商/)
  assert.equal(geo.requests, 1)
  await capture(page, 'presence-location')
  await page.getByRole('button', { name: '关闭提醒' }).click()
  await page.locator('.presence-toast').waitFor({ state: 'detached' })

  // The card layout should fit beside the page without horizontal overflow.
  await setHidden(page, true)
  await setHidden(page, false)
  await page.locator('.presence-toast').waitFor()
  const layout = await page.evaluate(() => {
    const card = document.querySelector('.presence-toast').getBoundingClientRect()
    return { width: innerWidth, cardRight: card.right, cardLeft: card.left, scrollWidth: document.documentElement.scrollWidth }
  })
  assert.ok(layout.cardLeft >= 0 && layout.cardRight <= layout.width, JSON.stringify(layout))
  assert.ok(layout.scrollWidth <= layout.width, JSON.stringify(layout))
  await page.close()

  // Lunch-time variant.
  const lunch = await makePage('2026-12-22T12:10:00+08:00')
  await setHidden(lunch, true)
  await setHidden(lunch, false)
  await lunch.locator('.presence-toast').waitFor()
  const lunchText = await toastText(lunch)
  assert.match(lunchText, /午饭时间/)
  assert.match(lunchText, /吃饭|午饭|饭点/)
  await lunch.close()

  // Low battery overrides both the time card and the location card.
  const geoBefore = geo.requests
  const battery = await makePage('2026-12-22T23:42:00+08:00', () => {
    Math.random = () => 0.1
    Object.defineProperty(navigator, 'getBattery', {
      configurable: true,
      value: async () => ({ level: 0.08, charging: false }),
    })
  })
  await setHidden(battery, true)
  await setHidden(battery, false)
  await battery.locator('.presence-toast').waitFor()
  const firstBattery = await toastText(battery)
  assert.match(firstBattery, /电量告急/)
  assert.match(firstBattery, /8%/)
  await setHidden(battery, true)
  await setHidden(battery, false)
  await battery.waitForFunction(() => document.querySelector('.presence-toast')?.textContent.includes('电量告急'))
  assert.match(await toastText(battery), /充电/)
  assert.equal(geo.requests, geoBefore, 'Battery override must skip the IP lookup')
  await battery.close()

  // A WebRTC-leaked direct IP replaces the first-return time card and shows both exits.
  observedGeo = {
    place: '美国 · 加利福尼亚州 · 洛杉矶（邮编 90060）',
    detail: '运营商 Back Waves',
    country: '美国', region: '加利福尼亚州', city: '洛杉矶', district: '',
  }
  const leak = await makePage('2026-12-22T23:42:00+08:00', () => {
    window.__PROBE_DNS_LEAK_DISABLED__ = false
    const originalFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input?.url || ''
      if (url === '/api/dnsleak/id') return Promise.resolve(Response.json({ id: 'abcdef0123456789' }))
      if (url.startsWith('/api/dnsleak/result')) {
        return Promise.resolve(Response.json({ pending: false, resolvers: ['101.28.223.209'] }))
      }
      if (/^https:\/\/\d+\.abcdef0123456789\.bash\.ws\//.test(url)) return Promise.resolve(new Response('', { status: 200 }))
      return originalFetch(input, init)
    }
    class FakePeerConnection {
      constructor(config) {
        this.config = config
        this.onicecandidate = null
      }
      createDataChannel() {}
      async createOffer() { return { type: 'offer', sdp: 'v=0' } }
      async setLocalDescription() {
        setTimeout(() => {
          this.onicecandidate?.({ candidate: { candidate: 'candidate:1 1 udp 2122260223 101.28.223.209 54321 typ srflx raddr 10.0.0.2 rport 54321' } })
          this.onicecandidate?.({ candidate: { candidate: 'candidate:2 1 udp 2122260223 10.0.0.2 54322 typ host' } })
          this.onicecandidate?.({ candidate: null })
        }, 0)
      }
      close() {}
    }
    Object.defineProperty(window, 'RTCPeerConnection', { configurable: true, value: FakePeerConnection })
  })
  await leak.clock.runFor(2000)
  const deadline = Date.now() + 4000
  while (!initBodies.some(body => Array.isArray(body?.webrtcIps) && body.webrtcIps.includes('101.28.223.209')) && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  assert.ok(initBodies.some(body => Array.isArray(body?.webrtcIps) && body.webrtcIps.includes('101.28.223.209')),
    'The visitor init should report WebRTC candidate IPs')
  await setHidden(leak, true)
  await setHidden(leak, false)
  await leak.waitForFunction(() => document.querySelector('.presence-toast .presence-facts')?.textContent.includes('101.28.223.209'))
  const leakText = await toastText(leak)
  assert.match(leakText, /代理\/VPN/)
  assert.match(leakText, /访问出口/)
  assert.match(leakText, /WebRTC 出口/)
  assert.match(leakText, /DNS 出口/)
  assert.match(leakText, /DNS 泄漏/)
  assert.match(leakText, /142\.249\.39\.201/)
  assert.match(leakText, /101\.28\.223\.209/)
  assert.match(leakText, /洛杉矶/)
  assert.match(leakText, /邯郸/)
  await capture(leak, 'presence-leak')
  await leak.close()

  // A DNS-only leak is detected even when WebRTC is unavailable.
  const dnsOnly = await makePage('2026-12-22T23:42:00+08:00', () => {
    window.__PROBE_DNS_LEAK_DISABLED__ = false
    const originalFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input?.url || ''
      if (url === '/api/dnsleak/id') return Promise.resolve(Response.json({ id: 'abcdef0123456789' }))
      if (url.startsWith('/api/dnsleak/result')) {
        return Promise.resolve(Response.json({ pending: false, resolvers: ['101.28.223.209'] }))
      }
      if (/^https:\/\/\d+\.abcdef0123456789\.bash\.ws\//.test(url)) return Promise.resolve(new Response('', { status: 200 }))
      return originalFetch(input, init)
    }
  })
  await dnsOnly.clock.runFor(1000)
  const dnsDeadline = Date.now() + 4000
  while (!initBodies.some(body => Array.isArray(body?.dnsIps) && body.dnsIps.includes('101.28.223.209')) && Date.now() < dnsDeadline) {
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  assert.ok(initBodies.some(body => Array.isArray(body?.dnsIps) && body.dnsIps.includes('101.28.223.209')),
    'The visitor init should report DNS resolver IPs')
  await setHidden(dnsOnly, true)
  await setHidden(dnsOnly, false)
  await dnsOnly.waitForFunction(() => document.querySelector('.presence-toast .presence-facts')?.textContent.includes('101.28.223.209'))
  const dnsText = await toastText(dnsOnly)
  assert.match(dnsText, /DNS 泄漏检测/)
  assert.match(dnsText, /DNS 出口/)
  assert.match(dnsText, /142\.249\.39\.201/)
  assert.match(dnsText, /101\.28\.223\.209/)
  assert.match(dnsText, /洛杉矶/)
  assert.match(dnsText, /邯郸/)
  assert.doesNotMatch(dnsText, /WebRTC 出口/)
  await capture(dnsOnly, 'presence-dns-leak')
  await dnsOnly.close()

  assert.deepEqual(issues, [])
  console.log(browserName + ' passed tab presence title, late/lunch cards, IP lookup, battery override, WebRTC and DNS leak checks.')
} finally {
  await browser.close()
}
