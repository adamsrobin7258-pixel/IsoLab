// Kollisionsprüfung auf Basis der tatsächlich gezeichneten Körper (nicht nur der Mittellinien).
//
// Jedes Bauteil besteht aus konvexen Stücken (Rohr-/Kanalsegment zwischen zwei Querschnitten, Übergang, Abzweig, Stutzen …).
// Zwei Stücke durchdringen sich, wenn es keine trennende Ebene gibt (Trennachsen-Test, SAT) und die Eindringtiefe über der
// Toleranz liegt. Das ist für konvexe Körper exakt; Näherungen stecken nur in der Umrisszahl runder Querschnitte (16-Eck).
//
// Bewusst nicht geprüft: reine Linien/Hilfsformen, dünne Platten (Deckel/Flansche ohne Dicke), Kantungsrahmen und die Sattelschnitte
// (Abzweig auf Rohr). Siehe tests/README.md „Einschränkungen“.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

export const COLLIDE_TOL = 1; // mm: Eindringtiefen bis 1 mm gelten als Berührung (wie bisher bei eckigen Teilen)
export const NGON = 16;       // Umriss runder Querschnitte

const ngonPts = (r, N = NGON) => {
  const pts = [];
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; pts.push([Math.cos(a), Math.sin(a)]); }
  return (p, d, u) => { const s = cross(d, u); return r < 1e-9 ? [p] : pts.map(([c, sn]) => add(p, add(mul(u, c * r), mul(s, sn * r)))); };
};
const roundRing = (q) => ngonPts(q.r)(q.p, q.d, q.u);
const rectRing = (q) => {
  if (Array.isArray(q.corners) && q.corners.length >= 3) return q.corners;
  if (Array.isArray(q.pts) && q.pts.length >= 3) return q.pts;
  const s = q.s || (() => { const c = cross(q.d, q.u), l = len(c) || 1; return mul(c, 1 / l); })();
  const out = [];
  for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) out.push(add(q.p, add(mul(s, (a * q.w) / 2), mul(q.u, (b * q.h) / 2))));
  return out;
};

/** Konvexe Punktmengen („Stücke“) eines Bauteils aus seinen Formen */
export function piecesOf(e) {
  const out = [];
  const loft = (a, b) => { if (a && b && a.length + b.length >= 4) out.push([...a, ...b]); };
  for (const sh of e.shapes || []) {
    if (sh.t === 'rect') { for (let i = 0; i + 1 < sh.rings.length; i++) loft(rectRing(sh.rings[i]), rectRing(sh.rings[i + 1])); }
    else if (sh.t === 'tube') { for (let i = 0; i + 1 < sh.pts.length; i++) loft(roundRing(sh.pts[i]), roundRing(sh.pts[i + 1])); }
    else if (sh.t === 'tr') { const a = rectRing(sh.rect), b = roundRing(sh.round); loft(a, b); }
    else if (sh.t === 'rs') { for (let i = 0; i + 1 < sh.rings.length; i++) { const a = sh.rings[i].pts, b = sh.rings[i + 1].pts; if (a && b) loft(a, b); } }
    else if (sh.t === 'faces' && e.part.type !== 'kantung') { // Kantung ist ein Rahmen (nicht konvex) und wird nicht geprüft
       const pts = []; for (const f of sh.faces) for (const q of f.pts) pts.push(q); if (pts.length >= 4) out.push(pts); }
  }
  return out;
}

// ---------- konvexe Hülle (Brute Force, genügt für ≤ 40 Punkte) ----------
function dedupe(P) {
  const out = [];
  for (const p of P) if (!out.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-6)) out.push(p);
  return out;
}
export function hullOf(P0) {
  const P = dedupe(P0), n = P.length;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const scale = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1), eps = 1e-7 * scale + 1e-6;
  const planes = new Map(); // Schlüssel → { n, d, idx:Set }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const nv = cross(sub(P[j], P[i]), sub(P[k], P[i])), l = len(nv);
    if (l < 1e-9 * scale * scale) continue;
    const nn = mul(nv, 1 / l), off = dot(nn, P[i]);
    let pos = false, neg = false;
    for (let m = 0; m < n && !(pos && neg); m++) { const s = dot(nn, P[m]) - off; if (s > eps) pos = true; else if (s < -eps) neg = true; }
    if (pos && neg) continue;
    const sg = pos ? -1 : 1; // nach außen zeigende Normale: alle Punkte liegen hinter der Ebene
    const on = mul(nn, sg), od = off * sg;
    const key = [on[0], on[1], on[2]].map((x) => Math.round(x * 1e4)).join(',') + '|' + Math.round(od * 100);
    if (!planes.has(key)) { const idx = new Set(); for (let m = 0; m < n; m++) if (Math.abs(dot(on, P[m]) - od) <= eps) idx.add(m); planes.set(key, { n: on, d: od, idx }); }
  }
  const faces = [...planes.values()];
  const cnt = new Map();
  for (const f of faces) { const v = [...f.idx]; for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) { const key = v[a] * 1000 + v[b]; cnt.set(key, (cnt.get(key) || 0) + 1); } }
  const edges = [];
  for (const [key, c] of cnt) if (c >= 2) { const a = Math.floor(key / 1000), b = key % 1000; const v = sub(P[b], P[a]), l = len(v); if (l > 1e-9) edges.push(mul(v, 1 / l)); }
  const fn = faces.map((f) => f.n);
  // dünn: in einer Richtung (fast) ohne Dicke – eine Platte hat kein Volumen und wird nicht auf Durchdringung geprüft
  const flat = P.length < 4 || fn.length < 4 || Math.min(...fn.map((nv) => { const [a, b] = proj(P, nv); return b - a; })) < 0.5;
  return { P, faces: fn, edges, lo, hi, flat };
}

