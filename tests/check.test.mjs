// Phase C: Prüfsystem – Fehler/Warnung, fehlende Maße, Hinweise, Korrekturvorschläge
import test from 'node:test';
import assert from 'node:assert/strict';
import { rect, round, chain, addPart, layoutIso, setKanalCtx, checkIso, KANAL, typesFor, mountPart } from './lib/scenes.mjs';
import { entryUndrawn, numProblem, checkAll } from '../src/isoModel.js';
import { allScenes } from './lib/allScenes.mjs';

setKanalCtx(KANAL);
const mk = (k) => (k === 'eckig' ? rect() : round());

test('numProblem: fehlend, keine Zahl, 0, negativ', () => {
  assert.match(numProblem('Länge', undefined), /fehlt/); assert.match(numProblem('Länge', ''), /fehlt/); assert.match(numProblem('Länge', null), /fehlt/);
  assert.match(numProblem('Länge', NaN), /keine gültige Zahl/); assert.match(numProblem('Länge', '12'), /keine gültige Zahl/);
  assert.match(numProblem('Länge', 0), /größer als 0/); assert.match(numProblem('Länge', -3), /größer als 0/);
  assert.equal(numProblem('Länge', 5), null);
  assert.equal(numProblem('Radius', 0, 'zero'), null); assert.match(numProblem('Radius', -1, 'zero'), /nicht negativ/);
});

