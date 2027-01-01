(function(){
"use strict";
const cfg=window.RELAX_LP_ANALYTICS||{}, id=cfg.lp_id, scenario=cfg.scenario;
const titles={"LP001":"勇気を出して夫を誘ったのに、断られた夜。｜リラックスサービス","LP002":"彼氏がいるって知ってる。それでも、俺だけは違うかも。｜リラックスサービス","LP003":"強すぎる好みが、恋愛を始められなくしている。｜リラックスサービス"};
const paths={LP001:"/story/mizuki/",LP002:"/story/takeshi/",LP003:"/story/naoki/"};
if(window.RELAX_ANALYTICS_DISABLED||!paths[id]||location.origin!=="https://relax-service.github.io"||location.pathname!==paths[id]||scenario!==paths[id].split("/")[2]||!/^20[0-9]{6}[a-z]?$/.test(cfg.lp_version||""))return;
if(window.__relaxStoryAnalyticsV1)return;
window.__relaxStoryAnalyticsV1=true;
const origin=location.origin,path=paths[id];
// BEGIN shared series referrer guard (identical embedded copy in both candidates)
const seriesOrigin="https://relax-service.github.io";
const seriesPaths={"/story/mizuki/":"LP001","/story/takeshi/":"LP002","/story/naoki/":"LP003","/story/recruit/":"LP_RECRUIT"};
const storyAnchors=new Set(["","#people","#service-guide","#story","#self-check","#footer-links","#faq"]);
const recruitAnchors=new Set(["","#top","#values","#roles","#conditions","#fees","#flow","#faq"]);
const recruitUtm={
 utm_source:new Set(["x","instagram","tiktok","official_site","3lp","google","yahoo","bing","indeed","kyujinbox","line","buffer"]),
 utm_medium:new Set(["organic_social","referral","organic","email","social","cpc"]),
 utm_campaign:new Set(["recruit","recruit_202701_pilot","3lp_banner","lp001_202701_pilot","lp002_202701_pilot","lp003_202701_pilot"]),
 utm_content:new Set(["mizuki","takeshi","naoki","recruit","header","hero","footer",...Array.from({length:99},(_,i)=>"x_p"+String(i+1).padStart(2,"0"))])
};
function storyQueryAllowed(p,id,scenario){
 const allowed=new Set(["utm_source","utm_medium","utm_campaign","utm_content","debug","qa"]),seen=new Set();
 for(const [k,v] of p){if(!allowed.has(k)||seen.has(k)||!v)return false;seen.add(k);}
 if(p.get("qa")==="1"||(p.has("debug")&&p.get("debug")!=="1")||(p.has("qa")&&p.get("qa")!=="0"))return false;
 const src=p.get("utm_source"),med=p.get("utm_medium"),cam=p.get("utm_campaign"),content=p.get("utm_content"),lp=id.toLowerCase();
 const exactBanner=id==="LP001"&&src==="relax_site"&&med==="referral"&&cam==="mizuki_launch"&&content==="home_banner";
 const campaignOK=cam===lp||cam===lp+"_202610"||cam===lp+"_x_202610";
 const contentOK=content==="profile"||content==="pinned"||new RegExp("^x"+lp+"_[0-9]{2,3}$").test(content||"");
 const snsOK=["x","instagram","tiktok","website"].includes(src)&&["organic_social","referral"].includes(med)&&campaignOK&&contentOK;
 const xPilot=src==="x"&&med==="organic_social"&&new RegExp("^"+lp+"_20[0-9]{2}(0[1-9]|1[0-2])_pilot$").test(cam||"")&&/^x_p(?:0[1-9]|[1-9][0-9]{1,2})$/.test(content||"");
 const xProfile=src==="x"&&med==="social"&&cam===lp+"_prf"&&content===null;
 const officialBanner=src==="official_site"&&med==="referral"&&cam==="3lp_banner"&&content===scenario;
 return ![src,med,cam,content].some(Boolean)||exactBanner||snsOK||xPilot||xProfile||officialBanner;
}
function recruitQueryAllowed(p){
 const seen=new Set();
 for(const [k,v] of p){if(seen.has(k)||!Object.prototype.hasOwnProperty.call(recruitUtm,k)||!recruitUtm[k].has(v))return false;seen.add(k);}
 return true;
}
// undefined: external origin (caller retains the original external allowlist). null: reject.
function safeSeriesReferrer(u){
 if(u.origin!==seriesOrigin)return undefined;
 if(u.username||u.password)return null;
 if(u.pathname==="/")return !u.search&&!u.hash?seriesOrigin+"/":null;
 const id=Object.prototype.hasOwnProperty.call(seriesPaths,u.pathname)?seriesPaths[u.pathname]:null;
 if(!id)return null;
 const valid=id==="LP_RECRUIT"?recruitAnchors.has(u.hash)&&recruitQueryAllowed(u.searchParams):
 storyAnchors.has(u.hash)&&storyQueryAllowed(u.searchParams,id,u.pathname.split("/")[2]);
 return valid?seriesOrigin+u.pathname:null;
}
// END shared series referrer guard
const knownRef=new Set(["https://www.google.com","https://www.google.co.jp","https://google.com","https://google.co.jp","https://search.yahoo.co.jp","https://www.yahoo.co.jp","https://www.bing.com","https://duckduckgo.com","https://x.com","https://twitter.com","https://t.co","https://www.instagram.com","https://l.instagram.com","https://www.tiktok.com","https://www.facebook.com","https://m.facebook.com","https://line.me","https://www.relax-s.com","https://relax-s.com",origin]);
function input(){
 let u=new URL(location.href),p=u.searchParams;
 if(u.origin!==origin||u.pathname!==path||!storyAnchors.has(u.hash)||!storyQueryAllowed(p,id,scenario))return null;
 let ref="";
 if(document.referrer){let r;try{r=new URL(document.referrer)}catch(_){return null;}
 const series=safeSeriesReferrer(r);
 if(series===null)return null;
 if(series!==undefined)ref=series;
 else{
 if(!knownRef.has(r.origin)||r.search||r.hash||r.username||r.password)return null;
 if(r.pathname!=="/"&&!(["https://www.relax-s.com","https://relax-s.com"].includes(r.origin)&&["/recruitment.html","/"].includes(r.pathname)))return null;
 ref=r.origin+r.pathname;
 }
 }
 const page=new URL(origin+path);for(const k of ["utm_source","utm_medium","utm_campaign","utm_content"])if(p.has(k))page.searchParams.set(k,p.get(k));
 return {page_location:page.href,page_referrer:ref,page_path:path,page_title:titles[id]};
}
const safe=input();if(!safe)return;
window.dataLayer=window.dataLayer||[];
window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};
const tag=document.createElement("script");tag.async=true;tag.referrerPolicy="no-referrer";tag.src="https://www.googletagmanager.com/gtag/js?id=G-X63W5K5P5Q";
window.gtag("js",new Date());
window.gtag("set",safe);
window.gtag("config","G-X63W5K5P5Q",{...safe,send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false});
document.head.appendChild(tag);
const base={lp_id:id,scenario,lp_version:cfg.lp_version}, reach=new Set(), last=new Map();
function track(name,params={}){
 const current=input();if(!current||current.page_location!==safe.page_location||current.page_referrer!==safe.page_referrer)return;
 const events=new Set(["page_view","lp_view","story_reach","selfcheck_reach","service_reach","counselor_view","purchase_cta_click","checkout_start","call_click"]);
 if(!events.has(name))return;
 const payload={...base,...safe};
 if(["purchase_cta_click","checkout_start","call_click"].includes(name)){
   const no=params.consultant_no;
   if(typeof no==="string"&&/^[0-9]{2,8}(?:-[0-9]{1,6})?$/.test(no))payload.consultant_no=no;
   if(name!=="call_click"){
    const kind=params.ticket_kind,d=Number(params.duration),a=Number(params.amount);
    if(!["initial","standard"].includes(kind)||![30,60,90,120].includes(d)||!Number.isInteger(a)||(kind==="initial"?(d!==30||![1000,1500].includes(a)):![d*100,d*150].includes(a)))return;
    Object.assign(payload,{ticket_kind:kind,duration:d,amount:a});
   }
   const key=[name,payload.consultant_no,payload.ticket_kind,payload.duration].join(":");
   const now=Date.now();if(last.has(key)&&now-last.get(key)<750)return;last.set(key,now);
 }else{if(reach.has(name))return;reach.add(name);}
 if(new URLSearchParams(location.search).get("debug")==="1")payload.debug_mode=true;
 window.gtag("event",name,payload);
}
window.relaxTrack=track;
// All four headings share one throttled geometry check. IO is an optional fast path.
const pendingHeadings=new Map();
let headingTimer=null,lastHeadingScan=null,headingListeners=false;
function headingVisible(target){
 if(typeof target.getBoundingClientRect!=="function")return false;
 if(document.visibilityState==="hidden")return false;
 const r=target.getBoundingClientRect();
 const w=window.innerWidth||document.documentElement?.clientWidth||0;
 const h=window.innerHeight||document.documentElement?.clientHeight||0;
 return w>0&&h>0&&[r.left,r.right,r.top,r.bottom].every(Number.isFinite)&&r.right>r.left&&r.bottom>r.top&&r.right>0&&r.bottom>0&&r.left<w&&r.top<h;
}
function finishHeading(eventName){
 track(eventName);
 if(!reach.has(eventName))return;
 const item=pendingHeadings.get(eventName);item?.io?.disconnect();
 pendingHeadings.delete(eventName);
 if(!pendingHeadings.size&&headingListeners){
   ["scroll","resize","load"].forEach(k=>window.removeEventListener(k,onHeadingGeometry));
   document.removeEventListener?.("visibilitychange",onHeadingGeometry);
   if(headingTimer!==null)window.clearTimeout(headingTimer);
   headingTimer=null;headingListeners=false;
 }
}
function scanHeadings(){
 lastHeadingScan=Date.now();
 for(const [name,item] of pendingHeadings)if(headingVisible(item.target))finishHeading(name);
}
function onHeadingGeometry(){
 if(!pendingHeadings.size)return;
 const elapsed=lastHeadingScan===null?100:Math.max(0,Date.now()-lastHeadingScan);
 if(elapsed>=100){
   if(headingTimer!==null){window.clearTimeout(headingTimer);headingTimer=null;}
   scanHeadings();
 }else if(headingTimer===null){
   headingTimer=window.setTimeout(()=>{headingTimer=null;scanHeadings();},100-elapsed);
 }
}
function observe(selector,eventName){
 const el=document.querySelector(selector);if(!el)return;
 const target=el.querySelector("h2")||el.querySelector(".kicker")||el;
 const item={target,io:null};pendingHeadings.set(eventName,item);
 if(typeof IntersectionObserver==="function"){
   try{
     item.io=new IntersectionObserver(entries=>{
       if(pendingHeadings.has(eventName)&&entries.some(e=>e.isIntersecting)&&headingVisible(target))finishHeading(eventName);
     },{threshold:0});
     item.io.observe(target);
   }catch(_){item.io=null;}
 }
}
function startHeadingChecks(){
 if(!pendingHeadings.size)return;
 if(typeof window.addEventListener==="function"&&typeof window.removeEventListener==="function"){
   headingListeners=true;
   ["scroll","resize","load"].forEach(k=>window.addEventListener(k,onHeadingGeometry,{passive:true}));
   document.addEventListener("visibilitychange",onHeadingGeometry);
 }
 scanHeadings();
 lastHeadingScan=null; // first real geometry event gets an immediate scan
}
function counselor(el){const c=el?.closest?.("[data-counselor-id]");return c?.getAttribute("data-counselor-id");}
function start(){
 track("page_view");track("lp_view");
 [["#story","story_reach"],["#self-check","selfcheck_reach"],["#service-guide","service_reach"],["#people","counselor_view"]].forEach(([s,e])=>observe(s,e));
 startHeadingChecks();
 document.addEventListener("submit",e=>{
 const f=e.target;if(!f?.matches?.("[data-initial-checkout]"))return;
 track("purchase_cta_click",{consultant_no:f.getAttribute("data-consultant-no")||counselor(f),ticket_kind:"initial",duration:30,amount:f.getAttribute("data-initial-amount")});
 },true);
 document.addEventListener("click",e=>{
 const a=e.target?.closest?.("a[href]");if(!a)return;let u;
 try{u=new URL(a.href,origin)}catch(_){return;}
 if(u.protocol==="https:"&&["buy.stripe.com","checkout.stripe.com"].includes(u.hostname)&&!u.username&&!u.password&&u.port===""){
 const text=a.textContent||"",duration=Number(text.match(/(120|30|60|90)\s*分/)?.[1]),amount=Number(text.replace(/,/g,"").match(/([0-9]+)\s*円/)?.[1]);
 const p={consultant_no:counselor(a),ticket_kind:"standard",duration,amount};
 track("purchase_cta_click",p);track("checkout_start",p);
 }else if(u.protocol==="tel:")track("call_click",{consultant_no:counselor(a)});
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
