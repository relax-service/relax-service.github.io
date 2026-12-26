const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');const root=process.argv[2]||path.resolve(__dirname,'..');const base=process.argv[3]||root;const read=p=>fs.readFileSync(path.join(p.includes('lp-counselor-catalog')?root:base,p),'utf8');let count=0;const assert=(b,s)=>{if(!b)throw Error(s)};
const check=(b,s)=>{assert(b,s);count++};
class N{
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.parentNode=null;this.hidden=false;this.className='';this.textContent='';this.style={};}
 remove(){if(this.parentNode){this.parentNode.children.splice(this.parentNode.children.indexOf(this),1);this.parentNode=null}}
 appendChild(n){if(n.tag==='fragment'){for(const child of [...n.children])this.appendChild(child);return n;}n.remove();n.parentNode=this;this.children.push(n);return n;}
 after(n){n.remove();let p=this.parentNode;n.parentNode=p;p.children.splice(p.children.indexOf(this)+1,0,n)}
 setAttribute(k,v){this.attrs[k]=v;} addEventListener(){}
 get all(){return this.children.flatMap(c=>[c,...c.all])}
 querySelectorAll(sel){return this.all.filter(n=>sel==='[data-catalog-generated="true"]'?n.attrs['data-catalog-generated']==='true':sel==='.person[data-counselor-id]'?n.className==='person'&&n.dataset.counselorId:false)}
}
const catalogSource=read('assets/js/lp-counselor-catalog.js'),configSource=read('assets/js/series-config.js');

(async()=>{
 for(const [i,slug] of ['mizuki','takeshi','naoki','future'].entries())for(const transport of ['cors','jsonp'])for(const mode of ['legacy','fallback','v2','badFull4','wrongScope','mixedExtraInitial']){
  const lp='LP00'+(i+1),segment=slug+'-additions', now=Date.now(),no='9981',mixed=mode!=='legacy';
  const pad=new N('pad'),panel=new N('aside'),base=new N('article'),status=new N('p'),extra=new N('div'),head=new N('head');
  [panel,base,status,extra].forEach(n=>pad.appendChild(n));
  const countTickets=['v2','badFull4','mixedExtraInitial'].includes(mode)?4:3;
  const fixture={consultantNo:no,displayName:'QA',checkoutProvider:'stripe',profileUrl:'',imagePath:'/assets/images/fixture.png',audioPath:'',intro:'QA',roleLabel:'QA',minutePrice:150,slots:[{start:new Date(now+3600000).toISOString(),end:new Date(now+7200000).toISOString()}],tickets:[30,60,90,120].slice(0,countTickets).map(d=>({durationMinutes:d,amountJpy:d*150,checkoutUrl:'https://buy.stripe.com/QA'+no+d+'?client_reference_id='+no+'_'+lp}))};
  if(mode==='mixedExtraInitial')fixture.initialOffer={amountJpy:1500,eligibilityUrl:'https://script.google.com/macros/s/QA/exec?action=promo&consultant_no='+no+'&lp_id='+lp};
  const payload={schema:'relax-public-catalog-v1',ok:true,segment,ticketScope:mode==='v2'||mode==='mixedExtraInitial'?'mixed120':mode==='wrongScope'?'standard30':'full',refreshedAt:new Date(now).toISOString(),counselors:[fixture]};
  const registry={statusUrl:'https://script.google.com/macros/s/QA/exec',publicBusinessPhones:{[no]:'050-0000-0001'},segments:{[lp]:{segment,enabled:true,excludedConsultants:['0000-3'],...(mixed?{ticketScope:'mixed120'}:{})}}};
  let requestUrl='';
  let doc={documentElement:{getAttribute:()=> 'legacy'},querySelector:s=>s==='#people [data-shared-purchase-conditions]'?panel:s==='[data-extra-counselors]'?extra:null,getElementById:()=>status,hidden:false,createElement:t=>new N(t),createDocumentFragment:()=>new N('fragment'),addEventListener(){},head};
  let win={LP_CONFIG:{lpId:lp},RELAX_SERIES_CATALOG_SETTINGS:registry,setInterval(){},addEventListener(){}};
  if(transport==='cors')win.RelaxCalendarRead={read:(url)=>{requestUrl=url;return Promise.resolve(payload)}};
  else head.appendChild=function(tag){N.prototype.appendChild.call(this,tag);requestUrl=tag.src;let cb=new URL(tag.src).searchParams.get('callback');win[cb](payload);return tag};
  const ctx={window:win,document:doc,URL,Intl,Date,Set,Number,Math,String,Array,console,setTimeout:()=>0,clearTimeout(){}};
  vm.runInNewContext(configSource,ctx);vm.runInNewContext(catalogSource,ctx);await new Promise(setImmediate);
  check(new URL(requestUrl).searchParams.get('menu_version')===(mixed?'2':null),'opt-in URL '+transport+' '+mode);
  const ok=['legacy','fallback','v2'].includes(mode);
  check(extra.children.length===(ok?1:0),'scope safety '+mode);
  if(ok){const card=extra.children[0],grid=card.all.find(n=>n.className==='ticket-options ticket-options--four');
  check(grid.children.length===(mode==='v2'?4:3),'strict legacy count');check(grid.children.every(a=>a.href.endsWith(no+'_'+lp)),'same LP');}
  check(pad.children.filter(c=>c===base).length===1,'base fixed unaffected');
 }
 console.log('FRONT_VERSION_PASS '+count);
})().catch(e=>{console.error(e);process.exit(1)});