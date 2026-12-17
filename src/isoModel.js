// Isometrie-Modus: nur Blechmantel. Datenmodell + Layout (3D-Lage der Teile aus den Maßen)
// Z hoch, mm. Jedes Teil hängt an einem Anschluss ("from") eines früheren Teils oder am Startpunkt ("start").
import { findCollisionsExact } from './collide.js';
const DEG = Math.PI / 180;
export const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
export const vnorm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// Drehung von v um die Einheitsachse k um th
export const vrot = (v, k, th) => {
  const c = Math.cos(th), s = Math.sin(th), kv = vcross(k, v), kd = vdot(k, v) * (1 - c);
  return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd];
};
export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

export const AXIS = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
// Richtungen in Worten, bezogen auf die Grundansicht der Isometrie (X+ = vorne links, Y+ = vorne rechts, Z+ = oben)
export const AXIS_LABEL = { '+x': '↙ vorne links', '-x': '↗ hinten rechts', '+y': '↘ vorne rechts', '-y': '↖ hinten links', '+z': '↑ oben', '-z': '↓ unten' };
// Weltrichtung eines Vektors als Pfeil + Achse (nächste Achse; „~“ wenn schräg)
export const dirLabel = (v) => { let best = null, bd = -2; for (const k of Object.keys(AXIS)) { const dd = vdot(AXIS[k], vnorm(v)); if (dd > bd) { bd = dd; best = k; } } return AXIS_LABEL[best] + (bd < 0.97 ? ' ~' : ''); };
let KN_CTX = null;
const LID_COS = Math.cos((10 * Math.PI) / 180);
export const setKanalCtx = (k) => { KN_CTX = k || null; };
// Biegerichtungen: alle Achsen, die nicht (fast) parallel zur Strangrichtung liegen; bei schrägem Strang zählt der Anteil quer dazu
export const turnOptions = (d) => Object.keys(AXIS).filter((k) => Math.abs(vdot(AXIS[k], d)) < 0.95);
export const turnVec = (d, k) => { const a = AXIS[k], c = vdot(a, d); return vnorm([a[0] - d[0] * c, a[1] - d[1] * c, a[2] - d[2] * c]); };

export const TYPES = {
  rund: { straight: 'Gerade', elbow: 'Bogen', tee: 'T-Stück', reducer: 'Reduzierung', torect: 'Übergang rund auf eckig', flat: 'Abflachung', cap: 'Stirnscheibe', kappe: 'Kappe', tank: 'Behälter', stutzen: 'Stutzen' },
  eckig: { straight: 'Gerade', elbow: 'Bogen', tee: 'T-Stück', hose: 'Hosenstück', reducer: 'Übergang', torund: 'Übergang eckig auf rund', cap: 'Enddeckel', kantung: 'Kantung', stutzen: 'Stutzen', rev: 'Revisionsöffnung' },
};
// Ausschnitte im Deckel: k 'r' = eckig (w×h), 'o' = rund (Ø w); x = seitlich (rechts +), y = hoch (oben +), jeweils ab Deckelmitte
// Kantung (Rahmen am Kanalende): je Seite Breite b, Richtung 'out'/'in', Winkel zum Bauteil (90 = rechtwinklig). Seiten: 0 = +u, 1 = −u, 2 = +s, 3 = −s
export const kantungSides = (pt) => [0, 1, 2, 3].map((k) => { const o = pt.sides && pt.sd && pt.sd[k] ? pt.sd[k] : {}; return { b: Math.max(0, o.b ?? pt.b ?? 30), dir: o.dir ?? pt.dir ?? 'out', ang: Math.min(175, Math.max(5, o.ang ?? pt.ang ?? 90)) }; });
// Elternteil einer Kantung (am Startpunkt: das Teil, das dort beginnt)
export const kParent = (iso, pt) => (pt.from === 'start' || pt.from === 'startb' ? (iso.parts.find((q) => q !== pt && q.type !== 'kantung' && (q.from === 'start' || q.from === 'startb')) || {}).id : pt.from.split(':')[0]);
export const capHoles = (pt) => pt.holes || (pt.hole > 0 ? [{ id: 'h0', k: 'o', w: pt.hole, h: pt.hole, x: 0, y: 0 }] : []);
export function discContour(f, clip, M = 48) {
  const a1 = f.u, a2 = vcross(f.d, f.u), r = f.r;
  const pt = (ph) => vadd(f.p, vmul(vadd(vmul(a1, Math.cos(ph)), vmul(a2, Math.sin(ph))), r));
  if (!clip) return Array.from({ length: M }, (_, k) => pt((k / M) * Math.PI * 2));
  const nph = Math.atan2(vdot(clip.n, a2), vdot(clip.n, a1)), al = Math.acos(Math.max(-1, Math.min(1, clip.h / r)));
  return Array.from({ length: M + 1 }, (_, i) => pt(nph + al + ((2 * Math.PI - 2 * al) * i) / M));
}
// Kappen (ersetzen Armaturen-/Flanschkappe) und Behälter
export const BAUART = { AK: 'Armaturenkappe', FK: 'Flanschkappe', KK: 'Koffer' };
export const KMAT = { AS: 'Alu-Seewasser', AZ: 'Alu-Zink', STU: 'Stucco', VA: 'Edelstahl', VZ: 'verzinkt' };
export const matCodeOf = (sheet) => { const s = String(sheet || '').toLowerCase(); if (s.includes('seewasser')) return 'AS'; if (s.includes('alu') && s.includes('zink')) return 'AZ'; if (s.includes('stucco')) return 'STU'; if (s.includes('edel') || s.includes('va')) return 'VA'; return 'VZ'; };
export const isKappe = (pt) => pt.type === 'kappe' || pt.type === 'armcap' || pt.type === 'flcap';
export const bauartOf = (pt) => (pt.type === 'kappe' ? pt.bauart || 'AK' : pt.type === 'armcap' ? 'AK' : 'FK');
export const KOPF = { eben: 'Ebene Fläche', trichter: 'Trichterform', kalotte: 'Kalottenform', zeppelin: 'Zeppelinform' };
export const defaultHead = (form = 'eben', R = 100) => ({ form, D: Math.round(R * 0.5 / 5) * 5, dstd: true, h: Math.round(R * 0.3 / 5) * 5, z: 40, bh: 40, seg: 4, tl: 'A' });
export const tankDims = (pt) => ({ Dt: (pt.Dc || 0) + 2 * (pt.iso || 0) });
// Profil eines Behälterkopfs: Kuppel (Punkte ab äußerster Spitze) + anschließende Zarge/Bord
export function headProfile(h, R) {
  const z = Math.max(0, h.z || 0);
  if (h.form === 'trichter') { const hh = Math.max(1, h.h || 1), rm = h.dstd !== false ? R * 0.1 : Math.max(1, (h.D || 20) / 2); return { dome: [{ x: 0, r: Math.min(rm, R) }, { x: hh, r: R }], hh, zz: z, L: hh + z }; }
  if (h.form === 'kalotte' || h.form === 'zeppelin') {
    const hh = Math.max(1, h.h || 1), N = 10, kal = h.form === 'kalotte', Rs = (R * R + hh * hh) / (2 * hh), dome = [];
    for (let i = 0; i <= N; i++) { const x = (hh * i) / N, r = kal ? Math.sqrt(Math.max(0, Rs * Rs - (Rs - x) * (Rs - x))) : R * Math.sqrt(Math.max(0, 1 - ((hh - x) / hh) ** 2)); dome.push({ x, r: Math.max(1, Math.min(R, r)) }); }
    const zz = kal ? z : Math.max(0, h.bh || 0);
    return { dome, hh, zz, L: hh + zz };
  }
  return { dome: null, hh: 0, zz: z, L: z };
}
// Querschnitt der Kappen in (Breite x, Höhe y) ab Rohrachse; null = Kreis
export function kappeProfile(ba, w, hn) {
  const R = w / 2;
  // Außenseite (Haube) liegt fest bei +R über der Achse, die flache Seite wandert mit der Tiefe
  if (ba === 'AK') { const H = Math.max(hn, R), pts = []; for (let i = 0; i <= 18; i++) { const a = (Math.PI * i) / 18; pts.push([R * Math.cos(a), R * Math.sin(a)]); } pts.push([-R, R - H], [R, R - H]); return pts; }
  if (ba === 'KK') {
    const H = Math.max(hn, 10), top = R, bot = R - H, rc = Math.min(w, H) * 0.22, pts = [];
    const arc = (cx, cy, a0) => { for (let i = 0; i <= 5; i++) { const a = a0 + (Math.PI / 2) * (i / 5); pts.push([cx + rc * Math.cos(a), cy + rc * Math.sin(a)]); } };
    arc(R - rc, top - rc, 0); arc(-R + rc, top - rc, Math.PI / 2); arc(-R + rc, bot + rc, Math.PI); arc(R - rc, bot + rc, Math.PI * 1.5);
    return pts;
  }
  return null;
}
export const TEIL_ANG = { A: [90, 270], B: [0, 180], C: [0, 180, 90], D: [90, 270, 0], E: [0, 180, 270], F: [90, 270, 180], G: [0, 90, 180, 270] };
// Strahl vom Profilschwerpunkt unter Winkel (Grad) bis zum Rand
// Mitte der Teilung: Mitte der Breite/des Ø (x = 0) und Wölbungsmitte (y = 0), unabhängig von der Tiefe
export const profileCtr = (prof) => { const ys = prof.map((c) => c[1]), hi = Math.max(...ys), lo = Math.min(...ys); return [0, Math.max(lo + 1, Math.min(hi - 1, 0))]; };
// Strahl von der Profilmitte unter Winkel (Grad) bis zum Rand
export function profileHit(prof, deg) {
  const [cx, cy] = profileCtr(prof), a = (deg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a);
  let best = 0;
  for (let i = 0; i < prof.length; i++) {
    const [x1, y1] = prof[i], [x2, y2] = prof[(i + 1) % prof.length], ex = x2 - x1, ey = y2 - y1, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - cx) * ey - (y1 - cy) * ex) / den, s = ((x1 - cx) * dy - (y1 - cy) * dx) / den;
    if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6 && t > best) best = t;
  }
  return [cx + dx * best, cy + dy * best, dx, dy];
}
export const tankOrder = () => [0, 1]; // Kopf 1 = Anfang der Achse (unten bei stehend, hinten rechts bei liegend)
// Außenkontur [x, r] entlang der Behälterachse (x ab äußerster Spitze des ersten Kopfs)
export function tankOutline(pt) {
  const R = Math.max(5, tankDims(pt).Dt / 2), hd = pt.heads || [], [i0, i1] = tankOrder(pt);
  const A = headProfile(hd[i0] || { form: 'eben', z: 0 }, R), B = headProfile(hd[i1] || { form: 'eben', z: 0 }, R);
  const x0 = A.L, x1 = A.L + pt.len, xe = x1 + B.L, out = [];
  if (A.dome) A.dome.forEach((s) => out.push([s.x, s.r])); else out.push([0, R]);
  out.push([x0, R], [x1, R]);
  if (B.dome) B.dome.slice().reverse().forEach((s) => out.push([xe - s.x, s.r])); else out.push([xe, R]);
  return { A, B, R, x0, x1, xe, out };
}
// Lage des Behälters im Raum. Mit Zulauf-Anschluss (inc) sitzt der Behälter so, dass dieser Anschluss am Eintrittspunkt liegt.
export function tankFrame(pt, p, d, u) {
  const T = tankOutline(pt), st = pt.lage === 'stehend', inc = (pt.noz || []).find((z) => z.inc);
  if (inc) {
    const loc = inc.loc || 'mantel', ang = ((inc.ang || 0) * Math.PI) / 180;
    if (loc === 'k0' || loc === 'k1') {
      const A = loc === 'k0' ? d : vmul(d, -1), u0 = vnorm(vsub(u, vmul(A, vdot(u, A)))), uA = vadd(vmul(u0, Math.cos(ang)), vmul(vcross(A, u0), Math.sin(ang)));
      return { T, A, uA, sA: vnorm(vcross(A, uA)), P0: loc === 'k0' ? p : vsub(p, vmul(A, T.xe)) };
    }
    const rr0 = vmul(d, -1), A = st ? [0, 0, 1] : (Math.hypot(d[0], d[1]) > 0.1 ? vnorm(vcross([0, 0, 1], d)) : [1, 0, 0]);
    if (Math.abs(vdot(A, rr0)) < 0.5) {
      const Ar = vcross(A, rr0), uA = vadd(vmul(rr0, Math.cos(ang)), vmul(Ar, -Math.sin(ang)));
      const x = Math.min(T.xe, Math.max(0, inc.h || 0)), rs = rAtX(T.out, x);
      return { T, A, uA, sA: vnorm(vcross(A, uA)), P0: vadd(vsub(p, vmul(A, x)), vmul(d, rs)) };
    }
  }
  const A = st ? [0, 0, 1] : d, uA = st ? (Math.hypot(d[0], d[1]) > 0.1 ? vnorm([d[0], d[1], 0]) : vnorm([u[0], u[1], 0])) : u;
  return { T, A, uA, sA: vnorm(vcross(A, uA)), P0: p, fb: true };
}
// Stutzen mit Sattelschnitt auf einen zylindrischen Behälter
function saddle(pc, dMain, R, out, pFree, rb, fl = 18) {
  const bd = vnorm(out), e1 = vnorm(vsub(dMain, vmul(bd, vdot(dMain, bd)))), e2 = vnorm(vcross(bd, dMain)), NS = 48, S = [], F = [], O = [], FL = [], NT = [];
  const Lb = Math.max(2, vdot(vsub(pFree, pc), bd)), bP = vsub(bd, vmul(dMain, vdot(bd, dMain))), aa = vdot(bP, bP);
  for (let k = 0; k < NS; k++) {
    const ph = (k / NS) * Math.PI * 2, o = vadd(vmul(e1, rb * Math.cos(ph)), vmul(e2, rb * Math.sin(ph)));
    const oP = vsub(o, vmul(dMain, vdot(o, dMain))), bb = vdot(oP, bP), cc = vdot(oP, oP) - R * R;
    const s = Math.min(aa > 1e-9 ? (-bb + Math.sqrt(Math.max(0, bb * bb - aa * cc))) / aa : R, Math.max(0, Lb - 1));
    S.push(vadd(vadd(pc, o), vmul(bd, s))); F.push(vadd(pFree, o)); O.push(o);
  }
  // Schweif: Verlängerung, die auf den Behälter umgelegt wird (an der engen Stelle bis 90°, an der Spitze kaum)
  for (let k = 0; k < NS; k++) {
    const rel = vsub(S[k], pc), nt = vnorm(vsub(rel, vmul(dMain, vdot(rel, dMain)))), h = vnorm(O[k]), tt = vnorm(vsub(h, vmul(nt, vdot(h, nt))));
    const wk = fl * Math.sqrt(Math.max(0, 1 - vdot(bd, tt) ** 2));
    FL.push(vadd(S[k], vmul(tt, wk))); NT.push(nt);
  }
  return { t: 'sad', S, F, O, nb: bd, pb: pFree, FL, NT };
}
export const rAtX = (out, x) => { for (let i = 1; i < out.length; i++) { const [xa, ra] = out[i - 1], [xb, rb] = out[i]; if (x <= xb + 1e-6) return xb === xa ? rb : ra + ((rb - ra) * (Math.max(x, xa) - xa)) / (xb - xa); } return out[out.length - 1][1]; };
export const typesOf = (round) => (round ? TYPES.rund : TYPES.eckig);
// Anzeigename eines Teils (Revisionsöffnung ist ein Stutzen mit Deckel)
export const partName = (pt, round) => (pt.type === 'stutzen' && pt.rev ? TYPES.eckig.rev : typesOf(round)[pt.type] || pt.type);
// Hosenstück: Äste a/b – Querschnitt, Länge, Winkel zur Stammachse; Stamm = Länge len, Zuschnitt entfällt
export const hoseBranch = (pt, k) => (k === 'a' ? { w: pt.wa, h: pt.ha, L: pt.la, ang: pt.aa } : { w: pt.wb, h: pt.hb, L: pt.lb, ang: pt.ab });
export const REV_OV = 20; // Standard-Überstand des Revisionsdeckels ringsum
export const KIND_LABEL = { rund: 'Rohr / rund', eckig: 'Kanal eckig' };
export const SEAM_RECT = ['oben', 'oben rechts', 'rechts', 'unten rechts', 'unten', 'unten links', 'links', 'oben links'];
export const seamText = (iso, ang) => {
  if (ang == null) return '–';
  const a = ((Math.round(ang) % 360) + 360) % 360;
  return `${Math.floor(a / 30) || 12}${a % 30 ? ':30' : ''} Uhr`;
};

export const newIso = (name, kind = 'rund') => ({
  id: uid(), name, kind,
  size: kind === 'rund' ? { D: 200 } : { w: 400, h: 300 },
  sheet: 'verzinkt', note: '', parts: [],
});

// Standardwerte eines neuen Teils, abhängig von der Größe am Anschluss
export function defaultPart(iso, type, port, seam) {
  const rund = port.size.D != null;
  const sz = port.size, D = sz.D, w = sz.w, h = sz.h;
  const pd = port.d || [1, 0, 0], turn = turnOptions(pd).includes('+z') ? '+z' : turnOptions(pd)[0];
  const base = { id: uid(), type, from: port.key, seam, turn };
  const r = (x) => Math.round(x / 5) * 5;
  if (rund) {
    switch (type) {
      case 'straight': return { ...base, len: 1000 };
      case 'elbow': return { ...base, angle: 90, R: r(D * 1.5) };
      case 'tee': return { ...base, len: Math.max(r(D * 2), 300), bpos: Math.max(r(D), 150), Db: D, Lb: Math.max(r(D * 1.5), 200) };
      case 'reducer': return { ...base, len: r(Math.max(D * 1.2, 200)), D2: Math.max(r(D * 0.75), 20), ecc: false };
      case 'torect': return { ...base, len: r(Math.max(D, 200)), w2: r(D * 1.2), h2: r(D) };
      case 'flat': return { ...base, len: Math.max(r(D * 0.8), 100), ft: Math.max(r(D * 0.15), 5), fang: 0 };
      case 'cap': return { ...base, holes: [] };
      case 'armcap': return { ...base, len: r(D * 2.2), Dc: r(D * 2), hn: r(D * 1.2), cuts: [] };
      case 'flcap': return { ...base, len: 100, Dc: r(D * 1.5), cuts: [] };
      case 'kappe': return { ...base, bauart: 'AK', len: r(D * 2.2), Dc: r(D * 2), hn: r(D * 2.2), aus: 0, menge: 1, kmat: matCodeOf(iso.sheet), teil: 'A', bem: '', cuts: [] };
      case 'stutzen': return { ...base, D, l: 150 };
      case 'tank': return { ...base, len: 3000, Dc: Math.max(r(D * 4), 800), iso: 100, blech: 1, menge: 1, kmat: matCodeOf(iso.sheet), art: 'Anfrage', lage: 'liegend', rn: null, ln: null, seams: [0], heads: [defaultHead('kalotte', Math.max(r(D * 4), 800) / 2 + 100), defaultHead('kalotte', Math.max(r(D * 4), 800) / 2 + 100)], bem: '', noz: [] };
      default: return base;
    }
  }
  if (type === 'tank') return defaultPart(iso, 'tank', { ...port, size: { D: Math.max(w || 0, h || 0, 100) } }, seam);
  switch (type) {
    case 'straight': return { ...base, len: 1000 };
    case 'elbow': return { ...base, angle: 90, gore: 2, Ri: r(Math.min(w, h) / 2) };
    case 'tee': return { ...base, len: Math.max(r(w * 2), 400), bpos: Math.max(r(w), 200), w2: r(w * 0.75), h2: r(h * 0.75), Lb: Math.max(r(w * 1.5), 300) };
    case 'reducer': return { ...base, len: r(Math.max(w, h)), w2: r(w * 0.75), h2: r(h * 0.75), ox: 0, oy: 0 };
    case 'torund': return { ...base, len: r(Math.max(w, h)), D2: r(Math.min(w, h)) };
    case 'cap': return { ...base, holes: [] };
    case 'kantung': return { ...base, b: 30, dir: 'out', ang: 90, sides: false, sd: null };
    case 'hose': {
      const tvv = turnVec(pd, turn), inPl = Math.abs(vdot(tvv, vnorm(vcross(pd, port.u || [0, 0, 1])))) > 0.5, W = inPl ? w : h, c30 = Math.cos(Math.PI / 6), e0 = Math.max(10, r((W * c30) / 2 - 2));
      return { ...base, len: Math.max(r(Math.max(w, h) * 0.5), 100), wa: inPl ? e0 : w, ha: inPl ? h : e0, la: 500, aa: 30, wb: inPl ? e0 : w, hb: inPl ? h : e0, lb: 500, ab: 30 };
    }
    case 'stutzen': return { ...base, w: r(w * 0.5), h: r(h * 0.5), l: 150, sf: false };
    default: return base;
  }
}


// ---- Stutzen auf Bauteil (on: { id, x, ang, t }) ----
export const MOUNT_HOSTS = ['straight', 'elbow', 'reducer', 'flat', 'torect', 'torund', 'tank'];
export const hostLen = (e) => { const f = e.frames || []; let L = 0; for (let i = 0; i + 1 < f.length; i++) L += Math.hypot(...vsub(f[i + 1].p, f[i].p)); return L; };
// Oberflächenpunkt auf dem Wirtsteil. Rund: x = Achsmaß ab Anfang, ang = Winkel um die Achse (0 = oben). Eckig: Seite (ang in 90°-Schritten), t = Versatz in der Fläche.
export function mountSurface(e, on, D, fpw = 0, fph = 0) {
  const f = e.frames || [];
  if (f.length < 2) return null;
  const L = hostLen(e), x = Math.max(0, Math.min(L, on.x || 0));
  let acc = 0, i = 0, seg = 0;
  for (; i + 1 < f.length; i++) { seg = Math.hypot(...vsub(f[i + 1].p, f[i].p)); if (acc + seg >= x - 1e-9 || i + 2 >= f.length) break; acc += seg; }
  const k = seg > 1e-9 ? Math.max(0, Math.min(1, (x - acc) / seg)) : 0, a = f[i], b = f[i + 1];
  const lerp = (u2, v2) => u2 + (v2 - u2) * k;
  const c = vadd(a.p, vmul(vsub(b.p, a.p), k));
  const A = seg > 1e-9 ? vnorm(vsub(b.p, a.p)) : a.d;
  const u0 = a.u || [0, 0, 1], u = vnorm(vsub(u0, vmul(A, vdot(u0, A)))), sA = vnorm(vcross(A, u));
  const rOf = (q) => (q.r != null ? q.r : (q.w + q.h) / 4);
  const round = a.r != null || b.r != null;
  const base = { c, A, u, sA, L, x };
  if (round && a.r != null && b.r != null || (round && !(a.w != null || b.w != null))) {
    const r = lerp(rOf(a), rOf(b)), ang = ((on.ang || 0) * Math.PI) / 180, n = vadd(vmul(u, Math.cos(ang)), vmul(sA, Math.sin(ang)));
    const th = ((on.bang ?? 90) * Math.PI) / 180, dT = vnorm(vadd(vmul(n, Math.sin(th)), vmul(A, Math.cos(th)))), uT = vnorm(vsub(A, vmul(dT, vdot(A, dT))));
    return { ...base, round: true, r, n, pin: { p: vadd(c, vmul(dT, r / Math.max(0.2, Math.sin(th)))), d: dT, u: uT, size: { D }, tk: { loc: 'mantel', A, c, R: r } }, hs: `Rohr Ø${Math.round(r * 2)}` };
  }
  const w = lerp(a.w != null ? a.w : rOf(a) * 2, b.w != null ? b.w : rOf(b) * 2), h = lerp(a.h != null ? a.h : rOf(a) * 2, b.h != null ? b.h : rOf(b) * 2);
  const side = ((Math.round((on.ang || 0) / 90) % 4) + 4) % 4, n = [u, sA, vmul(u, -1), vmul(sA, -1)][side], half = side % 2 === 0 ? h / 2 : w / 2, fw = side % 2 === 0 ? w : h;
  const thR = ((on.bang ?? 90) * Math.PI) / 180, dR = vnorm(vadd(vmul(n, Math.sin(thR)), vmul(A, Math.cos(thR))));
  const tg = vcross(A, n);
  // Höhe des Stutzens = senkrecht (Z), wenn er waagerecht abgeht und Z in Fläche liegt; sonst in Achsrichtung des Wirtsteils
  let uR = vnorm(vsub(A, vmul(dR, vdot(A, dR))));
  if (Math.abs(dR[2]) < 0.7) { const cz = vnorm(vsub([0, 0, 1], vmul(dR, dR[2]))); if (Math.abs(vdot(cz, tg)) > 0.98 || Math.abs(vdot(cz, A)) > 0.98) uR = cz; }
  const swap = Math.abs(vdot(uR, tg)) > 0.9, fp = swap ? fph : fpw;
  const t = Math.max(-Math.max(0, fw / 2 - fp / 2), Math.min(Math.max(0, fw / 2 - fp / 2), on.t || 0));
  return { ...base, round: false, swap, side, n, half, fw, tg, t, w, h, pin: { p: vadd(vadd(c, vmul(n, half)), vmul(tg, t)), d: dR, u: uR, size: { D } }, hs: `Kanal ${Math.round(w)}×${Math.round(h)}` };
}

