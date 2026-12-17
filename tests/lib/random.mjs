// Zufallsszenen mit festem Startwert (reproduzierbar)
import { rect, round, addPart, layoutIso, TYPES } from './scenes.mjs';
import { MOUNT_HOSTS, mountPart, turnOptions } from '../../src/isoModel.js';

export const rng = (seed) => { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const r5 = (x) => Math.round(x / 5) * 5;

/** plausible Zufallswerte je Bauteiltyp (Grenzen bewusst weit, aber technisch denkbar) */
export function randomOver(R, type, port, rund) {
  const U = (a, b) => r5(a + R() * (b - a));
  const sz = port.size, big = rund ? sz.D : Math.max(sz.w, sz.h), small = rund ? sz.D : Math.min(sz.w, sz.h);
  const turns = turnOptions(port.d);
  const turn = turns[Math.floor(R() * turns.length)];
  switch (type) {
    case 'straight': return { len: U(50, 6000) };
    case 'elbow': return rund ? { angle: U(5, 150), R: U(small * 0.6, small * 3), turn } : { angle: U(5, 120), gore: 1 + Math.floor(R() * 5), Ri: U(0, small), turn };
    case 'tee': return rund ? { len: U(big * 1.5, 3000), bpos: U(big * 0.75, big * 1.5), Db: U(40, big), Lb: U(100, 1500), turn } : { len: U(big * 1.5, 3000), bpos: U(big * 0.75, big * 1.2), w2: U(60, sz.w), h2: U(60, sz.h), Lb: U(100, 1500), turn };
    case 'reducer': return rund ? { len: U(100, 1500), D2: U(40, big * 1.5), ecc: R() < 0.3 } : { len: U(100, 1500), w2: U(60, sz.w * 1.5), h2: U(60, sz.h * 1.5), ox: R() < 0.5 ? 0 : U(-100, 100), oy: R() < 0.5 ? 0 : U(-100, 100) };
    case 'torund': return { len: U(100, 1500), D2: U(40, small * 1.2) };
    case 'torect': return { len: U(100, 1500), w2: U(60, big * 1.3), h2: U(60, big * 1.3) };
    case 'flat': return { len: U(100, 1500), ft: U(5, big * 0.4), fang: [0, 90, 180, 270][Math.floor(R() * 4)] };
    case 'hose': return { len: U(100, 800), la: U(200, 1500), lb: U(200, 1500), aa: U(10, 60), ab: U(10, 60), turn };
    case 'kantung': return { b: U(10, 60), dir: R() < 0.5 ? 'out' : 'in' };
    default: return {};
  }
}

/** opt.long: lange Ketten mit kleinen Maßen, damit sich entfernte Teile treffen (für Kollisionstests) */
export function randomScene(seed, opt = {}) {
  const R = rng(seed);
  const rundK = R() < 0.4;
  const iso = opt.long ? (rundK ? round(r5(150 + R() * 250)) : rect(r5(200 + R() * 400), r5(150 + R() * 350))) : rundK ? round(r5(60 + R() * 1200)) : rect(r5(100 + R() * 2400), r5(100 + R() * 2000));
  let from = 'start';
  const n = opt.long ? 8 + Math.floor(R() * 8) : 1 + Math.floor(R() * 6);
  for (let i = 0; i < n; i++) {
    const lay = layoutIso(iso); const port = lay.ports.get(from); if (!port) break;
    const rd = port.size.D != null;
    const ts = Object.keys(TYPES[rd ? 'rund' : 'eckig']).filter((t) => !['stutzen', 'cap', 'kappe', 'tank', 'rev', 'armcap', 'flcap'].includes(t));
    const t = ts[Math.floor(R() * ts.length)];
    const ov = randomOver(R, t, port, rd); if (opt.long) for (const k of ['len', 'Lb', 'la', 'lb']) if (ov[k] != null) ov[k] = r5(ov[k] * 0.3 + 100);
    const p = addPart(iso, t, from, ov);
    const keys = [...layoutIso(iso).ports.keys()].filter((k) => k.startsWith(p.id + ':') && !k.includes(':m'));
    if (!keys.length) break;
    from = keys[Math.floor(R() * keys.length)];
  }
  const lay = layoutIso(iso);
  const hosts = lay.entries.filter((e) => MOUNT_HOSTS.includes(e.part.type));
  if (hosts.length && R() < 0.6) {
    const h = hosts[Math.floor(R() * hosts.length)];
    const st = mountPart(iso, lay, { id: h.part.id, x: r5(R() * 400), ang: [0, 90, 180, 270][Math.floor(R() * 4)], t: 0, bang: [90, 60, 120, 45][Math.floor(R() * 4)] });
    if (st) { st.id = 'pS'; st.from = h.part.id + ':mS'; iso.parts.push(st); }
  }
  return iso;
}
