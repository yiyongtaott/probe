let cached=null;
const unavailable=(name,unit)=>({name,unit,used:null,limit:null,remaining:null,status:'unavailable',scope:'account'});
export async function handleResources(request,env,authUser){
 if(!await authUser(env,request))return Response.json({error:'Unauthorized'},{status:401});
 const now=Date.now();
 if(cached&&now-cached.updatedAt<300000)return Response.json(cached);
 const resources=[unavailable('Workers','requests'),unavailable('D1 reads','rows'),unavailable('D1 writes','rows'),unavailable('D1 storage','bytes'),unavailable('KV reads','requests'),unavailable('KV writes','requests'),unavailable('KV storage','bytes'),unavailable('Durable Objects','requests'),unavailable('Workers AI','neurons')];
 const result={updatedAt:now,period:'UTC calendar day',resources,configured:!!(env.CF_ANALYTICS_TOKEN&&env.CF_ACCOUNT_ID)};
 if(!result.configured){result.message='未配置 Cloudflare 只读监控凭证';return Response.json(result)}
 const date=new Date(now).toISOString().slice(0,10),since=date+'T00:00:00Z';
 const variables={account:env.CF_ACCOUNT_ID,date,since,until:new Date(now).toISOString()};
 const headers={Authorization:'Bearer '+env.CF_ANALYTICS_TOKEN,'Content-Type':'application/json'};
 const gql=async selection=>{
  const query='query($account:string!,$date:Date,$since:string,$until:string){viewer{accounts(filter:{accountTag:$account}){'+selection+'}}}';
  // GraphQL rejects declared but unused variables.
  const usedQuery=query.replace(/,\$date:Date/,'').replace(/,\$since:string/,'').replace(/,\$until:string/,'').replace('$account:string!', '$account:string!'+(selection.includes('$date')?',$date:Date':'')+(selection.includes('$since')?',$since:string':'')+(selection.includes('$until')?',$until:string':''));
  const r=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers,body:JSON.stringify({query:usedQuery,variables}),signal:AbortSignal.timeout(10000)});
  const data=await r.json();if(!r.ok||data.errors?.length)throw new Error('Unavailable');
  return data.data.viewer.accounts[0];
 };
 const set=(name,value)=>{const item=resources.find(r=>r.name===name);if(Number.isFinite(value))Object.assign(item,{used:value,status:'available'})};
 const sum=(rows,key)=>rows.reduce((n,r)=>n+(r.sum?.[key]||0),0);
 const outcomes=await Promise.allSettled([
  (async()=>{const a=await gql('workersInvocationsAdaptive(limit:10000,filter:{datetime_geq:$since,datetime_leq:$until}){sum{requests}}');set('Workers',sum(a.workersInvocationsAdaptive,'requests'))})(),
  (async()=>{const a=await gql('d1AnalyticsAdaptiveGroups(limit:10000,filter:{date_geq:$date,date_leq:$date}){sum{rowsRead rowsWritten}}');set('D1 reads',sum(a.d1AnalyticsAdaptiveGroups,'rowsRead'));set('D1 writes',sum(a.d1AnalyticsAdaptiveGroups,'rowsWritten'))})(),
  (async()=>{const a=await gql('kvOperationsAdaptiveGroups(limit:10000,filter:{date_geq:$date,date_leq:$date}){sum{requests} dimensions{actionType}}');const rows=a.kvOperationsAdaptiveGroups;set('KV reads',sum(rows.filter(r=>r.dimensions.actionType==='read'),'requests'));set('KV writes',sum(rows.filter(r=>r.dimensions.actionType==='write'),'requests'))})(),
  (async()=>{const a=await gql('durableObjectsInvocationsAdaptiveGroups(limit:10000,filter:{date_geq:$date,date_leq:$date}){sum{requests}}');set('Durable Objects',sum(a.durableObjectsInvocationsAdaptiveGroups,'requests'))})(),
  (async()=>{const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(env.CF_ACCOUNT_ID)+'/d1/database?per_page=100',{headers,signal:AbortSignal.timeout(10000)});const d=await r.json();if(!r.ok||!d.success||d.result_info?.total_count>d.result.length)throw new Error('Incomplete account storage');if(d.result.every(db=>Number.isFinite(db.file_size)))set('D1 storage',d.result.reduce((n,db)=>n+db.file_size,0))})(),
  (async()=>{const a=await gql('kvStorageAdaptiveGroups(limit:10000,filter:{date_geq:$date,date_leq:$date}){max{byteCount} dimensions{namespaceId}}');set('KV storage',a.kvStorageAdaptiveGroups.reduce((n,r)=>n+(r.max?.byteCount||0),0))})(),
  (async()=>{
   const a=await gql('aiInferenceAdaptiveGroups(limit:10000,filter:{datetime_geq:$since,datetime_leq:$until}){sum{totalNeurons}}');
   const rows=a.aiInferenceAdaptiveGroups;
   // An authorized empty result means zero usage; missing metrics do not.
   if(!Array.isArray(rows)||!rows.every(r=>Number.isFinite(r?.sum?.totalNeurons)&&r.sum.totalNeurons>=0))throw new Error('Unavailable neuron usage');
   set('Workers AI',sum(rows,'totalNeurons'));
  })()
 ]);
 let limits={};try{limits=JSON.parse(env.CF_RESOURCE_LIMITS||'{}')}catch{}
 for(const r of resources)if(r.used!==null&&Number.isFinite(limits[r.name])&&limits[r.name]>=0){r.limit=limits[r.name];r.remaining=Math.max(0,r.limit-r.used)}
 if(outcomes.every(r=>r.status==='rejected')){
  if(cached)return Response.json({...cached,stale:true,message:'Cloudflare 查询失败，显示上次成功数据。'});
  result.message='Cloudflare 监控接口不可用，请检查只读凭证权限。';
 }else cached=result;
 return Response.json(result);
}