// Standard-Lage auf dem Wirtsteil: die Seite, die nach oben zeigt
export function upAng(he, x) {
  const m0 = mountSurface(he, { x, ang: 0, t: 0 }, 100); if (!m0) return 0;
  if (m0.round) return Math.round(((Math.atan2(m0.sA[2], m0.u[2]) * 180) / Math.PI + 360) % 360);
  const ns = [m0.u, m0.sA, vmul(m0.u, -1), vmul(m0.sA, -1)]; let bi = 0; ns.forEach((q, i) => { if (q[2] > ns[bi][2] + 1e-9) bi = i; });
  return bi * 90;
}

// Fußabdruck eines (ggf. schrägen) eckigen Stutzens auf der Wirtsfläche: Eckpunkte der Basis und Ausdehnung in Achsrichtung
function footOf(pin, w, h, l) {
  const nH = pin.mfl.n, A = pin.mfl.A, d = pin.d, u = pin.u, s = vnorm(vcross(d, u)), p = pin.p, pt0 = vadd(p, vmul(d, l)), dn = vdot(d, nH);
  const ct = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => vadd(vadd(pt0, vmul(s, (a * w) / 2)), vmul(u, (b * h) / 2)));
  const bc = ct.map((q) => (Math.abs(dn) > 0.15 ? vsub(q, vmul(d, vdot(vsub(q, p), nH) / dn)) : vsub(q, vmul(d, l))));
  const ax = bc.map((q) => vdot(vsub(q, p), A));
  const lt = bc.map((q) => vdot(vsub(q, p), pin.mfl.tg));
  return { ct, bc, axM: Math.min(...ax), axP: Math.max(...ax), latH: Math.max(...lt.map(Math.abs)), s };
}

// Abkantung (Schweif) eines eckigen Stutzens: 30 mm nach außen, am Wirtsteil anliegend; wo das Wirtsteil endet, knickt sie 30 mm auf die Nachbarseite ab
function stutzenFlange(pin, w, h, l = 150) {
  const { fw, t, tg, x, L } = pin.mfl, n = pin.mfl.n, A = pin.mfl.A, p = pin.p, FL = 30;
  const P3 = (lat, ax, z = 0) => vadd(vadd(vadd(p, vmul(tg, lat)), vmul(A, ax)), vmul(n, z));
  const ft = footOf(pin, w, h, l), hw = ft.latH, hhP = ft.axP, hhM = -ft.axM, zz = 0.4, faces = [], edges = [];
  const quad = (pts, nrm) => faces.push({ pts, nrm });
  const q = (lat, ax) => P3(lat, ax, zz);
  const availP = fw / 2 - (t + hw), availM = fw / 2 + (t - hw), axP = L - x - hhP, axM = x - hhM;
  const flP = Math.max(0, Math.min(FL, availP)), flM = Math.max(0, Math.min(FL, availM));
  const lP = hw + flP, lM = -(hw + flM), aP = hhP + Math.max(0, Math.min(FL, axP)), aM = -(hhM + Math.max(0, Math.min(FL, axM)));
  quad([q(-hw, hhP), q(hw, hhP), q(lP, aP), q(lM, aP)], n);
  quad([q(-hw, -hhM), q(lM, aM), q(lP, aM), q(hw, -hhM)], n);
  quad([q(hw, -hhM), q(lP, aM), q(lP, aP), q(hw, hhP)], n);
  quad([q(-hw, -hhM), q(-hw, hhP), q(lM, aP), q(lM, aM)], n);
  edges.push({ a: q(lM, aP), b: q(lP, aP), n1: n, n2: n }, { a: q(lM, aM), b: q(lP, aM), n1: n, n2: n }, { a: q(lP, aM), b: q(lP, aP), n1: n, n2: n }, { a: q(lM, aM), b: q(lM, aP), n1: n, n2: n });
  const noFoldAx = !!(KN_CTX && KN_CTX.stehfalz); // Stehfalz am Kanalende: dort keine Abkantung
  const fold = (pts, nrm) => { quad(pts, nrm); edges.push({ a: pts[2], b: pts[3], n1: nrm, n2: nrm }, { a: pts[0], b: pts[3], n1: nrm, n2: nrm }, { a: pts[1], b: pts[2], n1: nrm, n2: nrm }); };
  for (const [lat, avail, nrm] of [[lP, availP, tg], [lM, availM, vmul(tg, -1)]]) {
    const f = FL - Math.max(0, avail);
    if (f > 0.5) fold([P3(lat, aM, 0), P3(lat, aP, 0), P3(lat, aP, -f), P3(lat, aM, -f)], nrm);
  }
  for (const [ax, avail, nrm] of [[aP, axP, A], [aM, axM, vmul(A, -1)]]) {
    const f = FL - Math.max(0, avail);
    if (f > 0.5 && !noFoldAx) fold([P3(lM, ax, 0), P3(lP, ax, 0), P3(lP, ax, -f), P3(lM, ax, -f)], nrm);
  }
  return [{ t: 'faces', faces, edges, n }];
}

// Naht / Stehfalz im Deckel des Wirtsteils (frei quer oder längs, folgt dem Wirtsteil bis zu dessen Ende)
function seamGeom(he, sp, ms0, ft) {
  const hw = ft.latH, aM = ft.axM, aP = ft.axP, ang = ms0.side * 90, x = ms0.x, L = ms0.L, t = ms0.t, UP = 30;
  const msAt = (X) => mountSurface(he, { x: Math.max(0, Math.min(L, X)), ang, t: 0 }, 100, 0);
  const pt3 = (X, lat) => { const m = msAt(X); return vadd(vadd(m.c, vmul(m.n, m.half)), vmul(m.tg, lat)); };
  const segs = []; // { a, b, nrm, dir }
  if (sp.sfq === 'l') {
    const m0 = msAt(x), lat0 = Math.max(-m0.fw / 2, Math.min(m0.fw / 2, sp.sfp != null ? sp.sfp : 0)), through = Math.abs(lat0 - t) < hw;
    // Knickpunkte = Frames des Wirtsteils; an Knicken Gehrungsversatz, damit die Naht stetig bleibt (Bogen!)
    const fr = he.frames || [], acc = [0];
    for (let i = 1; i < fr.length; i++) acc.push(acc[i - 1] + Math.hypot(...vsub(fr[i].p, fr[i - 1].p)));
    const V = fr.map((f, i) => {
      const mp = msAt(Math.max(0, acc[i] - 0.01)), mn = msAt(Math.min(L, acc[i] + 0.01)), tp = mp.tg, tn = mn.tg;
      let tv = i === 0 ? tn : i === fr.length - 1 ? tp : vnorm(vadd(tp, tn));
      const cs = i === 0 || i === fr.length - 1 ? 1 : Math.max(0.25, vdot(tv, tn));
      const mm = i === 0 ? mn : mp, hf = mm.half;
      return vadd(vadd(f.p, vmul(mm.n, hf)), vmul(tv, (lat0 / cs)));
    });
    const P = (X) => { X = Math.max(0, Math.min(L, X)); let i = 0; while (i + 2 < acc.length && acc[i + 1] < X) i++; const s = acc[i + 1] - acc[i], k = s > 1e-9 ? (X - acc[i]) / s : 0; return vadd(V[i], vmul(vsub(V[i + 1], V[i]), k)); };
    // Ende der Unterbrechung dort, wo die Naht die Stutzenkante erreicht (Projektion auf die Stutzen-Achse; im Bogen weicht das vom Bogenmaß ab)
    const pp = ms0.pin.p, sOf = (X) => vdot(vsub(P(X), pp), ms0.A);
    const cross = (target, from, to) => { const N = 600; let prev = from, sp = sOf(from); for (let i = 1; i <= N; i++) { const X = from + ((to - from) * i) / N, s2 = sOf(X); if ((sp - target) * (s2 - target) <= 0 && sp !== s2) return prev + ((X - prev) * (target - sp)) / (s2 - sp); prev = X; sp = s2; } return null; };
    const Xa = cross(aM, 0, x) ?? x + aM, Xb = cross(aP, x, L) ?? x + aP;
    let st = [...acc];
    if (through) st.push(Xa, Xb);
    st = [...new Set(st.map((v) => Math.round(Math.max(0, Math.min(L, v)) * 100) / 100))].sort((p1, p2) => p1 - p2);
    for (let i = 0; i + 1 < st.length; i++) {
      const mid = (st[i] + st[i + 1]) / 2; if (st[i + 1] - st[i] < 0.5 || (through && mid > Xa && mid < Xb)) continue;
      const mm = msAt(mid); segs.push({ a: P(st[i]), b: P(st[i + 1]), nrm: mm.n, dir: mm.tg });
    }
  } else {
    const X = Math.max(0, Math.min(L, sp.sfp != null ? sp.sfp : x + aM)), m = msAt(X), fw = m.fw, through = X > x + aM && X < x + aP;
    const iv = through ? [[-fw / 2, t - hw], [t + hw, fw / 2]] : [[-fw / 2, fw / 2]];
    for (const [l0, l1] of iv) if (l1 - l0 > 0.5) segs.push({ a: pt3(X, l0), b: pt3(X, l1), nrm: m.n, dir: m.A });
  }
  return segs;
}

export function mountPart(iso, lay, on, idIn, rev) {
  const he = lay.entries.find((q) => q.part.id === on.id), ms = he && mountSurface(he, on, 100);
  const id = idIn || uid(), base = { id, type: 'stutzen', from: on.id + ':m' + id, on, l: 150 };
  if (ms && !ms.round) return { ...base, ...(rev ? { rev: true, rov: REV_OV } : {}), w: Math.max(50, Math.round((Math.min(ms.w, ms.h) * 0.6) / 5) * 5), h: Math.max(50, Math.round((Math.min(ms.w, ms.h) * 0.6) / 5) * 5), sf: false };
  const hostD = ms ? ms.r * 2 : 200;
  return { ...base, D: Math.max(20, Math.round((hostD * 0.5) / 5) * 5) };
}
// Maße zur Platzierung: Achsmaße bei runden, Außenkante (Abstand zu den Enden) bei eckigen Wirtsteilen
export function mountDims(lay, on, D, fpw = 0, faw) {
  const he = lay.entries.find((q) => q.part.id === on.id), ms = he && mountSurface(he, on, D, fpw, faw);
  if (faw == null) faw = D;
  if (!ms) return [];
  const fp = ms.swap ? faw : fpw, fa = ms.swap ? fpw : faw;
  const f = he.frames, p0 = f[0].p, p1 = f[f.length - 1].p, rad = ms.round ? ms.r : Math.max(ms.w, ms.h) / 2, x = ms.x, L = ms.L;
  if (ms.round) return [
    { a: p0, b: ms.c, text: String(Math.round(x)), rad },
    { a: ms.c, b: p1, text: String(Math.round(L - x)), rad },
  ];
  const lift = (q) => vadd(vadd(q, vmul(ms.n, ms.half)), vmul(ms.tg, ms.t)), e1 = Math.max(0, x - fa / 2), e2 = Math.min(L, x + fa / 2);
  const at = (xx) => vadd(ms.c, vmul(ms.A, xx - x));
  const out = [
    { a: lift(p0), b: lift(at(e1)), text: String(Math.round(e1)), rad },
    { a: lift(at(e2)), b: lift(p1), text: String(Math.round(L - e2)), rad },
  ];
  if (fp > 0) {
    const cc = vadd(ms.c, vmul(ms.n, ms.half)), l1 = ms.fw / 2 + ms.t - fp / 2, l2 = ms.fw / 2 - ms.t - fp / 2;
    if (l1 > 1) out.push({ a: vadd(cc, vmul(ms.tg, -ms.fw / 2)), b: vadd(cc, vmul(ms.tg, ms.t - fp / 2)), text: String(Math.round(l1)), rad });
    if (l2 > 1) out.push({ a: vadd(cc, vmul(ms.tg, ms.t + fp / 2)), b: vadd(cc, vmul(ms.tg, ms.fw / 2)), text: String(Math.round(l2)), rad });
  }
  return out;
}
// Nächster Oberflächenpunkt zum Zeiger (2D-Ansicht). proj: 3D → [x,y], vis: Normale sichtbar?
export function snapMount(lay, proj, vis, wp, skipId) {
  let best = null, bd = Infinity;
  for (const e of lay.entries) {
    if (e.part.id === skipId || !MOUNT_HOSTS.includes(e.part.type) || (e.frames || []).length < 2) continue;
    const L = hostLen(e), nx = Math.max(8, Math.min(80, Math.round(L / 20)));
    const probe = mountSurface(e, { x: L / 2, ang: 0 }, 50);
    if (!probe) continue;
    for (let i = 0; i <= nx; i++) {
      const x = (L * i) / nx;
      if (probe.round) { for (let a = 0; a < 360; a += 15) { const ms = mountSurface(e, { x, ang: a }, 50); if (!ms || !vis(ms.n)) continue; const q = proj(ms.pin.p), dd = Math.hypot(q[0] - wp[0], q[1] - wp[1]); if (dd < bd) { bd = dd; best = { id: e.part.id, x, ang: a, t: 0 }; } } }
      else for (let s2 = 0; s2 < 4; s2++) for (const tf of [-0.6, -0.3, 0, 0.3, 0.6]) {
        const m0 = mountSurface(e, { x, ang: s2 * 90, t: 0 }, 50); if (!m0 || !vis(m0.n)) continue;
        const ms = mountSurface(e, { x, ang: s2 * 90, t: (tf * m0.fw) }, 50), q = proj(ms.pin.p), dd = Math.hypot(q[0] - wp[0], q[1] - wp[1]);
        if (dd < bd) { bd = dd; best = { id: e.part.id, x, ang: s2 * 90, t: tf * m0.fw }; }
      }
    }
  }
  if (!best) return null;
  return { ...best, x: Math.round(best.x / 5) * 5, t: Math.round(best.t / 5) * 5, dist: bd };
}

const portOf = (key, p, d, u, size, label) => ({ key, p, d, u, size, label });

// Größe der Teile + Anschlüsse berechnen. Rückgabe: { entries, ports (frei und belegt), free }
export function layoutIso(iso0) {
  // Behälter ohne Maße (z. B. an eckigem Anschluss angelegt) mit Standardwerten ergänzen
  const iso = iso0.parts.some((p) => p.type === 'tank' && !(p.Dc > 0)) ? { ...iso0, parts: iso0.parts.map((p) => (p.type === 'tank' && !(p.Dc > 0) ? { ...defaultPart(iso0, 'tank', { key: p.from, size: { D: 200 } }), ...p, Dc: undefined, ...{} } : p)).map((p) => (p.type === 'tank' && p.Dc === undefined ? { ...p, Dc: 800 } : p)) } : iso0;
  const ports = new Map();
  const sd = iso.stand ? [0, 0, 1] : [1, 0, 0], su = iso.stand ? [1, 0, 0] : [0, 0, 1];
  ports.set('start', portOf('start', [0, 0, 0], sd, su, iso.size, 'Startpunkt'));
  if (iso.parts.some((p) => p.from === 'start' || p.from === 'startb')) ports.set('startb', portOf('startb', [0, 0, 0], sd.map((x) => -x), su, iso.size, 'Startpunkt rückwärts'));
  const entries = [];
  const no = new Map(), groups = new Map();
  let nextNo = 0;
  iso.parts.forEach((pt, i) => {
    if (pt.on && !ports.has(pt.from)) {
      const he = entries.find((q) => q.part.id === pt.on.id), ms = he && mountSurface(he, pt.on, pt.D || 100, pt.w || 0, pt.h || 0);
      if (ms) ports.set(pt.from, { key: pt.from, label: 'Stutzen', ...ms.pin, size: ms.round ? { D: pt.D || 100 } : { w: pt.w || 100, h: pt.h || 100 }, hs: ms.hs, mfl: ms.round ? null : { swap: ms.swap, n: ms.n, A: ms.A, side: ms.side, fw: ms.fw, t: ms.t, L: ms.L, x: ms.x, tg: ms.tg } });
    }
    let pin = ports.get(pt.from);
    if (!pin) return;
    if (pt.at && pt.sz && pin.size.w != null) {
      // Teilanschluss: das Teil sitzt nur auf einem Ausschnitt der Endfläche (Abstand links/unten, Blick auf die Fläche von außen)
      const sA = vcross(pin.d, pin.u), ox = pin.size.w / 2 - pt.at.l - pt.sz.w / 2, oy = pt.at.b + pt.sz.h / 2 - pin.size.h / 2;
      pin = { ...pin, p: vadd(vadd(pin.p, vmul(sA, ox)), vmul(pin.u, oy)), size: { w: pt.sz.w, h: pt.sz.h } };
    }
    // gleiche runde Teile (alle Maße gleich) bekommen dieselbe Positionsnummer – Kanalteile nie
    const sig = pin.size.D != null ? JSON.stringify([pt.type, pin.size, Object.entries(pt).filter(([k]) => !['id', 'from', 'turn', 'on'].includes(k)).sort(([a1], [b1]) => (a1 < b1 ? -1 : 1)), pin.tk ? Math.round(pin.tk.R || 0) : 0]) : null;
    const same = sig ? groups.get(sig) : null;
    const num = pt.type === 'kantung' ? (no.get(kParent(iso, pt)) ?? nextNo) : same ? same.no : ++nextNo; // Kantung gehört zum vorangehenden Bauteil: keine eigene Nummer
    if (sig && !same) groups.set(sig, { no: num, first: null });
    no.set(pt.id, num);
    const e = buildPart(iso, pt, pin, pin.size.D != null);
    const par = pt.type === 'cap' && pt.from.endsWith(':a') ? entries.find((x) => pt.from === x.part.id + ':a') : null;
    if (par && par.part.type === 'flat') {
      // Stirnscheibe direkt nach Abflachung: D-Form ohne Öhrchen am Anschluss
      const dsh = e.shapes.find((s) => s.t === 'disc');
      if (dsh && !dsh.rect) dsh.clip = { n: par.flatN, h: par.flatH };
      for (const s of par.shapes) if (s.t === 'faces') { s.faces = s.faces.filter((f) => f.ear !== 1); s.edges = s.edges.filter((f) => f.ear !== 1); }
    }
    if (pt.type === 'stutzen') { // Gegenstück (Behälter) für die Einzelansicht: an welchem Ende sitzt es?
      const parentTank = pin.tk ? iso.parts.find((x) => x.id === pt.from.split(':')[0] && x.type === 'tank') : null;
      const childTank = pin.tk ? null : iso.parts.find((x) => x.type === 'tank' && x.from === pt.id + ':a');
      const tk = parentTank || childTank;
      if (tk) e.host = { D: tankDims(tk).Dt, atStart: !!parentTank, name: 'Behälter' };
      else if (pt.on && pin.hs) e.host = { text: pin.hs, atStart: true };
    }
    makeDims(e, pt, pin, clampTurn(pt, pin.d));
    e.no = num;
    e.part = pt;
    if (pt.type === 'kantung') { e.dup = true; e.attach = kParent(iso, pt); }
    if (sig) { const g = groups.get(sig); if (!g.first) { g.first = e; e.qty = 1; } else { e.dup = true; g.first.qty++; } }
    e.pin = pin;
    for (const [k, p] of Object.entries(e.ports)) {
      const key = pt.id + ':' + k;
      ports.set(key, { ...p, key, label: `Pos ${num} ${pt.type === 'hose' ? (k === 'a' ? 'Ast 1' : 'Ast 2') : k === 'b' ? 'Abzweig' : (pt.type === 'cap' && k[0] === 'h') ? 'Ausschnitt A' + (capHoles(pt).findIndex((z) => 'h' + z.id === k) + 1) : k[0] === 'n' ? 'Anschluss ' + ((pt.noz || []).findIndex((z) => 'n' + z.id === k) + 1) : 'Ende'}` });
    }
    entries.push(e);
  });
  const used = new Set(iso.parts.map((p) => p.from));
  const free = [...ports.values()].filter((p) => !used.has(p.key));
  // verbundene Enden (innenliegend): dort keine Stirnfläche zeichnen
  for (const e of entries) {
    e.conn = [];
    for (const k of Object.keys(e.ports)) if (used.has(e.part.id + ':' + k)) e.conn.push(e.ports[k].p);
    const fromStart = e.part.from === 'start' || e.part.from === 'startb';
    if (!fromStart || iso.parts.some((q) => q !== e.part && q.from === (e.part.from === 'start' ? 'startb' : 'start'))) e.conn.push(e.pin.p);
  }
  for (const e of entries) {
    if (!e.endTeil || !e.endTeil.length) continue;
    const { ends, sK, tv, rp } = e.endInfo, segs = [];
    for (const en of ends) {
      const conn = e.conn.some((c) => Math.hypot(c[0] - en.q0[0], c[1] - en.q0[1], c[2] - en.q0[2]) < 1);
      for (const h of e.endTeil) {
        let t0 = 0;
        if (conn) { // Innenrand = Rohrkreis um die Achse (0,0)
          const ax = h.ccx - h.hx, ay = h.ccy - h.hy, A = ax * ax + ay * ay, B = 2 * (h.hx * ax + h.hy * ay), C = h.hx * h.hx + h.hy * h.hy - rp * rp;
          const disc = B * B - 4 * A * C;
          if (A > 1e-9 && disc >= 0) { const ts = [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)].filter((x) => x > 0 && x < 1); if (ts.length) t0 = Math.min(...ts); }
          if (C < 0) continue; // Randpunkt liegt im Rohr: nichts zu zeichnen
        }
        const P = (t) => { const x = h.hx + (h.ccx - h.hx) * t, y = h.hy + (h.ccy - h.hy) * t; return vadd(vadd(vadd(en.q0, vmul(sK, x)), vmul(tv, y)), vmul(en.nrm, 0.5)); };
        const a = P(0), b = conn ? P(t0) : P(1);
        if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 1) segs.push({ a, b, nrm: en.nrm });
      }
    }
    if (segs.length) e.shapes.push({ t: 'ln', segs, col: 'red' });
  }
  resolveFins(entries);
  for (const se of entries) { // Naht (seitlich/unten) bzw. Stehfalz (Deckel) des Wirtsteils für aufgesetzte eckige Stutzen
    const sp = se.part, pn = se.pin;
    if (sp.type !== 'stutzen' || !sp.on || !pn.mfl || pn.size.w == null) continue;
    const top = pn.mfl.n[2] > LID_COS && !!(KN_CTX && KN_CTX.stehfalz);
    if (!(sp.sn || sp.sf)) continue;
    const he = entries.find((q) => q.part.id === sp.on.id), ms0 = he && mountSurface(he, sp.on, 100, sp.w || 0, sp.h || 0);
    if (!he || !ms0 || ms0.round) continue;
    const ftp = footOf(pn, pn.size.w, pn.size.h, Math.max(10, sp.l || 150)), sg = seamGeom(he, sp, ms0, ftp);
    const { fw, t, tg, x } = pn.mfl, n = pn.mfl.n, A = pn.mfl.A, hw = ftp.latH, aM = ftp.axM, aP = ftp.axP;
    const P3 = (lat, ax, z = 0) => vadd(vadd(vadd(pn.p, vmul(tg, lat)), vmul(A, ax)), vmul(n, z));
    if (top) {
      const fl = [], H = (KN_CTX && KN_CTX.stehH) || 20, HF = 30, grp = sp.id + ':sf';
      sg.forEach((s, i) => { fl.push({ part: he.part.id, group: grp + i, over: sp.id, ref: pn.p, c0: s.a, c1: s.b, nrm: s.nrm, H, in: s.dir }, { part: he.part.id, group: grp + i, over: sp.id, ref: pn.p, c0: s.a, c1: s.b, nrm: s.nrm, H, in: vmul(s.dir, -1) }); });
      const c = [[-hw, aM], [hw, aM], [hw, aP], [-hw, aP]], cen = [0, (aM + aP) / 2];
      for (let k = 0; k < 4; k++) { const [l1, a1] = c[k], [l2, a2] = c[(k + 1) % 4]; fl.push({ part: he.part.id, group: sp.id + ':o' + k, c0: P3(l1, a1), c1: P3(l2, a2), over: sp.id, detail: true, nrm: pn.d, H: HF, in: vnorm(vadd(vmul(tg, (l1 + l2) / 2 - cen[0]), vmul(A, (a1 + a2) / 2 - cen[1]))) }); }
      se.sfGeom = fl;
    } else {
      he.shapes.push({ t: 'ln', segs: sg.map((s) => ({ a: s.a, b: s.b, nrm: s.nrm, nrm2: s.nrm })), col: 'red' });
    }
    const rn = Math.round, dd = (a, b, text, perp) => he.dims.push({ a, b, text: String(text), perp, half: 0, lvl: 1, kind: 'sf', edge: null, group: null }), nm = top ? 'Stehfalz' : 'Naht';
    if (top) {
      dd(P3(-hw, aM, 30), P3(hw, aM, 30), `Ausschnitt ${rn(2 * hw)}`, [A, n]);
      dd(P3(hw, aM, 30), P3(hw, aP, 30), `Ausschnitt ${rn(aP - aM)}`, [tg, n]);
    }
    if (sp.sfq === 'l') { const lat = (sp.sfp != null ? sp.sfp : 0) - t; dd(P3(-fw / 2 - t, -x), P3(lat, -x), `${nm} ${rn(fw / 2 + (sp.sfp || 0))}`, [A, n]); }
    else { const ax = (sp.sfp != null ? sp.sfp : x + aM) - x; dd(P3(-fw / 2 - t, -x), P3(-fw / 2 - t, ax), `${nm} ${rn(sp.sfp != null ? sp.sfp : x + aM)}`, [tg, n]); }
  }
  const collisions = findCollisions(iso, entries);
  return { entries, ports, free, collisions };
}

