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

  const bindings=new WeakMap();
  let nextIndex=0;
  function setup(form,index){
    if(bindings.has(form))return;
    index=++nextIndex;
    const phone=form.querySelector("[data-initial-phone]");
    const submit=form.querySelector("[data-initial-submit]");
    const status=form.querySelector("[data-initial-status]");
    const actionUrl=form.getAttribute("data-action-url")||"";
    const consultantNo=form.getAttribute("data-consultant-no")||"";
    const lpId=form.getAttribute("data-lp-id")||"";
    const amount=Number(form.getAttribute("data-initial-amount"));
    if(!phone||!submit||!status||!actionUrl||!/^([0-9]{4})(?:-[0-9]+)?$/.test(consultantNo)||!/^LP[0-9]{3,8}$/.test(lpId)||![1000,1500].includes(amount))return;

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

    function onSubmit(e){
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
    }

    function onMessage(e){
      const attempt=pending;
      if(!attempt||!trustedOrigin(e.origin))return;
      if(!form.isConnected){finishAttempt(attempt);return;}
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
          stripeUrlOk=u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(u.hostname==="checkout.stripe.com"||u.hostname==="buy.stripe.com");
        }catch(_){}
      }
      if(stripeUrlOk){
        status.textContent="Stripeへ移動します…";
        if(typeof window.relaxTrack==="function"){
          window.relaxTrack("checkout_start",{consultant_no:consultantNo,ticket_kind:"initial",duration:30,amount:amount});
        }
        window.location.assign(data.checkoutUrl);
        return;
      }

      submit.disabled=false;
      status.textContent=data.message||"確認できませんでした。時間をおいて再度お試しください。";
    }
    form.addEventListener("submit",onSubmit);
    window.addEventListener("message",onMessage);
    bindings.set(form,function(){
      if(pending)finishAttempt(pending);
      form.removeEventListener("submit",onSubmit);
      window.removeEventListener("message",onMessage);
      bindings.delete(form);
      phone.disabled=true;submit.disabled=true;
    });
    // Keep native submission unavailable unless both listeners were installed.
    // Other pages keep their existing initialization behavior.
    if(armRequired){
      status.textContent="";
      phone.disabled=false;
      submit.disabled=false;
    }
  }

  function createForm(spec){
    const cfg=window.LP_CONFIG&&window.LP_CONFIG.catalog;
    if(!cfg||cfg.menuVersion!==3||!spec||spec.endpoint!==cfg.initialGateUrl||
      spec.lpId!==window.LP_CONFIG.lpId||!/^LP[0-9]{3,8}$/.test(spec.lpId)||
      !/^[0-9]{4}(?:-[0-9]+)?$/.test(spec.consultantNo)||![1000,1500].includes(spec.amount)||
      !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(spec.endpoint)||
      !window.RELAX_PAYMENT_POLICY||window.RELAX_PAYMENT_POLICY.mode!=="initial_discount")return null;
    const form=document.createElement("form");form.className="first-ticket-form";
    const key="series-initial-"+spec.consultantNo+"-"+spec.lpId;
    form.id=key;form.noValidate=true;
    [["data-initial-checkout",""],["data-initial-amount",String(spec.amount)],["data-consultant-no",spec.consultantNo],
     ["data-lp-id",spec.lpId],["data-action-url",spec.endpoint]].forEach(([k,v])=>form.setAttribute(k,v));
    const label=document.createElement("label");label.htmlFor=key+"-phone";label.textContent="初回限定チケットをご利用の方";
    const phone=document.createElement("input");phone.id=key+"-phone";phone.type="tel";phone.inputMode="tel";
    phone.autocomplete="tel";phone.placeholder="09012345678";phone.required=true;phone.disabled=true;
    phone.setAttribute("data-initial-phone","");phone.setAttribute("data-initial-arm-required","1");
    phone.setAttribute("aria-describedby",key+"-note "+key+"-status");
    const submit=document.createElement("button");submit.className="cta first-ticket-submit";submit.type="submit";submit.disabled=true;
    submit.setAttribute("data-initial-submit","");
    const span=document.createElement("span");span.textContent="初回限定30分";
    const amount=document.createElement("small");amount.textContent=spec.amount.toLocaleString("ja-JP")+"円";submit.append(span,amount);
    const note=document.createElement("p");note.id=key+"-note";note.className="first-ticket-note";
    note.textContent="この相談員の初回割引をまだ使っていない方が対象です。電話番号で確認し、対象の方は購入に進めます。";
    const status=document.createElement("p");status.id=key+"-status";status.className="first-ticket-status";
    status.setAttribute("data-initial-status","");status.setAttribute("aria-live","polite");
    status.textContent="初回券の確認を利用できない場合は、時間をおいてページを開き直してください。";
    form.append(label,phone,submit,note,status);setup(form);
    return bindings.has(form)?form:null;
  }
  function dispose(form){const cleanup=bindings.get(form);if(cleanup)cleanup();}
  window.RelaxInitialCheckout=Object.freeze({createForm,dispose});

  document.addEventListener("DOMContentLoaded",function(){
    const policy=window.RELAX_PAYMENT_POLICY||{};
    if(policy.mode==="regular_only") return;
    document.querySelectorAll("[data-initial-checkout]").forEach(setup);
    // Base male forms are mounted by the fresh v3 catalog renderer; never arm from static defaults.
  });
})();
