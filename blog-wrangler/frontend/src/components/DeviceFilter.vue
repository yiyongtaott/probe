<script setup>
import { computed } from 'vue'
import { BABY_DEVICE_ID, DEFAULT_PUBLIC_DEVICES, getDeviceColor, getDeviceName } from '../utils/helpers'
import { authState } from '../composables/useAuth'

const devices = defineModel('devices', { required:true })
const range = defineModel('range', { required:true })
const { authToken } = authState()
const options = computed(() => authToken.value ? [...DEFAULT_PUBLIC_DEVICES, BABY_DEVICE_ID] : DEFAULT_PUBLIC_DEVICES)
</script>

<template>
  <div class="filters">
    <div class="choices" role="group" aria-label="筛选设备">
      <label v-for="id in options" :key="id" :class="{checked:devices.includes(id)}" :style="{'--device':getDeviceColor(id)}">
        <input type="checkbox" v-model="devices" :value="id" />
        <span class="mark"></span>{{getDeviceName(id)}}
      </label>
    </div>
    <select v-model="range" aria-label="时间范围">
      <option value="3600000">最近 1 小时</option>
      <option value="21600000">最近 6 小时</option>
      <option value="86400000">最近 24 小时</option>
      <option value="604800000">最近 7 天</option>
      <option value="2592000000">最近 30 天</option>
    </select>
  </div>
</template>

<style scoped>
.filters,.choices,label {display:flex;align-items:center;flex-wrap:wrap;gap:9px}
.filters {justify-content:space-between;gap:12px}
label {cursor:pointer;font-size:13px;border-radius:9px;padding:7px 11px;border:1px solid var(--edge);color:var(--muted);
  min-height:36px;gap:8px;position:relative;transition:background-color .18s,border-color .18s}
label input {position:absolute;opacity:0;inset:0;width:100%;height:100%}
label:has(input:focus-visible) {outline:2px solid var(--accent);outline-offset:3px}
label:hover {border-color:var(--device)}
.checked {background:color-mix(in srgb,var(--device) 10%,transparent);color:var(--text);
  border-color:color-mix(in srgb,var(--device) 34%,var(--edge))}
.mark {height:13px;width:13px;flex:none;border:1.5px solid var(--muted);border-radius:4px;display:grid;place-items:center}
.checked .mark {background:var(--device);border-color:transparent}
.checked .mark::after {content:"";display:block;border:solid #0b1a37;border-width:0 1.6px 1.6px 0;
  height:7px;width:4px;transform:translateY(-1px) rotate(45deg)}
@media(max-width:760px){
  .choices {gap:7px}
  label {padding:7px 9px;font-size:12px;min-height:36px;gap:6px}
  .filters {gap:10px}
}
@media(max-width:385px){
  .choices {gap:5px}
  label {padding:6px 7px;gap:5px}
}
</style>
