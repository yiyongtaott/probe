<script setup>
import { ref } from 'vue'
import { ChevronsDown, Sparkles } from '@lucide/vue'
import { wallpaper, MASCOT_IMG } from '../desktop'

defineProps({zen:Boolean,busy:Boolean})
const collapsed = ref(false)
const lines = ['System nominal ~', 'Hello, world!', 'All systems go!', 'Stay curious ~']
const quote = ref('')
function greet() {
  const choices = lines.filter(line => line !== quote.value)
  quote.value = choices[Math.floor(Math.random()*choices.length)]
}
greet()
</script>

<template>
  <div class="wall" aria-hidden="true">
    <Transition name="fade"><img :src="wallpaper" :key="wallpaper" alt="" fetchpriority="high" decoding="async"></Transition>
  </div>
  <div class="shade" :class="{hidden:zen}" aria-hidden="true"></div>
  <div v-if="MASCOT_IMG" class="buddy" :class="{hidden:zen}" :inert="zen || busy">
    <button v-if="collapsed" class="icon-btn" aria-label="展开看板娘" @click="collapsed=false"><Sparkles/></button>
    <template v-else>
      <button class="fold" title="收起看板娘" aria-label="收起看板娘" @click="collapsed=true"><ChevronsDown/></button>
      <button class="character" aria-label="换一句台词" @click="greet">
        <span>{{quote}}</span><img :src="MASCOT_IMG" alt="" decoding="async">
      </button>
    </template>
  </div>
</template>

<style scoped>
.wall,.shade,.wall img,.shade::after {position:fixed;inset:0;pointer-events:none}
.wall {z-index:-2;overflow:hidden}
.wall img {width:100%;height:100%;object-fit:cover;object-position:36% 40%}
.fade-enter-active {z-index:2;transition:opacity .6s ease}
.fade-leave-active {z-index:1;transition:none}
.fade-leave-to {opacity:1}
.fade-enter-from,.fade-leave-to {opacity:0}
.shade {z-index:-1;background:var(--bg-overlay);transition:opacity .32s}
.shade::after {content:"";opacity:.032;background:repeating-linear-gradient(0deg,#fff 0 1px,transparent 1px 4px)}
.buddy {display:none;transition:opacity .32s}
.hidden {opacity:0;pointer-events:none}
@media(min-width:1281px) {
  .buddy {display:flex;position:fixed;z-index:5;bottom:12px;right:6px;width:min(152px,calc((100% - 1100px)/2 - 12px));align-items:center;flex-direction:column}
  .character {width:100%;animation:float 6s ease-in-out infinite}
  .character img {width:100%;filter:drop-shadow(0 5px 12px #11112180)}
  .character span {display:inline-block;max-width:100%;padding:6px 8px;background:var(--top);color:var(--accent);font:500 11px/1.45 var(--mono);border:var(--border-active);border-radius:10px 10px 10px 2px}
  .fold {color:var(--text);background:var(--top);padding:5px;border-radius:50%;margin-bottom:12px;align-self:end}
  .fold:hover {color:var(--accent)}
}
@keyframes float {50%{transform:translateY(-7px)}}
</style>
