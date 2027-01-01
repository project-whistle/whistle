import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {Store} from '../src/store.mjs';
import {Core,fixtureId} from '../src/core.mjs';
import {mockAuth} from '../src/auth.mjs';
import locked,{createMockFetchHandler} from '../src/fetch-adapter.mjs';
test('unconditionally locked Worker entrypoint; no health or business access, even with env flag',async()=>{
 for(const path of ['/v1/health','/v1/events','/v1/me']){
  const r=await locked.fetch(new Request('https://example.invalid'+path),{WHISTLE_MODE:'mock',ENABLE_API:'1'});
  assert.equal(r.status,503);assert.equal(r.headers.get('Cache-Control'),'no-store');
 }
 assert.equal(locked.scheduled(),undefined);
});
test('Fetch transport synthetic integration: auth, event, replay, private scope and media',async t=>{
 const store=await Store.open();t.after(()=>store.close());const clock=()=>Date.parse('2026-12-30T20:00:00Z'),secret='fetch-test-only';
 const core=new Core(store,{locationMode:'legacy',clock,secret});await core.seed(2);const auth=mockAuth(secret,clock);
 const fetch=createMockFetchHandler({core,auth});
 const call=async(path,{method='GET',actor=1,body,key=randomUUID(),headers={}}={})=>{
  const req=new Request('https://example.invalid/v1'+path,{method,headers:{...(actor?{Authorization:'Bearer '+auth.issue(fixtureId(actor))}:{}),'Idempotency-Key':key,...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body)});
  const r=await fetch(req);return {status:r.status,...await r.json()};
 };
 assert.equal((await call('/health',{actor:0})).status,200);
 assert.equal((await call('/me',{actor:0})).status,401);
 assert.equal((await call('/me',{headers:{Authorization:'Bearer '+mockAuth('wrong',clock).issue(fixtureId(1))}})).status,401);
 assert.equal((await call('/me?cursor=x')).status,400);
 const key=randomUUID(),body={level:'need_help',mode:'B',friend_radius_mi:5,silent:false,device_created_at:new Date(clock()).toISOString(),location:null};
 const a=await call('/events',{method:'POST',body,key});assert.equal(a.status,201);
 assert.equal((await call('/events',{method:'POST',body,key})).data.id,a.data.id);
 assert.equal((await call('/events/'+a.data.id,{actor:2})).status,404);
 const m=await call('/events/'+a.data.id+'/media',{method:'POST',body:{kind:'audio'}});assert.equal(m.status,201);
 const bytes=Buffer.from('synthetic'),hash=createHash('sha256').update(bytes).digest('hex');
 const p=await call('/media/'+m.data.session_id+'/parts',{method:'POST',body:{seq:1,size_bytes:bytes.length,sha256:hash,mime_type:'audio/wav'}});assert.equal(p.status,201);
 const put=await call('/media/parts/'+p.data.part_id+'/content',{method:'PUT',body:bytes,headers:{'Content-Type':'audio/wav','Content-Length':String(bytes.length)}});assert.equal(put.status,200);assert.equal(put.data.verified,true);
 assert.equal((await call('/events',{method:'POST',body:'{'})).status,400);
 assert.equal((await call('/events',{method:'POST',body:'x'.repeat(16385)})).status,413);
 assert.equal((await call('/events',{method:'POST',body:'{}',headers:{'Content-Length':'3'}})).status,400);
});
test('Fetch handler rejects oversized streaming bodies without invoking core and hides internal errors',async()=>{
 let calls=0;const h=createMockFetchHandler({auth:{verify:()=>fixtureId(1)},core:{handle:async()=>{calls++;throw Error('private payload')}}});
 const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(16385));c.close()}});
 const r=await h(new Request('https://example.invalid/v1/events',{method:'POST',body:stream,duplex:'half',headers:{Authorization:'Bearer mock'}}));assert.equal(r.status,413);assert.equal(calls,0);
 const err=await h(new Request('https://example.invalid/v1/me',{headers:{Authorization:'Bearer mock'}}));assert.equal(err.status,503);assert.ok(!(await err.text()).includes('private payload'));
});
