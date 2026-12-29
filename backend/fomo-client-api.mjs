/**
 * FOMO CLIENT-001 — protected API contract (NOT DEPLOYED).
 * Supabase Auth validates bearer access tokens via GET /auth/v1/user.
 * Supabase PostgREST receives the original *user* JWT so PostgreSQL RLS applies.
 * This module NEVER accepts a service_role or secret API key.
 */
import { createServer } from 'node:http';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ADDRESS=/^0x[0-9a-f]{40}$/;
const PURPOSES=new Set(['product_updates','marketing_email','watchlist_monitoring']);
const MAX_BODY_BYTES=4096;
function fail(status,code){return {status,body:{error:code}};}
function reply(res,status,body,origin=null){
 const h={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private, max-age=0',
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
  'Cross-Origin-Resource-Policy':'same-site','Vary':'Origin'};
 if(origin)h['Access-Control-Allow-Origin']=origin;
 res.writeHead(status,h);res.end(status===204?'':JSON.stringify(body??{}));
}
function bearer(value){
 if(typeof value!=='string'||value.length>9000)return null;
 const match=/^Bearer ([A-Za-z0-9_.-]{16,8192})$/.exec(value);
 return match?match[1]:null;
}
async function jsonBody(req){
 if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw Error('bad_json');
 let parts=[],n=0;
 for await(const p of req){n+=p.length;if(n>MAX_BODY_BYTES)throw Error('too_large');parts.push(p);}
 let obj;try{obj=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw Error('bad_json');}
 if(obj===null||typeof obj!=='object'||Array.isArray(obj))throw Error('bad_json');
 return obj;
}
function exactKeys(obj,allowed){
 return Object.keys(obj).length===allowed.length&&allowed.every(k=>Object.hasOwn(obj,k));
}
function headersFor(origin,req){
 const raw=req.headers.origin;
 if(raw!==undefined&&raw!==origin)return {ok:false,allow:null};
 return {ok:true,allow:raw===origin?origin:null};
}
/** createRouter is injectable ONLY for isolated test execution; never exposed as an authentication bypass route. */
export function createRouter({origin,enabled=false,authenticate,dataRequest,noticeVersion='fomo-2026-12-29-v1'}={}){
 if(typeof origin!=='string'||!/^https:\/\/[^/]+$/i.test(origin))throw Error('HTTPS frontend origin required');
 if(typeof authenticate!=='function'||typeof dataRequest!=='function')throw Error('Auth and DB adapters required');
 return async function handler(req,res){
  const access=headersFor(origin,req);if(!access.ok){reply(res,403,{error:'origin_denied'});return;}
  if(req.method==='OPTIONS'){
   if(!access.allow){reply(res,403,{error:'origin_required'});return;}
   res.writeHead(204,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'300','Vary':'Origin'});
   res.end();return;
  }
  let url;try{url=new URL(req.url,'http://local.invalid');}catch{reply(res,400,{error:'bad_path'},access.allow);return;}
  if(url.pathname==='/api/v1/health'&&req.method==='GET'){
   reply(res,200,{service:'fomo-client-backend',enrollmentEnabled:Boolean(enabled),campaignSendingEnabled:false},access.allow);return;
  }
  if(!url.pathname.startsWith('/api/v1/')||!['GET','POST','DELETE','PUT'].includes(req.method)){
   reply(res,404,{error:'not_found'},access.allow);return;
  }
  // Release switch is fail-closed. No API data access or enrollment before deployment approval.
  if(!enabled){reply(res,503,{error:'client_backend_locked'},access.allow);return;}
  const token=bearer(req.headers.authorization);
  if(!token){reply(res,401,{error:'authentication_required'},access.allow);return;}
  let user;
  try{user=await authenticate(token);}catch{reply(res,503,{error:'auth_unavailable'},access.allow);return;}
  if(!user||typeof user.id!=='string'||!UUID.test(user.id)){
   reply(res,401,{error:'invalid_session'},access.allow);return;
  }
  const userId=user.id;
  const call=async(method,path,body)=>{
   try{return await dataRequest({method,path,body,token,userId});}
   catch{return {status:503,data:null};}
  };
  let result;
  if(url.pathname==='/api/v1/me'&&req.method==='GET'){
   reply(res,200,{userId,marketingSendEnabled:false},access.allow);return;
  }
  if(url.pathname==='/api/v1/watchlist'&&req.method==='GET'){
   result=await call('GET','fomo_watch_items?select=id,chain,token_address,created_at&user_id=eq.'+userId+'&order=created_at.desc',null);
  }else if(url.pathname==='/api/v1/watchlist'&&req.method==='POST'){
   let b;try{b=await jsonBody(req);}catch(e){reply(res,e.message==='too_large'?413:400,{error:'invalid_body'},access.allow);return;}
   if(!exactKeys(b,['chain','contractAddress'])||!['ethereum','base'].includes(b.chain)||typeof b.contractAddress!=='string'||!ADDRESS.test(b.contractAddress.toLowerCase())){
    reply(res,422,{error:'invalid_token_identity'},access.allow);return;
   }
   result=await call('POST','rpc/fomo_watch_add',{p_chain:b.chain,p_address:b.contractAddress.toLowerCase()});
  }else if(url.pathname.startsWith('/api/v1/watchlist/')&&req.method==='DELETE'){
   const id=url.pathname.slice('/api/v1/watchlist/'.length);
   if(!UUID.test(id)){reply(res,422,{error:'invalid_watch_id'},access.allow);return;}
   result=await call('DELETE','fomo_watch_items?id=eq.'+id+'&user_id=eq.'+userId,null);
   if(result.status>=200&&result.status<300){reply(res,204,null,access.allow);return;}
  }else if(url.pathname==='/api/v1/preferences'&&req.method==='GET'){
   result=await call('GET','fomo_consent_current?select=purpose,status,notice_version,updated_at&user_id=eq.'+userId,null);
  }else if(url.pathname==='/api/v1/consent-events'&&req.method==='GET'){
   result=await call('GET','fomo_consent_events?select=event_id,purpose,action,resulting_status,notice_version,recorded_at&user_id=eq.'+userId+'&order=recorded_at.desc&limit=100',null);
  }else if(url.pathname.startsWith('/api/v1/preferences/')&&req.method==='PUT'){
   const purpose=url.pathname.slice('/api/v1/preferences/'.length);
   if(!PURPOSES.has(purpose)){reply(res,404,{error:'invalid_purpose'},access.allow);return;}
   let b;try{b=await jsonBody(req);}catch(e){reply(res,e.message==='too_large'?413:400,{error:'invalid_body'},access.allow);return;}
   if(!exactKeys(b,['enabled','noticeVersion'])||typeof b.enabled!=='boolean'||b.noticeVersion!==noticeVersion){
    reply(res,422,{error:'explicit_permission_and_current_notice_required'},access.allow);return;
   }
   result=await call('POST','rpc/fomo_set_preference',{p_purpose:purpose,p_enabled:b.enabled,p_notice_version:noticeVersion});
  }else if(url.pathname==='/api/v1/admin/summary'&&req.method==='GET'){
   result=await call('POST','rpc/fomo_admin_summary',{});
  }else{reply(res,404,{error:'not_found'},access.allow);return;}
  // Never echo raw DB errors, keys, JWTs or customer records in upstream failure messages.
  if(!Number.isInteger(result?.status)||result.status<200||result.status>=300){
   const code=result?.status===401?401:result?.status===403?403:result?.status===422?422:502;
   reply(res,code,{error:code===403?'not_authorized':code===401?'invalid_session':'upstream_rejected'},access.allow);return;
  }
  reply(res,req.method==='POST'&&url.pathname==='/api/v1/watchlist'?201:200,result.data??{},access.allow);
 };
}

