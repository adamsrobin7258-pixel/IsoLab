// Vergleich mit den gesicherten Referenzwerten (Stand v142, vor Phase B).
// Abweichungen müssen fachlich erklärt sein; erst dann Referenz neu erzeugen: npm run test:baseline
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildSets } from './lib/baselineSets.mjs';

const dir = path.join(process.cwd(), 'tests', 'baseline');
const TOL = 0.011; // Referenz ist auf 0,01 mm gerundet

function diff(a, b, p, out) {
  if (out.length > 8) return;
  if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > TOL) out.push(`${p}: ${b} → ${a}`); return; }
  if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) { out.push(`${p}: Länge ${b.length} → ${a.length}`); return; } a.forEach((x, i) => diff(x, b[i], `${p}[${i}]`, out)); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${p}.${k}`, out); return; }
  if (a !== b) out.push(`${p}: ${JSON.stringify(b)} → ${JSON.stringify(a)}`);
}

const now = buildSets();
for (const [set, scenes] of Object.entries(now)) {
  const ref = JSON.parse(fs.readFileSync(path.join(dir, set + '.json'), 'utf8'));
  test(`Referenz ${set}: gleiche Szenen wie gesichert`, () => assert.deepEqual(Object.keys(scenes).sort(), Object.keys(ref).sort()));
  for (const [name, snap] of Object.entries(scenes)) {
    test(`Referenz ${set} | ${name}`, () => {
      const out = []; diff(JSON.parse(JSON.stringify(snap)), ref[name], '', out);
      assert.deepEqual(out, [], 'Abweichung zur gesicherten Referenz:\n' + out.join('\n'));
    });
  }
}
