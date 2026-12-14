import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesFingerprint,uniqueFingerprintMatch} from '../src/fingerprint-match.js';
import {recordFingerprint,validateFingerprint} from '../src/fingerprint.js';
const baseline={version:1,browser:'Edge',platform:'Windows',signals:{canvas:'a',webgl:'b',audio:'c',fonts:'d'}};
test('network and nickname changes do not alter matching',()=>assert.ok(matchesFingerprint(baseline,{...baseline,ip:'different',name:'new'})));
test('three strong matches required and conflicts reject',()=>{
 assert.ok(matchesFingerprint(baseline,{...baseline,signals:{canvas:'a',webgl:'b',audio:'c'}}));
 assert.equal(matchesFingerprint(baseline,{...baseline,signals:{canvas:'a',webgl:'b'}}),false);
 assert.equal(matchesFingerprint(baseline,{...baseline,signals:{...baseline.signals,fonts:'other'}}),false);
 assert.equal(matchesFingerprint(baseline,{...baseline,browser:'Firefox'}),false);
});
test('ambiguous candidates never merge',()=>{
 const row={id:'one',fingerprint:baseline};
 assert.equal(uniqueFingerprintMatch([row],baseline),row);
 assert.equal(uniqueFingerprintMatch([row,{...row,id:'two'}],baseline),null);
});
test('invalid and missing source results are not matching evidence',()=>{
 assert.equal(validateFingerprint({version:1,signals:{canvas:'error'}}),null);
 assert.equal(matchesFingerprint({...baseline,signals:{}},{...baseline,signals:{}}),false);
 assert.equal(uniqueFingerprintMatch(Array.from({length:51},()=>({fingerprint:baseline})),baseline),null);
});
test('an administrator-split credential cannot automatically rejoin later',async()=>{
 const writes=[];
 const DB={prepare(sql){return{bind(){return this},async first(){if(sql.includes('fingerprint_throttle'))return {visitor_id:'split'};if(sql.includes('fingerprint_blocks'))return {visitor_id:'split'};return null},async run(){writes.push(sql)},async all(){throw Error('A blocked credential must not search candidates')}}},async batch(stmts){return Promise.all(stmts.map(s=>s.run()))}};
 const result=await recordFingerprint({DB,FINGERPRINT_MODE:'enabled',FINGERPRINT_HMAC_KEY:'test-only'},'split',{version:1,signals:Object.fromEntries(['canvas','webgl','audio','fonts'].map(k=>[k,'a'.repeat(64)]))},{browser:'Edge',platform:'Windows'});
 assert.equal(result.data.groupId,null);
 assert.ok(!writes.some(sql=>sql.includes('INSERT INTO fingerprint_members')));
});
