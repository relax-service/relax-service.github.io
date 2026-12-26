/* 120-minute series opt-in, loaded by current HTML only. The legacy registry stays unchanged. */
(function(root){
  'use strict';
  var registry=root.RELAX_SERIES_CATALOG_SETTINGS;
  if(!registry||!registry.segments)return;
  var segments=Object.create(null);
  Object.keys(registry.segments).forEach(function(id){
    var row=registry.segments[id];
    segments[id]=row&&row.enabled===true&&
      (row.ticketScope===undefined||row.ticketScope==='full'||row.ticketScope==='mixed120')
      ?Object.freeze(Object.assign({},row,{ticketScope:'mixed120'})):row;
  });
  root.RELAX_SERIES_CATALOG_SETTINGS=Object.freeze(Object.assign({},registry,{segments:Object.freeze(segments)}));
})(window);
