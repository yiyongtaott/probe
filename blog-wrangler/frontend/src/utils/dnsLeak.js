// Best-effort DNS resolver discovery through bash.ws's public DNS-leak test.
// The browser triggers unique DNS lookups; the Worker creates the test ID and
// polls bash.ws so browser CORS/timeouts do not hide results.

import { isPublicIp, normalizeIp } from './webrtcLeak.js'

const ID_PATTERN = /^[a-f0-9]{8,32}$/i

export async function collectDnsResolvers({
  probeCount = 4,
  probeTimeoutMs = 1500,
  idTimeoutMs = 3500,
  resultTimeoutMs = 3000,
  pollAttempts = 10,
  pollDelayMs = 200,
  pollDeadlineMs = 4000,
  fetcher = globalThis.fetch,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  if (globalThis.__PROBE_DNS_LEAK_DISABLED__) return { resolvers: [], supported: false }
  if (typeof fetcher !== 'function') return { resolvers: [], supported: false }

  const request = async (url, options = {}, timeout = probeTimeoutMs) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeout)
    try {
      return await fetcher(url, {
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
        ...options,
      })
    } finally {
      clearTimeout(timer)
    }
  }

  let id = ''
  for (let attempt = 0; attempt < 2 && !ID_PATTERN.test(id); attempt++) {
    try {
      const response = await request('/api/dnsleak/id', {
        headers: { Accept: 'application/json' },
        mode: 'cors',
      }, idTimeoutMs)
      if (response?.ok) {
        const data = await response.json().catch(() => null)
        id = String(data?.id || '').trim()
      }
    } catch {
      id = ''
    }
    if (!ID_PATTERN.test(id) && attempt === 0) await sleep(200)
  }
  if (!ID_PATTERN.test(id)) {
    try {
      const response = await request('https://bash.ws/id', {
        headers: { Accept: 'text/plain' },
        mode: 'cors',
      }, Math.min(idTimeoutMs, 2000))
      if (response?.ok) id = (await response.text()).trim()
    } catch {
      id = ''
    }
  }
  if (!ID_PATTERN.test(id)) return { resolvers: [], supported: false }

  const probes = []
  for (let step = 1; step <= probeCount; step++) {
    probes.push(request(`https://${step}.${id}.bash.ws/`, { mode: 'no-cors' }).catch(() => null))
  }
  await Promise.all(probes)

  const deadline = Date.now() + pollDeadlineMs
  for (let attempt = 0; attempt < pollAttempts; attempt++) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    try {
      const response = await request(
        `/api/dnsleak/result?id=${encodeURIComponent(id)}`,
        { headers: { Accept: 'application/json' }, mode: 'cors' },
        Math.min(resultTimeoutMs, remaining),
      )
      if (response?.ok) {
        const data = await response.json().catch(() => null)
        if (Array.isArray(data?.resolvers)) {
          const resolvers = []
          for (const value of data.resolvers) {
            const ip = normalizeIp(value)
            if (isPublicIp(ip) && !resolvers.includes(ip)) resolvers.push(ip)
            if (resolvers.length >= 2) break
          }
          if (resolvers.length) return { resolvers, supported: true }
        }
      }
    } catch {
      // Keep polling until the short deadline; bash.ws reports can lag probes.
    }
    const left = deadline - Date.now()
    if (left <= 0 || attempt === pollAttempts - 1) break
    await sleep(Math.min(pollDelayMs, left))
  }
  return { resolvers: [], supported: true }
}

let dnsPromise = null

export function getDnsResolvers() {
  if (!dnsPromise) {
    dnsPromise = collectDnsResolvers().catch(() => ({ resolvers: [], supported: false }))
  }
  return dnsPromise
}

export function resetDnsProbe() {
  dnsPromise = null
}
