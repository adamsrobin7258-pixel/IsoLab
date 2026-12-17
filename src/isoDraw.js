// Isometrische Darstellung (SVG / PDF) der Isometrie-Teile: Blechmantel, Maße, Nahtlage
import { appendOrderSheets } from './orderSheets';
import { jsPDF } from 'jspdf';
import { entryUndrawn, setKanalCtx, partName, discContour, trGeom, stehFlanges, stehPlates, kanalOf, kanalText, CORNER_SHORT, CORNER_NAMES, zuschnitt, faceMarks, vadd, vsub, vmul, vdot, vcross, vnorm, seamLine, seamLines, seamText, seamsOf, seamsText, partDims, typesOf, partFacts, KIND_LABEL, layoutIso, cutLines, handlesOf } from './isoModel';

const S2 = Math.SQRT1_2, S6 = 1 / Math.sqrt(6), S3 = 1 / Math.sqrt(3);
const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1];
const rotZ = (P, rot) => { const a = (rot * Math.PI) / 2, c = Number.isInteger(rot) ? COS[((rot % 4) + 4) % 4] : Math.cos(a), s = Number.isInteger(rot) ? SIN[((rot % 4) + 4) % 4] : Math.sin(a); return [P[0] * c - P[1] * s, P[0] * s + P[1] * c, P[2]]; };
const project = (P, rot) => { const q = rotZ(P, rot); return [(q[1] - q[0]) * S2, -((-q[0] - q[1] + 2 * q[2]) * S6), (q[0] + q[1] + q[2]) * S3]; };
const facingTol = (n, rot) => { const q = rotZ(n, rot); return q[0] + q[1] + q[2] > -0.3; };
const facing = (n, rot) => { const q = rotZ(n, rot); return q[0] + q[1] + q[2] > 1e-9; };

// Einzelblatt: Ansicht wählen, in der alle Maße des Teils sichtbar (nicht in Blickrichtung verkürzt) sind
const dimRatios = (e, rot) => {
  const ds = (e.dims || []).filter((q) => q.kind !== 'rad');
  const out = ds.map((q) => {
    const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) || 1;
    const A = project(q.a, rot), B = project(q.b, rot);
    return Math.min(1, Math.hypot(B[0] - A[0], B[1] - A[1]) / (L * 0.8165));
  });
  // Breite und Höhe am selben Querschnitt dürfen sich im Bild nicht überdecken
  const mid = (q) => [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, (q.a[2] + q.b[2]) / 2];
  const dir2 = (q) => { const A = project(q.a, rot), B = project(q.b, rot), l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return [(B[0] - A[0]) / l, (B[1] - A[1]) / l]; };
  const bs = ds.filter((q) => /^B \d/.test(q.text)), hs = ds.filter((q) => /^H \d/.test(q.text));
  for (const b of bs) for (const h of hs) {
    const m1 = mid(b), m2 = mid(h);
    if (Math.hypot(m1[0] - m2[0], m1[1] - m2[1], m1[2] - m2[2]) > 1) continue;
    const u1 = dir2(b), u2 = dir2(h);
    out.push(Math.min(1, Math.abs(u1[0] * u2[1] - u1[1] * u2[0]) / 0.5));
  }
  return out;
};
export const pickRot = (e, rot) => {
  const stz = e.part.type === 'stutzen' && !!e.part.on;
  const ax = [e.pin.d, e.pin.u, vcross(e.pin.d, e.pin.u)];
  const ext = [e.ports?.a?.d, e.ports?.b?.d].filter(Boolean);
  const sc = (r) => {
    const q = dimRatios(e, r);
    const len = (v) => { const a = project(v, r), o = project([0, 0, 0], r); return Math.hypot(a[0] - o[0], a[1] - o[1]) / 0.8165; };
    for (const v of [...ax, ...ext]) q.push(Math.min(1, len(v) / 0.5));
    const dir = ax.map((v) => { const a = project(v, r), o = project([0, 0, 0], r), l = Math.hypot(a[0] - o[0], a[1] - o[1]) || 1; return [(a[0] - o[0]) / l, (a[1] - o[1]) / l]; });
    for (let i2 = 0; i2 < 3; i2++) for (let j2 = i2 + 1; j2 < 3; j2++) q.push(Math.min(1, Math.abs(dir[i2][0] * dir[j2][1] - dir[i2][1] * dir[j2][0]) / 0.45));
    if (stz) { // Stutzen: freies Ende und Anschnitt gut sichtbar, Achse nicht in Blickrichtung verkürzt
      const dl = Math.min(1, len(e.pin.d) / 0.6);
      q.push(facing(e.pin.d, r) ? 1 : 0.35, dl, Math.min(1, len(e.pin.u) / 0.5));
    }
    return [Math.min(...q), q.reduce((a, b) => a + b, 0) / q.length];
  };
  const s0 = sc(rot);
  if (!stz && s0[0] >= 0.99) return rot;
  let best = rot, bs = s0[0] + (stz ? 0.2 * s0[1] : 0);
  for (let k = 1; k < (stz ? 48 : 16); k++) {
    const r = rot + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.125, sv = sc(r), s = sv[0] + (stz ? 0.2 * sv[1] : 0) - 0.01 * Math.abs(r - rot);
    if (s > bs + 0.03) { best = r; bs = s; }
  }
  return best;
};

export const projDir = (axis, rot) => { const a = project(axis, rot), o = project([0, 0, 0], rot); return [a[0] - o[0], a[1] - o[1]]; };
const hull = (pts) => {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
};
const perpPair = (d) => { const a = Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]; const a1 = vnorm(vcross(d, a)); return [a1, vcross(d, a1)]; };

