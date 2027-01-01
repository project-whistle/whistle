// CI-only. Refuse implicit external database URLs and require an explicit
// loopback port. Uses two independent restricted-login pools.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {fromPostgresPool} from '../src/postgres.mjs';
import {Core,fixtureId,grid} from '../src/core.mjs';
const port=Number(process.env.WHISTLE_CI_PG_PORT);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Explicit isolated CI port required');
const config={host:'127.0.0.1',port,user:'whistle_ci_login',password:'synthetic-ci-login-only',database:'whistle_mock',max:2,connectionTimeoutMillis:5000};
test('real PostgreSQL multi-connection Core integration, rollback, ACL and ledger',async t=>{
 const p1=new pg.Pool(config),p2=new pg.Pool(config),s1=fromPostgresPool(p1),s2=fromPostgresPool(p2);
 t.after(async()=>{await Promise.all([s1.close(),s2.close()])});
 await assert.rejects(p1.query('SELECT * FROM whistle.entities'),{code:'42501'});
 await assert.rejects(p1.query('SELECT * FROM whistle.push_budget'),{code:'42501'});
 await assert.rejects(p1.query('SELECT whistle.lock_snapshot()'),{code:'42501'});
 let now=Date.parse('2026-12-30T20:00:00Z'),calls=0;
 const cfg={locationMode:'legacy',clock:()=>now,pushDailyGlobal:1,pushDailyPerOwner:1,provider:async()=>{calls++;return 'accepted'}};
 const c1=new Core(s1,cfg),c2=new Core(s2,cfg);await c1.seed(4);
 const h=(c,n,m,p,b={},key=randomUUID())=>c.handle(fixtureId(n),m,p,b,key);
 for(let n=2;n<=4;n++){const d=randomUUID();await h(c1,n,'PUT','/me/devices/'+d,{platform:'mock',push_token:'ci-device-'+n,alerts_enabled:true});await h(c1,n,'PUT','/me/presence',{device_id:d,cell_id:grid(0,0)})}
 const body={level:'need_help',mode:'B',friend_radius_mi:5,silent:false,device_created_at:new Date(now).toISOString(),location:{lat:0,lng:0,accuracy_m:10,captured_at:new Date(now).toISOString()}};
 const creates=await Promise.allSettled(Array.from({length:50},(_,i)=>h(i%2?c1:c2,1,'POST','/events',body)));
 const good=creates.filter(x=>x.status==='fulfilled');assert.equal(good.length,1);assert.equal(creates.filter(x=>x.status==='rejected'&&x.reason.code==='ACTIVE_EVENT_EXISTS').length,49);
 const eid=good[0].value.data.id;const responses=await Promise.all(Array.from({length:200},(_,i)=>h(i%2?c1:c2,2+i%3,'POST','/events/'+eid+'/responses',{action:'might_go'})));assert.equal(responses.length,200);
 assert.equal((await h(c2,1,'GET','/events/'+eid)).data.responder_count,3);
 await Promise.all([c1.tick(),c2.tick()]);assert.equal(calls,1);
 assert.equal((await h(c2,1,'GET','/events/'+eid)).data.notification_state,'partial');
 await assert.rejects(s1.run(async(s,ledger)=>{await ledger.reserve(Math.floor(now/86400000)+1,fixtureId(1),1,1);throw Error('rollback')}),/rollback/);
 assert.equal(await s2.run((s,ledger)=>ledger.reserve(Math.floor(now/86400000)+1,fixtureId(1),1,1)),true);
 await h(c1,1,'POST','/events/'+eid+'/disarm',{pin:'123456'});
 assert.equal((await h(c2,2,'GET','/events/'+eid)).data.exact_location,null);
 // Switch protocol only by constructing separate explicit mock cores; no deployed flag.
 const relative1=new Core(s1,{...cfg,locationMode:'relative'}),relative2=new Core(s2,{...cfg,locationMode:'relative'});
 const anchor=(await h(relative1,1,'GET','/location-clock')).data.time_anchor;
 const next=(await h(relative2,1,'POST','/events',{...body,device_created_at:new Date(now+86400000).toISOString(),location:{lat:0,lng:0,accuracy_m:10,age_ms:0,time_anchor:anchor}})).data;
 assert.equal(next.location_status,'fresh');
 const sample={lat:0,lng:0,accuracy_m:10,age_ms:0,time_anchor:anchor},path='/events/'+next.id+'/location';
 const competing=await Promise.allSettled([h(relative1,1,'PUT',path,{seq:1,location:sample}),h(relative2,1,'PUT',path,{seq:1,location:sample})]);
 assert.equal(competing.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(competing.filter(x=>x.status==='rejected'&&x.reason.code==='STALE_LOCATION').length,1);
 assert.equal((await h(relative2,1,'GET',path)).data.accepted_seq,1);
 await h(relative1,1,'POST','/events/'+next.id+'/disarm',{pin:'123456'});
});
