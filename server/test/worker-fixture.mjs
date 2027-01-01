// CI-only synthetic transport; never a deployment entrypoint.
import {createMockFetchHandler} from '../src/fetch-adapter.mjs';
import {mockAuth} from '../src/auth.mjs';
import {issueLocationClock,resolveLocationClock} from '../src/location-clock.mjs';
const now=Date.parse('2026-12-30T20:00:00Z'),secret='worker-fixture-only';
const auth=mockAuth(secret,()=>now);
const fetch=createMockFetchHandler({auth,core:{apiVersion:'0.2',async handle(actor,method,path,body){
 if(path==='/location-clock'&&method==='GET')return {status:200,data:issueLocationClock(secret,actor,now)};
 if(path==='/fixture-location'&&method==='POST'){
  const sample={lat:0,lng:0,accuracy_m:15,age_ms:1000,time_anchor:body.time_anchor};
  const location=resolveLocationClock(secret,actor,sample,now);
  return location?{status:200,data:location}:{status:409,error:'STALE_LOCATION'};
 }
 if(path==='/me')return {status:200,data:{actor}};
 if(path==='/events'&&method==='POST')return {status:201,data:{synthetic:body.synthetic}};
 if(path==='/fail')throw Error('private-fixture-detail');
 return {status:404,error:'NOT_FOUND'};
}}});
export default {fetch};
