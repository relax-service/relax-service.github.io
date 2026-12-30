/**
 * Shared dynamic counselor cards for the LP series.
 * Fully data-driven; no counselor-specific code or calendar identifiers.
 * The legacy card is shown while the common catalog is disconnected.
 * No purchase requests or form submission occur here.
 */
(function () {
  'use strict';
  var cfg=window.LP_CONFIG && window.LP_CONFIG.catalog;
  var htmlMode=document.documentElement.getAttribute('data-lp-catalog-mode') ||
    document.documentElement.getAttribute('data-mizuki-catalog-mode');
  var extra=!!(cfg&&cfg.placement==='extra');
  var sharedConditions=!!document.querySelector('#people [data-shared-purchase-conditions]');
  // Supplemental cards are mounted outside the existing purchase flow.
  if(extra && (!Array.isArray(cfg.excludedConsultants) || !cfg.excludedConsultants.length))return;
  var container=document.querySelector(extra?'[data-extra-counselors]':'#people .counselors');
  var status=document.getElementById(extra?'extra-catalog-status':'dynamic-catalog-status');
  if(!container||!status)return;
  // Place the common eligible list before the static fallback. Existing DOM nodes
  // stay intact, preserving form handlers, IDs and legacy ticket links.
  if(extra){
    var panel=document.querySelector('#people [data-shared-purchase-conditions]');
    if(panel&&panel.parentNode===container.parentNode&&status.parentNode===container.parentNode){
      panel.after(status);status.after(container);
    }
  }
  var legacy=extra?null:container.querySelector('[data-catalog-legacy]');
  var legacyRates=extra?null:document.querySelector('[data-catalog-legacy-rates]');
  // The shipped HTML keeps the existing route visible even with no JS.
  // An explicitly armed (or unknown) HTML mode hides that route before JS.
  if(!extra && htmlMode==='legacy' && (cfg===undefined || (cfg && cfg.mode==='legacy' && cfg.statusUrl==='')))return;
  if(legacy)legacy.hidden=true;
  if(legacyRates)legacyRates.hidden=true;
  var subject=legacy?'待機予定':'ほかの話し手の待機予定';
  var unavailable=subject+'を取得できません。時間をおいてお試しください。';
  function showUnavailable(){
    status.hidden=false;
    status.textContent=unavailable+' ';
    var retry=document.createElement('button');
    retry.type='button';retry.textContent='再読み込み';
    retry.addEventListener('click',function(){status.hidden=true;refresh();},{once:true});
    status.appendChild(retry);
  }
  if((extra?htmlMode!=='legacy':htmlMode!=='dynamic') || !cfg || cfg.mode!=='dynamic'){
    status.hidden=false;status.textContent=unavailable;
    return;
  }
  var url=typeof cfg.statusUrl==='string'?cfg.statusUrl:'';
  var segment=typeof cfg.segment==='string'?cfg.segment:'';
  var ticketScope=cfg.ticketScope===undefined?'full':cfg.ticketScope;
  var lpId=typeof window.LP_CONFIG.lpId==='string'?window.LP_CONFIG.lpId:'';
  var initialVersion=extra&&ticketScope==='mixed120'&&cfg.menuVersion===3;
  var baseInitialSlot=initialVersion?document.querySelector('[data-initial-base-slot]'):null;
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)||
    !/^[a-z0-9_-]{1,32}$/.test(segment)||!/^LP[0-9]{3,8}$/.test(lpId)||
    (extra?['full','mixed120'].indexOf(ticketScope)<0:['full','standard30','full120'].indexOf(ticketScope)<0)){
    status.hidden=false;status.textContent=unavailable;
    return;
  }
  var legacyNo=legacy?legacy.dataset.counselorId:'';
  var initialForm=legacy&&legacy.querySelector('[data-initial-checkout]');
  var initialFormHome=initialForm&&initialForm.parentNode;
  var realtime=legacy&&legacy.querySelector('.realtime-status');
  var realtimeHome=realtime&&realtime.parentNode;
  if(legacy)delete legacy.dataset.counselorId; // Let the existing realtime script find the visible card.
  status.hidden=true;status.textContent=subject+'を確認しています。';
  var supplementalInitialForms=new Map();
  var requestId=0;
  var suspended=!!document.hidden;
  var expiryTimer=null;
  var maxAge=5*60000;
  var requestBudget=20000;

  function linkAllowed(raw,provider){
    if(typeof raw!=='string')return '';
    try {
      var u=new URL(raw);
      if(u.protocol!=='https:'||u.username||u.password)return '';
      if(provider==='stores' && u.hostname==='relax-s.stores.jp')return u.href;
      if(provider==='stripe' && u.hostname==='buy.stripe.com' && !u.pathname.startsWith('/test_'))return u.href;
    }catch(e){}
    return '';
  }
  function profileAllowed(raw){
    if(typeof raw!=='string')return '';
    try{var u=new URL(raw);return u.protocol==='https:'&&u.hostname==='www.relax-s.com'
      &&!u.username&&!u.password&&!u.port&&!u.search
      &&/^\/(counselor|supporter|fortuneteller)\.html$/.test(u.pathname)?u.href:'';}catch(e){return '';}
  }
  function stripeMenu(person,effectiveScope){
    var expected=effectiveScope==='standard30'?[30]:effectiveScope==='full120'?[30,60,90,120]:
      (effectiveScope==='mixed120' && Array.isArray(person.tickets) && person.tickets.length===4)?[30,60,90,120]:[30,60,90];
    if(!Array.isArray(person.tickets)||person.tickets.length!==expected.length)return null;
    var seen=new Set(),links=new Set(),valid=true;
    var tickets=person.tickets.map(function(t){
      if(!t||!expected.includes(t.durationMinutes)||seen.has(t.durationMinutes)||
        t.amountJpy!==t.durationMinutes*person.minutePrice){valid=false;return null;}
      var link=linkAllowed(t.checkoutUrl,'stripe');
      if(!link){valid=false;return null;}
      var u=new URL(link),refs=u.searchParams.getAll('client_reference_id');
      if(u.port||u.hash||!/^\/[A-Za-z0-9]+$/.test(u.pathname)||links.has(u.pathname)||
        Array.from(u.searchParams.keys()).some(function(k){return k!=='client_reference_id';})||
        refs.length!==1||refs[0]!==person.consultantNo+'_'+lpId){
        valid=false;return null;
      }
      seen.add(t.durationMinutes);links.add(u.pathname);
      return {duration:t.durationMinutes,amount:t.amountJpy,url:link};
    });
    if(!valid)return null;
    return tickets.sort(function(a,b){return a.duration-b.duration;});
  }
  function initialOffer(person){
    var offer=person.initialOffer;
    if(!offer)return null;
    if(offer.durationMinutes!==30||!Number.isInteger(offer.amountJpy)||offer.amountJpy<1||
      (extra&&(![100,150].includes(person.minutePrice)||offer.amountJpy!==person.minutePrice*10)))return null;
    try{
      var u=new URL(offer.eligibilityUrl);
      if(u.protocol!=='https:'||u.hostname!=='script.google.com'||u.port||u.hash||u.username||u.password||
        !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)||
        u.searchParams.get('action')!=='promo'||u.searchParams.get('consultant_no')!==person.consultantNo||
        (extra&&(u.searchParams.get('lp_id')!==lpId||cfg.initialGateUrl!==u.origin+u.pathname))||
        !/^[A-Za-z0-9_-]{1,64}$/.test(u.searchParams.get('lp_id')||'')||
        Array.from(u.searchParams.keys()).sort().join(',')!=='action,consultant_no,lp_id')return null;
      return {url:u.href,amount:offer.amountJpy,endpoint:u.origin+u.pathname,lpId:u.searchParams.get('lp_id')};
    }catch(e){return null;}
  }
  function mediaAllowed(src,type){
    if(typeof src!=='string')return '';
    var pattern=type==='image'? /^\/assets\/images\/[A-Za-z0-9_-]+\.(?:png|jpg|jpeg|webp)$/i
      : /^\/assets\/audio\/[A-Za-z0-9_-]+\.mp3$/;
    return pattern.test(src)?src:'';
  }
  function element(tag,cls,text){
    var node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function appendText(parent,tag,cls,text){var n=element(tag,cls,text);parent.appendChild(n);return n;}
  function waitingWindowEnd(now){
    return now + 7 * 24 * 60 * 60 * 1000;
  }
  function safeSlots(person,now,windowEnd){
    if(!Array.isArray(person.slots))return [];
    var DAY=24*60*60*1000,JST=9*60*60*1000,MINUTE=60*1000;
    var own=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};
    // Authoritative catalog policy takes precedence. An explicitly configured
    // registry override bridges the rollout; absence means true continuous.
    var overrides=typeof cfg!=='undefined'&&cfg&&cfg.waitingScheduleOverrides;
    var policy=own(person,'waitingSchedule')?person.waitingSchedule:
      overrides&&own(overrides,person.consultantNo)?overrides[person.consultantNo]:{mode:'continuous'};
    if(!policy||typeof policy!=='object')return [];
    var daily=policy.mode==='daily-window';
    if(!daily&&policy.mode!=='continuous')return [];
    var parseTime=function(s){
      if(typeof s!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(s))return -1;
      return (Number(s.slice(0,2))*60+Number(s.slice(3,5)))*MINUTE;
    };
    var startLocal=daily?parseTime(policy.startLocal):-1,endLocal=daily?parseTime(policy.endLocal):-1;
    if(daily&&(startLocal<0||endLocal<0||startLocal===endLocal))return [];
    var duration=(endLocal-startLocal+DAY)%DAY;
    var jstTime=function(ms){return ((ms+JST)%DAY+DAY)%DAY;};
    var expanded=[];
    person.slots.forEach(function(slot){
      if(!slot||typeof slot.start!=='string'||typeof slot.end!=='string')return;
      var start=Date.parse(slot.start),end=Date.parse(slot.end);
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return;
      // Do not guess from event length alone. Only an explicit, valid daily
      // policy and matching envelope clocks permits the repeat expansion.
      if(daily&&end-start>=DAY){
        if(jstTime(start)!==startLocal||jstTime(end)!==endLocal||
          (end-start-duration)%DAY!==0)return; // ambiguous long event: omit
        var first=Math.max(0,Math.floor((now-start-duration)/DAY)+1);
        for(var night=start+first*DAY;night+duration<=end&&night<=windowEnd;night+=DAY){
          expanded.push({start:night,end:night+duration});
        }
      }else expanded.push({start:start,end:end});
    });
    var seen=new Set();
    return expanded.filter(function(slot){
      var key=slot.start+':'+slot.end;
      if(slot.end<=now||slot.start>windowEnd||(daily&&seen.has(key)))return false;
      seen.add(key);return true;
    }).sort(function(a,b){return a.start-b.start;}).slice(0,12).map(function(slot){
      return {start:new Date(slot.start),end:new Date(slot.end)};
    });
  }
  function dayLabel(dt){
    return new Intl.DateTimeFormat('ja-JP',{
      timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',weekday:'short'
    }).format(dt);
  }
  function timeLabel(dt){
    return new Intl.DateTimeFormat('ja-JP',{
      timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hour12:false,hourCycle:'h23'
    }).format(dt);
  }
  function dayKey(dt){
    return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(dt);
  }
  function slotLabel(slot){
    var same=dayKey(slot.start)===dayKey(slot.end);
    return dayLabel(slot.start)+' '+timeLabel(slot.start)+'〜'+(same?'':dayLabel(slot.end)+' ')+timeLabel(slot.end);
  }
  function mountInitialForm(host,key,initial){
    if(!host||!window.RelaxInitialCheckout||!initial)return;
    var cached=supplementalInitialForms.get(key),identity=initial.endpoint+'|'+initial.lpId+'|'+initial.amount;
    if(cached&&cached.identity!==identity){window.RelaxInitialCheckout.dispose(cached.form);cached.form.remove();supplementalInitialForms.delete(key);cached=null;}
    if(!cached){
      var form=window.RelaxInitialCheckout.createForm({consultantNo:key,lpId:lpId,amount:initial.amount,endpoint:initial.endpoint});
      if(form){cached={identity:identity,form:form};supplementalInitialForms.set(key,cached);}
    }
    if(cached&&cached.form.parentNode!==host)host.appendChild(cached.form);
  }
  function removeBaseInitial(){
    var cached=supplementalInitialForms.get('0000-3');
    if(cached){if(window.RelaxInitialCheckout)window.RelaxInitialCheckout.dispose(cached.form);cached.form.remove();supplementalInitialForms.delete('0000-3');}
  }
  function reconcileBaseInitial(data,allowInitial){
    if(!baseInitialSlot)return;
    var base=data&&data.baseInitialOffer;
    var initial=allowInitial&&base&&base.consultantNo==='0000-3'&&base.lpId===lpId?initialOffer({consultantNo:'0000-3',minutePrice:100,initialOffer:base}):null;
    if(initial)mountInitialForm(baseInitialSlot,'0000-3',initial);else removeBaseInitial();
  }
  function build(person,now,windowEnd,effectiveScope,allowInitial){
    if(!person||typeof person!=='object'||typeof person.consultantNo!=='string')return null;
    if(!/^[0-9]{2,8}(?:-[0-9]{1,6})?$/.test(person.consultantNo))return null;
    if(extra && (cfg.excludedConsultants.includes(person.consultantNo)||
      person.checkoutProvider!=='stripe'||(!initialVersion&&person.initialOffer)))return null;
    if(!person.displayName || typeof person.displayName!=='string'||person.displayName.length>100)return null;
    if(effectiveScope!=='full' && person.checkoutProvider!=='stripe')return null;
    if(effectiveScope==='standard30' && person.initialOffer)return null;
    // The approved ID asserts private business-number verification without exposing it.
    if(extra && (!cfg.verifiedBusinessConsultants||
      !Object.prototype.hasOwnProperty.call(cfg.verifiedBusinessConsultants,person.consultantNo)||
      cfg.verifiedBusinessConsultants[person.consultantNo]!==true))return null;
    var checkout=linkAllowed(person.checkoutUrl,person.checkoutProvider);
    var menu=person.checkoutProvider==='stripe'?stripeMenu(person,effectiveScope):null;
    var initial=person.checkoutProvider==='stripe'&&(!extra||allowInitial)?initialOffer(person):null;
    var profile=profileAllowed(person.profileUrl);
    var photo=mediaAllowed(person.imagePath,'image'),voice=mediaAllowed(person.audioPath,'audio');
    var rate=person.minutePrice;
    if((person.checkoutProvider==='stripe'?!menu:!checkout)||!photo||
      typeof person.profileUrl!=='string'||(person.profileUrl!==''&&!profile)||
      typeof person.intro!=='string'||!person.intro.trim()||
      typeof person.roleLabel!=='string'||!person.roleLabel.trim()||
      (person.audioPath&&!voice)||!Number.isInteger(rate)||rate<1||rate>10000||
      (!extra&&person.initialOffer&&!initial))return null;
    var slots=safeSlots(person,now,windowEnd);
    if(!slots.length)return null; // No verified future slot; no purchasing.
    var card=element('article','person');
    card.dataset.counselorId=person.consultantNo;
    card.setAttribute('data-catalog-generated','true');
    var top=element('div','person-top'),avatar=element('div','avatar');
    var image=element('img');image.src=photo;image.alt=person.displayName;image.loading='lazy';
    avatar.appendChild(image);top.appendChild(avatar);
    var identity=element('div');
    appendText(identity,'div','person-name',person.displayName);
    appendText(identity,'div','meta',String(person.roleLabel||'話し手').slice(0,100));
    top.appendChild(identity);card.appendChild(top);
    appendText(card,'p','one-line',String(person.intro||'').slice(0,180));
    var details=cfg.publicCardDetails&&cfg.publicCardDetails[person.consultantNo];
    if(details&&details.tags.length){
      var tags=element('div','tags');
      details.tags.forEach(function(t){appendText(tags,'span','tag',t);});
      card.appendChild(tags);
    }
    if(voice){var audioBlock=element('div','voice-sample');
    appendText(audioBlock,'div','voice-native-label','声を聞く');
    var audio=element('audio','voice-native-audio');
    audio.controls=true;audio.playsInline=true;audio.preload='none';audio.src=voice;
    audioBlock.appendChild(audio);card.appendChild(audioBlock);}
    if(details&&details.customerVoice){
      var feedback=element('div','customer-voice');
      feedback.style.cssText='margin:14px 0 2px;padding:13px 14px 12px;background:#FFF8FB;border:1px solid #F0DDE6;border-left:3px solid #C95F8C;border-radius:8px';
      var feedbackLabel=appendText(feedback,'div','customer-voice-label','お客様の声');
      feedbackLabel.style.cssText='font-size:12px;font-weight:700;letter-spacing:.03em;color:#9B486D;margin:0 0 6px';
      var quote=appendText(feedback,'p','customer-voice-quote',details.customerVoice);
      quote.style.cssText='font-family:"Noto Serif JP",serif;font-size:14px;line-height:1.78;color:#403A3D;margin:0';
      card.appendChild(feedback);
    }
    var schedule=element('div','schedule');
    if(person.consultantNo===legacyNo&&realtime)schedule.appendChild(realtime);
    else {
      var next=element('div','realtime-status');
      // A calendar slot is a plan, not proof the person is actually on the phone.
      appendText(next,'div','realtime-status-label',slots[0].start.getTime()<=now?'現在の待機予定':'次にお話できる予定');
      appendText(next,'div','realtime-status-time',slotLabel(slots[0]));
      schedule.appendChild(next);
    }
    var title=element('div','schedule-head');appendText(title,'b','','今後1週間の予定');schedule.appendChild(title);
    var ul=element('ul','schedule-list');
    slots.forEach(function(s){appendText(ul,'li','',slotLabel(s));});
    schedule.appendChild(ul);card.appendChild(schedule);
    if(profile){
      var more=appendText(card,'a','profile-link','詳しいプロフィール');
      more.href=profile;more.target='_blank';more.rel='noopener noreferrer';
    }
    // Business-number verification is a readiness gate; checkout and purchase confirmation provide it to customers.
    var purchase=element('div','purchase-block');
    appendText(purchase,'div','purchase-label','ご利用時間を選ぶ');
    if(extra){
      if(!sharedConditions){
        appendText(purchase,'div','purchase-legal','18歳以上の方が対象です。有効期限は購入日から6か月です。');
        var conditions=appendText(purchase,'a','profile-link','購入条件の詳細を確認');conditions.href='#footer-links';
      }
    }
    // Stripe buttons already show exact totals; retain rate information for non-Stripe checkout only.
    if(!menu)appendText(purchase,'p','purchase-note','料金：1分'+rate.toLocaleString('ja-JP')+'円（30分'+(rate*30).toLocaleString('ja-JP')+'円）');
    if(menu){
      if(initial&&initial.lpId===lpId&&person.consultantNo===legacyNo&&initialForm&&
        initialForm.dataset.consultantNo===legacyNo&&initialForm.dataset.actionUrl===initial.endpoint&&
        initialForm.dataset.lpId===initial.lpId&&Number(initialForm.dataset.initialAmount)===initial.amount){
        // Reuse the bound form so refreshes retain the typed phone and submit handler.
        purchase.appendChild(initialForm);
      }
      if(extra&&initial)mountInitialForm(purchase,person.consultantNo,initial);
      var divider=element('div','purchase-divider');appendText(divider,'span','','チケット');purchase.appendChild(divider);
      // All ticket counts use the same time/price layout, sizing and grid as the legacy four-ticket menu.
      var options=element('div','ticket-options ticket-options--four');
      options.setAttribute('aria-label',person.displayName+'のチケット');
      menu.forEach(function(t){
        var label=t.duration+'分', cost=t.amount.toLocaleString('ja-JP')+'円';
        var action=appendText(options,'a','cta','');
        appendText(action,'span','',label);
        appendText(action,'small','',cost);
        action.setAttribute('aria-label',label+' '+cost);
        action.href=t.url;action.target='_blank';action.rel='noopener noreferrer';
      });
      purchase.appendChild(options);
      if(!extra&&initial&&initial.lpId===lpId&&person.consultantNo!==legacyNo){
        var gate=appendText(purchase,'a','profile-link','初回30分 '+initial.amount.toLocaleString('ja-JP')+'円の対象確認へ');
        gate.href=initial.url;gate.target='_blank';gate.rel='noopener noreferrer';
      }
    }else{
      var action=appendText(purchase,'a','cta','STORESでチケットを選ぶ');
      action.href=checkout;action.target='_blank';action.rel='noopener noreferrer';
    }
    if(!sharedConditions)appendText(purchase,'p','purchase-note','料金と利用条件は、購入画面でご確認ください。');
    if(legacy&&person.consultantNo===legacyNo){
      legacy.querySelectorAll('.fee-note, .purchase-legal').forEach(function(note){
        purchase.appendChild(note.cloneNode(true));
      });
    }
    card.appendChild(purchase);
    return card;
  }
  function clearDynamic(){
    if(initialFormHome&&initialForm.parentNode!==initialFormHome)initialFormHome.appendChild(initialForm);
    // Keep the original IDs available to the existing LINE WORKS status renderer.
    if(realtimeHome&&realtime.parentNode!==realtimeHome)realtimeHome.prepend(realtime);
    container.querySelectorAll('[data-catalog-generated="true"]').forEach(function(n){n.remove();});
  }
  function pruneInitialForms(){
    supplementalInitialForms.forEach(function(cached,key){if(!cached.form.isConnected){if(window.RelaxInitialCheckout)window.RelaxInitialCheckout.dispose(cached.form);supplementalInitialForms.delete(key);}});
  }
  function forgetDynamic(){
    clearTimeout(expiryTimer);expiryTimer=null;
    clearDynamic();removeBaseInitial();pruneInitialForms();
  }
  function render(data,deadline,fromVersion3){
    var now=Date.now();
    var activeElement=document.activeElement;
    var initialFocus=initialForm&&activeElement&&initialForm.contains(activeElement)?activeElement:null;
    var supplementalFocus=activeElement&&Array.from(supplementalInitialForms.values()).some(function(c){return c.form.contains(activeElement);})?activeElement:null;
    clearTimeout(expiryTimer);expiryTimer=null;clearDynamic();
    var effectiveScope=data&&data.ticketScope===undefined?'full':data&&data.ticketScope;
    var compatible=effectiveScope===ticketScope||(ticketScope==='mixed120'&&effectiveScope==='full');
    if(!data||data.schema!=='relax-public-catalog-v1'||data.ok!==true||data.segment!==segment
      ||!compatible
      ||!Array.isArray(data.counselors)||data.counselors.length>100
      ||!Number.isFinite(Date.parse(data.refreshedAt))
      ||Math.abs(now-Date.parse(data.refreshedAt))>=maxAge
      ||(deadline!==undefined&&deadline<=now)){
      removeBaseInitial();pruneInitialForms();showUnavailable();
      return;
    }
    // A pending request must not extend the life of an older snapshot.
    // Retain this deadline on timer/visibility rechecks, including clock skew.
    deadline=deadline===undefined?Math.min(now+maxAge,Date.parse(data.refreshedAt)+maxAge):deadline;
    var nextExpiry=deadline;
    var allowInitial=initialVersion&&fromVersion3===true&&data.menuVersion===3&&effectiveScope==='mixed120';
    reconcileBaseInitial(data,allowInitial);
    var seen=new Set(Array.from(container.querySelectorAll('.person[data-counselor-id]'))
      .map(function(c){return c.dataset.counselorId;}));
    var fragment=document.createDocumentFragment(),added=0;
    var windowEnd=waitingWindowEnd(now);
    var preference=Array.isArray(cfg.preferredConsultants)?cfg.preferredConsultants:[];
    // Standard preference uses only approved public IDs. Unranked ties are resolved
    // using the next valid waiting slot and ID; no schedule-change penalty.
    var rank=function(p){var i=preference.indexOf(p&&p.consultantNo);return i<0?preference.length:i;};
    var nextStart=function(p){var slots=p?safeSlots(p,now,windowEnd):[];return slots.length?slots[0].start.getTime():Infinity;};
    var ordered=data.counselors.slice().sort(function(a,b){
      return rank(a)-rank(b)||nextStart(a)-nextStart(b)||String(a&&a.consultantNo||'').localeCompare(String(b&&b.consultantNo||''),'en');
    });
    ordered.forEach(function(p){
      if(!p||seen.has(p.consultantNo))return;
      var card=build(p,now,windowEnd,effectiveScope,allowInitial);
      if(card){seen.add(p.consultantNo);fragment.appendChild(card);added++;
        safeSlots(p,now,windowEnd).forEach(function(s){nextExpiry=Math.min(nextExpiry,s.end.getTime());if(s.start.getTime()>now)nextExpiry=Math.min(nextExpiry,s.start.getTime());});
      }
    });
    container.appendChild(fragment);pruneInitialForms();
    if(initialFocus&&initialForm.parentNode!==initialFormHome)initialFocus.focus({preventScroll:true});
    if(supplementalFocus&&supplementalFocus.isConnected)supplementalFocus.focus({preventScroll:true});
    status.hidden=true;
    status.textContent=added?'':'現在、'+subject+'はありません。';
    // Expire ended slots and stale purchasing even without a network response.
    expiryTimer=setTimeout(function(){render(data,deadline,fromVersion3);},Math.max(1,nextExpiry-now));
  }
  // Keep old readers unversioned; opt in only for the configured mixed120 menu.
  var catalogBaseUrl=url+'?action=catalog&segment='+encodeURIComponent(segment);
  var legacyRequestUrl=catalogBaseUrl+(ticketScope==='mixed120'?'&menu_version=2':'');
  var catalogRequestUrl=initialVersion?catalogBaseUrl+'&menu_version=3':legacyRequestUrl;
  function jsonp(budget,targetUrl){
    return new Promise(function(resolve,reject){
      var cb='__relaxCatalog_'+Date.now()+'_'+Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g,'');
      var tag=document.createElement('script'),done=false;
      var timeout=setTimeout(function(){finish(new Error('timeout'),undefined,true);},budget||requestBudget);
      function finish(error,data,allowLateResponse){
        if(done)return;done=true;
        clearTimeout(timeout);
        if(allowLateResponse){
          // Google can finish a removed script after the request has expired.
          // Absorb that response without restoring old cards or purchase links.
          window[cb]=function(){};
          setTimeout(function(){try{delete window[cb];}catch(ignore){}},60000);
        }else{
          try{delete window[cb];}catch(ignore){}
        }
        tag.remove();
        if(error)reject(error);else resolve(data);
      }
      window[cb]=function(payload){finish(null,payload);};
      tag.onerror=function(){finish(new Error('unavailable'));};
      tag.src=(targetUrl||catalogRequestUrl)+'&callback='+encodeURIComponent(cb)+'&_='+Date.now();
      document.head.appendChild(tag);
    });
  }
  function refresh(){
    if(suspended||document.hidden)return;
    var seq=++requestId;
    var started=Date.now();
    var clock=window.performance;
    var monotonicStart=clock&&typeof clock.now==='function'?clock.now():null;
    function current(){return seq===requestId&&!suspended&&!document.hidden;}
    function failed(){if(current()){forgetDynamic();showUnavailable();}}
    var read=window.RelaxCalendarRead;
    function request(target,budget){return read?read.read(target,budget,function(b){return jsonp(b,target);}):jsonp(budget,target);}
    function complete(data,fromVersion3){
      if(!current())return;
      // A queued callback can run before an overdue timer. Check again at display time.
      // Wall time covers device sleep; the monotonic reading covers clock adjustments.
      var wallAge=Date.now()-started;
      var elapsed=monotonicStart===null?wallAge:clock.now()-monotonicStart;
      if(!(wallAge>=0&&wallAge<requestBudget&&elapsed>=0&&elapsed<requestBudget)){failed();return;}
      render(data,undefined,fromVersion3);
    }
    var fallbackUsed=false;
    function fallback(){
      if(!current()||!initialVersion||fallbackUsed){failed();return;}
      fallbackUsed=true;
      var elapsed=Math.max(Date.now()-started,monotonicStart===null?0:clock.now()-monotonicStart);
      var remaining=requestBudget-elapsed;
      if(!(remaining>0&&remaining<=requestBudget)){failed();return;}
      request(legacyRequestUrl,remaining).then(function(data){complete(data,false);},failed);
    }
    request(catalogRequestUrl,requestBudget).then(function(data){
      if(initialVersion&&data&&data.schema==='relax-public-catalog-v1'&&data.ok===false){fallback();return;}
      complete(data,initialVersion);
    },function(){if(initialVersion)fallback();else failed();});
  }
  function suspend(){
    suspended=true;
    ++requestId; // Invalidate responses started before hiding or leaving.
    forgetDynamic();
    status.textContent=subject+'を確認しています。';
  }
  function resume(){
    if(document.hidden||!suspended)return;
    suspended=false;
    refresh(); // Show only a new response; do not reuse pre-departure cards.
  }
  refresh();
  window.setInterval(refresh,60000);
  document.addEventListener('visibilitychange',function(){if(document.hidden)suspend();else resume();});
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',resume);
})();