// Hochachse eines Abzweigs: senkrecht zur Abzweigrichtung tv. Liegt tv nicht genau in einer Kanalachse (gedrehtes Teil),
// wird u auf die Ebene senkrecht zu tv projiziert, damit das Anschlussbild rechtwinklig bleibt (sonst d·u ≠ 0 und alle Folgeteile verzerrt).
const branchUp = (tv, u, d) => { const c = vdot(tv, u); if (Math.abs(c) > 0.9) return d; return Math.abs(c) < 1e-9 ? u : vnorm(vsub(u, vmul(tv, c))); };
const clampTurn = (pt, d) => {
  const opts = turnOptions(d);
  return turnVec(d, opts.includes(pt.turn) ? pt.turn : opts[0]);
};

// Mittellinie eines Bogens: Stützpunkte mit Rahmen
function arcSamples(p, d, u, tv, R, th, n = 14) {
  const k = vnorm(vcross(d, tv));
  const out = [];
  for (let j = 0; j <= n; j++) {
    const ph = (th * j) / n;
    out.push({
      p: vadd(vadd(p, vmul(d, R * Math.sin(ph))), vmul(tv, R * (1 - Math.cos(ph)))),
      d: vnorm(vrot(d, k, ph)), u: vnorm(vrot(u, k, ph)),
    });
  }
  return out;
}

const circleOffsets = (d, u, r, N = 36) => { const right = vcross(d, u); return Array.from({ length: N }, (_, j) => { const a = (j / N) * Math.PI * 2; return vadd(vmul(u, r * Math.cos(a)), vmul(right, r * Math.sin(a))); }); };
const rectOffsets = (d, u, w, h) => { const s = vcross(d, u); return [vadd(vmul(s, w / 2), vmul(u, h / 2)), vadd(vmul(s, -w / 2), vmul(u, h / 2)), vadd(vmul(s, -w / 2), vmul(u, -h / 2)), vadd(vmul(s, w / 2), vmul(u, -h / 2))]; };

// Übergangsbogen: Innenradius konstant. Bei breiterem Austritt läuft der Rücken (Außenseite) erst gerade (Länge = Differenz),
// danach folgt der normale Außenradius. Liefert die Außenradialdistanz (vom Bogenmittelpunkt) je Winkelanteil f.
function outerRho(Ri, A, B, th) {
  const lin = { rho: (f) => Ri + A + (B - A) * f, kinks: [] };
  if (Math.abs(B - A) < 1e-6 || th < 0.35) return lin;
  const rev = B < A, a = rev ? B : A, b = rev ? A : B;
  const X = (b - a) / (1 - Math.cos(th)), L = X * Math.sin(th), R2 = Ri + b - X;
  if (R2 < Ri + 0.3 * a) return lin;
  const cx = X * Math.cos(th), cy = X * Math.sin(th), phi1 = Math.atan2(L, Ri + a);
  const raw = (ph) => {
    if (ph <= phi1) return (Ri + a) / Math.cos(ph);
    const ux = Math.cos(ph), uy = Math.sin(ph), uc = ux * cx + uy * cy;
    return uc + Math.sqrt(Math.max(0, uc * uc - (cx * cx + cy * cy) + R2 * R2));
  };
  return rev ? { rho: (f) => raw((1 - f) * th), kinks: [1 - phi1 / th] } : { rho: (f) => raw(f * th), kinks: [phi1 / th] };
}

// Außen-Tangentenabstände je Kante (Gehrungsbogen mit Übergang): Innenradius konstant, Rücken erst gerade, dann Außenradius
function outerOffsets(Ri, A, B, th, n) {
  const dl = th / n, off = [];
  const lin = () => Array.from({ length: n + 1 }, (_, j) => Ri + A + (B - A) * ((j * dl) / th));
  if (Math.abs(B - A) < 1e-6) return lin();
  if (th < 0.35) return lin();
  const rev = B < A, a = rev ? B : A, b = rev ? A : B;
  const X = (b - a) / (1 - Math.cos(th)), R2 = Ri + b - X;
  if (R2 < Ri + 0.3 * a) return lin();
  for (let j = 0; j <= n; j++) off.push(X * Math.cos(rev ? j * dl : th - j * dl) + R2);
  return off;
}
// Eckiger Bogen als Gehrungsbogen mit veränderlichem Querschnitt; Ringe aus innerem und äußerem Tangentenpolygon
function goreWide(p, d, u, tv, Ri, A, B, th, n, O0, O1, inPl) {
  const k = vnorm(vcross(d, tv)), dl = th / n, e0 = vmul(tv, -1), c = vadd(p, vmul(tv, Ri + A / 2));
  const off = outerOffsets(Ri, A, B, th, n);
  const at = (x0, x1) => vadd(c, vadd(vmul(e0, x0), vmul(d, x1)));
  const meet = (o1, o2, a1, a2) => { const det = Math.sin(a2 - a1); return [(o1 * Math.sin(a2) - o2 * Math.sin(a1)) / det, (Math.cos(a1) * o2 - Math.cos(a2) * o1) / det]; };
  const rings = [], frames = [];
  for (let j = 0; j <= n + 1; j++) {
    let Iw, Wo, ph;
    if (j === 0) { Iw = [Ri, 0]; Wo = [off[0], 0]; ph = 0; }
    else if (j === n + 1) { ph = th; Iw = [Ri * Math.cos(th), Ri * Math.sin(th)]; Wo = [off[n] * Math.cos(th), off[n] * Math.sin(th)]; }
    else { ph = (j - 0.5) * dl; Iw = meet(Ri, Ri, (j - 1) * dl, j * dl); Wo = meet(off[j - 1], off[j], (j - 1) * dl, j * dl); }
    const Ip = at(Iw[0], Iw[1]), Wp = at(Wo[0], Wo[1]);
    const dj = vnorm(vrot(d, k, ph)), uj = vnorm(vrot(u, k, ph)), sj = vnorm(vcross(dj, uj));
    const f = ph / th, Oj = O0 + (O1 - O0) * f;
    const wv = vsub(Wp, Ip), inAx = inPl ? sj : uj, outAx = inPl ? uj : sj, sg = vdot(inAx, wv) >= 0 ? 1 : -1;
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([ss, su]) => {
      const sIn = inPl ? ss : su, sOut = inPl ? su : ss;
      return vadd(sIn * sg > 0 ? Wp : Ip, vmul(outAx, (sOut * Oj) / 2));
    });
    const ctr = vmul(vadd(Ip, Wp), 0.5);
    let nr = vnorm(vcross(wv, outAx)); if (vdot(nr, dj) < 0) nr = vmul(nr, -1);
    rings.push({ p: ctr, c: ctr, pts: corners, nrm: nr, d: dj, corners });
    frames.push({ p: ctr, d: dj, u: uj });
  }
  const last = frames[frames.length - 1];
  return { rings, frames, end: { p: last.p, d: last.d, u: last.u } };
}
// Eckiger Bogen (Gehrung): n Außenecken, Polygon liegt außen um den Bogen (Tangenten) → Querschnitt am Rücken bleibt voll
function goreRings(p, d, u, tv, Rc, th, n, sec, shift) {
  const k = vnorm(vcross(d, tv)), dl = th / n, Lh = Rc * Math.tan(dl / 2);
  const dirs = [], us = [];
  for (let s = 0; s <= n; s++) { dirs.push(vnorm(vrot(d, k, s * dl))); us.push(vnorm(vrot(u, k, s * dl))); }
  const V = [p];
  let cur = vadd(p, vmul(dirs[0], Lh));
  V.push(cur);
  for (let j = 1; j < n; j++) { cur = vadd(cur, vmul(dirs[j], 2 * Lh)); V.push(cur); }
  const end = vadd(cur, vmul(dirs[n], Lh));
  V.push(end);
  const rings = [], frames = [];
  for (let j = 0; j <= n + 1; j++) {
    const sj = Math.min(j, n), dj = dirs[sj], uj = us[sj];
    const tt = j === 0 ? 0 : j === n + 1 ? 1 : (j - 0.5) / n, shv = shift ? vmul(vnorm(vrot(vmul(tv, -1), k, (j === 0 ? 0 : j === n + 1 ? n : j - 0.5) * dl)), shift(tt)) : [0, 0, 0];
    const offs = sec(dj, uj, tt).map((a) => vadd(a, shv));
    let pts;
    if (j === 0 || j === n + 1) { pts = offs.map((a) => vadd(V[j], a)); rings.push({ p: V[j], c: V[j], pts, nrm: dj, d: dj, corners: pts }); }
    else {
      const mn = vnorm(vadd(dirs[j - 1], dirs[j]));
      pts = offs.map((a) => { const t = -vdot(a, mn) / vdot(dj, mn); return vadd(vadd(V[j], a), vmul(dj, t)); });
      rings.push({ p: V[j], c: V[j], pts, nrm: mn, d: dj, corners: pts });
    }
    frames.push({ p: vadd(V[j], shv), d: dj, u: uj });
  }
  const shEnd = shift ? vmul(vnorm(vrot(vmul(tv, -1), k, n * dl)), shift(1)) : [0, 0, 0];
  return { rings, frames, end: { p: vadd(end, shEnd), d: dirs[n], u: us[n] } };
}

// Übergang rund <-> eckig: beide Ringe mit gleich vielen Punkten (gleiche Winkel), damit sich Flächen dazwischen aufspannen lassen
const LOFT_N = 72;
function loftAngles(w, h) {
  const a = [];
  for (let j = 0; j < LOFT_N; j++) a.push((j / LOFT_N) * Math.PI * 2);
  const ac = Math.atan2(w / 2, h / 2); // Eckwinkel gemessen von u Richtung rechts
  [ac, Math.PI - ac, Math.PI + ac, 2 * Math.PI - ac].forEach((x) => a.push(x));
  return a.sort((x, y) => x - y);
}
function loftRing(p, d, u, ang, shape) {
  const right = vcross(d, u);
  const pts = ang.map((a) => {
    const c = Math.cos(a), s = Math.sin(a);
    let t;
    if (shape.D) t = shape.D / 2;
    else t = Math.min(Math.abs(c) < 1e-9 ? Infinity : shape.h / 2 / Math.abs(c), Math.abs(s) < 1e-9 ? Infinity : shape.w / 2 / Math.abs(s));
    return vadd(p, vmul(vadd(vmul(u, c), vmul(right, s)), t));
  });
  return { p, c: p, pts, nrm: d, d };
}

// Übergang eckig <-> rund: je Seite ein ebenes Dreieck (Kante -> Kreispunkt Seitenmitte), an jeder Ecke ein Kegelfächer zur Rundung
const TR_NF = 10;
export function trGeom(sh) {
  const { rect: R, round: C } = sh;
  const right = vcross(R.d, R.u), hw = R.w / 2, hh = R.h / 2;
  const ac = Math.atan2(hw, hh);
  const cang = [ac, Math.PI - ac, Math.PI + ac, 2 * Math.PI - ac]; // Ecken, Winkel von u nach rechts
  const cor = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([su, sr]) => vadd(vadd(R.p, vmul(R.u, su * hh)), vmul(right, sr * hw)));
  // Ecke k: (u:+,r:+),(u:-,r:+),(u:-,r:-),(u:+,r:-)
  const rp = (a) => vadd(C.p, vmul(vadd(vmul(C.u, Math.cos(a)), vmul(right, Math.sin(a))), C.r));
  const tris = [], lines = [];
  for (let k = 0; k < 4; k++) {
    const m0 = (k * Math.PI) / 2, pts = [];
    for (let j = 0; j <= TR_NF; j++) pts.push(rp(m0 + (j / TR_NF) * (Math.PI / 2)));
    for (let j = 0; j < TR_NF; j++) tris.push([cor[k], pts[j], pts[j + 1]]);
    for (let j = 0; j <= TR_NF; j++) lines.push([cor[k], pts[j], j === 0 || j === TR_NF ? 'edge' : 'fan']);
    for (let j = 0; j < TR_NF; j++) lines.push([pts[j], pts[j + 1], 'rim']);
  }
  // flache Seitendreiecke: Seite m (Mitte bei Winkel m*90°) zwischen Ecke m-1 und Ecke m
  for (let k = 0; k < 4; k++) {
    const A = cor[(k + 3) % 4], B = cor[k % 4], M = rp((k * Math.PI) / 2);
    // Seitenmitte k liegt zwischen den Ecken k-1 und k (Mitte bei Winkel k*90°)
    tris.push([A, B, M]);
    lines.push([A, B, 'rimr']);
  }
  void cang;
  return { tris, lines, cor, rp };
}

// Verbindung der Kanalteile: Enden mit Sicke (S) oder Doppelkante (DK, geht um x weiter und bekommt zwei kleine Kantungen nach innen)
export const FIN_LABEL = { '': 'ohne', S: 'Sicke (S)', DK: 'Doppelkante (DK)' };
export const FIN_X = 30;
export function finEnds(e, pt, pin) {
  if (pt.type === 'cap' || pt.type === 'kantung') return [];
  const out = [], mk = (k, label, p, d, u, sz) => { if (sz?.w != null) out.push({ k, label, p, out: d, u, w: sz.w, h: sz.h }); };
  mk('0', 'Anfang', pin.p, vmul(pin.d, -1), pin.u, pin.size);
  mk('1', 'Ende', e.ports.a?.p, e.ports.a?.d, e.ports.a?.u, e.ports.a?.size);
  mk('2', 'Abzweig', e.ports.b?.p, e.ports.b?.d, e.ports.b?.u, e.ports.b?.size);
  return out;
}
export const finOf = (pt, k) => { const f = pt.fin?.[k]; return f && f.t ? { t: f.t, x: f.t === 'DK' ? (f.x ?? FIN_X) : 0 } : null; };
export const finText = (e) => (e.ends || []).map((en) => { const f = e.finEff?.[en.k]; return f ? `${en.label}: ${f.t === 'DK' ? `DK ${Math.round(f.x)}` : 'S'}` : null; }).filter(Boolean).join(', ');
// Enden bestimmen; Nachbarteile bekommen automatisch das Gegenteil (S <-> DK), eigene Angabe hat Vorrang
function resolveFins(entries) {
  for (const e of entries) { e.ends = e.round && e.part.type !== 'torect' ? [] : finEnds(e, e.part, e.pin); e.finEff = {}; }
  const partner = (e, k) => {
    if (k === '0') { const [pid, pk] = String(e.part.from).split(':'); if (!pk) return null; const pe = entries.find((q) => q.part.id === pid); return pe ? { pe, k: pk === 'a' ? '1' : '2' } : null; }
    const ch = entries.find((q) => q.part.from === e.part.id + ':' + (k === '1' ? 'a' : 'b'));
    return ch ? { pe: ch, k: '0' } : null;
  };
  for (const e of entries) for (const en of e.ends) {
    const own = finOf(e.part, en.k);
    if (own) { e.finEff[en.k] = own; continue; }
    const pr = partner(e, en.k), po = pr && finOf(pr.pe.part, pr.k);
    if (po) { const t = po.t === 'S' ? 'DK' : 'S'; e.finEff[en.k] = { t, x: t === 'DK' ? (e.part.fin?.[en.k]?.x ?? FIN_X) : 0, auto: true }; }
  }
  for (const e of entries) addFins(e);
}
function addFins(e) {
  e.fins = [];
  for (const en of e.ends) {
    const f = e.finEff[en.k];
    if (!f) continue;
    const s = vnorm(vcross(en.out, en.u)), hw = en.w / 2, hh = en.h / 2;
    const cor = (q, a, b) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([su, sv]) => vadd(vadd(q, vmul(s, su * (hw - a))), vmul(en.u, sv * (hh - b))));
    const nr = [en.u, vmul(s, -1), vmul(en.u, -1), s];
    const lnRing = (cs, nrms, col) => ({ t: 'ln', segs: cs.map((c0, i) => ({ a: c0, b: cs[(i + 1) % 4], nrm: nrms ? nrms[i] : null })), col });
    if (f.t === 'S') {
      for (const off of [0, 8]) e.shapes.push(lnRing(cor(vsub(en.p, vmul(en.out, off)), 0, 0), nr, 'sicke'));
    } else {
      const q2 = vadd(en.p, vmul(en.out, f.x)), rg = (q) => ({ p: q, d: en.out, u: en.u, s, w: en.w, h: en.h });
      e.shapes.push({ t: 'rect', rings: [rg(en.p), rg(q2)], ext: true });
      e.shapes.push(lnRing(cor(q2, 9, 9), null, 'fold'));
      e.shapes[e.shapes.length - 1].segs.forEach((sg) => (sg.nrm = en.out));
    }
    e.fins.push({ p: vadd(en.p, vmul(en.out, f.x)), out: en.out, text: f.t === 'DK' ? `DK ${Math.round(f.x)}` : 'S' });
  }
}

// Abflachung: Rohrstück mit ebener Abflachung (Länge fl ab z0, Tiefe t, Lage ang) als ebene Flächen
function flatShape(p, d, u, r, z0, z1, t, angDeg, len) {
  const right = vcross(d, u), a = clockOff({ d, u }) - angDeg * DEG;
  const n = vnorm(vadd(vmul(u, Math.cos(a)), vmul(right, Math.sin(a)))), e2 = vnorm(vcross(d, n));
  const h = r - t, al = Math.acos(Math.max(-1, Math.min(1, h / r)));
  const M = Math.max(3, Math.ceil((2 * Math.PI - 2 * al) / (Math.PI / 24)));
  const un = (ph) => vadd(vmul(n, Math.cos(ph)), vmul(e2, Math.sin(ph)));
  const cont = Array.from({ length: M + 1 }, (_, i) => un(al + ((2 * Math.PI - 2 * al) * i) / M));
  const ring = (z) => cont.map((c) => vadd(vadd(p, vmul(d, z)), vmul(c, r)));
  const R0 = ring(z0), R1 = ring(z1), faces = [], edges = [];
  const nm = vmul(d, -1);
  const strip = [];
  for (let k = 0; k < M; k++) { const nr = vnorm(vadd(cont[k], cont[k + 1])); strip.push(nr); faces.push({ pts: [R0[k], R0[k + 1], R1[k + 1], R1[k]], nrm: nr }); }
  faces.push({ pts: [R0[0], R0[M], R1[M], R1[0]], nrm: n });
  for (let k = 1; k < M; k++) edges.push({ a: R0[k], b: R1[k], n1: strip[k - 1], n2: strip[k], smooth: true });
  edges.push({ a: R0[0], b: R1[0], n1: n, n2: strip[0] }, { a: R0[M], b: R1[M], n1: n, n2: strip[M - 1] });
  const arc = (z) => { const o = []; const K = 12; for (let i = 0; i <= K; i++) o.push(vadd(vadd(p, vmul(d, z)), vmul(un(-al + (2 * al * i) / K), r))); return o; };
  const end = (z, sgn, atEnd, R) => {
    const nr = vmul(d, sgn);
    if (atEnd) {
      faces.push({ pts: R, nrm: nr });
      for (let k = 0; k < M; k++) edges.push({ a: R[k], b: R[k + 1], n1: nr, n2: strip[k] });
      edges.push({ a: R[M], b: R[0], n1: nr, n2: n });
      // Öhrchen: Kreisabschnitt am Ende, damit der volle Durchmesser entsteht
      const ar = arc(z), eo = sgn > 0 ? 1 : 0;
      faces.push({ pts: ar, nrm: nr, ear: eo });
      for (let k = 0; k + 1 < ar.length; k++) edges.push({ a: ar[k], b: ar[k + 1], n1: nr, n2: nr, ear: eo });
    } else {
      faces.push({ pts: arc(z), nrm: nr });
      edges.push({ a: R[0], b: R[M], n1: nr, n2: n });
    }
  };
  end(z0, -1, z0 <= 0.5, R0); // Fläche am Anfang der Abflachung
  if (z0 > 0.5) faces[faces.length - 1].nrm = d;
  end(z1, 1, z1 >= len - 0.5, R1);
  if (z1 < len - 0.5) faces[faces.length - 1].nrm = vmul(d, -1);
  return { t: 'faces', faces, edges, n };
}

