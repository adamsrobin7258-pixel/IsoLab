import { newIso, defaultPart, layoutIso, TYPES, defaultKanal, mountPart, MOUNT_HOSTS } from '../../src/isoModel.js';
import { isoPDF } from '../../src/isoDraw.js';
let seed=7; const R=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
const pick=a=>a[Math.floor(R()*a.length)];
let n=0,bad=new Map();
for (let it=0; it<150; it++) {
  const kind=pick(['rund','eckig']); const iso=newIso('r'+it,kind);
  try {
    let key='start';
    for (let k=0;k<5;k++){
      const l=layoutIso(iso); const port=l.ports.get(key); if(!port) break;
      const rect = port.size.w!=null; const ts=Object.keys(TYPES[rect?'eckig':'rund']).filter(t=>t!=='stutzen');
      const t=pick(ts); const a=defaultPart(iso,t,port); a.from=key; iso.parts.push(a);
      const l2=layoutIso(iso); const nk=[...l2.ports.keys()].filter(q=>q.startsWith(a.id)); key=nk.length?pick(nk):'start';
    }
    for (let k=0;k<2;k++){ const l=layoutIso(iso); const hs=l.entries.filter(e=>MOUNT_HOSTS&&MOUNT_HOSTS.includes(e.part.type)); if(!hs.length) break; const h=pick(hs);
      const st=mountPart(iso,l,{id:h.part.id,x:Math.round(R()*300),ang:pick([0,90,180,270]),t:0,bang:pick([90,60,120])}); if(st){ st.sn=R()<0.5; st.sfq=pick(['q','l']); iso.parts.push(st);} }
    const site={name:'t',kanal:{...defaultKanal(),stehfalz:R()<0.5}};
    await isoPDF(site,[iso],pick([0,0.7,2]),{parts:true}); n++;
  } catch(e){ const m=e.stack.split('\n').slice(0,3).join(' | ').slice(0,300); bad.set(m,(bad.get(m)||0)+1); }
}
console.log('ok',n); for (const [m,c] of bad) console.log(c,m);