// Aus Layout → Zeichenelemente (Polygone, Linien, Text, Kreise) in "Bildmillimetern"
export const MARK_STYLE = { 'ov-aussen': { c: '#c2570c', sw: 0.9, dash: [3, 2] }, 'ov-innen': { c: '#c2570c99', sw: 0.7, dash: [1.5, 2.5] }, diag: { c: '#6d7f92', sw: 0.7 } };
const TR_NF_ = 10;
const connAt = (e, p) => (e.conn || []).concat(e.inner || []).some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.5);
const DIMC = '#c2410c'; // Maße + Maßlinien: warmes Orange-Rot, hebt sich vom blaugrauen Bauteil ab
export function buildScene(iso, lay, o = {}) {
  const rot = o.rot || 0, sel = o.sel, selPort = o.selPort, kn = o.kanal || null;
  const items = []; // {dep, prims}
  const hid = !!(o.partDims && o.only && !o.nohid); // Einzelansicht: verdeckte Kanten gestrichelt
  const HD = (pts, id) => ({ k: 'line', pts: pts.filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])), stroke: '#5b6b7c', sw: 0.7, dash: [2.2, 1.8], hid: true, part: id });
  // verdeckte Teile einer geschlossenen Kontur (pts3: 3D-Punkte, hidden(i): Punkt i verdeckt) → gestrichelte Linienstücke
  const hidRuns = (pts3, hidden, id) => { const out = []; let cur = []; pts3.forEach((q, i) => { if (hidden(i)) cur.push(project(q, rot).slice(0, 2)); else { if (cur.length > 1) out.push(HD(cur, id)); cur = []; } }); if (cur.length > 1) out.push(HD(cur, id)); return out; };
  const all = [];
  const pp = (P) => { const q = project(P, rot); all.push([q[0], q[1]]); return q; };
  const col = (id, normal) => (id === sel ? '#2f6fed' : normal);
  const L = vnorm([0.3, 0.55, 0.8]);
  const P3l = (q) => { const pj = project(q, rot); all.push([pj[0], pj[1]]); return pj; };

  for (const e of lay.entries) {
    if (o.only && e.part.id !== o.only && e.attach !== o.only) continue;
    const id = e.part.id, stroke = col(id, '#1c2733'), sw0 = id === sel ? 1.8 : 1;
    for (const sh of e.shapes) {
      if (sh.t === 'tube') {
        const n = sh.pts.length;
        const c = sh.pts.map((q) => project(q.p, rot));
        c.forEach((q) => all.push([q[0], q[1]]));
        const left = [], right = [];
        for (let i = 0; i < n; i++) {
          const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)];
          let tx = b[0] - a[0], ty = b[1] - a[1];
          const l = Math.hypot(tx, ty);
          if (l < 1e-6) { tx = 1; ty = 0; } else { tx /= l; ty /= l; }
          const r = sh.pts[i].r;
          left.push([c[i][0] - ty * r, c[i][1] + tx * r]);
          right.push([c[i][0] + ty * r, c[i][1] - tx * r]);
        }
        left.forEach((q) => all.push(q)); right.forEach((q) => all.push(q));
        const dep = c.reduce((s, q) => s + q[2], 0) / n;
        const rightR = right.slice().reverse();
        const ellp = (q) => { const [a1, a2] = perpPair(q.d); const o = []; for (let k = 0; k < 48; k++) { const ph = (k / 48) * Math.PI * 2; o.push(project(vadd(q.p, vmul(vadd(vmul(a1, Math.cos(ph)), vmul(a2, Math.sin(ph))), q.r)), rot).slice(0, 2)); } return o; };
        const ells = sh.pts.map(ellp);
        const pr = [];
        for (let i = 0; i < n - 1; i++) pr.push({ k: 'poly', pts: hull([...ells[i], ...ells[i + 1]]), fill: '#d3dce6', stroke: 'none', sw: 0, part: id });
        if (sh.dome) { // Kuppel: Umriss = Außenkontur aller Randellipsen (nicht die Mittelschnitt-Linien)
          const hp = hull(ells.flat());
          pr.push({ k: 'line', pts: [...hp, hp[0]], stroke, sw: sw0, part: id });
          items.push({ dep, prims: pr });
          continue;
        }
        // Konische Rohre (Reduzierung, Stutzen-Kegel): Umriss = gemeinsame Außentangenten der Randellipsen, nicht die versetzte Achse
        const cone = sh.pts.some((q, i) => i > 0 && Math.abs(q.r - sh.pts[i - 1].r) > 0.01 * Math.max(q.r, sh.pts[i - 1].r, 1));
        if (cone) {
          for (let i = 0; i < n - 1; i++) {
            const A = new Set(ells[i]), B = new Set(ells[i + 1]), hp = hull([...ells[i], ...ells[i + 1]]);
            for (let j = 0; j < hp.length; j++) { const p0 = hp[j], q0 = hp[(j + 1) % hp.length]; if ((A.has(p0) && B.has(q0)) || (B.has(p0) && A.has(q0))) pr.push({ k: 'line', pts: [p0, q0], stroke, sw: sw0, part: id }); }
          }
        } else pr.push({ k: 'line', pts: left, stroke, sw: sw0, part: id }, { k: 'line', pts: right, stroke, sw: sw0, part: id });
        // Randringe: nur der sichtbare Teil
        const ends = [[0, -1], [n - 1, 1]];
        for (const [i, sgn] of ends) {
          const q = sh.pts[i];
          if (q.r < 0.05) continue;
          if (sh.noEnd && sh.noEnd[i === 0 ? 0 : 1]) continue;
          const [a1, a2] = perpPair(q.d);
          const full = !(sh.half && sh.half[i === 0 ? 0 : 1]) && facing(vmul(q.d, sgn), rot), openEnd = !connAt(e, q.p);
          const ring = [];
          for (let k = 0; k <= 36; k++) {
            const ph = (k / 36) * Math.PI * 2, rad = vadd(vmul(a1, Math.cos(ph)), vmul(a2, Math.sin(ph)));
            if (!full && !facing(rad, rot)) { if (ring.length && ring[ring.length - 1] !== null) ring.push(null); continue; }
            ring.push(project(vadd(q.p, vmul(rad, q.r)), rot).slice(0, 2));
          }
          // in Teilstücke ohne null zerlegen
          let cur = [];
          const segs = [];
          for (const v of ring) { if (v === null) { if (cur.length > 1) segs.push(cur); cur = []; } else cur.push(v); }
          if (cur.length > 1) segs.push(cur);
          segs.forEach((s) => pr.push({ k: 'line', pts: s, stroke, sw: sw0, fill: full && openEnd && s.length > 30 ? '#eef2f6' : undefined, part: id }));
          if (hid && !full) { const rp = [], rd = []; for (let k = 0; k <= 36; k++) { const ph = (k / 36) * Math.PI * 2, rad = vadd(vmul(a1, Math.cos(ph)), vmul(a2, Math.sin(ph))); rp.push(vadd(q.p, vmul(rad, q.r))); rd.push(rad); } pr.push(...hidRuns(rp, (k) => !facing(rd[k], rot), id)); }
        }
        items.push({ dep, prims: pr });
      } else if (sh.t === 'faces') {
        const fcs = [];
        for (const f of sh.faces) {
          const pj = f.pts.map(P3l);
          if (!facing(f.nrm, rot)) continue;
          fcs.push({ f, pj, dp: pj.reduce((s, x) => s + x[2], 0) / pj.length });
        }
        fcs.sort((x, y) => x.dp - y.dp);
        const pr = fcs.map(({ f, pj }) => { const lum = Math.round(196 + 44 * Math.max(0, vdot(f.nrm, L))); const fl = `rgb(${lum},${lum + 5},${lum + 12})`; return { k: 'poly', pts: pj.map((x) => [x[0], x[1]]), fill: fl, stroke: fl, sw: 0.6, part: id }; });
        for (const ed of sh.edges) {
          const v1 = facing(ed.n1, rot), v2 = facing(ed.n2, rot);
          if (ed.ear !== undefined && !v1 && o.only) { pr.push({ k: 'line', pts: [P3l(ed.a).slice(0, 2), P3l(ed.b).slice(0, 2)], stroke, sw: sw0, part: id }); continue; }
          if (ed.smooth ? v1 === v2 : !(v1 || v2)) { if (hid && !sh.noHid && !ed.smooth) pr.push({ k: 'line', pts: [P3l(ed.a).slice(0, 2), P3l(ed.b).slice(0, 2)], stroke: '#5b6b7c', sw: sw0 * 0.7, dash: [2.2, 1.8], hid: true, part: id }); continue; }
          pr.push({ k: 'line', pts: [P3l(ed.a).slice(0, 2), P3l(ed.b).slice(0, 2)], stroke, sw: sw0, part: id });
        }
        const allp = sh.faces.flatMap((f) => f.pts).map((q) => project(q, rot));
        items.push({ dep: allp.reduce((s, x) => s + x[2], 0) / allp.length + (sh.over ? 0.5 : 0), prims: pr });
      } else if (sh.t === 'tr') {
        // Übergang eckig <-> rund: ebene Seitendreiecke + Kegelfächer an den Ecken
        const T = trGeom(sh), R = sh.rect, C = sh.round;
        const mid = vmul(vadd(R.p, C.p), 0.5), ax = vmul(R.d, vdot(vsub(C.p, R.p), R.d) >= 0 ? 1 : -1);
        const shadeT = (nrm) => { const lum = Math.round(196 + 44 * Math.max(0, vdot(nrm, L))); return `rgb(${lum},${lum + 5},${lum + 12})`; };
        const P3 = (q) => { const pj = project(q, rot); all.push([pj[0], pj[1]]); return pj; };
        T.tris.forEach((tr, ti) => {
          const [A, B, Cc] = tr, cen = vmul(vadd(vadd(A, B), Cc), 1 / 3);
          let nrm = vnorm(vcross(vsub(B, A), vsub(Cc, A)));
          const outv = vsub(cen, vadd(mid, vmul(ax, vdot(vsub(cen, mid), ax))));
          if (vdot(nrm, outv) < 0) nrm = vmul(nrm, -1);
          if (!facing(nrm, rot)) return;
          const pj = tr.map(P3), fan = ti < 4 * TR_NF_;
          const fl = shadeT(nrm), pr = [{ k: 'poly', pts: pj.map((x) => [x[0], x[1]]), fill: fl, stroke: fl, sw: 0.6, part: id }];
          const ln = (u2, v2, w) => pr.push({ k: 'line', pts: [[u2[0], u2[1]], [v2[0], v2[1]]], stroke, sw: sw0 * w, part: id });
          if (fan) { ln(pj[0], pj[1], 0.55); ln(pj[0], pj[2], 0.55); ln(pj[1], pj[2], 1); }
          else { ln(pj[0], pj[1], 1); ln(pj[0], pj[2], 0.55); ln(pj[1], pj[2], 0.55); }
          items.push({ dep: pj.reduce((s, x) => s + x[2], 0) / 3, prims: pr });
        });
        // Stirnflächen nur bei freien Enden
        const ends = [[R.p, vmul(ax, -1), 'rect'], [C.p, ax, 'round']];
        for (const [pp0, nn, kind] of ends) {
          if (!facing(nn, rot)) {
            if (hid) { const hp3 = kind === 'rect' ? [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1]].map(([su, sr]) => vadd(vadd(R.p, vmul(R.u, (su * R.h) / 2)), vmul(vcross(R.d, R.u), (sr * R.w) / 2))) : Array.from({ length: 41 }, (_, k) => T.rp(((k % 40) / 40) * Math.PI * 2)); items.push({ dep: project(pp0, rot)[2] + 0.2, prims: [HD(hp3.map((q) => project(q, rot).slice(0, 2)), id)] }); }
            continue;
          }
          let pts2;
          if (kind === 'rect') { const rg = vcross(R.d, R.u); pts2 = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([su, sr]) => P3(vadd(vadd(R.p, vmul(R.u, (su * R.h) / 2)), vmul(rg, (sr * R.w) / 2)))); }
          else { pts2 = []; for (let k = 0; k < 40; k++) pts2.push(P3(T.rp((k / 40) * Math.PI * 2))); }
          const xy2 = pts2.map((x) => [x[0], x[1]]), dp = pts2.reduce((s, x) => s + x[2], 0) / pts2.length + 0.2;
          if (connAt(e, pp0)) items.push({ dep: dp, prims: [{ k: 'line', pts: xy2.concat([xy2[0]]), stroke, sw: sw0, part: id }] });
          else items.push({ dep: dp, prims: [{ k: 'poly', pts: xy2, fill: '#eef2f6', stroke, sw: sw0, part: id }] });
        }
      } else if (sh.t === 'rs') {
        // Eckiger Rundbogen: jedes Teilstück = konvexe Hülle seiner beiden Randringe
        const rg = sh.rings, nseg = rg.length - 1, segItems = [], deps = [];
        for (let i2 = 0; i2 < nseg; i2++) {
          const pj = [...rg[i2].pts, ...rg[i2 + 1].pts].map((q) => project(q, rot));
          pj.forEach((q) => all.push([q[0], q[1]]));
          const dep = pj.reduce((s, q) => s + q[2], 0) / pj.length;
          deps.push(dep);
          segItems.push({ dep, prims: [{ k: 'poly', pts: hull(pj.map((q) => [q[0], q[1]])), fill: '#d3dce6', stroke, sw: sw0, part: id }] });
        }
        rg.forEach((r, j2) => {
          const isEnd = j2 === 0 || j2 === rg.length - 1;
          const full = isEnd && facing(vmul(r.nrm, j2 === 0 ? -1 : 1), rot);
          let cur = []; const segs = [];
          r.pts.concat([r.pts[0]]).forEach((q) => {
            const rad = vsub(q, r.c);
            if (!full && !facing(rad, rot)) { if (cur.length > 1) segs.push(cur); cur = []; return; }
            cur.push(project(q, rot).slice(0, 2));
          });
          if (cur.length > 1) segs.push(cur);
          const tgt = j2 === 0 ? 0 : j2 === rg.length - 1 ? nseg - 1 : (deps[j2 - 1] >= deps[j2] ? j2 - 1 : j2);
          segs.forEach((s) => segItems[tgt].prims.push({ k: 'line', pts: s, stroke, sw: sw0, part: id }));
          if (hid && isEnd && !full) segItems[tgt].prims.push(...hidRuns(r.pts.concat([r.pts[0]]), (i2b) => !facing(vsub(r.pts.concat([r.pts[0]])[i2b], r.c), rot), id));
        });
        items.push(...segItems);
      } else if (sh.t === 'sad') {
        // Stutzen mit Sattelschnitt: Mantelstreifen von der Durchdringungskurve bis zum freien Ende
        const N = sh.S.length, vis = [];
        const pS = sh.S.map(P3l), pF = sh.F.map(P3l);
        for (let k = 0; k < N; k++) vis[k] = facing(vnorm(vadd(sh.O[k], sh.O[(k + 1) % N])), rot);
        const k0 = vis.findIndex((v, k) => v && !vis[(k + N - 1) % N]);
        if (k0 >= 0) {
          let mCount = 0; while (mCount < N && vis[(k0 + mCount) % N]) mCount++;
          const idx = Array.from({ length: mCount + 1 }, (_, i) => (k0 + i) % N);
          const poly = [...idx.map((k) => pS[k]), ...idx.slice().reverse().map((k) => pF[k])];
          const xy = (q) => [q[0], q[1]];
          const pr = [{ k: 'poly', pts: poly.map(xy), fill: '#d3dce6', stroke: 'none', sw: 0, part: id },
            { k: 'line', pts: idx.map((k) => xy(pS[k])), stroke, sw: sw0, part: id },
            { k: 'line', pts: [xy(pS[idx[0]]), xy(pF[idx[0]])], stroke, sw: sw0, part: id },
            { k: 'line', pts: [xy(pS[idx[mCount]]), xy(pF[idx[mCount]])], stroke, sw: sw0, part: id }];
          const fe = facing(sh.nb, rot);
          if (connAt(e, sh.pb) && fe) pr.push({ k: 'line', pts: pF.concat([pF[0]]).map(xy), stroke, sw: sw0, part: id });
          else if (connAt(e, sh.pb) || !fe) pr.push({ k: 'line', pts: idx.map((k) => xy(pF[k])), stroke, sw: sw0, part: id });
          if (hid) { const hk = (k) => !vis[k % N] && !vis[(k + N - 1) % N]; pr.push(...hidRuns([...sh.S, sh.S[0]], hk, id), ...hidRuns([...sh.F, sh.F[0]], hk, id)); }
          items.push({ dep: poly.reduce((s, x) => s + x[2], 0) / poly.length, prims: pr });
        }
        if (sh.FL) {
          const pFL = sh.FL.map(P3l), quads = [], lines = [];
          for (let k = 0; k < N; k++) {
            const k1 = (k + 1) % N;
            if (!facing(vnorm(vadd(sh.NT[k], sh.NT[k1])), rot)) continue;
            quads.push({ k: 'poly', pts: [pS[k], pS[k1], pFL[k1], pFL[k]].map((q) => [q[0], q[1]]), fill: '#c9d4e0', stroke: 'none', sw: 0, part: id });
            lines.push({ k: 'line', pts: [[pFL[k][0], pFL[k][1]], [pFL[k1][0], pFL[k1][1]]], stroke, sw: sw0 * 0.8, part: id });
          }
          if (quads.length) items.push({ dep: pS.reduce((s2, x) => s2 + x[2], 0) / N + 0.05, prims: [...quads, ...lines] });
        }
        if (!connAt(e, sh.pb) && facing(sh.nb, rot)) {
          const rp = pF.map((x) => [x[0], x[1]]);
          items.push({ dep: pF.reduce((s, x) => s + x[2], 0) / N + 0.2, prims: [{ k: 'poly', pts: rp, fill: '#eef2f6', stroke, sw: sw0, part: id }] });
        }
      } else if (sh.t === 'ln') {
        const pr = [];
        let dsum = 0;
        for (const sg of sh.segs) {
          const seen = !sg.nrm || (sh.col === 'red' ? (hid ? facing(sg.nrm, rot) : facingTol(sg.nrm, rot)) : facing(sg.nrm, rot) || (sg.nrm2 && facing(sg.nrm2, rot)));
          if (!seen && !(hid && sh.col === 'red')) continue;
          const a = P3l(sg.a), b = P3l(sg.b);
          dsum += (a[2] + b[2]) / 2;
          if (!seen) { pr.push({ k: 'line', pts: [[a[0], a[1]], [b[0], b[1]]], stroke: '#e0706b', sw: 1.0, dash: [2, 3], hid: true, part: id }); continue; }
          pr.push(sh.col === 'red' ? { k: 'line', pts: [[a[0], a[1]], [b[0], b[1]]], stroke: '#d4261f', sw: 1.0, dash: [5, 2.5], part: id } : { k: 'line', pts: [[a[0], a[1]], [b[0], b[1]]], stroke: sh.col === 'fold' ? '#4a5a6c' : stroke, sw: sw0 * (sh.col === 'fold' ? 0.8 : 0.9), part: id });
        }
        // Linien auf Köpfen/Kappen/Behältern liegen auf gewölbten Flächen: nach den Flächen des Teils zeichnen
        if (pr.length) items.push({ dep: dsum / pr.length + 0.3 + (['tank', 'kappe', 'armcap', 'flcap'].includes(e.part.type) ? 1e3 : 0), prims: pr });
      } else if (sh.t === 'disc') {
        const f = sh.f, [a1, a2] = [f.u, vcross(f.d, f.u)];
        const ell = (rad) => { const pts = []; for (let k = 0; k < 40; k++) { const ph = (k / 40) * Math.PI * 2; pts.push(project(vadd(f.p, vmul(vadd(vmul(a1, Math.cos(ph)), vmul(a2, Math.sin(ph))), rad)), rot).slice(0, 2)); } return pts; };
        const outer = sh.rect
          ? [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => project(vadd(vadd(f.p, vmul(a2, (sx * f.w) / 2)), vmul(a1, (sy * f.h) / 2)), rot).slice(0, 2))
          : sh.clip ? discContour(f, sh.clip).map((q) => project(q, rot).slice(0, 2)) : ell(f.r);
        outer.forEach((q) => all.push(q));
        const pr = [{ k: 'poly', pts: outer, fill: '#c3ced9', stroke, sw: sw0, part: id }];
        for (const hh of sh.holes || []) {
          const cx = hh.x || 0, cy = hh.y || 0, c0 = vadd(vadd(f.p, vmul(a2, cx)), vmul(a1, cy));
          let hp;
          if (hh.k === 'o') hp = Array.from({ length: 40 }, (_, k) => { const ph = (k / 40) * Math.PI * 2; return project(vadd(c0, vmul(vadd(vmul(a1, Math.cos(ph)), vmul(a2, Math.sin(ph))), hh.w / 2)), rot).slice(0, 2); });
          else hp = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => project(vadd(vadd(c0, vmul(a2, (sx * hh.w) / 2)), vmul(a1, (sy * hh.h) / 2)), rot).slice(0, 2));
          pr.push({ k: 'poly', pts: hp, fill: '#ffffff', stroke, sw: sw0, part: id });
        }
        items.push({ dep: project(f.p, rot)[2] + 0.3, prims: pr });
      } else {
        const rings = sh.rings;
        const corner = (r) => {
          if (r.corners) return r.corners;
          const s = r.s, hw = r.w / 2, hh = r.h / 2;
          return [vadd(vadd(r.p, vmul(s, hw)), vmul(r.u, hh)), vadd(vadd(r.p, vmul(s, -hw)), vmul(r.u, hh)), vadd(vadd(r.p, vmul(s, -hw)), vmul(r.u, -hh)), vadd(vadd(r.p, vmul(s, hw)), vmul(r.u, -hh))];
        };
        const cs = rings.map(corner), last = rings.length - 1;
        const shade = (nrm) => { const lum = Math.round(196 + 44 * Math.max(0, vdot(nrm, L))); return `rgb(${lum},${lum + 5},${lum + 12})`; };
        const P2 = (q) => { const pj = project(q, rot); all.push([pj[0], pj[1]]); return [pj[0], pj[1], pj[2]]; };
        const marks = kn && !sh.ext ? faceMarks(rings, kn, e.part.type) : [];
        for (let i2 = 0; i2 < last; i2++) {
          const A = cs[i2], B = cs[i2 + 1], mid = vmul(vadd(rings[i2].p, rings[i2 + 1].p), 0.5);
          const pr = [], vis = [];
          let dsum = 0;
          for (let k = 0; k < 4; k++) {
            const q = [A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]];
            const cen4 = vmul(vadd(vadd(q[0], q[1]), vadd(q[2], q[3])), 0.25);
            let nrm = vcross(vsub(q[1], q[0]), vsub(q[3], q[0]));
            if (Math.hypot(nrm[0], nrm[1], nrm[2]) < 1e-9) nrm = vcross(vsub(q[1], q[2]), vsub(q[3], q[2]));
            nrm = vnorm(nrm);
            if (vdot(nrm, vsub(cen4, mid)) < 0) nrm = vmul(nrm, -1);
            vis[k] = facing(nrm, rot);
            const pj = q.map(P2);
            dsum += pj.reduce((s, x) => s + x[2], 0) / 4;
            if (vis[k]) { const fl = shade(nrm); pr.push({ k: 'poly', pts: pj.map((x) => [x[0], x[1]]), fill: fl, stroke: fl, sw: 0.6, part: id }); }
          }
          for (let k = 0; k < 4; k++) if (vis[k] || vis[(k + 3) % 4]) pr.push({ k: 'line', pts: [P2(A[k]).slice(0, 2), P2(B[k]).slice(0, 2)], stroke, sw: sw0, part: id });
          else if (hid) pr.push(HD([P2(A[k]).slice(0, 2), P2(B[k]).slice(0, 2)], id));
          for (const [ri, RC] of [[i2, A], [i2 + 1, B]]) {
            if (!(ri === 0 || ri === last || sh.joints)) continue;
            const endFace = (ri === 0 || ri === last) && facing(vmul(rings[ri].nrm || rings[ri].d, ri === 0 ? -1 : 1), rot);
            for (let k = 0; k < 4; k++) {
              const nA = endFace || vis[k];
              if (nA) pr.push({ k: 'line', pts: [P2(RC[k]).slice(0, 2), P2(RC[(k + 1) % 4]).slice(0, 2)], stroke, sw: sw0, part: id });
              else if (hid) pr.push(HD([P2(RC[k]).slice(0, 2), P2(RC[(k + 1) % 4]).slice(0, 2)], id));
            }
          }
          for (const mk of marks) {
            if (mk.i !== i2 || !facing(mk.nrm, rot) || mk.kind !== 'diag') continue;
            const st = MARK_STYLE[mk.kind];
            pr.push({ k: 'line', pts: [P2(mk.a).slice(0, 2), P2(mk.b).slice(0, 2)], stroke: st.c, sw: st.sw, dash: st.dash, part: id });
          }
          items.push({ dep: dsum / 4, prims: pr });
        }
        // Stirnflächen
        for (const [ri, nrm] of [[0, vmul(rings[0].d, -1)], [last, rings[last].d]]) {
          if (!facing(nrm, rot)) continue;
          const pj = cs[ri].map(P2);
          const fl = shade(nrm);
          items.push({ dep: pj.reduce((s, x) => s + x[2], 0) / 4 + 0.05, prims: [{ k: 'poly', pts: pj.map((x) => [x[0], x[1]]), fill: fl, stroke, sw: sw0, part: id }] });
        }
      }
    }
    // Nahtlinie
    for (const sl of o.seam !== false ? seamLines(iso, e) : []) {
      const f0 = e.frames[0];
      const vis = facing(vnorm(vsub(sl[0], f0.p)), rot);
      const pj = sl.map((q) => project(q, rot));
      pj.forEach((q) => all.push([q[0], q[1]]));
      items.push({ dep: pj.reduce((s, q) => s + q[2], 0) / pj.length + 0.01, prims: [{ k: 'line', pts: pj.map((q) => [q[0], q[1]]), stroke: vis ? '#d4261f' : '#d4261f88', sw: 1.0, dash: vis ? [5, 2.5] : [2, 3], part: id }] });
    }
    // Teilungen der Kappen
    for (const c of cutLines(iso, e)) {
      const col = '#7a2fd0';
      if (c.k === 'q') {
        const f0 = e.frames[0], segs = [];
        let cur = [];
        c.pts.forEach((q) => {
          const rad = vnorm(vsub(q, vadd(f0.p, vmul(f0.d, vdot(vsub(q, f0.p), f0.d)))));
          if (!facing(rad, rot)) { if (cur.length > 1) segs.push(cur); cur = []; return; }
          const pj = project(q, rot); all.push([pj[0], pj[1]]); cur.push([pj[0], pj[1]]);
        });
        if (cur.length > 1) segs.push(cur);
        segs.forEach((s) => items.push({ dep: 1e5, prims: [{ k: 'line', pts: s, stroke: col, sw: 2.4, part: id }] }));
      } else {
        const vis = facing(c.dir, rot);
        const pj = c.pts.map((q) => project(q, rot));
        pj.forEach((q) => all.push([q[0], q[1]]));
        items.push({ dep: 1e5, prims: [{ k: 'line', pts: pj.map((q) => [q[0], q[1]]), stroke: vis ? col : col + '88', sw: 2.4, dash: vis ? null : [2, 3], part: id }] });
      }
    }
  }
  const hasSf = stehFlanges(lay, kn).length > 0;
  if (hasSf && o.partDims) {
    for (const f of stehFlanges(lay, kn)) {
      if (f.part !== o.only) continue;
      const up = vmul(f.nrm, f.H), sh = vmul(f.in, 1.2);
      const q = [vadd(f.c0, sh), vadd(f.c1, sh), vadd(vadd(f.c1, sh), up), vadd(vadd(f.c0, sh), up)].map((x) => project(x, rot));
      q.forEach((x) => all.push([x[0], x[1]]));
      items.push({ dep: q.reduce((a2, x) => a2 + x[2], 0) / 4 + 0.4, prims: [{ k: 'poly', pts: q.map((x) => [x[0], x[1]]), fill: '#8fa3b8', stroke: '#1d2733', sw: 0.6, part: f.part }] });
    }
  } else if (hasSf) {
    for (const s of stehPlates(lay, kn)) {
      if (o.only && s.part !== o.only) continue;
      const T = vmul(s.d, s.t), up = vmul(s.nrm, s.H), SH = vmul(s.d, s.off);
      const base0 = vadd(vsub(s.c0, T), SH), base1 = vadd(vsub(s.c1, T), SH), b0 = vadd(vadd(s.c0, T), SH), b1 = vadd(vadd(s.c1, T), SH);
      const quad = (q, fill) => { const pj = q.map((x) => project(x, rot)); pj.forEach((x) => all.push([x[0], x[1]])); return { poly: pj.map((x) => [x[0], x[1]]), dep: pj.reduce((a2, x) => a2 + x[2], 0) / 4, fill }; };
      const faces = [quad([base0, base1, vadd(base1, up), vadd(base0, up)], '#9fb0c2'), quad([b0, b1, vadd(b1, up), vadd(b0, up)], '#b9c7d6'), quad([vadd(base0, up), vadd(base1, up), vadd(b1, up), vadd(b0, up)], '#7e90a4')];
      const dep = Math.max(...faces.map((f) => f.dep)) + 0.4;
      items.push({ dep: dep + (s.over ? (s.ref && dep < project(s.ref, rot)[2] ? -1e4 : 1e4) : 0), rk: s.over, prims: faces.map((f) => ({ k: 'poly', pts: f.poly, fill: f.fill, stroke: '#1d2733', sw: 0.5, part: s.part })) });
    }
  }
  let drawRank = null;
  const entryPtsG = (e, PR) => {
    const pts = [];
    for (const sh of e.shapes) {
      if (sh.t === 'tube') for (const q of sh.pts) { const [a1, a2] = perpPair(q.d); for (let k = 0; k < 12; k++) { const ph = (k / 12) * Math.PI * 2; pts.push(PR(vadd(q.p, vmul(vadd(vmul(a1, Math.cos(ph)), vmul(a2, Math.sin(ph))), q.r)))); } }
      else if (sh.t === 'rs') for (const rg of sh.rings) for (const q of rg.pts) pts.push(PR(q));
      else if (sh.t === 'ln') { /* nur Linien */ }
      else if (sh.t === 'faces') { for (const f of sh.faces) for (const q of f.pts) pts.push(PR(q)); }
      else if (sh.t === 'sad') { for (const q of sh.S.concat(sh.F)) pts.push(PR(q)); }
      else if (sh.t === 'tr') { const T = trGeom(sh); for (const t of T.tris) for (const q of t) pts.push(PR(q)); }
      else if (sh.t === 'disc') { const f = sh.f, a2 = vcross(f.d, f.u); for (let k = 0; k < 12; k++) { const ph = (k / 12) * Math.PI * 2; pts.push(PR(vadd(f.p, vmul(vadd(vmul(f.u, Math.cos(ph) * (f.r || f.h / 2)), vmul(a2, Math.sin(ph) * (f.r || f.w / 2))), 1)))); } }
      else for (const rg of sh.rings) {
        const cs = rg.corners || (() => { const s = rg.s, hw = rg.w / 2, hh = rg.h / 2; return [vadd(vadd(rg.p, vmul(s, hw)), vmul(rg.u, hh)), vadd(vadd(rg.p, vmul(s, -hw)), vmul(rg.u, hh)), vadd(vadd(rg.p, vmul(s, -hw)), vmul(rg.u, -hh)), vadd(vadd(rg.p, vmul(s, hw)), vmul(rg.u, -hh))]; })();
        cs.forEach((q) => pts.push(PR(q)));
      }
    }
    return pts;
  };
  const entryPts2 = (e) => hull(entryPtsG(e, (q) => project(q, rot)).map((q) => [q[0], q[1]]));
  const entryPts3 = (e) => entryPtsG(e, (q) => q);
  // Reihenfolge: Teile, die durch eine Achsebene getrennt sind, werden strikt hinten→vorn gezeichnet (Mittelwert-Tiefe reicht bei Teilanschlüssen nicht)
  {
    const g = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => project(v, rot)[2] - project([0, 0, 0], rot)[2]);
    const box = new Map();
    const dirsOf = new Map();
    for (const en of lay.entries) {
      const P = entryPts3(en); if (!P.length) continue; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const q of P) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], q[k]); mx[k] = Math.max(mx[k], q[k]); }
      // Achsen des Teils (für die Trennebenen-Suche)
      const ds = [];
      const addD = (v) => { if (v && v.length === 3 && v.every(Number.isFinite)) { const l = Math.hypot(...v); if (l > 1e-6) ds.push([v[0] / l, v[1] / l, v[2] / l]); } };
      for (const f of en.frames || []) { addD(f.d); addD(f.u); if (f.d && f.u) addD(vcross(f.d, f.u)); }
      if (en.pin) { addD(en.pin.d); addD(en.pin.u); if (en.pin.d && en.pin.u) addD(vcross(en.pin.d, en.pin.u)); }
      for (const q of Object.values(en.ports || {})) { addD(q.d); addD(q.u); if (q.d && q.u) addD(vcross(q.d, q.u)); }
      box.set(en.part.id, { mn, mx, P }); dirsOf.set(en.part.id, ds);
    }
    const ids = [...box.keys()], mean = new Map();
    for (const it of items) { const pid = it.prims[0]?.part; if (pid) { const m = mean.get(pid) || [0, 0]; mean.set(pid, [m[0] + it.dep, m[1] + 1]); } }
    const md = (id) => { const m = mean.get(id); return m ? m[0] / m[1] : 0; };
    // Trennebene zwischen zwei (meist konvexen) Teilen suchen: Richtung n, bei der alle Punkte von A ≤ alle Punkte von B liegen.
    // Dann liegt A hinter B, wenn die Blickrichtung (Tiefe wächst nach vorn) mit n wächst.
    const uniq = (arr) => { const out = []; for (const v of arr) if (!out.some((w) => Math.abs(vdot(v, w)) > 0.9999)) out.push(v); return out; };
    const sepCache = new Map();
    const behindSAT = (ia, ib) => {
      const A = box.get(ia), B = box.get(ib);
      const W = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const base = uniq([...W, ...(dirsOf.get(ia) || []), ...(dirsOf.get(ib) || [])]);
      const cand = [...base];
      for (let x = 0; x < base.length; x++) for (let y = x + 1; y < base.length; y++) { const c = vcross(base[x], base[y]); const l = Math.hypot(...c); if (l > 1e-3) cand.push([c[0] / l, c[1] / l, c[2] / l]); }
      const dirs = uniq(cand);
      let best = null, bestG = 0;
      for (const n of dirs) {
        let aMax = -1e18, aMin = 1e18, bMax = -1e18, bMin = 1e18;
        for (const q of A.P) { const t = q[0] * n[0] + q[1] * n[1] + q[2] * n[2]; if (t > aMax) aMax = t; if (t < aMin) aMin = t; }
        for (const q of B.P) { const t = q[0] * n[0] + q[1] * n[1] + q[2] * n[2]; if (t > bMax) bMax = t; if (t < bMin) bMin = t; }
        const gn = n[0] * g[0] + n[1] * g[1] + n[2] * g[2];
        if (Math.abs(gn) < 1e-6) continue;
        if (aMax <= bMin + 0.5) { if (Math.abs(gn) > bestG) { bestG = Math.abs(gn); best = gn > 0; } }
        else if (bMax <= aMin + 0.5) { if (Math.abs(gn) > bestG) { bestG = Math.abs(gn); best = gn < 0; } }
      }
      return best;
    };
    const behind = (A, B) => { // A hinter B?
      let best = 0, res = false;
      for (let k = 0; k < 3; k++) {
        if (Math.abs(g[k]) < 1e-6 || Math.abs(g[k]) <= best) continue;
        if (A.mx[k] <= B.mn[k] + 0.5) { best = Math.abs(g[k]); res = g[k] > 0; } else if (B.mx[k] <= A.mn[k] + 0.5) { best = Math.abs(g[k]); res = g[k] < 0; }
      }
      return best > 0 ? res : null;
    };
    const before = new Map(ids.map((i) => [i, new Set()])), indeg = new Map(ids.map((i) => [i, 0]));
    // Anschlussebene als Trennebene: verbundene Teile liegen auf verschiedenen Seiten der Ringebene (auch bei schrägem Bogenende, wo sich die Achsboxen überlappen).
    // Das Teil auf der Betrachterseite der Ebene kann vom anderen nicht verdeckt werden → das andere wird zuerst gezeichnet.
    const unresolved = []; if (o.dbgOrder) o.dbgOrder.length = 0;
    const decided = new Set(), addEdge = (a, b) => { if (!before.get(a).has(b)) { before.get(a).add(b); indeg.set(b, indeg.get(b) + 1); } decided.add(a + '|' + b); decided.add(b + '|' + a); };
    for (const en of lay.entries) {
      const pf = (en.part.from || '').split(':'), par = pf[0];
      if (pf.length < 2 || en.part.on || !en.pin || !en.pin.d || !box.has(par) || !box.has(en.part.id) || par === en.part.id) continue;
      const nd = g[0] * en.pin.d[0] + g[1] * en.pin.d[1] + g[2] * en.pin.d[2];
      if (Math.abs(nd) < 1e-4) continue;
      if (nd > 0) addEdge(par, en.part.id); else addEdge(en.part.id, par);
    }
    // Stutzen / Revisionsöffnung auf einem Wirtsteil: liegt auf der Betrachterseite der Wirtsfläche → davor, sonst dahinter
    for (const en of lay.entries) {
      const on = en.part.on, pin = en.pin;
      if (!on || !pin || !box.has(on.id) || !box.has(en.part.id)) continue;
      let n = pin.mfl && pin.mfl.n;
      if (!n && pin.tk && pin.tk.A && pin.tk.c) { const v = vsub(pin.p, pin.tk.c), a = vmul(pin.tk.A, vdot(v, pin.tk.A)); n = vnorm(vsub(v, a)); }
      if (!n) n = pin.d;
      const gn = n[0] * g[0] + n[1] * g[1] + n[2] * g[2];
      if (Math.abs(gn) < 1e-3) continue;
      if (gn > 0) addEdge(on.id, en.part.id); else addEdge(en.part.id, on.id);
    }
    for (const i of ids) for (const j of ids) { if (j <= i || decided.has(i + '|' + j)) continue; const rs = behindSAT(i, j); if (rs == null) { unresolved.push([i, j]); continue; } if (rs) addEdge(i, j); else addEdge(j, i); }
    if (o.dbgOrder) {
      const bb2 = (id) => { const pj = box.get(id).P.map((q) => project(q, rot)); return [Math.min(...pj.map((q) => q[0])), Math.min(...pj.map((q) => q[1])), Math.max(...pj.map((q) => q[0])), Math.max(...pj.map((q) => q[1]))]; };
      for (const [a, b] of unresolved) { const A = bb2(a), B = bb2(b); if (A[0] < B[2] - 1 && B[0] < A[2] - 1 && A[1] < B[3] - 1 && B[1] < A[3] - 1) o.dbgOrder.push([a, b]); }
    }
    const rank = new Map(); drawRank = rank; let r = 0; const left = new Set(ids);
    while (left.size) {
      let cand = [...left].filter((i) => indeg.get(i) === 0);
      if (!cand.length) cand = [...left];
      cand.sort((x, y) => md(x) - md(y));
      const pick = cand[0];
      left.delete(pick); rank.set(pick, r++);
      for (const j of before.get(pick)) indeg.set(j, indeg.get(j) - 1);
    }
    items.sort((a, b) => ((rank.get(a.rk ?? a.prims[0]?.part) ?? -1) - (rank.get(b.rk ?? b.prims[0]?.part) ?? -1)) || a.dep - b.dep);
  }
  const redOf = (c) => { const mm = /^#([0-9a-f]{6})$/i.exec(c || '') ; let r, g, b; if (mm) { r = parseInt(mm[1].slice(0, 2), 16); g = parseInt(mm[1].slice(2, 4), 16); b = parseInt(mm[1].slice(4, 6), 16); } else { const q = /rgb\((\d+),(\d+),(\d+)\)/.exec(c || ''); if (!q) return c; r = +q[1]; g = +q[2]; b = +q[3]; } return `rgb(${Math.round(r * 0.45 + 240 * 0.55)},${Math.round(g * 0.45 + 70 * 0.55)},${Math.round(b * 0.45 + 60 * 0.55)})`; };
  const hot = new Set(lay.entries.filter((x) => x.collide && x.collide.length).map((x) => x.part.id));
  const flatP = items.flatMap((x) => x.prims);
  const prims = (hid ? [...flatP.filter((p) => !p.hid), ...flatP.filter((p) => p.hid)] : flatP).map((p) => (o.collide !== false && hot.size && p.k === 'poly' && p.part && hot.has(p.part) && p.fill && p.fill !== 'none' ? { ...p, fill: redOf(p.fill) } : p));

  // Größenordnung für Schrift
  const ports = (o.ports === false ? [] : lay.free).map((p) => ({ ...p, q: project(p.p, rot) }));
  ports.forEach((p) => all.push([p.q[0], p.q[1]]));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of all) { if (!Number.isFinite(x) || !Number.isFinite(y)) continue; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (!isFinite(x0)) { x0 = -300; y0 = -300; x1 = 300; y1 = 300; }
  const fs = Math.max(Math.max(x1 - x0, y1 - y0, 400) / 46, 8);

  const ann = [], kLead = [];
  // Maßtexte: ohne B/H-Vorsatz, Zahl mit mm dahinter
  // Abstand der Textgrundlinie von der Maßlinie: liegt der Text 'über' der Linie (Bildschirm-Aufwärtsrichtung des Textes) zur Außenseite, genügt wenig, sonst mehr
  // Textposition: Textmitte 0.95·fs neben der Maßlinie (auf der Seite von n), Grundlinie entsprechend versetzt
  const txp = (m, n, ang) => { const r = (ang * Math.PI) / 180, up = [Math.sin(r), -Math.cos(r)]; return [m[0] + n[0] * fs * 0.95 - up[0] * fs * 0.36, m[1] + n[1] * fs * 0.95 - up[1] * fs * 0.36]; };
  const txo = (ang, n) => { const r = (ang * Math.PI) / 180; return Math.sin(r) * n[0] - Math.cos(r) * n[1] >= 0 ? 1.3 : 0.55; };
  const fmtDim = (t) => { const x = String(t).replace(/^[BH] (?=\d)/, ''); return /\d$/.test(x) ? x + ' mm' : x; };
  // Kollisionsvermeidung für Maßtexte: Textfeld (gedreht) gegen bereits gesetzte Texte und Maßlinien prüfen, ggf. verschieben, zuletzt verkleinern
  const txB = [], dSeg = [];
  const obbHit = (A, B) => {
    for (const bx of [A, B]) for (const ax of [bx.t, [-bx.t[1], bx.t[0]]]) {
      const pr = (o2) => { const pts = []; for (const sx of [-1, 1]) for (const sy of [-1, 1]) pts.push((o2.c[0] + o2.t[0] * sx * o2.hw - o2.t[1] * sy * o2.hh) * ax[0] + (o2.c[1] + o2.t[1] * sx * o2.hw + o2.t[0] * sy * o2.hh) * ax[1]); return [Math.min(...pts), Math.max(...pts)]; };
      const pa = pr(A), pb = pr(B);
      if (pa[1] < pb[0] || pb[1] < pa[0]) return false;
    }
    return true;
  };
  const segHit = (s, B) => { // Strecke gegen gedrehtes Rechteck (Slab-Test im lokalen System)
    const loc = (q) => { const dx = q[0] - B.c[0], dy = q[1] - B.c[1]; return [dx * B.t[0] + dy * B.t[1], -dx * B.t[1] + dy * B.t[0]]; };
    const p0 = loc(s[0]), p1 = loc(s[1]);
    let t0 = 0, t1 = 1;
    for (const [i, h] of [[0, B.hw], [1, B.hh]]) {
      const dd = p1[i] - p0[i];
      if (Math.abs(dd) < 1e-9) { if (Math.abs(p0[i]) > h) return false; continue; }
      let ta = (-h - p0[i]) / dd, tb = (h - p0[i]) / dd; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return false;
    }
    return true;
  };
  const regSegs = (list) => list.forEach((s) => dSeg.push(s));
  const placeDimText = (a2, b2, n, ang, s, color) => {
    const r = (ang * Math.PI) / 180, t = [Math.cos(r), Math.sin(r)], up = [Math.sin(r), -Math.cos(r)];
    const label = fmtDim(s);
    let pick = null;
    for (const sc of [1, 0.82, 0.68]) {
      const f = fs * sc, hw = (label.length * 0.62 * f) / 2 + f * 0.12, hh = f * 0.56;
      for (const extra of [0, fs * 1.15]) for (const fr of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        const c = [a2[0] + (b2[0] - a2[0]) * fr + n[0] * (f * 0.95 + extra), a2[1] + (b2[1] - a2[1]) * fr + n[1] * (f * 0.95 + extra)];
        const B = { c, t, hw, hh };
        if (!txB.some((o2) => obbHit(o2, B)) && !dSeg.some((sg) => segHit(sg, B))) { pick = { c, f, B }; break; }
      }
      if (pick) break;
    }
    if (!pick) { const f = fs * 0.68, c = [(a2[0] + b2[0]) / 2 + n[0] * f * 0.95, (a2[1] + b2[1]) / 2 + n[1] * f * 0.95]; pick = { c, f, B: { c, t, hw: (label.length * 0.62 * f) / 2, hh: f * 0.56 } }; }
    txB.push(pick.B);
    ann.push({ k: 'text', x: pick.c[0] - up[0] * pick.f * 0.36, y: pick.c[1] - up[1] * pick.f * 0.36, s: label, fs: pick.f, anchor: 'middle', rot: ang, color, bold: true });
  };
  const dimLine = (A, B, text, rad, color = DIMC) => {
    const a = project(A, rot), b = project(B, rot);
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < fs * 2.6) return;
    const t = [dx / len, dy / len];
    // Hilfslinien laufen entlang einer Isometrieachse (wie im Export), nicht senkrecht zur Maßlinie auf dem Bildschirm
    const d3 = vsub(B, A), L3 = Math.hypot(d3[0], d3[1], d3[2]) || 1;
    let n = null, bs = -1e9;
    for (const c of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      if (Math.abs(vdot(c, d3)) / L3 > 0.1) continue;
      const v2 = project(c, rot), l2 = Math.hypot(v2[0], v2[1]);
      if (l2 < 0.25) continue;
      const nn = [v2[0] / l2, v2[1] / l2];
      if (Math.abs(nn[0] * t[1] - nn[1] * t[0]) < 0.3) continue;
      const sc = -nn[1] * 1 - nn[0] * 0.15;
      if (sc > bs) { bs = sc; n = nn; }
    }
    if (!n) { n = [-t[1], t[0]]; if (n[1] > 0.001 || (Math.abs(n[1]) <= 0.001 && n[0] < 0)) n = [-n[0], -n[1]]; }
    const off = (rad + fs * 2.2) / Math.max(0.6, Math.abs(n[0] * t[1] - n[1] * t[0]));
    const a2 = [a[0] + n[0] * off, a[1] + n[1] * off], b2 = [b[0] + n[0] * off, b[1] + n[1] * off];
    const e1 = [a[0] + n[0] * (rad + fs * 0.4), a[1] + n[1] * (rad + fs * 0.4)], e2 = [b[0] + n[0] * (rad + fs * 0.4), b[1] + n[1] * (rad + fs * 0.4)];
    const ext = fs * 0.5;
    ann.push({ k: 'line', pts: [e1, [a2[0] + n[0] * ext, a2[1] + n[1] * ext]], stroke: color, sw: 0.7 });
    ann.push({ k: 'line', pts: [e2, [b2[0] + n[0] * ext, b2[1] + n[1] * ext]], stroke: color, sw: 0.7 });
    ann.push({ k: 'line', pts: [a2, b2], stroke: color, sw: 0.9 });
    for (const q of [a2, b2]) ann.push({ k: 'line', pts: [[q[0] - (t[0] + n[0]) * fs * 0.3, q[1] - (t[1] + n[1]) * fs * 0.3], [q[0] + (t[0] + n[0]) * fs * 0.3, q[1] + (t[1] + n[1]) * fs * 0.3]], stroke: color, sw: 1.1 });
    let ang = (Math.atan2(t[1], t[0]) * 180) / Math.PI;
    if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    placeDimText(a2, b2, n, ang, text, color);
    regSegs([[e1, [a2[0] + n[0] * ext, a2[1] + n[1] * ext]], [e2, [b2[0] + n[0] * ext, b2[1] + n[1] * ext]], [a2, b2]]);
  };
  // Maßlinie aus 3D-Punkten: wird nach außen (weg vom Bauteil) abgesetzt und läuft im selben Winkel wie die Bauteilkanten
  const outside = (pt, hl, margin) => {
    let inside = true, md = Infinity;
    for (let i = 0; i < hl.length; i++) {
      const A = hl[i], B = hl[(i + 1) % hl.length], ex = B[0] - A[0], ey = B[1] - A[1], l2 = ex * ex + ey * ey || 1;
      if (ex * (pt[1] - A[1]) - ey * (pt[0] - A[0]) < 0) inside = false;
      const t = Math.max(0, Math.min(1, ((pt[0] - A[0]) * ex + (pt[1] - A[1]) * ey) / l2));
      md = Math.min(md, Math.hypot(pt[0] - A[0] - ex * t, pt[1] - A[1] - ey * t));
    }
    return !inside && md >= margin;
  };
    // Strahl vom Achspunkt nach außen bis zum Umriss des Teils → Hilfslinien beginnen bündig am Rand, nie im Bauteil
  const exitT = (pt, n, hl) => {
    let tm = 0;
    for (let i = 0; i < hl.length; i++) {
      const A = hl[i], B = hl[(i + 1) % hl.length], ex = B[0] - A[0], ey = B[1] - A[1];
      const den = n[0] * ey - n[1] * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = A[0] - pt[0], wy = A[1] - pt[1];
      const t = (wx * ey - wy * ex) / den, s = (wx * n[1] - wy * n[0]) / den;
      if (s >= -1e-6 && s <= 1 + 1e-6 && t > tm) tm = t;
    }
    return tm;
  };
  const hullCache = new Map();
  const hullOf = (en) => { if (!hullCache.has(en)) hullCache.set(en, entryPts2(en)); return hullCache.get(en); };
  // Freiraum entlang der ganzen Maßlinie: auch andere Bauteile der Zeichnung dürfen nicht geschnitten werden
  const clearT = (a, b, n, hl) => {
    if (o.partDims || o.only) return 0;
    let m = 0;
    for (const en of lay.entries) { const h2 = hullOf(en); if (h2 === hl || h2.length < 3) continue; for (let k = 0; k <= 8; k++) { const q = [a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8]; m = Math.max(m, exitT(q, n, h2)); } }
    return m;
  };
  const gC = {}, gOff = {};
  const dimLine3 = (dd, hl, color = DIMC, dry = false) => {
    const dir3 = vsub(dd.b, dd.a), L3 = Math.hypot(dir3[0], dir3[1], dir3[2]) || 1;
    const A2 = project(dd.a, rot), B2 = project(dd.b, rot);
    if (dd.kind === 'rad') {
      const dx = B2[0] - A2[0], dy = B2[1] - A2[1], l = Math.hypot(dx, dy);
      if (l < fs) return;
      let ang = (Math.atan2(dy, dx) * 180) / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      ann.push({ k: 'line', pts: [[A2[0], A2[1]], [B2[0], B2[1]]], stroke: color, sw: 0.9 });
      ann.push({ k: 'circ', x: B2[0], y: B2[1], r: fs * 0.18, fill: color, stroke: color, sw: 0.5 });
      // Text am Mittelpunkt-Ende (liegt außerhalb des Bauteils), nicht mitten im Teil
      const ux = -dx / l, uy = -dy / l, tp = [A2[0] + ux * fs * 2.2 - uy * fs * 0.6, A2[1] + uy * fs * 2.2 + ux * fs * 0.6];
      all.push(tp);
      ann.push({ k: 'text', x: tp[0], y: tp[1], s: fmtDim(dd.text), fs, anchor: 'middle', rot: ang, color, bold: true });
      return;
    }
    if (Math.hypot(B2[0] - A2[0], B2[1] - A2[1]) < fs * 2.2) return 'short';
    // Kandidaten: Achsmaße liegen an einer echten Bauteilkante (Ecke zu Ecke), übrige Maße an ihren Punkten
    const cands = [];
    if (dd.edge) {
      const { s, u, sz } = dd.edge;
      if (sz.D) for (let k = 0; k < 24; k++) { const ph = (k / 24) * Math.PI * 2, c = vadd(vmul(u, Math.cos(ph)), vmul(s, Math.sin(ph))); cands.push({ off3: vmul(c, sz.D / 2), c }); }
      else for (const s1 of [1, -1]) for (const u1 of [1, -1]) {
        const o3 = vadd(vmul(s, (s1 * sz.w) / 2), vmul(u, (u1 * sz.h) / 2));
        cands.push({ off3: o3, c: vmul(s, s1) }); cands.push({ off3: o3, c: vmul(u, u1) });
      }
    } else for (const v of dd.perp) for (const sg of [1, -1]) cands.push({ off3: [0, 0, 0], c: vmul(v, sg) });
    const tdir = (() => { const l = Math.hypot(B2[0] - A2[0], B2[1] - A2[1]) || 1; return [(B2[0] - A2[0]) / l, (B2[1] - A2[1]) / l]; })();
    let best = null;
    for (let pass = 0; pass < 2 && !best; pass++) {
    if (pass === 1) for (const v of [[1, 0, 0], [0, 1, 0], [0, 0, 1], vnorm(vcross(dir3, [1, 0, 0])), vnorm(vcross(dir3, [0, 0, 1]))]) for (const sg of [1, -1]) cands.push({ off3: [0, 0, 0], c: vmul(v, sg) });
    for (const cd of cands) {
      const c = cd.c;
      if (dd.group && gC[dd.group] && vdot(c, gC[dd.group]) < 0.999) continue;
      if (Math.abs(vdot(c, dir3)) / L3 > 0.1) continue;
      const v2 = project(c, rot), l2 = Math.hypot(v2[0], v2[1]);
      if (l2 < 0.25) continue;
      const n = [v2[0] / l2, v2[1] / l2];
      if (Math.abs(n[0] * tdir[1] - n[1] * tdir[0]) < (pass ? 0.2 : 0.3)) continue;
      const a = project(vadd(dd.a, cd.off3), rot), b = project(vadd(dd.b, cd.off3), rot);
      const ta = exitT(a, n, hl), tb = exitT(b, n, hl), off = Math.max(ta, tb, clearT(a, b, n, hl)) + fs * 1.4;
      // bevorzugt vorne links (unten links im Bild), wo meist Platz ist
      const score = off + ta * 0.6 + tb * 0.6 - fs * 1.2 * (-n[0] * 0.7 + n[1] * 0.7);
      if (!best || score < best.score - 1e-6) best = { c, n, ta, tb, off, score, a, b };
    }
    }
    if (!best) {
      // Notfall: Maßlinie senkrecht zur Bildlinie, auf der freieren Seite
      for (const sg of [1, -1]) {
        const n = [-tdir[1] * sg, tdir[0] * sg], a = A2, b = B2;
        const ta = exitT(a, n, hl), tb = exitT(b, n, hl), off = Math.max(ta, tb) + fs * 1.4;
        const score = off + ta * 0.6 + tb * 0.6 - fs * 1.2 * (-n[0] * 0.7 + n[1] * 0.7);
        if (!best || score < best.score) best = { c: null, n, ta, tb, off, score, a, b };
      }
    }
    if (!best) return false;
    if (dd.group) { if (dry) { gC[dd.group] = gC[dd.group] || best.c; gOff[dd.group] = Math.max(gOff[dd.group] || 0, best.off); return true; } best.off = Math.max(best.off, gOff[dd.group] || 0); }
    const a = best.a, b = best.b;
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const t = [dx / len, dy / len], n = best.n, off = best.off + fs * 1.7 * (dd.lvl - 1);
    const a2 = [a[0] + n[0] * off, a[1] + n[1] * off], b2 = [b[0] + n[0] * off, b[1] + n[1] * off], gp = fs * 0.35, ext = fs * 0.5;
    [a2, b2, a, b].forEach((q) => all.push([q[0], q[1]]));
    ann.push({ k: 'line', pts: [[a[0] + n[0] * (best.ta + gp), a[1] + n[1] * (best.ta + gp)], [a2[0] + n[0] * ext, a2[1] + n[1] * ext]], stroke: color, sw: 0.7 });
    ann.push({ k: 'line', pts: [[b[0] + n[0] * (best.tb + gp), b[1] + n[1] * (best.tb + gp)], [b2[0] + n[0] * ext, b2[1] + n[1] * ext]], stroke: color, sw: 0.7 });
    ann.push({ k: 'line', pts: [a2, b2], stroke: color, sw: 0.9 });
    for (const q of [a2, b2]) ann.push({ k: 'line', pts: [[q[0] - (t[0] + n[0]) * fs * 0.3, q[1] - (t[1] + n[1]) * fs * 0.3], [q[0] + (t[0] + n[0]) * fs * 0.3, q[1] + (t[1] + n[1]) * fs * 0.3]], stroke: color, sw: 1.1 });
    let ang = (Math.atan2(t[1], t[0]) * 180) / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    placeDimText(a2, b2, n, ang, dd.text, color);
    regSegs([[[a[0] + n[0] * (best.ta + gp), a[1] + n[1] * (best.ta + gp)], [a2[0] + n[0] * ext, a2[1] + n[1] * ext]], [[b[0] + n[0] * (best.tb + gp), b[1] + n[1] * (best.tb + gp)], [b2[0] + n[0] * ext, b2[1] + n[1] * ext]], [a2, b2]]);
    return true;
  };
  for (const e of lay.entries) {
    if (o.only && e.part.id !== o.only && e.attach !== o.only) continue;
    const rad = e.round ? (e.rad || 100) : 0;
    const rr = e.round ? rad : Math.max(...(e.frames || [{ w: 100, h: 100 }]).map((f) => Math.max(f.w || 0, f.h || 0))) / 2 * 0.8;
    if (o.partDims) {
      const hl = entryPts2(e);
      for (const k of Object.keys(gC)) { delete gC[k]; delete gOff[k]; }
      for (const dd of e.dims || []) if (dd.group && !(!e.round && /^[BH] \d/.test(dd.text))) dimLine3(dd, hl, undefined, true);
      const missB = [];
      for (const dd of e.dims || []) { if (!e.round && /^[BH] \d/.test(dd.text)) continue; const r3 = dimLine3(dd, hl);  if (r3 !== true && /^[BH] \d/.test(dd.text) && !missB.some((q) => q.text === dd.text)) missB.push(dd); }
      if (missB.length) {
        // nicht an der Kante bemaßbar (in Blickrichtung verkürzt): Breite oben links, Höhe links seitlich
        const bw = missB.find((q) => q.text[0] === 'B'), bh = missB.find((q) => q.text[0] === 'H');
        if (bw) ann.push({ k: 'text', x: x0, y: y0 - fs * 1.2, s: 'Breite ' + fmtDim(bw.text), fs, anchor: 'start', color: DIMC, bold: true });
        if (bh) ann.push({ k: 'text', x: x0 - fs * 1.2, y: (y0 + y1) / 2, s: 'Höhe ' + fmtDim(bh.text), fs, anchor: 'middle', rot: -90, color: DIMC, bold: true });
        if (bw) all.push([x0, y0 - fs * 3]); if (bh) all.push([x0 - fs * 3, (y0 + y1) / 2]);
      }
      for (const ht of e.holeTags || []) { const q = project(ht.p, rot); all.push([q[0], q[1]]); ann.push({ k: 'text', x: q[0], y: q[1] + fs * 0.3, s: ht.text, fs: fs * 0.9, anchor: 'middle', color: DIMC, bold: true }); }
      for (const nt of e.notes || []) {
        if (nt.lead) { const q0 = project(nt.p, rot); if (Number.isFinite(q0[0]) && Number.isFinite(q0[1])) kLead.push({ q: q0, text: nt.text }); continue; }
        const v2 = project(nt.out, rot), l2 = Math.hypot(v2[0], v2[1]) || 1, q = project(vadd(nt.p, vmul(nt.out, nt.half || 0)), rot);
        const nn2 = [v2[0] / l2, v2[1] / l2], pos = [q[0] + nn2[0] * (exitT(q, nn2, hl) + fs * 1.6), q[1] + nn2[1] * (exitT(q, nn2, hl) + fs * 1.6)];
        all.push(pos); ann.push({ k: 'text', x: pos[0], y: pos[1] + fs * 0.3, s: nt.text, fs, anchor: 'middle', color: DIMC, bold: true });
      }
    }
    // Maße an die Bauteilkante legen (nicht an die Mittelachse) und so, dass die Maßlinie das Bauteil nicht schneidet
    let hlE = null;
    const edgeDim = (dd, fr) => {
      if (!fr || !fr.size) return false;
      hlE = hlE || entryPts2(e);
      return dimLine3({ a: dd.a, b: dd.b, text: dd.text, perp: [], lvl: 1, edge: { s: vcross(fr.d, fr.u), u: fr.u, sz: fr.size } }, hlE);
    };
    if (e.dim && o.dims !== false && !o.partDims && !edgeDim(e.dim, e.pin)) dimLine(e.dim.a, e.dim.b, e.dim.text, rr);
    if (e.dim2 && o.dims !== false && !o.partDims && !edgeDim(e.dim2, e.ports?.b || null)) dimLine(e.dim2.a, e.dim2.b, e.dim2.text, e.round ? (e.part.Db || e.part.rn || 50) / 2 : Math.max(e.part.w2 || 0, e.part.h2 || 0) / 2 * 0.8);
    for (const fn of e.fins || []) {
      const q = project(fn.p, rot), q0 = project(vadd(fn.p, fn.out), rot);
      const v = [q0[0] - q[0], q0[1] - q[1]], l = Math.hypot(v[0], v[1]) || 1;
      const pos = [q[0] + (v[0] / l) * fs * 1.5, q[1] + (v[1] / l) * fs * 1.5 + fs * 0.3 + (fn.text === 'S' ? fs * 1.3 : 0)];
      all.push(pos); ann.push({ k: 'text', x: pos[0], y: pos[1], s: fn.text, fs: fs * 0.85, anchor: 'middle', color: '#7a2fd0', bold: true });
    }
    if (e.mid && !e.attach) {
      const m = project(e.mid, rot);
      const hl2 = entryPts2(e);
      let md = Infinity, inside = true;
      for (let i3 = 0; i3 < hl2.length; i3++) {
        const A = hl2[i3], B = hl2[(i3 + 1) % hl2.length], ex = B[0] - A[0], ey = B[1] - A[1], l2 = ex * ex + ey * ey || 1;
        if (ex * (m[1] - A[1]) - ey * (m[0] - A[0]) < 0) inside = false;
        const tt = Math.max(0, Math.min(1, ((m[0] - A[0]) * ex + (m[1] - A[1]) * ey) / l2));
        md = Math.min(md, Math.hypot(m[0] - A[0] - ex * tt, m[1] - A[1] - ey * tt));
      }
      let bx = m[0], by = m[1];
      const fp = (e.frames || []).map((f) => project(f.p, rot));
      const span = fp.length > 1 ? Math.max(...fp.map((q) => Math.hypot(q[0] - fp[0][0], q[1] - fp[0][1]))) : 1e9;
      // Nummer so weit verkleinern, bis sie aufs Bauteil passt; erst bei sehr kleinen Teilen außen mit Führungslinie
      const availR = inside ? Math.min(md, span * 0.5) : 0;
      let kf = Math.min(1, availR / (fs * 0.85 * 1.15));
      const outside2 = kf < 0.4 && hl2.length > 2;
      if (outside2) kf = 0.6;
      if (outside2) {
        // kleines Teil: Nummer außen, mit Führungslinie zum Teil (Punkt)
        let bestO = null;
        for (const dir of [[0, 1], [-0.7, 0.7], [0.7, 0.7], [-1, 0], [1, 0], [0, -1]]) {
          let tm = 0;
          for (let i3 = 0; i3 < hl2.length; i3++) {
            const A = hl2[i3], B = hl2[(i3 + 1) % hl2.length], ex = B[0] - A[0], ey = B[1] - A[1], den = dir[0] * ey - dir[1] * ex;
            if (Math.abs(den) < 1e-9) continue;
            const wx = A[0] - m[0], wy = A[1] - m[1], t2 = (wx * ey - wy * ex) / den, s2 = (wx * dir[1] - wy * dir[0]) / den;
            if (s2 >= -1e-6 && s2 <= 1 + 1e-6 && t2 > tm) tm = t2;
          }
          if (!bestO || tm < bestO.tm - fs * 0.5) bestO = { dir, tm };
        }
        const L2 = Math.hypot(bestO.dir[0], bestO.dir[1]), dd2 = bestO.tm + fs * 1.2;
        bx = m[0] + (bestO.dir[0] / L2) * dd2; by = m[1] + (bestO.dir[1] / L2) * dd2;
        all.push([bx, by]);
        if (o.nos !== false) ann.push({ k: 'line', pts: [[m[0], m[1]], [bx, by]], stroke: '#8a6d00', sw: 0.7, part: e.part.id });
        if (o.nos !== false) ann.push({ k: 'circ', x: m[0], y: m[1], r: fs * 0.2, fill: '#8a6d00', stroke: '#8a6d00', sw: 0.5, part: e.part.id });
      }
      const isel = e.part.id === sel;
      if (o.nos !== false) ann.push({ k: 'circ', x: bx, y: by, r: fs * 0.85 * kf, fill: isel ? '#2f6fed' : '#fff7d6', stroke: isel ? '#2f6fed' : '#8a6d00', sw: 1, part: e.part.id });
      if (o.nos !== false) ann.push({ k: 'text', x: bx, y: by + fs * 0.33 * kf, s: String(e.no), fs: fs * 0.95 * kf, anchor: 'middle', color: isel ? '#fff' : '#3d3000', bold: true, part: e.part.id });
      const par = lay.entries.find((x) => x.part.id === e.pin.key.split(':')[0]);
      if (e.part.seam != null && o.seam !== false && e.frames && (!par || seamsText(iso, par.part) !== seamsText(iso, e.part))) {
        const sl2 = seamLine(iso, e);
        if (sl2 && sl2.length > 1) {
          const nS = sl2.length, pa = nS > 2 ? sl2[Math.floor((nS - 1) / 2)] : vadd(vmul(sl2[0], 0.7), vmul(sl2[nS - 1], 0.3));
          const qa = project(pa, rot), qs = project(sl2[0], rot), qe = project(sl2[nS - 1], rot);
          let tx = qe[0] - qs[0], ty = qe[1] - qs[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
          let nx = -ty, ny = tx; if (ny > 0) { nx = -nx; ny = -ny; }
          const tp = [qa[0] + nx * fs * 1.9, qa[1] + ny * fs * 1.9 + fs * 0.3];
          all.push(tp);
          ann.push({ k: 'text', x: tp[0], y: tp[1], s: `${seamsOf(e.part).length > 1 ? 'Nähte' : 'Naht'} ${seamsText(iso, e.part)}`, fs: fs * 0.8, anchor: 'middle', color: '#b0201a', part: e.part.id });
        }
      }
    }
  }
  // Querschnittsmaße: an jedem Querschnitt (Anfang, jede Verbindung, Ende) einmal, mittig an der Kante der sichtbaren Seite.
  // Nur wo die Seite sichtbar ist und der Text kein anderes (davor gezeichnetes) Bauteil verdeckt; sonst kleiner, sonst weglassen.
  if (o.sizeLabels !== false && o.dims !== false) {
    const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => { const q = rotZ(v, rot); return q[0] + q[1] + q[2]; });
    const vis = (n) => n[0] * V[0] + n[1] * V[1] + n[2] * V[2] > 0.25;
    const placed = [];
    const SKIP = ['cap', 'kantung', 'tank', 'kappe', 'armcap', 'flcap'];
    const inPoly = (pt2, poly) => { // konvexes Polygon, beliebige Orientierung
      let sg = 0;
      for (let i = 0; i < poly.length; i++) {
        const A = poly[i], B = poly[(i + 1) % poly.length], c = (B[0] - A[0]) * (pt2[1] - A[1]) - (B[1] - A[1]) * (pt2[0] - A[0]);
        if (Math.abs(c) < 1e-9) continue;
        const sgn = c > 0 ? 1 : -1; if (sg === 0) sg = sgn; else if (sg !== sgn) return false;
      }
      return true;
    };
    const rankOf = (id) => (drawRank && drawRank.get(id)) ?? -1;
    // Versuch, den Text für einen Ring auf einer Seite zu platzieren
    const tryPut = (owner, E, tdir, bdir, text, edgeLen) => {
      const q0 = project(E, rot), q1 = project(vadd(E, vmul(tdir, 100)), rot);
      let tx = q1[0] - q0[0], ty = q1[1] - q0[1]; const tl = Math.hypot(tx, ty); if (tl < 1e-6) return false;
      tx /= tl; ty /= tl;
      const pxPerMm = tl / 100;
      // Körperlänge dieses Teils in Richtung bdir (Tiefe der Seitenfläche)
      let Lb = 0; for (const q of entryPts3(owner)) Lb = Math.max(Lb, vdot(vsub(q, E), bdir));
      if (Lb < 1) return false;
      const face = [vadd(E, vmul(tdir, -edgeLen / 2)), vadd(E, vmul(tdir, edgeLen / 2)), vadd(vadd(E, vmul(tdir, edgeLen / 2)), vmul(bdir, Lb)), vadd(vadd(E, vmul(tdir, -edgeLen / 2)), vmul(bdir, Lb))].map((q) => { const w = project(q, rot); return [w[0], w[1]]; });
      const qb = project(vadd(E, vmul(bdir, 100)), rot);
      let bx = qb[0] - q0[0], by = qb[1] - q0[1]; const bl = Math.hypot(bx, by); if (bl < 1e-6) return false;
      bx /= bl; by /= bl;
      const dd = bx * -ty + by * tx;
      if (Math.abs(dd) < 0.2) return false;
      const nx = dd >= 0 ? -ty : ty, ny = dd >= 0 ? tx : -tx;
      let ang = (Math.atan2(ty, tx) * 180) / Math.PI; while (ang >= 90) ang -= 180; while (ang < -90) ang += 180;
      const ar = (ang * Math.PI) / 180, up = [Math.sin(ar), -Math.cos(ar)], tg = [Math.cos(ar), Math.sin(ar)];
      const others = lay.entries.filter((x) => x !== owner && (!o.only || x.part.id === o.only) && !x.attach);
      for (const sc of [1, 0.85, 0.7, 0.58, 0.48]) {
        const f = fs * 0.85 * sc, hw = (text.length * 0.62 * f) / 2 + f * 0.1, hh = f * 0.6;
        if (edgeLen * pxPerMm < hw * 2 + f * 0.4) continue;
        const c = [q0[0] + nx * (hh + f * 0.25), q0[1] + ny * (hh + f * 0.25)]; // Mitte der Kante, knapp in der Fläche
        const box = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a1, b1]) => [c[0] + tg[0] * hw * a1 + up[0] * hh * b1, c[1] + tg[1] * hw * a1 + up[1] * hh * b1]);
        const samp = [...box, c, [c[0] + tg[0] * hw, c[1] + tg[1] * hw], [c[0] - tg[0] * hw, c[1] - tg[1] * hw]];
        if (!samp.every((q) => inPoly(q, face))) continue; // muss ganz auf der Seitenfläche liegen
        if (others.some((x) => rankOf(x.part.id) > rankOf(owner.part.id) && samp.some((q) => inPoly(q, hullOf(x))))) continue; // von einem davor liegenden Teil verdeckt
        if (placed.some((pc) => Math.hypot(pc[0] - c[0], pc[1] - c[1]) < f * 1.6 + hw)) continue;
        // nicht auf Positionsnummern oder andere Texte setzen
        if (ann.some((a) => (a.k === 'circ' && a.r > 0 && samp.some((q) => Math.hypot(q[0] - a.x, q[1] - a.y) < a.r + 1))
          || (a.k === 'text' && a.s && !a.rot && samp.some((q) => Math.abs(q[0] - a.x) < String(a.s).length * 0.31 * a.fs + 1 && Math.abs(q[1] - (a.y - a.fs * 0.3)) < a.fs * 0.6))
          || (a.k === 'text' && a.s && a.rot && Math.hypot(a.x - c[0], a.y - c[1]) < String(a.s).length * 0.31 * a.fs + hw))) continue;
        placed.push(c);
        all.push(c);
        ann.push({ k: 'text', x: c[0] - up[0] * f * 0.36, y: c[1] - up[1] * f * 0.36, s: text, fs: f, anchor: 'middle', rot: ang, color: DIMC, bold: true });
        return true;
      }
      return false;
    };
    // Kanten eines Querschnitts auf den sichtbaren Seiten
    const putRing = (owner, rg) => {
      const { p, d, u, size, body } = rg;
      if (!size || !d || !u) return false;
      const bdir = vmul(d, body);
      let ok = false;
      if (size.D != null) {
        const dn = vnorm(d); let nrm = vsub(V, vmul(dn, vdot(V, dn))); const l = Math.hypot(...nrm); if (l < 1e-6) return false; nrm = vmul(nrm, 1 / l);
        return tryPut(owner, vadd(p, vmul(nrm, size.D / 2)), vcross(nrm, dn), bdir, `Ø${Math.round(size.D)}`, Math.PI * size.D / 2);
      }
      if (size.w == null) return false;
      const sv = vnorm(vcross(d, u));
      for (const [n, tg, half, len] of [[u, sv, size.h / 2, size.w], [vmul(u, -1), sv, size.h / 2, size.w], [sv, u, size.w / 2, size.h], [vmul(sv, -1), u, size.w / 2, size.h]]) {
        if (!vis(n)) continue;
        if (tryPut(owner, vadd(p, vmul(n, half)), tg, bdir, String(Math.round(len)), len)) ok = true;
      }
      return ok;
    };
    // Ringe einsammeln: Anfang jedes Teils und jedes Ende; ein gemeinsamer Ring (Verbindung) nur einmal, wahlweise auf der Seite des einen oder anderen Teils
    const rings = new Map();
    const addRing = (key, owner, rg) => { if (!rings.has(key)) rings.set(key, []); rings.get(key).push({ owner, rg }); };
    for (const e of lay.entries) {
      if (o.only && e.part.id !== o.only) continue;
      const pt = e.part, pin = e.pin;
      if (!pin || !pin.size || SKIP.includes(pt.type) || (o.partDims && e.round)) continue;
      const partial = pt.at && pt.sz;
      addRing(partial ? pt.from + '#' + pt.id : (pt.from || pt.id + ':0'), e, { p: pin.p, d: pin.d, u: pin.u, size: pin.size, body: 1 });
      for (const [k, port] of Object.entries(e.ports || {})) {
        if (!port || !port.size) continue;
        addRing(pt.id + ':' + k, e, { p: port.p, d: port.d, u: port.u, size: port.size, body: -1 });
      }
    }
    for (const [, cands] of rings) for (const c of cands) { if (putRing(c.owner, c.rg)) break; }
  }
  // Achsenkreuz
  const ax = [x0 + fs * 3, y1 + fs * 3.5];
  all.push([ax[0] - fs, ax[1] - fs * 4]); all.push([ax[0] + fs * 5, ax[1] + fs * 2]);
  const r4 = (((rot || 0) % 4) + 4) % 4, rotated = r4 > 0.01 && r4 < 3.99; // gegenüber der Grundansicht gedreht?
  for (const [lab, v] of [['vorne links', [1, 0, 0]], ['vorne rechts', [0, 1, 0]], ['oben', [0, 0, 1]]]) {
    const q = project(v, rot), q0 = project([0, 0, 0], rot);
    const dx = q[0] - q0[0], dy = q[1] - q0[1], an = dx > 0.3 ? 'start' : dx < -0.3 ? 'end' : 'middle', w = lab.length * fs * 0.45;
    // Text immer neben dem Achsenende (nicht auf der Linie): seitlich bei schrägen Achsen, darüber/darunter bei senkrechten
    const tx = ax[0] + dx * fs * 3 + (an === 'start' ? fs * 0.5 : an === 'end' ? -fs * 0.5 : 0), ty = ax[1] + dy * fs * 3 + (an === 'middle' ? (dy > 0 ? fs * 1.3 : -fs * 0.5) : fs * 0.3);
    ann.push({ k: 'line', pts: [ax, [ax[0] + dx * fs * 3, ax[1] + dy * fs * 3]], stroke: '#556', sw: 1 });
    ann.push({ k: 'text', x: tx, y: ty, s: lab, fs: fs * 0.8, anchor: an, color: '#556' });
    all.push([an === 'end' ? tx - w : tx, ty - fs], [an === 'start' ? tx + w : tx, ty + fs * 0.4]);
  }
  if (rotated) {
    ann.push({ k: 'text', x: ax[0] - fs, y: ax[1] + fs * 3.6, s: 'Richtungen wie in der Grundansicht, Achsenkreuz zeigt die Lage in dieser Ansicht', fs: fs * 0.7, anchor: 'start', color: '#556' });
    all.push([ax[0] - fs, ax[1] + fs * 4.4], [ax[0] + fs * 30, ax[1] + fs * 4.4]);
  }
  // Anfasspunkte des gewählten Teils (nur Bildschirm)
  for (const xd of o.xdims || []) dimLine(xd.a, xd.b, xd.text, xd.rad || 0);
  if (o.handles) {
    const se = lay.entries.find((x) => x.part.id === sel);
    if (se) handlesOf(iso, se).forEach((h, i) => {
      const q = project(h.p, rot);
      all.push([q[0], q[1]]);
      ann.push({ k: 'circ', x: q[0], y: q[1], r: fs * 0.95, fill: '#ff9f1c', stroke: '#8a4b00', sw: 1.4, handle: i });
    });
  }
  // Freie Anschlüsse
  for (const p of ports) {
    const isel = p.key === selPort;
    ann.push({ k: 'circ', x: p.q[0], y: p.q[1], r: fs * 0.8, fill: isel ? '#ff9f1c' : '#ffffff', stroke: isel ? '#c46a00' : '#2f6fed', sw: 1.4, port: p.key });
    ann.push({ k: 'text', x: p.q[0], y: p.q[1] + fs * 0.4, s: '+', fs: fs * 1.1, anchor: 'middle', color: isel ? '#fff' : '#2f6fed', bold: true, port: p.key });
    if (p.key === 'start') ann.push({ k: 'text', x: p.q[0], y: p.q[1] - fs * 1.3, s: 'Start', fs: fs * 0.8, anchor: 'middle', color: '#2f6fed' });
  }
  if (kLead.length) { // Kantungs-Beschriftungen: gleiche Angaben zusammengefasst, in zwei Spalten links/rechts neben der Zeichnung, mit Hinweislinien
    let rx = -Infinity, lxm = Infinity; for (const [x] of all) { rx = Math.max(rx, x); lxm = Math.min(lxm, x); }
    const byT = new Map(); for (const k of kLead) { if (!byT.has(k.text)) byT.set(k.text, []); byT.get(k.text).push(k.q); }
    const grps = [...byT].map(([text, qs]) => ({ text: qs.length === kLead.length && qs.length > 1 ? text + ' (alle Seiten)' : text, qs, q: qs.reduce((a, b) => [a[0] + b[0] / qs.length, a[1] + b[1] / qs.length], [0, 0]), all: qs.length === kLead.length && qs.length > 1 }));
    const cx = grps.reduce((t, k) => t + k.q[0], 0) / grps.length, gap = fs * 1.9;
    for (const side of [1, -1]) {
      const grp = grps.filter((k) => (grps.length === 1 ? side > 0 : side > 0 ? k.q[0] >= cx : k.q[0] < cx)).sort((a, b) => a.q[1] - b.q[1]);
      if (!grp.length) continue;
      const my = grp.reduce((t, k) => t + k.q[1], 0) / grp.length, lx = side > 0 ? rx + fs * 3 : lxm - fs * 3;
      grp.forEach((k, i) => {
        const ty = my + (i - (grp.length - 1) / 2) * gap, w = k.text.length * fs * 0.62;
        for (const q of k.all ? [k.qs[0]] : k.qs) {
          ann.push({ k: 'line', pts: [q, [lx - side * fs * 0.4, ty - fs * 0.3]], stroke: DIMC, sw: 0.7 });
          ann.push({ k: 'circ', x: q[0], y: q[1], r: fs * 0.25, fill: DIMC, stroke: DIMC, sw: 0.5 });
        }
        ann.push({ k: 'text', x: lx, y: ty, s: k.text, fs, anchor: side > 0 ? 'start' : 'end', color: DIMC, bold: true });
        all.push([lx + side * w, ty - fs], [lx, ty + fs]);
      });
    }
  }
  // Nur endliche Punkte zählen: ein Teil mit fehlendem Maß (NaN) darf den Bildausschnitt nicht zerstören
  const fin = (v) => Number.isFinite(v);
  let bx0 = fin(x0) ? x0 : Infinity, by0 = fin(y0) ? y0 : Infinity, bx1 = fin(x1) ? x1 : -Infinity, by1 = fin(y1) ? y1 : -Infinity;
  for (const [x, y] of all) { if (!fin(x) || !fin(y)) continue; bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
  if (!(bx1 > bx0 && by1 > by0)) { bx0 = 0; by0 = 0; bx1 = 1000; by1 = 1000; }
  const m = fs * 4;
  // Formen mit nicht endlichen Koordinaten (Teil mit fehlendem Maß) werden weggelassen statt das SVG/PDF zu zerstören
  const finiteDeep = (v) => (typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) ? v.every(finiteDeep) : v && typeof v === 'object' ? Object.values(v).every(finiteDeep) : true);
  const dropped = new Set(); let droppedOther = 0;
  const kept = [...prims, ...ann].filter((q) => { if (finiteDeep(q)) return true; if (q.part) dropped.add(q.part); else droppedOther++; return false; });
  // dropped = Teile, von denen Zeichenteile wegen ungültiger Zahlen fehlen (müssen im Plan/PDF gekennzeichnet werden)
  return { prims: kept, bbox: [bx0 - m, by0 - m, bx1 + m, by1 + m], fs, dropped: [...dropped], droppedOther };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function primsToSVG(prims) {
  return prims.map((p) => {
    const data = (p.part ? ` data-part="${p.part}"` : '') + (p.port ? ` data-port="${p.port}"` : '') + (p.handle !== undefined ? ` data-handle="${p.handle}"` : '');
    const dash = p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : '';
    if (p.k === 'poly') return `<polygon points="${p.pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ')}" fill="${p.fill || 'none'}" stroke="${p.stroke}" stroke-width="${p.sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"${data}/>`;
    if (p.k === 'line') return `<polyline points="${p.pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ')}" fill="${p.fill || 'none'}" stroke="${p.stroke}" stroke-width="${p.sw}" vector-effect="non-scaling-stroke"${dash}${data} pointer-events="none"/>`;
    if (p.k === 'circ') return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.sw}" vector-effect="non-scaling-stroke"${data}/>`;
    if (p.k === 'text') return `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" font-size="${p.fs.toFixed(1)}" text-anchor="${p.anchor || 'start'}" fill="${p.color || '#000'}" font-family="Helvetica,Arial,sans-serif"${p.bold ? ' font-weight="700"' : ''}${p.rot ? ` transform="rotate(${p.rot.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})"` : ''}${data} pointer-events="${p.part || p.port ? 'auto' : 'none'}">${esc(p.s)}</text>`;
    return '';
  }).join('');
}