function buildPart(iso, pt, pin, rund) {
  const { p, d, u, size } = pin;
  const e = { shapes: [], ports: {}, label: null, dimLine: null, spindle: null, sampleFrames: null };
  let tv = clampTurn(pt, d);
  const tube = (pts, rings = true) => e.shapes.push({ t: 'tube', pts, rings });
  const rect = (rings) => e.shapes.push({ t: 'rect', rings });
  const keep = (q, k) => (e.ports[k] = { p: q.p, d: q.d, u: q.u, size: q.size, tk: q.tk });
  if (rund) {
    const D = size.D, r = D / 2;
    switch (pt.type) {
      case 'straight': {
        const p2 = vadd(p, vmul(d, pt.len));
        tube([{ p, r, d, u }, { p: p2, r, d, u }]);
        e.frames = [{ p, d, u, r }, { p: p2, d, u, r }];
        e.dim = { a: p, b: p2, text: String(Math.round(pt.len)) };
        keep({ p: p2, d, u, size }, 'a');
        break;
      }
      case 'elbow': {
        const th = (pt.angle || 90) * DEG, r2 = (pt.D2 || D) / 2;
        if (pt.gore > 0) {
          const Rc = Math.max(r, pt.R || D);
          const G = goreRings(p, d, u, tv, Rc, th, pt.gore, (dd, uu, t) => circleOffsets(dd, uu, r + (r2 - r) * t), (t) => (r2 - r) * t);
          e.shapes.push({ t: 'rs', rings: G.rings });
          e.frames = G.frames.map((f, i) => ({ ...f, r: r + (r2 - r) * (i / Math.max(1, G.frames.length - 1)) }));
          keep({ p: G.end.p, d: G.end.d, u: G.end.u, size: { D: r2 * 2 } }, 'a');
          break;
        }
        const S = arcSamples(p, d, u, tv, pt.R, th);
        const rI = (i) => r + (r2 - r) * (i / Math.max(1, S.length - 1));
        { const cc = vadd(p, vmul(tv, pt.R)); S.forEach((s, i) => { s.p = vadd(s.p, vmul(vnorm(vsub(s.p, cc)), rI(i) - r)); }); }
        tube(S.map((s, i) => ({ p: s.p, r: rI(i), d: s.d, u: s.u })));
        e.frames = S.map((s, i) => ({ p: s.p, d: s.d, u: s.u, r: rI(i) }));
        const last = S[S.length - 1];
        e.arc = { p, d, tv, R: pt.R, th };
        keep({ p: last.p, d: last.d, u: last.u, size: { D: r2 * 2 } }, 'a');
        break;
      }
      case 'tee': {
        const p2 = vadd(p, vmul(d, pt.len));
        tube([{ p, r, d, u }, { p: p2, r, d, u }]);
        e.frames = [{ p, d, u, r }, { p: p2, d, u, r }];
        const pc = vadd(p, vmul(d, pt.bpos));
        const ba = ((pt.bang ?? 90) * Math.PI) / 180, bd = vnorm(vadd(vmul(d, Math.cos(ba)), vmul(tv, Math.sin(ba))));
        const ub = Math.abs(pt.bang ?? 90) === 90 ? branchUp(tv, u, d) : vnorm(vsub(d, vmul(bd, vdot(d, bd))));
        const pb = vadd(pc, vmul(bd, pt.Lb));
        e.shapes.push(saddle(pc, d, r, bd, pb, pt.Db / 2));
        e.dim = { a: p, b: p2, text: String(Math.round(pt.len)) };
        e.dim2 = { a: pc, b: pb, text: String(Math.round(pt.Lb)) };
        keep({ p: p2, d, u, size }, 'a');
        keep({ p: pb, d: bd, u: ub, size: { D: pt.Db } }, 'b');
        break;
      }
      case 'reducer': {
        const D2 = pt.D2, off = pt.ecc ? (D - D2) / 2 : 0, s0 = vnorm(vcross(d, u));
        const hasO = pt.ecc && (pt.ox != null || pt.oy != null);
        const p2 = vadd(vadd(p, vmul(d, pt.len)), hasO ? vadd(vmul(s0, pt.ox || 0), vmul(u, pt.oy || 0)) : vmul(tv, off));
        tube([{ p, r, d, u }, { p: p2, r: D2 / 2, d, u }]);
        e.frames = [{ p, d, u, r }, { p: p2, d, u, r: D2 / 2 }];
        e.dim = { a: p, b: vadd(p, vmul(d, pt.len)), text: String(Math.round(pt.len)) };
        keep({ p: p2, d, u, size: { D: D2 } }, 'a');
        break;
      }
      case 'torect': {
        const s0 = vnorm(vcross(d, u));
        const p2 = vadd(vadd(vadd(p, vmul(d, pt.len)), vmul(s0, pt.ox || 0)), vmul(u, pt.oy || 0)), ang = loftAngles(pt.w2, pt.h2);
        void ang;
        e.shapes.push({ t: 'tr', rect: { p: p2, d, u, w: pt.w2, h: pt.h2 }, round: { p, d, u, r } });
        e.frames = [{ p, d, u, r }, { p: p2, d, u, w: pt.w2, h: pt.h2 }];
        e.dim = { a: p, b: vadd(p, vmul(d, pt.len)), text: String(Math.round(pt.len)) };
        keep({ p: p2, d, u, size: { w: pt.w2, h: pt.h2 } }, 'a');
        break;
      }
      case 'flat': {
        const L = pt.len, z0 = 0, z1 = L, tt = Math.min(Math.max(pt.ft || 0, 1), D * 0.9);
        const zp = (z) => vadd(p, vmul(d, z)), p2 = zp(L);
        if (z0 > 0.5) tube([{ p, r, d, u }, { p: zp(z0), r, d, u }]);
        const fs = flatShape(p, d, u, r, z0, z1, tt, pt.fang || 0, L);
        e.shapes.push(fs); e.flatN = fs.n; e.flatH = r - tt;
        if (z1 < L - 0.5) tube([{ p: zp(z1), r, d, u }, { p: p2, r, d, u }]);
        e.inner = [];
        if (z0 > 0.5) e.inner.push(zp(z0));
        if (z1 < L - 0.5) e.inner.push(zp(z1));
        e.frames = [{ p, d, u, r }, { p: p2, d, u, r }];
        e.dim = { a: p, b: p2, text: String(Math.round(L)) };
        keep({ p: p2, d, u, size }, 'a');
        break;
      }
      case 'cap': {
        e.shapes.push({ t: 'disc', f: { p, d, u, r }, holes: capHoles(pt), rect: false });
        e.frames = [{ p, d, u, r }];
        break;
      }
      case 'tank': {
        const F = tankFrame(pt, p, d, u), dA = F.A, uA = F.uA, sA = F.sA;
        const T = F.T, Rt = T.R, q = (x, r2) => ({ p: vadd(F.P0, vmul(dA, x)), r: r2, d: dA, u: uA });
        const tb = (pts, noEnd, half, dome) => { tube(pts); const s2 = e.shapes[e.shapes.length - 1]; s2.dome = !!dome; s2.noEnd = noEnd; s2.half = [true, true]; }; // geschlossener Behälter: Ringe nur als sichtbarer Vorderbogen
        // Kuppeln: Basisring nur als sichtbarer Vorderbogen, an der Kuppel anliegende Ringe der Zarge/des Mantels entfallen
        if (T.A.dome) tb(T.A.dome.map((s) => q(s.x, s.r)), [false, false], null, true);
        if (T.A.zz > 0) tb([q(T.A.hh, Rt), q(T.x0, Rt)], [!!T.A.dome, false], null);
        tb([q(T.x0, Rt), q(T.x1, Rt)], [T.A.zz <= 0 && !!T.A.dome, T.B.zz <= 0 && !!T.B.dome], null);
        if (T.B.zz > 0) tb([q(T.x1, Rt), q(T.x1 + T.B.zz, Rt)], [false, !!T.B.dome], null);
        if (T.B.dome) tb(T.B.dome.slice().reverse().map((s) => q(T.xe - s.x, s.r)), [false, false], null, true);
        // Längsnähte des Mantels (mehrere Lagen möglich)
        const segs = (pt.seams || []).map((g) => { const a = (g * Math.PI) / 180, rr = vadd(vmul(uA, Math.cos(a)), vmul(sA, Math.sin(a))); return { a: vadd(q(T.x0, 0).p, vmul(rr, Rt)), b: vadd(q(T.x1, 0).p, vmul(rr, Rt)), nrm: rr }; });
        if (segs.length) e.shapes.push({ t: 'ln', segs, col: 'red' });
        e.frames = [{ p: F.P0, d: dA, u: uA, r: Rt }, { p: vadd(F.P0, vmul(dA, T.xe)), d: dA, u: uA, r: Rt }];
        e.dim = { a: q(T.x0, 0).p, b: q(T.x1, 0).p, text: String(Math.round(pt.len)) };
        // Segmente der Köpfe (Meridianlinien)
        const segL = [];
        [[T.A, 0], [T.B, 1]].forEach(([H, k]) => {
          const hd = (pt.heads || [])[tankOrder(pt)[k]] || {};
          if (!H.dome || !(hd.seg > 0)) return;
          for (let i = 0; i < hd.seg; i++) {
            const a2 = (i / hd.seg) * Math.PI * 2, rr = vadd(vmul(uA, Math.cos(a2)), vmul(sA, Math.sin(a2)));
            const pts3 = H.dome.map((s) => vadd(vadd(F.P0, vmul(dA, k === 0 ? s.x : T.xe - s.x)), vmul(rr, s.r)));
            for (let j = 1; j < pts3.length; j++) {
              const dx = H.dome[j].x - H.dome[j - 1].x, dr = H.dome[j].r - H.dome[j - 1].r;
              segL.push({ a: pts3[j - 1], b: pts3[j], nrm: vnorm(vadd(vmul(dA, (k === 0 ? -dr : dr)), vmul(rr, dx))) });
            }
          }
        });
        [[T.A, 0], [T.B, 1]].forEach(([H, k]) => {
          const hd = (pt.heads || [])[tankOrder(pt)[k]] || {};
          if (H.dome || hd.form !== 'eben') return;
          const c0 = vadd(F.P0, vmul(dA, k === 0 ? 0 : T.xe)), nrm = k === 0 ? vmul(dA, -1) : dA;
          const nS = Math.max(0, Math.round(hd.seg ?? 4)); // ebene Fläche: Segmente als Radiallinien vom Mittelpunkt
          for (let i = 0; i < nS; i++) { const a2 = (i / nS) * Math.PI * 2; segL.push({ a: c0, b: vadd(c0, vmul(vadd(vmul(uA, Math.cos(a2)), vmul(sA, Math.sin(a2))), Rt)), nrm }); }
        });
        if (segL.length) e.shapes.push({ t: 'ln', segs: segL, col: 'red' });
        // Anschlusspunkte für Stutzen
        (pt.noz || []).forEach((nz) => {
          if (nz.inc) return;
          const loc = nz.loc || 'mantel', Dn = nz.D || 100;
          if (loc === 'k0' || loc === 'k1') {
            const out = loc === 'k0' ? vmul(dA, -1) : dA;
            keep({ p: vadd(F.P0, vmul(dA, loc === 'k0' ? 0 : T.xe)), d: out, u: uA, size: { D: Dn }, tk: { loc } }, 'n' + nz.id);
          } else {
            const x = Math.min(T.xe, Math.max(0, nz.h || 0)), rs = rAtX(T.out, x), a2 = ((nz.ang || 0) * Math.PI) / 180;
            const rr = vadd(vmul(uA, Math.cos(a2)), vmul(sA, Math.sin(a2))), c = vadd(F.P0, vmul(dA, x));
            keep({ p: vadd(c, vmul(rr, rs)), d: rr, u: dA, size: { D: Dn }, tk: { loc: 'mantel', A: dA, c, R: rs } }, 'n' + nz.id);
          }
        });
        break;
      }
      case 'stutzen': {
        const Dn = pt.D || size.D, rb = Dn / 2, l = Math.max(10, pt.l || 150), pb = vadd(p, vmul(d, l));
        if (pin.tk && pin.tk.loc === 'mantel') {
          // Stutzen größer als das Wirtsteil: läuft zum Wirtsteil hin konisch auf dessen Durchmesser zu
          const rr = Math.min(rb, pin.tk.R * 0.98), lc = rb > rr + 0.5 ? Math.min(rb - rr, Math.max(0, l - 10)) : 0, pc2 = vadd(p, vmul(d, l - lc));
          e.shapes.push(saddle(pin.tk.c, pin.tk.A, pin.tk.R, d, pc2, rr));
          if (lc > 0) tube([{ p: pc2, r: rr, d, u }, { p: pb, r: rb, d, u }]);
        }
        else {
          const child = pin.tk ? null : iso.parts.find((x) => x.type === 'tank' && x.from === pt.id + ':a');
          const inc = child && (child.noz || []).find((z) => z.inc);
          const Ft = inc && (inc.loc || 'mantel') === 'mantel' ? tankFrame(child, pb, d, u) : null;
          if (Ft && !Ft.fb) { const x = Math.min(Ft.T.xe, Math.max(0, inc.h || 0)); e.shapes.push(saddle(vadd(Ft.P0, vmul(Ft.A, x)), Ft.A, rAtX(Ft.T.out, x), vmul(d, -1), p, rb)); }
          else tube([{ p, r: rb, d, u }, { p: pb, r: rb, d, u }]);
        }
        e.frames = [{ p, d, u, r: rb }, { p: pb, d, u, r: rb }];
        e.dim = { a: p, b: pb, text: String(Math.round(l)) };
        keep({ p: pb, d, u, size: { D: Dn } }, 'a');
        break;
      }
      case 'armcap': case 'flcap': case 'kappe': {
        const R = pt.Dc / 2, p2 = vadd(p, vmul(d, pt.len)), ba = bauartOf(pt);
        if (ba !== 'FK') tv = vmul(tv, -1); // Haube = flache Seite zeigt in die gewählte Richtung, die Wölbung liegt gegenüber
        const sK = vnorm(vcross(d, tv)), prof = kappeProfile(ba, pt.Dc, pt.hn);
        if (prof) {
          const ringK = (q0) => { const pts = prof.map(([x, y]) => vadd(vadd(q0, vmul(sK, x)), vmul(tv, y))); const cx = prof.reduce((s2, c2) => s2 + c2[0], 0) / prof.length, cy = prof.reduce((s2, c2) => s2 + c2[1], 0) / prof.length; const c = vadd(vadd(q0, vmul(sK, cx)), vmul(tv, cy)); return { p: c, c, pts, nrm: d, d }; };
          e.shapes.push({ t: 'rs', rings: [ringK(p), ringK(p2)] });
        } else tube([{ p, r: R, d, u }, { p: p2, r: R, d, u }]);
        { const circ = Array.from({ length: 36 }, (_, i) => [R * Math.cos((i / 36) * Math.PI * 2), R * Math.sin((i / 36) * Math.PI * 2)]);
        const segs = (TEIL_ANG[pt.teil || 'A'] || []).map((g) => { const [hx, hy, dx, dy] = profileHit(prof || circ, g), at = (q0) => vadd(vadd(vadd(q0, vmul(sK, hx)), vmul(tv, hy)), vadd(vmul(sK, dx * 0.5), vmul(tv, dy * 0.5))); return { a: at(p), b: at(p2), nrm: vadd(vmul(sK, dx), vmul(tv, dy)) }; });
          if (segs.length) e.shapes.push({ t: 'ln', segs, col: 'red' });
          // Armaturenkappe: die beiden scharfen Kanten zwischen Seitenwand und flacher Seite als Linie zeichnen
          if (ba === 'AK') {
            const Hk = Math.max(pt.hn, R);
            e.shapes.push({ t: 'ln', col: 'fold', segs: [-1, 1].map((sx) => { const at = (q0) => vadd(vadd(q0, vmul(sK, sx * R)), vmul(tv, R - Hk)); return { a: at(p), b: at(p2), nrm: vmul(sK, sx), nrm2: vmul(tv, -1) }; }) });
          }
          // Stirnseiten: Teilungslinien vom Profilmittelpunkt zum Rand (bei angeschlossenem Rohr nur der Restring)
          const pp = prof || circ, [ccx, ccy] = profileCtr(pp);
          e.endTeil = (TEIL_ANG[pt.teil || 'A'] || []).map((g) => { const [hx, hy, dx, dy] = profileHit(pp, g); return { hx, hy, dx, dy, ccx, ccy }; });
          e.endInfo = { ends: [{ q0: p, nrm: vmul(d, -1) }, { q0: p2, nrm: d }], sK, tv, rp: size.D / 2 }; }
        e.frames = [{ p, d, u, r: R }, { p: p2, d, u, r: R }];
        e.dim = { a: p, b: p2, text: String(Math.round(pt.len)) };
        if (ba !== 'FK') {
          const Hh = bauartOf(pt) === 'AK' ? Math.max(pt.hn, pt.Dc / 2) : Math.max(pt.hn, 10), pm = vadd(vadd(p, vmul(d, pt.len / 2)), vmul(tv, pt.Dc / 2 - Hh)), ps = vadd(pm, vmul(tv, Hh));
          e.dim2 = { a: pm, b: ps, text: 'T ' + Math.round(Hh) };
        }
        keep({ p: p2, d, u, size }, 'a');
        break;
      }
      default: break;
    }
    e.round = true; e.rad = (e.frames && e.frames[0]?.r) || r;
  } else {
    const { w, h } = size;
    const ring = (q, w0, h0) => ({ p: q.p, d: q.d, u: q.u, s: vnorm(vcross(q.d, q.u)), w: w0, h: h0 });
    switch (pt.type) {
      case 'straight': {
        const p2 = vadd(p, vmul(d, pt.len));
        rect([ring({ p, d, u }, w, h), ring({ p: p2, d, u }, w, h)]);
        e.frames = [{ p, d, u, w, h }, { p: p2, d, u, w, h }];
        e.dim = { a: p, b: p2, text: String(Math.round(pt.len)) };
        keep({ p: p2, d, u, size }, 'a');
        break;
      }
      case 'stutzen': {
        const l = Math.max(10, pt.l || 150), pb = vadd(p, vmul(d, l));
        const tilt = pin.mfl && Math.abs(vdot(d, pin.mfl.n)) < 0.999;
        if (tilt) { // schräger Stutzen: Wände vom Anschnitt auf der Wirtsfläche bis zum rechtwinkligen Ende
          const ft = footOf(pin, w, h, l), faces = [], edges = [], oo = [];
          for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; oo.push(vnorm(vsub(vmul(vadd(ft.ct[k], ft.ct[k2]), 0.5), pb))); }
          for (let k = 0; k < 4; k++) {
            const k2 = (k + 1) % 4, o = oo[k];
            faces.push({ pts: [ft.bc[k], ft.bc[k2], ft.ct[k2], ft.ct[k]], nrm: o });
            edges.push({ a: ft.bc[k], b: ft.ct[k], n1: o, n2: oo[(k + 3) % 4] }, { a: ft.bc[k], b: ft.bc[k2], n1: o, n2: o }, { a: ft.ct[k], b: ft.ct[k2], n1: d, n2: vmul(d, -1) });
          }
          e.shapes.push({ t: 'faces', faces, edges, n: d });
        } else rect([ring({ p, d, u }, w, h), ring({ p: pb, d, u }, w, h)]);
        e.frames = [{ p, d, u, w, h }, { p: pb, d, u, w, h }];
        e.dim = { a: p, b: pb, text: String(Math.round(l)) };
        if (pt.rev) { const ov = pt.rov ?? REV_OV; rect([ring({ p: pb, d, u }, w + 2 * ov, h + 2 * ov), ring({ p: vadd(pb, vmul(d, 4)), d, u }, w + 2 * ov, h + 2 * ov)]); e.rev = { p: pb, ov }; }
        const stehMode = pin.mfl && (pt.sn || pt.sf) && pin.mfl.n[2] > LID_COS && !!(KN_CTX && KN_CTX.stehfalz);
        if (pin.mfl && !stehMode) e.shapes.unshift(...stutzenFlange(pin, w, h, l));
        if (!pt.rev) keep({ p: pb, d, u, size }, 'a');
        break;
      }
      case 'elbow': {
        const s0 = vnorm(vcross(d, u));
        const inpl = Math.abs(vdot(tv, s0)) > 0.5 ? w : h;
        const Rc = (pt.Ri || 0) + inpl / 2;
        const w2 = pt.w2 || w, h2 = pt.h2 || h;
        // Innenradius konstant, Rücken (Außenseite) läuft gerade (Sehne) vom Eintritts- zum Austrittsaußenpunkt
        const inPl = Math.abs(vdot(tv, s0)) > 0.5, thR = (pt.angle || 90) * DEG, RiE = pt.Ri || 0;
        const A0 = inPl ? w : h, B0 = inPl ? w2 : h2, O0 = inPl ? h : w, O1 = inPl ? h2 : w2;
        const OR = outerRho(RiE, A0, B0, thR), rho = OR.rho;
        const inW = (f) => rho(f) - RiE, oth = (f) => O0 + (O1 - O0) * f;
        const wI = (t) => (inPl ? inW(t) : oth(t)), hI = (t) => (inPl ? oth(t) : inW(t));
        if (pt.gore > 0) {
          const G = goreWide(p, d, u, tv, RiE, A0, B0, thR, pt.gore, O0, O1, inPl);
          e.shapes.push({ t: 'rect', rings: G.rings, joints: true });
          e.frames = G.frames.map((f, i2) => { const ph = i2 === 0 ? 0 : i2 === G.frames.length - 1 ? 1 : (i2 - 0.5) / pt.gore; return { ...f, w: wI(ph), h: hI(ph) }; });
          keep({ p: G.end.p, d: G.end.d, u: G.end.u, size: { w: w2, h: h2 } }, 'a');
          break;
        }
        const nS = Math.max(4, Math.round((pt.angle || 90) / 12)), fl = Array.from({ length: nS + 1 }, (_, i2) => i2 / nS);
        OR.kinks.forEach((kf) => { if (kf > 0.02 && kf < 0.98) fl.push(kf); });
        fl.sort((x, y) => x - y);
        const kA = vnorm(vcross(d, tv)), cA = vadd(p, vmul(tv, Rc));
        const S = fl.map((f) => { const ph = f * thR; return { p: vadd(cA, vmul(vnorm(vrot(vmul(tv, -1), kA, ph)), Rc)), d: vnorm(vrot(d, kA, ph)), u: vnorm(vrot(u, kA, ph)), f }; });
        const tI = (i) => S[i].f;
        { const cc = vadd(p, vmul(tv, Rc)), inI2 = (t) => (Math.abs(vdot(tv, s0)) > 0.5 ? wI(t) : hI(t)); S.forEach((s, i) => { s.p = vadd(s.p, vmul(vnorm(vsub(s.p, cc)), (inI2(tI(i)) - inpl) / 2)); }); }
        rect(S.map((s, i) => ring(s, wI(tI(i)), hI(tI(i)))));
        e.frames = S.map((s, i) => ({ p: s.p, d: s.d, u: s.u, w: wI(tI(i)), h: hI(tI(i)) }));
        e.arc = { p, d, tv, R: Rc, th: (pt.angle || 90) * DEG };
        const last = S[S.length - 1];
        keep({ p: last.p, d: last.d, u: last.u, size: { w: w2, h: h2 } }, 'a');
        break;
      }
      case 'hose': { // Hosenstück: Stamm + zwei Äste (Querschnitt/Länge/Winkel je Ast), Ast a biegt nach tv, Ast b entgegengesetzt
        const s0 = vnorm(vcross(d, u)), inPl = Math.abs(vdot(tv, s0)) > 0.5, Wt = inPl ? w : h, p2 = vadd(p, vmul(d, pt.len)), kA = vnorm(vcross(d, tv));
        rect([ring({ p, d, u }, w, h), ring({ p: p2, d, u }, w, h)]);
        e.frames = [{ p, d, u, w, h }, { p: p2, d, u, w, h }];
        e.hose = {};
        [['a', 1], ['b', -1]].forEach(([k, sg]) => {
          const q = hoseBranch(pt, k), al = Math.min(80, Math.max(0, q.ang || 0)) * DEG, c = Math.cos(al), ext = inPl ? q.w : q.h;
          const p0 = vadd(p2, vmul(tv, sg * (Wt / 2 - ext / (2 * c)))), dk = vnorm(vrot(d, kA, sg * al)), uk = vnorm(vrot(u, kA, sg * al)), p1 = vadd(p0, vmul(dk, q.L));
          rect([ring({ p: p0, d, u }, inPl ? q.w / c : q.w, inPl ? q.h : q.h / c), ring({ p: p1, d: dk, u: uk }, q.w, q.h)]);
          keep({ p: p1, d: dk, u: uk, size: { w: q.w, h: q.h } }, k);
          e.hose[k] = { p0, p1, d: dk, u: uk, al };
        });
        e.dim = { a: p, b: p2, text: String(Math.round(pt.len)) };
        break;
      }
      case 'tee': {
        const p2 = vadd(p, vmul(d, pt.len));
        rect([ring({ p, d, u }, w, h), ring({ p: p2, d, u }, w, h)]);
        e.frames = [{ p, d, u, w, h }, { p: p2, d, u, w, h }];
        const pc = vadd(vadd(p, vmul(d, pt.bpos)), teeOff(pt, { d, u, size }, tv)), ub = branchUp(tv, u, d);
        const sT = vnorm(vcross(d, u)), hw = Math.abs(vdot(tv, u)) * h / 2 + Math.abs(vdot(tv, sT)) * w / 2;
        const pw = vadd(pc, vmul(tv, hw)), pb = vadd(pw, vmul(tv, pt.Lb));
        rect([ring({ p: pw, d: tv, u: ub }, pt.w2, pt.h2), ring({ p: pb, d: tv, u: ub }, pt.w2, pt.h2)]);
        e.dim = { a: p, b: p2, text: String(Math.round(pt.len)) };
        e.dim2 = { a: pw, b: pb, text: String(Math.round(pt.Lb)) };
        keep({ p: p2, d, u, size }, 'a');
        keep({ p: pb, d: tv, u: ub, size: { w: pt.w2, h: pt.h2 } }, 'b');
        break;
      }
      case 'reducer': {
        const s0 = vnorm(vcross(d, u));
        const p2 = vadd(vadd(vadd(p, vmul(d, pt.len)), vmul(s0, pt.ox || 0)), vmul(u, pt.oy || 0));
        rect([ring({ p, d, u }, w, h), ring({ p: p2, d, u }, pt.w2, pt.h2)]);
        e.frames = [{ p, d, u, w, h }, { p: p2, d, u, w: pt.w2, h: pt.h2 }];
        e.dim = { a: p, b: vadd(p, vmul(d, pt.len)), text: String(Math.round(pt.len)) };
        keep({ p: p2, d, u, size: { w: pt.w2, h: pt.h2 } }, 'a');
        break;
      }
      case 'torund': {
        const s0 = vnorm(vcross(d, u));
        const p2 = vadd(vadd(vadd(p, vmul(d, pt.len)), vmul(s0, pt.ox || 0)), vmul(u, pt.oy || 0)), ang = loftAngles(w, h);
        void ang;
        e.shapes.push({ t: 'tr', rect: { p, d, u, w, h }, round: { p: p2, d, u, r: pt.D2 / 2 } });
        e.frames = [{ p, d, u, w, h }, { p: p2, d, u, r: pt.D2 / 2 }];
        e.dim = { a: p, b: vadd(p, vmul(d, pt.len)), text: String(Math.round(pt.len)) };
        keep({ p: p2, d, u, size: { D: pt.D2 } }, 'a');
        break;
      }
      case 'cap': {
        e.shapes.push({ t: 'disc', f: { p, d, u, w, h }, holes: capHoles(pt), rect: true });
        e.frames = [{ p, d, u, w, h }];
        // Jeder Ausschnitt ist ein Anschluss: dort kann ein Kanal / Rohr angeschlossen werden (Lage wie im Ausschnitt gezeichnet)
        { const a1 = u, a2 = vcross(d, u);
          for (const hh of capHoles(pt)) keep({ p: vadd(vadd(p, vmul(a2, hh.x || 0)), vmul(a1, hh.y || 0)), d, u, size: hh.k === 'o' ? { D: hh.w } : { w: hh.w, h: hh.h } }, 'h' + hh.id); }
        break;
      }
      case 'kantung': { // Kantung: umlaufende Abkantung am Kanalende, je Seite Breite / Richtung / Winkel
        const sv = vnorm(vcross(d, u)), ks = kantungSides(pt), faces = [], edges = [];
        const C = (a, b) => vadd(vadd(p, vmul(sv, (a * w) / 2)), vmul(u, (b * h) / 2));
        const sideDef = [[C(-1, 1), C(1, 1), u], [C(-1, -1), C(1, -1), vmul(u, -1)], [C(1, -1), C(1, 1), sv], [C(-1, -1), C(-1, 1), vmul(sv, -1)]];
        e.kant = [];
        sideDef.forEach(([A, B, n], k) => {
          const { b, dir, ang } = ks[k]; if (b <= 0) return;
          const th = (ang * Math.PI) / 180, sg = dir === 'in' ? -1 : 1, f = vadd(vmul(d, -Math.cos(th)), vmul(n, sg * Math.sin(th)));
          const A2 = vadd(A, vmul(f, b)), B2 = vadd(B, vmul(f, b));
          const nr = vnorm(vcross(vsub(B, A), f));
          faces.push({ pts: [A, B, B2, A2], nrm: nr }, { pts: [A, A2, B2, B], nrm: vmul(nr, -1) });
          for (const [a1, b1] of [[A, B], [A2, B2], [A, A2], [B, B2]]) edges.push({ a: a1, b: b1, n1: nr, n2: vmul(nr, -1) });
          e.kant.push({ k, b, dir, ang, n, mid: vmul(vadd(A2, B2), 0.5), f });
        });
        e.shapes.push({ t: 'faces', faces, edges, n: d, noHid: true });
        e.frames = [{ p, d, u, w, h }];
        break;
      }
      default: break;
    }
    e.round = false;
  }
  // Beschriftungspunkt: Mitte des Teils
  const fr = e.frames || [];
  if (fr.length) e.mid = fr[Math.floor((fr.length - 1) / 2)].p, e.mid2 = fr[Math.ceil((fr.length - 1) / 2)].p;
  if (e.mid) e.mid = vmul(vadd(e.mid, e.mid2), 0.5);
  return e;
}

