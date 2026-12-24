// Copy and lookup helpers for the playful tab-presence companion.
// Everything here is browser-local except the optional public IP lookup.

export const TITLE_VARIANTS = [
  '别走…',
  '回来。',
  '我在你身后',
  '你要去哪儿？',
  '别丢下我一个人…',
  '再看一眼再走嘛',
  '切换标签页也没用哦',
  '我数到三，你就回来。',
]

const TIME_MESSAGES = {
  late: [
    { title:'这么晚了，还在视奸吗', body:'都这个点了，屏幕那头的人还不睡？' },
    { title:'夜深了，你还在啊', body:'凌晨的页面，只为你一个人亮着。' },
    { title:'还不睡吗？', body:'再盯下去，我可要记住你的黑眼圈了。' },
    { title:'这个时间还不睡', body:'是在等我，还是单纯舍不得关掉页面？' },
    { title:'凌晨的访客', body:'这么晚了还在看我，小心明天起不来。' },
  ],
  breakfast: [
    { title:'早饭吃了吗？', body:'别空着肚子视奸，去吃点热乎的吧。' },
    { title:'到早饭时间了', body:'先放下页面，早餐可不能省。' },
    { title:'早晨打卡', body:'这么早就来看我，顺便去吃个早饭？' },
    { title:'该吃早饭啦', body:'吃完再回来，我哪儿也不去。' },
  ],
  lunch: [
    { title:'午饭时间到了', body:'别光顾着看我，记得按时吃饭。' },
    { title:'该吃午饭了', body:'屏幕不会跑，先去填饱肚子吧。' },
    { title:'饭点提醒', body:'中午了，你是准备看着页面下饭吗？' },
    { title:'午安，吃饭了吗？', body:'再忙也要好好吃一顿午饭。' },
  ],
  dinner: [
    { title:'晚饭吃了吗？', body:'到饭点了，别只盯着屏幕。' },
    { title:'该吃晚饭了', body:'先去吃点东西，回来我再陪你。' },
    { title:'傍晚的提醒', body:'这个时间，厨房比页面更需要你。' },
    { title:'饭点到了', body:'放下鼠标，去吃顿像样的晚饭吧。' },
  ],
  day: [
    { title:'你回来了', body:'我就知道你还会点回来的。' },
    { title:'抓到你了', body:'刚才去哪儿了？页面可一直开着呢。' },
    { title:'欢迎回来', body:'离开的这一小会儿，我可都记着。' },
    { title:'别来无恙', body:'又见面了，今天也打算盯我多久？' },
    { title:'我就站在这儿', body:'你切走再切回来，我都在原地等你。' },
  ],
}

const BATTERY_MESSAGES = [
  { title:'快去充电', body:'电量已经低于 10% 了，别等它自己关机。' },
  { title:'快没电了', body:'先去插上充电器，再回来继续看也不迟。' },
  { title:'电量告急', body:'只剩 {level}% 的电了，快去充电！' },
  { title:'该充电了', body:'再视奸下去，屏幕就要先你一步离开了。' },
  { title:'电池在求救', body:'剩余电量 {level}%，快去找充电器吧。' },
]

const LOCATION_MESSAGES = [
  { title:'找到你了', body:'我知道你正在{place}。' },
  { title:'别躲了', body:'我知道你正在{place}，对吧？' },
  { title:'我知道你在哪', body:'你正在{place}——这次可没猜。' },
  { title:'你被看到了', body:'我知道你正在{place}，离屏幕别太远。' },
  { title:'定位成功', body:'原来你正在{place}，还打算装作不在吗？' },
]

const LOCATION_FALLBACK_MESSAGES = [
  { title:'我知道你还在看', body:'就算查不到你在哪，我也知道屏幕这边有个人。' },
  { title:'位置不重要', body:'不管你在哪儿，切走又回来的人都是你。' },
  { title:'别紧张', body:'这次没查到你的位置，但我记住你回来了。' },
  { title:'你还在屏幕前', body:'躲在哪儿都没用，页面还亮着呢。' },
]

const LEAK_MESSAGES = [
  { title:'开着梯子访问被发现了', body:'WebRTC 泄漏了另一个出口，两个 IP 和地址都查到了。' },
  { title:'抓到你了，代理', body:'访问出口和 WebRTC 出口不是同一个 IP。' },
  { title:'两个出口都看到了', body:'你正在用梯子访问，但 WebRTC 把直连出口漏了出来。' },
  { title:'梯子漏风了', body:'WebRTC 泄漏机制已经把你的另一个 IP 暴露出来。' },
  { title:'别装了，开着梯子吧', body:'一个访问出口、一个 WebRTC 出口，两个都在这儿。' },
]

