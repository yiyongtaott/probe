import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_NOTIFY_EMAIL,
  VISIT_NOTIFY_COOLDOWN_MS,
  describeVisit,
  getEmailConfig,
  normalizeEmailConfig,
  notifyVisit,
  saveEmailConfig,
  validEmail,
} from '../src/email.js'
import { clearGeoCache } from '../src/geo.js'

function makeDb(config = null) {
  const state = { config, claims: new Map() }
  const db = {
    prepare(sql) {
      let args = []
      const statement = {
        bind(...values) { args = values; return statement },
        async run() {
          if (sql.includes('INSERT INTO user_email_settings')) {
            state.config = { enabled: args[1], recipient: args[2] }
          }
          return { meta: { changes: 1 } }
        },
        async first() {
          if (sql.includes('SELECT enabled, recipient FROM user_email_settings')) return state.config
          if (sql.includes('INSERT INTO visitor_notify_state')) {
            const [visitorId, now, cutoff] = args
            const last = state.claims.get(visitorId) || 0
            if (last <= cutoff) {
              state.claims.set(visitorId, now)
              return { visitor_id: visitorId }
            }
            return null
          }
          return null
        },
      }
      return statement
    },
  }
  return { db, state }
}

test('email configuration validates addresses and defaults to the owner inbox', async () => {
  assert.equal(validEmail('2314063607@qq.com'), '2314063607@qq.com')
  assert.equal(validEmail('bad\n@example.com'), null)
  assert.equal(validEmail('not-an-email'), null)
  assert.deepEqual(normalizeEmailConfig(null), { enabled:true, recipient:DEFAULT_NOTIFY_EMAIL })

  const { db, state } = makeDb()
  const env = { DB: db }
  assert.deepEqual(await getEmailConfig(env, 'FlandreTiamat'), { enabled:true, recipient:DEFAULT_NOTIFY_EMAIL })
  const saved = await saveEmailConfig(env, 'FlandreTiamat', { enabled:false, recipient:'visitor@example.com' })
  assert.deepEqual(saved, { enabled:false, recipient:'visitor@example.com' })
  assert.deepEqual(await getEmailConfig(env, 'FlandreTiamat'), { enabled:false, recipient:'visitor@example.com' })
  await assert.rejects(() => saveEmailConfig(env, 'FlandreTiamat', { enabled:true, recipient:'invalid' }), err => err.status === 400)
  assert.equal(state.config.recipient, 'visitor@example.com')
})