// Nahtlinie (3D-Linienzug) entlang des Teils
// 12 Uhr = oben (Welt-Z), 6 Uhr = unten; bei senkrechten Rohren gilt die Zeichenlage des Teils. Rückgabe: Winkelversatz gegenüber u
export function clockOff(f) {
  const z = [0, 0, 1], dz = vdot(z, f.d);
  if (Math.abs(dz) > 0.9) return 0;
  const up0 = vnorm(vsub(z, vmul(f.d, dz))), right = vcross(f.d, f.u);
  return Math.atan2(vdot(up0, right), vdot(up0, f.u));
}
// Nahtlagen eines runden Bauteils (Uhrzeit-Winkel): erste in seam, weitere in seamMore
export const seamsOf = (pt) => (pt.seam != null ? [pt.seam, ...(pt.seamMore || [])] : []);
export const seamsText = (iso, pt) => seamsOf(pt).map((g) => seamText(iso, g)).join(', ');
export function seamLines(iso, entry) {
  if (!entry.frames || !entry.round || ['cap', 'torect', 'torund'].includes(entry.part.type)) return [];
  return seamsOf(entry.part).map((ang) => {
    const a = clockOff(entry.frames[0]) - ang * DEG;
    return entry.frames.map((f) => {
      const right = vcross(f.d, f.u), dir = vadd(vmul(f.u, Math.cos(a)), vmul(right, Math.sin(a)));
      return vadd(f.p, vmul(dir, f.r + 0.5));
    });
  });
}
export const seamLine = (iso, entry) => seamLines(iso, entry)[0] || null;

const cutTxt = (iso, pt) => {
  const c = pt.cuts || [];
  if (!c.length) return '';
  return '; Teilungen: ' + c.map((x) => (x.k === 'q' ? `quer bei ${Math.round(x.pos)}` : `längs ${seamText(iso, x.ang)}`)).join(', ');
};
// Teilungslinien der Kappen (3D-Linienzüge): quer = Ring bei pos, längs = Linie bei Winkel
export function cutLines(iso, e) {
  const pt = e.part;
  if (!e.frames || !pt.cuts?.length || !isKappe(pt)) return [];
  const f0 = e.frames[0], d = f0.d, u = f0.u, R = f0.r + 0.8, right = vcross(d, u);
  return pt.cuts.map((c) => {
    if (c.k === 'q') {
      const pts = [];
      for (let k = 0; k <= 48; k++) { const a = (k / 48) * Math.PI * 2; pts.push(vadd(vadd(f0.p, vmul(d, c.pos)), vmul(vadd(vmul(u, Math.cos(a)), vmul(right, Math.sin(a))), R))); }
      return { k: 'q', pts, id: c.id };
    }
    const a = clockOff(f0) - (c.ang * Math.PI) / 180, dir = vadd(vmul(u, Math.cos(a)), vmul(right, Math.sin(a)));
    return { k: 'l', dir, pts: [vadd(f0.p, vmul(dir, R)), vadd(vadd(f0.p, vmul(d, pt.len)), vmul(dir, R))], id: c.id };
  });
}

// Lage des Abzweigs (eckig) quer zum Abzweig: Mitte, oben/unten bündig oder freier Versatz ab Mitte
function teeOff(pt, pin, tv) {
  if (pin.size.D != null) return [0, 0, 0];
  const sT = vnorm(vcross(pin.d, pin.u)), ovU = Math.abs(vdot(tv, pin.u)) <= 0.9, ov = ovU ? pin.u : sT;
  const M = ovU ? pin.size.h : pin.size.w, B = ovU ? pt.h2 : pt.w2, bl = pt.bl || 'm';
  const off = bl === 'o' ? (M - B) / 2 : bl === 'u' ? -(M - B) / 2 : bl === 'f' ? (pt.bz || 0) : 0;
  return vmul(ov, off);
}
const teeHw = (pin, tv) => Math.abs(vdot(tv, pin.u)) * pin.size.h / 2 + Math.abs(vdot(tv, vnorm(vcross(pin.d, pin.u)))) * pin.size.w / 2;
// Anfasspunkte zum direkten Bearbeiten in der Zeichnung
export function handlesOf(iso, e) {
  const pt = e.part, fr = e.frames || [], last = fr[fr.length - 1];
  const out = [];
  const d = e.pin.d;
  const tv = turnVec(d, turnOptions(d).includes(pt.turn) ? pt.turn : turnOptions(d)[0]);
  switch (pt.type) {
    case 'straight': case 'flat': case 'reducer': case 'flcap': case 'torect': case 'torund': out.push({ key: 'len', p: last.p, axis: d, val: pt.len, min: 1 }); break;
    case 'tank': break;
    case 'stutzen': out.push({ key: 'l', p: last.p, axis: d, val: pt.l, min: 10 }); break;
    case 'hose':
      out.push({ key: 'len', p: last.p, axis: d, val: pt.len, min: 1 });
      for (const k of ['a', 'b']) if (e.ports[k]) out.push({ key: k === 'a' ? 'la' : 'lb', p: e.ports[k].p, axis: e.ports[k].d, val: k === 'a' ? pt.la : pt.lb, min: 1 });
      break;
    case 'kappe': if (bauartOf(pt) === 'FK') { out.push({ key: 'len', p: last.p, axis: d, val: pt.len, min: 1 }); break; }
    // eslint-disable-next-line no-fallthrough
    case 'armcap': {
      out.push({ key: 'len', p: last.p, axis: d, val: pt.len, min: 1 });
      out.push({ key: 'hn', p: vadd(vadd(e.pin.p, vmul(d, pt.len / 2)), vmul(tv, pt.hn)), axis: tv, val: pt.hn, min: 1 });
      break;
    }
    case 'tee': {
      out.push({ key: 'len', p: last.p, axis: d, val: pt.len, min: 1 });
      out.push({ key: 'bpos', p: vadd(e.pin.p, vmul(d, pt.bpos)), axis: d, val: pt.bpos, min: 0, max: pt.len });
      out.push({ key: 'Lb', p: vadd(vadd(vadd(e.pin.p, vmul(d, pt.bpos)), teeOff(pt, e.pin, tv)), vmul(tv, pt.Lb + (e.round ? 0 : teeHw(e.pin, tv)))), axis: tv, val: pt.Lb, min: 1 });
      break;
    }
    default: break;
  }
  return out;
}

// Maßtext je Teil (für Liste und PDF)
export function partDims(iso, e) {
  const ft = finText(e), base = partDims0(iso, e);
  return ft ? `${base} · ${ft}` : base;
}
// Versatz: gespeichert wird der Achsversatz (ox/oy); angezeigt/eingegeben wird der Abstand der Außenkanten (Eintritt bis Austritt) auf der Seite, von der weg der Versatz läuft (z.B. Unterkante bei Versatz nach oben).
const offSizes = (pt, pin, ax) => {
  const z = pin.size, e = z.D != null ? z.D : ax === 'ox' ? z.w : z.h;
  const x = pt.type === 'torund' || (pt.type === 'reducer' && z.D != null) ? pt.D2 : ax === 'ox' ? pt.w2 : pt.h2;
  return [e, x == null ? e : x];
};
// Bezugskante des Versatzes je Achse: 'n' = Kanten auf der −Seite, 'p' = Kanten auf der +Seite, 'm' = Mitte. Ohne Angabe (alte Projekte): die Kante, von der weg der Versatz läuft.
export const offRef = (pt, ax) => pt[ax + 'r'] || ((pt[ax] || 0) < 0 ? 'p' : 'n');
// Angezeigter Versatz = Abstand Bezugskante Eintritt → gleiche Bezugskante Austritt (vorzeichenbehaftet, + = zur +Seite)
export const offShow = (pt, pin, ax, r = offRef(pt, ax)) => { const a = pt[ax] || 0; const [e, x] = offSizes(pt, pin, ax); return r === 'm' ? a : r === 'n' ? a - (x - e) / 2 : a + (x - e) / 2; };
export const offSet = (pt, pin, ax, v, r = offRef(pt, ax)) => { const [e, x] = offSizes(pt, pin, ax); return r === 'm' ? v : r === 'n' ? v + (x - e) / 2 : v - (x - e) / 2; };
export const kantungLabels = (pin) => { const sv = vnorm(vcross(pin.d, pin.u)); return [pin.u, vmul(pin.u, -1), sv, vmul(sv, -1)].map(dirLabel); };
export const kantungText = (pt, sepr = '; ') => { const ks = kantungSides(pt), f = (q) => `${Math.round(q.b * 10) / 10} mm ${q.dir === 'in' ? 'innen' : 'außen'} ${Math.round(q.ang * 10) / 10}°`; return ks.every((q) => q.b === ks[0].b && q.dir === ks[0].dir && q.ang === ks[0].ang) ? f(ks[0]) : ks.map((q, i) => `Seite ${i + 1}: ${f(q)}`).join(sepr); };
function partDims0(iso, e) {
  const pt = e.part, sz = e.pin.size;
  const m = (x) => Math.round(x);
  const ov = (ax) => (pt[ax] ? m(offShow(pt, e.pin, ax)) : 0);
  const S = e.round ? `Ø${m(sz.D)}` : `${m(sz.w)}×${m(sz.h)}`;
  if (e.round) {
    switch (pt.type) {
      case 'straight': return `${S}, L ${m(pt.len)}`;
      case 'elbow': { const S1 = S + (pt.D2 ? ` > Ø${m(pt.D2)}` : ''); return `${S1}, ${m(pt.angle)}°, ${pt.gore > 0 ? `eckig mit ${pt.gore} Außenecken, ` : ''}R ${m(pt.R)} (Achse)`; }
      case 'tee': return `Haupt ${S} L ${m(pt.len)}; Abzweig Ø${m(pt.Db)}, L ${m(pt.Lb)} ab Achse, bei ${m(pt.bpos)}${(pt.bang ?? 90) !== 90 ? `, Winkel ${m(pt.bang)}° zum Hauptrohr` : ''}`;
      case 'reducer': return `${S} > Ø${m(pt.D2)}, L ${m(pt.len)}${pt.ecc ? (pt.ox != null || pt.oy != null ? `, exzentrisch, Versatz ${ov('ox')}/${ov('oy')}` : ', exzentrisch') : ''}`;
      case 'torect': return `${S} > ${m(pt.w2)}×${m(pt.h2)}, L ${m(pt.len)}${pt.ox || pt.oy ? `, Versatz ${ov('ox')}/${ov('oy')}` : ''}`;
      case 'flat': return `${S}, Abflachung L ${m(pt.len)}, Tiefe ${m(pt.ft)}`;
      case 'cap': return `${S}${(() => { const hs = capHoles(pt); return hs.length ? '; ' + hs.map((x, i) => `A${i + 1} ${x.k === 'o' ? `Ø${m(x.w)}` : `${m(x.w)}×${m(x.h)}`} (x ${m(x.x)}, y ${m(x.y)})`).join(', ') : ''; })()}`;
      case 'armcap': return `Ø${m(pt.Dc)}, Länge ${m(pt.len)}, Tiefe ${m(pt.hn)}${cutTxt(iso, pt)}`;
      case 'flcap': return `Ø${m(pt.Dc)}, Länge ${m(pt.len)}${cutTxt(iso, pt)}`;
      case 'kappe': return `${BAUART[bauartOf(pt)]} (${bauartOf(pt)}), Teilung ${pt.teil || 'A'}, ${bauartOf(pt) === 'KK' ? 'Breite' : 'Ø'} ${m(pt.Dc)}, Länge ${m(pt.len)}${bauartOf(pt) === 'FK' ? '' : `, Tiefe ${m(pt.hn)}`}${pt.aus ? `, Ausladung ${m(pt.aus)}` : ''}${(pt.menge || 1) > 1 ? `, ${pt.menge} Stk` : ''}${cutTxt(iso, pt)}`;
      case 'stutzen': if (pt.w != null && pt.D == null) return `${m(pt.w)}×${m(pt.h)}, Länge ${m(pt.l)} (ab Bauteil${pt.rev ? `, Deckel abnehmbar ${m(pt.w + 2 * (pt.rov ?? REV_OV))}×${m(pt.h + 2 * (pt.rov ?? REV_OV))}` : ', Abkantung 30'}${pt.sn || pt.sf ? ', Teilung Anschlussblech' : ''})`; return `Ø${m(pt.D)}, Länge ${m(pt.l)} (ab ${pt.on ? 'Bauteil' : 'Behälter'})`;
      case 'tank': return `Behälter Ø${m(pt.Dc)} (gesamt Ø${m(tankDims(pt).Dt)}), Mantel ${m(pt.len)}, Köpfe ${(pt.heads || []).map((h) => KOPF[h.form]).join(' / ')}`;
      default: return S;
    }
  }
  switch (pt.type) {
    case 'straight': return `${S}, L ${m(pt.len)}`;
    case 'elbow': { const S1 = S + (pt.w2 || pt.h2 ? ` > ${m(pt.w2 || sz.w)}×${m(pt.h2 || sz.h)}` : ''); return pt.gore > 0 ? `${S1}, ${m(pt.angle)}°, eckig mit ${pt.gore} Außenecken, Ri ${m(pt.Ri)}` : `${S1}, ${m(pt.angle)}°, Ri ${m(pt.Ri)}`; }
    case 'tee': return `Haupt ${S} L ${m(pt.len)}; Abzweig ${m(pt.w2)}×${m(pt.h2)}, L ${m(pt.Lb)} ab Kanal, bei ${m(pt.bpos)}`;
    case 'stutzen': return `${S}, Länge ${m(pt.l)}${pt.rev ? `, Deckel abnehmbar ${m(pt.w + 2 * (pt.rov ?? REV_OV))}×${m(pt.h + 2 * (pt.rov ?? REV_OV))}` : ''}`;
    case 'hose': return `Stamm ${S} L ${m(pt.len)}; Ast 1 ${m(pt.wa)}×${m(pt.ha)}, L ${m(pt.la)}, ${m(pt.aa)}°; Ast 2 ${m(pt.wb)}×${m(pt.hb)}, L ${m(pt.lb)}, ${m(pt.ab)}°`;
    case 'torund': return `${S} > Ø${m(pt.D2)}, L ${m(pt.len)}${pt.ox || pt.oy ? `, Versatz ${ov('ox')}/${ov('oy')}` : ''}`;
    case 'reducer': return `${S} > ${m(pt.w2)}×${m(pt.h2)}, L ${m(pt.len)}${pt.ox || pt.oy ? `, Versatz ${ov('ox')}/${ov('oy')}` : ''}`;
    case 'kantung': return `${S}, Kantung ${kantungText(pt)}`;
    case 'cap': return `${S}${(() => { const hs = capHoles(pt); return hs.length ? '; ' + hs.map((x, i) => `A${i + 1} ${x.k === 'o' ? `Ø${m(x.w)}` : `${m(x.w)}×${m(x.h)}`} (x ${m(x.x)}, y ${m(x.y)})`).join(', ') : ''; })()}`;
    default: return S;
  }
}

