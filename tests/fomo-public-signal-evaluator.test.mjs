import test from 'node:test';
import assert from 'node:assert/strict';
import {asset} from '../scripts/fomo-api-readonly-evidence.mjs';
import {evaluatePublicSignal,collectAndEvaluate} from '../scripts/fomo-public-signal-evaluator.mjs';
const now=Date.UTC(2026,11,8,7,0,0);
function make(change=6,buys=80,sells=20,liquidityUsd=500000,volume24hUsd=200000) {
  return {
    capturedAt:new Date(now-30000).toISOString(),
    asset:{...asset},
    sourceEvidence:{
      CoinGecko:{status:'PASS',priceUsd:0.000003,providerAt:new Date(now-120000).toISOString()},
      DEXScreener:{status:'PASS',pool:{
        chain:asset.chain,contract:asset.address,pair:'0x1234567890123456789012345678901234567890',
        dex:'uniswap',priceUsd:0.00000305,liquidityUsd,volume24hUsd,
        priceChangeH1Pct:change,priceChangeH24Pct:10,
        transactionsH1Buys:buys,transactionsH1Sells:sells,
        receivedAt:new Date(now-30000).toISOString()
      }}
    },crossSource:{status:'PASS',differencePct:1.6667}
  };
}
test('Public upward activity watch never grants FOMO trade eligibility',()=>{
 const s=evaluatePublicSignal(make(),now);
 assert.equal(s.classification,'WATCH');
 assert.deepEqual(s.reasonCodes,['PUBLIC_UPWARD_ACTIVITY']);
 assert.equal(s.policy.fomoInstrumentVerified,false);
 assert.equal(s.policy.paperEligible,false);
 assert.equal(s.policy.tradeAuthorized,false);
 assert.equal(s.policy.verifiedNetProfit,null);
 assert.equal(s.metrics.transactions1h,100);
});
test('Downside is risk watch, not a short recommendation',()=>{
 const s=evaluatePublicSignal(make(-8,20,80),now);
 assert.equal(s.classification,'RISK_WATCH');
 assert.equal(s.policy.tradeAuthorized,false);
});
test('Low liquidity or extreme move requires review',()=>{
 assert.equal(evaluatePublicSignal(make(6,80,20,99999),now).classification,'REVIEW');
 assert.equal(evaluatePublicSignal(make(50),now).classification,'REVIEW');
});
test('Stale, unknown token or missing data fail closed',()=>{
 const stale=make();stale.capturedAt=new Date(now-400000).toISOString();
 assert.equal(evaluatePublicSignal(stale,now).classification,'VERIFY');
 const bad=make();bad.asset.address='0x0000000000000000000000000000000000000000';
 assert.equal(evaluatePublicSignal(bad,now).classification,'VERIFY');
 const nulls=make();nulls.sourceEvidence.DEXScreener.pool.transactionsH1Buys=null;
 assert.equal(evaluatePublicSignal(nulls,now).classification,'VERIFY');
});
test('Cross-source divergence requires review, never watch',()=>{
 const e=make();e.crossSource.status='REVIEW';e.crossSource.differencePct=28;
 assert.equal(evaluatePublicSignal(e,now).classification,'REVIEW');
});
test('Quiet or conflicting activity not promoted to WATCH',()=>{
 assert.equal(evaluatePublicSignal(make(1,60,40),now).classification,'OBSERVE');
 assert.equal(evaluatePublicSignal(make(6,10,90),now).classification,'REVIEW');
 assert.equal(evaluatePublicSignal(make(6,8,2,500000,1000),now).classification,'OBSERVE');
});
test('Two HTTP GETs can build a timestamped public signal report',async()=>{
 const observed=[];
 const cg={pepe:{usd:0.000003,last_updated_at:Math.floor(now/1000)-60}};
 const dex=[{chainId:asset.chain,baseToken:{address:asset.address},pairAddress:'0x1234567890123456789012345678901234567890',
   dexId:'uniswap',priceUsd:'0.00000305',liquidity:{usd:500000},
   volume:{h24:200000},txns:{h1:{buys:80,sells:20}},priceChange:{h1:6,h24:10}}];
 const fetcher=async(url,params)=> {
   observed.push(url);assert.equal(params.method,'GET');assert.equal(params.redirect,'error');
   return {ok:true,status:200,text:async()=>JSON.stringify(url.includes('coingecko')?cg:dex)};
 };
 const out=await collectAndEvaluate(fetcher,now);
 assert.equal(observed.length,2);
 assert.equal(out.publicSignal.classification,'WATCH');
 assert.equal(out.publicSignal.policy.fomoSignalVerified,false);
 assert.equal(out.publicSignal.policy.tradeAuthorized,false);
 assert.equal(out.publicSignal.metrics.change1hPct,6);
});
