import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createApp} from '../src/server.mjs';
import {fixtureId,grid} from '../src/core.mjs';
import {issueLocationClock,resolveLocationClock} from '../src/location-clock.mjs';
import {createMockFetchHandler} from '../src/fetch-adapter.mjs';
import locked from '../src/fetch-adapter.mjs';

const start=Date.parse('2027-01-01T00:00:00Z');
async function setup(t){
 let now=start, calls=0;
 const app=await createApp({clock:()=>now,provider:async()=>{calls++;return 'accepted'}}),base=await app.listen();t.after(()=>app.close());
 const call=async(n,m,p,b,k=randomUUID())=>{
  const r=await fetch(base+p,{method:m,headers:{...(n?{Authorization:'Bearer '+app.auth.issue(fixtureId(n))}:{}),'Idempotency-Key':k,'Content-Type':'application/json'},body:b===undefined?undefined:JSON.stringify(b)});return {status:r.status,cache:r.headers.get('cache-control'),retry:r.headers.get('retry-after'),...await r.json()};
 };
 const anchor=async(n=1)=>(await call(n,'GET','/location-clock')).data.time_anchor;
 const sample=(time_anchor,age_ms=0)=>({lat:0,lng:0,accuracy_m:15,age_ms,time_anchor});
 const body=(location,offset=0)=>({level:'help_now',mode:'B',friend_radius_mi:5,silent:false,device_created_at:new Date(now+offset).toISOString(),location});
 const presence=async(n,lat=0)=>{const d=randomUUID();assert.equal((await call(n,'PUT','/me/devices/'+d,{platform:'mock',push_token:'synthetic-device-'+d,alerts_enabled:true})).status,200);assert.equal((await call(n,'PUT','/me/presence',{device_id:d,cell_id:grid(lat,0)})).status,200);return d};
 return {app,call,anchor,sample,body,presence,advance:ms=>now+=ms,now:()=>now,calls:()=>calls};
}
test('v0.2 exact expiry and actor-bound signed anchor, conservative captured_at',()=>{
 const a=fixtureId(1),b=fixtureId(2),secret='test-only',issued=issueLocationClock(secret,a,start),sample={lat:0,lng:0,accuracy_m:15,age_ms:1000,time_anchor:issued.time_anchor};
 assert.equal(issued.expires_in_ms,60000);
 for(const elapsed of [1000,59999,60000])assert.equal(resolveLocationClock(secret,a,sample,start+elapsed).captured_at,new Date(start).toISOString());
 assert.equal(resolveLocationClock(secret,a,sample,start+60001),null);
 assert.equal(resolveLocationClock(secret,a,sample,start-1),null);
 assert.equal(resolveLocationClock(secret,b,sample,start+1000),null);
 assert.equal(resolveLocationClock('other',a,sample,start+1000),null);
 assert.equal(resolveLocationClock(secret,a,{...sample,time_anchor:sample.time_anchor.slice(0,-1)+'!'},start+1000),null);
 assert.equal(resolveLocationClock(secret,a,{...sample,age_ms:60000},start+1000).captured_at,new Date(start-59000).toISOString());
});
test('v0.2 clock skew ±121s/24h, actual HTTP matching, simulated dispatch, response and privacy',async t=>{
 const x=await setup(t),{call,anchor,sample,body,presence,advance,app}=x;
 assert.equal((await call(0,'GET','/health')).data.api_version,'0.2');
 assert.equal((await call(0,'GET','/location-clock')).status,401);
 assert.equal((await call(1,'GET','/location-clock')).cache,'no-store');
 await presence(2);await presence(3,10);
 for(const [n,offset] of [[1,-86400000],[4,86400000],[5,-121000],[6,121000]]){
  const token=await anchor(n);advance(1000);
  const k=randomUUID(),b=body(sample(token,500),offset),r=await call(n,'POST','/events',b,k);
  assert.equal(r.status,201);assert.equal(r.data.location_status,'fresh');assert.equal(r.data.notification_state,'queued');
  assert.equal(r.data.started_at,new Date(x.now()).toISOString());assert.equal(r.data.exact_location.captured_at,new Date(x.now()-1000).toISOString());
  assert.deepEqual((await call(2,'GET','/alerts')).data.items.map(e=>e.id),[r.data.id]);
  assert.equal((await call(2,'GET','/events/'+r.data.id)).data.exact_location,null);
  assert.equal((await call(3,'GET','/events/'+r.data.id)).status,404);
  await app.core.tick();assert.equal((await call(n,'GET','/events/'+r.data.id)).data.notification_state,'accepted');
  assert.equal((await call(n,'POST','/events',b,k)).data.id,r.data.id);
  const response=await call(2,'POST','/events/'+r.data.id+'/responses',{action:'might_go'});
  assert.equal(response.data.exact_location.lat,0);
  assert.equal((await call(n,'GET','/events/'+r.data.id)).data.responder_count,1);
  assert.equal((await call(n,'POST','/events/'+r.data.id+'/disarm',{pin:'123456'})).status,200);
  assert.equal((await call(2,'GET','/events/'+r.data.id)).data.exact_location,null);
 }
 assert.equal(x.calls(),4);
});
test('v0.2 stale/invalid anchor creates owner-only, fresh PUT recovers; replay never refreshes, no duplicate notifications',async t=>{
 const x=await setup(t),{call,anchor,sample,body,presence,advance,app}=x;
 const old=await anchor();advance(60001);await presence(2);
 const k=randomUUID(),b=body(sample(old),86400000),r=await call(1,'POST','/events',b,k),p='/events/'+r.data.id;
 assert.equal(r.status,201);assert.equal(r.data.location_status,'unavailable');assert.equal(r.data.notification_state,'unconfirmed');
 assert.equal((await call(2,'GET','/alerts')).data.items.length,0);
 assert.equal((await call(1,'PUT',p+'/location',{seq:1,location:sample(old)})).error.code,'STALE_LOCATION');
 assert.equal((await call(1,'GET',p+'/location')).data.accepted_seq,0);
 const wrongActor=await anchor(2);
 assert.equal((await call(1,'PUT',p+'/location',{seq:1,location:sample(wrongActor)})).status,409);
 const fresh=await anchor(),lkey=randomUUID(),loc={seq:1,location:sample(fresh)};
 assert.equal((await call(1,'PUT',p+'/location',loc,lkey)).status,200);await app.core.tick();assert.equal(x.calls(),1);
 assert.equal((await call(2,'GET','/alerts')).data.items[0].id,r.data.id);
 advance(60001);await app.core.tick();
 const replay=await call(1,'PUT',p+'/location',loc,lkey);assert.equal(replay.data.location_status,'stale');assert.equal(replay.data.accepted_seq,1);
 const createReplay=await call(1,'POST','/events',b,k);assert.equal(createReplay.data.id,r.data.id);assert.equal(createReplay.data.location_status,'stale');
 assert.equal((await call(1,'POST','/events',{...b,location:null},k)).error.code,'IDEMPOTENCY_CONFLICT');
 await presence(2);await presence(3);
 assert.equal((await call(1,'PUT',p+'/location',{seq:2,location:sample(await anchor())})).status,200);
 await app.core.tick();assert.equal(x.calls(),2);assert.equal((await call(3,'GET','/alerts')).data.items[0].id,r.data.id);
 assert.equal((await call(1,'PUT',p+'/location',loc,lkey)).data.accepted_seq,2);
});
test('v0.2 strict shape, no dialect fallback, explicit null and tampered anchor',async t=>{
 const {call,anchor,sample,body}=await setup(t),a=await anchor(),valid=sample(a);
 for(const bad of [{...valid,age_ms:-1},{...valid,age_ms:60001},{...valid,age_ms:1.2},{...valid,age_ms:'1'},{...valid,lat:91},{...valid,captured_at:new Date(start).toISOString()},{lat:0,lng:0,accuracy_m:15,captured_at:new Date(start).toISOString()},{...valid,time_anchor:undefined}]){
  assert.equal((await call(1,'POST','/events',body(bad))).status,400);
 }
 assert.equal((await call(1,'GET','/events/active')).data,null);
 const r=await call(1,'POST','/events',body({...valid,time_anchor:'tampered'}));
 assert.equal(r.status,201);assert.equal(r.data.location_status,'unavailable');
 assert.equal((await call(2,'POST','/events',body(null))).status,201);
});
test('v0.2 multi-device sequence contention, owner-only recovery, out-of-order and ended replay',async t=>{
 const {call,anchor,sample,body,advance}=await setup(t);
 const r=await call(1,'POST','/events',body(null)),p='/events/'+r.data.id+'/location';
 assert.equal((await call(2,'GET',p)).status,404);
 assert.equal((await call(1,'PUT',p,{seq:999999,location:sample(await anchor())})).error.code,'STALE_LOCATION');
 const old=await anchor();advance(1000);const a=await anchor(),l={seq:1,location:sample(a)},k=randomUUID(),k2=randomUUID();
 const both=await Promise.all([call(1,'PUT',p,l,k),call(1,'PUT',p,l,k2)]);
 assert.deepEqual(both.map(x=>x.status).sort(),[200,409]);assert.equal((await call(1,'GET',p)).data.accepted_seq,1);
 assert.equal((await call(1,'PUT',p,{seq:2,location:sample(old)})).error.code,'STALE_LOCATION');
 advance(1000);assert.equal((await call(1,'PUT',p,{seq:2,location:sample(await anchor())})).status,200);
 assert.equal((await call(1,'POST','/events/'+r.data.id+'/disarm',{pin:'123456'})).status,200);
 assert.equal((await call(1,'GET',p)).error.code,'EVENT_ENDED');
 assert.equal((await call(1,'PUT',p,l,both[0].status===200?k:k2)).error.code,'EVENT_ENDED');
});
test('v0.2 anchor per-actor and global budgets, reset, locked Worker and injected Fetch parity',async t=>{
 const {call,advance,app}=await setup(t);
 for(let i=0;i<30;i++)assert.equal((await call(1,'GET','/location-clock')).status,200);
 const limited=await call(1,'GET','/location-clock');assert.equal(limited.status,429);assert.equal(limited.retry,'60');
 for(let n=2;n<=10;n++)for(let i=0;i<30;i++)assert.equal((await call(n,'GET','/location-clock')).status,200);
 assert.equal((await call(11,'GET','/location-clock')).status,429);
 advance(60000);assert.equal((await call(1,'GET','/location-clock')).status,200);
 const f=createMockFetchHandler({core:app.core,auth:app.auth});
 assert.equal((await (await f(new Request('https://example.invalid/v1/health'))).json()).data.api_version,'0.2');
 assert.equal((await f(new Request('https://example.invalid/v1/location-clock',{headers:{Authorization:'Bearer '+app.auth.issue(fixtureId(1))}}))).status,200);
 assert.equal((await locked.fetch(new Request('https://example.invalid/v1/location-clock'))).status,503);
});
