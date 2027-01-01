import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {Store} from '../src/store.mjs';
import {Core,fixtureId,grid} from '../src/core.mjs';
const sql=async n=>readFile(new URL('../sql/'+n+'.sql',import.meta.url),'utf8');
test('migration of populated old JSON state into canonical typed relations, FK and ACL rollback',async t=>{
 const db=new PGlite();await db.waitReady;const store=new Store(db);t.after(()=>store.close());
 for(const n of ['001','002','003'])await db.exec(await sql(n));
 let now=Date.parse('2026-12-30T20:00:00Z');const c=new Core(store,{locationMode:'legacy',clock:()=>now});await c.seed(2);
 const h=(n,m,p,b={},key=randomUUID())=>c.handle(fixtureId(n),m,p,b,key);
 const d=randomUUID();await h(2,'PUT','/me/devices/'+d,{platform:'mock',push_token:'migration',alerts_enabled:true});await h(2,'PUT','/me/presence',{device_id:d,cell_id:grid(0,0)});
 const event=(await h(1,'POST','/events',{level:'need_help',mode:'B',friend_radius_mi:5,silent:false,device_created_at:new Date(now).toISOString(),location:{lat:0,lng:0,accuracy_m:10,captured_at:new Date(now).toISOString()}})).data;
 await h(2,'POST','/events/'+event.id+'/responses',{action:'might_go'});
 const before=(await h(2,'GET','/events/'+event.id)).data;
 await db.exec(await sql('004'));await db.exec(await sql('004'));
 assert.deepEqual((await h(2,'GET','/events/'+event.id)).data,before);
 assert.equal((await db.query("select count(*)::int as n from whistle.entities where kind in ('events','locations','recipients','responses')")).rows[0].n,0);
 for(const table of ['events','live_locations','alert_recipients','responses']){
  assert.equal((await db.query('select count(*)::int as n from whistle.'+table)).rows[0].n,1);
  await assert.rejects(db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE whistle_runtime');await tx.query('select * from whistle.'+table)}));
 }
 const fake=fixtureId(99);await assert.rejects(store.run(s=>{s.responses[event.id+':'+fake]={event:event.id,actor:fake,B:true,note:null}}));assert.equal((await h(1,'GET','/events/'+event.id)).data.responder_count,1);
 await assert.rejects(store.run(s=>{s.events[event.id].status='ended';s.events[event.id].ended=now}));assert.equal((await h(1,'GET','/events/'+event.id)).data.status,'active');
 await assert.rejects(store.run(s=>{s.events[event.id].owner=fixtureId(2)}));
 await assert.rejects(store.run(s=>{s.events[event.id].revision=0}));
 await h(1,'POST','/events/'+event.id+'/disarm',{pin:'123456'});
 await assert.rejects(store.run(s=>{s.events[event.id].status='active';s.events[event.id].ended=null}));assert.equal((await db.query('select count(*)::int as n from whistle.live_locations')).rows[0].n,0);
 assert.equal((await h(2,'GET','/events/'+event.id)).data.exact_location,null);
});
test('malformed legacy row rejects migration atomically without deleting original',async t=>{
 const db=new PGlite();await db.waitReady;t.after(()=>db.close());for(const n of ['001','002','003'])await db.exec(await sql(n));
 await db.query("insert into whistle.entities values('events','bad','{}')");
 await assert.rejects(db.exec(await sql('004')));
 // Explicit rollback if SQL client retained failed transaction.
 await db.exec('ROLLBACK');
 assert.equal((await db.query("select count(*)::int as n from whistle.entities where key='bad'")).rows[0].n,1);
 assert.equal((await db.query("select count(*)::int as n from whistle.schema_version where version=4")).rows[0].n,0);
});
test('physical PGlite synthetic backup restores typed state, budget ledger, RLS and RPC grants',async t=>{
 const source=await Store.open();t.after(()=>source.close());
 const c=new Core(source,{locationMode:'legacy'});await c.seed(1);
 const a=fixtureId(1),now=Date.now();
 const e=(await c.handle(a,'POST','/events',{level:'need_help',mode:'B',friend_radius_mi:5,silent:false,device_created_at:new Date(now).toISOString(),location:null},randomUUID())).data;
 const day=Math.floor(now/86400000);assert.equal(await source.run((_,l)=>l.reserve(day,a,1,1)),true);
 const archive=await source.db.dumpDataDir('gzip',true);
 assert.ok(archive.size>0);
 const db=new PGlite({loadDataDir:archive});await db.waitReady;const restored=new Store(db);t.after(()=>restored.close());
 const copy=new Core(restored,{locationMode:'legacy'});assert.equal((await copy.handle(a,'GET','/events/active')).data.id,e.id);
 assert.equal(await restored.run((_,l)=>l.reserve(day,a,1,1)),false);
 await assert.rejects(db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE whistle_runtime');await tx.query('select * from whistle.events')}));
 await assert.rejects(db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE whistle_client');await tx.query('select whistle.lock_snapshot()')}));
});
