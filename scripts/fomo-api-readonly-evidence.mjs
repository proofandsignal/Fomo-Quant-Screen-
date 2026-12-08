// FOMO-specific external market CONTEXT probe. Never access fomo.family private APIs.
// Two public keyless GETs, no credentials/wallet/orders/trades; NOT a FOMO signal.
import {pathToFileURL} from 'node:url';
export const asset={id:'pepe',symbol:'PEPE',chain:'ethereum',address:'0x6982508145454ce325ddbe47a25d4ec3d2311933'};
const urls={
  cg:'https://api.coingecko.com/api/v3/simple/price?ids=pepe&vs_currencies=usd&include_last_updated_at=true',
  dex:'https://api.dexscreener.com/token-pairs/v1/ethereum/0x6982508145454ce325ddbe47a25d4ec3d2311933'
};
function validSigned(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=-100&&n<=100000?n:null;}
function validCount(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isSafeInteger(n)&&n>=0?n:null;}
function pos(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)&&n>0?n:null;}
export function normalizeCG(raw,now){
  const c=raw?.pepe,price=pos(c?.usd),ts=Number(c?.last_updated_at);
  if(!price||!Number.isSafeInteger(ts)||ts>now/1000+60||now/1000-ts>1800)
    return {status:'VERIFY',priceUsd:null,reason:'Price/time missing or stale'};
  return {status:'PASS',priceUsd:price,providerAt:new Date(ts*1000).toISOString()};
}
export function normalizeDEX(raw,now){
  if(!Array.isArray(raw))return {status:'VERIFY',pool:null,reason:'Invalid JSON array'};
  const matches=raw.filter(p=>p?.chainId===asset.chain&&p?.baseToken?.address?.toLowerCase()===asset.address.toLowerCase()&&
    pos(p?.priceUsd)&&pos(p?.liquidity?.usd)&&typeof p.pairAddress==='string');
  matches.sort((a,b)=>Number(b.liquidity.usd)-Number(a.liquidity.usd));
  if(!matches.length)return {status:'VERIFY',pool:null,reason:'No pool matching exact chain+contract'};
  const p=matches[0];
  return {status:'PASS',pool:{chain:p.chainId,contract:asset.address,pair:p.pairAddress,dex:p.dexId,
    priceUsd:pos(p.priceUsd),liquidityUsd:pos(p.liquidity.usd),volume24hUsd:pos(p.volume?.h24),
    priceChangeH1Pct:validSigned(p.priceChange?.h1),
    priceChangeH24Pct:validSigned(p.priceChange?.h24),
    transactionsH1Buys:validCount(p.txns?.h1?.buys),
    transactionsH1Sells:validCount(p.txns?.h1?.sells),
    receivedAt:new Date(now).toISOString(),timestampType:'RETRIEVAL_ONLY'}};
}
export function compare(cg,dex){
  if(cg.status!=='PASS'||dex.status!=='PASS')return {status:'VERIFY',differencePct:null};
  const diff=Math.abs(cg.priceUsd-dex.pool.priceUsd)/cg.priceUsd*100;
  return {status:diff<=10?'PASS':'REVIEW',differencePct:Number(diff.toFixed(3))};
}
async function get(url,fetcher){
  const parsed=new URL(url);
  if(parsed.protocol!=='https:'||!['api.coingecko.com','api.dexscreener.com'].includes(parsed.hostname))throw Error('Blocked hostname');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
  try{
    const response=await fetcher(url,{method:'GET',redirect:'error',signal:controller.signal,headers:{Accept:'application/json'}});
    if(!response.ok)return {status:'VERIFY',http:response.status,reason:'HTTP '+response.status};
    const body=await response.text();
    if(body.length>750000)return {status:'VERIFY',http:response.status,reason:'Response too large'};
    return {status:'PASS',http:response.status,data:JSON.parse(body)};
  }catch(e){return {status:'VERIFY',http:null,reason:String(e.message||e).slice(0,120)}}
  finally{clearTimeout(timer);}
}
export async function collect(fetcher=fetch,now=Date.now()){
  const cgWire=await get(urls.cg,fetcher),dexWire=await get(urls.dex,fetcher);
  const cg=cgWire.status==='PASS'?normalizeCG(cgWire.data,now):{status:'VERIFY',reason:cgWire.reason,priceUsd:null};
  const dex=dexWire.status==='PASS'?normalizeDEX(dexWire.data,now):{status:'VERIFY',reason:dexWire.reason,pool:null};
  const cross=compare(cg,dex);
  return {product:'FOMO Quant Screen',capturedAt:new Date(now).toISOString(),asset,
    sourceEvidence:{CoinGecko:{endpoint:urls.cg,http:cgWire.http,...cg},
                    DEXScreener:{endpoint:urls.dex,http:dexWire.http,...dex}},
    crossSource:cross,
    FOMO:{officialApi:'NOT_VERIFIED',listed:'UNKNOWN',tradeable:'UNKNOWN',source:'NONE'},
    gates:{externalContext:cross.status==='PASS'?'PASS':'VERIFY',
      verifiedFOMOSignal:false,paperEligible:false,allowedToTrade:false,verifiedNetProfit:null,
      commercialization:'HOLD'},
    limitations:'External pool quote does not imply FOMO market listing, FOMO price, execution depth or realized returns',
    security:'TWO_ALLOWLISTED_GETS_NO_CREDENTIALS_NO_WALLET_NO_ORDERS'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await collect();
  console.log(JSON.stringify(result,null,2));
  if(result.gates.externalContext!=='PASS')process.exitCode=2;
}
