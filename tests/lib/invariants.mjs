// Allgemeingültige Geometrie-Eigenschaften (für Szenen-Tests und Zufallstest)
import { layoutIso, setKanalCtx, vsub, vlen, vdot, KANAL } from './scenes.mjs';
const dist = (a, b) => vlen(vsub(a, b));
const finite = (v) => (typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) ? v.every(finite) : v && typeof v === 'object' ? Object.values(v).every(finite) : true);
const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;
const sizeEq = (a, b) => ['w', 'h', 'D'].every((k) => (a?.[k] == null && b?.[k] == null) || (a?.[k] != null && b?.[k] != null && near(a[k], b[k], 0.01)));

/** Liefert eine Liste von Verstößen (leer = alles in Ordnung). */
export function geometryProblems(iso, kn = KANAL) {
  setKanalCtx(kn);
    const lay = layoutIso(iso);
    const bad = [];
    for (const e of lay.entries) {
      const tag = `Pos ${e.no} ${e.part.type}`;
      // 1. keine NaN/Infinity in Frames, Anschlüssen, Maßen
      if (!finite(e.frames) || !finite(e.ports) || !finite(e.pin) || !finite((e.dims || []).map((d) => [d.a, d.b]))) bad.push(`${tag}: nicht endliche Zahl`);
      // 2. Frames: Richtung und Hochachse sind Einheitsvektoren und stehen senkrecht (außer geneigter Stutzen)
      for (const f of e.frames || []) {
        if (!f.d || !f.u) continue;
        if (!near(vlen(f.d), 1, 1e-6) || !near(vlen(f.u), 1, 1e-6)) bad.push(`${tag}: Frame d/u nicht normiert`);
        else if (Math.abs(vdot(f.d, f.u)) > 1e-6 && !(e.part.type === 'stutzen')) bad.push(`${tag}: Frame d ⟂ u verletzt (${vdot(f.d, f.u).toFixed(4)})`);
      }
      // 3. Anschlüsse: Einheitsrichtung und gültige Größe
      for (const [k, p] of Object.entries(e.ports || {})) {
        if (!near(vlen(p.d), 1, 1e-6)) bad.push(`${tag}: Ausgang ${k} d nicht normiert`);
        const s = p.size || {};
        if (!(s.D > 0 || (s.w > 0 && s.h > 0))) bad.push(`${tag}: Ausgang ${k} ohne gültige Größe ${JSON.stringify(s)}`);
      }
      // 4. Anschluss an den Vorgänger: Lage, Richtung und Größe stimmen mit dem Anschluss des Elternteils überein
      const par = lay.ports.get(e.part.from);
      if (par && !e.dup && !e.attach) {
        if (dist(par.p, e.pin.p) > 0.01) bad.push(`${tag}: Eintritt liegt ${dist(par.p, e.pin.p).toFixed(2)} mm neben dem Anschluss ${e.part.from}`);
        if (vlen(vsub(par.d, e.pin.d)) > 1e-6) bad.push(`${tag}: Eintrittsrichtung weicht vom Anschluss ab`);
        if (!sizeEq(par.size, e.pin.size)) bad.push(`${tag}: Eintrittsgröße ${JSON.stringify(e.pin.size)} ≠ Anschlussgröße ${JSON.stringify(par.size)}`);
      }
      // 5. erster Frame liegt am Eintritt
      const f0 = (e.frames || [])[0];
      if (f0 && e.part.type !== 'stutzen' && !e.attach && dist(f0.p, e.pin.p) > 0.5 && !['tank', 'kappe', 'armcap', 'flcap'].includes(e.part.type)) bad.push(`${tag}: erster Frame ${dist(f0.p, e.pin.p).toFixed(2)} mm vom Eintritt`);
      // 6. Längenmaß = Abstand seiner Endpunkte
      if (e.dim) { const t = Number(e.dim.text); if (Number.isFinite(t) && Math.abs(dist(e.dim.a, e.dim.b) - t) > 1) bad.push(`${tag}: Längenmaß ${e.dim.text} ≠ Abstand ${dist(e.dim.a, e.dim.b).toFixed(1)}`); }
      // 7. Querschnittsmaße „B n“/„H n“ = Abstand ihrer Endpunkte
      for (const d of e.dims || []) { const m = /^([BH]) (\d+)$/.exec(d.text); if (m && Math.abs(dist(d.a, d.b) - Number(m[2])) > 1) bad.push(`${tag}: Maß „${d.text}“ ≠ Abstand ${dist(d.a, d.b).toFixed(1)}`); }
    }
  return bad;
}
