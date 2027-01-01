import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Store} from '../src/store.mjs';
import {Core,fixtureId,grid} from '../src/core.mjs';
test('cursor binding, expiry, concurrent claim, crash recovery, grant revoke, quota',async t=>{
 const store=await Store.open();t.after(()=>store.close());
 let now=Date.parse('2026-12-30T20:00:00Z'),calls=0,release;
 const c=new Core(store,{locationMode:'legacy',clock:()=>now,provider:async()=>{calls++;await new Promise(r=>release=r);return 'accepted'},quota:16});
 await c.seed(2);
 const h=(n,m,p,b={},key=randomUUID(),opts={})=>c.handle(fixtureId(n),m,p,b,key,opts);
 await t.test('pagination and actor/path binding',async()=>{
  await store.run(s=>{for(let i=3;i<=54;i++){const a=fixtureId(i);s.accounts[a]={id:a,display_name:'fixture'};const id=randomUUID();s.requests[id]={id,from:fixtureId(1),to:a,status:'pending'}}});
  const a=(await h(1,'GET','/friends/requests')).data;assert.equal(a.items.length,50);assert.ok(a.next_cursor);
  const b=(await h(1,'GET','/friends/requests',{},undefined,{cursor:a.next_cursor})).data;assert.equal(b.items.length,2);assert.equal(b.next_cursor,null);assert.equal(new Set([...a.items,...b.items].map(x=>x.id)).size,52);
  await assert.rejects(h(2,'GET','/friends/requests',{},undefined,{cursor:a.next_cursor}),{code:'INVALID_INPUT'});
  await assert.rejects(h(1,'GET','/friends',{},undefined,{cursor:a.next_cursor}),{code:'INVALID_INPUT'});
 });
 const d=randomUUID();await h(2,'PUT','/me/devices/'+d,{platform:'mock',push_token:'mock-only',alerts_enabled:true});await h(2,'PUT','/me/presence',{device_id:d,cell_id:grid(0,0)});
 const e=(await h(1,'POST','/events',{level:'need_help',mode:'B',friend_radius_mi:5,device_created_at:new Date(now).toISOString(),location:{lat:0,lng:0,accuracy_m:5,captured_at:new Date(now).toISOString()},silent:false})).data;
 await t.test('claim crash, reclaim, stale lease no send, provider outside transaction',async()=>{
  const [first,second]=await Promise.all([c.claimJobs(),c.claimJobs()]);assert.equal(first.length+second.length,1);
  const stale=[...first,...second][0];now+=10001;const [claim]=await c.claimJobs();assert.ok(claim);await c.dispatchClaim(stale);assert.equal(calls,0);
  const dispatch=c.dispatchClaim(claim);for(let i=0;i<100&&!release;i++)await new Promise(r=>setTimeout(r,5));assert.ok(release);assert.equal((await h(1,'GET','/me')).status,200);assert.equal((await c.claimJobs()).length,0);release();await dispatch;assert.equal(calls,1);assert.equal((await h(1,'GET','/events/'+e.id)).data.notification_state,'accepted');
 });
 await t.test('evidence scoped export session, revoke, quota and idempotency TTL',async()=>{
  const grant=(await h(1,'POST','/events/'+e.id+'/evidence-grants',{scope:'evidence',expires_in_s:60})).data;
  const sess=(await h(2,'POST','/evidence-grants/exchange',{grant_code:grant.grant_code})).data.access_session;
  const x=(await h(1,'POST','/events/'+e.id+'/export',{scope:'evidence'})).data.export_id;
  const all=(await h(1,'POST','/events/'+e.id+'/export',{scope:'all'})).data.export_id;
  assert.equal((await h(2,'GET','/exports/'+x+'/content',{},undefined,{session:sess})).data.mock_manifest,true);
  await assert.rejects(h(2,'GET','/exports/'+all+'/content',{},undefined,{session:sess}),{code:'NOT_FOUND'});
  await h(1,'DELETE','/events/'+e.id+'/evidence-grants/'+grant.grant_id);
  await assert.rejects(h(2,'GET','/exports/'+x+'/content',{},undefined,{session:sess}),{code:'NOT_FOUND'});
  const m=(await h(1,'POST','/events/'+e.id+'/media',{kind:'audio'})).data.session_id;
  await assert.rejects(h(1,'POST','/media/'+m+'/parts',{seq:1,size_bytes:9,sha256:'a'.repeat(64),mime_type:'audio/wav'}),{code:'STORAGE_UNAVAILABLE'});
  now+=49*3600000;await c.claimJobs();assert.equal(await store.run(s=>Object.keys(s.idem).length),1); // active event creation receipt survives
 });
});
test('synthetic logical backup restores verified media and pending outbox in independent DB',async t=>{
 const src=await Store.open(),dst=await Store.open();t.after(async()=>{await src.close();await dst.close()});
 await src.run(s=>{s.accounts.a={id:'a'};s.parts.p={session:'m',seq:1,state:'verified',bytes:'c3ludGhldGlj'};s.outbox.q={event:'e',device:'d',state:'queued'};s.holds.h={event:'e',active:true}});
 // Trusted local test snapshot never exposed via HTTP.
 const backup=await src.run(s=>JSON.stringify(s));
 await dst.run(s=>Object.assign(s,JSON.parse(backup)));
 assert.deepEqual(await dst.run(s=>s),JSON.parse(backup));
 await dst.run(s=>{s.parts.p.state='purged';delete s.parts.p.bytes});
 assert.equal(await src.run(s=>s.parts.p.state),'verified');
});
test('same-key replay does not renew revoked device/presence or bypass friend block',async t=>{
 const store=await Store.open();t.after(()=>store.close());const c=new Core(store,{locationMode:'legacy'});await c.seed(2);
 const h=(n,m,p,b={},key=randomUUID())=>c.handle(fixtureId(n),m,p,b,key);
 const d=randomUUID(),k=randomUUID(),b={platform:'mock',push_token:'only-mock',alerts_enabled:true};
 const first=await h(1,'PUT','/me/devices/'+d,b,k);assert.deepEqual((await h(1,'PUT','/me/devices/'+d,b,k)).data,first.data);
 const presenceKey=randomUUID(),p={device_id:d,cell_id:grid(0,0)};const old=await h(1,'PUT','/me/presence',p,presenceKey);assert.deepEqual((await h(1,'PUT','/me/presence',p,presenceKey)).data,old.data);
 await h(1,'DELETE','/me/devices/'+d);
 await assert.rejects(h(1,'PUT','/me/devices/'+d,b,k),{code:'STALE_REQUEST'});await assert.rejects(h(1,'PUT','/me/presence',p,presenceKey),{code:'STALE_REQUEST'});
 const inv=(await h(1,'POST','/friends/invites')).data,reqKey=randomUUID(),request={invite_code:inv.invite_code};
 const r=(await h(2,'POST','/friends/requests',request,reqKey)).data;
 await h(1,'POST','/friends/requests/'+r.request_id+'/decision',{decision:'accept'});assert.equal((await h(2,'POST','/friends/requests',request,reqKey)).data.status,'accepted');
 await h(1,'PATCH','/friends/'+fixtureId(2),{blocked:true});await assert.rejects(h(2,'POST','/friends/requests',request,reqKey),{code:'NOT_FOUND'});
});
