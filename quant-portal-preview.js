/* FOMO Portals — visual QA with fictional data, no accounts or network persistence. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const mode=document.body.dataset.portal;
const scenarios=Object.freeze([
 {id:'DEMO-A',title:'Early momentum',status:'WATCH',detail:'Signal exists; security evidence absent.'},
 {id:'DEMO-B',title:'Holder concentration',status:'RISK WATCH',detail:'Concentration triggers fail-closed review.'},
 {id:'DEMO-C',title:'Stale evidence',status:'VERIFY',detail:'Observations cannot be treated as fresh.'},
 {id:'DEMO-D',title:'Unsupported market',status:'BLOCKED',detail:'No verified FOMO tradability or execution.'}
]);
const examples=Object.freeze([
 {id:'Demo client 01',watch:['DEMO-A','DEMO-C'],marketing:'OPTED IN (FICTIONAL)',product:'ON (FICTIONAL)'},
 {id:'Demo client 02',watch:['DEMO-B'],marketing:'NO CONSENT',product:'OFF'},
 {id:'Demo client 03',watch:['DEMO-D'],marketing:'WITHDRAWN (FICTIONAL)',product:'OFF'}
]);
function clear(el){el.replaceChildren();}
function element(tag,text,className){
 const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);
 if(className)el.className=className;return el;
}
function readableDate(){return new Date().toISOString().replace('T',' ').slice(0,19)+' UTC';}
function client(){
 const state={watch:new Set(['DEMO-A']),marketing:false,product:false,events:[]};
 const list=$('client-watchlist'),sel=$('client-scenario'),prefs=$('client-preferences');
 scenarios.forEach(s=>{const op=element('option',s.id+' · '+s.title);op.value=s.id;sel.append(op);});
 function render(){
  clear(list);
  for(const s of scenarios.filter(s=>state.watch.has(s.id))){
   const li=element('li');const line=element('div',undefined,'flexline');
   const left=element('div');left.append(element('strong',s.id+' · '+s.title),element('small',s.detail));
   line.append(left,element('span',s.status,'tag'));li.append(line);list.append(li);
  }
  if(!state.watch.size)list.append(element('li','No scenarios watched. Add one above.'));
  $('client-watch-count').textContent=String(state.watch.size);
  $('client-marketing-state').textContent=state.marketing?'MARKETING: DEMO OPTED IN':'MARKETING: NOT CONSENTED';
  $('client-product-state').textContent=state.product?'RESEARCH UPDATES: DEMO ON':'RESEARCH UPDATES: DEMO OFF';
  clear(prefs);for(const ev of state.events.slice(-4).reverse())prefs.append(element('li',ev));
  if(!state.events.length)prefs.append(element('li','No simulated consent actions in this session.'));
 }
 function log(purpose,value){state.events.push(readableDate()+' · '+purpose+' · '+(value?'DEMO OPT-IN':'DEMO WITHDRAWAL'));render();}
 $('client-add').addEventListener('click',()=>{state.watch.add(sel.value);render();});
 $('client-remove').addEventListener('click',()=>{state.watch.delete(sel.value);render();});
 $('client-marketing').addEventListener('change',ev=>{state.marketing=ev.target.checked;log('marketing email',state.marketing);});
 $('client-product').addEventListener('change',ev=>{state.product=ev.target.checked;log('product research updates',state.product);});
 $('client-withdraw').addEventListener('click',()=>{
  state.marketing=false;state.product=false;$('client-marketing').checked=false;$('client-product').checked=false;
  log('all communications',false);
 });
 render();
}
function admin(){
 $('admin-total').textContent=String(examples.length);
 $('admin-consented').textContent=String(examples.filter(x=>x.marketing.startsWith('OPTED')).length);
 $('admin-withdrawn').textContent=String(examples.filter(x=>x.marketing.startsWith('WITHDRAWN')).length);
 const table=$('admin-rows');
 for(const e of examples){
  const tr=document.createElement('tr');
  for(const cell of [e.id,e.watch.join(', '),e.product,e.marketing])tr.append(element('td',cell));
  table.append(tr);
 }
 $('admin-records-note').textContent='Fictional dataset only · '+examples.length+' demonstration profiles · no client identity or contact records.';
}
if(mode==='client')client();
if(mode==='admin')admin();
})();