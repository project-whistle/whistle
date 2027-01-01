import {Buffer} from "node:buffer";

import {createHmac,timingSafeEqual,randomBytes,scryptSync} from 'node:crypto';
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const digest=(key,value)=>createHmac('sha256',key).update(value).digest('base64url');
const eq=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
export function mockAuth(secret,clock){
  return {
    issue(sub,options={}){const now=Math.floor(clock()/1000),head=b64({alg:'HS256',typ:'JWT'}),body=b64({iss:'whistle-local-mock',aud:'whistle-mock',sub,iat:now,exp:now+3600,...options});return head+'.'+body+'.'+digest(secret,head+'.'+body)},
    verify(token){try{const [h,p,s,...rest]=token.split('.');if(rest.length||!eq(digest(secret,h+'.'+p),s))return null;const head=JSON.parse(Buffer.from(h,'base64url')),v=JSON.parse(Buffer.from(p,'base64url'));if(head.alg!=='HS256'||head.typ!=='JWT'||v.iss!=='whistle-local-mock'||v.aud!=='whistle-mock'||typeof v.sub!=='string'||!uuid.test(v.sub)||!Number.isInteger(v.iat)||!Number.isInteger(v.exp)||v.exp<=clock()/1000||v.iat>clock()/1000||v.exp<=v.iat)return null;return v.sub}catch{return null}}
  }
}
export const mac=(secret,value)=>digest(secret,value);
export function pinHash(pin,pepper){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(pin+pepper,salt,32).toString('hex')}
export function pinMatch(pin,hash,pepper){if(!hash)return false;const [salt,expected]=hash.split(':');return eq(scryptSync(pin+pepper,salt,32).toString('hex'),expected)}
