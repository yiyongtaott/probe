<script setup>
import { Terminal } from '@lucide/vue'
defineProps({ path:String })
</script>

<template>
  <section class="wm">
    <div v-if="path" class="titlebar space" aria-hidden="true">
      <span class="inline"><Terminal />{{ path }}</span>
      <span class="lights inline"><i/><i/><i/></span>
    </div>
    <slot />
  </section>
</template>

<style scoped>
.wm {
  min-width:0;
  background:var(--glass-bg);
  border:var(--border-subtle);
  border-radius:var(--round);
  box-shadow:var(--shadow);
  backdrop-filter:var(--frost);
  transition:background-color .24s,border-color .24s,box-shadow .24s;
}
.titlebar {
  height:32px; flex:none; padding:0 16px; background:var(--titlebar);
  border-bottom:var(--border-subtle);border-radius:var(--round) var(--round) 0 0;
  font:500 12px/1 var(--mono);color:var(--accent-arch);
}
.titlebar svg.lucide {width:16px;height:16px;color:var(--accent)}
.lights {gap:6px}
.lights i {width:8px;height:8px;border-radius:50%;background:var(--status-online)}
.lights i:nth-child(2) {background:var(--status-busy)}
.lights i:last-child {background:var(--accent)}
@media(hover:hover){
  .wm:hover {background-color:var(--glass-bg-hover);border:var(--border-active);box-shadow:var(--shadow),0 0 18px -8px var(--accent-glow)}
}
</style>