test('visit email reports visitor details and escapes message content', () => {
  const message = describeVisit({
    visitorName: '<b>路人</b> & co',
    ip: '203.0.113.9',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0',
    referrer: 'https://flandretiamat.dpdns.org/',
    cf: { country:'中国', region:'上海市', city:'浦东新区', postalCode:'200120', asn:4134, org:'Chinanet' },
  })
  assert.match(message.subject, /路人/)
  assert.match(message.subject, /浦东新区/)
  assert.match(message.text, /203\.0\.113\.9/)
  assert.match(message.text, /中国 · 上海市 · 浦东新区/)
  assert.match(message.text, /Edge · Windows/)
  assert.match(message.html, /&lt;b&gt;路人&lt;\/b&gt; &amp; co/)
  assert.doesNotMatch(message.html, /<b>路人<\/b>/)
  assert.match(message.html, /name="color-scheme" content="light"/)
  assert.match(message.html, /background-color:#ffffff !important/)
  assert.match(message.html, /color:#1f2328 !important/)
  assert.doesNotMatch(message.html, /#11111b|#1e1e2e/)
})

test('visit email lists both proxy and WebRTC leak exits with their places', () => {
  const message = describeVisit({
    visitorName: '代理访客',
    ip: '142.249.39.201',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36',
    referrer: 'https://flandretiamat.dpdns.org/',
    cf: { country:'United States', region:'California', city:'Los Angeles', postalCode:'90060', asn:153371, org:'Back Waves' },
    serverLocation: { place:'美国 · 加利福尼亚州 · 洛杉矶（邮编 90060）' },
    leaks: [{ ip:'101.28.223.209', location:{ place:'中国 · 河北 · 邯郸（邮编 056000）' } }],
  })
  assert.match(message.subject, /检测到代理\/VPN/)
  assert.match(message.text, /访问出口：142\.249\.39\.201（美国 · 加利福尼亚州 · 洛杉矶/)
  assert.match(message.text, /WebRTC 出口：101\.28\.223\.209（中国 · 河北 · 邯郸/)
  assert.match(message.text, /检测到 WebRTC 泄漏/)
  assert.match(message.html, /检测到代理\/VPN：WebRTC 暴露了另一个出口 IP/)
  assert.match(message.html, /WebRTC 出口/)
})

test('visit email lists DNS leak exits and warns', () => {
  const message = describeVisit({
    visitorName: 'DNS 访客',
    ip: '142.249.39.201',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36',
    referrer: 'https://flandretiamat.dpdns.org/',
    cf: { country:'United States', region:'California', city:'Los Angeles', postalCode:'90060', asn:153371, org:'Back Waves' },
    dnsResolvers: [{ ip:'101.28.223.209', location:{ place:'中国 · 河北 · 邯郸（邮编 056000）' } }],
    dnsLeak: true,
  })
  assert.match(message.subject, /检测到 DNS 泄漏/)
  assert.match(message.text, /DNS 出口：101\.28\.223\.209（中国 · 河北 · 邯郸/)
  assert.match(message.text, /DNS 泄漏：检测到 DNS 解析出口与访问出口不在同一国家\/地区/)
  assert.match(message.html, /检测到 DNS 泄漏/)
})

test('visit email combines WebRTC and DNS leak warnings', () => {
  const message = describeVisit({
    visitorName: '双漏访客',
    ip: '142.249.39.201',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36',
    referrer: 'https://flandretiamat.dpdns.org/',
    cf: { country:'United States', region:'California', city:'Los Angeles', postalCode:'90060' },
    serverLocation: { place:'美国 · 加利福尼亚州 · 洛杉矶（邮编 90060）' },
    leaks: [{ ip:'101.28.223.209', location:{ place:'中国 · 河北 · 邯郸（邮编 056000）' } }],
    dnsResolvers: [{ ip:'101.28.223.209', location:{ place:'中国 · 河北 · 邯郸（邮编 056000）' } }],
    dnsLeak: true,
  })
  assert.match(message.subject, /检测到代理\/VPN 与 DNS 泄漏访问/)
  assert.match(message.text, /访问出口：142\.249\.39\.201（美国/)
  assert.match(message.text, /WebRTC 出口：101\.28\.223\.209（中国/)
  assert.match(message.text, /DNS 出口：101\.28\.223\.209（中国/)
  assert.match(message.html, /检测到代理\/VPN 与 DNS 泄漏/)
})

test('visit email labels mixed DNS resolvers as a partial leak', () => {
  const message = describeVisit({
    visitorName: '混合 DNS 访客',
    ip: '142.249.39.201',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36',
    referrer: 'https://flandretiamat.dpdns.org/',
    cf: { country:'United States', region:'California', city:'Los Angeles', postalCode:'90060' },
    dnsResolvers: [
      { ip:'172.69.21.106', location:{ place:'美国 · 加利福尼亚州 · 圣荷西（邮编 95141）' } },
      { ip:'2404:6800:4005:0c00::129', location:{ place:'Hong Kong · Kowloon' } },
    ],
    dnsLeak: true,
    dnsPartial: true,
  })
  assert.match(message.subject, /部分 DNS 泄漏/)
  assert.match(message.text, /DNS 出口 1：172\.69\.21\.106（美国/)
  assert.match(message.text, /DNS 出口 2：2404:6800:4005:0c00::129（Hong Kong/)
  assert.match(message.text, /DNS 泄漏：检测到部分 DNS 解析出口/)
})

test('notifyVisit sends through Resend once per visitor window and respects config', async () => {
  const { db, state } = makeDb()
  const env = { DB: db, RESEND_API_KEY: 're_test_key' }
  const sent = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    sent.push({ url, init, body: JSON.parse(init.body) })
    return new Response(JSON.stringify({ id:'email-1' }), { status:200, headers:{ 'Content-Type':'application/json' } })
  }
  try {
    const visit = {
      visitorId: 'visitor-one',
      visitorName: '测试访客',
      ip: '198.51.100.7',
      userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',
      referrer: 'https://flandretiamat.dpdns.org/',
      cf: { country:'中国', region:'广东省', city:'深圳市', postalCode:'518000', asn:4134, org:'Chinanet' },
    }
    const first = await notifyVisit(env, visit)
    assert.deepEqual(first, { sent: true })
    assert.equal(sent.length, 1)
    assert.equal(sent[0].url, 'https://api.resend.com/emails')
    assert.equal(sent[0].init.headers.Authorization, 'Bearer re_test_key')
    assert.deepEqual(sent[0].body.to, [DEFAULT_NOTIFY_EMAIL])
    assert.match(sent[0].body.from, /flandretiamat\.dpdns\.org/)
    assert.match(sent[0].body.subject, /测试访客/)
    assert.match(sent[0].body.text, /198\.51\.100\.7/)
    assert.match(sent[0].body.text, /Chrome · Android/)

    const second = await notifyVisit(env, visit)
    assert.deepEqual(second, { sent: false, reason: 'throttled' })
    assert.equal(sent.length, 1)
    assert.ok(Date.now() - state.claims.get('visitor-one') < VISIT_NOTIFY_COOLDOWN_MS)

    await saveEmailConfig(env, 'FlandreTiamat', { enabled:false, recipient:'other@example.com' })
    const disabled = await notifyVisit(env, { ...visit, visitorId: 'visitor-two' })
    assert.deepEqual(disabled, { sent: false, reason: 'disabled' })
    assert.equal(sent.length, 1)

    await saveEmailConfig(env, 'FlandreTiamat', { enabled:true, recipient:'other@example.com' })
    const custom = await notifyVisit(env, { ...visit, visitorId: 'visitor-three' })
    assert.deepEqual(custom, { sent: true })
    assert.deepEqual(sent[1].body.to, ['other@example.com'])

    const noKey = await notifyVisit({ DB: db }, { ...visit, visitorId: 'visitor-four' })
    assert.deepEqual(noKey, { sent: false, reason: 'not-configured' })
    assert.equal(sent.length, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('notifyVisit looks up both exits and emails the WebRTC leak warning', async () => {
  clearGeoCache()
  const { db } = makeDb()
  const env = { DB: db, RESEND_API_KEY: 're_test_key' }
  const sent = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    const target = String(url)
    if (target === 'https://api.resend.com/emails') {
      sent.push(JSON.parse(init.body))
      return Response.json({ id: 'email-leak' })
    }
    if (target.startsWith('https://api.vore.top/')) {
      return Response.json(target.includes('101.28.223.209')
        ? {
          code: 200,
          detail: { country:'中国', state:'河北', city:'邯郸', district:'峰峰矿区', zipcode:'056100', isp:'中国联通' },
          adcode: { p:'河北', c:'邯郸' },
        }
        : {
          code: 200,
          detail: { country:'美国', state:'加利福尼亚州', city:'洛杉矶', district:'', zipcode:'90060', isp:'Back Waves' },
          adcode: { p:'', c:'' },
        })
    }
    return new Response('provider unavailable', { status: 503 })
  }
  try {
    const result = await notifyVisit(env, {
      visitorId: 'visitor-leak',
      visitorName: '代理访客',
      ip: '142.249.39.201',
      webrtcIps: ['101.28.223.209', '192.168.1.2', '142.249.39.201'],
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36',
      referrer: 'https://flandretiamat.dpdns.org/',
      cf: { country:'United States', region:'California', city:'Los Angeles', postalCode:'90060', asn:153371, org:'Back Waves' },
    })
    assert.deepEqual(result, { sent: true })
    assert.equal(sent.length, 1)
    assert.match(sent[0].subject, /检测到代理\/VPN/)
    assert.match(sent[0].text, /142\.249\.39\.201（美国 · 加利福尼亚州 · 洛杉矶/)
    assert.match(sent[0].text, /101\.28\.223\.209（中国 · 河北 · 邯郸/)
    assert.match(sent[0].text, /WebRTC 出口/)
    assert.match(sent[0].html, /检测到代理\/VPN/)
    assert.doesNotMatch(sent[0].text, /192\.168\.1\.2/)
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})

test('notifyVisit does not flag dual-stack IPv4/IPv6 WebRTC exits from the same network', async () => {
  clearGeoCache()
  const { db } = makeDb()
  const env = { DB: db, RESEND_API_KEY: 're_test_key' }
  const sent = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    const target = String(url)
    if (target === 'https://api.resend.com/emails') {
      sent.push(JSON.parse(init.body))
      return Response.json({ id: 'email-dual-stack' })
    }
    if (target.startsWith('https://api.vore.top/')) {
      return Response.json({
        code: 200,
        detail: {
          country: '中国', state: '河北', city: '邯郸',
          district: '峰峰矿区', zipcode: '056100', isp: '中国联通',
        },
        adcode: { p: '河北', c: '邯郸' },
      })
    }
    return new Response('provider unavailable', { status: 503 })
  }
  try {
    const result = await notifyVisit(env, {
      visitorId: 'visitor-dual-stack',
      visitorName: '双栈访客',
      ip: '101.28.223.209',
      webrtcIps: ['2408:821b:2f11:3c61:1cad:bce5:9834:ad88'],
      userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/131.0 Mobile Safari/537.36',
      referrer: 'https://flandretiamat.dpdns.org/',
      cf: {
        country: '中国', region: '河北', city: '邯郸',
        postalCode: '056100', asn: 4837, org: '中国联通',
      },
    })
    assert.deepEqual(result, { sent: true })
    assert.equal(sent.length, 1)
    assert.doesNotMatch(sent[0].subject, /代理\/VPN/)
    assert.doesNotMatch(sent[0].text, /WebRTC 出口/)
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})

test('notifyVisit emails a DNS leak when the resolver country differs from the access exit', async () => {
  clearGeoCache()
  const { db } = makeDb()
  const env = { DB: db, RESEND_API_KEY: 're_test_key' }
  const sent = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    const target = String(url)
    if (target === 'https://api.resend.com/emails') {
      sent.push(JSON.parse(init.body))
      return Response.json({ id: 'email-dns-leak' })
    }
    if (target.startsWith('https://api.vore.top/')) {
      return Response.json(target.includes('101.28.223.209')
        ? {
          code: 200,
          detail: { country:'中国', state:'河北', city:'邯郸', district:'峰峰矿区', zipcode:'056100', isp:'中国联通' },
          adcode: { p:'河北', c:'邯郸' },
        }
        : {
          code: 200,
          detail: { country:'美国', state:'加利福尼亚州', city:'洛杉矶', district:'', zipcode:'90060', isp:'Back Waves' },
          adcode: { p:'', c:'' },
        })
    }
    return new Response('provider unavailable', { status: 503 })
  }
  try {
    const result = await notifyVisit(env, {
      visitorId: 'visitor-dns-leak',
      visitorName: 'DNS 访客',
      ip: '142.249.39.201',
      dnsIps: ['101.28.223.209', '192.168.1.2'],
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36',
      referrer: 'https://flandretiamat.dpdns.org/',
      cf: { country:'United States', region:'California', city:'Los Angeles', postalCode:'90060', asn:153371, org:'Back Waves' },
    })
    assert.deepEqual(result, { sent: true })
    assert.equal(sent.length, 1)
    assert.match(sent[0].subject, /检测到 DNS 泄漏/)
    assert.match(sent[0].text, /DNS 出口：101\.28\.223\.209（中国 · 河北 · 邯郸/)
    assert.match(sent[0].text, /DNS 泄漏/)
    assert.doesNotMatch(sent[0].text, /192\.168\.1\.2/)
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})
