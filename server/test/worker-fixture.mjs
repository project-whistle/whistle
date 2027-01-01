// CI-only synthetic transport; never a deployment entrypoint.
import {createMockFetchHandler} from '../src/fetch-adapter.mjs';
import {mockAuth} from '../src/auth.mjs';
const auth=mockAuth('worker-fixture-only',()=>Date.parse('2026-12-30T20:00:00Z'));
const fetch=createMockFetchHandler({auth,core:{async handle(actor,method,path,body){
 if(path==='/me')return {status:200,data:{actor}};
 if(path==='/events'&&method==='POST')return {status:201,data:{synthetic:body.synthetic}};
 if(path==='/fail')throw Error('private-fixture-detail');
 return {status:404,error:'NOT_FOUND'};
}}});
export default {fetch};
