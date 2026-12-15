<script setup>
import { ref, watch } from 'vue'
const props = defineProps({id:String, version:Number, preset:Number})
const failed = ref(false)
watch(() => [props.id,props.version], () => { failed.value = false })
const icons = ['🌙','🌸','🦊','🐱','🌊','⭐','🍀','🪐']
</script>

<template>
  <img v-if="version && !failed" :src="'/api/visitor/avatar/'+id+'?v='+version"
    @error="failed=true" class="avatar" alt="访客头像" width="40" height="40" loading="lazy" />
  <span v-else class="avatar fallback" aria-label="预设头像">{{icons[preset||0]}}</span>
</template>

<style scoped>
.avatar {width:40px;height:40px;object-fit:cover;border-radius:50%;flex-shrink:0;border:1px solid var(--edge)}
.fallback {display:grid;place-items:center;font-size:21px;background:var(--raised)}
</style>
