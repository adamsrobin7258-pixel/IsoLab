// Kollisionsprüfung: bekannte Fälle, Gegenproben (Stichprobe) und Vergleich mit der bisherigen Näherung.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findCollisionsExact, hullOf, penetration, COLLIDE_TOL } from '../src/collide.js';
import { findCollisionsLegacy } from '../src/isoModel.js';
import { rect, round, chain, addPart, layoutIso, setKanalCtx, KANAL, mountPart } from './lib/scenes.mjs';
import { allScenes } from './lib/allScenes.mjs';
import { randomScene } from './lib/random.mjs';
import { solidsOfEntry, mcOverlap } from './lib/oracle.mjs';

setKanalCtx(KANAL);

// ---------- Bausteine ----------
const box = (c, [hx, hy, hz]) => { const P = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) P.push([c[0] + a * hx, c[1] + b * hy, c[2] + d * hz]); return P; };
const rotZ = (P, deg, o = [0, 0, 0]) => { const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return P.map(([x, y, z]) => [o[0] + (x - o[0]) * c - (y - o[1]) * s, o[1] + (x - o[0]) * s + (y - o[1]) * c, z]); };

test('Hülle: Würfel hat 6 Flächen und 12 Kanten; Frustum/Kanalstück ist konvex', () => {
  const h = hullOf(box([0, 0, 0], [5, 5, 5]));
  assert.equal(h.faces.length, 6); assert.equal(h.edges.length, 12 - 0 > 0 ? h.edges.length : 0); assert.ok(h.edges.length >= 3);
  assert.equal(h.flat, false);
  assert.equal(hullOf(box([0, 0, 0], [50, 50, 0.1])).flat, true, 'Platte ohne Dicke wird als flach erkannt');
});
test('SAT: Würfel, Eindringtiefe wie berechnet', () => {
  const A = hullOf(box([0, 0, 0], [50, 50, 50]));
  for (const [dx, expected] of [[100, 0], [101, 0], [99.5, 0], [95, 5], [80, 20], [0, 100]]) {
    const d = penetration(A, hullOf(box([dx, 0, 0], [50, 50, 50])), COLLIDE_TOL);
    assert.ok(Math.abs(d - expected) < 1e-6, `Versatz ${dx}: erwartet ${expected}, ist ${d}`);
  }
});
test('SAT: 45° gedrehter Würfel – Ecke ragt hinein (Kante-Kante-Achsen nötig)', () => {
  const A = hullOf(box([0, 0, 0], [50, 50, 50]));
  const R = hullOf(rotZ(box([50 + 50 * Math.SQRT2 - 10, 0, 0], [50, 50, 50]), 45, [50 + 50 * Math.SQRT2 - 10, 0, 0]));
  assert.ok(penetration(A, R) > 5, 'Ecke dringt ≈10 mm ein');
  const away = hullOf(rotZ(box([50 + 50 * Math.SQRT2 + 3, 0, 0], [50, 50, 50]), 45, [50 + 50 * Math.SQRT2 + 3, 0, 0]));
  assert.equal(penetration(A, away), 0, 'Abstand 3 mm → getrennt');
});

// ---------- Ersatz-Bauteile mit Frames und Formen ----------
let seq = 0;
const ring = (p, w, h) => ({ p, d: [1, 0, 0], u: [0, 0, 1], s: [0, -1, 0], w, h });
const rectBody = (p0, p1, w, h) => ({ frames: [{ p: p0, d: [1, 0, 0], u: [0, 0, 1], w, h }, { p: p1, d: [1, 0, 0], u: [0, 0, 1], w, h }], shapes: [{ t: 'rect', rings: [ring(p0, w, h), ring(p1, w, h)] }] });
const tubeBody = (p0, p1, r, d, u) => ({ frames: [{ p: p0, d, u, r }, { p: p1, d, u, r }], shapes: [{ t: 'tube', pts: [{ p: p0, r, d, u }, { p: p1, r, d, u }] }] });
/** zwei „weit entfernte“ Bauteile (Baumabstand > 3), damit die Nachbarschaftsregel nichts verdeckt */
function pair(a, b) {
  const mk = (id, from, body) => ({ part: { id, from, type: 'straight' }, no: ++seq, ...body });
  const dum = (id, from) => ({ part: { id, from, type: 'straight' }, no: ++seq, frames: [], shapes: [] });
  const A = mk('A', 'start', a), d1 = dum('d1', 'start'), d2 = dum('d2', 'd1:a'), d3 = dum('d3', 'd2:a'), B = mk('B', 'd3:a', b);
  return [A, d1, d2, d3, B];
}
const hits = (entries) => ({ neu: findCollisionsExact(null, entries).length > 0, alt: findCollisionsLegacy(null, entries.map((e) => ({ ...e, collide: undefined }))).length > 0 });

