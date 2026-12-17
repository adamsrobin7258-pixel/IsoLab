// Allgemeingültige Eigenschaften, die für JEDE Szene gelten müssen (echte Projekte, Einzelteile, Paare, Varianten, Stutzen).
import test from 'node:test';
import assert from 'node:assert/strict';
import { allScenes } from './lib/allScenes.mjs';
import { geometryProblems } from './lib/invariants.mjs';

for (const sc of allScenes()) {
  test(`Invarianten: ${sc.name}`, () => {
    const bad = geometryProblems(sc.iso, sc.kn);
    assert.deepEqual(bad, [], sc.name + '\n' + bad.slice(0, 15).join('\n'));
  });
}
