import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const lab=read('quant-market-lab.html');
const client=read('quant-client-demo.html');
const admin=read('quant-admin-demo.html');
const portal=read('quant-portal-preview.js');
const css=read('quant-portal-preview.css');
const server=read('preview/quant-protected/server.mjs');

test('Market Lab is visibly part of existing FOMO Premium brand',()=>{
 assert.match(lab,/FOMO QUANT SCREEN/);
 assert.match(lab,/CREATED BY PROOF &amp; SIGNAL/);
 assert.match(lab,/href="\.\/premium-demo\.html"/);
 assert.match(lab,/href="\.\/index\.html\?mode=sim"/);
 assert.match(lab,/Market intelligence/);
 assert.match(lab,/RESEARCH/);
});
test('existing synthetic market calculator inputs and modules remain attached',()=>{
 for(const id of ['asset','load-synthetic','calculator','notional','fee-in','fee-out','slip-in','slip-out','calculate','export'])assert.ok(lab.includes('id="'+id+'"'),id);
 for(const js of ['quant-market-sources.js','quant-profit-calc.js','quant-market-lab.js'])assert.ok(lab.includes('src="./'+js+'"'),js);
 assert.match(lab,/NO EXCHANGE CONNECTIONS/);
});
test('FOMO affiliate slot is visually present, clearly labelled and unlinked until approved',()=>{
 assert.match(lab,/id="fomo-partner-slot"/);
 assert.match(lab,/data-affiliate-status="pending-verification"/);
 assert.match(lab,/FOMO PARTNER BANNER/);
 assert.match(lab,/Referral link pending/);
 const m=lab.match(/<div class="partner-banner"[\s\S]*?<\/div>\s*<div class="preview-links"/);
 assert.ok(m,'affiliate banner section');
 assert.doesNotMatch(m[0],/href=|onclick=|<script/);
});
test('client preview uses separate, initially unchecked consent switches',()=>{
 for(const id of ['client-marketing','client-product','client-withdraw','client-watchlist'])assert.ok(client.includes('id="'+id+'"'),id);
 assert.match(client,/<input id="client-marketing" type="checkbox">/);
 assert.match(client,/<input id="client-product" type="checkbox">/);
 assert.doesNotMatch(client,/<input[^>]*type="checkbox"[^>]*checked/);
 assert.match(client,/No email, password, personal information or consent is recorded/);
});
test('admin view uses fictional profiles and disables campaign sends and customer exports',()=>{
 assert.match(admin,/ADMIN PREVIEW/);
 assert.match(admin,/FICTIONAL CLIENTS ONLY/);
 assert.match(admin,/<button disabled[^>]*>Send campaign — LOCKED<\/button>/);
 assert.match(admin,/<button disabled[^>]*>Export customer data — LOCKED<\/button>/);
 assert.match(admin,/not an authenticated administrative area/);
});
test('synthetic portal script does not read or write personal data or make network requests',()=>{
 assert.doesNotMatch(portal,/\b(fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|WebSocket)\b/);
 assert.match(portal,/marketing:false,product:false/);
 assert.match(portal,/textContent/);
 assert.match(portal,/WITHDRAWAL/);
 assert.match(portal,/Fictional dataset only/);
});
test('protected preview server permits only authenticated portal assets, including CSS MIME',()=>{
 for(const p of ['quant-client-demo.html','quant-admin-demo.html','quant-portal-preview.css','quant-portal-preview.js'])assert.ok(server.includes("'"+p+"'"),p);
 assert.match(server,/text\/css; charset=utf-8/);
 assert.match(server,/if\(!ok\)/);
 assert.match(server,/connect-src 'none'/);
});
test('portal pages use no external scripts, fonts or connections',()=>{
 for(const s of [client,admin]){
  assert.match(s,/connect-src 'none'/);
  assert.match(s,/form-action 'none'/);
  assert.match(s,/noindex,nofollow/);
  assert.doesNotMatch(s,/https?:\/\/|<form|<input[^>]*type="email"|<script[^>]*src="https:/);
 }
 assert.match(css,/--mint/);
});
