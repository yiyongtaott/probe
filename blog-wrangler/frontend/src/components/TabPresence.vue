<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Battery, Clock3, Eye, Globe, MoonStar, Sparkles, X } from '@lucide/vue'
import priestessArt from '../assets/priestess.webp'
import {
  buildBatteryMessage,
  buildLocationFallbackMessage,
  buildLocationMessage,
  buildLocationPendingMessage,
  buildLeakMessage,
  buildTimeMessage,
  classifyTime,
  countryKey,
  fetchObservedIp,
  isWebRtcLeak,
  lookupIpLocation,
  pickTitle,
  shouldTriggerBattery,
} from '../utils/tabPresence'
import { getWebRtcPublicIps } from '../utils/webrtcLeak'
import { getDnsResolvers } from '../utils/dnsLeak'

const card = ref(null)
let cardSerial = 0
let cardTimer = 0
let savedTitle = ''
let titleChanged = false
let wasHidden = false
let returnCount = 0
let activity = 0
let batteryPromise = null

const icons = {
  late: MoonStar,
  breakfast: Clock3,
  lunch: Clock3,
  dinner: Clock3,
  day: Eye,
  battery: Battery,
  location: Globe,
  leak: Globe,
}
const iconFor = message => icons[message?.category] || Sparkles

function clearCard() {
  clearTimeout(cardTimer)
  cardTimer = 0
  card.value = null
}

function showCard(message, duration = 10000) {
  const id = ++cardSerial
  card.value = { ...message, id }
  clearTimeout(cardTimer)
  cardTimer = setTimeout(() => {
    if (card.value?.id === id) card.value = null
  }, duration)
}

function dismiss() {
  clearCard()
}

function changeTitle() {
  if (!titleChanged) {
    savedTitle = document.title
    titleChanged = true
  }
  document.title = pickTitle()
}

function restoreTitle() {
  if (!titleChanged) return
  document.title = savedTitle
  titleChanged = false
}

function getBattery() {
  if (!batteryPromise) {
    if (typeof navigator.getBattery !== 'function') return Promise.resolve(null)
    batteryPromise = Promise.resolve()
      .then(() => navigator.getBattery())
      .catch(() => null)
  }
  return batteryPromise
}

async function leakCardFor(observed, token) {
  const [webrtc, dns] = await Promise.all([
    getWebRtcPublicIps().catch(() => ({ ips: [] })),
    getDnsResolvers().catch(() => ({ resolvers: [] })),
  ])
  const ips = webrtc?.ips || []
  const dnsIps = (dns?.resolvers || []).slice(0, 2)
  if (token !== activity || document.hidden || (!ips.length && !dnsIps.length)) return null
  let proxy = observed
  let observedIp = proxy?.ip || ''
  if (!observedIp) {
    try {
      observedIp = await fetchObservedIp()
    } catch {
      return null
    }
  }
  if (token !== activity || document.hidden || !observedIp) return null
  const rawLeaks = ips.filter(ip => ip && ip !== observedIp)
  if (!rawLeaks.length && !dnsIps.length) return null
  const [proxyLocation, ...extraLocations] = await Promise.all([
    proxy ? Promise.resolve(proxy) : lookupIpLocation().catch(() => null),
    ...rawLeaks.slice(0, 2).map(ip => lookupIpLocation({ ip }).catch(() => null)),
    ...dnsIps.map(ip => lookupIpLocation({ ip }).catch(() => null)),
  ])
  if (token !== activity || document.hidden) return null
  const leakLocations = extraLocations.slice(0, Math.min(rawLeaks.length, 2))
  const dnsLocations = extraLocations.slice(Math.min(rawLeaks.length, 2), Math.min(rawLeaks.length, 2) + dnsIps.length)
  const accessLocation = proxyLocation || observed || null
  const leakEntries = rawLeaks.slice(0, 2)
    .map((ip, index) => ({ ip, location: leakLocations[index] }))
    .filter(entry => isWebRtcLeak({
      accessIp: observedIp,
      webrtcIp: entry.ip,
      accessLocation,
      webrtcLocation: entry.location,
    }))
  const leaks = leakEntries.map(entry => entry.ip)
  const accessCountry = countryKey(proxyLocation?.country || observed?.country)
  const dnsResolvers = dnsIps.map((ip, index) => {
    const country = dnsLocations[index]?.country || ''
    return {
      ip,
      place: dnsLocations[index]?.place || '',
      country,
      mismatch: !!accessCountry && !!countryKey(country) && countryKey(country) !== accessCountry,
    }
  })
  const dnsLeak = dnsResolvers.some(resolver => resolver.mismatch)
  const dnsPartial = dnsLeak && dnsResolvers.some(resolver => !resolver.mismatch)
  if (!leaks.length && !dnsLeak) return null
  return buildLeakMessage({
    proxy: { ip: observedIp, place: proxyLocation?.place || '', country: proxyLocation?.country || '' },
    leaks: leakEntries.map(entry => ({
      ip: entry.ip,
      place: entry.location?.place || '',
    })),
    dns: dnsResolvers,
    dnsLeak,
    dnsPartial,
  })
}