// Teil samt allem was daran hängt entfernen
export function removePortChildren(iso, key) {
  const gone = new Set(iso.parts.filter((p) => p.from === key).map((p) => p.id));
  let grew = gone.size > 0;
  while (grew) { grew = false; for (const p of iso.parts) if (!gone.has(p.id) && gone.has(p.from.split(':')[0])) { gone.add(p.id); grew = true; } }
  return iso.parts.filter((p) => !gone.has(p.id));
}
export function removePart(iso, id) {
  const gone = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of iso.parts) if (!gone.has(p.id) && gone.has(p.from.split(':')[0])) { gone.add(p.id); grew = true; }
  }
  return iso.parts.filter((p) => !gone.has(p.id));
}

// ---------- Kanalaufbau (einmalig, gilt für alle eckigen Isometrien) ----------
export const CORNER_TYPES = {
  'h-aussen': 'Deckel/Boden kantet außen über die Seite',
  'h-innen': 'Deckel/Boden kantet innen hoch, Seite außen verschraubt',
  's-aussen': 'Seite kantet außen über Deckel/Boden',
  's-innen': 'Seite kantet innen unter Deckel/Boden',
  stumpf: 'Stumpf / ohne Überlappung',
};
export const CORNER_NAMES = ['oben rechts', 'oben links', 'unten links', 'unten rechts'];
export const defaultKanal = () => ({ corners: [0, 1, 2, 3].map(() => ({ t: 'h-aussen', ov: 20 })), stehfalz: false, stehH: 20, diag: false, wetter: false });
export const kanalOf = (site) => site?.kanal || defaultKanal();
// Zuschnittbreiten der vier Bleche (Nennmaß + Überlappungen)
export function zuschnitt(size, kn) {
  const c = kn.corners, ov = (k, h) => (c[k].t !== 'stumpf' && (c[k].t[0] === 'h') === h ? c[k].ov || 0 : 0);
  return {
    Deckel: size.w + ov(0, true) + ov(1, true),
    Boden: size.w + ov(2, true) + ov(3, true),
    'Seite rechts': size.h + ov(0, false) + ov(3, false),
    'Seite links': size.h + ov(1, false) + ov(2, false),
  };
}
export const CORNER_SHORT = { 'h-aussen': 'D/B außen über Seite', 'h-innen': 'D/B innen hoch', 's-aussen': 'Seite außen über D/B', 's-innen': 'Seite innen unter D/B', stumpf: 'stumpf' };
export const kanalText = (kn) => kn.corners.map((c, k) => `${CORNER_NAMES[k]}: ${CORNER_SHORT[c.t]}${c.t === 'stumpf' ? '' : ' ' + c.ov + ' mm'}`).join(' · ');
export const ringC = (r) => r.corners || (() => {
  const hw = r.w / 2, hh = r.h / 2;
  return [vadd(vadd(r.p, vmul(r.s, hw)), vmul(r.u, hh)), vadd(vadd(r.p, vmul(r.s, -hw)), vmul(r.u, hh)), vadd(vadd(r.p, vmul(r.s, -hw)), vmul(r.u, -hh)), vadd(vadd(r.p, vmul(r.s, hw)), vmul(r.u, -hh))];
})();
const lerp3 = (a, b, t) => vadd(a, vmul(vsub(b, a), t));
// Markierungen auf den Kanalflächen: Überlappung/Kantung, Stehfalz (nur liegend, Deckel), Diagonalen
export function faceMarks(rings, kn, type) {
  const out = [];
  if (!kn) return out;
  const cs = rings.map(ringC), straightish = type === 'straight' || type === 'reducer' || type === 'tee';
  for (let i = 0; i + 1 < rings.length; i++) {
    const A = cs[i], B = cs[i + 1], mid = vmul(vadd(rings[i].p, rings[i + 1].p), 0.5);
    const nrmOf = (f) => { const fc = vmul(vadd(vadd(A[f], A[(f + 1) % 4]), vadd(B[f], B[(f + 1) % 4])), 0.25); return vnorm(vsub(fc, mid)); };
    for (let k = 0; k < 4; k++) {
      const c = kn.corners[k];
      if (!c || c.t === 'stumpf' || !(c.ov > 0)) continue;
      const hor = k < 2 ? 0 : 2, side = k === 0 || k === 3 ? 3 : 1;
      const f = c.t[0] === 'h' ? side : hor, o = k === f ? (f + 1) % 4 : f;
      const ta = Math.min(0.9, c.ov / Math.max(1, vlen(vsub(A[o], A[k])))), tb = Math.min(0.9, c.ov / Math.max(1, vlen(vsub(B[o], B[k]))));
      out.push({ i, a: lerp3(A[k], A[o], ta), b: lerp3(B[k], B[o], tb), nrm: nrmOf(f), kind: c.t.endsWith('aussen') ? 'ov-aussen' : 'ov-innen' });
    }
    if (!straightish) continue;
    for (let f = 0; f < 4; f++) {
      const nrm = nrmOf(f);
      if (kn.diag) { out.push({ i, a: A[f], b: B[(f + 1) % 4], nrm, kind: 'diag' }); out.push({ i, a: A[(f + 1) % 4], b: B[f], nrm, kind: 'diag' }); }
    }
  }
  return out;
}

// Stehfalz: an jedem eckigen Kanalende (auch Übergang eckig/rund auf der eckigen Seite, alle drei Enden eines T-Stücks) wird der Deckel hochgekantet.
// An Verbindungen zweier Teile ergibt das beidseitig eine Kantung, darüber kommt die Steckschiene. Nicht bei Enddeckeln, nur wenn der Deckel oben liegt.
function upEdge(ring) {
  const cs = ringC(ring);
  for (let f = 0; f < 4; f++) {
    const nrm = vnorm(vsub(vmul(vadd(cs[f], cs[(f + 1) % 4]), 0.5), ring.p));
    if (nrm[2] > LID_COS) return { c0: cs[f], c1: cs[(f + 1) % 4], nrm }; // Stehfalz nur bei Deckel mit max. ±10° Neigung
  }
  return null;
}
export function stehFlanges(lay, kn) {
  const out = [];
  for (const e of lay.entries) if (e.sfGeom) out.push(...e.sfGeom);
  if (!kn?.stehfalz) return out;
  const H = kn.stehH || 20;
  const mk = (part, group, p, d, u, size, inward) => {
    const ring = { p, d, u, s: vnorm(vcross(d, u)), w: size.w, h: size.h };
    const ue = upEdge(ring);
    if (ue) out.push({ part, group, ...ue, H, in: inward });
  };
  for (const e of lay.entries) {
    const pt = e.part;
    if (pt.type === 'cap' || pt.type === 'kantung') continue;
    const sKeys = e.pin.key === 'start' || e.pin.key === 'startb' ? ['start', 'startb'] : [e.pin.key];
    const kLidHere = lay.entries.some((x) => x.part.type === 'kantung' && sKeys.includes(x.part.from) && (x.kant || []).some((q) => q.n[2] > LID_COS && q.b > 0));
    if (e.pin.size.w != null && !pt.on && !kLidHere) mk(pt.id, e.pin.key === 'start' || e.pin.key === 'startb' ? 'S0' : e.pin.key, e.pin.p, e.pin.d, e.pin.u, e.pin.size, e.pin.d);
    if (pt.type === 'tee' && pt.bl === 'o' && e.ports.b && e.pin.size.w != null) {
      // Abzweig oben bündig: Deckel von Haupt- und Abzweigteil stoßen aneinander -> Stehfalz an der Berührungslinie
      const bp = e.ports.b, pw = vsub(bp.p, vmul(bp.d, pt.Lb)), ue = upEdge({ p: pw, d: bp.d, u: bp.u, s: vnorm(vcross(bp.d, bp.u)), w: pt.w2, h: pt.h2 });
      if (ue) { out.push({ part: pt.id, group: pt.id + ':J', ...ue, H, in: vmul(bp.d, -1) }); out.push({ part: pt.id, group: pt.id + ':J', ...ue, H, in: bp.d }); }
    }
    for (const [k, port] of Object.entries(e.ports)) {
      if (port.size.w == null) continue;
      const key = pt.id + ':' + k, child = lay.entries.find((x) => x.part.from === key);
      if (child && (child.part.type === 'cap' || (child.part.type === 'kantung' && (child.kant || []).some((q) => q.n[2] > LID_COS && q.b > 0)))) continue; // Kantung an der Deckelseite ersetzt den Stehfalz
      mk(pt.id, key, port.p, port.d, port.u, port.size, vmul(port.d, -1));
    }
  }
  return out;
}
// Verbindungen (zwei Kantungen + Steckschiene) bzw. freie Enden (eine Kantung)
export function stehGroups(lay, kn) {
  const g = new Map();
  for (const f of stehFlanges(lay, kn)) { if (!g.has(f.group)) g.set(f.group, []); g.get(f.group).push(f); }
  return [...g.values()];
}

export const stehPlates = (lay, kn) => stehGroups(lay, kn).filter((g) => !g[0].detail).map((g) => { // Aufkantungen am Stutzen (detail) nur auf den Einzelblättern
  const f = g[0], joint = g.length > 1;
  return { part: f.part, over: f.over, ref: f.ref, c0: f.c0, c1: f.c1, nrm: f.nrm, d: f.in, H: f.H, t: joint ? 3 : 0.8, off: joint ? 0 : 0.8 };
});

// Maßlinien/-texte für das Einzelblatt: alle Maße des Teils, in 3D definiert (werden im Zeichenwinkel mitprojiziert und vom Bauteil abgesetzt)

// Mantelfläche eines Teils in mm² (Außenfläche für die Dämmung, ohne Verschnitt; Stirnscheiben/Enddeckel zählen nicht mit)
export function partArea(e) {
  const pt = e.part, sz = e.pin.size, ex = e.ports?.a?.size || sz;
  const per = (z) => (z.D != null ? Math.PI * z.D : 2 * (z.w + z.h));
  const avg = (per(sz) + per(ex)) / 2;
  switch (pt.type) {
    case 'straight': return per(sz) * (pt.len || 0);
    case 'reducer': case 'torect': case 'torund': case 'flat': return avg * (pt.len || 0);
    case 'elbow': {
      const th = ((pt.angle || 90) * Math.PI) / 180;
      let Rc = pt.R || sz.D || 0;
      if (sz.D == null) {
        const opts = turnOptions(e.pin.d), tv = turnVec(e.pin.d, opts.includes(pt.turn) ? pt.turn : opts[0]);
        const inpl = Math.abs(vdot(tv, vnorm(vcross(e.pin.d, e.pin.u)))) > 0.5 ? sz.w : sz.h;
        Rc = (pt.Ri || 0) + inpl / 2;
      }
      return avg * Rc * th;
    }
    case 'tee': {
      if (sz.D != null) return per(sz) * pt.len + Math.PI * pt.Db * Math.max(0, pt.Lb - pt.Db / 2) - (Math.PI * pt.Db * pt.Db) / 4;
      return per(sz) * pt.len + 2 * (pt.w2 + pt.h2) * (pt.Lb || 0) - pt.w2 * pt.h2;
    }
    case 'armcap': case 'flcap': case 'kappe': return Math.PI * (pt.Dc || 0) * (pt.len || 0);
    case 'tank': return Math.PI * tankDims(pt).Dt * (pt.len || 0);
    case 'hose': return per(sz) * (pt.len || 0) + 2 * ((pt.wa || 0) + (pt.ha || 0)) * (pt.la || 0) + 2 * ((pt.wb || 0) + (pt.hb || 0)) * (pt.lb || 0);
    case 'stutzen': return pt.w != null && pt.D == null ? 2 * ((pt.w || 0) + (pt.h || 0)) * (pt.l || 0) : Math.PI * (pt.D || 0) * (pt.l || 0);
    default: return 0;
  }
}
export const isoArea = (iso) => { try { return layoutIso(iso).entries.reduce((a, e) => a + partArea(e), 0); } catch { return 0; } };

// Kollisionsprüfung: Bauteile, die sich über die Anschlussstelle hinaus durchdringen (Rohrachsen mit Radius)
const segDist = (p1, q1, p2, q2) => {
  const d1 = vsub(q1, p1), d2 = vsub(q2, p2), r = vsub(p1, p2), a = vdot(d1, d1), e2 = vdot(d2, d2), f = vdot(d2, r);
  let s, t;
  if (a < 1e-9 && e2 < 1e-9) return Math.hypot(...r);
  if (a < 1e-9) { s = 0; t = Math.max(0, Math.min(1, f / e2)); } else {
    const c = vdot(d1, r);
    if (e2 < 1e-9) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else {
      const b = vdot(d1, d2), den = a * e2 - b * b;
      s = den > 1e-9 ? Math.max(0, Math.min(1, (b * f - c * e2) / den)) : 0;
      t = (b * s + f) / e2;
      if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c) / a)); }
    }
  }
  const c1 = vadd(p1, vmul(d1, s)), c2 = vadd(p2, vmul(d2, t));
  return Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]);
};
// Quader eines Segments zwischen zwei eckigen Frames: Mitte, Achsen, Halbmaße
function segBox(f0, f1) {
  const dv = vsub(f1.p, f0.p), len = Math.hypot(...dv);
  if (len < 1e-6) return null;
  const X = vmul(dv, 1 / len), u0 = f0.u || [0, 0, 1], Y0 = vsub(u0, vmul(X, vdot(u0, X)));
  if (Math.hypot(...Y0) < 1e-6) return null;
  const Y = vnorm(Y0), Z = vnorm(vcross(X, Y));
  return { c: vadd(f0.p, vmul(dv, 0.5)), ax: [X, Y, Z], hs: [len / 2, ((f0.h + f1.h) / 4), ((f0.w + f1.w) / 4)] };
}
// Trennachsen-Test: Eindringtiefe > tol  =>  Überlappung
function boxOverlap(A, B, tol = 1) {
  const t = vsub(B.c, A.c), axes = [...A.ax, ...B.ax];
  for (const a of A.ax) for (const b of B.ax) { const c = vcross(a, b); if (Math.hypot(...c) > 1e-6) axes.push(vnorm(c)); }
  let minPen = Infinity;
  for (const L of axes) {
    const ra = A.hs.reduce((s, h, i) => s + h * Math.abs(vdot(A.ax[i], L)), 0), rb = B.hs.reduce((s, h, i) => s + h * Math.abs(vdot(B.ax[i], L)), 0);
    const pen = ra + rb - Math.abs(vdot(t, L));
    if (pen <= tol) return false;
    minPen = Math.min(minPen, pen);
  }
  return true;
}

// Alte Näherung (Mittellinie + Radius, Quader je Segment). Wird nicht mehr verwendet, bleibt für Vergleichstests (tests/collision.test.mjs).
export function findCollisionsLegacy(iso, entries) {
  const sk = entries.map((e) => {
    const fr = e.frames || [];
    if (fr.length < 2) return null;
    let rad = fr.map((f) => (f.r != null ? f.r : Math.min(f.w || 0, f.h || 0) / 2));
    let fr2 = fr;
    if (e.part.type === 'flat' && e.flatN && e.flatH != null && rad[0] > 0) { // Abflachung: dünner an der abgeflachten Seite
      const tt = Math.max(0, rad[0] - e.flatH);
      fr2 = fr.map((f) => ({ ...f, p: vsub(f.p, vmul(e.flatN, tt / 2)) }));
      rad = rad.map((r0) => r0 - tt / 2);
    }
    return { e, fr: fr2, rad };
  });
  const parentId = (e) => String(e.part.from || '').split(':')[0];
  // Abstand im Anschlussbaum: nahe Nachbarn (bis 3 Schritte) berühren sich konstruktionsbedingt und werden nicht gemeldet
  const byId = new Map(entries.map((x) => [x.part.id, x]));
  const chain = (e) => { const c = []; let cur = e; while (cur && c.length < 200) { c.push(cur.part.id); cur = byId.get(parentId(cur)); } c.push('WURZEL'); return c; };
  const near = (a, b) => { const ca = chain(a), cb = chain(b); for (let i = 0; i < ca.length; i++) { const k = cb.indexOf(ca[i]); if (k >= 0) return i + k <= 3; } return false; };
  const adj = (a, b) => near(a, b);
  const gadj = () => false;
  const out = [];
  for (let i = 0; i < sk.length; i++) for (let j = i + 1; j < sk.length; j++) {
    const A = sk[i], B = sk[j];
    if (!A || !B || A.e.dup && B.e.dup || A.e.attach || B.e.attach) continue;
    if (adj(A.e, B.e) || gadj(A.e, B.e)) continue;
    let hit = false;
    for (let a = 0; a < A.fr.length - 1 && !hit; a++) for (let b = 0; b < B.fr.length - 1 && !hit; b++) {
      const lim = Math.max(A.rad[a], A.rad[a + 1]) + Math.max(B.rad[b], B.rad[b + 1]); // Überlappung ab 0 mm
      const rectA = A.fr[a].w != null && A.fr[a + 1].w != null && A.e.part.type !== 'flat', rectB = B.fr[b].w != null && B.fr[b + 1].w != null && B.e.part.type !== 'flat';
      if (rectA && rectB) { // eckig gegen eckig: echte Quader statt Rohr-Näherung
        const bx = segBox(A.fr[a], A.fr[a + 1]), by = segBox(B.fr[b], B.fr[b + 1]);
        if (bx && by && boxOverlap(bx, by)) hit = true;
        continue;
      }
      if (lim > 0 && segDist(A.fr[a].p, A.fr[a + 1].p, B.fr[b].p, B.fr[b + 1].p) < lim) hit = true;
    }
    if (hit) out.push([A.e, B.e]);
  }
  for (const [a, b] of out) { (a.collide = a.collide || []).push(b.no); (b.collide = b.collide || []).push(a.no); }
  return out.map(([a, b]) => ({ a: a.part.id, b: b.part.id, na: a.no, nb: b.no }));
}

// Kollisionsprüfung: exakte Körperprüfung, siehe collide.js. Unmittelbar verbundene Teile berühren sich konstruktionsbedingt und werden nicht gemeldet.
function findCollisions(iso, entries) {
  const out = findCollisionsExact(iso, entries);
  for (const { A, B } of out) { (A.collide = A.collide || []).push(B.no); (B.collide = B.collide || []).push(A.no); }
  return out.map(({ A, B }) => ({ a: A.part.id, b: B.part.id, na: A.no, nb: B.no }));
}

