import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TITLE_VARIANTS,
  buildBatteryMessage,
  buildLeakMessage,
  buildLocationFallbackMessage,
  buildLocationMessage,
  buildTimeMessage,
  classifyTime,
  fetchObservedIp,
  isWebRtcLeak,
  lookupIpLocation,
  pickTitle,
  resetLocationCache,
  resetObservedIpCache,
  shouldTriggerBattery,
} from '../src/utils/tabPresence.js'

test('hidden-tab titles include several varied prompts', () => {
  assert.ok(TITLE_VARIANTS.length >= 5)
  assert.ok(TITLE_VARIANTS.includes('别走…'))
  assert.ok(TITLE_VARIANTS.includes('回来。'))
  assert.ok(TITLE_VARIANTS.includes('我在你身后'))
  const picks = new Set(Array.from({ length: 20 }, () => pickTitle()))
  assert.ok(picks.size >= 3)
})

test('local time selects late-night, meal and day categories', () => {
  assert.equal(classifyTime(new Date(2026, 11, 22, 23, 30)).key, 'late')
  assert.equal(classifyTime(new Date(2026, 11, 22, 4, 59)).key, 'late')
  assert.equal(classifyTime(new Date(2026, 11, 22, 7, 30)).key, 'breakfast')
  assert.equal(classifyTime(new Date(2026, 11, 22, 12, 0)).key, 'lunch')
  assert.equal(classifyTime(new Date(2026, 11, 22, 18, 0)).key, 'dinner')
  assert.equal(classifyTime(new Date(2026, 11, 22, 15, 0)).key, 'day')
  const late = buildTimeMessage(classifyTime(new Date(2026, 11, 22, 23, 30)))
  assert.equal(late.category, 'late')
  assert.match(late.title + late.body, /夜|睡|视奸|凌晨/)
  assert.match(late.detail, /23:30/)
  const lunch = buildTimeMessage(classifyTime(new Date(2026, 11, 22, 12, 10)))
  assert.match(lunch.title + lunch.body, /午饭|吃饭|饭点/)
})

test('message selection avoids immediate repeats', () => {
  const first = buildTimeMessage({ key: 'day', label: '日常', time: '15:00' }, () => 0.1)
  const second = buildTimeMessage({ key: 'day', label: '日常', time: '15:00' }, () => 0.1)
  assert.notEqual(first.title + first.body, second.title + second.body)
})

test('battery prompt only triggers below 10 percent, while not charging, by chance', () => {
  assert.equal(shouldTriggerBattery({ level: 0.1, charging: false }, () => 0), false)
  assert.equal(shouldTriggerBattery({ level: 0.05, charging: true }, () => 0), false)
  assert.equal(shouldTriggerBattery({ level: 0.05, charging: false }, () => 0.99), false)
  assert.equal(shouldTriggerBattery({ level: 0.05, charging: false }, () => 0.1), true)
  assert.equal(shouldTriggerBattery(null, () => 0), false)
  const message = buildBatteryMessage(0.08, () => 0.9)
  assert.equal(message.category, 'battery')
  assert.match(message.body + message.title + message.detail, /8%|充电/)
})

test('location messages use the aggregated place and detail', () => {
  const location = {
    place: '中国 · 河北 · 邯郸 · 峰峰矿区（邮编 056100）',
    detail: '运营商 中国联通',
  }
  const message = buildLocationMessage(location)
  assert.match(message.title + message.body, /邯郸/)
  assert.match(message.detail, /中国联通/)
  assert.equal(buildLocationMessage(null).category, 'location')
  assert.match(buildLocationFallbackMessage().title, /./)
})

test('IP lookup calls the same-origin aggregation endpoint with caching and error handling', async () => {
  resetLocationCache()
  const calls = []
  const fetcher = async (url, options) => {
    calls.push({ url, options })
    return Response.json({
      place: '中国 · 河北 · 邯郸 · 峰峰矿区（邮编 056100）',
      detail: '运营商 中国联通',
      city: '邯郸',
    })
  }
  const first = await lookupIpLocation({ fetcher })
  assert.match(first.place, /中国 · 河北 · 邯郸 · 峰峰矿区/)
  assert.match(first.detail, /中国联通/)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/api/geo')
  assert.equal(calls[0].options.cache, 'no-store')
  assert.equal(calls[0].options.credentials, 'same-origin')
  const second = await lookupIpLocation({ fetcher })
  assert.equal(second.place, first.place)
  assert.equal(calls.length, 1, 'cached lookup should not repeat requests')

  resetLocationCache()
  await assert.rejects(() => lookupIpLocation({ fetcher: async () => new Response('down', { status:503 }) }))
  resetLocationCache()
  await assert.rejects(() => lookupIpLocation({ fetcher: async () => Response.json({ place: '' }) }))
})

