/* Candidate only: no live URL or phone. One registry for all LPs. */
(function(root){
  "use strict";
  const path=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  const segmentPattern=/^[a-z0-9_-]{1,32}$/;
  const lpPattern=/^LP[0-9]{3,8}$/;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  function configure(base, registry){
    if(!base)return base;
    const {catalog,...original}=base;
    const segments=registry&&registry.segments;
    if(!lpPattern.test(base.lpId||"")||!segments||!own(segments,base.lpId))return Object.freeze(original);
    const row=segments[base.lpId];
    // An explicitly enabled, independently approved segment only. Never fall back to a different LP.
    if(!row||row.enabled!==true||!path.test(registry.statusUrl||"")||!segmentPattern.test(row.segment||""))return Object.freeze(original);
    const ticketScope=row.ticketScope===undefined?"full":row.ticketScope;
    if(!["full","mixed120"].includes(ticketScope))return Object.freeze(original);
    const duplicates=Object.values(segments).filter(x=>x&&x.enabled===true&&x.segment===row.segment);
    if(duplicates.length!==1)return Object.freeze(original);
    const initialGateUrl=row.menuVersion===3&&path.test(registry.initialGateUrl||'')?registry.initialGateUrl:'';
    const menuVersion=ticketScope==='mixed120'&&initialGateUrl?3:undefined;
    const excluded=Array.isArray(row.excludedConsultants)?row.excludedConsultants.slice():[];
    if(!excluded.length||!excluded.every(x=>typeof x==="string"&&/^[0-9]{2,8}(?:-[0-9]{1,6})?$/.test(x)))return Object.freeze(original);
    const phones=Object.create(null);
    for(const [no,p] of Object.entries(registry.publicBusinessPhones||{})){
      if(/^[0-9]{2,8}(?:-[0-9]{1,6})?$/.test(no)&&typeof p==="string"&&/^0[0-9]{1,4}-[0-9]{1,4}-[0-9]{4}$/.test(p)&&/^0[0-9]{9,10}$/.test(p.replace(/-/g,"")))phones[no]=p;
    }
    // Optional published profile content only; never affects purchasing eligibility.
    const details=Object.create(null);
    for(const [no,d] of Object.entries(registry.publicCardDetails||{})){
      if(!own(phones,no)||excluded.includes(no)||!d||typeof d!=="object")continue;
      const tags=Array.isArray(d.tags)?[...new Set(d.tags.filter(t=>typeof t==="string"&&t.trim()&&t.length<=40).map(t=>t.trim()))].slice(0,6):[];
      const customerVoice=typeof d.customerVoice==="string"&&d.customerVoice.trim()&&d.customerVoice.length<=300?d.customerVoice.trim():"";
      details[no]=Object.freeze({tags:Object.freeze(tags),customerVoice});
    }
    const preference=Array.isArray(registry.preferredConsultants)?[...new Set(registry.preferredConsultants.filter(no=>typeof no==="string"&&own(phones,no)&&!excluded.includes(no)))]:[];
    return Object.freeze({...original,catalog:Object.freeze({
      mode:"dynamic",placement:"extra",statusUrl:registry.statusUrl,segment:row.segment,
      ticketScope:ticketScope,menuVersion,initialGateUrl,excludedConsultants:Object.freeze(excluded),publicBusinessPhones:Object.freeze(phones),preferredConsultants:Object.freeze(preference),publicCardDetails:Object.freeze(details)
    })});
  }
  root.RelaxSeriesCatalog=Object.freeze({configure});
  if(root.LP_CONFIG)root.LP_CONFIG=configure(root.LP_CONFIG,root.RELAX_SERIES_CATALOG_SETTINGS);
})(typeof window!=="undefined"?window:globalThis);
