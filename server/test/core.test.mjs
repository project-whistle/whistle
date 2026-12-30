import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../src/server.mjs';
import {Store} from '../src/store.mjs';
import {fixtureId,grid} from '../src/core.mjs';
const day=86400000;
test('synthetic HTTP lifecycle, isolation, concurrency, scheduler and media',async t=>{
 let now=Date.parse('2026-12-30T18:00:00Z'),mode='accepted',calls=0;
 const app=await createApp({clock:()=>now,provider:async()=>{calls++;return mode}}),base=await app.listen();
 t.after(()=>app.close());
 const api=async(n,m,p,b,key=randomUUID(),token=null)=>{const r=await fetch(base+p,{method:m,headers:{Authorization:'Bearer '+(token??app.auth.issue(fixtureId(n))),'Idempotency-Key':key,...(b===undefined?{}:{'Content-Type':'application/json'})},body:b===undefined?undefined:JSON.stringify(b)});return {status:r.status,...await r.json()}};
 const ok=async(...args)=>{const r=await api(...args);assert.ok(r.status===200||r.status===201,JSON.stringify(r));return r.data};
 const err=async(status,...args)=>assert.equal((await api(...args)).status,status);
 const loc=()=>({lat:0,lng:0,accuracy_m:15,captured_at:new Date(now).toISOString()});
 const body=()=>({level:'help_now',mode:'B',friend_radius_mi:5,device_created_at:new Date(now).toISOString(),location:loc(),silent:false});
 await t.test('health, expired/wrong audience, unknown input, DB ACL and repeat migration',async()=>{
  assert.equal((await (await fetch(base+'/health')).json()).data.environment,'mock');
  await err(401,1,'GET','/me',undefined,undefined,app.auth.issue(fixtureId(1),{aud:'other'}));
  await err(401,1,'GET','/me',undefined,undefined,app.auth.issue(fixtureId(1),{exp:1}));
  await err(400,1,'PATCH','/me/settings',{expected_version:1,owner_id:fixtureId(2)});
  await assert.rejects(app.store.db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE whistle_client');await tx.query('SELECT * FROM whistle.entities')}));
  await assert.rejects(app.store.db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE whistle_client');await tx.query('SELECT whistle.lock_snapshot()')}));
  await assert.rejects(app.store.db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE whistle_runtime');await tx.query('SELECT * FROM whistle.entities')}));
 });
 const devices=[];
 await t.test('presence and suppression',async()=>{
  for(let n=1;n<=16;n++){const d=randomUUID();devices[n]=d;await ok(n,'PUT','/me/devices/'+d,{platform:'mock',push_token:'fake-'+n,alerts_enabled:true});if(n<=11)await ok(n,'PUT','/me/presence',{device_id:d,cell_id:grid(0,0)})}
  assert.equal((await ok(1,'GET','/community/nearby')).count,10);
  assert.equal((await ok(16,'GET','/community/nearby')).available,false);
 });
 let e,key=randomUUID(),payload=body();
 await t.test('50 simultaneous create requests same actor, exactly one active; idem conflict',async()=>{
  const rs=await Promise.all(Array.from({length:50},(_,i)=>api(1,'POST','/events',payload,i===0?key:randomUUID())));
  assert.equal(rs.filter(x=>x.status===201).length,1);assert.equal(rs.filter(x=>x.status===409).length,49);
  e=rs.find(x=>x.status===201).data;assert.equal(e.radius_mi,.5);
  const replay=await ok(1,'POST','/events',payload,key);assert.equal(replay.id,e.id);
  await err(409,1,'POST','/events',{...payload,level:'need_help'},key);
 });
 let rkey=randomUUID();
 await t.test('notified vs responded, 200 concurrent responses, unique count, no unauthorized read',async()=>{
  assert.equal((await ok(2,'GET','/events/'+e.id)).exact_location,null);
  await err(404,16,'GET','/events/'+e.id);
  const attempts=Array.from({length:200},(_,i)=>({n:2+i%10,key:i===0?rkey:randomUUID()}));
  const rs=await Promise.all(attempts.map(async ({n,key})=>{for(let j=0;j<3;j++){try{return await api(n,'POST','/events/'+e.id+'/responses',{action:'might_go'},key)}catch(e){if(j===2)throw e;await new Promise(r=>setTimeout(r,50*(j+1)))}}}));
  assert.ok(rs.every(x=>x.status===200));const v=await ok(1,'GET','/events/'+e.id);assert.equal(v.responder_count,10);assert.equal((await ok(2,'GET','/events/'+e.id)).exact_location.lat,0);
  await ok(2,'PUT','/events/'+e.id+'/approach',{from:'NE',distance_mi:.34});assert.equal((await ok(1,'GET','/events/'+e.id)).approach[0].distance_mi,.3);
 });
 await t.test('push failure and retry, no expansion after threshold, stale and monotonic location',async()=>{
  mode='timeout';await app.core.tick();assert.ok(calls>0);assert.equal((await ok(1,'GET','/events/'+e.id)).notification_state,'queued');
  now+=10000;mode='accepted';await app.core.tick();const v=await ok(1,'GET','/events/'+e.id);assert.equal(v.radius_mi,.5);assert.equal(v.notification_state,'accepted');
  await ok(1,'PUT','/events/'+e.id+'/location',{seq:2,location:loc()});await err(409,1,'PUT','/events/'+e.id+'/location',{seq:1,location:loc()});
  now+=61000;assert.equal((await ok(2,'GET','/events/'+e.id)).exact_location,null);assert.equal((await ok(1,'GET','/events/'+e.id)).location_status,'stale');await ok(1,'PUT','/events/'+e.id+'/location',{seq:3,location:loc()});
 });
 let mid,pid,bytes=Buffer.from('SYNTHETIC TEST BYTES'),sha=createHash('sha256').update(bytes).digest('hex');
 await t.test('media quota, wrong hash, owner only, verify, complete',async()=>{
  mid=(await ok(1,'POST','/events/'+e.id+'/media',{kind:'audio'})).session_id;await err(404,2,'GET','/events/'+e.id+'/media');
  pid=(await ok(1,'POST','/media/'+mid+'/parts',{seq:1,size_bytes:bytes.length,sha256:sha,mime_type:'audio/wav'})).part_id;
  await err(409,1,'POST','/media/'+mid+'/complete',{last_seq:1});
  const put=async(n,b)=>fetch(base+'/media/parts/'+pid+'/content',{method:'PUT',headers:{Authorization:'Bearer '+app.auth.issue(fixtureId(n)),'Idempotency-Key':randomUUID(),'Content-Type':'audio/wav'},body:b});
  assert.equal((await put(2,bytes)).status,404);assert.equal((await put(1,Buffer.alloc(bytes.length))).status,400);assert.equal((await put(1,bytes)).status,200);assert.equal((await put(1,bytes)).status,200);
  assert.equal((await ok(1,'POST','/media/'+mid+'/complete',{last_seq:1})).status,'closed');
 });
 await t.test('decoy/wrong PIN and final close; replay cannot reveal exact',async()=>{
  await ok(1,'POST','/events/'+e.id+'/disarm',{pin:'654321'});assert.equal((await ok(1,'GET','/events/'+e.id)).status,'active');await err(403,1,'POST','/events/'+e.id+'/disarm',{pin:'111111'});
  await ok(1,'POST','/events/'+e.id+'/disarm',{pin:'123456'});const v=await ok(2,'POST','/events/'+e.id+'/responses',{action:'might_go'},rkey);assert.equal(v.status,'ended');assert.equal(v.exact_location,null);
  assert.equal(await ok(1,'GET','/events/active'),null);assert.equal(await app.store.run(s=>Object.keys(s.locations).length),0);
 });
 await t.test('friend invite one-time, bilateral confirmation, block and deletion',async()=>{
  const inv=await ok(1,'POST','/friends/invites');const request=await ok(2,'POST','/friends/requests',{invite_code:inv.invite_code});await err(404,3,'POST','/friends/requests',{invite_code:inv.invite_code});await err(404,2,'POST','/friends/requests/'+request.request_id+'/decision',{decision:'accept'});
  await ok(1,'POST','/friends/requests/'+request.request_id+'/decision',{decision:'accept'});assert.equal((await ok(1,'GET','/friends')).items.length,1);
  await ok(1,'PATCH','/friends/'+fixtureId(2),{blocked:true});await err(404,2,'GET','/events/'+e.id);await ok(1,'DELETE','/friends/'+fixtureId(2));await err(404,2,'GET','/events/'+e.id);
 });
 await t.test('grant one-time, owner export, retention hold and virtual 24h',async()=>{
  const g=await ok(1,'POST','/events/'+e.id+'/evidence-grants',{scope:'evidence',expires_in_s:60});const access=await ok(2,'POST','/evidence-grants/exchange',{grant_code:g.grant_code});assert.equal((await app.core.grantManifestForTest(fixtureId(2),access.access_session)).parts.length,1);await assert.rejects(app.core.grantManifestForTest(fixtureId(3),access.access_session),{code:'NOT_FOUND'});await app.core.revokeGrantForTest(g.grant_code);await assert.rejects(app.core.grantManifestForTest(fixtureId(2),access.access_session),{code:'NOT_FOUND'});await err(404,3,'POST','/evidence-grants/exchange',{grant_code:g.grant_code});
  const x=await ok(1,'POST','/events/'+e.id+'/export',{scope:'evidence'});await err(404,2,'GET','/exports/'+x.export_id);assert.equal((await ok(1,'GET','/exports/'+x.export_id+'/content')).parts.length,1);
  await app.store.run(s=>{s.holds.test={event:e.id,active:true}});now+=31*day;await app.core.tick();assert.equal(await app.store.run(s=>s.parts[pid].state),'verified');assert.equal(await app.store.run(s=>s.checkins[e.id].dispatch),'simulated_no_contact');
  await app.store.run(s=>{s.holds.test.active=false});await app.core.tick();assert.equal(await app.store.run(s=>s.parts[pid].state),'purged');
 });
});
test('disk restart, idempotent migration and rollback',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'whistle-db-'));try{let db=await Store.open(dir);const owner=fixtureId(1),id=randomUUID(),other=randomUUID(),event={id,owner,status:'active',level:'need_help',mode:'B',friendRadius:5,started:1,revision:1,radius:5};await db.run(s=>{s.accounts[owner]={id:owner};s.events[id]=event;s.outbox.test={state:'queued'};s.holds.test={active:true}});await assert.rejects(db.run(s=>{s.events[other]={...event,id:other}}));assert.equal(await db.run(s=>Object.keys(s.events).length),1);await db.close();db=await Store.open(dir);assert.equal(await db.run(s=>s.outbox.test.state),'queued');assert.equal(await db.run(s=>s.holds.test.active),true);await db.close()}finally{await rm(dir,{recursive:true,force:true})}
});
test('A/AB routes, no location, invite revocation, expansion and failure modes',async t=>{
 let now=Date.parse('2026-12-30T19:00:00Z'),mode='429';
 const store=await Store.open(),{Core}=await import('../src/core.mjs'),c=new Core(store,{clock:()=>now,provider:async()=>mode});t.after(()=>store.close());await c.seed(16);
 const h=async(n,m,p,b={},key=randomUUID())=>{const r=await c.handle(fixtureId(n),m,p,b,key);assert.ok(r.status<300);return r.data};
 const location=()=>({lat:0,lng:0,accuracy_m:10,captured_at:new Date(now).toISOString()});
 const event=(mode,loc=location())=>({level:'need_help',mode,friend_radius_mi:5,device_created_at:new Date(now).toISOString(),location:loc,silent:false});
 const set=async(n,mode)=>{const s=await h(n,'GET','/me');await h(n,'PATCH','/me/settings',{expected_version:s.settings.version,mode})};
 const register=async(n,lat=0)=>{const d=randomUUID();await h(n,'PUT','/me/devices/'+d,{platform:'mock',push_token:'fake-'+n,alerts_enabled:true});await h(n,'PUT','/me/presence',{device_id:d,cell_id:grid(lat,0)});return d};
 await set(1,'A');
 const e0=await h(1,'POST','/events',event('A',null));assert.equal(e0.radius_mi,null);assert.equal(e0.notification_state,'unconfirmed');await h(1,'PUT','/events/'+e0.id+'/location',{seq:1,location:location()});assert.equal((await h(1,'GET','/events/'+e0.id)).notification_state,'unconfirmed');await h(1,'POST','/events/'+e0.id+'/disarm',{pin:'123456'});
 const inv=await h(1,'POST','/friends/invites'),r=await h(2,'POST','/friends/requests',{invite_code:inv.invite_code});await h(1,'POST','/friends/requests/'+r.request_id+'/decision',{decision:'accept'});
 await register(2);for(let n=3;n<=12;n++)await register(n);await register(13,.012);
 await set(1,'AB');const e=await h(1,'POST','/events',event('AB'));assert.equal(e.radius_mi,.5);assert.equal((await h(2,'GET','/events/'+e.id)).viewer,'friend');assert.equal((await h(2,'GET','/events/'+e.id)).exact_location.lat,0);assert.equal((await h(3,'GET','/events/'+e.id)).exact_location,null);await assert.rejects(h(13,'GET','/events/'+e.id),{code:'NOT_FOUND'});
 await c.tick();now+=10000;mode='503';await c.tick();assert.equal((await h(1,'GET','/events/'+e.id)).radius_mi,1);assert.equal((await h(13,'GET','/events/'+e.id)).viewer,'notified');
 await h(1,'DELETE','/friends/'+fixtureId(2));await assert.rejects(h(2,'GET','/events/'+e.id),{code:'NOT_FOUND'});
 now+=10000;mode='invalid_token';await c.tick();assert.ok(await store.run(s=>Object.values(s.devices).some(d=>d.revoked)));await h(1,'POST','/events/'+e.id+'/disarm',{pin:'123456'});
 await assert.rejects(h(1,'POST','/events',{...event('AB'),device_created_at:new Date(now-121000).toISOString()}),{code:'INVALID_INPUT'});
 const fresh=await h(1,'POST','/events',event('AB'));assert.equal(fresh.radius_mi,5);
});
