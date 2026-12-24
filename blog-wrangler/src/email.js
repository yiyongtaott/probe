// Visitor visit email reminders, delivered through Resend.
// The API key stays on the Worker (RESEND_API_KEY) and is never sent to the browser.

import { lookupGeo, normalizeIp, normalizePublicIps } from './geo.js'

export const DEFAULT_NOTIFY_ACCOUNT = 'FlandreTiamat'
export const DEFAULT_NOTIFY_EMAIL = '2314063607@qq.com'
export const DEFAULT_RESEND_FROM = 'FlandreTiamat <probe@flandretiamat.dpdns.org>'
export const VISIT_NOTIFY_COOLDOWN_MS = 30 * 60 * 1000

const EMAIL_PATTERN = /^[^\s@<>"]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/

let _emailSchemaReady = false

export function validEmail(value) {
  const email = String(value ?? '').trim()
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null
}

export function normalizeEmailConfig(row) {
  return {
    enabled: row ? !!row.enabled : true,
    recipient: validEmail(row?.recipient) || DEFAULT_NOTIFY_EMAIL,
  }
}

export async function ensureEmailSchema(env) {
  if (_emailSchemaReady) return
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS user_email_settings (
        username TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL DEFAULT 1,
        recipient TEXT NOT NULL DEFAULT '2314063607@qq.com',
        updated_at INTEGER NOT NULL DEFAULT 0
    )`
  ).run()
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS visitor_notify_state (
        visitor_id TEXT PRIMARY KEY,
        last_notified_at INTEGER NOT NULL
    )`
  ).run()
  _emailSchemaReady = true
}

export async function getEmailConfig(env, username) {
  await ensureEmailSchema(env)
  const row = await env.DB.prepare(
    `SELECT enabled, recipient FROM user_email_settings WHERE username = ?`
  ).bind(username).first()
  return normalizeEmailConfig(row)
}

export async function saveEmailConfig(env, username, input = {}) {
  await ensureEmailSchema(env)
  const recipient = validEmail(input.recipient)
  if (!recipient) {
    const error = new Error('请输入有效的接收邮箱。')
    error.status = 400
    throw error
  }
  const enabled = input.enabled === true || input.enabled === 1 || input.enabled === '1' || input.enabled === 'true'
  await env.DB.prepare(
    `INSERT INTO user_email_settings (username, enabled, recipient, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(username) DO UPDATE SET
        enabled = excluded.enabled,
        recipient = excluded.recipient,
        updated_at = excluded.updated_at`
  ).bind(username, enabled ? 1 : 0, recipient, Date.now()).run()
  return { enabled, recipient }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch])
}

function cleanText(value, max = 160) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

const COUNTRY_ALIASES = {
  '中国': 'cn', china: 'cn', cn: 'cn',
  '美国': 'us', 'united states': 'us', 'united states of america': 'us', usa: 'us', us: 'us',
  '加拿大': 'ca', canada: 'ca', ca: 'ca',
  '日本': 'jp', japan: 'jp', jp: 'jp',
  '韩国': 'kr', 'south korea': 'kr', korea: 'kr', kr: 'kr',
  '香港': 'hk', 'hong kong': 'hk', hk: 'hk',
  '台湾': 'tw', taiwan: 'tw', tw: 'tw',
  '新加坡': 'sg', singapore: 'sg', sg: 'sg',
  '英国': 'uk', 'united kingdom': 'uk', uk: 'uk',
  '德国': 'de', germany: 'de', de: 'de',
  '法国': 'fr', france: 'fr', fr: 'fr',
  '澳大利亚': 'au', australia: 'au', au: 'au',
  '俄罗斯': 'ru', russia: 'ru', ru: 'ru',
  '印度': 'in', india: 'in', in: 'in',
  '荷兰': 'nl', netherlands: 'nl', nl: 'nl',
  '瑞典': 'se', sweden: 'se', se: 'se',
  '瑞士': 'ch', switzerland: 'ch', ch: 'ch',
  '意大利': 'it', italy: 'it', it: 'it',
  '西班牙': 'es', spain: 'es', es: 'es',
  '巴西': 'br', brazil: 'br', br: 'br',
  '墨西哥': 'mx', mexico: 'mx', mx: 'mx',
  '土耳其': 'tr', turkey: 'tr', tr: 'tr',
  '阿联酋': 'ae', 'united arab emirates': 'ae', ae: 'ae',
  '马来西亚': 'my', malaysia: 'my', my: 'my',
  '泰国': 'th', thailand: 'th', th: 'th',
  '越南': 'vn', vietnam: 'vn', vn: 'vn',
  '菲律宾': 'ph', philippines: 'ph', ph: 'ph',
  '印度尼西亚': 'id', indonesia: 'id', id: 'id',
}

