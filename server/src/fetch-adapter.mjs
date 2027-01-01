// Transport boundary shared by the future Worker and local synthetic acceptance.
// No database binding, public deployment, or provider is enabled by this module.
import {Buffer} from 'node:buffer';
import {randomUUID} from 'node:crypto';

const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff'};
const json=(status,body,extra={})=>new Response(JSON.stringify(body),{status,headers:{...headers,...extra}});
const fail=(trace,status,code)=>json(status,{error:{code,retryable:status===429||status===503,message_key:'error.'+code.toLowerCase()},trace_id:trace},status===429?{'Retry-After':'60'}:{});
async function readBounded(req,limit){
  const length=req.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||!Number.isSafeInteger(Number(length))))throw Object.assign(Error(),{status:400,code:'INVALID_INPUT'});
  if(length!==null&&Number(length)>limit)throw Object.assign(Error(),{status:413,code:'TOO_LARGE'});
  if(!req.body)return Buffer.alloc(0);
  const reader=req.body.getReader();let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Object.assign(Error(),{status:413,code:'TOO_LARGE'})}chunks.push(Buffer.from(value))}}
  finally{reader.releaseLock()}
  if(length!==null&&size!==Number(length))throw Object.assign(Error(),{status:400,code:'INVALID_INPUT'});
  return Buffer.concat(chunks,size);
}
// Injected only by local test harness. An authenticated, budget-limited cloud
// binding requires a separately reviewed entrypoint; not a runtime flag.
export function createMockFetchHandler({core,auth}){
  if(!core||typeof core.handle!=='function'||!auth||typeof auth.verify!=='function')throw Error('Explicit synthetic dependencies required');
  return async request=>{
    const trace=randomUUID(),error=(s,c)=>fail(trace,s,c);
    try{
      const url=new URL(request.url),method=request.method,path=url.pathname.slice(3);
      if(!url.pathname.startsWith('/v1/'))return error(404,'NOT_FOUND');
      if(request.url.length>2048)return error(400,'INVALID_INPUT');
      if(method==='GET'&&path==='/health'&&!url.search)return json(200,{data:{status:'ok',api_version:core.apiVersion??'0.1',environment:'mock'}});
      const authorization=request.headers.get('authorization')||'';
      const actor=authorization.startsWith('Bearer ')?auth.verify(authorization.slice(7)):null;
      if(!actor)return error(401,'AUTH_REQUIRED');
      const cursor=url.searchParams.get('cursor');
      if(url.search&&(!(method==='GET'&&['/friends','/friends/requests','/alerts'].includes(path))||[...url.searchParams.keys()].length!==1||!cursor||cursor.length>512))return error(400,'INVALID_INPUT');
      const binary=/^\/media\/parts\/[^/]+\/content$/.test(path)&&method==='PUT',limit=binary?1024*1024:16384;
      const bytes=await readBounded(request,limit);
      if(method==='GET'&&bytes.length)return error(400,'INVALID_INPUT');
      let body={};
      if(binary){if(request.headers.get('content-length')===null||Number(request.headers.get('content-length'))!==bytes.length)return error(400,'INVALID_INPUT');body={bytes,mime:request.headers.get('content-type')}}
      else if(bytes.length){if(!request.headers.get('content-type')?.startsWith('application/json'))return error(400,'INVALID_INPUT');try{body=JSON.parse(bytes.toString('utf8'))}catch{return error(400,'INVALID_INPUT')}}
      const r=await core.handle(actor,method,path,body,request.headers.get('idempotency-key')??undefined,{cursor,session:request.headers.get('x-whistle-evidence-session')??undefined});
      if(r.error)return error(r.status,r.error);
      return json(r.status,{data:r.data});
    }catch(e){return error(e.status??503,e.status&&e.code?e.code:'TEMPORARILY_UNAVAILABLE')}
  };
}
// Deliberately hard-locked entrypoint. No external request, even authenticated,
// can access a business API and no scheduled provider work can execute.
export default {fetch(){return fail(randomUUID(),503,'TEMPORARILY_UNAVAILABLE')},scheduled(){}};
