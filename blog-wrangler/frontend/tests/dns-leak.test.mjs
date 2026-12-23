import test from 'node:test'
import assert from 'node:assert/strict'
import { collectDnsResolvers, getDnsResolvers, resetDnsProbe } from '../src/utils/dnsLeak.js'

const ID = 'abcdef0123456789'

function resultFetch() {
  const urls = []
  const fetcher = async (url, options) => {
    urls.push({ url, options })
    if (url === '/api/dnsleak/id') return Response.json({ id: ID })
    if (url.startsWith('/api/dnsleak/result')) {
      return Response.json({ pending: false, resolvers: ['172.69.21.106', '2404:6800:4005:0c00::129'] })
    }
    return new Response('', { status: 200 })
  }
  return { fetcher, urls }
}

test('DNS probe asks the Worker for an ID, triggers probes and reads the Worker result', async () => {
  const { fetcher, urls } = resultFetch()
  const result = await collectDnsResolvers({ fetcher, probeCount: 3, timeoutMs: 1000 })
  assert.deepEqual(result.resolvers, ['172.69.21.106', '2404:6800:4005:0c00:0000:0000:0000:0129'])
  assert.equal(result.supported, true)
  assert.equal(urls.length, 5)
  const idRequest = urls.find(entry => entry.url === '/api/dnsleak/id')
  assert.equal(idRequest.options.mode, 'cors')
  assert.equal(idRequest.options.credentials, 'omit')
  const probes = urls.filter(entry => entry.url.includes('.bash.ws/'))
  assert.equal(probes.length, 3)
  for (const { url, options } of probes) {
    assert.match(url, /^https:\/\/\d+\.abcdef0123456789\.bash\.ws\/$/)
    assert.equal(options.mode, 'no-cors')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.credentials, 'omit')
  }
  const resultRequest = urls.find(entry => entry.url.startsWith('/api/dnsleak/result'))
  assert.equal(resultRequest.url, '/api/dnsleak/result?id=abcdef0123456789')
  assert.equal(resultRequest.options.mode, 'cors')
})

test('DNS probe filters invalid resolver addresses and reports unsupported without fetch', async () => {
  const previous = globalThis.__PROBE_DNS_LEAK_DISABLED__
  try {
    globalThis.__PROBE_DNS_LEAK_DISABLED__ = true
    assert.deepEqual(await collectDnsResolvers({ fetcher: () => { throw new Error('must not fetch') } }), {
      resolvers: [],
      supported: false,
    })
    globalThis.__PROBE_DNS_LEAK_DISABLED__ = false
    assert.deepEqual(await collectDnsResolvers({ fetcher: null }), {
      resolvers: [],
      supported: false,
    })
    const filtered = await collectDnsResolvers({
      probeCount: 1,
      fetcher: async url => {
        if (url === '/api/dnsleak/id') return Response.json({ id: ID })
        if (url.startsWith('/api/dnsleak/result')) {
          return Response.json({ resolvers: ['192.168.1.2', 'not-an-ip', '8.8.8.8'] })
        }
        return new Response('', { status: 200 })
      },
    })
    assert.deepEqual(filtered, { resolvers: ['8.8.8.8'], supported: true })
  } finally {
    globalThis.__PROBE_DNS_LEAK_DISABLED__ = previous
  }
})

test('DNS probe polls pending Worker reports and caches a probe promise', async () => {
  resetDnsProbe()
  const originalFetch = globalThis.fetch
  let calls = 0
  let reportCalls = 0
  globalThis.fetch = async url => {
    calls++
    if (url === '/api/dnsleak/id') return Response.json({ id: ID })
    if (String(url).startsWith('/api/dnsleak/result')) {
      reportCalls++
      if (reportCalls === 1) return Response.json({ pending: true })
      return Response.json({ pending: false, resolvers: ['101.28.223.209'] })
    }
    return new Response('', { status: 200 })
  }
  try {
    const first = await getDnsResolvers()
    const second = await getDnsResolvers()
    assert.deepEqual(first, { resolvers: ['101.28.223.209'], supported: true })
    assert.deepEqual(second, first)
    assert.equal(reportCalls, 2)
    assert.equal(calls, 7, 'id, four probes, one pending result and one resolved result')
  } finally {
    globalThis.fetch = originalFetch
    resetDnsProbe()
  }
})