// ---------- PDF ----------
const hex = (c) => {
  if (!c || c === 'none') return null;
  let m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(c);
  if (m) return [+m[1], +m[2], +m[3]];
  m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i.exec(c);
  if (!m) return [0, 0, 0];
  const v = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  return m[4] ? v.map((x) => Math.round((x + 255) / 2)) : v;
};
export const PDF_WARN = [];
// Teile, die im erzeugten PDF fehlen oder unvollständig sind: Texte je Isometrie (leer = Plan vollständig)
export const PDF_INCOMPLETE = [];
let PDF_CTX = '';
function drawPrims(doc, prims, box, bbox) {
  const [bx0, by0, bx1, by1] = bbox, [X, Y, W, H] = box;
  const sc = Math.min(W / (bx1 - bx0), H / (by1 - by0));
  const ox = X + (W - (bx1 - bx0) * sc) / 2, oy = Y + (H - (by1 - by0) * sc) / 2;
  const tx = (x) => ox + (x - bx0) * sc, ty = (y) => oy + (y - by0) * sc;
  for (const p of prims) {
    if (p.port || p.handle !== undefined) continue;
    const dashOn = p.dash && p.stroke.length < 8;
    if (p.k === 'poly' || p.k === 'line') {
      const pts = p.pts.map((q) => [tx(q[0]), ty(q[1])]);
      if (pts.length < 2 || !pts.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]))) continue;
      const st = hex(p.stroke), fl = p.k === 'poly' || (p.fill && p.fill !== 'none') ? hex(p.fill) : null;
      doc.setLineWidth(Math.max(0.1, p.sw * 0.17));
      if (st) doc.setDrawColor(...st);
      if (fl) doc.setFillColor(...fl);
      doc.setLineDashPattern(dashOn ? [1.6, 0.9] : [], 0);
      const rel = pts.slice(1).map((q, i) => [q[0] - pts[i][0], q[1] - pts[i][1]]);
      try { doc.lines(rel, pts[0][0], pts[0][1], [1, 1], fl ? (st ? 'FD' : 'F') : 'S', p.k === 'poly'); } catch (err) { PDF_WARN.push(`${PDF_CTX}: ${p.k} ${pts.length} Pkt, ${JSON.stringify(pts[0])}, ${p.stroke}/${p.fill}`); }
    } else if (p.k === 'circ') {
      doc.setLineDashPattern([], 0);
      doc.setLineWidth(0.2);
      doc.setDrawColor(...hex(p.stroke)); doc.setFillColor(...hex(p.fill));
      doc.circle(tx(p.x), ty(p.y), p.r * sc, 'FD');
    } else if (p.k === 'text') {
      doc.setFont('helvetica', p.bold ? 'bold' : 'normal');
      doc.setFontSize(Math.max(4, p.fs * sc * 2.835));
      doc.setTextColor(...hex(p.color || '#000000'));
      doc.text(String(p.s), tx(p.x), ty(p.y), { align: p.anchor === 'middle' ? 'center' : 'left', angle: p.rot ? -p.rot : 0 });
    }
  }
  doc.setLineDashPattern([], 0);
  doc.setTextColor(0);
}

