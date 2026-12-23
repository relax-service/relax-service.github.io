/* Shared read-only calendar transport. No purchases, credentials, or writes. */
(function(root){
  'use strict';
  const allowed=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  function read(url, budgetMs, jsonp){
    const u=new URL(url);
    if(!allowed.test(u.origin+u.pathname)||u.username||u.password||u.hash||!['status','catalog'].includes(u.searchParams.get('action'))||u.searchParams.has('callback'))return Promise.reject(new Error('invalid public calendar URL'));
    const budget=Number(budgetMs);
    if(!Number.isFinite(budget)||budget<=0||budget>20000)return Promise.reject(new Error('invalid calendar budget'));
    const start=Date.now(), clock=root.performance;
    const mono=clock&&typeof clock.now==='function'?clock.now():null;
    const remaining=()=>Math.min(budget-(Date.now()-start),mono===null?budget:budget-(clock.now()-mono));
    function fallback(){
      const left=remaining();
      if(!Number.isFinite(left)||left<=0||left>budget||typeof jsonp!=='function')throw new Error('calendar request expired');
      return Promise.resolve(jsonp(left));
    }
    function within(data){
      const left=remaining();
      if(!Number.isFinite(left)||left<=0||left>budget)throw new Error('calendar request expired');
      return data;
    }
    if(typeof root.fetch!=='function'||typeof root.AbortController!=='function')return Promise.resolve().then(fallback).then(within);
    u.searchParams.set('_',String(Date.now()));
    const controller=new root.AbortController();
    let timer;
    const fetchBudget=Math.min(7000,Math.max(1,Math.floor(budget/2)));
    const timed=new Promise((_,reject)=>{
      timer=setTimeout(()=>{controller.abort();reject(new Error('calendar fetch timeout'));},fetchBudget);
    });
    const request=Promise.resolve().then(()=>root.fetch(u.toString(),{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'follow',signal:controller.signal}));
    // Retry only a failed transport. Invalid HTTP or payload must not be silently replaced.
    return Promise.race([request,timed]).then(response=>{
      if(!response||response.ok!==true)throw new Error('calendar HTTP error');
      return Promise.race([response.json(),timed]);
    },e=>{clearTimeout(timer);return fallback();}).finally(()=>{clearTimeout(timer);}).then(within);
  }
  root.RelaxCalendarRead=Object.freeze({read});
})(window);