export function countryKey(value) {
  const key = cleanText(value, 80).toLowerCase()
  return COUNTRY_ALIASES[key] || key
}

function placeKey(value) {
  return cleanText(value, 80)
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(?:省|市|区|县|自治州|地区|盟)$/u, '')
}

function networkKind(value) {
  const text = cleanText(value, 120).toLowerCase().replace(/\s+/g, '')
  if (!text) return ''
  if (/chinaunicom|中国联通|联通/.test(text)) return 'china-unicom'
  if (/chinamobile|中国移动|移动/.test(text)) return 'china-mobile'
  if (/chinatelecom|中国电信|电信/.test(text)) return 'china-telecom'
  return text
}

function sameWebRtcPlace(a, b) {
  const aCity = placeKey(a?.city)
  const bCity = placeKey(b?.city)
  if (aCity && bCity) return aCity === bCity
  const aRegion = placeKey(a?.region)
  const bRegion = placeKey(b?.region)
  return !!aRegion && aRegion === bRegion
}

function sameWebRtcNetwork(a, b, accessNetwork = '') {
  const access = [a?.isp, a?.org, accessNetwork].map(networkKind).filter(Boolean)
  const webrtc = [b?.isp, b?.org].map(networkKind).filter(Boolean)
  return access.some(value => webrtc.includes(value))
}

export function isWebRtcLeak({ accessIp, webrtcIp, accessLocation, webrtcLocation, accessNetwork = '' } = {}) {
  if (!accessIp || !webrtcIp || accessIp === webrtcIp) return false
  const accessCountry = countryKey(accessLocation?.country)
  const webrtcCountry = countryKey(webrtcLocation?.country)
  if (!accessCountry || !webrtcCountry) return false
  if (accessCountry !== webrtcCountry) return true
  if (sameWebRtcPlace(accessLocation, webrtcLocation)) return false
  if (sameWebRtcNetwork(accessLocation, webrtcLocation, accessNetwork)) return false
  const accessCity = placeKey(accessLocation?.city) || placeKey(accessLocation?.region)
  const webrtcCity = placeKey(webrtcLocation?.city) || placeKey(webrtcLocation?.region)
  return !!accessCity && !!webrtcCity
}

export function describeClient(userAgent = '') {
  const browser = /Edg\//.test(userAgent) ? 'Edge'
    : /OPR\//.test(userAgent) ? 'Opera'
      : /Firefox\//.test(userAgent) ? 'Firefox'
        : /Chrome\//.test(userAgent) ? 'Chrome'
          : /Safari\//.test(userAgent) ? 'Safari' : '未知浏览器'
  const system = /Android/.test(userAgent) ? 'Android'
    : /iPhone|iPad|iPod/.test(userAgent) ? 'iOS'
      : /Windows/.test(userAgent) ? 'Windows'
        : /Macintosh|Mac OS X/.test(userAgent) ? 'macOS'
          : /Linux/.test(userAgent) ? 'Linux' : '未知系统'
  return browser + ' · ' + system
}

export function formatShanghaiTime(timestamp = Date.now()) {
  return new Date(Number(timestamp) + 8 * 3600000)
    .toISOString().slice(0, 19).replace('T', ' ') + ' (UTC+8)'
}