const DNS_LEAK_MESSAGES = [
  { title:'DNS 泄漏被发现了', body:'访问出口和 DNS 解析出口不在同一个地方。' },
  { title:'DNS 跑出去了', body:'你的 DNS 查询没有跟着梯子走，解析出口已经露出来了。' },
  { title:'DNS 也漏了', body:'WebRTC 没漏不代表 DNS 没漏，这次抓到的是 DNS 解析出口。' },
]

const DNS_PARTIAL_MESSAGES = [
  { title:'DNS 部分跑出去了', body:'部分 DNS 解析出口不在访问出口那边，另一部分还在。' },
  { title:'DNS 有点漏', body:'不是所有 DNS 都漏了，但有解析器不在访问出口的国家/地区。' },
  { title:'DNS 出口没全跟梯子走', body:'有 DNS 解析器匹配访问出口，也有解析器露在了外面。' },
]

const LEAK_DNS_MESSAGES = [
  { title:'梯子和 DNS 都漏了', body:'开着梯子访问被发现了，WebRTC 和 DNS 解析出口都露了出来。' },
  { title:'两个出口，外加 DNS', body:'WebRTC 暴露了另一个出口，DNS 解析出口也不在访问出口那边。' },
  { title:'梯子漏了，DNS 也漏了', body:'访问出口、WebRTC 出口和 DNS 解析出口全都被看到了。' },
]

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

export const BATTERY_LOW_LEVEL = 0.1
export const BATTERY_TRIGGER_CHANCE = 0.6

const lastPicks = new Map()

function cleanText(value, max = 120) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function fillTemplate(template, variables = {}) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, key) =>
    variables[key] == null ? '' : String(variables[key]))
}

function pickFrom(list, key, random = Math.random) {
  if (!Array.isArray(list) || !list.length) return null
  let index = Math.min(list.length - 1, Math.floor(random() * list.length))
  if (list.length > 1 && lastPicks.get(key) === index) index = (index + 1) % list.length
  lastPicks.set(key, index)
  return list[index]
}

export function pickTitle(random = Math.random) {
  return pickFrom(TITLE_VARIANTS, 'title', random)
}

export function classifyTime(date = new Date()) {
  const minutes = date.getHours() * 60 + date.getMinutes()
  const time = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
  if (minutes >= 23 * 60 || minutes < 5 * 60) return { key:'late', label:'深夜', time }
  if (minutes >= 6 * 60 && minutes < 9 * 60 + 30) return { key:'breakfast', label:'早饭时间', time }
  if (minutes >= 11 * 60 && minutes < 13 * 60 + 30) return { key:'lunch', label:'午饭时间', time }
  if (minutes >= 17 * 60 && minutes < 19 * 60 + 30) return { key:'dinner', label:'晚饭时间', time }
  return { key:'day', label:'日常', time }
}

export function buildTimeMessage(classification = classifyTime(), random = Math.random) {
  const template = pickFrom(TIME_MESSAGES[classification.key] || TIME_MESSAGES.day, 'time:' + classification.key, random)
  return {
    category: classification.key,
    eyebrow: classification.label + ' · ' + classification.time,
    title: template.title,
    body: template.body,
    detail: '本地时间 ' + classification.time,
  }
}

export function buildBatteryMessage(level, random = Math.random) {
  const percent = Math.max(0, Math.min(99, Math.round(Number(level) * 100)))
  const template = pickFrom(BATTERY_MESSAGES, 'battery', random)
  return {
    category: 'battery',
    eyebrow: '电量告急',
    title: fillTemplate(template.title, { level: percent }),
    body: fillTemplate(template.body, { level: percent }),
    detail: '剩余电量 ' + percent + '%',
  }
}

export function shouldTriggerBattery(battery, random = Math.random) {
  if (!battery || battery.charging) return false
  const level = Number(battery.level)
  if (!Number.isFinite(level) || level >= BATTERY_LOW_LEVEL) return false
  return random() < BATTERY_TRIGGER_CHANCE
}

export function buildLocationMessage(location, random = Math.random) {
  const place = cleanText(location?.place, 180)
  if (!place) return buildLocationFallbackMessage(random)
  const template = pickFrom(LOCATION_MESSAGES, 'location', random)
  return {
    category: 'location',
    eyebrow: 'IP 定位',
    title: fillTemplate(template.title, { place }),
    body: fillTemplate(template.body, { place }),
    detail: location?.detail || '',
  }
}

export function buildLocationPendingMessage() {
  return {
    category: 'location',
    eyebrow: 'IP 定位',
    title: '让我看看你在哪…',
    body: '别急，马上就知道你藏在哪个角落了。',
    detail: '',
    pending: true,
  }
}

export function buildLocationFallbackMessage(random = Math.random) {
  const template = pickFrom(LOCATION_FALLBACK_MESSAGES, 'location-fallback', random)
  return {
    category: 'location',
    eyebrow: 'IP 定位',
    title: template.title,
    body: template.body,
    detail: '未能获取位置信息',
  }
}

