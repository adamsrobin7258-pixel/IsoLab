// Testlauf: bündelt alle tests/*.test.mjs mit esbuild (wie die App) und startet sie mit dem Node-Testrunner.
//   npm test                  alle Tests
//   npm test -- geometry      nur Dateien mit diesem Namensteil
//   npm run test:baseline     Referenzwerte neu erzeugen (nur nach fachlicher Prüfung!)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';

const root = process.cwd();
const out = path.join(root, 'tests', '.build');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
const baseline = args.includes('--baseline');
const filter = args.filter((a) => !a.startsWith('--'));
const files = baseline ? ['tests/baseline.mjs'] : fs.readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.test.mjs') && (!filter.length || filter.some((q) => f.includes(q)))).map((f) => 'tests/' + f);
await build({
  entryPoints: files, bundle: true, platform: 'node', format: 'esm', outdir: out, outExtension: { '.js': '.mjs' }, logLevel: 'error',
  external: ['jspdf', 'html2canvas', '@capacitor/*'],
});
const built = fs.readdirSync(out).filter((f) => f.endsWith('.mjs')).map((f) => path.join(out, f));
const r = baseline ? spawnSync('node', built, { stdio: 'inherit' }) : spawnSync('node', ['--test', '--test-concurrency=1', ...built], { stdio: 'inherit' });
process.exit(r.status ?? 1);
