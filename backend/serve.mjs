/**
 * FOMO CLIENT-001 — localhost-only runner for integration QA.
 * No cloud service created, no public exposure. Release requires signed G1/G3.
 */
import { createClientBackendServer,createSupabaseAdapters } from './fomo-client-api.mjs';
function required(name){const v=process.env[name];if(!v)throw Error('Missing required backend configuration: '+name);return v;}
if(process.env.FOMO_BACKEND_BIND!=='127.0.0.1')throw Error('Backend is restricted to localhost pending hosted-origin Security G1b');
const adapters=createSupabaseAdapters({
 url:required('SUPABASE_PROJECT_URL'),
 publishableKey:required('SUPABASE_PUBLISHABLE_KEY')
});
const enabled=process.env.FOMO_CLIENT_DATA_ENABLED==='true';
const origin=required('FOMO_WEB_ORIGIN');
const server=createClientBackendServer({origin,enabled,...adapters,
 noticeVersion:'fomo-2026-12-29-v1'});
const port=Number(process.env.PORT||38781);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local QA port');
server.listen(port,'127.0.0.1',()=>console.log('FOMO CLIENT-001 localhost API ready; enrollment '+(enabled?'ENABLED — isolated QA ONLY':'LOCKED')));