test('Meldungen: nur Fehler/Warnung, Code, verständlicher Text; alle Referenzszenen unverändert gültig', () => {
  for (const sc of allScenes()) {
    setKanalCtx(sc.kn);
    const lay = layoutIso(sc.iso);
    for (const c of checkIso(sc.iso, lay, sc.kn)) {
      assert.ok(c.lvl === 'err' || c.lvl === 'warn'); assert.ok(c.code); assert.ok(c.text.length > 8);
      assert.ok(!/NaN|undefined|null|\[object/.test(c.text), c.text);
    }
  }
  setKanalCtx(KANAL);
});

// Jede Zahl jedes Standard-Bauteils wird gelöscht / ungültig gemacht. Wenn der Plan dadurch Teile nicht mehr (vollständig) zeichnen kann,
// MUSS die Prüfung das als Fehler mit „undrawn“ melden – es darf kein stilles Weglassen geben.
for (const kind of ['eckig', 'rund']) test(`fehlendes/ungültiges Maß wird immer erkannt (${kind})`, () => {
  const misses = []; let cases = 0, undrawn = 0;
  for (const t of typesFor(kind)) {
    if (t === 'stutzen') continue;
    const base = mk(kind); const p0 = addPart(base, t, 'start');
    for (const [f, v0] of Object.entries(p0)) {
      if (typeof v0 !== 'number') continue;
      for (const bad of [undefined, NaN, '', null, 'x']) {
        const iso = JSON.parse(JSON.stringify(base)); const pt = iso.parts[0]; if (bad === undefined) delete pt[f]; else pt[f] = bad;
        let lay; try { lay = layoutIso(iso); } catch { continue; }
        cases++;
        const e = lay.entries.find((x) => x.part.id === pt.id);
        const list = checkIso(iso, lay, KANAL);
        if (!e) { if (!list.some((c) => c.lvl === 'err')) misses.push(`${kind}:${t}.${f}=${String(bad)} → Teil fehlt, keine Meldung`); continue; }
        if (entryUndrawn(e)) { undrawn++; if (!list.some((c) => c.lvl === 'err' && c.id === pt.id && c.undrawn)) misses.push(`${kind}:${t}.${f}=${String(bad)} → nicht gezeichnet, nicht gemeldet`); }
      }
    }
  }
  assert.ok(cases > 50 && undrawn > 5, `Fälle ${cases}, nicht gezeichnet ${undrawn}`);
  assert.deepEqual(misses, []);
});

test('Stutzen: fehlende Maße werden gemeldet', () => {
  const iso = rect(); const h = addPart(iso, 'straight', 'start');
  const st = mountPart(iso, layoutIso(iso), { id: h.id, x: 300, ang: 0, t: 0, bang: 90 }); st.id = 'pS'; st.from = h.id + ':mS'; iso.parts.push(st);
  for (const [f, v] of [['l', undefined], ['l', 0], ['w', NaN], ['h', 0]]) {
    const i2 = JSON.parse(JSON.stringify(iso)); const s2 = i2.parts.find((q) => q.id === 'pS'); if (v === undefined) delete s2[f]; else s2[f] = v;
    const list = checkIso(i2, layoutIso(i2), KANAL);
    assert.ok(list.some((c) => c.lvl === 'err' && c.id === 'pS'), `${f}=${v}`);
  }
});

// ---------- Korrekturvorschläge ----------
const fixesOf = (iso) => checkIso(iso, layoutIso(iso), KANAL).filter((c) => c.fix);
function applyFix(iso, c) { const out = JSON.parse(JSON.stringify(iso)); const pt = out.parts.find((q) => q.id === c.id); Object.assign(pt, c.fix.patch); return out; }

test('Korrekturvorschlag ändert nichts von selbst: Prüfung ist rein lesend', () => {
  const iso = rect(); chain(iso, [['straight', {}], ['tee', { len: 800, bpos: 5000 }]]);
  const before = JSON.stringify(iso); const lay = layoutIso(iso); checkIso(iso, lay, KANAL); checkAll([iso], KANAL);
  assert.equal(JSON.stringify(iso), before);
});
test('Vorschlag T-Stück: Abzweig außerhalb → vorher/nachher beschrieben, nach Anwendung kein Fehler mehr, nur das genannte Feld geändert', () => {
  const iso = rect(); chain(iso, [['tee', { len: 800, bpos: 5000 }]]);
  const f = fixesOf(iso); assert.equal(f.length, 1);
  const c = f[0]; assert.deepEqual(Object.keys(c.fix.patch), ['bpos']); assert.equal(c.fix.changes[0].from, 5000); assert.equal(c.fix.changes[0].to, 800);
  const fixed = applyFix(iso, c); assert.equal(fixed.parts[0].bpos, 800);
  assert.ok(!checkIso(fixed, layoutIso(fixed), KANAL).some((x) => x.code === 'lage'));
  assert.equal(iso.parts[0].bpos, 5000, 'Original unverändert');
});
test('Vorschlag Hosenstück: Winkel > 80° → 80°', () => {
  const iso = rect(600, 500); chain(iso, [['hose', { aa: 120 }]]);
  const f = fixesOf(iso); assert.equal(f.length, 1); assert.deepEqual(f[0].fix.patch, { aa: 80 });
  const fixed = applyFix(iso, f[0]); assert.ok(!checkIso(fixed, layoutIso(fixed), KANAL).some((x) => /Winkel/.test(x.text)));
});
test('Vorschlag Stutzen: außerhalb des Wirtsteils → auf das Ende setzen; on-Objekt bleibt sonst gleich', () => {
  const iso = rect(); const h = addPart(iso, 'straight', 'start');
  const st = mountPart(iso, layoutIso(iso), { id: h.id, x: 300, ang: 90, t: 0, bang: 45 }); st.id = 'pS'; st.from = h.id + ':mS'; st.on = { ...st.on, x: 5000 }; iso.parts.push(st);
  const f = fixesOf(iso); assert.equal(f.length, 1);
  const c = f[0]; assert.equal(c.fix.changes[0].to, 1000);
  const fixed = applyFix(iso, c); const on = fixed.parts.find((q) => q.id === 'pS').on;
  assert.equal(on.x, 1000); assert.equal(on.ang, 90); assert.equal(on.bang, 45);
  assert.ok(!checkIso(fixed, layoutIso(fixed), KANAL).some((x) => x.code === 'lage'));
});
test('Vorschlag Abflachung: Tiefe > 90 % Ø → gezeichneter Wert', () => {
  const iso = round(200); chain(iso, [['flat', { len: 300, ft: 500 }]]);
  const f = fixesOf(iso); assert.equal(f.length, 1); assert.equal(f[0].fix.patch.ft, 180);
});
test('Keine Vorschläge, die neue Zahlen erfinden: ohne gültige Ableitung gibt es nur Hinweistexte', () => {
  const iso = round(200); chain(iso, [['straight', { len: 0 }], ['elbow', { angle: 90, R: 50 }]]);
  const list = checkIso(iso, layoutIso(iso), KANAL);
  assert.ok(list.some((c) => c.lvl === 'err')); assert.ok(list.every((c) => !c.fix), 'Länge/Radius: kein automatischer Wert'); assert.ok(list.every((c) => c.hint));
});

test('Fehlendes Teil (Anschluss weg) und Startquerschnitt: als „fehlt im Plan“ gemeldet', () => {
  const iso = rect(); chain(iso, [['straight', {}], ['straight', {}]]); iso.parts[1].from = 'gibtesnicht:a';
  const list = checkIso(iso, layoutIso(iso), KANAL); assert.ok(list.some((c) => c.lvl === 'err' && c.undrawn && c.code === 'anschluss'));
  const i2 = rect(); i2.size = { w: 0, h: 300 }; assert.ok(checkIso(i2, layoutIso(i2), KANAL).some((c) => c.undrawn && c.lvl === 'err'));
});