const proj = (P, L) => { let mn = Infinity, mx = -Infinity; for (const p of P) { const t = dot(p, L); if (t < mn) mn = t; if (t > mx) mx = t; } return [mn, mx]; };
const canon = (v) => { const a = v.map((x) => Math.round(x * 1e4) / 1e4); const s = a.find((x) => x !== 0) || 1; return s < 0 ? a.map((x) => -x) : a; };

/** Eindringtiefe zweier konvexer Hüllen in mm (0 = getrennt oder nur Berührung bis tol) */
export function penetration(A, B, tol = COLLIDE_TOL) {
  const axes = new Map();
  const put = (v) => { const l = len(v); if (l < 1e-6) return; const u = mul(v, 1 / l), c = canon(u); axes.set(c.join(','), u); };
  for (const f of A.faces) put(f); for (const f of B.faces) put(f);
  const nf = axes.size;
  void nf;
  for (const ea of A.edges) for (const eb of B.edges) put(cross(ea, eb));
  let depth = Infinity;
  for (const L of axes.values()) {
    const [a0, a1] = proj(A.P, L), [b0, b1] = proj(B.P, L);
    const ov = Math.min(a1 - b0, b1 - a0);
    if (ov <= tol) return 0;
    if (ov < depth) depth = ov;
  }
  return depth === Infinity ? 0 : depth;
}

const overlapBox = (a, b, m) => a.lo[0] - m <= b.hi[0] && b.lo[0] - m <= a.hi[0] && a.lo[1] - m <= b.hi[1] && b.lo[1] - m <= a.hi[1] && a.lo[2] - m <= b.hi[2] && b.lo[2] - m <= a.hi[2];

/** Abstand zweier Bauteile im Anschlussbaum (Schritte bis zum gemeinsamen Vorfahren) */
export function treeDistance(entries) {
  const byId = new Map(entries.map((x) => [x.part.id, x]));
  const parentId = (e) => String(e.part.from || '').split(':')[0];
  const chain = (e) => { const c = []; let cur = e; while (cur && c.length < 200) { c.push(cur.part.id); cur = byId.get(parentId(cur)); } c.push('WURZEL'); return c; };
  return (a, b) => { const ca = chain(a), cb = chain(b); for (let i = 0; i < ca.length; i++) { const k = cb.indexOf(ca[i]); if (k >= 0) return i + k; } return Infinity; };
}

/**
 * Paare sich durchdringender Bauteile. exempt = größter Abstand im Anschlussbaum, der nie gemeldet wird
 * (unmittelbar verbundene Teile berühren sich konstruktionsbedingt an der Anschlussfläche).
 */
export function findCollisionsExact(iso, entries, { tol = COLLIDE_TOL, exempt = 1 } = {}) {
  const dist = treeDistance(entries);
  // Rohstücke samt Hüllquader (billig); die konvexe Hülle wird erst gebaut, wenn sich die Hüllquader zweier Stücke treffen
  const raw = entries.map((e) => (e.attach ? null : piecesOf(e).map((pts) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
    return { pts, lo, hi, h: null };
  })));
  const hull = (r) => r.h || (r.h = hullOf(r.pts));
  const out = [];
  for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
    const A = entries[i], B = entries[j];
    if (!raw[i] || !raw[j] || (A.dup && B.dup)) continue;
    if (dist(A, B) <= exempt) continue;
    let hit = 0;
    for (const a of raw[i]) for (const b of raw[j]) {
      if (!overlapBox(a, b, tol)) continue;
      const ha = hull(a), hb = hull(b);
      if (ha.flat || hb.flat) continue;
      const d = penetration(ha, hb, tol);
      if (d > tol && d > hit) hit = d;
    }
    if (hit) out.push({ A, B, depth: hit });
  }
  return out;
}
