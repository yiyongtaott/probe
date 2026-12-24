<script setup>
import { ref } from 'vue'
import { addMedia, customMedia, removeMedia, selectWallpaper, selectedWallpaperId } from '../../media/library'
const kind = ref('image')
const title = ref('')
const artist = ref('')
const url = ref('')
const feedback = ref('')
const error = ref('')
function add(file) {
  error.value = feedback.value = ''
  try {
    feedback.value = addMedia({kind:kind.value,title:title.value.trim(),artist:artist.value.trim(),url:url.value.trim(),file}) || (file ? '已添加本地文件，刷新后需重新选择' : '已添加，链接已保存在此浏览器')
    title.value = artist.value = url.value = ''
  } catch (e) { error.value = e.message }
}
function pick(event) { const file = event.target.files[0]; event.target.value = ''; if (file) add(file) }
function remove(id) { feedback.value = removeMedia(id) || '已移除'; error.value = '' }
</script>

<template>
  <div class="media-settings">
    <p class="description">添加自己的壁纸和音乐。外部链接保存在此浏览器；本地文件仅在本次页面中使用。</p>
    <form @submit.prevent="add()">
      <label>资源类型<select v-model="kind"><option value="image">图片 / 壁纸</option><option value="music">音乐</option></select></label>
      <label>资源名称<input v-model="title" maxlength="120" placeholder="我的星夜收藏" /></label>
      <label v-if="kind==='music'">歌手<input v-model="artist" maxlength="120" placeholder="歌手或作者" /></label>
      <label>资源链接<input v-model="url" type="url" required placeholder="https://…" /></label>
      <button class="btn primary" type="submit">添加资源链接</button>
    </form>
    <label class="local-file">或选择本地{{kind==='image'?'图片':'音频'}}<input type="file" :accept="kind==='image'?'image/*':'audio/*'" @change="pick" /></label>
    <p v-if="error" class="error" role="alert">{{error}}</p><p v-else-if="feedback" role="status">{{feedback}}</p>
    <ul v-if="customMedia.length" class="media-list">
      <li v-for="item in customMedia" :key="item.id">
        <div><strong>{{item.title}}</strong><small>{{item.kind==='image'?'图片':'音乐'}} · {{item.local?'本次页面':'已保存链接'}}</small></div>
        <button v-if="item.kind==='image'" class="btn" :class="{ primary: selectedWallpaperId===item.id }"
          :aria-label="'使用图片 '+item.title" :aria-pressed="selectedWallpaperId===item.id"
          @click="selectWallpaper(item.id)">{{ selectedWallpaperId===item.id ? '使用中' : '使用' }}</button>
        <button class="btn" :aria-label="'移除资源 '+item.title" @click="remove(item.id)">移除</button>
      </li>
    </ul>
    <p v-else class="description">还没有添加自己的资源。</p>
  </div>
</template>

<style scoped>
.media-settings,form,label {display:grid;gap:12px;min-width:0}label {gap:6px;font-size:13px}input,select {width:100%;font-size:16px}.local-file input {padding:10px;overflow:hidden}.media-list {list-style:none;padding:0;display:grid;gap:8px;max-height:240px;overflow:auto}li {display:flex;align-items:center;gap:8px;border:1px solid var(--edge);padding:10px;border-radius:12px}li>div {flex:1;min-width:0;overflow-wrap:anywhere}small {display:block;color:var(--muted)}li .btn {padding:6px 10px}p[role=status] {color:var(--green)}
</style>
