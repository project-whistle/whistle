import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../src/store.mjs';
import {Core,fixtureId,grid} from '../src/core.mjs';
import {PgAdapter} from '../src/postgres.mjs';
test('typed ledger atomic debit, rollback, restart, UTC day rollover and ACL',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'whistle-budget-'));let s;
 try{
 s=await Store.open(dir);const day=21000,a=fixtureId(1),b=fixtureId(2);
 await assert.rejects(s.run(async(_,l)=>{assert.equal(await l.reserve(day,a,3,1),true);throw Error('rollback')}),/rollback/);
 const res=await Promise.all(Array.from({length:12},()=>s.run((_,l)=>l.reserve(day,a,3,1))));
 assert.equal(res.filter(Boolean).length,1);
 assert.equal(await s.run((_,l)=>l.reserve(day,b,3,2)),true);await s.close();s=await Store.open(dir);
 assert.equal(await s.run((_,l)=>l.reserve(day,a,3,1)),false);
 assert.equal(await s.run((_,l)=>l.reserve(day,b,3,2)),true);
 assert.equal(await s.run((_,l)=>l.reserve(day,fixtureId(3),3,2)),false);
 assert.equal(await s.run((_,l)=>l.reserve(day+1,a,3,1)),true);
 await assert.rejects(s.db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE whistle_client');await tx.query('select whistle.reserve_push_attempt(21000,\'a\',3,1)')}));
 await assert.rejects(s.db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE whistle_runtime');await tx.query('select * from whistle.push_budget')}));
 await s.run((_,l)=>l.prune(day+9));assert.equal((await s.db.query('select count(*)::int as n from whistle.push_budget')).rows[0].n,0);
 }finally{if(s)await s.close();await rm(dir,{recursive:true,force:true})}
});
test('same lease duplicate dispatch is suppressed; exhausted budget not false accepted',async t=>{
 const store=await Store.open();t.after(()=>store.close());let now=Date.parse('2026-12-30T20:00:00Z'),calls=0,release;
 const c=new Core(store,{locationMode:'legacy',clock:()=>now,pushDailyGlobal:1,pushDailyPerOwner:1,provider:async()=>{calls++;await new Promise(r=>release=r);return 'accepted'}});
 await c.seed(3);const h=(n,m,p,b={},key=randomUUID())=>c.handle(fixtureId(n),m,p,b,key);
 for(let n=2;n<=3;n++){const d=randomUUID();await h(n,'PUT','/me/devices/'+d,{platform:'mock',push_token:'budget-'+n,alerts_enabled:true});await h(n,'PUT','/me/presence',{device_id:d,cell_id:grid(0,0)})}
 const e=(await h(1,'POST','/events',{level:'need_help',mode:'B',friend_radius_mi:5,silent:false,device_created_at:new Date(now).toISOString(),location:{lat:0,lng:0,accuracy_m:10,captured_at:new Date(now).toISOString()}})).data;
 const claims=await c.claimJobs();assert.equal(claims.length,2);
 const pending=Promise.all([c.dispatchClaim(claims[0]),c.dispatchClaim(claims[0]),c.dispatchClaim(claims[1])]);
 for(let i=0;i<100&&!release;i++)await new Promise(r=>setTimeout(r,5));assert.ok(release);release();await pending;
 assert.equal(calls,1);assert.equal((await h(1,'GET','/events/'+e.id)).data.notification_state,'partial');
 assert.equal(await store.run(s=>Object.values(s.outbox).filter(q=>q.failure==='budget_exhausted').length),1);
 assert.equal((await h(1,'GET','/events/'+e.id)).data.status,'active');
});
test('PostgreSQL adapter transaction protocol releases connection, rolls back exceptions',async()=>{
 const history=[];const client={query:async(sql,args)=>{history.push([sql,args]);return {rows:[]}},release:broken=>history.push(['release',broken])};const db=new PgAdapter({connect:async()=>client,end:async()=>{}});
 assert.equal(await db.transaction(async tx=>{await tx.query('select $1',[1]);return 42}),42);
 assert.deepEqual(history.map(x=>x[0]),['BEGIN','select $1','COMMIT','release']);
 history.length=0;await assert.rejects(db.transaction(async()=>{throw Error('fail')}),/fail/);
 assert.deepEqual(history.map(x=>x[0]),['BEGIN','ROLLBACK','release']);
});
test('active create receipt retained across TTL; internal metrics omit private payloads',async t=>{
 const store=await Store.open();t.after(()=>store.close());let now=Date.parse('2026-12-30T20:00:00Z');const c=new Core(store,{locationMode:'legacy',clock:()=>now});await c.seed(1);
 const a=fixtureId(1),key=randomUUID(),b={level:'need_help',mode:'B',friend_radius_mi:5,silent:false,device_created_at:new Date(now).toISOString(),location:null};
 const e=(await c.handle(a,'POST','/events',b,key)).data;now+=49*3600000;await c.tick();
 assert.equal((await c.handle(a,'POST','/events',b,key)).data.id,e.id);
 const m=await c.opsSummary();assert.equal(m.active_events,1);assert.equal(JSON.stringify(m).includes(a),false);assert.equal(JSON.stringify(m).includes(e.id),false);
 await c.handle(a,'POST','/events/'+e.id+'/disarm',{pin:'123456'},randomUUID());await c.tick();
 const replay=(await c.handle(a,'POST','/events',b,key)).data;assert.equal(replay.id,e.id);assert.equal(replay.status,'ended');
});