export function buildLeakMessage({ proxy, leaks = [], dns = [], dnsLeak = false, dnsPartial = false } = {}, random = Math.random) {
  const proxyDetected = Array.isArray(leaks) && leaks.length > 0
  const templates = proxyDetected && dnsLeak
    ? LEAK_DNS_MESSAGES
    : proxyDetected ? LEAK_MESSAGES : dnsPartial ? DNS_PARTIAL_MESSAGES : DNS_LEAK_MESSAGES
  const template = pickFrom(
    templates,
    proxyDetected && dnsLeak ? 'leak-dns' : proxyDetected ? 'leak' : 'dns-leak',
    random,
  )
  const facts = []
  const proxyIp = cleanText(proxy?.ip, 80)
  const proxyPlace = cleanText(proxy?.place, 180)
  if (proxyIp || proxyPlace) {
    facts.push({ label: '访问出口', value: [proxyIp, proxyPlace].filter(Boolean).join(' · ') })
  }
  const list = Array.isArray(leaks) ? leaks.slice(0, 2) : []
  list.forEach((leak, index) => {
    const ip = cleanText(leak?.ip, 80)
    const place = cleanText(leak?.place, 180)
    if (!ip && !place) return
    facts.push({
      label: list.length > 1 ? 'WebRTC 出口 ' + (index + 1) : 'WebRTC 出口',
      value: [ip, place].filter(Boolean).join(' · '),
    })
  })
  const dnsList = Array.isArray(dns) ? dns.slice(0, 2) : []
  dnsList.forEach((resolver, index) => {
    const ip = cleanText(resolver?.ip, 80)
    const place = cleanText(resolver?.place, 180)
    if (!ip && !place) return
    facts.push({
      label: dnsList.length > 1 ? 'DNS 出口 ' + (index + 1) : 'DNS 出口',
      value: [ip, place].filter(Boolean).join(' · '),
    })
  })
  return {
    category: 'leak',
    eyebrow: proxyDetected && dnsLeak ? '代理/VPN 与 DNS 检测' : proxyDetected ? '代理/VPN 检测' : 'DNS 泄漏检测',
    title: template.title,
    body: template.body,
    detail: proxyDetected && dnsLeak
      ? dnsPartial
        ? '检测到 WebRTC 泄漏，且部分 DNS 解析出口与访问出口不一致'
        : '检测到 WebRTC 泄漏与 DNS 泄漏：访问出口、直连出口和 DNS 解析出口不一致'
      : proxyDetected
        ? '检测到 WebRTC 泄漏：访问出口与直连出口不同'
        : dnsPartial
          ? '检测到部分 DNS 解析出口与访问出口不一致'
          : '检测到 DNS 泄漏：DNS 解析出口与访问出口不一致',
    facts,
  }
}

const locationCache = new Map()

export function resetLocationCache() {
  locationCache.clear()
}

let observedIpCache = ''

export function resetObservedIpCache() {
  observedIpCache = ''
}

export async function fetchObservedIp({ fetcher = globalThis.fetch, timeoutMs = 5000 } = {}) {
  if (observedIpCache) return observedIpCache
  if (typeof fetcher !== 'function') throw new Error('IP lookup unavailable')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetcher('/api/ip', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    })
    if (!response || !response.ok) throw new Error('IP lookup failed')
    const data = await response.json()
    const ip = cleanText(data?.ip, 64)
    if (!ip) throw new Error('IP lookup failed')
    observedIpCache = ip
    return ip
  } finally {
    clearTimeout(timer)
  }
}

export async function lookupIpLocation({ ip = '', fetcher = globalThis.fetch, timeoutMs = 9000, cacheTtlMs = 5 * 60 * 1000 } = {}) {
  const key = ip || 'self'
  const cached = locationCache.get(key)
  if (cached && cached.until > Date.now()) return cached.value
  if (typeof fetcher !== 'function') throw new Error('IP lookup unavailable')
  const endpoint = ip ? '/api/geo?ip=' + encodeURIComponent(ip) : '/api/geo'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetcher(endpoint, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    })
    if (!response || !response.ok) throw new Error('IP lookup failed')
    const data = await response.json()
    const place = cleanText(data?.place, 180)
    if (!place) throw new Error('IP lookup failed')
    const location = {
      ip: cleanText(data?.ip, 64) || ip,
      place,
      detail: cleanText(data?.detail, 200),
      country: cleanText(data?.country, 60),
      region: cleanText(data?.region, 60),
      city: cleanText(data?.city, 60),
      district: cleanText(data?.district, 60),
      isp: cleanText(data?.isp, 80),
      org: cleanText(data?.org, 80),
    }
    locationCache.set(key, { value: location, until: Date.now() + cacheTtlMs })
    return location
  } finally {
    clearTimeout(timer)
  }
}
