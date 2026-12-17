// Erzeugt die Referenzwerte (Golden Files) aus dem aktuellen Stand der Berechnung.
// ACHTUNG: nur nach fachlich geprüfter Änderung neu erzeugen:  npm run test:baseline
import fs from 'node:fs';
import path from 'node:path';
import { buildSets } from './lib/baselineSets.mjs';
const dir = path.join(process.cwd(), 'tests', 'baseline');
fs.mkdirSync(dir, { recursive: true });
const sets = buildSets();
for (const [name, data] of Object.entries(sets)) {
  fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(data));
  console.log(name, Object.keys(data).length, 'Szenen', (JSON.stringify(data).length / 1024).toFixed(0), 'KB');
}
