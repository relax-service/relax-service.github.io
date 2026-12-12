'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');

const html=fs.readFileSync('story/mizuki/index.html','utf8');
const config=fs.readFileSync('lp001/lp-config.js','utf8');
const source=fs.readFileSync('story/mizuki/counselor-catalog.js','utf8');

assert.equal((html.match(/data-counselor-id="0000-3"/g)||[]).length,1);
assert.equal((html.match(/href="https:\/\/buy\.stripe\.com\//g)||[]).length,3,'Umetsu production Stripe unchanged');
assert.ok(html.includes('id="initial-ticket-form"'));
assert.ok(html.includes('data-initial-amount="1000"'));
assert.ok(html.includes('data-consultant-no="0000-3"'));
assert.ok(html.includes('id="dynamic-catalog-status"'));
assert.match(html,/<html lang="ja" data-mizuki-catalog-mode="legacy">/);
assert.match(html,/data-catalog-legacy>/,'disconnected draft keeps the existing purchase links visible without JS');
assert.match(html,/data-catalog-legacy-rates>/);
assert.match(html,/html:not\(\[data-mizuki-catalog-mode="legacy"\]\) \[data-catalog-legacy\]/);
assert.ok(html.includes('/story/mizuki/counselor-catalog.js'));
assert.match(config,/catalog:\s*\{\s*mode: 'legacy',\s*statusUrl: ''/,'catalog endpoint disabled until GAS company QA');

class Element {
  constructor(tag) {this.tag=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.className='';this.textContent='';this.parent=null;this.src='';}
  appendChild(node){
    if(node.tag==='fragment'){for(const child of [...node.children])this.appendChild(child);node.children=[];return node;}
    node.remove();
    node.parent=this;this.children.push(node);return node;
  }
  get parentNode(){return this.parent;}
  contains(node){return this===node||this.children.some(child=>child.contains(node));}
  prepend(node){this.appendChild(node);this.children.unshift(this.children.pop());}
  cloneNode(){const copy=new Element(this.tag);copy.className=this.className;copy.textContent=this.textContent;return copy;}
  setAttribute(k,v){this.attrs[k]=v;if(k==='data-catalog-generated')this.dataset.catalogGenerated=v;}
  remove(){if(!this.parent)return;const siblings=this.parent.children;const pos=siblings.indexOf(this);if(pos>=0)siblings.splice(pos,1);this.parent=null;}
  querySelector(selector){
    if(selector==='[data-catalog-legacy]')return this.children.find(x=>Object.hasOwn(x.attrs,'data-catalog-legacy'));
    if(selector==='[data-initial-checkout]')return this.children.flatMap(x=>x.children).find(x=>Object.hasOwn(x.attrs,'data-initial-checkout'));
    if(selector==='.realtime-status')return this.children.flatMap(x=>x.children).find(x=>x.className==='realtime-status');
    throw Error('Unsupported mock selector: '+selector);
  }
  querySelectorAll(selector){
    if(selector==='[data-catalog-generated="true"]')return this.children.filter(x=>x.dataset.catalogGenerated==='true');
    if(selector==='.person[data-counselor-id]')return this.children.filter(x=>x.className==='person'&&x.dataset.counselorId);
    if(selector==='.fee-note, .purchase-legal')return this.children.filter(x=>['fee-note','purchase-legal'].includes(x.className));
    throw Error('Unsupported mock selector: '+selector);
  }
}
const container=new Element('div');
const umetsu=new Element('article');umetsu.className='person';umetsu.dataset.counselorId='0000-3';container.appendChild(umetsu);
const legacyRates=new Element('p');
const realtimeHome=umetsu.appendChild(new Element('div'));
const realtime=realtimeHome.appendChild(new Element('div'));realtime.className='realtime-status';
umetsu.appendChild(new Element('div')).className='purchase-legal';
const initialFormHome=umetsu.appendChild(new Element('div'));
const initialForm=initialFormHome.appendChild(new Element('form'));
initialForm.setAttribute('data-initial-checkout','');
Object.assign(initialForm.dataset,{consultantNo:'0000-3',actionUrl:'https://script.google.com/macros/s/MockQA123/exec',lpId:'LP001',initialAmount:'1000'});
const phone=initialForm.appendChild(new Element('input'));
phone.value='PRIVATE_PHONE_MARKER';
umetsu.setAttribute('data-catalog-legacy','');umetsu.hidden=true;legacyRates.hidden=true;
const status=new Element('p');
const window={LP_CONFIG:{catalog:{mode:'dynamic',statusUrl:'https://script.google.com/macros/s/MockQA123/exec',segment:'mizuki'}},addEventListener:()=>{}};
let nextRefresh=null;
window.setInterval=(fn,ms)=>{assert.equal(ms,60000);nextRefresh=fn;return 1;};
let payload={};
const head=new Element('head');
head.appendChild=function(tag){
  Element.prototype.appendChild.call(this,tag);
  const callback=new URL(tag.src).searchParams.get('callback');
  assert.match(callback,/^__relaxCatalog_[A-Za-z0-9_]+$/);
  window[callback](payload);
  return tag;
};
const document={
  documentElement:{getAttribute:()=> 'dynamic'},
  querySelector:q=>q==='#people .counselors'?container:q==='[data-catalog-legacy-rates]'?legacyRates:null,
  getElementById:id=>id==='dynamic-catalog-status'?status:null,
  createElement:tag=>new Element(tag),
  createDocumentFragment:()=>new Element('fragment'),
  head,hidden:false,addEventListener:()=>{}
};
const ctx={document,window,URL,console,
  setTimeout:()=>1,clearTimeout:()=>{},Intl,Date,Math,Promise,Set,Number};
function person(id,name,provider,link){
 return {
   consultantNo:id,displayName:name,roleLabel:'話し手',intro:'気持ちを聞きます',
   imagePath:'/assets/images/ohira.png',audioPath:'/assets/audio/ohira.mp3',
   profileUrl:'https://www.relax-s.com/counselor.html',
   minutePrice:150,checkoutProvider:provider,checkoutUrl:link,
   tickets:provider==='stripe'?[30,60,90].map(d=>({durationMinutes:d,amountJpy:d*150,
     checkoutUrl:'https://buy.stripe.com/qa'+id.replace(/-/g,'')+d+'?client_reference_id='+id+'_LP001'})):[],
   slots:[{start:new Date(Date.now()+60000).toISOString(),end:new Date(Date.now()+3600000).toISOString()}]
 };
}
const asData=(members,ok=true)=>({
  schema:'relax-public-catalog-v1',ok,segment:'mizuki',refreshedAt:new Date().toISOString(),counselors:members
});
const ohira=person('0099','大平 ゆりこ','stores','https://relax-s.stores.jp/?category_id=valid');
const third=person('0111','登録された3人目','stripe','https://buy.stripe.com/testModeBlock');
const umetsuInMaster=person('0000-3','梅津','stripe','https://buy.stripe.com/liveOne');
payload=asData([umetsuInMaster,ohira]);
new vm.Script(source).runInNewContext(ctx,{timeout:3000});
async function settle(){await new Promise(resolve=>setImmediate(resolve));}
const dynamic=()=>container.children.filter(x=>x.dataset.catalogGenerated==='true');
(async()=>{
 await settle();
 assert.deepEqual(dynamic().map(x=>x.dataset.counselorId),['0000-3','0099']);
 assert.equal(umetsu.hidden,true,'legacy purchase never appears in common mode');
 assert.equal(legacyRates.hidden,true,'old fixed prices stay hidden');
 assert.equal(umetsu.dataset.counselorId,undefined,'realtime selector can only find the new card');
 assert.ok(descendants(dynamic()[0]).includes(realtime),'the same realtime node follows the new card');
 assert.ok(descendants(dynamic()[0]).some(x=>x.className==='purchase-legal'));
 assert.ok(descendants(dynamic()[0]).some(x=>x.className==='person-name'&&x.textContent===umetsuInMaster.displayName));

 const initialLegacy=JSON.parse(JSON.stringify(umetsuInMaster));
 initialLegacy.initialOffer={durationMinutes:30,amountJpy:1000,
   eligibilityUrl:initialForm.dataset.actionUrl+'?action=promo&consultant_no=0000-3&lp_id=LP001'};
 payload=asData([initialLegacy]);nextRefresh();await settle();
 assert.ok(descendants(dynamic()[0]).includes(initialForm),'matching initial offer stays inside the LP');
 assert.ok(!descendants(dynamic()[0]).some(x=>x.textContent.includes('対象確認へ')));
 assert.equal(descendants(dynamic()[0]).filter(x=>x.className==='cta').length,3);
 document.activeElement=phone;
 let phoneRefocused=0;
 phone.focus=()=>{phoneRefocused++;};
 nextRefresh();await settle();
 assert.ok(descendants(dynamic()[0]).includes(initialForm),'a refresh reuses the bound form');
 assert.equal(phone.value,'PRIVATE_PHONE_MARKER');
 assert.equal(phoneRefocused,1);
 document.activeElement=null;
 for(const changedOffer of [
   {...initialLegacy.initialOffer,eligibilityUrl:initialLegacy.initialOffer.eligibilityUrl.replace('MockQA123','DifferentGate')},
   {...initialLegacy.initialOffer,eligibilityUrl:initialLegacy.initialOffer.eligibilityUrl.replace('LP001','OtherLP')},
   {...initialLegacy.initialOffer,amountJpy:1200},
   null
 ]){
   payload=asData([{...initialLegacy,initialOffer:changedOffer}]);nextRefresh();await settle();
   assert.equal(initialForm.parentNode,initialFormHome,'no stale form or alternate destination for the existing offer');
   assert.equal(descendants(dynamic()[0]).filter(x=>x.className==='cta').length,3);
 }
 payload=asData([initialLegacy]);nextRefresh();await settle();
 assert.ok(descendants(dynamic()[0]).includes(initialForm));
 payload=asData([]);nextRefresh();await settle();
 assert.equal(initialForm.parentNode,initialFormHome);
 assert.equal(dynamic().length,0);

 third.checkoutUrl='https://buy.stripe.com/liveCheckout123';
 payload=asData([umetsuInMaster,ohira,third]);
 nextRefresh();await settle();
 assert.equal(dynamic().length,3,'3rd member added by data only; no code changes');
 assert.deepEqual(dynamic().map(x=>x.dataset.counselorId),['0000-3','0099','0111']);
 assert.ok(descendants(dynamic()[0]).includes(realtime),'refresh keeps realtime status attached to the same counselor');
 function descendants(node){return node.children.flatMap(x=>[x,...descendants(x)]);}
 let thirdCard=dynamic().find(x=>x.dataset.counselorId==='0111');
 let buttons=descendants(thirdCard).filter(x=>x.className==='cta');
 assert.deepEqual(buttons.map(x=>x.textContent),['30分 4,500円','60分 9,000円','90分 13,500円']);
 assert.ok(buttons.every(x=>x.href.includes('client_reference_id=0111_LP001')));
 for(const bad of ['https://buy.stripe.com/test_bad?client_reference_id=0111_LP001',
   'https://buy.stripe.com/qa?client_reference_id=0099_LP001',
   'https://buy.stripe.com/qa?client_reference_id=0111_LP001&client_reference_id=0099_LP001',
   'https://buy.stripe.com/qa?client_reference_id=0111_LP001&prefilled_promo_code=BAD']){
   const copy=JSON.parse(JSON.stringify(third));copy.tickets[0].checkoutUrl=bad;
   payload=asData([copy]);nextRefresh();await settle();assert.equal(dynamic().length,0);
 }
 const initial=JSON.parse(JSON.stringify(third));initial.initialOffer={durationMinutes:30,amountJpy:1000,
   eligibilityUrl:'https://script.google.com/macros/s/QASyntheticGate/exec?action=promo&consultant_no=0111&lp_id=LP001'};
 payload=asData([initial]);nextRefresh();await settle();
 assert.equal(dynamic().length,1);
 assert.ok(descendants(dynamic()[0]).some(x=>x.textContent==='初回30分 1,000円の対象確認へ'));
 initial.initialOffer.eligibilityUrl='https://buy.stripe.com/unguardedInitial';
 payload=asData([initial]);nextRefresh();await settle();assert.equal(dynamic().length,0);
 const noMenu=JSON.parse(JSON.stringify(third));delete noMenu.tickets;
 payload=asData([noMenu]);nextRefresh();await settle();assert.equal(dynamic().length,0,'single generic stripe link rejected');
 const noVoice=JSON.parse(JSON.stringify(third));noVoice.audioPath='';
 payload=asData([noVoice]);nextRefresh();await settle();assert.equal(dynamic().length,1,'optional audio');

 const noProfile=JSON.parse(JSON.stringify(third));noProfile.profileUrl='';
 payload=asData([noProfile]);nextRefresh();await settle();
 assert.equal(dynamic().length,1,'an approved card may have no external detail page');
 assert.equal(descendants(dynamic()[0]).filter(x=>x.className==='cta').length,3);
 assert.equal(descendants(dynamic()[0]).filter(x=>x.className==='profile-link').length,0);
 assert.ok(descendants(dynamic()[0]).some(x=>x.textContent==='本体サイトに詳細プロフィールの掲載がありません。ご不明点はお問い合わせください。'));
 for(const invalid of [null,undefined,0,{},[],
   'javascript:alert(1)','https://www.relax-s.com.evil.invalid/counselor.html',
   'https://user@www.relax-s.com/counselor.html','https://www.relax-s.com:444/counselor.html',
   'https://www.relax-s.com/counselor.html?redirect=bad']){
  const bad=JSON.parse(JSON.stringify(third));bad.profileUrl=invalid;
  payload=asData([bad]);nextRefresh();await settle();
  assert.equal(dynamic().length,0,'malformed detail URLs are rejected, not treated as absent');
 }

 const evil=person('0133','悪意ある変更','stores','https://relax-s.stores.jp.evil.com/x');
 payload=asData([ohira,third,evil]);nextRefresh();await settle();
 assert.equal(dynamic().length,2,'bad checkout host is rejected');

 const zero=person('0177','予定ゼロ','stores','https://relax-s.stores.jp/items/valid');
 zero.slots=[];
 payload=asData([zero]);nextRefresh();await settle();
 assert.equal(dynamic().length,0,'no future waiting slot => no checkout card');
 assert.equal(realtime.parentNode,realtimeHome,'realtime status stays available for future rendering');
 assert.equal(umetsu.hidden,true,'empty catalog does not restore fixed links');

 payload=asData([ohira],false);nextRefresh();await settle();
 assert.equal(dynamic().length,0,'backend failure removes purchase cards');
 assert.match(status.textContent,/取得できません/);
 assert.equal(umetsu.hidden,true,'failed catalog does not restore fixed links');

 payload=asData([ohira]);payload.refreshedAt=new Date(Date.now()-6*60000).toISOString();
 nextRefresh();await settle();
 assert.equal(dynamic().length,0,'stale data cannot sell');

 payload=asData([ohira]);nextRefresh();await settle();
 assert.equal(dynamic().length,1,'fresh recovery');
 umetsu.dataset.counselorId='0000-3';
 const verifyNoPolling=(htmlMode,cfg,expectedHidden)=>{
   umetsu.hidden=htmlMode!=='legacy';legacyRates.hidden=umetsu.hidden;
   const inactive={LP_CONFIG:{catalog:cfg},setInterval:()=>assert.fail('disabled catalog requested polling')};
   const localDocument={...document,documentElement:{getAttribute:()=>htmlMode},head:{appendChild:()=>assert.fail('disarmed request')}};
   vm.runInNewContext(source,{...ctx,window:inactive,document:localDocument});
   assert.equal(umetsu.hidden,expectedHidden);
   assert.equal(legacyRates.hidden,expectedHidden);
 };
 verifyNoPolling('legacy',undefined,false);
 verifyNoPolling('legacy',{mode:'legacy',statusUrl:''},false);
 verifyNoPolling('legacy',{mode:'legacy'},true);
 verifyNoPolling('legacy',{mode:'legacy',statusUrl:'https://script.google.com/macros/s/MockQA123/exec'},true);
 verifyNoPolling('legacy',{mode:'dynamic',statusUrl:'https://script.google.com/macros/s/MockQA123/exec'},true);
 verifyNoPolling('dynamic',undefined,true);
 verifyNoPolling('dynamic',{mode:'legacy',statusUrl:''},true);
 verifyNoPolling('dynamic',{mode:'dynamic',statusUrl:''},true);
 verifyNoPolling('dynamic',{mode:'dynamic',statusUrl:'https://other.invalid/exec'},true);
 verifyNoPolling(null,{mode:'legacy',statusUrl:''},true);
 assert.equal(umetsu.dataset.counselorId,'0000-3');
 console.log('MIZUKI_DYNAMIC_CATALOG_QA_PASS: all approved members, legacy cutover, no-slot stop, recovery');
})().catch(e=>{console.error(e);process.exitCode=1;});

