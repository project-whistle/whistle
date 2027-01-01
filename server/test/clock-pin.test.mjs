import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createApp} from '../src/server.mjs';
import {fixtureId} from '../src/core.mjs';
test('HTTP skew-tolerant creation, safe location freshness, retained replay and first PIN setup',async t=>{
 let now=Date.parse('2026-12-31T20:00:00Z');
 const app=await createApp({locationMode:'legacy',clock:()=>now}),base=await app.listen();t.after(()=>app.close());
 const call=async(n,m,p,b,k=randomUUID())=>{const r=await fetch(base+p,{method:m,headers:{Authorization:'Bearer '+app.auth.issue(fixtureId(n)),'Idempotency-Key':k,'Content-Type':'application/json'},body:b===undefined?undefined:JSON.stringify(b)});return {status:r.status,...await r.json()}};
 const body=(offset=0,locOffset=offset)=>({level:'help_now',mode:'B',friend_radius_mi:5,silent:false,device_created_at:new Date(now+offset).toISOString(),location:locOffset===null?null:{lat:0,lng:0,accuracy_m:5,captured_at:new Date(now+locOffset).toISOString()}});
 for(const [n,offset] of [[1,-86400000],[2,86400000],[3,-121000],[4,121000]]){
  const b=body(offset),k=randomUUID(),r=await call(n,'POST','/events',b,k);
  assert.equal(r.status,201);assert.equal(r.data.started_at,new Date(now).toISOString());assert.equal(r.data.location_status,'unavailable');assert.equal(r.data.notification_state,'unconfirmed');assert.equal(r.data.exact_location,null);assert.equal(r.data.approx_location,null);
  assert.equal((await call(n,'POST','/events',b,k)).data.id,r.data.id);
  assert.equal((await call(n,'PUT','/events/'+r.data.id+'/location',{seq:1,location:b.location})).error.code,'STALE_LOCATION');
  assert.equal((await call(n,'PUT','/events/'+r.data.id+'/location',{seq:1,location:body().location})).status,200);
  assert.equal((await call(n,'POST','/events/'+r.data.id+'/disarm',{pin:'654321'})).status,403);
  assert.equal((await call(n,'POST','/events/'+r.data.id+'/disarm',{pin:'123456'})).status,200);
  assert.equal((await call(n,'POST','/events',b,k)).data.status,'ended');
 }
 const bad=await call(5,'POST','/events',{...body(),device_created_at:'not-an-iso-date'});assert.equal(bad.status,400);
 const k=randomUUID(),b=body(-86400000,0),r=await call(5,'POST','/events',b,k);assert.equal(r.status,201);assert.equal(r.data.location_status,'fresh');
 await call(5,'POST','/events/'+r.data.id+'/disarm',{pin:'123456'});
 now+=49*3600000;await app.core.tick();assert.equal((await call(5,'POST','/events',b,k)).data.status,'ended');assert.equal((await call(5,'GET','/events/active')).data,null);
 await app.store.run(s=>{s.settings[fixtureId(6)].has_disarm=false;delete s.credentials[fixtureId(6)]});
 assert.equal((await call(6,'PUT','/me/disarm',{pin:'246810'})).status,200);
 assert.equal((await call(6,'PUT','/me/disarm',{pin:'135790'})).status,403);
 assert.equal((await call(6,'PUT','/me/disarm',{current_pin:'246810',pin:'135790'})).status,200);
 assert.equal((await call(6,'GET','/me')).data.settings.has_decoy,false);
 assert.equal((await call(6,'PUT','/me/disarm',{current_pin:'135790',pin:'246810',decoy_pin:'111111'})).status,503);
});
