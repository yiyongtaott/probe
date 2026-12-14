<script setup>
import { ref, watch } from 'vue'
const props=defineProps({id:String,version:Number,preset:Number})
const failed=ref(false)
watch(()=>[props.id,props.version],()=>failed.value=false)
const icons=['🌙','🌸','🦊','🐱','🌊','⭐','🍀','🪐']
</script>
<template>
<img v-if="version && !failed" :src="'/api/visitor/avatar/'+id+'?v='+version" @error="failed=true" class="avatar" alt="访客头像" />
<span v-else class="avatar fallback" aria-label="预设头像">{{icons[preset||0]}}</span>
</template>
<style scoped>
.avatar{width:40px;height:40px;object-fit:cover;border-radius:50%;flex-shrink:0;border:1px solid #94a3b8}.fallback{display:inline-flex;align-items:center;justify-content:center;font-size:23px;background:#27272a}
</style>
