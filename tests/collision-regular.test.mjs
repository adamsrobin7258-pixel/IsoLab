// Phase C, Auftrag 1: Die Kollisionsprüfung darf an regulären Verbindungen keine falschen Meldungen erzeugen.
// (a) jedes Teil an jedem Ausgang jedes Teils (auch Abzweige, Hosenäste), mit allen Drehrichtungen, auch auf gedrehten Hauptleitungen: keine Meldung.
// (b) zufällige längere Ketten: jede Meldung muss von der unabhängigen Stichprobe (Monte Carlo) bestätigt werden (Ausnahme: Eindringtiefe ≤ 2 mm, also an der Toleranzgrenze).
import test from 'node:test';
import assert from 'node:assert/strict';
import { rect, round, addPart, layoutIso, setKanalCtx, KANAL, typesFor, turnOptions } from './lib/scenes.mjs';
import { solidsOfEntry, mcOverlap } from './lib/oracle.mjs';
import { rng } from './lib/random.mjs';
import { piecesOf, hullOf, penetration } from '../src/collide.js';

setKanalCtx(KANAL);
const mk = (k) => (k === 'eckig' ? rect() : round());
const PRE = { gerade: [], bogen90y: [['elbow', { angle: 90, turn: '+y' }]], bogen45: [['elbow', { angle: 45 }]], bogen60z: [['elbow', { angle: 60, turn: '-z' }]] };
const NOT_CHILD = new Set(['stutzen']);

function depth(A, B) { let m = 0; for (const pa of piecesOf(A)) for (const pb of piecesOf(B)) { const ha = hullOf(pa), hb = hullOf(pb); if (ha.flat || hb.flat) continue; m = Math.max(m, penetration(ha, hb, 0)); } return m; }

for (const kind of ['eckig', 'rund']) for (const pre of Object.keys(PRE)) {
  test(`reguläre Verbindungen ohne Kollisionsmeldung: ${kind}, davor ${pre}`, () => {
    let count = 0; const fails = [];
    const iso0 = mk(kind); let from = 'start';
    for (const [t, o] of PRE[pre]) { const p = addPart(iso0, t, from, o); from = p.id + ':a'; }
    const tos = turnOptions(layoutIso(iso0).ports.get(from).d);
    for (const t1 of typesFor(kind).filter((t) => !NOT_CHILD.has(t))) for (const tu1 of [null, ...tos.slice(0, 3)]) {
      const iso1 = JSON.parse(JSON.stringify(iso0)); const a = addPart(iso1, t1, from, tu1 ? { turn: tu1 } : {});
      const lay1 = layoutIso(iso1);
      for (const k of [...lay1.ports.keys()].filter((q) => q.startsWith(a.id + ':'))) {
        const kp = lay1.ports.get(k), ck = kp.size.D != null ? 'rund' : 'eckig';
        for (const t2 of typesFor(ck).filter((t) => !NOT_CHILD.has(t))) for (const tu2 of [null, ...turnOptions(kp.d).slice(0, 2)]) {
          const iso2 = JSON.parse(JSON.stringify(iso1)); addPart(iso2, t2, k, tu2 ? { turn: tu2 } : {});
          const lay = layoutIso(iso2); count++;
          if (lay.collisions.length) fails.push(`${t1}[${tu1 || ''}]>${k.split(':')[1]}>${t2}[${tu2 || ''}]`);
        }
      }
    }
    assert.ok(count > 100, 'genug Fälle geprüft: ' + count);
    assert.deepEqual(fails, [], `${fails.length} von ${count} regulären Verbindungen mit Kollisionsmeldung`);
  });
}

test('zufällige Ketten (Abzweige, Hosen, Übergänge): jede Meldung ist durch die Stichprobe bestätigt', () => {
  const R = rng(77), pick = (a) => a[Math.floor(R() * a.length)];
  let scenes = 0, withHits = 0; const unconfirmed = [];
  for (let n = 0; n < 250; n++) {
    const kind = R() < 0.5 ? 'eckig' : 'rund', iso = mk(kind), desc = [];
    let ports = ['start'];
    for (let i = 0, depthN = 3 + Math.floor(R() * 4); i < depthN; i++) {
      const lay = layoutIso(iso), from = pick(ports), port = lay.ports.get(from); if (!port) break;
      const ck = port.size.D != null ? 'rund' : 'eckig';
      const t = pick(typesFor(ck).filter((x) => !['stutzen', 'cap', 'kappe', 'tank'].includes(x)));
      const over = R() < 0.6 ? { turn: pick(turnOptions(port.d)) } : {};
      const p = addPart(iso, t, from, over); desc.push(t + (over.turn || ''));
      const l2 = layoutIso(iso); ports = [...l2.ports.keys()].filter((q) => q.startsWith(p.id + ':')); if (!ports.length) ports = ['start'];
    }
    const lay = layoutIso(iso); scenes++;
    if (!lay.collisions.length) continue; withHits++;
    for (const c of lay.collisions) {
      const A = lay.entries.find((e) => e.part.id === c.a), B = lay.entries.find((e) => e.part.id === c.b);
      if (!mcOverlap(solidsOfEntry(A), solidsOfEntry(B), { samples: 20000, margin: 0.5 }) && depth(A, B) > 2) unconfirmed.push(`${kind} ${desc.join('>')} ${c.na}-${c.nb}`);
    }
  }
  assert.ok(scenes >= 200);
  assert.deepEqual(unconfirmed, [], 'unbestätigte Meldungen (Eindringtiefe > 2 mm)');
});
