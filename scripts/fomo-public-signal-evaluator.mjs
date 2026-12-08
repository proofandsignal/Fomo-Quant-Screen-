/**
 * FOMO Quant Screen public-market activity evaluator (non-trading).
 * One curated, contract-identified token. External context ONLY; no FOMO market
 * listing/availability, account permissions, trade signals or net profit.
 *
 * Heuristic thresholds are RESEARCH CONFIGURATION, not calibrated alpha.
 */
import {collect, asset} from './fomo-api-readonly-evidence.mjs';
import {pathToFileURL} from 'node:url';
const RULES = Object.freeze({
  maxReportAgeMs: 5 * 60 * 1000, maxProviderAgeMs: 30 * 60 * 1000,
  minimumLiquidityUsd: 100000, minimum24hVolumeUsd: 50000,
  minimum1hTrades: 20, movement1hPct: 5, extreme1hPct: 40,
  buyDominanceRatio: 0.55
});
function n(v) {
  if(v===undefined || v===null || v==='')return null;
  const x=Number(v);
  return Number.isFinite(x) ? x : null;
}
function result(status, reasons, evidence, metrics=null) {
  return {
    schema: 'proofandsignal.fomo.public-market-watch.v1',
    product:'FOMO Quant Screen',
    classification: status,
    reasonCodes: reasons,
    metrics,
    evidenceAt: evidence?.capturedAt || null,
    token: asset,
    policy: {
      evidenceType:'EXTERNAL_PUBLIC_MARKET_CONTEXT_ONLY',
      fomoInstrumentVerified:false,
      fomoPriceVerified:false,
      fomoSignalVerified:false,
      paperEligible:false,
      tradeAuthorized:false,
      verifiedNetProfit:null,
      rules:'UNVALIDATED_RESEARCH_HEURISTICS',
      sourceTermsReview:'PENDING',
    },
    limits:RULES,
  };
}
export function evaluatePublicSignal(evidence, now=Date.now()) {
  const unknown=why=>result('VERIFY',Array.isArray(why)?why:[why],evidence);
  if(!evidence || evidence?.asset?.chain!==asset.chain ||
      evidence?.asset?.address?.toLowerCase()!==asset.address ||
      evidence?.sourceEvidence?.CoinGecko?.status!=='PASS' ||
      evidence?.sourceEvidence?.DEXScreener?.status!=='PASS')
    return unknown('SOURCE_OR_TOKEN_UNVERIFIED');
  const at=Date.parse(evidence.capturedAt),cgAt=Date.parse(evidence.sourceEvidence.CoinGecko.providerAt),
        dxAt=Date.parse(evidence.sourceEvidence.DEXScreener.pool?.receivedAt);
  if(!Number.isFinite(at)||!Number.isFinite(cgAt)||!Number.isFinite(dxAt) ||
    at>now+60000||now-at>RULES.maxReportAgeMs||
    cgAt>now+60000||now-cgAt>RULES.maxProviderAgeMs||
    dxAt>now+60000||now-dxAt>RULES.maxReportAgeMs)
    return unknown('DATA_STALE_OR_FUTURE');
  const cross=evidence.crossSource, p=evidence.sourceEvidence.DEXScreener.pool;
  if(!p||p.chain!==asset.chain||p.contract?.toLowerCase()!==asset.address||
     typeof p.pair!=='string'||p.pair.length<10)
    return unknown('POOL_IDENTITY_UNVERIFIED');
  const liq=n(p.liquidityUsd),vol=n(p.volume24hUsd),
        change=n(p.priceChangeH1Pct),change24=n(p.priceChangeH24Pct),
        buys=n(p.transactionsH1Buys),sells=n(p.transactionsH1Sells),
        cg=n(evidence.sourceEvidence.CoinGecko.priceUsd),dex=n(p.priceUsd);
  if(!liq||liq<=0||!vol||vol<=0||change===null||change24===null||
     buys===null||sells===null||buys<0||sells<0||
     !Number.isSafeInteger(buys)||!Number.isSafeInteger(sells)||
     !cg||cg<=0||!dex||dex<=0)
    return unknown('REQUIRED_MARKET_METRIC_MISSING');
  if(!cross || !['PASS','REVIEW'].includes(cross.status) ||
     n(cross.differencePct)===null)
    return unknown('CROSS_SOURCE_VERIFICATION_MISSING');
  const trades=buys+sells, buyRatio=trades>0?buys/trades:null;
  const metrics={priceUsd:dex,coingeckoPriceUsd:cg,priceDifferencePct:cross.differencePct,
    liquidityUsd:liq,volume24hUsd:vol,change1hPct:change,change24hPct:change24,
    transactions1h:trades,buys1h:buys,sells1h:sells,buyRatio:buyRatio===null?null:Number(buyRatio.toFixed(3)),
    dexPool:p.pair,dexId:p.dex,
    quoteTimestampType:'DEX_RETRIEVAL_ONLY_NOT_PROVIDER_TIME'};
  if(cross.status!=='PASS')
    return result('REVIEW',['CROSS_SOURCE_DIVERGENCE'],evidence,metrics);
  if(liq<RULES.minimumLiquidityUsd)
    return result('REVIEW',['LIQUIDITY_BELOW_RESEARCH_FLOOR'],evidence,metrics);
  if(Math.abs(change)>RULES.extreme1hPct)
    return result('REVIEW',['EXTREME_1H_MOVE_MANIPULATION_RISK'],evidence,metrics);
  if(trades<RULES.minimum1hTrades||vol<RULES.minimum24hVolumeUsd)
    return result('OBSERVE',['INSUFFICIENT_ACTIVITY_FOR_WATCH'],evidence,metrics);
  if(change>=RULES.movement1hPct && buyRatio>=RULES.buyDominanceRatio)
    return result('WATCH',['PUBLIC_UPWARD_ACTIVITY'],evidence,metrics);
  if(change<=-RULES.movement1hPct)
    return result('RISK_WATCH',['PUBLIC_DOWNSIDE_MOVE'],evidence,metrics);
  if(change>=RULES.movement1hPct && buyRatio<RULES.buyDominanceRatio)
    return result('REVIEW',['UP_MOVE_WITH_SELL_DOMINANCE'],evidence,metrics);
  return result('OBSERVE',['NO_PUBLIC_ACTIVITY_TRIGGER'],evidence,metrics);
}
export async function collectAndEvaluate(fetcher=fetch,now=Date.now()) {
  const evidence=await collect(fetcher,now);
  return {evidence,publicSignal:evaluatePublicSignal(evidence,now)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await collectAndEvaluate(),null,2));
