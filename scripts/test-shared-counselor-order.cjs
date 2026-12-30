const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(require('node:path').resolve(__dirname,'..',p),'utf8');let count=0;
const check=(b,s)=>{assert(b,s);count++};
for(const slug of ['mizuki','takeshi','naoki']){
 const html=read('story/'+slug+'/index.html').replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<style\b[\s\S]*?<\/style>/gi,'').replace(/<!--[\s\S]*?-->/g,'');
 check(!html.includes('\\n'),slug+' markup contains literal newline escape');
}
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
for(const [i,slug] of ['mizuki','takeshi','naoki'].entries())for(const mode of ['two','one','empty','failed','invalid','four','unranked','duplicates','unapproved','missingGate','oldPhoneOnly','wrongAmount','badUrl','past']){
const lp='LP00'+(i+1),segment=slug+'-additions', now=Date.now(), pref='9981',other='9982';
const pad=new N('pad'),panel=new N('aside'),base=new N('article'),status=new N('p'),extra=new N('div');
[panel,base,status,extra].forEach(n=>pad.appendChild(n));
const slot=x=>({start:new Date(now+x*3600000).toISOString(),end:new Date(now+(x+1)*3600000).toISOString()});
const person=(id,x,n=3)=>({consultantNo:id,displayName:'架空'+id,checkoutProvider:'stripe',profileUrl:'',imagePath:'/assets/images/fixture.png',audioPath:'',intro:'架空',roleLabel:'相談員',minutePrice:150,slots:[slot(x)],tickets:[30,60,90,120].slice(0,n).map(d=>({durationMinutes:d,amountJpy:d*150,checkoutUrl:'https://buy.stripe.com/QA'+id+d+'?client_reference_id='+id+'_'+lp}))});
let fixture=mode==='two'||mode==='unranked'?[person(other,1),person(pref,5)]:mode==='one'?[person(other,1)]:mode==='invalid'?[person(other,200),person(pref,5)]:mode==='four'?[person(other,1,4),person(pref,5)]:mode==='duplicates'?[person(other,1),person(other,2)]:['unapproved','missingGate','oldPhoneOnly','wrongAmount','badUrl','past'].includes(mode)?[person(other,1)]:[];
if(mode==='wrongAmount')fixture[0].tickets[0].amountJpy++;
if(mode==='badUrl')fixture[0].tickets[0].checkoutUrl='https://example.invalid/';
if(mode==='past')fixture[0].slots=[slot(-10)];
const payload={schema:'relax-public-catalog-v1',ok:true,segment,ticketScope:mode==='four'?'mixed120':'full',refreshedAt:new Date(now).toISOString(),counselors:fixture};
let doc={documentElement:{getAttribute:k=>'legacy'},querySelector:s=>s==='#people [data-shared-purchase-conditions]'?panel:s==='[data-extra-counselors]'?extra:null,getElementById:s=>status,hidden:false,createElement:t=>new N(t),createDocumentFragment:()=>new N('fragment'),addEventListener(){}};
const registry={statusUrl:'https://script.google.com/macros/s/FAKE/exec',verifiedBusinessConsultants:mode==='unapproved'?[pref]:['missingGate','oldPhoneOnly'].includes(mode)?undefined:[pref,other,pref,'bad'],publicBusinessPhones:mode==='oldPhoneOnly'?{[other]:'050-0000-0001'}:undefined,publicCardDetails:{[pref]:{tags:['架空の分野','架空の分野','仕事'],customerVoice:'架空口コミ'},[other]:{tags:['架空の相談'],customerVoice:''},'7777':{tags:['表示不可'],customerVoice:'表示不可'}},preferredConsultants:mode==='unranked'?[]:[pref,pref,'0000-3','missing'],segments:{[lp]:{segment,enabled:true,excludedConsultants:['0000-3'],...(mode==='four'?{ticketScope:'mixed120'}:{})}}};
let win={LP_CONFIG:{lpId:lp},RELAX_SERIES_CATALOG_SETTINGS:registry,RelaxCalendarRead:{read:()=>mode==='failed'?Promise.reject(Error('fixture')):Promise.resolve(payload)},setInterval(){},addEventListener(){}};
let ctx={window:win,document:doc,URL,Intl,Date,Set,Number,Math,String,Array,console,setTimeout:()=>0,clearTimeout(){}};
vm.runInNewContext(configSource,ctx);vm.runInNewContext(catalogSource,ctx);await new Promise(setImmediate);
const cards=extra.children,expected=mode==='two'||mode==='four'?[pref,other]:mode==='unranked'?[other,pref]:mode==='one'||mode==='duplicates'?[other]:mode==='invalid'?[pref]:[];
check(JSON.stringify(cards.map(c=>c.dataset.counselorId))===JSON.stringify(expected),slug+' '+mode+' order');
check(pad.children.indexOf(extra)<pad.children.indexOf(base),'legacy last');
check(pad.children.filter(c=>c===base).length===1,'legacy unchanged');
check(status.hidden===(mode!=='failed'),'status');
cards.forEach((c,j)=>{const id=expected[j],n=mode==='four'&&id===other?4:3;
const purchase=c.children.find(n=>n.className==='purchase-block');
check(!!purchase,'purchase block');check(purchase.children[0].textContent==='ご利用時間を選ぶ','same heading');
check(!purchase.all.some(n=>n.className==='purchase-note'),'no extra fee or phone in ticket section');
check(!c.all.some(n=>n.className==='purchase-note'&&n.textContent.startsWith('📞 ')),'business number not displayed directly on LP');
const next=c.all.find(n=>n.className==='realtime-status-label');check(next&&next.textContent==='次にお話できる予定','next slot prominent');check(c.all.some(n=>n.textContent==='今後1週間の予定'),'same schedule heading');
const tags=c.all.find(n=>n.className==='tags');check(tags&&tags.children.length===(id===pref?2:1),'validated tags');
check(c.all.filter(n=>n.className==='customer-voice').length===(id===pref?1:0),'published voice only');
const grid=c.all.find(n=>n.className==='ticket-options ticket-options--four');
check(grid&&grid.children.length===n,'grid');
grid.children.forEach((a,k)=>{const d=[30,60,90,120][k];check(a.children[0].textContent===d+'分','duration');check(a.children[1].textContent===(d*150).toLocaleString('ja-JP')+'円','amount');check(a.href==='https://buy.stripe.com/QA'+id+d+'?client_reference_id='+id+'_'+lp,'same link');});
});
}
for(const slug of ['mizuki','takeshi','naoki']){
 const html=read('story/'+slug+'/index.html');
 check(html.includes('lp-counselor-catalog.js?v=20261230-approvalgate'),'cache bust');
 check(html.indexOf('series-catalog-settings.js')<html.indexOf('series-menu-optin.js?v=20261227a')&&html.indexOf('series-menu-optin.js?v=20261227a')<html.indexOf('series-config.js'),'opt-in loaded only after registry and before config');
 check(html.includes('© リラックスサービス / An Funny Project LLC'),'localized footer');
 check(html.includes('ご希望の時間に合わせて、チケットを選べます。')&&!html.includes('料金は話す人によって異なります。'),'generic pricing heading');
 check(html.includes('lp-purchase-conditions.css?v=20261226c'),'footer cache bust');
 check(html.includes('<article class="person" data-counselor-id="0000-3">'),'base has matching card');
 check(html.includes('ticket-options--four{grid-template-columns:repeat(2,minmax(0,1fr))'),'mobile style');
 check(html.includes('ticket-options--four{grid-template-columns:repeat(4,minmax(0,1fr))'),'desktop style');
 check((html.match(/client_reference_id=0000-3_LP00[123]/g)||[]).length===4,'base four original links');
}
check(read('lp001/app.js').includes("querySelector('.counselors:not([data-extra-counselors])')"),'legacy priority isolation');
console.log('PASS',count,'assertions across 42 mocked DOM scenarios (+18 negative); actual browser layout unverified');
})().catch(e=>{console.error(e);process.exit(1)});
