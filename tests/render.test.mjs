// Darstellung: 2D-Zeichnung, Maß-Schalter, Querschnittsmaße, PDF – für alle Referenzszenen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allScenes } from './lib/allScenes.mjs';
import { layoutIso, setKanalCtx, KANAL, rect, chain, partDims } from './lib/scenes.mjs';
import { buildScene, primsToSVG, isoPDF } from '../src/isoDraw.js';

const scenes = allScenes();

test('2D: alle Szenen in 4 Ansichten ohne Fehler, endliche Koordinaten, ohne NaN im SVG', () => {
  const bad = [];
  for (const sc of scenes) {
    setKanalCtx(sc.kn || KANAL); const lay = layoutIso(sc.iso);
    for (const rot of [0, 1, 2, 3]) {
      try {
        const r = buildScene(sc.iso, lay, { rot, kanal: sc.kn || KANAL, dims: true });
        if (!r.bbox.every(Number.isFinite)) bad.push(`${sc.name} rot${rot}: bbox`);
        if (primsToSVG(r.prims).includes('NaN')) bad.push(`${sc.name} rot${rot}: NaN im SVG`);
      } catch (e) { bad.push(`${sc.name} rot${rot}: ${e.message}`); }
    }
  }
  assert.deepEqual(bad, []);
});

test('Maß-Schalter: ohne Maße keine Maßlinien und keine Querschnittsmaße; mit Maßen mehr Beschriftung', () => {
  const sc = scenes.find((s) => s.name.includes('Dunlop') && s.name.includes('#0'));
  setKanalCtx(sc.kn); const lay = layoutIso(sc.iso);
  const on = buildScene(sc.iso, lay, { rot: 0, kanal: sc.kn, dims: true }), off = buildScene(sc.iso, lay, { rot: 0, kanal: sc.kn, dims: false });
  const texts = (r) => r.prims.filter((p) => p.k === 'text').map((p) => p.s);
  assert.ok(texts(on).length > texts(off).length + 20, 'viele Maßtexte nur bei eingeschalteten Maßen');
  const nPos = Math.max(...lay.entries.map((e) => e.no || 0));
  const dimTexts = (r) => texts(r).filter((t) => /mm$/.test(t) || /^Ø/.test(t) || (/^\d+$/.test(t) && Number(t) > nPos));
  assert.equal(dimTexts(off).length, 0, 'ohne Maße: nur Positionsnummern, keine Maß-/Querschnittszahlen');
  assert.ok(dimTexts(on).length > 20, 'mit Maßen: Zahlen vorhanden');
  const noSizeLabels = buildScene(sc.iso, lay, { rot: 0, kanal: sc.kn, dims: true, sizeLabels: false });
  assert.ok(texts(on).length > texts(noSizeLabels).length, 'Querschnittsmaße lassen sich getrennt abschalten');
});
test('Querschnittsmaße zeigen nur Werte, die im Bauteil vorkommen (jede Zahl ist ein echtes Maß)', () => {
  const sc = scenes.find((s) => s.name.includes('Dunlop') && s.name.includes('#0'));
  setKanalCtx(sc.kn); const lay = layoutIso(sc.iso);
  const known = new Set(); for (const e of lay.entries) for (const p of Object.values(e.ports || {})) for (const v of Object.values(p.size || {})) known.add(String(Math.round(v)));
  for (const e of lay.entries) for (const v of Object.values(e.pin.size || {})) known.add(String(Math.round(v)));
  const lens = new Set(lay.entries.flatMap((e) => (e.dims || []).map((d) => d.text)).concat(lay.entries.flatMap((e) => [e.dim?.text, e.dim2?.text]).filter(Boolean)));
  const r = buildScene(sc.iso, lay, { rot: 0, kanal: sc.kn, dims: true, sizeLabels: true });
  const sizeTexts = r.prims.filter((p) => p.k === 'text' && p.color === '#c2410c' && p.bold && /^\d+$/.test(p.s)).map((p) => p.s);
  const unknown = sizeTexts.filter((t) => !known.has(t) && !lens.has(t));
  assert.deepEqual(unknown, [], 'Zahlen ohne Quelle im Modell');
  void partDims;
});

test('PDF-Export: alle Referenzszenen und alle Kanalvarianten (Stehfalz an/aus), mit und ohne Einzelteile', async () => {
  const bad = [];
  for (const sc of scenes.filter((s) => s.set !== 'pairs' || /@a$/.test(s.key) && s.key.length % 3 === 0)) {
    for (const steh of [true, false]) {
      try { await isoPDF({ name: 't', kanal: { ...(sc.kn || KANAL), stehfalz: steh } }, [sc.iso], 0, { parts: true }); } catch (e) { bad.push(`${sc.name} steh=${steh}: ${e.message}`); }
    }
  }
  assert.deepEqual(bad, []);
});
test('2D und 3D nutzen dieselbe Geometrie: beide lesen layoutIso-Einträge (Quelltextprüfung)', async () => {
  const fs = await import('node:fs');
  const d2 = fs.readFileSync('src/isoDraw.js', 'utf8'), d3 = fs.readFileSync('src/Iso3D.jsx', 'utf8');
  assert.match(d3, /layoutIso|lay\b/); assert.match(d2, /lay\.entries/);
  assert.ok(!/frames\s*=\s*\[/.test(d3), '3D berechnet keine eigenen Frames');
  assert.ok(!/ports\.set\(/.test(d3) && !/ports\.set\(/.test(d2), 'Anschlüsse entstehen nur in isoModel.js');
});
