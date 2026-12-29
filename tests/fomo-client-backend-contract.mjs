import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { createClientBackendServer,createRouter,createSupabaseAdapters } from '../backend/fomo-client-api.mjs';

const ORIGIN='https://qa.fomo.example.invalid';
const A='11111111-1111-4111-8111-111111111111';
const B='22222222-2222-4222-8222-222222222222';
const TA='token-user-a-verified-12345';
const TB='token-user-b-verified-12345';
const ADDR='0x'+'a'.repeat(40);
const ADDRB='0x'+'b'.repeat(40);
const uuid=i=>String(i).padStart(8,'0')+'-0000-4000-8000-000000000001';
const sql=readFileSync(new URL('../supabase/migrations/202612290001_fomo_client_backend.sql',import.meta.url),'utf8');

function fakeAdapters(){
 const items=[],consents=[],events=[],calls=[];
 return {
  calls,items,events,
  async authenticate(token){return token===TA?{id:A}:token===TB?{id:B}:null;},
  async dataRequest({method,path,body,userId}){
   calls.push({method,path,userId,body});
   if(path.startsWith('fomo_watch_items?')&&method==='GET')return {status:200,data:items.filter(x=>x.user_id===userId)};
   if(path==='rpc/fomo_watch_add'){
    const existing=items.find(x=>x.user_id===userId&&x.chain===body.p_chain&&x.token_address===body.p_address);
    if(existing)return {status:200,data:existing};
    const obj={id:uuid(items.length+1),user_id:userId,chain:body.p_chain,token_address:body.p_address,created_at:'2026-12-29T04:00:00Z'};
    items.push(obj);return {status:200,data:obj};
   }
   if(path.startsWith('fomo_watch_items?id=eq.')&&method==='DELETE'){
    const id=path.split('id=eq.')[1].split('&')[0];const ix=items.findIndex(x=>x.id===id&&x.user_id===userId);
    if(ix>=0)items.splice(ix,1);return {status:204,data:null};
   }
   if(path.startsWith('fomo_consent_current?'))return {status:200,data:consents.filter(x=>x.user_id===userId)};
   if(path.startsWith('fomo_consent_events?'))return {status:200,data:events.filter(x=>x.user_id===userId)};
   if(path==='rpc/fomo_set_preference'){
    const p=body.p_purpose,status=!body.p_enabled?'withdrawn':p==='watchlist_monitoring'?'active':'pending_confirmation';
    let prev=consents.find(x=>x.user_id===userId&&x.purpose===p);
    if(prev)prev.status=status;else consents.push({user_id:userId,purpose:p,status});
    events.push({user_id:userId,purpose:p,action:body.p_enabled?'opt_in_requested':'consent_withdrawn',resulting_status:status});
    return {status:200,data:{purpose:p,status}};
   }
   if(path==='rpc/fomo_admin_summary')return {status:userId===B?200:403,data:userId===B?{campaignSendingEnabled:false}:null};
   return {status:404,data:null};
  }
 };
}
async function setup({enabled=true}={}){
 const adapter=fakeAdapters();
 const server=createClientBackendServer({origin:ORIGIN,enabled,...adapter,noticeVersion:'fomo-2026-12-29-v1'});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const request=async(path,{method='GET',token=TA,origin=ORIGIN,body}={})=>{
  const headers={};if(token)headers.authorization='Bearer '+token;
  if(origin)headers.origin=origin;
  if(body!==undefined)headers['content-type']='application/json';
  const res=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  const text=await res.text();
  return {status:res.status,body:text?JSON.parse(text):null,headers:res.headers};
 };
 return {adapter,server,request,close:()=>new Promise(resolve=>server.close(resolve))};
}
test('deployment switch fails closed with no credentials or database access',async()=>{
 const x=await setup({enabled:false});
 try{
  assert.equal((await x.request('/api/v1/health')).body.enrollmentEnabled,false);
  assert.equal((await x.request('/api/v1/me')).status,503);
  assert.equal(x.adapter.calls.length,0);
 }finally{await x.close();}
});
test('rejects missing/invalid bearer, foreign origins, and disabled methods',async()=>{
 const x=await setup();
 try{
  assert.equal((await x.request('/api/v1/me',{token:null})).status,401);
  assert.equal((await x.request('/api/v1/me',{token:'malformed_token_999999'})).status,401);
  assert.equal((await x.request('/api/v1/me',{origin:'https://attacker.example.invalid'})).status,403);
  assert.equal((await x.request('/api/v1/watchlist',{method:'PATCH'})).status,404);
  assert.equal((await x.request('/api/v1/campaigns/send',{method:'POST'})).status,404);
  assert.equal((await x.request('/api/v1/admin/export')).status,404);
  assert.equal(x.adapter.calls.length,0);
 }finally{await x.close();}
});
test('auth clients read only their own row-scoped watchlists',async()=>{
 const x=await setup();
 try{
  const c={chain:'base',contractAddress:ADDR};
  const r=await x.request('/api/v1/watchlist',{method:'POST',body:c});
  assert.equal(r.status,201);const id=r.body.id;
  assert.equal((await x.request('/api/v1/watchlist')).body.length,1);
  assert.equal((await x.request('/api/v1/watchlist',{token:TB})).body.length,0);
  assert.equal((await x.request('/api/v1/watchlist/'+id,{method:'DELETE',token:TB})).status,204);
  assert.equal((await x.request('/api/v1/watchlist')).body.length,1);
  assert.equal((await x.request('/api/v1/watchlist/'+id,{method:'DELETE'})).status,204);
  assert.equal((await x.request('/api/v1/watchlist')).body.length,0);
 }finally{await x.close();}
});
test('does not allow arbitrary data, wrong token identity, or client-supplied user_id',async()=>{
 const x=await setup();
 try{
  for(const body of [
   {chain:'solana',contractAddress:ADDR},
   {chain:'ethereum',contractAddress:'ETH'},
   {chain:'base',contractAddress:ADDR,user_id:B},
   {chain:'base',contractAddress:ADDR,marketingConsent:true}
  ])assert.equal((await x.request('/api/v1/watchlist',{method:'POST',body})).status,422);
  assert.equal(x.adapter.calls.length,0);
 }finally{await x.close();}
});
test('marketing and research opt-ins start PENDING_CONFIRMATION, never active',async()=>{
 const x=await setup();
 try{
  for(const purpose of ['marketing_email','product_updates']){
   const y=await x.request('/api/v1/preferences/'+purpose,{method:'PUT',body:{enabled:true,noticeVersion:'fomo-2026-12-29-v1'}});
   assert.equal(y.status,200);assert.equal(y.body.status,'pending_confirmation');
  }
  assert.equal((await x.request('/api/v1/preferences')).body.length,2);
  assert.equal((await x.request('/api/v1/consent-events')).body.length,2);
  assert.equal((await x.request('/api/v1/preferences',{token:TB})).body.length,0);
 }finally{await x.close();}
});
test('monitoring opt-in is separate and voluntary, withdraw immediately',async()=>{
 const x=await setup();
 try{
  const path='/api/v1/preferences/watchlist_monitoring';
  assert.equal((await x.request(path,{method:'PUT',body:{enabled:true,noticeVersion:'fomo-2026-12-29-v1'}})).body.status,'active');
  assert.equal((await x.request(path,{method:'PUT',body:{enabled:false,noticeVersion:'fomo-2026-12-29-v1'}})).body.status,'withdrawn');
  assert.equal(x.adapter.events.length,2);
 }finally{await x.close();}
});
test('rejects stale notices, implicit consent and undeclared additional inputs',async()=>{
 const x=await setup();
 try{
  for(const b of [
   {enabled:true,noticeVersion:'old-version'},
   {enabled:'true',noticeVersion:'fomo-2026-12-29-v1'},
   {enabled:true,noticeVersion:'fomo-2026-12-29-v1',autoEnroll:true},
   {noticeVersion:'fomo-2026-12-29-v1'},
  ])assert.equal((await x.request('/api/v1/preferences/marketing_email',{method:'PUT',body:b})).status,422);
  assert.equal(x.adapter.events.length,0);
 }finally{await x.close();}
});
test('admin aggregate endpoint is protected by DB grants and rejects client users',async()=>{
 const x=await setup();
 try{
  assert.equal((await x.request('/api/v1/admin/summary')).status,403);
  const a=await x.request('/api/v1/admin/summary',{token:TB});
  assert.equal(a.status,200);assert.equal(a.body.campaignSendingEnabled,false);
 }finally{await x.close();}
});
test('response never echoes raw database/authorization errors or secrets',async()=>{
 const server=createClientBackendServer({origin:ORIGIN,enabled:true,
  authenticate:async()=>({id:A}),dataRequest:async()=>{throw Error('private database connection / supersecret');}});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/v1/watchlist',{headers:{authorization:'Bearer '+TA}});
  assert.equal(r.status,502);assert.doesNotMatch(await r.text(),/supersecret|private database|Bearer/);
 }finally{await new Promise(r=>server.close(r));}
});
test('only publishable Supabase key accepted; never service_role',()=>{
 assert.throws(()=>createSupabaseAdapters({url:'https://project.supabase.co',publishableKey:'service_role_secret'}));
 assert.throws(()=>createSupabaseAdapters({url:'http://project.supabase.co',publishableKey:'sb_publishable_ABC123456789'}));
 assert.throws(()=>createSupabaseAdapters({url:'https://attacker.invalid',publishableKey:'sb_publishable_ABC123456789'}));
});
test('Supabase authentication is validated online, RLS uses SAME user JWT, never elevated key',async()=>{
 const calls=[],pub='sb_publishable_ABC123456789',fakeFetch=async(url,opts)=>{
  calls.push({url,method:opts.method,headers:opts.headers,body:opts.body});
  return url.endsWith('/auth/v1/user')?new Response(JSON.stringify({id:A,email_confirmed_at:'2026-12-29T04:00:00Z',is_anonymous:false}),{status:200}):
  new Response(JSON.stringify([]),{status:200});
 };
 const adapters=createSupabaseAdapters({url:'https://project.supabase.co',publishableKey:pub,fetchImpl:fakeFetch});
 assert.deepEqual(await adapters.authenticate(TA),{id:A});
 assert.equal((await adapters.dataRequest({method:'GET',path:'fomo_watch_items?select=id',body:null,token:TA})).status,200);
 assert.equal(calls.length,2);
 for(const call of calls){
  assert.equal(call.headers.apikey,pub);
  assert.equal(call.headers.Authorization,'Bearer '+TA);
  assert.ok(!JSON.stringify(call).includes('service_role'));
 }
});
test('real Supabase auth adapter rejects unconfirmed and anonymous accounts',async()=>{
 const pub='sb_publishable_ABC123456789';
 for(const user of [{id:A,email_confirmed_at:null,is_anonymous:false},{id:A,email_confirmed_at:'2026-12-29T04:00:00Z',is_anonymous:true}]){
  const adapter=createSupabaseAdapters({url:'https://project.supabase.co',publishableKey:pub,
   fetchImpl:async()=>new Response(JSON.stringify(user),{status:200})});
  assert.equal(await adapter.authenticate(TA),null);
 }
});
test('SQL guards are RLS/auth.uid, pseudonymous admin MFA, no direct ledger write, no campaign routes',()=>{
 for(const t of ['fomo_watch_items','fomo_consent_current','fomo_consent_events','fomo_admin_grants'])
  assert.match(sql,new RegExp('alter table public\\.'+t+' enable row level security'));
 assert.match(sql,/grant select on public\.fomo_consent_events to authenticated/);
 assert.doesNotMatch(sql,/grant (insert|update|delete) on public\.fomo_consent_events to authenticated/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/auth\.jwt\(\)->>'aal'.*'aal2'/);
 assert.match(sql,/is distinct from 'fomo-2026-12-29-v1'/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/pending_confirmation/);
 assert.match(sql,/purpose='watchlist_monitoring' and c\.status='active'/);
 assert.match(sql,/campaignSendingEnabled',false/);
});