test('leak message exposes both exit IPs and their places', () => {
  const message = buildLeakMessage({
    proxy: { ip: '142.249.39.201', place: '美国 · 加利福尼亚州 · 洛杉矶（邮编 90060）' },
    leaks: [{ ip: '101.28.223.209', place: '中国 · 河北 · 邯郸（邮编 056000）' }],
  }, () => 0.1)
  assert.equal(message.category, 'leak')
  assert.match(message.title + message.body, /梯子|代理|WebRTC|出口/)
  assert.equal(message.facts.length, 2)
  assert.equal(message.facts[0].label, '访问出口')
  assert.match(message.facts[0].value, /142\.249\.39\.201/)
  assert.match(message.facts[0].value, /洛杉矶/)
  assert.equal(message.facts[1].label, 'WebRTC 出口')
  assert.match(message.facts[1].value, /101\.28\.223\.209/)
  assert.match(message.facts[1].value, /邯郸/)
})

test('same-network IPv4/IPv6 WebRTC exits are not reported as leaks', () => {
  const access = {
    country: '中国', region: '河北', city: '邯郸', district: '峰峰矿区',
    isp: '中国联通', org: '中国联通',
  }
  const webrtc = {
    country: '中国', region: '河北省', city: '邯郸市', district: '峰峰矿区',
    isp: '联通', org: 'China Unicom',
  }
  assert.equal(isWebRtcLeak({
    accessIp: '101.28.223.209',
    webrtcIp: '2408:821b:2f11:3c61:1cad:bce5:9834:ad88',
    accessLocation: access,
    webrtcLocation: webrtc,
  }), false)
  assert.equal(isWebRtcLeak({
    accessIp: '101.28.223.209',
    webrtcIp: '2408:821b:2f11:3c61:1cad:bce5:9834:ad88',
    accessLocation: access,
    webrtcLocation: { ...webrtc, country: '美国' },
  }), true)
  assert.equal(isWebRtcLeak({
    accessIp: '101.28.223.209',
    webrtcIp: '2408:821b:2f11:3c61:1cad:bce5:9834:ad88',
    accessLocation: access,
    webrtcLocation: null,
  }), false)
})

test('DNS leak message exposes the access exit and resolver exits', () => {
  const message = buildLeakMessage({
    proxy: { ip: '142.249.39.201', place: '美国 · 加利福尼亚州 · 洛杉矶（邮编 90060）' },
    dns: [{ ip: '101.28.223.209', place: '中国 · 河北 · 邯郸（邮编 056000）' }],
    dnsLeak: true,
  }, () => 0.1)
  assert.equal(message.category, 'leak')
  assert.match(message.eyebrow, /DNS/)
  assert.match(message.title + message.body, /DNS|梯子/)
  assert.ok(message.facts.some(fact => fact.label === 'DNS 出口' && fact.value.includes('101.28.223.209')))
  assert.ok(message.facts.some(fact => fact.label === 'DNS 出口' && fact.value.includes('邯郸')))
  assert.match(message.detail, /DNS 泄漏/)
})

test('partial DNS leak message keeps both matching and mismatching resolver exits', () => {
  const message = buildLeakMessage({
    proxy: { ip: '142.249.39.201', place: '美国 · 加利福尼亚州 · 洛杉矶（邮编 90060）' },
    dns: [
      { ip: '172.69.21.106', place: '美国 · 加利福尼亚州 · 圣荷西（邮编 95141）' },
      { ip: '2404:6800:4005:0c00::129', place: 'Hong Kong · Kowloon' },
    ],
    dnsLeak: true,
    dnsPartial: true,
  }, () => 0.1)
  assert.match(message.title + message.body, /部分|有点漏|没全/)
  assert.match(message.detail, /部分 DNS/)
  assert.equal(message.facts.filter(fact => fact.label.startsWith('DNS 出口')).length, 2)
})

test('observed IP and per-IP location lookups are cached', async () => {
  resetObservedIpCache()
  resetLocationCache()
  const calls = []
  const fetcher = async (url, options) => {
    calls.push({ url, options })
    if (url === '/api/ip') return Response.json({ ip: '142.249.39.201' })
    return Response.json({
      ip: '101.28.223.209',
      place: '中国 · 河北 · 邯郸（邮编 056000）',
      detail: '运营商 中国联通',
    })
  }
  assert.equal(await fetchObservedIp({ fetcher }), '142.249.39.201')
  assert.equal(await fetchObservedIp({ fetcher }), '142.249.39.201')
  assert.equal(calls.filter(call => call.url === '/api/ip').length, 1)
  const location = await lookupIpLocation({ fetcher, ip: '101.28.223.209' })
  assert.equal(calls[1].url, '/api/geo?ip=101.28.223.209')
  assert.match(location.place, /邯郸/)
  assert.equal(location.ip, '101.28.223.209')
  await lookupIpLocation({ fetcher, ip: '101.28.223.209' })
  assert.equal(calls.length, 2, 'per-IP location cache should avoid another request')
})
