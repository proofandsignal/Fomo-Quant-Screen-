import test from 'node:test';
import assert from 'node:assert/strict';
import {asset,normalizeCG,normalizeDEX,compare,collect} from '../scripts/fomo-api-readonly-evidence.mjs';
const now=Date.UTC(2026,11,8,7,0,0);
const cg={pepe:{usd:0.000003,last_updated_at:Math.floor(now/1000)-120}};
const pool={chainId:'ethereum',dexId:'uniswap',pairAddress:'0x9999999999999999999999999999999999999999',
  baseToken:{address:asset.address,symbol:'PEPE'},priceUsd:'0.0000031',liquidity:{usd:25000},volume:{h24:12000}};
test('CoinGecko rejects stale/malformed price',()=>{
  assert.equal(normalizeCG(cg,now).status,'PASS');
  assert.equal(normalizeCG({pepe:{usd:3}},now).status,'VERIFY');
  assert.equal(normalizeCG({pepe:{usd:3,last_updated_at:0}},now).status,'VERIFY');
});
test('DEX requires exact chain and contract, not ticker',()=>{
  assert.equal(normalizeDEX([pool],now).status,'PASS');
  assert.equal(normalizeDEX([{...pool,chainId:'bsc'}],now).status,'VERIFY');
  assert.equal(normalizeDEX([{...pool,baseToken:{address:'0x1111111111111111111111111111111111111111',symbol:'PEPE'}}],now).status,'VERIFY');
});
test('Cross source discrepancy and missing feed fail closed',()=>{
  const a=normalizeCG(cg,now),b=normalizeDEX([pool],now);
  assert.equal(compare(a,b).status,'PASS');
  assert.equal(compare(a,normalizeDEX([{...pool,priceUsd:'0.000006'}],now)).status,'REVIEW');
  assert.equal(compare(a,normalizeDEX([],now)).status,'VERIFY');
});
test('Only two GETs and FOMO trade eligibility stays unknown',async()=>{
  const calls=[];
  const fetcher=async(url,params)=>{calls.push(url);assert.equal(params.method,'GET');
    return {ok:true,status:200,text:async()=>JSON.stringify(url.includes('coingecko')?cg:[pool])};
  };
  const out=await collect(fetcher,now);
  assert.equal(calls.length,2);
  assert.equal(out.gates.externalContext,'PASS');
  assert.equal(out.FOMO.tradeable,'UNKNOWN');
  assert.equal(out.gates.verifiedFOMOSignal,false);
  assert.equal(out.gates.allowedToTrade,false);
  assert.equal(out.gates.verifiedNetProfit,null);
});
