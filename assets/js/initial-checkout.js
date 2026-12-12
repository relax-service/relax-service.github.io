(function(){
  "use strict";

  function normalizePhone(v){
    let d=String(v||"").replace(/\D/g,"");
    if(d.indexOf("81")===0&&d.length>=11)d="0"+d.slice(2);
    return /^0\d{9,10}$/.test(d)?d:"";
  }

  function trustedOrigin(origin){
    try{
      const u=new URL(origin);
      return u.protocol==="https:"&&(
        u.hostname==="script.google.com"||
        u.hostname==="script.googleusercontent.com"||
        u.hostname.endsWith(".googleusercontent.com")
      );
    }catch(_){return false}
  }

  function isCheckoutReply(source,frameWindow){
    // Apps Script HTMLService can post from an iframe nested inside the target frame.
    try{
      while(source&&source!==window){
        if(source===frameWindow)return true;
        const parent=source.parent;
        if(parent===source)return false;
        source=parent;
      }
    }catch(_){}
    return false;
  }

  function setup(form,index){
    const phone=form.querySelector("[data-initial-phone]");
    const submit=form.querySelector("[data-initial-submit]");
    const status=form.querySelector("[data-initial-status]");
    const actionUrl=form.getAttribute("data-action-url")||"";
    const consultantNo=form.getAttribute("data-consultant-no")||"";
    const lpId=form.getAttribute("data-lp-id")||"";
    if(!phone||!submit||!status||!actionUrl||!consultantNo||!lpId)return;

    const armRequired=phone.dataset && phone.dataset.initialArmRequired==="1";
    if(armRequired && (!window.RELAX_PAYMENT_POLICY || window.RELAX_PAYMENT_POLICY.mode!=="initial_discount" ||
      !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(actionUrl)))return;
    const timeoutMs=20000;
    let pending=null;
    let sequence=0;

    function finishAttempt(attempt){
      if(pending!==attempt)return false;
      pending=null;
      clearTimeout(attempt.timer);
      attempt.frame.remove();
      return true;
    }

    function expireAttempt(attempt){
      if(!finishAttempt(attempt))return;
      submit.disabled=false;
      status.textContent="確認に時間がかかっています。もう一度お試しください。";
    }

    form.addEventListener("submit",function(e){
      e.preventDefault();
      if(pending||submit.disabled||(armRequired&&phone.disabled))return;
      const normalized=normalizePhone(phone.value);
      if(!normalized){
        status.textContent="電話番号をご確認ください。";
        phone.focus();
        return;
      }

      const frame=document.createElement("iframe");
      frame.name="stripe-gate-frame-"+index+"-"+(++sequence);
      frame.title="初回購入確認";
      frame.className="gate-frame";
      document.body.appendChild(frame);

      const post=document.createElement("form");
      post.method="post";
      post.action=actionUrl;
      post.target=frame.name;
      post.hidden=true;
      [
        ["action","promo"],
        ["embed","1"],
        ["consultant_no",consultantNo],
        ["lp_id",lpId],
        ["phone",normalized],
        ["parent_origin",window.location.origin]
      ].forEach(function(pair){
        const input=document.createElement("input");
        input.type="hidden";
        input.name=pair[0];
        input.value=pair[1];
        post.appendChild(input);
      });
      document.body.appendChild(post);

      submit.disabled=true;
      status.textContent="初回対象を確認しています…";
      const attempt={frame,deadline:Date.now()+timeoutMs,timer:null};
      pending=attempt;
      attempt.timer=setTimeout(function(){expireAttempt(attempt);},timeoutMs);
      post.submit();
      setTimeout(function(){post.remove();},1000);
    });

    window.addEventListener("message",function(e){
      const attempt=pending;
      if(!attempt||!trustedOrigin(e.origin))return;
      const data=e.data||{};
      if(data.source!=="relax-stripe-gas"||!isCheckoutReply(e.source,attempt.frame.contentWindow))return;
      if(Date.now()>=attempt.deadline){
        expireAttempt(attempt);
        return;
      }
      finishAttempt(attempt);

      let stripeUrlOk=false;
      if(data.ok&&typeof data.checkoutUrl==="string"){
        try{
          const u=new URL(data.checkoutUrl);
          stripeUrlOk=u.protocol==="https:"&&(u.hostname==="checkout.stripe.com"||u.hostname==="buy.stripe.com");
        }catch(_){}
      }
      if(stripeUrlOk){
        status.textContent="Stripeへ移動します…";
        if(typeof window.relaxTrack==="function"){
          window.relaxTrack("checkout_start",{consultant_no:consultantNo,ticket_kind:"initial",duration:30,amount:1000});
        }
        window.location.assign(data.checkoutUrl);
        return;
      }

      submit.disabled=false;
      status.textContent=data.message||"確認できませんでした。時間をおいて再度お試しください。";
    });
    // Keep native submission unavailable unless both listeners were installed.
    // Other pages keep their existing initialization behavior.
    if(armRequired){
      status.textContent="";
      phone.disabled=false;
      submit.disabled=false;
    }
  }

  document.addEventListener("DOMContentLoaded",function(){
    const policy=window.RELAX_PAYMENT_POLICY||{};
    if(policy.mode==="regular_only") return;
    document.querySelectorAll("[data-initial-checkout]").forEach(setup);
  });
})();
