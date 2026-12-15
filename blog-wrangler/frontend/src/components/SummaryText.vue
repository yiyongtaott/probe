<script setup>
import { computed } from 'vue'
const props = defineProps({ text: { type:String, required:true } })
// Render headings, list markers and bold runs as text nodes. Reports can contain arbitrary window titles.
const lines = computed(() => props.text.split(/\r?\n/).filter(line => line.trim()).map(line => {
  const bullet = /^\s*[-*+]\s+/.test(line)
  const heading = /^#{1,6}\s+/.test(line) || /^\*\*[^*]+\*\*[:：]?\s*$/.test(line)
  const nested = bullet && /^\s+/.test(line)
  const parts = line.trim().replace(/^(?:#{1,6}|[-*+])\s+/, '').split(/\*\*([^*]+)\*\*/g)
  return {bullet, heading, nested, parts}
}))
</script>

<template>
  <div class="report">
    <p v-for="(line,i) in lines" :key="i" :class="{heading:line.heading, bullet:line.bullet, nested:line.nested}">
      <template v-for="(part,j) in line.parts" :key="j">
        <strong v-if="j%2">{{part}}</strong><template v-else>{{part}}</template>
      </template>
    </p>
  </div>
</template>

<style scoped>
.report {color:var(--soft);line-height:1.9;overflow-wrap:anywhere}
p+p {margin-top:9px}
p.heading {margin-top:18px;font-size:16px;font-weight:700;color:var(--text)}
strong {color:var(--text)}
.bullet {position:relative;padding-left:17px}
.bullet::before {content:"";position:absolute;top:.75em;left:2px;width:5px;height:5px;border-radius:2px;background:var(--accent)}
.bullet.nested {margin-left:16px}
.bullet.nested::before {background:var(--muted)}
</style>