export function describeVisit({
  visitorName, ip, userAgent, referrer, cf, leaks = [], serverLocation = null,
  dnsResolvers = [], dnsLeak = false, dnsPartial = false,
}) {
  const context = cf && typeof cf === 'object' ? cf : {}
  const name = cleanText(visitorName || '访客', 60) || '访客'
  const place = [context.country, context.region, context.city].map(part => cleanText(part, 60)).filter(Boolean).join(' · ')
  const location = place + (context.postalCode ? '（邮编 ' + cleanText(context.postalCode, 24) + '）' : '')
  const network = [context.asn != null ? 'AS' + context.asn : '', cleanText(context.org, 80)].filter(Boolean).join(' ')
  const leakList = Array.isArray(leaks) ? leaks.filter(leak => leak && leak.ip).slice(0, 2) : []
  const leaked = leakList.length > 0
  const dnsList = Array.isArray(dnsResolvers) ? dnsResolvers.filter(resolver => resolver && resolver.ip).slice(0, 2) : []
  const showDns = dnsList.length > 0 && (leaked || dnsLeak)
  const serverIp = cleanText(ip || 'unknown', 80)
  const serverPlace = cleanText(serverLocation?.place, 140) || location
  const rows = [
    ['访客', name],
    ['时间', formatShanghaiTime()],
  ]
  if (leaked) {
    rows.push(['访问出口', serverIp + (serverPlace ? '（' + serverPlace + '）' : '')])
    for (const leak of leakList) {
      const leakPlace = cleanText(leak.location?.place, 140)
      rows.push(['WebRTC 出口', cleanText(leak.ip, 80) + (leakPlace ? '（' + leakPlace + '）' : '')])
    }
    rows.push(['代理/VPN', '检测到 WebRTC 泄漏：WebRTC 暴露了与访问出口不同的 IP'])
  } else {
    rows.push(['IP', serverIp])
    rows.push(['IP 归属', location || '未知（请求未携带地区信息）'])
  }
  if (showDns) {
    dnsList.forEach((resolver, index) => {
      const resolverPlace = cleanText(resolver.location?.place, 140)
      rows.push([
        dnsList.length > 1 ? 'DNS 出口 ' + (index + 1) : 'DNS 出口',
        cleanText(resolver.ip, 80) + (resolverPlace ? '（' + resolverPlace + '）' : ''),
      ])
    })
    if (dnsLeak) {
      rows.push(['DNS 泄漏', dnsPartial
        ? '检测到部分 DNS 解析出口与访问出口不在同一国家/地区'
        : '检测到 DNS 解析出口与访问出口不在同一国家/地区'])
    }
  }
  rows.push(['网络', network || '未知'])
  rows.push(['设备', describeClient(String(userAgent || ''))])
  rows.push(['来源页面', cleanText(referrer || '直接访问', 240)])
  const subjectPlace = cleanText(context.city || context.region || context.country, 40)
  const warning = leaked && dnsLeak
    ? (dnsPartial ? '检测到代理/VPN 与部分 DNS 泄漏访问：' : '检测到代理/VPN 与 DNS 泄漏访问：')
    : leaked ? '检测到代理/VPN 访问：'
      : dnsLeak ? (dnsPartial ? '检测到部分 DNS 泄漏访问：' : '检测到 DNS 泄漏访问：')
        : '访客来访提醒：'
  const subject = '[FLandre.Sys] ' + warning +
    name + (subjectPlace ? ' · ' + subjectPlace : '')
  const alertText = leaked && dnsLeak
    ? (dnsPartial
      ? '检测到代理/VPN 与部分 DNS 泄漏：WebRTC 暴露了另一个出口，部分 DNS 解析出口也与访问出口不在同一国家/地区。'
      : '检测到代理/VPN 与 DNS 泄漏：WebRTC 暴露了另一个出口，DNS 解析出口也与访问出口不在同一国家/地区。')
    : leaked
      ? '检测到代理/VPN：WebRTC 暴露了另一个出口 IP，下面同时列出两个地址。'
      : dnsLeak
        ? (dnsPartial
          ? '检测到部分 DNS 泄漏：部分 DNS 解析出口与访问出口不在同一国家/地区，下面列出访问出口与 DNS 出口。'
          : '检测到 DNS 泄漏：DNS 解析出口与访问出口不在同一国家/地区，下面列出访问出口与 DNS 出口。')
        : ''
  const text = rows.map(([label, value]) => label + '：' + value).join('\n')
  const html = `<!doctype html><html lang="zh-CN"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${escapeHtml(subject)}</title>
  <style>
    :root { color-scheme: light; supported-color-schemes: light; }
    @media (prefers-color-scheme: dark) {
      body, .email-bg { background-color:#f5f6f8 !important; color:#1f2328 !important; }
      .email-card { background-color:#ffffff !important; border-color:#d8dee4 !important; }
      .email-title, .email-value { color:#1f2328 !important; }
      .email-label, .email-footer { color:#57606a !important; }
      .email-kicker { color:#b42318 !important; }
    }
  </style>
</head><body class="email-bg" style="margin:0;padding:0;background-color:#f5f6f8 !important;color:#1f2328 !important;font:14px/1.7 -apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',sans-serif">
  <table role="presentation" class="email-bg" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f6f8" style="width:100%;background-color:#f5f6f8 !important;border-collapse:collapse">
    <tr><td align="center" style="padding:24px 12px">
      <table role="presentation" class="email-card" width="560" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:560px;background-color:#ffffff !important;border:1px solid #d8dee4;border-radius:16px;border-collapse:separate">
        <tr><td style="padding:22px 24px">
          <p class="email-kicker" style="margin:0 0 4px;color:#b42318 !important;font:600 12px/1.4 monospace;letter-spacing:.04em">FLandre.Sys · 访客提醒</p>
          <h1 class="email-title" style="margin:0 0 14px;color:#1f2328 !important;font-size:20px;line-height:1.35">有人来网站看你了</h1>
          ${alertText ? '<p class="email-alert" style="margin:0 0 14px;padding:10px 12px;border:1px solid #f3b2b2;border-radius:10px;background-color:#fff4f4 !important;color:#b42318 !important;font-weight:600">' + escapeHtml(alertText) + '</p>' : ''}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse">${rows.map(([label, value]) =>
            `<tr><th class="email-label" align="left" valign="top" style="width:84px;padding:7px 0;text-align:left;vertical-align:top;color:#57606a !important;font-weight:500">${escapeHtml(label)}</th>
            <td class="email-value" style="padding:7px 0;color:#1f2328 !important;word-break:break-all">${escapeHtml(value)}</td></tr>`).join('')}</table>
          <p class="email-footer" style="margin:16px 0 0;color:#57606a !important;font-size:12px;line-height:1.6">此邮件由 Resend 发送。可在仪表盘的「个人设置 → 邮箱提醒」中关闭或修改接收邮箱。</p>
          <p class="email-footer" style="margin:6px 0 0;color:#57606a !important;font-size:12px;line-height:1.6">IP 为触发本次提醒的连接地址；同一设备在 IPv4/IPv6 或不同网络下可能不同。</p>
          ${leaked ? '<p class="email-footer" style="margin:6px 0 0;color:#57606a !important;font-size:12px;line-height:1.6">WebRTC 出口为浏览器通过 STUN 收集并上报的候选地址，可能受 VPN、浏览器策略或网络环境影响。</p>' : ''}
          ${showDns ? '<p class="email-footer" style="margin:6px 0 0;color:#57606a !important;font-size:12px;line-height:1.6">DNS 出口为浏览器通过 ipleak.net 探测到的解析器地址，可能受浏览器 DNS 设置、代理或网络环境影响。</p>' : ''}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`
  return { subject, text, html }
}

