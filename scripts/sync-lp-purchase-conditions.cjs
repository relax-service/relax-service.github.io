'use strict';
// Static generation preserves purchase information even if JS or network fails.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'assets/components/lp-purchase-conditions.html'),'utf8').trimEnd();
const start='<!-- shared-lp-purchase-conditions:start -->',end='<!-- shared-lp-purchase-conditions:end -->';
const block=start+'\n'+source+'\n'+end;
const anchor='<p class="muted">待機予定を確認してから、ご希望の時間をお選びください。</p>';
const write=process.argv[2]==='--write';
if(!write&&process.argv[2]!=='--check'){console.error('Use --check or --write');process.exit(2);}
const pages=fs.readdirSync(path.join(root,'story'),{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>path.join(root,'story',d.name,'index.html')).filter(p=>fs.existsSync(p)).filter(p=>{const s=fs.readFileSync(p,'utf8');return s.includes('id="people"')&&s.includes('lp-counselor-catalog.js');});
if(!pages.length)throw Error('No LP pages found');
let failures=0;
for(const p of pages){
 let s=fs.readFileSync(p,'utf8');
 const a=s.indexOf(start),b=s.indexOf(end);
 if(a===-1||b<a||s.indexOf(start,a+start.length)!==-1||s.indexOf(end,b+end.length)!==-1||a<s.indexOf(anchor)+anchor.length){
   console.error('Invalid or missing shared panel marker:',path.relative(root,p));failures++;continue;
 }
 const next=s.slice(0,a)+block+s.slice(b+end.length);
 if(next!==s){if(write)fs.writeFileSync(p,next,'utf8');else{console.error('Stale shared panel:',path.relative(root,p));failures++;}}
 if(!next.includes('/assets/css/lp-purchase-conditions.css')||next.split('data-shared-purchase-conditions').length!==2){console.error('Missing shared stylesheet or duplicate panel:',path.relative(root,p));failures++;}
}
if(failures)process.exitCode=1;else console.log('Shared purchase panel checked:',pages.length,'LPs');