export function isoRows(iso, lay) {
  return lay.entries.filter((e) => !e.dup).map((e) => [
    String(e.no), partName(e.part, e.round) + (e.qty > 1 ? ` (${e.qty}×)` : ''), partDims(iso, e),
    e.round ? (e.frames && e.part.seam != null && !['cap', 'torect', 'torund'].includes(e.part.type) ? seamsText(iso, e.part) : '–') : '–',
    e.part.mat || iso.sheet || '',
    e.part.note || '',
  ]);
}

// Querschnitt mit Eckverbindungen für das PDF (einmalig je Blatt)
function pdfSection(doc, x0, y0, bw, size, kn) {
  const w = size.w, h = size.h, sc = Math.min((bw - 34) / w, 40 / h), rw = w * sc, rh = h * sc;
  const rx = x0 + 17, ry = y0 + 12;
  doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text('Kanalaufbau – Querschnitt', x0, y0 + 3);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
  doc.setDrawColor(170); doc.setLineWidth(0.15); doc.setLineDashPattern([1, 1], 0); doc.rect(rx, ry, rw, rh); doc.setLineDashPattern([], 0);
  doc.setTextColor(90); doc.text(`${w} × ${h}`, rx + rw / 2, ry + rh / 2, { align: 'center' }); doc.text('Deckel', rx + rw / 2, ry - 3, { align: 'center' }); doc.text('Boden', rx + rw / 2, ry + rh + 6, { align: 'center' });
  const Lg = 9, g = 1.1;
  const line = (pts, c, lw) => { doc.setDrawColor(...c); doc.setLineWidth(lw); if (pts.some((q) => !Number.isFinite(q[0]) || !Number.isFinite(q[1]))) { PDF_WARN.push('Querschnitt'); return; } doc.lines(pts.slice(1).map((q, i) => [q[0] - pts[i][0], q[1] - pts[i][1]]), pts[0][0], pts[0][1]); };
  const HOR = [74, 93, 112], SIDE = [109, 139, 171], FL = [224, 113, 26];
  [[1, 0, -1, 1], [0, 0, 1, 1], [0, 1, 1, -1], [1, 1, -1, -1]].forEach(([bx, by, sx, sy], i) => {
    const c = kn.corners[i], cx = bx ? rx + rw : rx, cy = by ? ry + rh : ry, F = Math.min(8, Math.max(2.5, (c.ov || 0) * 0.3));
    const P = (pts, col, lw = 0.45) => line(pts.map(([a, b]) => [cx + sx * a, cy + sy * b]), col, lw);
    switch (c.t) {
      case 'h-aussen': P([[g, g], [g, Lg]], SIDE); P([[0, 0], [Lg, 0]], HOR); P([[0, 0], [0, F]], FL, 0.7); break;
      case 'h-innen': P([[0, 0], [0, Lg]], SIDE); P([[g, g], [Lg, g]], HOR); P([[g, g], [g, g + F]], FL, 0.7); break;
      case 's-aussen': P([[0, g], [Lg, g]], HOR); P([[0, 0], [0, Lg]], SIDE); P([[0, 0], [F, 0]], FL, 0.7); break;
      case 's-innen': P([[0, 0], [Lg, 0]], HOR); P([[g, g], [g, Lg]], SIDE); P([[g, g], [g + F, g]], FL, 0.7); break;
      default: P([[0, 0], [Lg, 0]], HOR); P([[0, g], [0, Lg]], SIDE);
    }
    doc.setTextColor(40); doc.setFontSize(6.5);
    doc.text(String(i + 1), cx + (bx ? 2.4 : -2.4), cy + (by ? 4 : -2), { align: bx ? 'left' : 'right' });
  });
  doc.setTextColor(0);
}
export function isoPDF(site, isos, rot = 0, opt = {}) {
  PDF_WARN.length = 0; PDF_INCOMPLETE.length = 0; PDF_CTX = 'Hauptzeichnung';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  // Ungültige Zahlen nie als „NaN“ im Plan: sichtbar als „?“ (zusammen mit dem roten Hinweisbalken)
  { const clean = (t) => (Array.isArray(t) ? t.map(clean) : typeof t === 'string' ? t.replace(/NaN|undefined|Infinity/g, '?') : t); const t0 = doc.text.bind(doc); doc.text = (t, ...r) => t0(clean(t), ...r); }
  const W = 297, M = 10, parts = !!opt.parts, kn = kanalOf(site); setKanalCtx(site?.kanal);
  let first = true;
  const page = () => { if (!first) doc.addPage('a4', 'landscape'); first = false; };
  const header = (title, sub) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(0);
    doc.text(title, M, M + 5);
    doc.setFontSize(9); doc.setFont('helvetica', 'normal');
    doc.text([site.name || 'Baustelle', new Date().toLocaleDateString('de-DE')].join('  ·  '), W - M, M + 4, { align: 'right' });
    doc.setFontSize(8.5);
    doc.text(sub, M, M + 10);
    doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(M, M + 12, W - M, M + 12);
  };
  // Roter Balken: Plan ist nicht vollständig (Teile fehlen wegen ungültiger Maße). Darf nie unbemerkt bleiben.
  const BN = 6;
  const banner = (txt) => { doc.setFillColor(194, 40, 20); doc.rect(M, M + 13.2, W - 2 * M, 5.2, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(255, 255, 255); doc.text(doc.splitTextToSize(txt, W - 2 * M - 4)[0], M + 2, M + 16.8); doc.setTextColor(0); doc.setFont('helvetica', 'normal'); };
  isos.forEach((iso) => {
    const lay = layoutIso(iso);
    const rows = isoRows(iso, lay);
    const okSz = (q) => q && Number.isFinite(q.w) && Number.isFinite(q.h) && q.w > 0 && q.h > 0;
    const rectEntry = lay.entries.find((e) => !e.round && okSz(e.pin?.size));
    const rectSize = rectEntry ? rectEntry.pin.size : iso.kind === 'eckig' && okSz(iso.size) ? iso.size : null;
    const anySeam = lay.entries.some((e) => e.round && e.part.seam != null && !['cap', 'torect', 'torund'].includes(e.part.type));
    page();
    const sz = iso.kind === 'rund' ? `Ø${iso.size.D}` : `${iso.size.w}×${iso.size.h}`;
    header(`Isometrie ${iso.name}`, `Blech: ${iso.sheet || '–'}${iso.note ? ' · ' + iso.note : ''}`);
    if (kn?.wetter && rectSize) { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(180, 40, 20); doc.text('WETTERFESTE AUSFÜHRUNG', W - M, M + 10.5, { align: 'right' }); doc.setTextColor(0); doc.setFont('helvetica', 'normal'); }
    const keep = anySeam ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 4, 5];
    const H0 = ['Pos', 'Bauteil', 'Maße [mm]', 'Naht', 'Blech', 'Bemerkung'];
    const colW = [10, 38, 120, 22, 30].filter((_, i) => keep.includes(i));
    colW.push(W - 2 * M - colW.reduce((a2, b2) => a2 + b2, 0));
    const heads = keep.map((i) => H0[i]);
    const rows2 = rows.map((r) => keep.map((i) => r[i] ?? ''));
    const split = (txt, w) => doc.splitTextToSize(String(txt).replace(/NaN|undefined/g, '?'), w - 2);
    doc.setFontSize(7.5);
    const rowH = rows2.map((r) => Math.max(6, Math.max(...r.map((c, k) => split(c, colW[k]).length)) * 3.4 + 2.2));
    const tableH = rowH.reduce((a2, b2) => a2 + b2, 0) + 6;
    const single = !parts && tableH <= 78;
    const secW = rectSize ? 78 : 0;
    const dh = single ? 190 - M - 16 - tableH - 4 : 190 - 16 - 4;
    const { prims, bbox, dropped, droppedOther } = buildScene(iso, lay, { rot, ports: false, kanal: kn, dims: false, collide: false });
    const missNo = lay.entries.filter((e) => dropped.includes(e.part.id) || entryUndrawn(e)).map((e) => e.no), orphans = iso.parts.filter((q) => !lay.entries.some((e) => e.part.id === q.id)).length;
    const incomplete = missNo.length > 0 || orphans > 0 || droppedOther > 0;
    if (incomplete) {
      const what = [missNo.length ? `Pos ${missNo.join(', ')}` : '', orphans ? `${orphans} Teil(e) ohne Anschluss` : '', droppedOther && !missNo.length ? 'Maßlinien/Beschriftungen' : ''].filter(Boolean).join(' · ');
      PDF_INCOMPLETE.push(`Isometrie ${iso.name}: ${what}`);
      banner(`UNVOLLSTÄNDIGER PLAN – nicht (vollständig) gezeichnet: ${what} (ungültige oder fehlende Maße). Nicht als vollständige Zeichnung verwenden!`);
    }
    const bn = incomplete ? BN : 0;
    drawPrims(doc, prims, [M, M + 14 + bn, W - 2 * M - secW, dh - bn], bbox);
    if (secW) pdfSection(doc, W - M - secW + 4, M + 16 + bn, secW - 4, rectSize, kn);
    doc.setTextColor(0);
    let y = single ? M + 14 + dh + 7 : 0;
    const head = () => {
      let x = M;
      heads.forEach((h, i) => { doc.setFillColor(232, 237, 243); doc.setDrawColor(90); doc.setLineWidth(0.2); doc.rect(x, y, colW[i], 6, 'FD'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.text(h, x + 1, y + 4.1); x += colW[i]; });
      y += 6;
    };
    if (!single) {
      doc.addPage('a4', 'landscape'); y = M;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(0); doc.text(`Stückliste Isometrie ${iso.name}`, M, y + 5);
      doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.text([site.name || 'Baustelle', new Date().toLocaleDateString('de-DE')].join('  ·  '), W - M, y + 5, { align: 'right' });
      y += 9;
    }
    head();
    rows2.forEach((r, i) => {
      if (y + rowH[i] > 205) { doc.addPage('a4', 'landscape'); y = M; head(); }
      let x = M;
      r.forEach((c, k) => { doc.setDrawColor(90); doc.setLineWidth(0.2); doc.rect(x, y, colW[k], rowH[i]); doc.setFont('helvetica', k === 0 ? 'bold' : 'normal'); doc.setFontSize(7.5); doc.text(split(c, colW[k]), x + 1, y + 4); x += colW[k]; });
      y += rowH[i];
    });
    if (!parts) return;
    const uniq = lay.entries.filter((e) => !e.dup);
    uniq.forEach((e, i) => {
      page();
      header(`Isometrie ${iso.name} · Pos ${e.no}${e.qty > 1 ? ` (${e.qty}×)` : ''} · ${partName(e.part, e.round)}`, `${partDims(iso, e)} · Blech: ${e.part.mat || iso.sheet || '–'}`);
      PDF_CTX = `Pos ${e.no} Einzelblatt`;
      let sc, r0 = rot;
      try { r0 = pickRot(e, rot); } catch { r0 = rot; }
      try { sc = buildScene(iso, lay, { rot: r0, ports: false, kanal: kn, only: e.part.id, partDims: true, collide: false }); } catch { sc = buildScene(iso, lay, { rot: r0, ports: false, kanal: kn, only: e.part.id, partDims: true, collide: false, nohid: true }); }
      const hl2 = e.holeLines || [], nw = e.part.note || hl2.length ? 66 : 0;
      const pInc = sc.dropped.length > 0 || entryUndrawn(e);
      if (pInc) { PDF_INCOMPLETE.push(`Isometrie ${iso.name}: Einzelblatt Pos ${e.no}`); banner(`UNVOLLSTÄNDIGES BLATT – Pos ${e.no} ist nicht (vollständig) gezeichnet (ungültige oder fehlende Maße)!`); }
      drawPrims(doc, sc.prims, [M, M + 16 + (pInc ? BN : 0), W - 2 * M - nw, 178 - (pInc ? BN : 0)], sc.bbox);
      let ty = M + 24;
      const box = (title, lines) => {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(0);
        doc.text(title, W - M - nw + 3, ty); ty += 6;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
        for (const ln of lines) { const parts = doc.splitTextToSize(ln, nw - 6); doc.text(parts, W - M - nw + 3, ty); ty += parts.length * 4; }
        ty += 4;
      };
      if (hl2.length) box('Ausschnitte', hl2);
      if (e.part.note) box('Bemerkung', [e.part.note]);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(110);
      doc.text(`Teil ${i + 1} von ${uniq.length} der Isometrie ${iso.name} · Maße in mm`, M, 202);
      doc.setTextColor(0);
    });
  });
  appendOrderSheets(doc, site, isos, false);
  return doc.output('blob');
}