export async function notifyVisit(env, visit = {}) {
  if (!visit.visitorId) return { sent: false, reason: 'missing-visitor' }
  if (!env.RESEND_API_KEY) return { sent: false, reason: 'not-configured' }
  const username = env.NOTIFY_ACCOUNT || DEFAULT_NOTIFY_ACCOUNT
  const config = await getEmailConfig(env, username)
  if (!config.enabled) return { sent: false, reason: 'disabled' }

  const now = Date.now()
  const claimed = await env.DB.prepare(
    `INSERT INTO visitor_notify_state (visitor_id, last_notified_at)
     VALUES (?, ?)
     ON CONFLICT(visitor_id) DO UPDATE SET last_notified_at = excluded.last_notified_at
     WHERE visitor_notify_state.last_notified_at <= ?
     RETURNING visitor_id`
  ).bind(visit.visitorId, now, now - VISIT_NOTIFY_COOLDOWN_MS).first()
  if (!claimed) return { sent: false, reason: 'throttled' }

  const serverIp = normalizeIp(visit.ip || '')
  const webrtcIps = normalizePublicIps(visit.webrtcIps)
  const leakIps = serverIp ? webrtcIps.filter(ip => ip !== serverIp).slice(0, 2) : []
  const dnsIps = normalizePublicIps(visit.dnsIps).slice(0, 2)
  let serverLocation = null
  let leaks = []
  let dnsResolvers = []
  let dnsLeak = false
  let dnsPartial = false
  if (leakIps.length || dnsIps.length) {
    const [serverGeo, ...extraGeos] = await Promise.all([
      lookupGeo(serverIp, visit.cf || {}).catch(() => null),
      ...leakIps.map(ip => lookupGeo(ip, {}).catch(() => null)),
      ...dnsIps.map(ip => lookupGeo(ip, {}).catch(() => null)),
    ])
    serverLocation = serverGeo
    leaks = leakIps
      .map((ip, index) => ({ ip, location: extraGeos[index] }))
      .filter(leak => isWebRtcLeak({
        accessIp: serverIp,
        webrtcIp: leak.ip,
        accessLocation: serverLocation || visit.cf,
        webrtcLocation: leak.location,
        accessNetwork: visit.cf?.org || visit.cf?.asOrganization || (visit.cf?.asn != null ? 'AS' + visit.cf.asn : ''),
      }))
    dnsResolvers = dnsIps.map((ip, index) => ({
      ip,
      location: extraGeos[leakIps.length + index],
    }))
    const serverCountry = countryKey(serverLocation?.country || visit.cf?.country)
    if (dnsIps.length && serverCountry) {
      const resolverCountries = dnsResolvers.map(resolver => countryKey(resolver.location?.country))
      const mismatched = resolverCountries.filter(country => country && country !== serverCountry).length
      const matched = resolverCountries.filter(country => country && country === serverCountry).length
      dnsLeak = mismatched > 0
      dnsPartial = dnsLeak && matched > 0
    }
  }
  const message = describeVisit({ ...visit, leaks, dnsResolvers, dnsLeak, dnsPartial, serverLocation })
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.RESEND_FROM || DEFAULT_RESEND_FROM,
      to: [config.recipient],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) {
    console.warn('Visit email send failed', response.status)
    return { sent: false, reason: 'resend-error', status: response.status }
  }
  return { sent: true }
}