async function presentReturn(count, token) {
  const battery = await getBattery()
  if (token !== activity || document.hidden) return
  if (shouldTriggerBattery(battery)) {
    showCard(buildBatteryMessage(battery.level), 12000)
    return
  }
  if (count >= 2) {
    showCard(buildLocationPendingMessage(), 15000)
    let location = null
    try {
      location = await lookupIpLocation()
    } catch {
      location = null
    }
    if (token !== activity || document.hidden) return
    const leak = await leakCardFor(location, token)
    if (token !== activity || document.hidden) return
    if (leak) {
      showCard(leak, 14000)
      return
    }
    showCard(location ? buildLocationMessage(location) : buildLocationFallbackMessage(), 12000)
    return
  }
  showCard(buildTimeMessage(classifyTime(new Date())))
  void (async () => {
    const leak = await leakCardFor(null, token)
    if (leak && token === activity && !document.hidden) showCard(leak, 14000)
  })()
}

function onHidden() {
  activity++
  wasHidden = true
  clearCard()
  changeTitle()
}

function onVisible() {
  restoreTitle()
  if (!wasHidden) return
  wasHidden = false
  returnCount++
  const token = ++activity
  void presentReturn(returnCount, token)
}

function onVisibilityChange() {
  if (document.hidden) onHidden()
  else onVisible()
}

function onPageHide() {
  restoreTitle()
}

onMounted(() => {
  if (!document.hidden) {
    void getBattery()
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pagehide', onPageHide)
})

onBeforeUnmount(() => {
  activity++
  restoreTitle()
  clearCard()
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pagehide', onPageHide)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="presence-card">
      <aside v-if="card" class="presence-toast" role="status" aria-live="polite" :aria-label="card.title">
        <div class="presence-card" :class="{'is-pending':card.pending}">
          <div class="presence-art">
            <img :src="priestessArt" alt="" aria-hidden="true" decoding="async">
          </div>
          <div class="presence-copy">
            <div class="presence-head">
              <span class="presence-eyebrow">
                <component :is="iconFor(card)" />{{ card.eyebrow }}
              </span>
              <button type="button" class="presence-close" aria-label="关闭提醒" @click="dismiss"><X /></button>
            </div>
            <h2>{{ card.title }}</h2>
            <p>{{ card.body }}</p>
            <dl v-if="card.facts?.length" class="presence-facts">
              <div v-for="fact in card.facts" :key="fact.label" class="presence-fact">
                <dt>{{ fact.label }}</dt>
                <dd>{{ fact.value }}</dd>
              </div>
            </dl>
            <small v-if="card.detail" class="presence-detail">{{ card.detail }}</small>
          </div>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<style scoped>
.presence-toast {
  position:fixed;
  top:calc(var(--bar) + 26px + env(safe-area-inset-top));
  right:max(16px,calc((100vw - 1420px) / 2 + 18px));
  z-index:35;
  width:min(380px,calc(100vw - 24px));
  pointer-events:auto;
}
.presence-card {
  position:relative;
  isolation:isolate;
  display:flex;
  flex-direction:column;
  overflow:hidden;
  border:1px solid color-mix(in srgb,var(--accent) 44%,var(--edge));
  border-radius:20px;
  background:var(--glass-bg);
  backdrop-filter:var(--frost);
  box-shadow:var(--lift),0 0 26px var(--accent-glow);
  color:var(--text);
}
.presence-art {
  position:relative;
  overflow:hidden;
  border-bottom:1px solid var(--line);
  background:var(--recess);
}
.presence-art img {
  display:block;
  width:100%;
  height:170px;
  object-fit:cover;
  object-position:center 32%;
}
.is-pending .presence-art img {animation:presence-pulse 1.2s ease-in-out infinite alternate}
.presence-copy {
  position:relative;
  z-index:1;
  min-width:0;
  display:grid;
  gap:5px;
  padding:11px 15px 14px;
  background:radial-gradient(circle at 14% 18%,var(--tint),transparent 64%);
}
.presence-head {display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.presence-eyebrow {
  display:inline-flex;align-items:center;gap:5px;min-width:0;
  color:var(--accent);font:600 11px/1.4 var(--mono);letter-spacing:.02em;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.presence-eyebrow svg.lucide {width:13px;height:13px;flex:none}
.presence-close {
  display:inline-flex;align-items:center;justify-content:center;flex:none;
  width:26px;height:26px;margin:-4px -4px -4px 0;border-radius:8px;color:var(--muted);
}
.presence-close svg.lucide {width:14px;height:14px}
.presence-close:hover {color:var(--accent);background:var(--tint)}
h2 {font-size:15px;line-height:1.45;letter-spacing:.01em;overflow-wrap:anywhere}
p {font-size:12px;line-height:1.65;color:var(--soft);overflow-wrap:anywhere}
.presence-detail {font:10px/1.5 var(--mono);color:var(--muted);overflow-wrap:anywhere}
.presence-facts {display:grid;gap:4px;margin:2px 0 0;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--recess)}
.presence-fact {display:grid;grid-template-columns:74px minmax(0,1fr);gap:7px;align-items:start;font:10.5px/1.55 var(--mono)}
.presence-fact dt {color:var(--muted);white-space:nowrap}
.presence-fact dd {margin:0;color:var(--soft);overflow-wrap:anywhere}
.presence-card-enter-active,.presence-card-leave-active {transition:opacity .22s ease,transform .22s ease}
.presence-card-enter-from,.presence-card-leave-to {opacity:0;transform:translateY(-8px) scale(.97)}
@media(prefers-reduced-motion:no-preference) {
  @keyframes presence-pulse {to{opacity:.68}}
}
@media(prefers-reduced-motion:reduce) {
  .is-pending .presence-art img {animation:none}
}
@media(max-width:760px) {
  .presence-toast {top:calc(var(--bar) + 22px + env(safe-area-inset-top));right:12px;width:calc(100vw - 24px)}
  .presence-art img {height:150px}
  .presence-copy {padding:10px 13px 12px}
}
</style>
