import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID, createHash} from 'node:crypto';
import {Store} from '../src/store.mjs';
import {Core,fixtureId,grid} from '../src/core.mjs';

const setup=async(t,n=6)=>{let now=Date.parse('2026-12-30T20:00:00Z');const store=await Store.open();t.after(()=>store.close());const c=new Core(store,{clock:()=>now});await c.seed(n);const h=(n,m,p,b={},key=randomUUID())=>c.handle(fixtureId(n),m,p,b,key);const loc=()=>({lat:0,lng:0,accuracy_m:5,captured_at:new Date(now).toISOString()});const event=async()=> (await h(1,'POST','/events',{level:'need_help',mode:'B',friend_radius_mi:5,device_created_at:new Date(now).toISOString(),location:loc(),silent:false})).data;return {c,store,h,event,loc,advance:ms=>now+=ms}};

test('disabled or invalidated device removes its presence immediately; re-enable needs new lease',async t=>{
 const {h,c,store}=await setup(t),ds=[];
 for(let i=1;i<=6;i++){let d=randomUUID();ds[i]=d;await h(i,'PUT','/me/devices/'+d,{platform:'mock',push_token:'synthetic-'+i,alerts_enabled:true});await h(i,'PUT','/me/presence',{device_id:d,cell_id:grid(0,0)})}
 assert.equal((await h(1,'GET','/community/nearby')).data.count,5);
 await h(2,'PUT','/me/devices/'+ds[2],{platform:'mock',push_token:'synthetic-2',alerts_enabled:false});
 assert.equal((await h(2,'GET','/community/nearby')).data.available,false);
 assert.equal((await h(1,'GET','/community/nearby')).data.count,null);
 await h(2,'PUT','/me/devices/'+ds[2],{platform:'mock',push_token:'synthetic-2',alerts_enabled:true});
 assert.equal((await h(2,'GET','/community/nearby')).data.available,false);
 await h(2,'PUT','/me/presence',{device_id:ds[2],cell_id:grid(0,0)});
 assert.equal((await h(1,'GET','/community/nearby')).data.count,5);
 // simulate persistent legacy orphan/invalid lease: read and match must fail closed
 await store.run(s=>{s.devices[ds[2]].revoked=true});
 assert.equal((await h(2,'GET','/community/nearby')).data.available,false);
 assert.equal((await h(1,'GET','/community/nearby')).data.count,null);
});

test('completed media is immutable; unused reservations released and late upload rejected',async t=>{
 const {h,event,store}=await setup(t,2),e=await event();
 const m=(await h(1,'POST','/events/'+e.id+'/media',{kind:'audio'})).data.session_id;
 const bytes=Buffer.from('synthetic'),sha=createHash('sha256').update(bytes).digest('hex');
 const part=seq=>({seq,size_bytes:bytes.length,sha256:sha,mime_type:'audio/wav'});
 const p1=(await h(1,'POST','/media/'+m+'/parts',part(1))).data.part_id;
 const reserveKey=randomUUID(),p2=(await h(1,'POST','/media/'+m+'/parts',part(2),reserveKey)).data.part_id;
 const body={bytes,mime:'audio/wav'},put=p=>h(1,'PUT','/media/parts/'+p+'/content',body);
 await put(p1);await h(1,'POST','/media/'+m+'/complete',{last_seq:1});
 await assert.rejects(put(p2),{status:409});
 await assert.rejects(h(1,'POST','/media/'+m+'/parts',part(2),reserveKey),{status:409});
 assert.equal((await put(p1)).data.verified,true);
 assert.equal(await store.run(s=>s.parts[p2].state),'purged');
 const view=(await h(1,'GET','/events/'+e.id+'/media')).data.items[0];assert.equal(view.verified_parts,1);assert.equal(view.status,'closed');
});

test('PIN attempts shared across keys; real close clears live location after race',async t=>{
 const {h,event,loc,advance,store}=await setup(t,2),e=await event();
 for(let i=0;i<5;i++)assert.equal((await h(1,'POST','/events/'+e.id+'/disarm',{pin:'111111'})).status,403);
 assert.equal((await h(1,'POST','/events/'+e.id+'/disarm',{pin:'123456'})).status,429);
 advance(60001);
 const result=await Promise.allSettled([h(1,'POST','/events/'+e.id+'/disarm',{pin:'123456'}),h(1,'PUT','/events/'+e.id+'/location',{seq:1,location:loc()})]);
 assert.equal(result[0].status,'fulfilled');assert.equal(result[0].value.status,200);
 assert.equal((await h(1,'GET','/events/'+e.id)).data.exact_location,null);
 assert.equal(await store.run(s=>Object.keys(s.locations).length),0);
 assert.equal(await store.run(s=>s.events[e.id].status),'ended');
});
