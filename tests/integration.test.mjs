// Ursprüngliche Prüfskripte h5 / h7 / h21 (tests/integration/): PDF-Erzeugung quer durch alle Bauteil-/Stutzen-Kombinationen.
// Die Skripte sind unverändert (nur Pfade), laufen hier gebündelt wie die App und werden an ihrer letzten Ausgabezeile bewertet.
//   h5  : Stutzen auf jedem Wirtsteil (2 Winkel × Stehfalz × Naht × 3 Lagen) → PDF mit Einzelblättern, erwartet „ok 312“
//   h7  : Zufallsketten mit Stutzen → PDF, erwartet „ok 150“ (keine Fehlerzeilen danach)
//   h21 : Kantung-Varianten, Zeichnung + PDF, erwartet „pdf ok []“ (keine PDF-Warnungen)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd(), outDir = path.join(root, 'tests', '.build', 'h');
const CASES = { h5: 'ok 312', h7: 'ok 150', h21: 'pdf ok []' };

for (const [name, expected] of Object.entries(CASES)) {
  test(`Skript ${name}: letzte Zeile „${expected}“, keine Fehlerzeilen`, async () => {
    fs.mkdirSync(outDir, { recursive: true });
    const out = path.join(outDir, name + '.mjs');
    const b = spawnSync(path.join(root, 'node_modules', '.bin', 'esbuild'), [path.join(root, 'tests', 'integration', name + '.mjs'), '--bundle', '--platform=node', '--format=esm', '--outfile=' + out, '--log-level=error', '--external:jspdf', '--external:html2canvas', '--external:@capacitor/*'], { encoding: 'utf8' });
    assert.equal(b.status, 0, 'esbuild: ' + b.stderr.slice(0, 400));
    const r = spawnSync('node', [out], { cwd: root, encoding: 'utf8', timeout: 280000 });
    assert.equal(r.status, 0, r.stderr.slice(0, 400));
    const lines = r.stdout.trim().split('\n').filter(Boolean);
    assert.equal(lines[lines.length - 1], expected, 'Ausgabe:\n' + lines.slice(-6).join('\n'));
    assert.ok(!lines.some((l) => /FEHLER/.test(l)), 'Fehlerzeilen:\n' + lines.filter((l) => /FEHLER/.test(l)).slice(0, 5).join('\n'));
  });
}
