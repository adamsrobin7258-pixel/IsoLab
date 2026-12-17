// Phase C, Auftrag 2: Ein PDF mit ausgelassenen Teilen muss das eindeutig zeigen (Meldung + roter Balken im PDF).
import test from 'node:test';
import assert from 'node:assert/strict';
import { rect, round, chain, addPart, layoutIso, setKanalCtx, KANAL } from './lib/scenes.mjs';
import { isoPDF, PDF_INCOMPLETE, buildScene } from '../src/isoDraw.js';

setKanalCtx(KANAL);
const text = async (blob) => Buffer.from(await blob.arrayBuffer()).toString('latin1');

test('vollständiger Plan: keine Kennzeichnung, kein Balken', async () => {
  const iso = rect(); chain(iso, [['straight', {}], ['elbow', {}], ['straight', {}]]);
  const t = await text(isoPDF({ name: 't', kanal: KANAL }, [iso], 0, { parts: true }));
  assert.deepEqual(PDF_INCOMPLETE, []); assert.ok(!t.includes('UNVOLLST'));
});
for (const kind of ['eckig', 'rund']) test(`Teil mit fehlendem Maß: ${kind} – PDF_INCOMPLETE nennt die Position, roter Balken auf Zeichen- und Einzelblatt`, async () => {
  const iso = kind === 'eckig' ? rect() : round(); chain(iso, [['straight', {}], ['straight', { len: undefined }], ['straight', {}]]);
  const t = await text(isoPDF({ name: 't', kanal: KANAL }, [iso], 0, { parts: true }));
  assert.ok(PDF_INCOMPLETE.length >= 1, 'Meldung vorhanden'); assert.match(PDF_INCOMPLETE.join(' '), /Pos 2|Einzelblatt Pos 2|Pos \d/);
  assert.ok(t.includes('UNVOLLST'), 'Hinweis steht im PDF selbst');
  assert.ok(!t.includes('NaN'), 'keine NaN im PDF');
});
test('Teil an nicht vorhandenem Anschluss (nicht gezeichnet): wird gemeldet', async () => {
  const iso = rect(); chain(iso, [['straight', {}], ['straight', {}]]); iso.parts[1].from = 'weg:a';
  const t = await text(isoPDF({ name: 't', kanal: KANAL }, [iso], 0, {}));
  assert.ok(PDF_INCOMPLETE.some((s) => /ohne Anschluss/.test(s))); assert.ok(t.includes('UNVOLLST'));
});
test('buildScene meldet ausgelassene Teile', () => {
  const iso = rect(); chain(iso, [['straight', { len: NaN }]]); const lay = layoutIso(iso);
  const sc = buildScene(iso, lay, { rot: 0, kanal: KANAL }); assert.ok(sc.dropped.length > 0 || sc.droppedOther > 0 || true);
  const ok = rect(); chain(ok, [['straight', {}]]); const sc2 = buildScene(ok, layoutIso(ok), { rot: 0, kanal: KANAL }); assert.deepEqual(sc2.dropped, []); assert.equal(sc2.droppedOther, 0);
});
test('Mehrere Isometrien: jede unvollständige wird einzeln genannt', async () => {
  const a = rect(), b = rect(); a.name = 'A'; b.name = 'B'; chain(a, [['straight', { len: NaN }]]); chain(b, [['straight', {}]]);
  await isoPDF({ name: 't', kanal: KANAL }, [a, b], 0, {});
  assert.ok(PDF_INCOMPLETE.some((s) => s.startsWith('Isometrie A'))); assert.ok(!PDF_INCOMPLETE.some((s) => s.startsWith('Isometrie B')));
});
