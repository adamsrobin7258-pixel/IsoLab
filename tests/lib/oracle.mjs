// Unabhängige Gegenprobe zur Kollisionsprüfung: Stichprobe (Monte Carlo) statt Trennachsen.
// Gibt es einen Punkt, der in beiden Körpern mindestens `margin` mm von jeder Fläche entfernt im Inneren liegt?
import { piecesOf, hullOf } from '../../src/collide.js';
import { rng } from './random.mjs';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const withOff = (h) => ({ ...h, off: h.faces.map((n) => Math.max(...h.P.map((p) => dot(n, p)))) });
const inside = (h, q, m) => h.faces.every((n, i) => dot(n, q) <= h.off[i] - m + 1e-9);

export const solidsOfEntry = (e) => piecesOf(e).map(hullOf).filter((h) => !h.flat).map(withOff);

export function mcOverlap(sa, sb, { samples = 6000, margin = 0.5, seed = 1 } = {}) {
  const R = rng(seed);
  for (const a of sa) for (const b of sb) {
    const lo = a.lo.map((x, k) => Math.max(x, b.lo[k])), hi = a.hi.map((x, k) => Math.min(x, b.hi[k]));
    if (lo.some((x, k) => x >= hi[k])) continue;
    for (let i = 0; i < samples; i++) { const q = lo.map((x, k) => x + R() * (hi[k] - x)); if (inside(a, q, margin) && inside(b, q, margin)) return true; }
  }
  return false;
}
