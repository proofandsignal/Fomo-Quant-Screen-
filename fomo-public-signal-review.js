/* FOMO Public Signal → Original Planner: LOCAL READ-ONLY JSON REVIEW.
   Reports are untrusted imported evidence, never verified FOMO trades. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root){root.FomoPublicSignalReview=api;api.mount(root);}
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const MAX_REPORTS=20,MAX_FILE_BYTES=250000,MAX_AGE_MS=300000,CG_AGE_MS=1800000;
 const chains=new Set(['ethereum','base','bsc','solana']);
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
 function contractOk(chain,address){
  if(!chains.has(chain)||typeof address!=='string')return false;
  return chain==='solana'?/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address):
   /^0x[0-9a-fA-F]{40}$/.test(address);
 }
 function normalizeReport(report,now=Date.now()){
  if(!report||typeof report!=='object'||Array.isArray(report))throw Error('INVALID_REPORT');
  const ev=report.evidence,s=report.publicSignal,a=ev&&ev.asset,p=ev?.sourceEvidence?.DEXScreener?.pool;
  if(s?.schema!=='proofandsignal.fomo.public-market-watch.v1'||
     !a||!contractOk(a.chain,a.address)||!equal(a.chain,s.token?.chain)||
     !equal(a.address,s.token?.address)||!equal(a.chain,p?.chain)||
     !equal(a.address,p?.contract)||!equal(a.chain,ev?.asset?.chain)||
     ev?.sourceEvidence?.CoinGecko?.status!=='PASS'||
     ev?.sourceEvidence?.DEXScreener?.status!=='PASS'||!p?.pair||
     !['PASS','REVIEW'].includes(ev?.crossSource?.status))
    throw Error('CONTRACT_OR_PROVIDER_EVIDENCE_UNVERIFIED');
  const policy=s.policy||{};
  if(policy.fomoInstrumentVerified!==false||policy.fomoSignalVerified!==false||
     policy.paperEligible!==false||policy.tradeAuthorized!==false||
     policy.verifiedNetProfit!==null)throw Error('TRADING_LOCKS_NOT_ENFORCED');
  if(!['WATCH','RISK_WATCH','OBSERVE','REVIEW','VERIFY'].includes(s.classification)||
    !s.metrics||!finite(s.metrics.priceUsd)||s.metrics.priceUsd<=0||
    !finite(s.metrics.liquidityUsd)||s.metrics.liquidityUsd<=0||
    !finite(s.metrics.volume24hUsd)||s.metrics.volume24hUsd<=0)
    throw Error('INVALID_PUBLIC_SIGNAL_METRICS');
  const at=Date.parse(ev.capturedAt),cg=Date.parse(ev.sourceEvidence.CoinGecko.providerAt),
   dx=Date.parse(p.receivedAt),realNow=Number(now);
  if(!Number.isFinite(at)||!Number.isFinite(cg)||!Number.isFinite(dx)||!Number.isFinite(realNow))
   throw Error('EVIDENCE_TIME_MISSING');
  const fresh=at<=realNow+60000&&realNow-at<=MAX_AGE_MS&&
   cg<=realNow+60000&&realNow-cg<=CG_AGE_MS&&
   dx<=realNow+60000&&realNow-dx<=MAX_AGE_MS;
  const symbol=String(a.symbol||'').slice(0,20);
  if(!/^[A-Za-z0-9_$.-]{1,20}$/.test(symbol))throw Error('INVALID_ASSET_SYMBOL');
  return Object.freeze({
   key:a.chain+':'+a.address.toLowerCase(),chain:a.chain,address:a.address,symbol,
   capturedAt:ev.capturedAt,classification:fresh?s.classification:'VERIFY',
   importedClassification:s.classification,
   reasonCodes:fresh?s.reasonCodes:['IMPORTED_PUBLIC_REPORT_STALE_OR_FUTURE'],
   liquidityUsd:s.metrics.liquidityUsd,volume24hUsd:s.metrics.volume24hUsd,
   referencePrice:s.metrics.priceUsd,sourceKind:'UNTRUSTED_IMPORTED_PUBLIC_CONTEXT',
   fomoTradeEligible:false,independentSourceVerified:false,verifiedNet:null,
   paperEligible:false,tradeAuthorized:false,fresh,
   note:'Public CoinGecko/DEX Screener activity only; FOMO instrument and profit unverified'
  });
 }
 function normalizeList(raw,now=Date.now()){
  const arr=Array.isArray(raw?.reports)?raw.reports:Array.isArray(raw)?raw:[raw];
  if(arr.length>MAX_REPORTS)throw Error('IMPORT_REPORT_LIMIT');
  const result=new Map();
  for(const entry of arr){
   const out=normalizeReport(entry,now),prev=result.get(out.key);
   if(!prev||Date.parse(prev.capturedAt)<=Date.parse(out.capturedAt))result.set(out.key,out);
  }
  return Object.freeze([...result.values()]);
 }
 function mount(win){
  const doc=win.document,$=id=>doc.getElementById(id);
  if(!$('fomoPublicSignalPanel'))return;
  const rows=new Map(),status=$('fomoPublicStatus');
  function setStatus(v){status.textContent=v;}
  function show(){
   const list=$('fomoPublicReports');list.replaceChildren();
   for(const a of rows.values()){
    const item=doc.createElement('div');item.className='fomo-public-row';
    const title=doc.createElement('strong');
    title.textContent=a.symbol+' · '+a.classification+' · '+a.chain.toUpperCase();
    const meta=doc.createElement('small');
    meta.textContent=a.address+' · LQ $'+a.liquidityUsd.toLocaleString('en-US')+
     ' · 24h VOL $'+a.volume24hUsd.toLocaleString('en-US');
    const risk=doc.createElement('small');
    risk.textContent='SOURCE: IMPORTED PUBLIC REPORT · FOMO UNVERIFIED · PAPER BLOCKED'+
     (a.fresh?'':' · STALE');
    item.append(title,meta,risk);list.appendChild(item);
   }
   setStatus(rows.size+' CONTRACT-IDENTIFIED PUBLIC REPORT(S) · NOT VERIFIED FOMO LISTINGS');
  }
  $('fomoPublicReportInput').addEventListener('change',async function(){
   try{
    if(this.files.length>MAX_REPORTS)throw Error('IMPORT_REPORT_LIMIT');
    for(const f of this.files){
     if(f.size>MAX_FILE_BYTES)throw Error('OVERSIZED_REPORT');
     const data=JSON.parse(await f.text());
     for(const a of normalizeList(data,Date.now())){
      if(!rows.has(a.key)&&rows.size>=MAX_REPORTS)throw Error('IMPORT_REPORT_LIMIT');
      const old=rows.get(a.key);
      if(!old||Date.parse(old.capturedAt)<=Date.parse(a.capturedAt))rows.set(a.key,a);
     }
    }
    show();
   }catch(e){setStatus('IMPORT BLOCKED · '+String(e.message||e));}
   this.value='';
  });
  $('fomoPublicMatchSelected').addEventListener('click',()=>{
   const snapshot=typeof win.FOMO_QS_RESEARCH_SNAPSHOT==='function'?
    win.FOMO_QS_RESEARCH_SNAPSHOT():null;
   if(!snapshot||!contractOk(snapshot.chain,snapshot.address)){
    setStatus('NO CONTRACT-IDENTIFIED RADAR SELECTION');return;
   }
   const a=rows.get(snapshot.chain+':'+snapshot.address.toLowerCase());
   if(!a){setStatus('NO EXACT CHAIN + CONTRACT MATCH IN IMPORTED REPORTS');return;}
   // Does NOT write to Planner/PAPER or imply FOMO trade eligibility.
   setStatus('RADAR CONTRACT MATCH · '+a.symbol+' · '+a.classification+
    ' · PUBLIC CONTEXT ONLY · NO FOMO TRADE SIGNAL');
  });
  $('fomoPublicClear').addEventListener('click',()=>{rows.clear();show();});
 }
 return Object.freeze({normalizeReport,normalizeList,mount});
});