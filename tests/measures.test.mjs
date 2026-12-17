// Maß- und Zuschnittberechnung gegen unabhängig gerechnete Werte
import test from 'node:test';
import assert from 'node:assert/strict';
import { rect, round, chain, layoutIso, setKanalCtx, KANAL, zuschnitt, partFacts, partArea, defaultKanal } from './lib/scenes.mjs';
import { allScenes } from './lib/allScenes.mjs';

const kn = (corners, extra = {}) => ({ ...defaultKanal(), corners, ...extra });
const C = (t, ov = 20) => ({ t, ov });

test('Zuschnitt Kanal: Deckel/Boden/Seiten bei allen Eckenarten', () => {
  const sz = { w: 400, h: 300 };
  // alle stumpf: keine Zugabe
  assert.deepEqual(zuschnitt(sz, kn([C('stumpf'), C('stumpf'), C('stumpf'), C('stumpf')])), { Deckel: 400, Boden: 400, 'Seite rechts': 300, 'Seite links': 300 });
  // Deckel/Boden gehen über die Seiten (h-…): Zugabe links+rechts an Deckel und Boden
  assert.deepEqual(zuschnitt(sz, kn([C('h-aussen'), C('h-aussen'), C('h-innen'), C('h-innen')])), { Deckel: 440, Boden: 440, 'Seite rechts': 300, 'Seite links': 300 });
  // Seiten gehen über Deckel/Boden (s-…)
  assert.deepEqual(zuschnitt(sz, kn([C('s-aussen'), C('s-aussen'), C('s-innen'), C('s-innen')])), { Deckel: 400, Boden: 400, 'Seite rechts': 340, 'Seite links': 340 });
  // gemischt: Ecke 1 (oben rechts) Seite, Ecke 2 (oben links) Deckel, Ecke 3 stumpf, Ecke 4 Deckel mit 35
  assert.deepEqual(zuschnitt(sz, kn([C('s-aussen', 20), C('h-aussen', 20), C('stumpf'), C('h-innen', 35)])), { Deckel: 400 + 20, Boden: 400 + 35, 'Seite rechts': 300 + 20, 'Seite links': 300 });
});

test('Teilefakten gerader Kanal eckig: Umfang, Länge, Zuschnitt = zuschnitt() × Länge', () => {
  const k = kn([C('h-aussen'), C('h-aussen'), C('h-innen'), C('h-innen')], { stehfalz: false });
  setKanalCtx(k);
  const iso = chain(rect(400, 300), [['straight', { len: 1234 }]]); const l = layoutIso(iso); const f = new Map(partFacts(iso, l.entries[0], k, l));
  assert.equal(f.get('Eintritt B × H'), '400 × 300'); assert.equal(f.get('Umfang Eintritt'), String(2 * (400 + 300))); assert.equal(f.get('Länge'), '1234');
  const z = zuschnitt({ w: 400, h: 300 }, k);
  assert.equal(f.get('Zuschnitt Deckel × Länge'), `${z.Deckel} × 1234`); assert.equal(f.get('Zuschnitt Seite rechts × Länge'), `${z['Seite rechts']} × 1234`);
});
test('Teilefakten gerades Rohr: Umfang = π·D (0,1 mm), Fläche = π·D·L', () => {
  setKanalCtx(KANAL);
  const iso = chain(round(250), [['straight', { len: 777 }]]); const l = layoutIso(iso); const f = new Map(partFacts(iso, l.entries[0], KANAL, l));
  assert.equal(f.get('Durchmesser Eintritt'), 'Ø250'); assert.equal(Number(f.get('Umfang Eintritt')), Math.round(Math.PI * 250 * 10) / 10);
  assert.ok(Math.abs(partArea(l.entries[0]) - Math.PI * 250 * 777) < 1);
});
test('Fläche gerader eckiger Kanal = Umfang × Länge', () => {
  setKanalCtx(KANAL); const iso = chain(rect(400, 300), [['straight', { len: 1000 }]]);
  assert.equal(partArea(layoutIso(iso).entries[0]), 2 * (400 + 300) * 1000);
});

test('Maßtexte aller Szenen: „B n“/„H n“ nennen die Querschnittsmaße des Bauteils', () => {
  const bad = [];
  for (const sc of allScenes()) {
    setKanalCtx(sc.kn || KANAL); const l = layoutIso(sc.iso);
    for (const e of l.entries) {
      const sizes = new Set([e.pin.size, ...Object.values(e.ports || {}).map((p) => p.size), ...(e.frames || []).map((f) => ({ w: f.w, h: f.h, D: f.r ? 2 * f.r : undefined }))].flatMap((s) => [s?.w, s?.h, s?.D]).filter((x) => x != null).map(Math.round));
      for (const d of e.dims || []) { const m = /^([BH]) (\d+)$/.exec(d.text); if (m && !sizes.has(Number(m[2]))) bad.push(`${sc.name} Pos ${e.no}: ${d.text}`); }
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
});
test('Alle Längenmaße der Szenen stimmen mit der Geometrie überein (Längs-, Abzweig-, Astlängen)', () => {
  const bad = [];
  for (const sc of allScenes()) {
    setKanalCtx(sc.kn || KANAL); const l = layoutIso(sc.iso);
    for (const e of l.entries) for (const dm of [e.dim, e.dim2]) { if (!dm) continue; const t = Number(dm.text); const dist = Math.hypot(dm.a[0] - dm.b[0], dm.a[1] - dm.b[1], dm.a[2] - dm.b[2]); if (Number.isFinite(t) && Math.abs(dist - t) > 1) bad.push(`${sc.name} Pos ${e.no}: ${dm.text} ≠ ${dist.toFixed(1)}`); }
  }
  assert.deepEqual(bad.slice(0, 10), []);
});
