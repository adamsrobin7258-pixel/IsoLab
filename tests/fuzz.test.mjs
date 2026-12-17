// Zufallstest: 2000 reproduzierbare Szenen (Startwert = Nummer). Jede muss rechtwinklige, endliche Geometrie liefern.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomScene } from './lib/random.mjs';
import { geometryProblems } from './lib/invariants.mjs';

test('Zufallsszenen 1–2000: Geometrie-Invarianten', () => {
  const fails = [];
  for (let s = 1; s <= 2000; s++) {
    let pr;
    try { pr = geometryProblems(randomScene(s)); } catch (e) { pr = ['Ausnahme: ' + e.message]; }
    if (pr.length) fails.push(`Startwert ${s}: ${pr[0]}`);
  }
  assert.deepEqual(fails, [], fails.slice(0, 10).join('\n'));
});
