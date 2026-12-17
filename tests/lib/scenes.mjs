// Gemeinsame Hilfen der Tests: Szenen bauen, Messwerte-Schnappschuss erzeugen.
import fs from 'node:fs';
import path from 'node:path';
import { newIso, defaultPart, layoutIso, TYPES, defaultKanal, setKanalCtx, checkIso, partFacts, partArea, zuschnitt } from '../../src/isoModel.js';

export const HERE = path.join(process.cwd(), 'tests'); // Tests laufen immer im Projektordner (npm test)
export const FIXTURES = path.join(HERE, 'fixtures');
export const loadFixture = (name) => JSON.parse(fs.readFileSync(path.join(FIXTURES, name), 'utf8'));
export const FIXTURE_FILES = fs.readdirSync(FIXTURES).filter((f) => f.endsWith('.json')).sort();

export const KANAL = { ...defaultKanal() };

/** Teil mit festen Kennungen anlegen: id = 'p<n>', Anschluss = key. Werte in `over` überschreiben die Standardwerte. */
export function addPart(iso, type, from, over = {}) {
  const lay = layoutIso(iso);
  const port = lay.ports.get(from);
  if (!port) throw new Error('Anschluss fehlt: ' + from);
  const pt = { ...defaultPart(iso, type, port), ...over, from };
  pt.id = over.id || 'p' + (iso.parts.length + 1);
  iso.parts.push(pt);
  return pt;
}

export const rect = (w = 400, h = 300) => { const i = newIso('t', 'eckig'); i.size = { w, h }; return i; };
export const round = (D = 200) => { const i = newIso('t', 'rund'); i.size = { D }; return i; };

/** Kette: Liste von [type, over] ab Startpunkt; jeder Teil hängt am Ausgang 'a' des vorherigen. */
export function chain(iso, steps) {
  let from = 'start';
  steps.forEach(([type, over], i) => { const p = addPart(iso, type, from, over); from = p.id + ':a'; });
  return iso;
}

export const typesFor = (kind) => Object.keys(TYPES[kind]);

// ---------- Schnappschuss ----------
const r2 = (x) => Math.round(x * 100) / 100;
export const deepRound = (v, f = r2) => {
  if (typeof v === 'number') return Number.isFinite(v) ? f(v) : String(v);
  if (Array.isArray(v)) return v.map((x) => deepRound(x, f));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) { if (typeof v[k] === 'function') continue; o[k] = deepRound(v[k], f); } return o; }
  return v;
};
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
const portSnap = (p) => p && { p: p.p, d: p.d, u: p.u, size: p.size };

export function snapEntry(iso, e, lay, kn) {
  let facts = null; try { facts = partFacts(iso, e, kn, lay); } catch (err) { facts = 'FEHLER ' + err.message; }
  let area = null; try { area = partArea(e); } catch { area = 'FEHLER'; }
  return deepRound({
    no: e.no, id: e.part.id, type: e.part.type, round: !!e.round, dup: !!e.dup, attach: e.attach || null,
    pin: { ...portSnap(e.pin), key: e.pin.key },
    ports: Object.fromEntries(Object.entries(e.ports || {}).map(([k, v]) => [k, portSnap(v)])),
    frames: (e.frames || []).map((f) => ({ p: f.p, d: f.d, u: f.u, w: f.w, h: f.h, r: f.r })),
    dims: (e.dims || []).map((d) => ({ t: d.text, a: d.a, b: d.b })),
    dim: e.dim ? { t: e.dim.text, a: e.dim.a, b: e.dim.b } : null,
    dim2: e.dim2 ? { t: e.dim2.text, a: e.dim2.a, b: e.dim2.b } : null,
    notes: (e.notes || []).map((n) => ({ t: n.text, p: n.p })),
    facts, area,
    shapes: { n: (e.shapes || []).length, h: fnv(JSON.stringify(deepRound(e.shapes || [], (x) => Math.round(x * 10) / 10))) },
  });
}

export function snapIso(iso, kn = KANAL) {
  setKanalCtx(kn);
  const lay = layoutIso(iso);
  let checks;
  try { checks = checkIso(iso, lay, kn).map((c) => ({ l: c.lvl, t: c.text })); } catch (err) { checks = 'FEHLER ' + err.message; }
  return {
    entries: lay.entries.map((e) => snapEntry(iso, e, lay, kn)),
    ports: Object.fromEntries([...lay.ports].map(([k, v]) => [k, deepRound(portSnap(v))])),
    collisions: lay.collisions.map((c) => [c.na, c.nb]),
    checks,
  };
}
export { zuschnitt, layoutIso, setKanalCtx, checkIso, newIso, defaultPart, TYPES, defaultKanal };
export { vsub, vlen, vdot, vadd, vmul, vcross, vnorm, mountPart, turnOptions, MOUNT_HOSTS, partFacts, partArea, cutLines, partDims } from '../../src/isoModel.js';
