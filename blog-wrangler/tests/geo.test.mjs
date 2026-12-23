import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearGeoCache,
  isPublicIp,
  lookupGeo,
  mergeGeoCandidates,
  normalizeIp,
  normalizePublicIps,
} from '../src/geo.js'
import worker from '../src/worker-core.js'

function providerFetch(responses) {
  const calls = []
  const fetcher = async (url, init) => {
    calls.push(url)
    for (const [match, response] of Object.entries(responses)) {
      if (url.includes(match)) {
        if (typeof response === 'function') return response(url, init)
        return Response.json(response)
      }
    }
    return new Response('provider unavailable', { status: 503 })
  }
  return { fetcher, calls }
}

test('geolocation consensus prefers the well-supported Handan answer over Chengde/Shijiazhuang', async () => {
  clearGeoCache()
  const { fetcher, calls } = providerFetch({
    'api.vore.top': {
      code: 200,
      ipdata: { info1: '河北', info2: '邯郸', info3: '峰峰矿区', isp: '联通' },
      detail: { country: '中国', state: '河北', city: '邯郸', district: '峰峰矿区', zipcode: '056100', isp: '中国联通', org: '中国联通' },
      adcode: { p: '河北', c: '邯郸' },
    },
    'ip.taobao.com': { code: 0, data: { country: '中国', region: '河北', city: '邯郸', county: '', isp: '联通' } },
    'ip.zxinc.org': { code: 0, data: { country: '中国–河北–邯郸', local: '联通' } },
    'ipwho.is': url => url.includes('lang=zh-CN')
      ? new Response('{"success":false,"message":"404 not found"}', { status: 404 })
      : Response.json({ success: true, country: 'China', region: 'Hebei', city: 'Handan', postal: '056000', connection: { isp: 'CHINA UNICOM' } }),
    'api.ip2location.io': { country_name: 'China', region_name: 'Hebei', city_name: 'Handan', zip_code: '056000', as: 'AS4837 CHINA UNICOM' },
    'api.ip.sb': { country: 'China', region: 'Hebei', city: 'Chengde', postal_code: '067000', isp: 'China Unicom' },
  })
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetcher
  try {
    const location = await lookupGeo('101.28.223.209', { country: 'CN', region: 'Hebei', city: 'Shijiazhuang', postalCode: '050000' })
    assert.match(location.place, /中国 · 河北 · 邯郸 · 峰峰矿区/)
    assert.match(location.place, /056100/)
    assert.match(location.detail, /中国联通/)
    assert.equal(location.city, '邯郸')
    assert.equal(location.district, '峰峰矿区')
    assert.ok(location.sources.includes('vore') && location.sources.includes('taobao') && location.sources.includes('ipsb'))
    const count = calls.length
    const cached = await lookupGeo('101.28.223.209', {})
    assert.equal(cached.place, location.place)
    assert.equal(calls.length, count, 'cached lookup should not repeat provider requests')
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})

test('city consensus outweighs a single high-priority provider', () => {
  const location = mergeGeoCandidates([
    { source: 'vore', weight: 3, country: '中国', region: '河北', city: '承德', district: '', postal: '', isp: '联通', org: '' },
    { source: 'taobao', weight: 3, country: '中国', region: '河北', city: '邯郸', district: '', postal: '', isp: '联通', org: '' },
    { source: 'zxinc', weight: 2, country: '中国', region: '河北', city: '邯郸', district: '', postal: '', isp: '联通', org: '' },
    { source: 'ipsb', weight: 1, country: 'China', region: 'Hebei', city: 'Chengde', district: '', postal: '', isp: 'China Unicom', org: '' },
  ])
  assert.match(location.place, /邯郸/)
  assert.doesNotMatch(location.place, /承德/)
})

test('lookupGeo adds reverse-geocoded district detail from IP.SB coordinates', async () => {
  clearGeoCache()
  const { fetcher, calls } = providerFetch({
    'r.inews.qq.com': { ret: 0, ip: '120.227.74.6', country: '中国', province: '湖南省', city: '岳阳市', district: '' },
    'api.ip.sb': {
      country: 'China', region: 'Hunan', city: 'Yueyang', postal_code: '',
      latitude: 29.3745, longitude: 113.0948, organization: 'China Mobile',
    },
    'api.bigdatacloud.net': {
      city: '岳阳市', locality: '岳阳楼区', postcode: '414000',
      countryName: '中华人民共和国', principalSubdivision: '湖南省',
    },
  })
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetcher
  try {
    const location = await lookupGeo('120.227.74.6', {})
    assert.match(location.place, /中国 · 湖南省 · 岳阳市 · 岳阳楼区/)
    assert.match(location.place, /414000/)
    assert.equal(location.detail, '运营商 China Mobile')
    assert.equal(location.district, '岳阳楼区')
    assert.ok(location.sources.includes('tencent'))
    assert.ok(location.sources.includes('ipsb'))
    assert.ok(calls.some(url => url.startsWith('https://api.bigdatacloud.net/')))
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})

test('reverse geocoding falls back to Nominatim when BigDataCloud is unavailable', async () => {
  clearGeoCache()
  const { fetcher } = providerFetch({
    'r.inews.qq.com': { ret: 0, ip: '120.227.74.6', country: '中国', province: '湖南省', city: '岳阳市', district: '' },
    'api.ip.sb': {
      country: 'China', region: 'Hunan', city: 'Yueyang',
      latitude: 29.3745, longitude: 113.0948, organization: 'China Mobile',
    },
    'api.bigdatacloud.net': () => new Response('rate limited', { status: 429 }),
    'nominatim.openstreetmap.org': {
      address: { district: '岳阳楼区', region: '岳阳市', state: '湖南省', postcode: '414000' },
    },
  })
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetcher
  try {
    const location = await lookupGeo('120.227.74.6', {})
    assert.match(location.place, /中国 · 湖南省 · 岳阳市 · 岳阳楼区/)
    assert.match(location.place, /414000/)
    assert.equal(location.district, '岳阳楼区')
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})

test('lookup falls back to available international providers and returns null when all fail', async () => {
  clearGeoCache()
  const { fetcher } = providerFetch({
    'ipwho.is': url => url.includes('lang=zh-CN')
      ? new Response('down', { status: 503 })
      : Response.json({ success: true, country: 'Japan', region: 'Tokyo', city: 'Shibuya', postal: '150-0002', connection: { isp: 'Example Net' } }),
    'api.ip.sb': { country: 'Japan', region: 'Tokyo', city: 'Shibuya', postal_code: '150-0002', organization: 'Example Net' },
  })
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetcher
  try {
    const fallback = await lookupGeo('203.0.113.44', {})
    assert.match(fallback.place, /Japan|Japan|Tokyo/)
    assert.match(fallback.detail, /Example Net/)
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }

  const failing = providerFetch({})
  globalThis.fetch = failing.fetcher
  try {
    assert.equal(await lookupGeo('203.0.113.45', {}), null)
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})

test('placeholder cities from domestic databases do not override foreign answers', async () => {
  clearGeoCache()
  const { fetcher } = providerFetch({
    'ip.taobao.com': { code: 0, data: { country: '加拿大', region: 'XX', city: 'XX', county: '', isp: 'XX' } },
    'ip.zxinc.org': { code: 0, data: { country: '美国–加利福尼亚州–洛杉矶–洛杉矶', local: 'BackWaves' } },
    'ipwho.is': url => url.includes('lang=zh-CN')
      ? new Response('down', { status: 503 })
      : Response.json({ success: true, country: 'United States', region: 'California', city: 'Los Angeles', postal: '90013', connection: { isp: 'Back Waves' } }),
    'api.ip2location.io': { country_name: 'United States of America', region_name: 'California', city_name: 'Los Angeles', zip_code: '90013', as: 'Back Waves Limited' },
    'api.ip.sb': { country: 'United States', region: 'California', city: 'Los Angeles', postal_code: '90060', organization: 'Back Waves' },
  })
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetcher
  try {
    const location = await lookupGeo('198.51.100.23', { country: 'US', region: 'California', city: 'Los Angeles', postalCode: '90013' })
    assert.match(location.place, /Los Angeles/)
    assert.doesNotMatch(location.place, /加拿大|XX/)
    assert.equal(location.city, 'Los Angeles')
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})

test('public IP validation supports WebRTC candidate lists', () => {
  assert.equal(isPublicIp('101.28.223.209'), true)
  assert.equal(isPublicIp('192.168.1.2'), false)
  assert.equal(isPublicIp('100.64.0.1'), false)
  assert.equal(isPublicIp('127.0.0.1'), false)
  assert.equal(isPublicIp('::1'), false)
  assert.equal(isPublicIp('fd00::1'), false)
  assert.equal(isPublicIp('::ffff:192.168.1.2'), false)
  assert.equal(normalizeIp('::ffff:8.8.8.8'), '8.8.8.8')
  assert.deepEqual(normalizePublicIps([
    '101.28.223.209', '192.168.1.2', '101.28.223.209', '::ffff:8.8.8.8', 'not-an-ip',
  ]), ['101.28.223.209', '8.8.8.8'])
})

test('/api/geo uses CF-Connecting-IP and permits validated public WebRTC IP queries', async () => {
  clearGeoCache()
  const { fetcher } = providerFetch({
    'api.vore.top': url => Response.json(url.includes('101.28.223.209')
      ? {
        code: 200,
        detail: { country: '中国', state: '河北', city: '邯郸', district: '峰峰矿区', zipcode: '056100', isp: '中国联通' },
        adcode: { p: '河北', c: '邯郸' },
      }
      : {
        code: 200,
        detail: { country: '美国', state: '加利福尼亚州', city: '洛杉矶', district: '', zipcode: '90060', isp: 'Back Waves' },
        adcode: { p: '', c: '' },
      }),
  })
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetcher
  try {
    const response = await worker.fetch(new Request('http://localhost/api/geo?ip=101.28.223.209', {
      headers: { 'CF-Connecting-IP': '142.249.39.201' },
    }), {}, {})
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.match(body.place, /邯郸/)
    assert.equal(body.city, '邯郸')
    assert.equal(body.ip, '101.28.223.209')

    const invalid = await worker.fetch(new Request('http://localhost/api/geo?ip=127.0.0.1', {
      headers: { 'CF-Connecting-IP': '142.249.39.201' },
    }), {}, {})
    assert.equal(invalid.status, 400)

    const clientIp = await worker.fetch(new Request('http://localhost/api/ip', {
      headers: { 'CF-Connecting-IP': '142.249.39.201' },
    }), {}, {})
    assert.equal(clientIp.status, 200)
    assert.deepEqual(await clientIp.json(), { ip: '142.249.39.201' })
  } finally {
    globalThis.fetch = originalFetch
    clearGeoCache()
  }
})

test('/api/dnsleak/id proxies and validates a bash.ws test id', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async url => {
    if (String(url) === 'https://bash.ws/id') return new Response('abcdef0123456789')
    return new Response('unavailable', { status: 503 })
  }
  try {
    const response = await worker.fetch(new Request('http://localhost/api/dnsleak/id'), {}, {})
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { id: 'abcdef0123456789' })

    globalThis.fetch = async () => new Response('not-an-id')
    const invalid = await worker.fetch(new Request('http://localhost/api/dnsleak/id'), {}, {})
    assert.equal(invalid.status, 502)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('/api/dnsleak/result returns a matching and a mismatching resolver for the caller country', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async url => {
    if (String(url) === 'https://bash.ws/dnsleak/test/abcdef0123456789?json') {
      return Response.json([
        { ip: '172.69.21.106', country: 'us', type: 'dns' },
        { ip: '2404:6800:4005:0c00::129', country: 'hk', type: 'dns' },
        { ip: '192.168.1.2', country: 'us', type: 'dns' },
        { ip: '1.1.1.1', country: 'us', type: 'dns' },
      ])
    }
    return new Response('unavailable', { status: 503 })
  }
  try {
    const request = new Request('http://localhost/api/dnsleak/result?id=abcdef0123456789')
    Object.defineProperty(request, 'cf', { value: { country: 'US' } })
    const response = await worker.fetch(request, {}, {})
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.pending, false)
    assert.deepEqual(body.resolvers, ['172.69.21.106', '2404:6800:4005:0c00:0000:0000:0000:0129'])
  } finally {
    globalThis.fetch = originalFetch
  }
})
