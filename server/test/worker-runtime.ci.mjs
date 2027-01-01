import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFileSync} from 'node:fs';
import {mockAuth} from '../src/auth.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const worker=(entry)=>{
 const paths=entry.startsWith('./')?[entry,'../src/fetch-adapter.mjs','../src/auth.mjs']:[entry];
 const modules=paths.map(p=>({type:'ESModule',path:fileURLToPath(new URL(p,import.meta.url)),contents:readFileSync(new URL(p,import.meta.url),'utf8')}));
 return new Miniflare(convertV4MiniflareOptions({modules,modulesRoot:root,compatibilityDate:'2025-12-01',compatibilityFlags:['nodejs_compat'],host:'127.0.0.1',port:0,bindings:{WHISTLE_MODE:'mock',ENABLE_API:'1'}}));
};
test('native workerd default entrypoint remains locked',async t=>{
 const mf=worker('../src/fetch-adapter.mjs');t.after(()=>mf.dispose());
 for(const path of ['/v1/health','/v1/me','/v1/events','/'])for(const method of ['GET','POST','OPTIONS']){
  const r=await mf.dispatchFetch('https://example.invalid'+path,{method});
  assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal((await r.json()).error.code,'TEMPORARILY_UNAVAILABLE');
 }
});
test('native workerd synthetic Fetch transport, crypto and body limits',async t=>{
 const mf=worker('./worker-fixture.mjs');t.after(()=>mf.dispose());
 const actor='20000000-0000-4000-8000-000000000001';
 const token=mockAuth('worker-fixture-only',()=>Date.parse('2026-12-30T20:00:00Z')).issue(actor);
 const call=(path,init={})=>mf.dispatchFetch('https://example.invalid/v1'+path,init);
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 assert.equal((await call('/health')).status,200);
 assert.equal((await call('/me')).status,401);
 const me=await call('/me',{headers});assert.equal(me.status,200);assert.equal((await me.json()).data.actor,actor);
 assert.equal((await call('/events',{method:'POST',headers,body:'{"synthetic":true}'})).status,201);
 assert.equal((await call('/events',{method:'POST',headers,body:'{'})).status,400);
 assert.equal((await call('/events',{method:'POST',headers,body:'x'.repeat(16385)})).status,413);
 const err=await call('/fail',{headers});assert.equal(err.status,503);assert.ok(!(await err.text()).includes('private-fixture-detail'));
});
