<script setup>
import {ref,watch} from 'vue'
import {authState,authHeaders} from '../composables/useAuth'
import {API_BASE} from '../utils/helpers'
const props=defineProps({groupId:String})
const emit=defineEmits(['changed'])
const {authToken}=authState(),members=ref([]),error=ref(''),opened=ref(false)
watch(authToken,()=>{members.value=[];opened.value=false;error.value=''})
async function load(){
 const token=authToken.value
 try{const r=await fetch(API_BASE+'/api/visitor/fingerprint/details?groupId='+encodeURIComponent(props.groupId),{headers:authHeaders()});if(!r.ok)throw Error('无法读取分组');const data=await r.json();if(token===authToken.value){members.value=data.members;opened.value=true}}
 catch(e){error.value=e.message}
}
async function split(id){
 try{const r=await fetch(API_BASE+'/api/visitor/fingerprint/split',{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({visitorId:id})});if(!r.ok)throw Error('拆分失败');await load();emit('changed')}
 catch(e){error.value=e.message}
}
</script>
<template>
 <div v-if="authToken && groupId" class="text-xs mt-1">
  <button class="text-cyan-300" @click="load">分组详情 / 纠正误合并</button>
  <div v-if="opened" class="mt-2 whitespace-normal">
   <p>匹配依据：同浏览器与系统，至少三组强特征一致且无冲突。规则 v1。</p>
   <div v-for="m in members" :key="m.id" class="mt-2">
    {{m.name}} · {{m.last_ip}} · {{m.match_status==='suspected'?'指纹匹配':'基准凭证'}}
    <button class="text-amber-300 ml-2" @click="split(m.id)">拆分并禁止再次自动关联</button>
    <div v-if="m.context" class="text-slate-500 break-all">{{m.context}}</div>
   </div>
  </div>
  <p v-if="error" role="alert">{{error}}</p>
 </div>
</template>