function makeDims(e, pt, pin, tv) {
  const { p, d, u, size } = pin, rn = Math.round, dims = [], notes = [];
  const rd = e.round;
  const sOf = (dd, uu) => vnorm(vcross(dd, uu));
  const halfOf = (dd, uu, sz) => (c) => (sz.D ? sz.D / 2 : Math.abs(vdot(c, uu)) * sz.h / 2 + Math.abs(vdot(c, sOf(dd, uu))) * sz.w / 2);
  const dm = (a, b, text, o = {}) => dims.push({ a, b, text: String(text), perp: o.perp || [], half: o.half || null, lvl: o.lvl || 1, kind: o.kind, edge: o.edge || null, group: o.group || null });
  const dtxt = (pp, sz, dd) => {
    if (notes.some((n) => Math.hypot(n.p[0] - pp[0], n.p[1] - pp[1], n.p[2] - pp[2]) < 1 && String(n.text).startsWith('Ø'))) return;
    const o = e.mid ? vsub(pp, e.mid) : [0, 0, 0], l = Math.hypot(o[0], o[1], o[2]);
    notes.push({ p: pp, text: `Ø${rn(sz.D)}`, out: l > 1e-6 ? vmul(o, 1 / l) : dd, half: 0 });
  };
  const sd = (pp, uu, dd, sz, grp) => {
    const s = sOf(dd, uu), h = halfOf(dd, uu, sz);
    if (sz.D) dtxt(pp, sz, dd);
    else {
      dm(vadd(pp, vmul(s, sz.w / 2)), vsub(pp, vmul(s, sz.w / 2)), `B ${rn(sz.w)}`, { perp: [uu], half: h, group: grp ? grp + 'B' : null });
      dm(vadd(pp, vmul(uu, sz.h / 2)), vsub(pp, vmul(uu, sz.h / 2)), `H ${rn(sz.h)}`, { perp: [s], half: h, group: grp ? grp + 'H' : null });
    }
  };
  const axisDim = (a, b, text, dd, uu, sz, lvl = 1) => dm(a, b, text, { perp: [uu, sOf(dd, uu)], half: halfOf(dd, uu, sz), lvl, edge: { s: sOf(dd, uu), u: uu, sz } });
  const fr = e.frames || [], last = fr[fr.length - 1];
  sd(p, u, d, size);
  switch (pt.type) {
    case 'straight': axisDim(p, vadd(p, vmul(d, pt.len)), rn(pt.len), d, u, size); break;
    case 'reducer': case 'torect': case 'torund': {
      axisDim(p, vadd(p, vmul(d, pt.len)), rn(pt.len), d, u, size);
      const sz2 = e.ports.a?.size;
      const p2 = vadd(p, vmul(d, pt.len)), c2 = e.ports.a?.p || p2, s0 = sOf(d, u);
      if (sz2) sd(c2, u, d, sz2, 'v');
      // Versatz: Abstand der Außenkanten (Eintritt bis Austritt), am Austrittsende in einer Linie mit dem Austrittsmaß
      for (const [ax, dir] of [['ox', s0], ['oy', u]]) {
        const a0 = pt[ax] || 0;
        if (!a0 || (pt.ecc && pt.ox == null && pt.oy == null)) continue;
        const [ee, xx] = offSizes(pt, pin, ax), rf = offRef(pt, ax), sn = rf === 'm' ? 0 : rf === 'p' ? 1 : -1;
        const other = ax === 'ox' ? vmul(u, pt.oy || 0) : vmul(s0, pt.ox || 0);
        const base = vadd(p2, other), grpOk = sz2 && sz2.D == null;
        dm(vadd(base, vmul(dir, sn * ee / 2)), vadd(c2, vmul(dir, sn * xx / 2)), `Versatz ${rn(Math.abs(offShow(pt, pin, ax)))}`, { perp: [d, ax === 'ox' ? u : s0], half: grpOk ? halfOf(d, u, sz2) : null, group: grpOk ? 'v' + (ax === 'ox' ? 'B' : 'H') : null });
      }
      break;
    }
    case 'elbow': {
      const inpl = rd ? size.D : (Math.abs(vdot(tv, sOf(d, u))) > 0.5 ? size.w : size.h);
      const Rc = rd ? pt.R : (pt.Ri || 0) + inpl / 2;
      const c = vadd(p, vmul(tv, Rc));
      if (rd) dm(c, p, `Radius Achse ${rn(Rc)}`, { kind: 'rad' }); else dm(c, vadd(p, vmul(tv, inpl / 2)), `Ri ${rn(Rc - inpl / 2)}`, { kind: 'rad' });
      const sz2 = e.ports.a?.size;
      if (sz2 && ((sz2.D && sz2.D !== size.D) || (sz2.w && (sz2.w !== size.w || sz2.h !== size.h)))) sd(e.ports.a.p, e.ports.a.u, e.ports.a.d, sz2);
      const mid = fr[Math.floor(fr.length / 2)];
      notes.push({ p: mid.p, text: `${rn(pt.angle || 90)}°${pt.gore > 0 ? ` · ${pt.gore} Ecken` : ''}${rd && !(pt.gore > 0) ? ` · R ${rn(pt.R)} Achse` : ''}`, out: vnorm(vsub(mid.p, c)), half: inpl / 2 });
      break;
    }
    case 'tee': {
      const pc = vadd(p, vmul(d, pt.bpos)), p2 = vadd(p, vmul(d, pt.len));
      axisDim(p, pc, rn(pt.bpos), d, u, size, 1); axisDim(p, p2, rn(pt.len), d, u, size, 2);
      const ub = branchUp(tv, u, d), br = e.ports.b;
      const to = teeOff(pt, pin, tv), a0 = rd ? pc : vadd(vadd(pc, to), vmul(tv, teeHw(pin, tv)));
      if (!rd && (pt.bl || 'm') !== 'm') { const ovv = Math.abs(vdot(tv, u)) <= 0.9 ? u : sOf(d, u), ov0 = vdot(to, ovv); dm(pc, vadd(pc, to), `Abgang ${ov0 >= 0 ? '+' : ''}${rn(ov0)} ab Mitte`, {}); }
      const bdv = rd ? br.d : tv, ubv = rd ? br.u : ub;
      axisDim(a0, br.p, rn(pt.Lb), bdv, ubv, br.size);
      sd(br.p, ubv, bdv, br.size);
      break;
    }
    case 'hose': {
      axisDim(p, vadd(p, vmul(d, pt.len)), rn(pt.len), d, u, size);
      for (const [k, nm, ang, L] of [['a', 'Ast 1', pt.aa, pt.la], ['b', 'Ast 2', pt.ab, pt.lb]]) {
        const br = e.ports[k], hb = e.hose && e.hose[k]; if (!br || !hb) continue;
        axisDim(hb.p0, br.p, rn(L), br.d, br.u, br.size, 2);
        sd(br.p, br.u, br.d, br.size, 'h' + k);
        notes.push({ p: vmul(vadd(hb.p0, br.p), 0.5), text: `${nm} ${rn(ang)}°`, out: vnorm(vsub(br.d, d)), half: 0 });
      }
      break;
    }
    case 'flat': {
      const zp = (z) => vadd(p, vmul(d, z));
      axisDim(p, zp(pt.len), rn(pt.len), d, u, size);
      const zm = zp(pt.len / 2), rr = size.D / 2, nn = e.flatN, tt = Math.min(Math.max(pt.ft || 0, 1), size.D * 0.9);
      if (nn) dm(vadd(zm, vmul(nn, rr)), vadd(zm, vmul(nn, rr - tt)), `T ${rn(tt)}`, { perp: [d], half: () => rr });
      break;
    }
    case 'kantung': {
      dims.length = 0; notes.length = 0;
      (e.kant || []).forEach((q) => notes.push({ p: q.mid, text: `K${rn(q.b * 10) / 10}, nach ${q.dir === 'in' ? 'innen' : 'außen'} ${rn(q.ang * 10) / 10}°`, out: q.n, half: 0, lead: true }));
      break;
    }
    case 'cap': {
      const s = sOf(d, u), W = size.D || size.w, H = size.D || size.h;
      e.holeTags = []; e.holeLines = [];
      capHoles(pt).forEach((hh, i) => {
        const hw = hh.w, hhh = hh.k === 'o' ? hh.w : hh.h, c = vadd(vadd(p, vmul(s, hh.x || 0)), vmul(u, hh.y || 0));
        e.holeTags.push({ p: c, text: `A${i + 1}` });
        e.holeLines.push(`A${i + 1}  ${hh.k === 'o' ? `rund Ø${rn(hw)}` : `eckig ${rn(hw)} × ${rn(hhh)}`}\n      Abstand links ${rn(W / 2 + (hh.x || 0) - hw / 2)}, rechts ${rn(W / 2 - (hh.x || 0) - hw / 2)}\n      Abstand unten ${rn(H / 2 + (hh.y || 0) - hhh / 2)}, oben ${rn(H / 2 - (hh.y || 0) - hhh / 2)}`);
      });
      break;
    }
    case 'stutzen': if (size.w != null) { // eckiger Stutzen: B/H am Anschluss + Länge + Wirtsteil
      axisDim(p, vadd(p, vmul(d, pt.l || 150)), rn(pt.l || 150), d, u, size);
      if (pt.rev) { const o2 = 2 * (pt.rov ?? REV_OV); notes.push({ p: vadd(p, vmul(d, pt.l || 150)), text: `Deckel ${rn(pt.w + o2)} × ${rn(pt.h + o2)}, abnehmbar`, out: d, half: 0 }); }
      { const ba = pt.on && pt.on.bang != null ? Math.round(pt.on.bang) : 90; if (pt.on && ba !== 90) notes.push({ p, text: `Winkel ${ba}°`, out: vmul(d, -1), half: 0 }); }
      break;
    } else {
      axisDim(p, vadd(p, vmul(d, pt.l || 150)), rn(pt.l || 150), d, u, { D: pt.D || size.D });
      const pe = vadd(p, vmul(d, pt.l || 150)), Dn = rn(pt.D || size.D), h = e.host;
      notes.length = 0;
      if (h) {
        const ps = h.atStart ? p : pe, pf = h.atStart ? pe : p;     // ps: am Behälter, pf: dort wo das Rohr weitergeht
        notes.push({ p: pf, text: `Ø${Dn}`, out: h.atStart ? d : vmul(d, -1), half: 0 });
        if (h.text) { // Stutzen auf Bauteil: Durchmesser des runden Wirtsteils + Winkel
          const ba = pt.on && pt.on.bang != null ? Math.round(pt.on.bang) : 90, hd = /^Rohr/.test(h.text) ? h.text : '';
          if (hd || ba !== 90) notes.push({ p: ps, text: [hd, ba !== 90 ? `Winkel ${ba}°` : ''].filter(Boolean).join(' · '), out: vmul(d, -1), half: 0 });
        }
        else notes.push({ p: ps, text: `${h.name} Ø${rn(h.D)}`, out: h.atStart ? vmul(d, -1) : d, half: 0 });
      } else notes.push({ p: pe, text: `Ø${Dn}`, out: d, half: 0 });
      break;
    }
    case 'tank': {
      dims.length = 0; notes.length = 0;
      const F = tankFrame(pt, p, d, u), T = F.T, dA = F.A, uA = F.uA, pb = vadd(F.P0, vmul(dA, T.x0));
      sd(pb, uA, dA, { D: T.R * 2 });
      axisDim(pb, vadd(pb, vmul(dA, pt.len)), rn(pt.len), dA, uA, { D: T.R * 2 });
      break;
    }
    case 'armcap': case 'flcap': case 'kappe': {
      dims.length = 0; notes.length = 0; // Ø des anschließenden Rohrs entfällt, die Kappe zeigt ihr eigenes Maß
      const sz = { D: pt.Dc }, ba2 = bauartOf(pt);
      if (ba2 === 'KK') notes.push({ p, text: `B ${rn(pt.Dc)}`, out: d, half: 0 }); else sd(p, u, d, sz);
      axisDim(p, vadd(p, vmul(d, pt.len)), rn(pt.len), d, u, sz);
      if (ba2 !== 'FK') { const Hh = ba2 === 'AK' ? Math.max(pt.hn, pt.Dc / 2) : Math.max(pt.hn, 10), pm = vadd(p, vmul(d, pt.len / 2)); dm(vsub(pm, vmul(tv, pt.Dc / 2)), vadd(pm, vmul(tv, Hh - pt.Dc / 2)), `T ${rn(Hh)}`, { perp: [d], half: () => pt.Dc * 0.28 }); }
      break;
    }
    default: break;
  }
  e.dims = dims; e.notes = notes;
}

// Alle verfügbaren Maße eines Teils (Einzelblatt im PDF)
export function partFacts(iso, e, kn, lay) {
  const pt = e.part, sz = e.pin.size, rnd = (x) => Math.round(x * 10) / 10, f = [];
  const add = (k, v) => f.push([k, String(v)]);
  const PI = Math.PI;
  const par = pt.from === 'start' ? 'Startpunkt' : pt.from === 'startb' ? 'Startpunkt rückwärts' : (() => { const [id, k] = pt.from.split(':'); const pe = lay.entries.find((x) => x.part.id === id); return pe ? `Pos ${pe.no} ${k === 'b' ? 'Abzweig' : 'Ende'}` : '–'; })();
  add('Anschluss an', par);
  if (e.round) { add('Durchmesser Eintritt', `Ø${rnd(sz.D)}`); add('Umfang Eintritt', rnd(PI * sz.D)); }
  else { add('Eintritt B × H', `${rnd(sz.w)} × ${rnd(sz.h)}`); add('Umfang Eintritt', rnd(2 * (sz.w + sz.h))); }
  const seamTxt = e.round && pt.seam != null && !['cap', 'torect', 'torund'].includes(pt.type);
  switch (pt.type) {
    case 'straight':
      add('Länge', rnd(pt.len));
      if (e.round) add('Abwicklung (Umfang × Länge)', `${rnd(PI * sz.D)} × ${rnd(pt.len)}`);
      else { const z = zuschnitt(sz, kn); add('Zuschnitt Deckel × Länge', `${rnd(z.Deckel)} × ${rnd(pt.len)}`); add('Zuschnitt Boden × Länge', `${rnd(z.Boden)} × ${rnd(pt.len)}`); add('Zuschnitt Seite rechts × Länge', `${rnd(z['Seite rechts'])} × ${rnd(pt.len)}`); add('Zuschnitt Seite links × Länge', `${rnd(z['Seite links'])} × ${rnd(pt.len)}`); }
      break;
    case 'elbow': {
      const th = (pt.angle || 90) * DEG, tvv = turnVec(e.pin.d, turnOptions(e.pin.d).includes(pt.turn) ? pt.turn : turnOptions(e.pin.d)[0]);
      const inpl = e.round ? sz.D : (Math.abs(vdot(tvv, vcross(e.pin.d, e.pin.u))) > 0.5 ? sz.w : sz.h);
      const Rc = e.round ? pt.R : (pt.Ri || 0) + inpl / 2;
      add('Winkel', `${rnd(pt.angle || 90)}°`);
      add('Radius Achse', rnd(Rc)); add('Innenradius', rnd(Rc - inpl / 2)); add('Außenradius', rnd(Rc + inpl / 2));
      if (pt.gore > 0) {
        const n = pt.gore, dl = th / n, Lh = Rc * Math.tan(dl / 2);
        add('Ausführung', `eckig (Gehrung), ${n} Außenecken`); add('Winkel je Gehrung', `${rnd(dl / DEG)}°`);
        add('Tangentenlänge je Ende', rnd(Lh)); add('Länge Mittelsegment (Achse)', n > 1 ? rnd(2 * Lh) : '–');
        add('Länge außen je Segment', rnd(2 * (Rc + inpl / 2) * Math.tan(dl / 2))); add('Länge innen je Segment', rnd(2 * Math.max(0, Rc - inpl / 2) * Math.tan(dl / 2)));
      } else {
        add('Bogenlänge Achse', rnd(Rc * th)); add('Bogenlänge außen', rnd((Rc + inpl / 2) * th)); add('Bogenlänge innen', rnd(Math.max(0, Rc - inpl / 2) * th));
      }
      break;
    }
    case 'tee':
      add('Länge Hauptteil', rnd(pt.len)); add('Abzweig bei', rnd(pt.bpos));
      if (e.round) add('Abzweig Ø', rnd(pt.Db)); else add('Abzweig B × H', `${rnd(pt.w2)} × ${rnd(pt.h2)}`);
      if (e.round) { add('Abzweiglänge ab Achse', rnd(pt.Lb)); if ((pt.bang ?? 90) !== 90) add('Winkel Abzweig zum Hauptrohr', `${rnd(pt.bang)}°`); } else { add('Abzweiglänge ab Kanal', rnd(pt.Lb)); add('Abzweiglänge ab Achse', rnd(pt.Lb + teeHw(e.pin, turnVec(e.pin.d, turnOptions(e.pin.d).includes(pt.turn) ? pt.turn : turnOptions(e.pin.d)[0])))); }
      add('Abstand Abzweig zum Ende', rnd(pt.len - pt.bpos));
      if (!e.round) add('Lage Abzweig', { o: 'oben bündig', u: 'unten bündig', f: `Versatz ${rnd(pt.bz || 0)} ab Mitte` }[pt.bl] || 'Mitte');
      if (e.round) { add('Abwicklung Hauptteil', `${rnd(PI * sz.D)} × ${rnd(pt.len)}`); add('Umfang Abzweig', rnd(PI * pt.Db)); }
      break;
    case 'hose':
      add('Länge Stamm', rnd(pt.len));
      for (const [k, nm] of [['a', 'Ast 1'], ['b', 'Ast 2']]) { const q = hoseBranch(pt, k); add(`${nm} B × H`, `${rnd(q.w)} × ${rnd(q.h)}`); add(`${nm} Länge (Achse)`, rnd(q.L)); add(`${nm} Winkel zur Stammachse`, `${rnd(q.ang)}°`); add(`${nm} Umfang`, rnd(2 * (q.w + q.h))); }
      break;
    case 'reducer':
      add('Länge', rnd(pt.len));
      if (e.round) { add('Ø Eintritt / Austritt', `Ø${rnd(sz.D)} / Ø${rnd(pt.D2)}`); add('Ausführung', pt.ecc ? (pt.ox != null || pt.oy != null ? `exzentrisch, Versatz seitlich ${rnd(offShow(pt, e.pin, 'ox'))} / hoch ${rnd(offShow(pt, e.pin, 'oy'))}` : `exzentrisch, Versatz ${rnd((sz.D - pt.D2) / 2)}`) : 'konzentrisch'); add('Umfang Eintritt / Austritt', `${rnd(PI * sz.D)} / ${rnd(PI * pt.D2)}`); }
      else { add('Austritt B × H', `${rnd(pt.w2)} × ${rnd(pt.h2)}`); add('Versatz B / H', `${rnd(offShow(pt, e.pin, 'ox'))} / ${rnd(offShow(pt, e.pin, 'oy'))} (${offRef(pt, 'ox') === 'm' ? 'Mitte–Mitte' : 'Kante–Kante'} / ${offRef(pt, 'oy') === 'm' ? 'Mitte–Mitte' : 'Kante–Kante'})`); add('Umfang Austritt', rnd(2 * (pt.w2 + pt.h2))); }
      break;
    case 'torect':
      add('Länge', rnd(pt.len)); add('Austritt B × H', `${rnd(pt.w2)} × ${rnd(pt.h2)}`); add('Umfang Austritt', rnd(2 * (pt.w2 + pt.h2)));
      break;
    case 'torund':
      add('Länge', rnd(pt.len)); add('Austritt Ø', `Ø${rnd(pt.D2)}`); add('Umfang Austritt', rnd(PI * pt.D2));
      break;
    case 'kantung':
      { const ks = kantungSides(pt); const same = ks.every((q) => q.b === ks[0].b && q.dir === ks[0].dir && q.ang === ks[0].ang); const f = (q) => `${rnd(q.b)} mm ${q.dir === 'in' ? 'nach innen' : 'nach außen'}, ${rnd(q.ang)}° zum Bauteil`; if (same) add('Kantung', f(ks[0])); else ks.forEach((q, i) => add(`Kantung Seite ${i + 1}`, f(q))); add('Umlaufend an', `${rnd(sz.w)} × ${rnd(sz.h)}`); }
      break;
    case 'cap':
      { const hs = capHoles(pt); if (!hs.length) add('Ausschnitte', 'ohne'); hs.forEach((x, i) => add(`Ausschnitt A${i + 1}`, `${x.k === 'o' ? `rund Ø${rnd(x.w)}` : `eckig ${rnd(x.w)} × ${rnd(x.h)}`}, Lage x ${rnd(x.x || 0)} / y ${rnd(x.y || 0)} ab Mitte`)); }
      add('Dicke', 'Blechdicke');
      break;
    case 'flat':
      add('Länge (Abflachung)', rnd(pt.len)); add('Abflachung Tiefe', rnd(pt.ft)); add('Lage Abflachung', seamText(iso, pt.fang || 0)); add('Abwicklung (Umfang × Länge)', `${rnd(PI * sz.D)} × ${rnd(pt.len)}`);
      break;
    case 'stutzen': if (pt.rev) add('Revisionsdeckel', `${rnd(pt.w + 2 * (pt.rov ?? REV_OV))} × ${rnd(pt.h + 2 * (pt.rov ?? REV_OV))} (Überstand ${rnd(pt.rov ?? REV_OV)} ringsum), abnehmbar`);
      if (pt.on && pt.on.bang != null && Math.round(pt.on.bang) !== 90) add('Winkel zum Wirtsteil', `${rnd(pt.on.bang)}°`);
      if (pt.w != null && pt.D == null) { add('Breite × Höhe', `${rnd(pt.w)} × ${rnd(pt.h)}`); add('Länge ab Bauteil', rnd(pt.l)); add('Abkantung', (pt.sn || pt.sf) ? `Anschlussblech geteilt (${pt.sfq === 'l' ? 'längs' : 'quer'}${pt.sfp != null ? ', ' + rnd(pt.sfp) + ' mm' : ''}), ${KN_CTX && KN_CTX.stehfalz ? 'Deckel: Stehfalz, 30 mm Aufkantung ringsum (keine Abkantung)' : 'Naht'}` : '30 mm, an Bauteilenden 30 mm auf Nachbarseite'); break; }
      add('Rohrdurchmesser', rnd(pt.D)); add('Länge ab Behälter', rnd(pt.l)); add('Abwicklung (Umfang × Länge)', `${rnd(PI * pt.D)} × ${rnd(pt.l)}`); break;
    case 'tank':
      add('Behälter Ø (ohne Isolierung)', rnd(pt.Dc)); add('Isolierdicke', rnd(pt.iso || 0)); add('Gesamt Ø', rnd(tankDims(pt).Dt)); add('Mantellänge', rnd(pt.len)); add('Mantel Umfang × Länge', `${rnd(PI * tankDims(pt).Dt)} × ${rnd(pt.len)}`);
      (pt.heads || []).forEach((h, i) => add(`Kopf ${i + 1}`, `${KOPF[h.form]}${h.form !== 'eben' ? `, Höhe ${rnd(h.h)}, ${h.seg || 0} Segmente` : `, ${h.seg ?? 4} Segmente`}${h.z ? `, Zarge ${rnd(h.z)}` : ''}`));
      break;
    case 'armcap': case 'flcap': case 'kappe':
      add('Bauart', `${BAUART[bauartOf(pt)]} (${bauartOf(pt)})`); add('Breite / Durchmesser', rnd(pt.Dc)); add('Länge', rnd(pt.len)); add('Abwicklung (Umfang × Länge)', `${rnd(PI * pt.Dc)} × ${rnd(pt.len)}`);
      if (bauartOf(pt) !== 'FK') { add('Tiefe Haube ab Achse', rnd(pt.hn)); add('Ø Haube', rnd(pt.Dc * 0.56)); }
      (pt.cuts || []).forEach((c, i) => add(`Teilung ${i + 1}`, c.k === 'q' ? `quer bei ${rnd(c.pos)}` : `längs ${seamText(iso, c.ang)}`));
      break;
    default: break;
  }
  if (seamTxt) add(seamsOf(pt).length > 1 ? 'Nahtlagen' : 'Nahtlage', seamsText(iso, pt));
  if (!e.round && pt.type !== 'kantung' && kn?.corners) kn.corners.forEach((c, i) => add(`Ecke ${i + 1} ${CORNER_NAMES[i]}`, `${CORNER_SHORT[c.t]}${c.t === 'stumpf' ? '' : ' ' + c.ov + ' mm'}`));
  const kLid = !!(lay?.entries?.some((q) => q.attach === pt.id && (q.kant || []).some((k2) => k2.n[2] > LID_COS && k2.b > 0)));
  if (!e.round && kn?.stehfalz && ['straight', 'elbow', 'reducer', 'tee'].includes(pt.type)) add('Stehfalz', `Deckel ${kn.stehH || 20} mm hochgekantet an den Stößen${kLid ? ', am Ende mit Kantung: dort entfällt er' : ''}`);
  if (!e.round && kn?.diag && ['straight', 'reducer', 'tee'].includes(pt.type)) add('Diagonalen', 'ja');
  for (const ke of (lay?.entries || []).filter((q) => q.attach === pt.id)) // Kantung am Bauteilende
    (ke.kant || []).forEach((q) => add(`Kantung ${dirLabel(q.n)}`, `K${rnd(q.b)}, nach ${q.dir === 'in' ? 'innen' : 'außen'} ${rnd(q.ang)}° zum Bauteil`));
  add('Blech', pt.mat || iso.sheet || '–');
  if (pt.note) add('Bemerkung', pt.note);
  return f;
}


