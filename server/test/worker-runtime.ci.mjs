import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,writeFile,rm,copyFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {mockAuth} from '../src/auth.mjs';
// Direct native workerd: no Miniflare dependency or outbound service binding.
// Only a loopback HTTP listener with synthetic inputs. Never a deployment config.
async function worker(t,fixture){
 const dir=await mkdtemp(join(tmpdir(),'whistle-worker-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 for(const folder of ['src','test'])await mkdir(join(dir,folder));
 for(const path of ['src/fetch-adapter.mjs','src/auth.mjs','src/location-clock.mjs','test/worker-fixture.mjs'])
  await copyFile(new URL('../'+path,import.meta.url),join(dir,path));
 const paths=fixture?['test/worker-fixture.mjs','src/fetch-adapter.mjs','src/auth.mjs','src/location-clock.mjs']:['src/fetch-adapter.mjs'];
 const reserve=createServer();await new Promise((ok,no)=>{reserve.once('error',no);reserve.listen(0,'127.0.0.1',ok)});
 const port=reserve.address().port;await new Promise(ok=>reserve.close(ok));
 await writeFile(join(dir,'config.capnp'),`using Workerd = import "/workerd/workerd.capnp";
 const config :Workerd.Config = (
 services = [(name = "main", worker = (
 compatibilityDate = "2025-12-01", compatibilityFlags = ["nodejs_compat"],
 modules = [${paths.map(p=>`(name = "${p}", esModule = embed "${p}")`).join(',')}]
 ))],
 sockets = [(name = "http", address = "127.0.0.1:${port}", http = (), service = "main")]
 );`);
 const proc=spawn(process.env.WHISTLE_WORKERD_BIN||fileURLToPath(new URL('../node_modules/.bin/workerd',import.meta.url)),['serve',join(dir,'config.capnp')],{stdio:['ignore','ignore','pipe']});
 let stderr='',exit=false;proc.stderr.on('data',d=>stderr=(stderr+d).slice(-4000));proc.on('exit',()=>exit=true);proc.on('error',e=>{stderr=e.code;exit=true});
 t.after(async()=>{if(!exit){proc.kill();while(!exit)await delay(20)}});
 const call=(path,init={})=>fetch('http://127.0.0.1:'+port+path,{...init,signal:AbortSignal.timeout(2000)});
 for(let i=0;i<100;i++){if(exit)throw Error('workerd terminated: '+stderr);try{await call('/v1/health');return call}catch{await delay(50)}}
 throw Error('workerd readiness timeout: '+stderr);
}
test('native workerd default entrypoint remains locked',async t=>{
 const call=await worker(t,false);
 for(const path of ['/v1/health','/v1/me','/v1/events','/v1/location-clock','/'])for(const method of ['GET','POST','OPTIONS']){
  const r=await call(path,{method});
  assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal((await r.json()).error.code,'TEMPORARILY_UNAVAILABLE');
 }
});
test('native workerd synthetic Fetch transport, crypto and body limits',async t=>{
 const fetch=await worker(t,true);
 const actor='20000000-0000-4000-8000-000000000001';
 const token=mockAuth('worker-fixture-only',()=>Date.parse('2026-12-30T20:00:00Z')).issue(actor);
 const call=(path,init={})=>fetch('/v1'+path,init);
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 assert.equal((await call('/health')).status,200);
 assert.equal((await call('/me')).status,401);
 const me=await call('/me',{headers});assert.equal(me.status,200);assert.equal((await me.json()).data.actor,actor);
 assert.equal((await call('/events',{method:'POST',headers,body:'{"synthetic":true}'})).status,201);
 assert.equal((await call('/events',{method:'POST',headers,body:'{'})).status,400);
 assert.equal((await call('/events',{method:'POST',headers,body:'x'.repeat(16385)})).status,413);
 const err=await call('/fail',{headers});assert.equal(err.status,503);assert.ok(!(await err.text()).includes('private-fixture-detail'));
});

test('native workerd relative clock crypto and cross-actor denial (isolated fixture only)',async t=>{
 const call=await worker(t,true),clock=()=>Date.parse('2026-12-30T20:00:00Z');
 const auth=mockAuth('worker-fixture-only',clock);
 const headers=n=>({Authorization:'Bearer '+auth.issue('20000000-0000-4000-8000-00000000000'+n),'Content-Type':'application/json'});
 assert.equal((await (await call('/v1/health')).json()).data.api_version,'0.2');
 const r=await call('/v1/location-clock',{headers:headers(1)});assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');
 const {time_anchor}= (await r.json()).data;
 const body=JSON.stringify({time_anchor});
 assert.equal((await call('/v1/fixture-location',{method:'POST',headers:headers(1),body})).status,200);
 assert.equal((await call('/v1/fixture-location',{method:'POST',headers:headers(2),body})).status,409);
});
