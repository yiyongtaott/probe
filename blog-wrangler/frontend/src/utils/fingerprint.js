const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,'0')).join('')
let pending
export function collectFingerprint(){
 if(pending)return pending
 pending=(async()=>{
  let timeout
  try{return await Promise.race([collect(),new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),8000)})])}
  catch{return null}finally{clearTimeout(timeout)}
 })()
 return pending
}
async function collect(){
 const {load}=await import('@fingerprintjs/fingerprintjs')
 // Disable the library's optional usage monitoring: all processing stays on this site.
 const agent=await load({monitoring:false})
 const first=(await agent.get()).components
 const second=(await (await load({monitoring:false})).get()).components
 const value=(c,k)=>c[k]&&!c[k].error?c[k].value:undefined
 const groups=c=>{
  const canvas=value(c,'canvas'),webgl=value(c,'webGlBasics'),extensions=value(c,'webGlExtensions'),audio=value(c,'audio'),fonts=value(c,'fonts'),metrics=value(c,'fontPreferences')
  return {
   canvas:canvas?.geometry?.startsWith('data:')&&canvas?.text?.startsWith('data:')?canvas:null,
   webgl:webgl&&typeof webgl==='object'&&extensions&&typeof extensions==='object'?[webgl,extensions]:null,
   audio:typeof audio==='number'&&Number.isFinite(audio)&&audio>0?audio:null,
   fonts:Array.isArray(fonts)&&fonts.length&&metrics&&typeof metrics==='object'?[fonts,metrics]:null
  }
 }
 const a=groups(first),b=groups(second),signals={}
 for(const key of Object.keys(a))signals[key]=a[key]!==null&&JSON.stringify(a[key])===JSON.stringify(b[key])?await digest(a[key]):null
 const environment={}
 for(const key of ['platform','languages','timezone','screenResolution','colorDepth','touchSupport','hardwareConcurrency','deviceMemory']){
  const v=value(first,key);if(v!==undefined)environment[key]=v
 }
 return {version:1,signals,environment:await digest(environment)}
}