// Klick (Zeichnungskoordinaten w) → Teilung auf der Kappe
export function cutFromClick(iso, e, kind, w, rot) {
  const f0 = e.frames[0], len = e.part.len;
  const a = project(f0.p, rot), b = project(vadd(f0.p, vmul(f0.d, len)), rot);
  const ab = [b[0] - a[0], b[1] - a[1]], l2 = ab[0] * ab[0] + ab[1] * ab[1] || 1;
  const t = Math.min(1, Math.max(0, ((w[0] - a[0]) * ab[0] + (w[1] - a[1]) * ab[1]) / l2));
  const id = Math.random().toString(36).slice(2, 7);
  if (kind === 'q') return { id, k: 'q', pos: Math.round((t * len) / 5) * 5 };
  const right = vcross(f0.d, f0.u), c = vadd(f0.p, vmul(f0.d, t * len));
  let best = null, bd = Infinity;
  for (let ang = 0; ang < 360; ang += 15) {
    const r = (ang * Math.PI) / 180, dir = vadd(vmul(f0.u, Math.cos(r)), vmul(right, Math.sin(r)));
    if (!facing(dir, rot)) continue;
    const q = project(vadd(c, vmul(dir, f0.r)), rot), dist = Math.hypot(q[0] - w[0], q[1] - w[1]);
    if (dist < bd) { bd = dist; best = ang; }
  }
  return { id, k: 'l', ang: best ?? 0 };
}

export { project as projectPt, facing as facingPt };
