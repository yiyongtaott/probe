// Best-effort public-IP discovery through WebRTC ICE candidates (STUN).
// This can reveal a direct/split-tunnel public IP that differs from the HTTP proxy exit.

function parseIPv4(value) {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) return null
  const parts = value.split('.').map(Number)
  return parts.every(part => part >= 0 && part <= 255) ? parts : null
}

function expandIPv6(value) {
  if (!value.includes(':')) return null
  const pieces = value.split('::')
  if (pieces.length > 2) return null
  const head = pieces[0] ? pieces[0].split(':') : []
  const tail = pieces.length === 2 ? (pieces[1] ? pieces[1].split(':') : []) : []
  if (pieces.length === 1 && head.length !== 8) return null
  if (pieces.length === 2 && head.length + tail.length >= 8) return null
  const fill = pieces.length === 2 ? 8 - head.length - tail.length : 0
  const groups = [...head, ...Array(fill).fill('0'), ...tail]
  if (groups.length !== 8 || groups.some(group => !/^[0-9a-f]{1,4}$/i.test(group))) return null
  return groups.map(group => parseInt(group, 16))
}

export function normalizeIp(value) {
  let ip = String(value == null ? '' : value).trim().toLowerCase().replace(/^\[|\]$/g, '')
  if (ip.includes('%')) ip = ip.split('%')[0]
  const mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/)
  if (mapped) ip = mapped[1]
  if (!ip.includes(':')) return ip
  const groups = expandIPv6(ip)
  return groups ? groups.map(group => group.toString(16).padStart(4, '0')).join(':') : ip
}

export function isPublicIp(value) {
  const ip = normalizeIp(value)
  const v4 = parseIPv4(ip)
  if (v4) {
    const [a, b, c] = v4
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false
    if (a === 100 && b >= 64 && b <= 127) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && b === 168) return false
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false
    if (a === 198 && (b === 18 || b === 19)) return false
    if (a === 198 && b === 51 && c === 100) return false
    if (a === 203 && b === 0 && c === 113) return false
    return true
  }
  const groups = expandIPv6(ip)
  if (!groups) return false
  if (groups.every(group => group === 0)) return false
  if (groups.slice(0, 7).every(group => group === 0) && groups[7] === 1) return false
  const first = groups[0]
  if ((first & 0xfe00) === 0xfc00) return false
  if ((first & 0xffc0) === 0xfe80) return false
  if ((first & 0xff00) === 0xff00) return false
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return false
  return true
}

export function parseCandidateIps(candidate) {
  if (typeof candidate !== 'string') return []
  const text = candidate.trim().replace(/^a=/, '')
  const parts = text.split(/\s+/)
  const ip = parts[4]
  const typeIndex = parts.indexOf('typ')
  const type = typeIndex >= 0 ? parts[typeIndex + 1] : ''
  if (!ip || !['srflx', 'host'].includes(type) || !isPublicIp(ip)) return []
  return [{ ip: normalizeIp(ip), type }]
}

export async function collectWebRtcPublicIps({
  timeoutMs = 2500,
  graceMs = 350,
  RTCPeerConnectionImpl = globalThis.RTCPeerConnection,
} = {}) {
  if (typeof RTCPeerConnectionImpl !== 'function') return { ips: [], supported: false }
  return new Promise(resolve => {
    let settled = false
    let graceTimer = 0
    let timeoutTimer = 0
    let pc
    const ips = new Set()
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(graceTimer)
      clearTimeout(timeoutTimer)
      try { pc?.close?.() } catch { /* ignore */ }
      resolve({ ips: [...ips], supported: true })
    }
    try {
      pc = new RTCPeerConnectionImpl({
        iceServers: [
          { urls: 'stun:ipleak.net:3478' },
          { urls: 'stun:stun.cloudflare.com:3478' },
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun.qq.com:3478' },
        ],
      })
    } catch {
      resolve({ ips: [], supported: false })
      return
    }
    timeoutTimer = setTimeout(finish, timeoutMs)
    pc.onicecandidate = event => {
      const candidate = event?.candidate
      if (!candidate) {
        finish()
        return
      }
      for (const item of parseCandidateIps(candidate.candidate)) {
        ips.add(item.ip)
        if (item.type === 'srflx' && !graceTimer) graceTimer = setTimeout(finish, graceMs)
      }
    }
    try {
      pc.createDataChannel?.('probe')
      Promise.resolve(pc.createOffer())
        .then(offer => pc.setLocalDescription(offer))
        .catch(finish)
    } catch {
      finish()
    }
  })
}

let probePromise = null

export function getWebRtcPublicIps() {
  if (!probePromise) {
    probePromise = collectWebRtcPublicIps().catch(() => ({ ips: [], supported: false }))
  }
  return probePromise
}

export function resetWebRtcProbe() {
  probePromise = null
}