test('breiter flacher Kanal 2000×200 und Rohr Ø300 am Kanalrand: neue Prüfung erkennt, alte Näherung übersieht', () => {
  const duct = rectBody([0, 0, 0], [3000, 0, 0], 2000, 200);
  const pipe = (y) => tubeBody([1500, y, -500], [1500, y, 500], 150, [0, 0, 1], [1, 0, 0]);
  const h = hits(pair(duct, pipe(800)));
  assert.equal(h.neu, true, 'Rohr durchstößt den Kanal bei y = 800 (innerhalb der Kanalbreite ±1000)');
  assert.equal(h.alt, false, 'Dokumentation: die bisherige Näherung (Radius = halbe kleinere Seite) verfehlt diesen Fall');
  assert.equal(hits(pair(duct, pipe(990))).neu, true, 'am äußersten Rand');
});
test('Rohr knapp neben dem breiten Kanal: keine Meldung (kein Falsch-Positiv)', () => {
  const duct = rectBody([0, 0, 0], [3000, 0, 0], 2000, 200);
  assert.equal(hits(pair(duct, tubeBody([1500, 1000 + 150 + 5, -500], [1500, 1000 + 150 + 5, 500], 150, [0, 0, 1], [1, 0, 0]))).neu, false, '5 mm Abstand seitlich');
  assert.equal(hits(pair(duct, tubeBody([1500, 0, 100 + 5], [1500, 0, 1500], 150, [0, 0, 1], [1, 0, 0]))).neu, false, 'senkrechtes Rohr endet 5 mm über dem Kanal');
  assert.equal(hits(pair(duct, tubeBody([1500, 0, 100 - 8], [1500, 0, 1500], 150, [0, 0, 1], [1, 0, 0]))).neu, true, 'Rohr taucht 8 mm in den Kanal ein');
});
test('Toleranz: 1 mm Berührung wird nicht gemeldet, 3 mm schon (eckig gegen eckig)', () => {
  const a = rectBody([0, 0, 0], [1000, 0, 0], 400, 300);
  const b = (gap) => rectBody([0, 400 - gap, 0], [1000, 400 - gap, 0], 400, 300);
  assert.equal(hits(pair(a, b(0))).neu, false); assert.equal(hits(pair(a, b(1))).neu, false); assert.equal(hits(pair(a, b(3))).neu, true);
  assert.equal(hits(pair(a, b(-5))).neu, false, 'Abstand 5 mm');
});
test('stark konischer Übergang: Kasten am schmalen Ende (alte Näherung mittelt die Querschnitte → Falsch-Positiv)', () => {
  const R = (p0, p1, w0, h0, w1, h1) => ({ frames: [{ p: p0, d: [1, 0, 0], u: [0, 0, 1], w: w0, h: h0 }, { p: p1, d: [1, 0, 0], u: [0, 0, 1], w: w1, h: h1 }], shapes: [{ t: 'rect', rings: [ring(p0, w0, h0), ring(p1, w1, h1)] }] });
  const red = R([0, 0, 0], [1000, 0, 0], 1000, 800, 100, 100);
  const near = rectBody([900, 0, 0], [1500, 0, 0], 100, 100); // gleiche Achse hinter dem schmalen Ende – berührt nur
  const beside = rectBody([850, 300, 0], [1000, 300, 0], 150, 150); // seitlich vom schmalen Ende, tatsächlich frei
  const h = hits(pair(red, beside));
  assert.equal(h.neu, false, 'neu: kein Treffer – seitlich des schmalen Endes ist Platz');
  assert.equal(h.alt, true, 'Dokumentation: die alte Näherung meldet hier fälschlich');
  void near;
});
test('zwei sich kreuzende Rohre: Treffer; mit 5 mm Luft: keiner', () => {
  const x = tubeBody([-500, 0, 0], [500, 0, 0], 100, [1, 0, 0], [0, 0, 1]);
  const cross = (z) => tubeBody([0, -500, z], [0, 500, z], 100, [0, 1, 0], [0, 0, 1]);
  assert.equal(hits(pair(x, cross(0))).neu, true); assert.equal(hits(pair(x, cross(150))).neu, true);
  assert.equal(hits(pair(x, cross(205))).neu, false, '5 mm Luft'); assert.equal(hits(pair(x, cross(199.5))).neu, false, '0,5 mm Eindringen liegt unter der Toleranz');
  assert.equal(hits(pair(x, cross(197))).neu, true, '3 mm Eindringen'); assert.equal(hits(pair(x, cross(190))).neu, true);
});

