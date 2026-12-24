<script setup>
import { Check, Monitor, Moon, Sun } from '@lucide/vue'
import { setThemeMode, themeMode } from '../composables/appearance'

const options = [
  { value:'dark', label:'深色', description:'星夜与霓虹', icon:Moon },
  { value:'light', label:'浅色', description:'白昼与纸张', icon:Sun },
  { value:'system', label:'跟随系统', description:'随设备切换', icon:Monitor },
]
</script>

<template>
  <div class="appearance-settings">
    <p class="description">选择界面外观。手动切换顶部主题按钮会退出「跟随系统」。</p>
    <div class="theme-options" role="group" aria-label="主题模式">
      <button v-for="option in options" :key="option.value" class="theme-option" :aria-pressed="themeMode === option.value"
        @click="setThemeMode(option.value)">
        <component :is="option.icon" />
        <strong>{{ option.label }}</strong>
        <small>{{ option.description }}</small>
        <Check v-if="themeMode === option.value" class="selected-mark" />
      </button>
    </div>
    <p class="description">主题偏好保存在此浏览器；没有选择时默认使用深色。</p>
  </div>
</template>

<style scoped>
.appearance-settings {display:grid;gap:14px}
.theme-options {display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
.theme-option {position:relative;display:grid;justify-items:center;gap:5px;padding:16px 8px;border:1px solid var(--edge);border-radius:14px;background:var(--raised);text-align:center}
.theme-option:hover {border-color:var(--accent);color:var(--accent)}
.theme-option[aria-pressed=true] {border-color:var(--accent);background:var(--tint);box-shadow:0 0 0 1px var(--accent)}
.theme-option svg.lucide {width:24px;height:24px;color:var(--accent)}
.theme-option strong {font-size:13px}
.theme-option small {color:var(--muted);font-size:10px}
.theme-option .selected-mark {position:absolute;top:7px;right:7px;width:14px;height:14px;color:var(--accent)}
@media(max-width:390px) {
  .theme-options {grid-template-columns:1fr}
  .theme-option {grid-template-columns:24px 1fr;justify-items:start;text-align:left;padding:12px}
  .theme-option small {grid-column:2}
  .theme-option .selected-mark {top:50%;right:12px;transform:translateY(-50%)}
}
</style>
