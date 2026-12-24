<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  src: { type: String, default: '' },
  highPriority: Boolean,
})

const layers = ref([])
let timer

function swap(url) {
  clearTimeout(timer)
  if (!url) { layers.value = []; return }
  const existing = layers.value.find(layer => layer.url === url)
  if (existing) {
    layers.value = [{ ...existing, opacity: 1 }]
    return
  }
  // Every image keeps a fixed src for its whole DOM lifetime; the previous image stays opaque underneath.
  if (!layers.value.length) {
    layers.value = [{ url, opacity: 1 }]
    return
  }
  layers.value = [...layers.value.slice(-1).map(layer => ({ ...layer, opacity: 1 })), { url, opacity: 0 }]
  nextTick(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const top = layers.value.find(layer => layer.url === url)
        if (top) top.opacity = 1
        timer = setTimeout(() => {
          layers.value = layers.value.filter(layer => layer.url === url)
        }, 680)
      })
    })
  })
}

watch(() => props.src, url => swap(url), { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <img v-for="layer in layers" :key="layer.url" :src="layer.url" alt="" aria-hidden="true"
    class="crossfade-img" :fetchpriority="highPriority ? 'high' : undefined" decoding="async"
    :style="{ opacity: layer.opacity }">
</template>