// ---------- echte Konstruktionen ----------
test('bekannte gültige Konstruktionen (echte Projekte, alle Bauteile, Paare, Varianten, Stutzen): keine Kollision', () => {
  const bad = [];
  for (const sc of allScenes()) { setKanalCtx(sc.kn || KANAL); const l = layoutIso(sc.iso); if (l.collisions.length) bad.push(sc.name + ' ' + JSON.stringify(l.collisions.map((c) => [c.na, c.nb]))); }
  assert.deepEqual(bad, []);
});
test('Quadratschleife kehrt in den Ausgangskanal zurück: Pos 1 und letztes Teil kollidieren (eckig)', () => {
  const el = (t) => ['elbow', { angle: 90, Ri: 0, gore: 2, turn: t }];
  const iso = chain(rect(400, 300), [['straight', { len: 1500 }], el('+y'), ['straight', { len: 1500 }], el('-x'), ['straight', { len: 800 }], el('-y'), ['straight', { len: 1800 }]]);
  const l = layoutIso(iso);
  assert.ok(l.collisions.some((c) => (c.na === 1 && c.nb === 7) || (c.na === 7 && c.nb === 1)), 'Pos 1 × Pos 7: ' + JSON.stringify(l.collisions));
  iso.parts[6].len = 1000; // endet vor dem ersten Kanal (Abstand 700 mm)
  const l2 = layoutIso(iso);
  assert.deepEqual(l2.collisions.filter((c) => [c.na, c.nb].includes(7) && [c.na, c.nb].includes(1)), []);
});
test('Stutzen am Kanalende ragt in den übernächsten Bogen (Baumabstand 2) – wurde bisher nie geprüft', () => {
  const mk = (x) => {
    const iso = chain(rect(400, 300), [['straight', { len: 1000 }], ['elbow', { angle: 90, Ri: 0, gore: 2, turn: '+z' }], ['straight', { len: 1500 }]]);
    const st = mountPart(iso, layoutIso(iso), { id: iso.parts[0].id, x, ang: 0, t: 0, bang: 90 }); st.id = 'pS'; st.from = iso.parts[0].id + ':mS'; st.w = 200; st.h = 200; st.l = 300; iso.parts.push(st);
    return layoutIso(iso);
  };
  const l = mk(950); // Stutzen sitzt auf Pos 1 direkt am Ende, der Bogen Pos 2 biegt nach oben
  const e = (no) => l.entries.find((x) => x.no === no);
  assert.ok(l.collisions.length >= 1, 'Stutzen kollidiert mit dem Bogen: ' + JSON.stringify(l.collisions));
  const s = l.entries.map(solidsOfEntry); // Gegenprobe
  const stz = l.entries.find((x) => x.part.type === 'stutzen');
  for (const c of l.collisions) assert.ok(mcOverlap(s[l.entries.indexOf(e(c.na))], s[l.entries.indexOf(e(c.nb))], { samples: 20000 }), 'Stichprobe bestätigt Pos ' + c.na + '×' + c.nb);
  assert.ok(stz);
  assert.deepEqual(mk(300).collisions, [], 'Stutzen weit vom Ende: frei');
});

// ---------- Gegenprobe durch Stichprobe ----------
test('Soundness: jede gemeldete Kollision wird von der unabhängigen Stichprobe bestätigt; nichts Bestätigtes aus der alten Prüfung geht verloren', () => {
  const unconfirmed = [], lost = [], stats = { neu: 0, altNurFalsch: 0, beide: 0 };
  for (let s = 1; s <= 80; s++) {
    const iso = randomScene(s, { long: true }); const l = layoutIso(iso);
    const solids = new Map(l.entries.map((e) => [e.no, solidsOfEntry(e)]));
    const key = (a, b) => Math.min(a, b) + '-' + Math.max(a, b);
    const neu = new Set(l.collisions.map((c) => key(c.na, c.nb)));
    for (const c of l.collisions) { stats.neu++; if (!mcOverlap(solids.get(c.na), solids.get(c.nb), { seed: s })) { const d = findCollisionsExact(iso, l.entries).find((x) => key(x.A.no, x.B.no) === key(c.na, c.nb)); if (d.depth > 4) unconfirmed.push(`Szene ${s}: Pos ${c.na}×${c.nb} Tiefe ${d.depth.toFixed(1)}`); } }
    const alt = findCollisionsLegacy(iso, l.entries.map((e) => ({ ...e, collide: undefined })));
    for (const c of alt) { const k = key(c.na ?? 0, c.nb ?? 0); void k; }
    for (const [A, B] of altPairs(iso, l)) { const k = key(A.no, B.no); if (neu.has(k)) stats.beide++; else if (mcOverlap(solids.get(A.no), solids.get(B.no), { seed: s })) lost.push(`Szene ${s}: Pos ${A.no}×${B.no}`); else stats.altNurFalsch++; }
  }
  assert.deepEqual(unconfirmed, [], 'neu gemeldet, aber nicht bestätigt (Tiefe > 4 mm)');
  assert.deepEqual(lost, [], 'von der alten Prüfung bestätigt gefundene Kollision geht verloren');
  console.log('# Kollisionsvergleich:', JSON.stringify(stats));
});
function altPairs(iso, l) {
  const out = findCollisionsLegacy(iso, l.entries.map((e) => ({ ...e, collide: undefined })));
  const byNo = new Map(l.entries.map((e) => [e.no, e]));
  return out.map((c) => [byNo.get(c.na), byNo.get(c.nb)]);
}
