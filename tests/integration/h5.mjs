import { newIso, defaultPart, layoutIso, TYPES, mountPart, upAng } from '../../src/isoModel.js';
import { isoPDF } from '../../src/isoDraw.js';
import { defaultKanal } from '../../src/isoModel.js';
let n=0;
for (const kind of ['rund','eckig']) for (const host of ['straight','elbow','tee','reducer','tank','kappe','torect','torund','flat']) {
  if (!TYPES[kind][host]) continue;
  for (const bang of [90,50]) for (const steh of [true,false]) for (const sfq of ['q','l']) for (const ang of [0,90,180]) {
  try {
    const iso=newIso(kind+host,kind); let l=layoutIso(iso);
    const a=defaultPart(iso,host,l.ports.get('start')); a.from='start'; iso.parts.push(a); l=layoutIso(iso);
    const he=l.entries[0];
    const st=mountPart(iso,l,{id:a.id,x:200,ang,t:0,bang}); if(!st) continue; st.sn=true; st.sfq=sfq; iso.parts.push(st);
    const site={name:'t',kanal:{...defaultKanal(),stehfalz:steh}};
    await isoPDF(site,[iso],0,{parts:true}); n++;
  } catch(e){ console.log(kind,host,bang,steh,sfq,ang,'FEHLER',e.stack.split('\n').slice(0,4).join(' | ')); }
}}
console.log('ok',n);
