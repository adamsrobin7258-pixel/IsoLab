import { newIso, defaultPart, layoutIso, setKanalCtx, defaultKanal, partDims, partFacts, stehFlanges } from '../../src/isoModel.js';
import { buildScene, primsToSVG, pickRot, isoPDF, isoRows, PDF_WARN } from '../../src/isoDraw.js';
import fs from 'fs';
const OUT = 'tests/.build/out'; fs.mkdirSync(OUT, { recursive: true }); // Pfad fuer das Projekt (einzige Aenderung am Original)
const kn={...defaultKanal(),stehfalz:true,stehH:20}; setKanalCtx(kn);
let html=''; const isos=[];
const cases=[{sides:true,sd:[{b:30,dir:'in',ang:90},{b:30,dir:'in',ang:90},{b:50,dir:'out',ang:90},{b:30,dir:'in',ang:90}]}, {}, {b:50,dir:'in',ang:90}, {sides:true, sd:[{b:30,dir:'out',ang:90},{b:50,dir:'in',ang:90},{b:20,dir:'out',ang:120},{b:0,dir:'out',ang:90}]}];
for (const c of cases) {
  const iso=newIso('K','eckig'); iso.size={w:400,h:300}; let l=layoutIso(iso);
  const a=defaultPart(iso,'straight',l.ports.get('start')); a.from='start'; a.len=600; iso.parts.push(a); l=layoutIso(iso);
  const k=defaultPart(iso,'kantung',l.ports.get(a.id+':a')); k.from=a.id+':a'; Object.assign(k,c); iso.parts.push(k); isos.push(iso);
  const L=layoutIso(iso); const e=L.entries.find(q=>q.part.id===a.id);
  console.log(isoRows(iso,L).map(r=>r[0]+':'+r[1]).join(','), '| facts:', partFacts(iso,e,kn,L).filter(x=>/Kantung|Stehfalz/.test(x[0])).map(x=>x.join('=')).join(' ; '), '| stehFl at end:', stehFlanges(L,kn).filter(f=>f.part===a.id).length);
  for (const only of [true,false]) {
    const sc=buildScene(iso,L,{rot:only?pickRot(e,0):0,kanal:kn,ports:false,collide:false,...(only?{only:a.id,partDims:true}:{})}); const bb=sc.bbox;
    html+=`<div style="display:inline-block"><svg xmlns="http://www.w3.org/2000/svg" viewBox="${bb[0]-20} ${bb[1]-20} ${bb[2]-bb[0]+40} ${bb[3]-bb[1]+40}" width="620" height="440" style="background:#fff;border:1px solid #ccc">${primsToSVG(sc.prims)}</svg></div>`;
  }
}
fs.writeFileSync(OUT+'/kant2.html',`<body>${html}</body>`);
const b=isoPDF({name:'t',kanal:kn},isos,0,{parts:true}); fs.writeFileSync(OUT+'/kant2.pdf',Buffer.from(await b.arrayBuffer())); console.log('pdf ok',PDF_WARN);
