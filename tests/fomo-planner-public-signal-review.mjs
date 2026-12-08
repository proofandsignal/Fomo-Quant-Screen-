import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {normalizeReport,normalizeList}=require('../fomo-public-signal-review.js');
const html=fs.readFileSync('index.html','utf8');
const ui=fs.readFileSync('fomo-public-signal-review.js','utf8');
const now=Date.UTC(2026,11,8,7,30,0);
const address='0x6982508145454ce325ddbe47a25d4ec3d2311933';
const make=(addr=address,symbol='PEPE')=>{
 const ts=new Date(now-30000).toISOString();
 return {
  evidence:{capturedAt:ts,asset:{chain:'ethereum',address:addr,symbol},
   sourceEvidence:{CoinGecko:{status:'PASS',providerAt:new Date(now-120000).toISOString()},
    DEXScreener:{status:'PASS',pool:{chain:'ethereum',contract:addr,pair:'0x1234567890123456789012345678901234567890',
     receivedAt:ts}}},crossSource:{status:'PASS'}},
  publicSignal:{schema:'proofandsignal.fomo.public-market-watch.v1',
   classification:'WATCH',token:{chain:'ethereum',address:addr},
   reasonCodes:['PUBLIC_UPWARD_ACTIVITY'],metrics:{priceUsd:.000003,liquidityUsd:200000,volume24hUsd:80000},
   policy:{fomoInstrumentVerified:false,fomoSignalVerified:false,paperEligible:false,
    tradeAuthorized:false,verifiedNetProfit:null}}
 };
};
test('original Planner embeds evidence review without replacing tabs or moving PAPER',()=>{
 for(const marker of ['id="positionPlannerPanel"','id="fomoTradePanel"',
  'id="fomoPublicSignalPanel"','id="fomoPublicReportInput"','id="fomoPublicMatchSelected"',
  'src="fomo-public-signal-review.js"','id="v-results"'])
  assert.ok(html.includes(marker),marker);
 assert.ok(html.indexOf('id="positionPlannerPanel"')<html.indexOf('id="fomoPublicSignalPanel"'));
});
test('one valid public report still never becomes FOMO authorization',()=>{
 const x=normalizeReport(make(),now);
 assert.equal(x.classification,'WATCH');assert.equal(x.symbol,'PEPE');
 assert.equal(x.fomoTradeEligible,false);assert.equal(x.paperEligible,false);
 assert.equal(x.verifiedNet,null);assert.equal(x.independentSourceVerified,false);
});
test('two distinct contract tokens can be listed but are not automatically verified FOMO instruments',()=>{
 const a=make(),b=make('0x1234567890123456789012345678901234567890','PEPE');
 const r=normalizeList({reports:[a,b]},now);
 assert.equal(r.length,2);
 assert.notEqual(r[0].key,r[1].key);
 assert.ok(r.every(x=>x.fomoTradeEligible===false));
});
test('identical chain and contract de-duplicate without symbol-based conflation',()=>{
 const a=make(),b=make();b.evidence.asset.symbol='PEPE2';
 const r=normalizeList([a,b],now);
 assert.equal(r.length,1);
});
test('stale or future reports always downgrade WATCH to VERIFY',()=>{
 const a=make();a.evidence.capturedAt=new Date(now-600000).toISOString();
 assert.equal(normalizeReport(a,now).classification,'VERIFY');
 const b=make();b.evidence.capturedAt=new Date(now+72000).toISOString();
 assert.equal(normalizeReport(b,now).classification,'VERIFY');
});
test('wrong pool contract, source status or unverified trade gates rejected',()=>{
 const a=make();a.evidence.sourceEvidence.DEXScreener.pool.contract=
   '0x0000000000000000000000000000000000000001';
 assert.throws(()=>normalizeReport(a,now),/CONTRACT_OR_PROVIDER/);
 const b=make();b.evidence.sourceEvidence.CoinGecko.status='VERIFY';
 assert.throws(()=>normalizeReport(b,now),/CONTRACT_OR_PROVIDER/);
 const c=make();c.publicSignal.policy.tradeAuthorized=true;
 assert.throws(()=>normalizeReport(c,now),/TRADING_LOCKS/);
 const d=make();d.publicSignal.policy.verifiedNetProfit=1;
 assert.throws(()=>normalizeReport(d,now),/TRADING_LOCKS/);
});
test('malformed token address and invalid metrics rejected',()=>{
 const a=make('BAD_VALUE');
 assert.throws(()=>normalizeReport(a,now),/CONTRACT_OR_PROVIDER/);
 const b=make();b.publicSignal.metrics.liquidityUsd=NaN;
 assert.throws(()=>normalizeReport(b,now),/INVALID_PUBLIC_SIGNAL_METRICS/);
});
test('import cap enforces strict bounded dataset',()=>{
 assert.throws(()=>normalizeList({reports:Array.from({length:21},()=>make())},now),/IMPORT_REPORT_LIMIT/);
});
test('client viewer does not fetch providers or access PAPER/positions/secrets',()=>{
 assert.doesNotMatch(ui,/\bfetch\s*\(|XMLHttpRequest|WebSocket|localStorage|indexedDB|Paper\.open|placeOrder|\bPOST\b/i);
 assert.ok(ui.includes('textContent')&&ui.includes('replaceChildren'));
});
