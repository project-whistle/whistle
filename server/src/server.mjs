import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Store} from './store.mjs';
import {Core,fixtureId} from './core.mjs';
import {mockAuth} from './auth.mjs';
export async function createApp({store,clock=Date.now,secret='synthetic-local-only',provider,quota,enableDecoy=false,locationMode='relative'}={}){
 if(process.env.WHISTLE_MODE&&process.env.WHISTLE_MODE!=='mock')throw Error('Mock only');
 store??=await Store.open();const core=new Core(store,{clock,secret,provider,quota,enableDecoy,locationMode}),auth=mockAuth(secret,clock);
 await core.seed();
 const server=createServer(async(req,res)=>{
  const trace=randomUUID();res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.setHeader('X-Content-Type-Options','nosniff');
  const reply=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data))};
  const error=(status,code)=>{if(status===429)res.setHeader('Retry-After','60');reply(status,{error:{code,retryable:status===429||status===503,message_key:'error.'+code.toLowerCase()},trace_id:trace})};
  try{
   const url=new URL(req.url,'http://localhost'),path=url.pathname.slice(3);if(!url.pathname.startsWith('/v1/'))return error(404,'NOT_FOUND');
   if(req.method==='GET'&&path==='/health')return reply(200,{data:{status:'ok',api_version:core.apiVersion,environment:'mock'}});
   const actor=auth.verify((req.headers.authorization??'').replace(/^Bearer /,''));if(!actor||!req.headers.authorization?.startsWith('Bearer '))return error(401,'AUTH_REQUIRED');
   const cursor=url.searchParams.get('cursor');if(req.url.length>2048)return error(400,'INVALID_INPUT');
   if(url.search&&(!(req.method==='GET'&&['/friends','/friends/requests','/alerts'].includes(path))||[...url.searchParams.keys()].length!==1||!cursor||cursor.length>512))return error(400,'INVALID_INPUT');
   const binary=/^\/media\/parts\/[^/]+\/content$/.test(path)&&req.method==='PUT',limit=binary?1024*1024:16384;
   let size=0,chunks=[];for await(const c of req){size+=c.length;if(size>limit){error(413,'TOO_LARGE');return}chunks.push(c)}
   if(req.method==='GET'&&size)return error(400,'INVALID_INPUT');
   let body={};if(binary){if(Number(req.headers['content-length'])!==size)return error(400,'INVALID_INPUT');body={bytes:Buffer.concat(chunks),mime:req.headers['content-type']}}else if(size){if(!req.headers['content-type']?.startsWith('application/json'))return error(400,'INVALID_INPUT');try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return error(400,'INVALID_INPUT')}}
   const r=await core.handle(actor,req.method,path,body,req.headers['idempotency-key'],{cursor,session:req.headers['x-whistle-evidence-session']});if(r.error)return error(r.status,r.error);reply(r.status,{data:r.data});
  }catch(e){error(e.status??503,e.code&&e.status?e.code:'TEMPORARILY_UNAVAILABLE')}
 });
 return {server,core,auth,store,async listen(port=0){await new Promise(resolve=>server.listen({port,host:'127.0.0.1',backlog:1024},resolve));return 'http://127.0.0.1:'+server.address().port+'/v1'},async close(){await new Promise(resolve=>server.close(resolve));await store.close()}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const app=await createApp({store:await Store.open(process.env.WHISTLE_MOCK_DB_DIR||undefined),locationMode:process.env.WHISTLE_MOCK_LOCATION_MODE??'relative'});console.log('Synthetic mock only: '+await app.listen(Number(process.env.PORT??8786)));let ticking=false;const timer=setInterval(async()=>{if(ticking)return;ticking=true;try{await app.core.tick()}catch{console.warn('mock_scheduler_failed')}finally{ticking=false}},1000);const monitor=process.env.WHISTLE_MOCK_METRICS==='1'?setInterval(()=>app.core.opsSummary().then(s=>console.log(JSON.stringify(s))).catch(()=>console.warn('mock_metrics_failed')),30000):null;process.on('SIGINT',async()=>{clearInterval(timer);if(monitor)clearInterval(monitor);await app.close();process.exit(0)});
}