// ---- Endfläche mit mehreren Anschlüssen ----
// Rechteck eines Anschlusses auf der Endfläche W×H: {l, b, w, h} (Abstand links / unten, Blick von außen)
export const childRect = (pt, W, H) => (pt.at && pt.sz ? { l: pt.at.l, b: pt.at.b, w: pt.sz.w, h: pt.sz.h } : { l: 0, b: 0, w: W, h: H });
// Restflächen (Rechtecke) der Endfläche, die von keinem Anschluss belegt sind
export function freeRects(W, H, rects) {
  const xs = [0, W], ys = [0, H];
  for (const r of rects) { xs.push(Math.max(0, Math.min(W, r.l)), Math.max(0, Math.min(W, r.l + r.w))); ys.push(Math.max(0, Math.min(H, r.b)), Math.max(0, Math.min(H, r.b + r.h))); }
  const ux = [...new Set(xs.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b), uy = [...new Set(ys.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);
  const free = (i, j) => { const cx = (ux[i] + ux[i + 1]) / 2, cy = (uy[j] + uy[j + 1]) / 2; return !rects.some((r) => cx > r.l && cx < r.l + r.w && cy > r.b && cy < r.b + r.h); };
  // Zeilenweise (je Höhenband) waagerecht verschmelzen, dann gleiche Spannen senkrecht
  const bands = [];
  for (let j = 0; j < uy.length - 1; j++) {
    const spans = []; let st = null;
    for (let i = 0; i < ux.length - 1; i++) {
      if (free(i, j)) { if (st == null) st = ux[i]; } else if (st != null) { spans.push([st, ux[i]]); st = null; }
    }
    if (st != null) spans.push([st, ux[ux.length - 1]]);
    bands.push(spans.map(([a, b]) => ({ l: a, b: uy[j], w: b - a, h: uy[j + 1] - uy[j] })));
  }
  const out = [];
  for (const band of bands) for (const r of band) {
    const prev = out.find((q) => Math.abs(q.l - r.l) < 0.01 && Math.abs(q.w - r.w) < 0.01 && Math.abs(q.b + q.h - r.b) < 0.01);
    if (prev) prev.h += r.h; else out.push({ ...r });
  }
  return out.filter((r) => r.w > 0.5 && r.h > 0.5);
}
export const overlaps = (rects) => rects.some((a, i) => rects.some((b, j) => j > i && a.l < b.l + b.w - 0.01 && b.l < a.l + a.w - 0.01 && a.b < b.b + b.h - 0.01 && b.b < a.b + a.h - 0.01));

// ---- Prüfung einer Isometrie ----
// Ergebnis: Liste { lvl, id (Teil), no, text, code, hint?, fix?, undrawn? }
//  lvl 'err'  = Fehler: Maß fehlt/ist ungültig oder die Geometrie ist unmöglich bzw. widerspricht sich; das Teil wird im Plan falsch oder gar nicht gezeichnet.
//  lvl 'warn' = Warnung: der Plan ist zeichenbar und rechnerisch eindeutig, aber auffällig (Berührung/Durchdringung, ungewöhnliche Form, offene Abzweige …).
//  hint       = Hinweis, wie das Problem zu beheben ist (nie ein neuer Fertigungsgrenzwert).
//  fix        = optionaler Korrekturvorschlag { label, changes:[{ what, from, to, unit }], patch } – wird NIE automatisch angewendet, nur nach Bestätigung.
//  undrawn    = das Teil fehlt (ganz oder teilweise) im gezeichneten Plan und im PDF.
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
// Meldung zu einem Zahlenwert oder null, wenn in Ordnung. min: 'pos' (> 0) | 'zero' (≥ 0)
export function numProblem(label, v, min = 'pos') {
  if (v === undefined || v === null || v === '') return `${label} fehlt.`;
  if (!isNum(v)) return `${label} ist keine gültige Zahl.`;
  if (min === 'pos' && !(v > 0)) return `${label} muss größer als 0 sein (eingetragen: ${v}).`;
  if (min === 'zero' && v < 0) return `${label} darf nicht negativ sein (eingetragen: ${v}).`;
  return null;
}
// Teil, dessen Geometrie nicht endlich ist (fehlendes/ungültiges Maß): wird im Plan nicht (vollständig) gezeichnet
const finiteAll = (v) => (typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) ? v.every(finiteAll) : v && typeof v === 'object' ? Object.values(v).every(finiteAll) : true);
export const entryUndrawn = (e) => !(finiteAll(e.shapes) && finiteAll(e.frames) && finiteAll(e.ports));
export function checkIso(iso, lay, kn) {
  const out = [], rund0 = iso.size?.D != null, rund = rund0;
  const byId = new Map(lay.entries.map((e) => [e.part.id, e]));
  const add = (lvl, pt, text, extra = {}) => { const e = byId.get(pt.id); const r = { lvl, id: pt.id, no: e ? e.no : null, text: `${e ? 'Pos ' + e.no + ' ' : ''}${partName(pt, e ? e.round : rund0)}: ${text}`, code: extra.code || (lvl === 'err' ? 'wert' : 'hinweis') }; if (extra.hint) r.hint = extra.hint; if (extra.fix) r.fix = extra.fix; if (extra.undrawn) r.undrawn = true; out.push(r); return r; };
  const pos = (v) => Number.isFinite(v) && v > 0;
  const rn = Math.round;
  // Maß prüfen: Fehler bei fehlend / keine Zahl / ≤ 0 (bzw. < 0). Gibt true zurück, wenn in Ordnung.
  const req = (pt, label, v, min = 'pos', hint) => { const m = numProblem(label, v, min); if (!m) return true; add('err', pt, m, { code: 'maß', hint: hint || `${label} im Bauteil eintragen${min === 'pos' ? ' (größer als 0)' : ''}.` }); return false; };
  if (rund ? !pos(iso.size?.D) : !(pos(iso.size?.w) && pos(iso.size?.h))) out.push({ lvl: 'err', id: null, no: null, text: 'Startquerschnitt hat kein gültiges Maß.', code: 'maß', hint: 'Breite und Höhe (bzw. Ø) des Startquerschnitts eintragen.', undrawn: true });
  // Anschlüsse: Teil ohne Anschlusspunkt wird nicht gezeichnet; Anschluss doppelt belegt
  const byPort = new Map();
  for (const pt of iso.parts) {
    if (!byPort.has(pt.from)) byPort.set(pt.from, []);
    if (!byPort.get(pt.from).length || !pt.on) byPort.get(pt.from).push(pt);
    if (!byEntry(pt)) out.push({ lvl: 'err', id: null, no: null, text: `${partName(pt, rund)}: hängt an einem nicht (mehr) vorhandenen Anschluss und wird nicht gezeichnet.`, code: 'anschluss', hint: 'Teil an einen vorhandenen Anschluss setzen oder löschen.', undrawn: true });
  }
  function byEntry(pt) { return byId.has(pt.id); }
  // Anschluss mehrfach belegt: erlaubt sind Teilanschlüsse (Teil sitzt auf einem Ausschnitt der Fläche, at/sz), solange sie sich nicht überlappen
  for (const [k, list] of byPort) {
    const kids = list.filter((q) => byId.has(q.id) && !q.on);
    if (kids.length < 2) continue;
    const port = lay.ports.get(k), W = port?.size?.w, H = port?.size?.h, lbl = (port || {}).label || k;
    const whole = kids.filter((q) => !(q.at && q.sz));
    if (whole.length > 1 || (whole.length === 1 && kids.length > 1)) { const q = whole.length > 1 ? whole[1] : kids.find((x) => x !== whole[0]); add('err', q, `Anschluss „${lbl}“ ist doppelt belegt (auch Pos ${byId.get((whole[0] === q ? whole[1] : whole[0]).id).no}).`, { code: 'anschluss', hint: 'Eines der Teile an einen anderen freien Anschluss setzen, oder beide als Teilanschluss (Position und Größe) anlegen.' }); continue; }
    if (W && H && overlaps(kids.map((q) => childRect(q, W, H)))) add('err', kids[1], `Teilanschlüsse an „${lbl}“ überlappen sich.`, { code: 'anschluss', hint: 'Position oder Größe eines Teilanschlusses ändern, bis sich die Rechtecke nicht mehr überlappen.' });
  }
  for (const f of lay.free) if (/(Abzweig|Ast \d)$/.test(f.label || '')) { const pid = f.key.split(':')[0], pe = byId.get(pid); if (pe) add('warn', pe.part, `${/Ast/.test(f.label) ? f.label.replace(/^Pos \d+ /, '') : 'Abzweig'} ist offen (kein Teil angeschlossen).`, { code: 'offen', hint: 'Teil anschließen oder, falls gewollt, offen lassen (z. B. mit Deckel verschließen).' }); }
  for (const e of lay.entries) {
    const pt = e.part, pin = e.pin, sz = pin.size || {}, rund = !!e.round; // Teil kann rund sein, auch nach einem Übergang in einer eckigen Isometrie
    const n0 = out.length;
    // Maße / Geometrie
    switch (pt.type) {
      case 'straight': if (req(pt, 'Länge', pt.len)) { if (pt.len < 30) add('warn', pt, `nur ${rn(pt.len)} mm lang.`, { code: 'kurz', hint: 'Länge prüfen (Tippfehler?).' }); } break;
      case 'elbow': {
        const am = numProblem('Winkel', pt.angle);
        if (am) add('err', pt, am, { code: 'maß', hint: 'Winkel größer als 0° und kleiner als 180° eingeben.' });
        else if (!(pt.angle > 0 && pt.angle < 180)) add('err', pt, `Winkel ${pt.angle} ° ist nicht möglich.`, { code: 'maß', hint: 'Winkel größer als 0° und kleiner als 180° eingeben.' });
        if (rund) { const rm = numProblem('Radius', pt.R); if (rm) add('err', pt, rm, { code: 'maß', hint: `Radius größer als der halbe Durchmesser (${rn((sz.D || 0) / 2)} mm) eintragen.` }); else if (!(pt.R > (sz.D || 0) / 2)) add('err', pt, `Radius ${rn(pt.R || 0)} muss größer als der halbe Durchmesser (${rn((sz.D || 0) / 2)}) sein.`, { code: 'maß', hint: `Radius größer als ${rn((sz.D || 0) / 2)} mm eintragen.` }); }
        else { const im = numProblem('Innenradius', pt.Ri, 'zero'); if (im) add('err', pt, im, { code: 'maß', hint: 'Innenradius eintragen (0 ist erlaubt).' }); }
        if (pt.gore !== undefined && pt.gore !== null && !(isNum(pt.gore) && pt.gore >= 0)) add('err', pt, 'Anzahl der Segmente/Ecken ist keine gültige Zahl.', { code: 'maß', hint: 'Anzahl eintragen (0 = runder Bogen).' });
        break;
      }
      case 'tee': {
        const okLen = req(pt, 'Länge Hauptteil', pt.len), okLb = req(pt, 'Abzweiglänge', pt.Lb);
        if (rund) req(pt, 'Abzweig-Ø', pt.Db); else { req(pt, 'Abzweigbreite', pt.w2); req(pt, 'Abzweighöhe', pt.h2); }
        const bm = numProblem('Abzweigposition', pt.bpos, 'zero');
        if (bm) add('err', pt, bm, { code: 'maß', hint: 'Abstand des Abzweigs vom Anfang eintragen (0 bis Länge des Hauptteils).' });
        else if (okLen && (pt.bpos > pt.len + 0.01)) { const to = rn(pt.len); add('err', pt, `Abzweig sitzt bei ${rn(pt.bpos)} mm, das Hauptteil ist aber nur ${rn(pt.len)} mm lang.`, { code: 'lage', hint: 'Abzweigposition auf höchstens die Länge des Hauptteils setzen.', fix: { label: `Abzweig ans Ende des Hauptteils setzen`, changes: [{ what: `Pos ${e.no} Abzweigposition`, from: rn(pt.bpos), to, unit: 'mm' }], patch: { bpos: to } } }); }
        void okLb; break;
      }
      case 'reducer': case 'torund': case 'torect': {
        if (!req(pt, 'Länge', pt.len)) break;
        const rr = pt.type === 'reducer' && rund;
        const tw = pt.type === 'torund' ? pt.D2 : pt.type === 'torect' ? pt.w2 : rund ? pt.D2 : pt.w2, th = pt.type === 'torund' ? pt.D2 : pt.type === 'torect' ? pt.h2 : rund ? pt.D2 : pt.h2;
        const nmW = pt.type === 'torund' || rr ? 'Zieldurchmesser' : 'Zielbreite', nmH = 'Zielhöhe';
        let okT = req(pt, nmW, tw, 'pos', 'Zielmaß eintragen (größer als 0).');
        if (!(pt.type === 'torund' || rr)) okT = req(pt, nmH, th, 'pos', 'Zielmaß eintragen (größer als 0).') && okT;
        if (!okT) break;
        for (const [f, nm] of [['ox', 'Versatz seitlich'], ['oy', 'Versatz hoch']]) if (pt[f] !== undefined && pt[f] !== null && !isNum(pt[f])) add('err', pt, `${nm} ist keine gültige Zahl.`, { code: 'maß', hint: `${nm} eintragen (0 = mittig).` });
        const w0 = sz.w ?? sz.D, h0 = sz.h ?? sz.D;
        const dx = Math.abs(tw - w0) / 2 + Math.abs(pt.ox || 0), dy = Math.abs(th - h0) / 2 + Math.abs(pt.oy || 0);
        if (pt.type === 'reducer' && dx < 0.5 && dy < 0.5) add('warn', pt, 'Anfangs- und Endmaß sind gleich, kein Unterschied.', { code: 'form', hint: 'Zielmaß ändern oder statt der Reduzierung eine gerade Strecke verwenden.' });
        else if (Math.max(dx, dy) > pt.len * 1.7) add('warn', pt, `sehr steil: Versatz ${rn(Math.max(dx, dy))} mm auf ${rn(pt.len)} mm Länge (über 60°).`, { code: 'steil', hint: 'Länge vergrößern oder den Querschnittsunterschied verringern.' });
        break;
      }
      case 'stutzen': {
        const he = pt.on && byId.get(pt.on.id);
        if (pt.D ? !req(pt, 'Durchmesser', pt.D) : (!req(pt, 'Breite', pt.w) | !req(pt, 'Höhe', pt.h))) { /* Meldung ist erfolgt */ }
        const lOk = req(pt, 'Länge', pt.l);
        if (he && he.part.type !== 'tank' && he.frames && he.frames.length) {
          const mw = Math.min(...he.frames.map((f) => (f.r != null ? 2 * f.r : f.w ?? Infinity))), mh = Math.min(...he.frames.map((f) => (f.r != null ? 2 * f.r : f.h ?? Infinity)));
          const sw = pt.D || pt.w, sh = pt.D || pt.h, hostRound = he.frames.every((f) => f.r != null);
          if ((sw >= mw || sh >= mh) && !(hostRound && pt.D)) add('warn', pt, `ist größer als das Wirtsteil (Pos ${he.no}, ${rn(Math.min(mw, mh))} mm), nur bei rundem Wirtsteil läuft er konisch zu.`, { code: 'groesse', hint: 'Stutzenmaß kleiner als das Wirtsteil wählen.' });
          const L = hostLen(he);
          if (pt.on.x != null && (pt.on.x < 0 || pt.on.x > L + 0.5)) { const to = Math.max(0, Math.min(rn(L), rn(pt.on.x))); add('err', pt, `sitzt außerhalb von Pos ${he.no} (Abstand ${rn(pt.on.x)} von ${rn(L)} mm).`, { code: 'lage', hint: 'Abstand so ändern, dass der Stutzen auf dem Wirtsteil sitzt.', fix: { label: pt.on.x < 0 ? 'Stutzen an den Anfang des Wirtsteils setzen' : 'Stutzen ans Ende des Wirtsteils setzen', changes: [{ what: `Pos ${e.no} Abstand ab Anfang von Pos ${he.no}`, from: rn(pt.on.x), to, unit: 'mm' }], patch: { on: { ...pt.on, x: to } } } }); }
        }
        void lOk; break;
      }
      case 'hose': {
        req(pt, 'Länge Stamm', pt.len);
        const tvv = turnVec(pin.d, turnOptions(pin.d).includes(pt.turn) ? pt.turn : turnOptions(pin.d)[0]), inPl = Math.abs(vdot(tvv, vnorm(vcross(pin.d, pin.u)))) > 0.5, Wt = inPl ? sz.w : sz.h;
        let sum = 0;
        for (const [k, nm] of [['a', 'Ast 1'], ['b', 'Ast 2']]) {
          const q = hoseBranch(pt, k);
          const bad = [numProblem('Breite', q.w), numProblem('Höhe', q.h), numProblem('Länge', q.L)].filter(Boolean);
          if (bad.length) { add('err', pt, `${nm}: ${bad.join(' ')}`, { code: 'maß', hint: `${nm}: Breite, Höhe und Länge eintragen (größer als 0).` }); sum = NaN; continue; }
          const am = numProblem('Winkel', q.ang, 'zero');
          if (am) { add('err', pt, `${nm}: ${am}`, { code: 'maß', hint: `${nm}: Winkel zwischen 0° und 80° eintragen.` }); sum = NaN; continue; }
          if (!(q.ang >= 0 && q.ang <= 80)) { const to = q.ang > 80 ? 80 : 0, fld = k === 'a' ? 'aa' : 'ab'; add('err', pt, `${nm}: Winkel ${rn(q.ang)}° ist nicht möglich (0–80°).`, { code: 'maß', hint: `${nm}: Winkel zwischen 0° und 80° eintragen.`, fix: { label: `${nm}: Winkel auf ${to}° setzen`, changes: [{ what: `Pos ${e.no} ${nm} Winkel`, from: rn(q.ang), to, unit: '°' }], patch: { [fld]: to } } }); }
          sum += (inPl ? q.w : q.h) / Math.cos(Math.min(80, Math.max(0, q.ang || 0)) * DEG);
        }
        if (sum > Wt + 0.5) add('err', pt, `Die beiden Äste passen nicht in den Stamm (${rn(sum)} mm nötig, Stamm ${rn(Wt)} mm in der Abzweigebene).`, { code: 'lage', hint: 'Astbreiten oder Winkel verkleinern, oder Stamm größer machen.' });
        break;
      }
      case 'kantung': {
        const raw = [pt.b, ...(pt.sides && pt.sd ? pt.sd.map((q) => q && q.b) : [])].filter((v) => v !== undefined && v !== null);
        const bad = raw.find((v) => !isNum(v));
        if (bad !== undefined) { add('err', pt, 'Breite der Kantung ist keine gültige Zahl.', { code: 'maß', hint: 'Breite der Kantung eintragen.' }); break; }
        if (raw.some((v) => v < 0)) add('warn', pt, 'negative Kantungsbreite wird als 0 gerechnet.', { code: 'form', hint: 'Breite 0 oder größer eintragen; für die andere Richtung „innen/außen“ wählen.' });
        const ks = kantungSides(pt);
        if (ks.every((q) => q.b <= 0)) { add('warn', pt, 'alle Seiten haben Breite 0, es entsteht keine Kantung.', { code: 'form', hint: 'Breite größer als 0 eintragen oder die Kantung löschen.' }); break; }
        const W = sz.w, H = sz.h;
        if (W && H) for (const [a, b, dim, nm] of [[0, 1, H, 'oben/unten'], [2, 3, W, 'links/rechts']]) {
          const ia = ks[a].dir === 'in' ? ks[a].b : 0, ib = ks[b].dir === 'in' ? ks[b].b : 0;
          if (ia + ib >= dim) add('err', pt, `Kantung nach innen (${nm}) ist zusammen ${rn(ia + ib)} mm breit, der Kanal aber nur ${rn(dim)} mm.`, { code: 'lage', hint: 'Kantungsbreite verkleinern oder auf „außen“ stellen.' });
        }
        const angs = [pt.ang, ...(pt.sides && pt.sd ? pt.sd.map((q) => q && q.ang) : [])].filter(isNum);
        if (angs.some((v) => v < 5 || v > 175)) add('warn', pt, 'Kantungswinkel außerhalb 5°–175° wird als 5° bzw. 175° gezeichnet.', { code: 'form', hint: 'Winkel zwischen 5° und 175° eintragen.' });
        break;
      }
      case 'cap': {
        const W = rund ? sz.D : sz.w, H = rund ? sz.D : sz.h;
        capHoles(pt).forEach((h, i) => {
          const nm = `Ausschnitt ${i + 1}`;
          const bad = [numProblem('Breite', h.w), h.k === 'o' ? null : numProblem('Höhe', h.h), (h.x === undefined || isNum(h.x)) ? null : 'Position seitlich ist keine gültige Zahl.', (h.y === undefined || isNum(h.y)) ? null : 'Position hoch ist keine gültige Zahl.'].filter(Boolean);
          if (bad.length) { add('err', pt, `${nm}: ${bad.join(' ')}`, { code: 'maß', hint: `${nm}: Maße und Lage eintragen.` }); return; }
          const hw = h.w / 2, hh = (h.k === 'o' ? h.w : h.h) / 2;
          if (W && H && (Math.abs(h.x || 0) + hw > W / 2 + 0.5 || Math.abs(h.y || 0) + hh > H / 2 + 0.5)) add('warn', pt, `${nm} ragt über den Rand des Deckels hinaus.`, { code: 'lage', hint: `${nm}: Größe oder Lage so ändern, dass er innerhalb des Deckels bleibt.` });
        });
        break;
      }
      case 'flat': {
        req(pt, 'Länge', pt.len);
        if (req(pt, 'Tiefe der Abflachung', pt.ft, 'pos', 'Tiefe eintragen (größer als 0).') && sz.D && pt.ft > sz.D * 0.9 + 0.01) { const to = Math.round(sz.D * 0.9 * 10) / 10; add('warn', pt, `Tiefe ${rn(pt.ft)} mm ist größer als 90 % des Durchmessers; gezeichnet und gerechnet wird mit ${to} mm.`, { code: 'form', hint: 'Tiefe kleiner als 90 % des Durchmessers eintragen.', fix: { label: 'Eingetragene Tiefe an die gezeichnete angleichen', changes: [{ what: `Pos ${e.no} Tiefe der Abflachung`, from: rn(pt.ft), to, unit: 'mm' }], patch: { ft: to } } }); }
        if (pt.fang !== undefined && pt.fang !== null && !isNum(pt.fang)) add('err', pt, 'Lage der Abflachung ist keine gültige Zahl.', { code: 'maß', hint: 'Winkel eintragen.' });
        break;
      }
      case 'kappe': case 'armcap': case 'flcap': req(pt, 'Länge', pt.len); req(pt, 'Durchmesser/Breite', pt.Dc); break;
      case 'tank': req(pt, 'Länge Mantel', pt.len); req(pt, 'Durchmesser', pt.Dc); break;
      default: break;
    }
    // Sicherheitsnetz: Teil fehlt wegen ungültiger Zahl irgendwo in der Geometrie, ohne dass oben eine Meldung kam
    if (entryUndrawn(e)) {
      const mine = out.slice(n0).filter((c) => c.lvl === 'err');
      if (mine.length) mine.forEach((c) => { c.undrawn = true; });
      else {
        const par = byId.get(String(pt.from).split(':')[0]);
        if (par && entryUndrawn(par)) add('err', pt, `wird im Plan nicht gezeichnet, weil das davor liegende Pos ${par.no} ungültige Maße hat (Lage nicht berechenbar).`, { code: 'folge', hint: `Zuerst Pos ${par.no} korrigieren, dann erscheint dieses Teil wieder.`, undrawn: true });
        else add('err', pt, 'wird im Plan nicht (vollständig) gezeichnet, weil ein Maß ungültig oder unvollständig ist.', { code: 'unvollständig', hint: 'Alle Maße des Teils prüfen und ausfüllen.', undrawn: true });
      }
    }
    // Stehfalz
    if (kn && kn.stehfalz && !(kn.stehH > 0) && pt.type === 'stutzen' && !rund) add('warn', pt, 'Stehfalz ist aktiv, aber die Stehfalzhöhe fehlt.', { code: 'hinweis', hint: 'Stehfalzhöhe im Kanalaufbau eintragen.' });
  }
  const col = new Map();
  for (const c of lay.collisions || []) { const a = byId.get(c.a); if (a) { if (!col.has(c.a)) col.set(c.a, []); col.get(c.a).push(c.nb); } }
  for (const [id, nbs] of col) add('warn', byId.get(id).part, `berührt oder durchdringt Pos ${[...new Set(nbs)].join(', ')}.`, { code: 'kollision', hint: 'Länge, Drehrichtung oder Lage der beteiligten Teile prüfen. Teile, die direkt aneinander angeschlossen sind, werden nicht gemeldet.' });
  return out;
}

// Prüfung mehrerer Isometrien (für PDF-Export): [{ iso, list }]
export function checkAll(isos, kn) {
  setKanalCtx(kn);
  return isos.map((iso) => { try { return { iso, list: checkIso(iso, layoutIso(iso), kn) }; } catch (err) { return { iso, list: [{ lvl: 'err', id: null, no: null, text: 'Isometrie konnte nicht berechnet werden: ' + (err && err.message ? err.message : err) }] }; } });
}
