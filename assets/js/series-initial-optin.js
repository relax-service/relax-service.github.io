/* Initial offer series opt-in. Keep disabled until the payment GAS and each approval are verified. */
(function(root){
  'use strict';
  const settings=Object.freeze({enabled:true,initialGateUrl:"https://script.google.com/macros/s/AKfycbyuumB90EbJS9sesozUegcU6GgNjyPPmqKbL3ztT37lqw7tOjkDwL4-ysuvNX4xsSWS6w/exec"});
  const registry=root.RELAX_SERIES_CATALOG_SETTINGS;
  if(!settings.enabled||!registry||!registry.segments||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(settings.initialGateUrl))return;
  const segments=Object.create(null);
  Object.keys(registry.segments).forEach(function(id){
    const row=registry.segments[id];
    segments[id]=row&&row.enabled===true&&row.ticketScope==='mixed120'
      ?Object.freeze(Object.assign({},row,{menuVersion:3})):row;
  });
  root.RELAX_SERIES_CATALOG_SETTINGS=Object.freeze(Object.assign({},registry,{initialGateUrl:settings.initialGateUrl,segments:Object.freeze(segments)}));
})(window);
