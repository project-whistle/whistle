// Synthetic-only time anchor. It bounds elapsed time, not GPS authenticity.
import {Buffer} from 'node:buffer';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {mac} from './auth.mjs';
export const LOCATION_TTL_MS=60000;
const sign=(secret,actor,raw)=>mac(secret,'whistle:location-clock:v0.2:'+actor+':'+raw);
export function issueLocationClock(secret,actor,now){
 const raw=now+'.'+randomBytes(16).toString('base64url');
 return {time_anchor:raw+'.'+sign(secret,actor,raw),server_time:new Date(now).toISOString(),expires_in_ms:LOCATION_TTL_MS};
}
export function resolveLocationClock(secret,actor,sample,now){
 const token=sample.time_anchor;
 if(typeof token!=='string'||!/^\d{1,16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/.test(token))return null;
 const [ts,nonce,sig]=token.split('.'),issued=Number(ts);
 if(!Number.isSafeInteger(issued)||issued>now||now-issued>LOCATION_TTL_MS)return null;
 const expected=Buffer.from(sign(secret,actor,ts+'.'+nonce)),actual=Buffer.from(sig);
 if(expected.length!==actual.length||!timingSafeEqual(expected,actual))return null;
 const age=Math.max(sample.age_ms,now-issued);
 if(age>LOCATION_TTL_MS)return null;
 return {lat:sample.lat,lng:sample.lng,accuracy_m:sample.accuracy_m,captured_at:new Date(now-age).toISOString()};
}