export function createSupabaseAdapters({url,publishableKey,fetchImpl=fetch}={}){
 if(typeof url!=='string'||!/^https:\/\/[a-z0-9.-]+\.supabase\.co$/i.test(url))
   throw Error('A verified HTTPS Supabase project URL is required');
 if(typeof publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(publishableKey))
   throw Error('Only a Supabase publishable key is allowed (never service_role)');
 const base=url.replace(/\/$/,'');
 const authHeaders=token=>({'apikey':publishableKey,'Authorization':'Bearer '+token,'Accept':'application/json'});
 return {
  async authenticate(token){
   const resp=await fetchImpl(base+'/auth/v1/user',{method:'GET',headers:authHeaders(token),
    signal:AbortSignal.timeout(6000),redirect:'error'});
   if(resp.status===401||resp.status===403)return null;
   if(!resp.ok)throw Error('auth unavailable');
   const user=await resp.json();return UUID.test(user?.id||'')&&!!user.email_confirmed_at&&!user.is_anonymous?{id:user.id}:null;
  },
  async dataRequest({method,path,body,token}){
   if(path.startsWith('/')||path.includes('://')||path.includes('..'))throw Error('invalid data request path');
   const headers={...authHeaders(token)};
   if(body!==null)headers['Content-Type']='application/json';
   if(method==='DELETE')headers['Prefer']='return=minimal';
   const resp=await fetchImpl(base+'/rest/v1/'+path,{method,headers,
    body:body===null?undefined:JSON.stringify(body),signal:AbortSignal.timeout(7000),redirect:'error'});
   const raw=await resp.text();
   let data=null;
   if(resp.ok && raw.length){try{data=JSON.parse(raw);}catch{throw Error('invalid upstream response');}}
   return {status:resp.status,data};
  }
 };
}
export function createClientBackendServer(options){return createServer(createRouter(options));}
