import test from 'node:test';
import assert from 'node:assert/strict';

let sequence=0;
async function readResources(t,aiResponse,limit=10000){
 const {handleResources}=await import('../src/resources.js?test='+sequence++);
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(url.includes('/d1/database'))return Response.json({success:true,result:[]});
  const {query,variables}=JSON.parse(init.body);
  if(query.includes('aiInferenceAdaptiveGroups')){
   assert.match(query,/sum\{totalNeurons\}/);
   assert.equal(variables.since,variables.until.slice(0,10)+'T00:00:00Z');
   return Response.json(aiResponse);
  }
  return Response.json({data:{viewer:{accounts:[{
   workersInvocationsAdaptive:[],d1AnalyticsAdaptiveGroups:[],kvOperationsAdaptiveGroups:[],
   durableObjectsInvocationsAdaptiveGroups:[],kvStorageAdaptiveGroups:[]
  }]}}});
 });
 const response=await handleResources(new Request('https://example.test/api/admin/resources'),{
  CF_ACCOUNT_ID:'test-account',CF_ANALYTICS_TOKEN:'test-token',
  CF_RESOURCE_LIMITS:JSON.stringify({'Workers AI':limit})
 },async()=>true);
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.resources.find(r=>r.name==='Workers').status,'available');
 return data.resources.find(r=>r.name==='Workers AI');
}
const usage=rows=>({data:{viewer:{accounts:[{aiInferenceAdaptiveGroups:rows}]}}});

test('authorized empty Workers AI analytics returns the full daily allowance',async t=>{
 const metric=await readResources(t,usage([]));
 assert.equal(metric.status,'available');
 assert.equal(metric.used,0);assert.equal(metric.limit,10000);assert.equal(metric.remaining,10000);
});
test('Workers AI analytics sums fractional neurons without rounding',async t=>{
 const metric=await readResources(t,usage([{sum:{totalNeurons:123.5}},{sum:{totalNeurons:0.25}}]));
 assert.equal(metric.used,123.75);assert.equal(metric.remaining,9876.25);
});
test('exhausted Workers AI allowance never has a negative balance',async t=>{
 const metric=await readResources(t,usage([{sum:{totalNeurons:10001}}]));
 assert.equal(metric.used,10001);assert.equal(metric.remaining,0);
});
test('denied Workers AI analytics stays unavailable while other metrics succeed',async t=>{
 const metric=await readResources(t,{errors:[{message:'not authorized'}]});
 assert.equal(metric.status,'unavailable');assert.equal(metric.used,null);assert.equal(metric.remaining,null);
});
for(const rows of [undefined,[{sum:{}}],[{sum:{totalNeurons:null}}]]){
 test('missing Workers AI metrics are not reported as zero: '+JSON.stringify(rows),async t=>{
  const metric=await readResources(t,usage(rows));
  assert.equal(metric.status,'unavailable');assert.equal(metric.used,null);
 });
}
