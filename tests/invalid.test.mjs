// Ungültige und extreme Eingaben: nichts darf abstürzen, der Bildausschnitt bleibt endlich, offensichtlich ungültige Werte werden gemeldet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BAD } from './lib/invalid.mjs';
import { rect, round, chain, addPart, layoutIso, checkIso, setKanalCtx, KANAL, mountPart } from './lib/scenes.mjs';
import { buildScene, primsToSVG, isoPDF } from '../src/isoDraw.js';

setKanalCtx(KANAL);

// Bekannte Lücken der Prüfung (keine mehr seit Phase C).
const GAPS = new Set([]);

for (const kind of ['eckig', 'rund']) for (const [type, list] of Object.entries(BAD[kind])) for (const [over, expectErr] of list) {
  const key = `${kind}:${type}${JSON.stringify(over)}`;
  test(`ungültig/extrem: ${key}`, { todo: GAPS.has(key) ? 'Phase C: Prüfung meldet diesen Wert noch nicht' : false }, () => {
    const iso = kind === 'eckig' ? rect() : round();
    chain(iso, [[type, over]]);
    const lay = layoutIso(iso); // darf nicht abstürzen
    const checks = checkIso(iso, lay, KANAL);
    for (const rot of [0, 1, 2, 3]) {
      const sc = buildScene(iso, lay, { rot, kanal: KANAL, dims: true });
      assert.ok(sc.bbox.every(Number.isFinite), 'Bildausschnitt endlich, Drehung ' + rot);
      assert.ok(!primsToSVG(sc.prims).includes('NaN'), 'SVG ohne NaN, Drehung ' + rot);
    }
    if (expectErr === true) assert.ok(checks.some((c) => c.lvl === 'err'), 'ungültiger Wert muss als Fehler gemeldet werden: ' + JSON.stringify(over));
    if (expectErr === 'warn') assert.ok(checks.some((c) => c.lvl === 'warn' || c.lvl === 'err'), 'auffälliger Wert muss gemeldet werden: ' + JSON.stringify(over));
    for (const c of checks) { assert.ok(['err', 'warn'].includes(c.lvl)); assert.ok(c.code, 'jede Meldung hat einen Code'); assert.ok(!/NaN|undefined|null/.test(c.text), 'Text ohne technische Platzhalter: ' + c.text); }
  });
}

test('verwaiste Teile und doppelte Kennungen stürzen nicht ab und werden gemeldet', () => {
  const iso = rect(); chain(iso, [['straight', {}]]);
  iso.parts.push({ id: 'x1', type: 'straight', from: 'gibtsnicht:a', len: 100 });
  const l = layoutIso(iso); const c = checkIso(iso, l, KANAL);
  assert.ok(c.some((q) => q.lvl === 'err' && /nicht \(mehr\) vorhandenen Anschluss/.test(q.text)));
  const iso2 = rect(); chain(iso2, [['straight', { len: 500 }]]); iso2.parts.push({ ...iso2.parts[0] }); // gleiche Kennung und gleicher Anschluss
  const c2 = checkIso(iso2, layoutIso(iso2), KANAL);
  assert.ok(c2.some((q) => q.lvl === 'err'), 'doppelt belegter Anschluss: ' + JSON.stringify(c2));
});
test('leere Isometrie und Startquerschnitt 0', () => {
  for (const iso of [rect(0, 0), round(0), rect(-5, 300)]) {
    const l = layoutIso(iso); assert.ok(checkIso(iso, l, KANAL).some((c) => c.lvl === 'err' && /Startquerschnitt/.test(c.text)));
    assert.ok(buildScene(iso, l, { rot: 0, kanal: KANAL }).bbox.every(Number.isFinite));
  }
  const e = rect(); assert.deepEqual(layoutIso(e).entries, []);
});
test('Stutzen außerhalb des Wirtsteils und mit Maß 0 wird als Fehler gemeldet', () => {
  const iso = chain(rect(), [['straight', { len: 500 }]]);
  const st = mountPart(iso, layoutIso(iso), { id: iso.parts[0].id, x: 100, ang: 0, t: 0, bang: 90 }); st.id = 'pS'; st.from = iso.parts[0].id + ':mS'; iso.parts.push(st);
  st.on.x = 900; assert.ok(checkIso(iso, layoutIso(iso), KANAL).some((c) => c.lvl === 'err' && /außerhalb/.test(c.text)));
  st.on.x = 100; st.l = 0; assert.ok(checkIso(iso, layoutIso(iso), KANAL).some((c) => c.lvl === 'err'));
  st.l = 150; st.w = 0; assert.ok(checkIso(iso, layoutIso(iso), KANAL).some((c) => c.lvl === 'err'));
});
test('Behälter ohne Maße bekommt Standardwerte und stürzt nicht ab', () => {
  const iso = round(300); const t = addPart(iso, 'tank', 'start'); t.Dc = 0;
  const l = layoutIso(iso); assert.ok(l.entries.length === 1);
  assert.ok(buildScene(iso, l, { rot: 0, kanal: KANAL }).bbox.every(Number.isFinite));
});
test('PDF-Export mit ungültigen Teilen stürzt nicht ab', async () => {
  const iso = rect(); chain(iso, [['straight', { len: NaN }], ['elbow', { angle: 400, Ri: -1 }], ['reducer', { len: 0, w2: 0 }]]);
  await isoPDF({ name: 't', kanal: KANAL }, [iso], 0, { parts: true });
});
