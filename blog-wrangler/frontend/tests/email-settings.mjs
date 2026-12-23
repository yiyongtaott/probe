// Browser check for the signed-in visitor-email settings tab.
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { chromium, webkit, firefox } from 'playwright'

const path = relative => fileURLToPath(new URL(relative, import.meta.url))
const browserName = process.env.PROBE_BROWSER || 'chromium'
const engine = { chromium, webkit, firefox }[browserName]
const browser = await engine.launch(process.env.PROBE_CHANNEL ? { channel: process.env.PROBE_CHANNEL } : {})
const origin = 'http://127.0.0.1:8787'
const issues = []
const now = Date.now()
let savedConfig = { enabled: true, recipient: '2314063607@qq.com' }
let posted = null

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
      return ok({ token: 'settings-test-token', profile: { id: 'settings-visitor', name: '访客', preset: 0, avatarVersion: 0, observedMs: 0 } })
    case '/api/visitor/ticket':
      return ok({ ticket: 'settings-ticket' })
    case '/api/visitor/fingerprint':
    case '/api/visitor/leave':
      return ok({})
    case '/api/user/ai-config':
      if (request.method() === 'POST') return ok({ success: true, username: 'FlandreTiamat', profile: { provider: 'google', model: 'gemini-1.5-flash', baseUrl: '', apiKey: '' } })
      return ok({
        username: 'FlandreTiamat',
        device: { id: '宝宝手机', name: '宝宝手机' },
        profile: { provider: 'google', model: 'gemini-1.5-flash', baseUrl: '', apiKey: '' },
      })
    case '/api/user/email-config':
      if (!request.headers().authorization) return route.fulfill({ status: 401, json: { error: 'Unauthorized' } })
      if (request.method() === 'POST') {
        posted = request.postDataJSON()
        savedConfig = { enabled: !!posted.enabled, recipient: String(posted.recipient) }
        return ok({ success: true, username: 'FlandreTiamat', ...savedConfig, defaultRecipient: '2314063607@qq.com' })
      }
      return ok({ username: 'FlandreTiamat', ...savedConfig, defaultRecipient: '2314063607@qq.com' })
    case '/api/ai-usage':
      return ok({ usage: {} })
    default:
      return ok({})
  }
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
  await page.addInitScript(() => { window.RTCPeerConnection = undefined; window.__PROBE_DNS_LEAK_DISABLED__ = true })
  page.setDefaultTimeout(6500)
  page.on('pageerror', error => issues.push(error.message))
  await page.addInitScript(() => {
    localStorage.setItem('fl_auth_token', 'settings-test-token')
    localStorage.setItem('fl_auth_user', 'FlandreTiamat')
    localStorage.setItem('fl_auth_name', 'FlandreTiamat')
  })
  await page.route('**/*', mock)
  await page.routeWebSocket('**/api/presence**', () => {})
  await page.goto(origin)
  await page.locator('.music-dock').waitFor()
  await page.getByRole('button', { name: '账号设置' }).click()
  await page.getByRole('button', { name: '邮箱提醒' }).click()
  const recipient = page.getByLabel('接收邮箱')
  await recipient.waitFor()
  assert.equal(await recipient.inputValue(), '2314063607@qq.com')
  const checkbox = page.getByRole('checkbox', { name: '有新访客访问网站时发送邮件提醒' })
  assert.equal(await checkbox.isChecked(), true)
  await checkbox.uncheck()
  await recipient.fill('alerts@example.com')
  await page.getByRole('button', { name: '保存设置' }).click()
  await page.getByText('邮箱提醒设置已保存').waitFor()
  assert.deepEqual(posted, { enabled: false, recipient: 'alerts@example.com' })
  assert.equal(await checkbox.isChecked(), false)

  // Unauthenticated visitors see guidance instead of editable controls.
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  await guest.addInitScript(() => { window.RTCPeerConnection = undefined; window.__PROBE_DNS_LEAK_DISABLED__ = true })
  guest.on('pageerror', error => issues.push(error.message))
  await guest.route('**/*', mock)
  await guest.routeWebSocket('**/api/presence**', () => {})
  await guest.goto(origin)
  await guest.locator('.music-dock').waitFor()
  await guest.getByRole('button', { name: '登录' }).click()
  await guest.getByRole('button', { name: '邮箱提醒' }).click()
  await guest.getByText('登录账号后，可以在这里配置访客访问时的邮件提醒。').waitFor()
  assert.equal(await guest.getByLabel('接收邮箱').count(), 0)
  await guest.close()

  assert.deepEqual(issues, [])
  console.log(browserName + ' passed visitor email settings checks.')
} finally {
  await browser.close()
}
