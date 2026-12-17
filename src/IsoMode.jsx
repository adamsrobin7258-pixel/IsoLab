import { useMemo, useRef, useState, useEffect } from 'react';
import { create } from 'zustand';
import { Num } from './Num';
import { saveFile, safeName } from './io';
import { persistLegacyIso, buildIsosFile, parseFile, markExported } from './storage';
import Confirm from './Confirm';
import { kantungSides, kantungLabels, vmul, vadd, vcross, upAng, dirLabel, setKanalCtx, mountPart, mountDims, snapMount, mountSurface, hostLen, MOUNT_HOSTS, isKappe, bauartOf, BAUART, KMAT, KOPF, tankDims, defaultHead, matCodeOf, childRect, freeRects, handlesOf, newIso, defaultPart, layoutIso, removePart, removePortChildren, tankOutline, TYPES, typesOf, KIND_LABEL, kanalOf, turnOptions, AXIS_LABEL, seamText, partDims, uid, capHoles, FIN_LABEL, FIN_X, offShow, offSet, offRef, checkIso, checkAll, partName, REV_OV } from './isoModel';
import { buildScene, primsToSVG, isoPDF, PDF_WARN, PDF_INCOMPLETE, isoRows, projDir, cutFromClick, projectPt, facingPt } from './isoDraw';
import Iso3D, { pick3D } from './Iso3D';
import BestellDialog from './BestellDialog';
import KanalDialog from './KanalDialog';
import EndDialog from './EndDialog';
import { CheckList, CheckDialog } from './Checks';

const KEY = 'isolab.iso.v1';
let saveHook = null;
export const setSaveHook = (f) => { saveHook = f; };
export { useIso };
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.isos?.length) return s; } catch { /* leer */ } return null; };
const init = () => {
  const s = load();
  if (s) return s;
  const a = newIso('A', 'rund');
  return { site: { name: '' }, isos: [a], cur: a.id };
};

const BLECH = ['verzinkt', 'Alu', 'VA-Blech'];

const useIso = create((set, get) => ({
  ...init(), sel: null, selPort: 'start', rot: 0, past: [], toast: '', view3d: false, mount: null, showDim: (() => { try { return localStorage.getItem('isolab.showdim') !== '0'; } catch { return true; } })(), showNo: (() => { try { return localStorage.getItem('isolab.showno') !== '0'; } catch { return true; } })(), cutMode: null,
  _save: () => { const { site, isos, cur } = get(); if (saveHook) saveHook({ site, isos, cur }); else persistLegacyIso({ site, isos, cur }); },
  mut: (fn) => {
    const s = get();
    const snap = { site: s.site, isos: s.isos, cur: s.cur };
    set({ ...fn(s), past: [...s.past.slice(-40), snap] });
    get()._save();
  },
  undo: () => { const s = get(); const p = s.past[s.past.length - 1]; if (!p) return; set({ ...p, past: s.past.slice(0, -1), sel: null, selPort: 'start' }); get()._save(); },
  iso: () => { const s = get(); return s.isos.find((i) => i.id === s.cur) || s.isos[0]; },
  setBd: (bd) => get().mut((s) => ({ site: { ...s.site, bd } })),
  setKanal: (kanal) => get().mut((s) => ({ site: { ...s.site, kanal } })),
  setSite: (name) => get().mut((s) => ({ site: { ...s.site, name } })),
  setKind: (kind) => get().mut((s) => ({ isos: s.isos.map((i) => (i.id === s.cur && !i.parts.length ? { ...i, kind, size: kind === 'rund' ? { D: 200 } : { w: 400, h: 300 } } : i)) })),
  patchIso: (patch) => get().mut((s) => ({ isos: s.isos.map((i) => (i.id === s.cur ? { ...i, ...patch } : i)) })),
  addIso: (kind) => get().mut((s) => {
    const used = new Set(s.isos.map((i) => i.name));
    let name = '';
    for (let n = 0; n < 200 && !name; n++) { const c = n < 26 ? String.fromCharCode(65 + n) : String(n - 25); if (!used.has(c)) name = c; }
    const iso = newIso(name, kind);
    return { isos: [...s.isos, iso], cur: iso.id, sel: null, selPort: 'start' };
  }),
  delIso: (id) => get().mut((s) => {
    if (s.isos.length < 2) { const a = newIso('A', 'rund'); return { isos: [a], cur: a.id, sel: null, selPort: 'start' }; }
    const isos = s.isos.filter((i) => i.id !== id);
    return { isos, cur: isos[0].id, sel: null, selPort: 'start' };
  }),
  setCur: (id) => set({ cur: id, sel: null, selPort: 'start' }, false) || get()._save(),
  addPart: (type) => {
    const s = get(), iso = s.isos.find((i) => i.id === s.cur);
    const lay = layoutIso(iso);
    const port = lay.ports.get(s.selPort) && lay.free.some((f) => f.key === s.selPort) ? lay.ports.get(s.selPort) : lay.free[lay.free.length - 1];
    if (!port) return;
    const parent = iso.parts.find((p) => p.id === port.key.split(':')[0]);
    const part = defaultPart(iso, type, port, port.size.D != null ? (null) : null);
    let add = [part], selPort = part.id + ':a';
    if (type === 'tank') {
      // Behälter am Rohr: Stutzen als eigenes Bauteil (Zulauf), daran sitzt der Behälter
      const stut = defaultPart(iso, 'stutzen', port, null), tank = defaultPart(iso, 'tank', { key: stut.id + ':a', size: port.size, d: port.d, u: port.u, p: port.p }, null);
      tank.noz = [{ id: 1, ang: 0, h: Math.round(tankOutline(tank).x0 + 300), D: port.size.D || 100, loc: 'mantel', inc: true }];
      add = [stut, tank]; selPort = stut.id + ':a';
      s.mut((st) => ({ isos: st.isos.map((i) => (i.id === st.cur ? { ...i, parts: [...i.parts, ...add] } : i)), sel: tank.id, selPort }));
      return;
    }
    s.mut((st) => ({ isos: st.isos.map((i) => (i.id === st.cur ? { ...i, parts: [...i.parts, ...add] } : i)), sel: part.id, selPort }));
  },
  // Endfläche: mehrere Anschlüsse / Restflächen verschließen
  setChild: (id, cur, patch) => {
    const r = { ...cur, ...patch };
    get().mut((s) => ({ isos: s.isos.map((i) => (i.id === s.cur ? { ...i, parts: i.parts.map((p) => (p.id === id ? { ...p, at: { l: r.l, b: r.b }, sz: { w: Math.max(5, r.w), h: Math.max(5, r.h) } } : p)) } : i)) }));
  },
  addChild: (key, type, r) => {
    const s = get(), iso = s.isos.find((i) => i.id === s.cur), lay = layoutIso(iso), port = lay.ports.get(key);
    if (!port) return;
    const part = { ...defaultPart(iso, type, { ...port, size: { w: r.w, h: r.h } }, null), from: key, at: { l: r.l, b: r.b }, sz: { w: r.w, h: r.h } };
    s.mut((st) => ({ isos: st.isos.map((i) => (i.id === st.cur ? { ...i, parts: [...i.parts, part] } : i)) }));
  },
  closeFace: (key) => {
    const s = get(), iso0 = s.isos.find((i) => i.id === s.cur), port0 = layoutIso(iso0).ports.get(key);
    if (!port0 || port0.size.w == null) return;
    const W = port0.size.w, H = port0.size.h;
    const kids = iso0.parts.filter((p) => p.from === key && !p.auto);
    const free = freeRects(W, H, kids.map((p) => childRect(p, W, H)));
    const oldAuto = new Set(iso0.parts.filter((p) => p.from === key && p.auto).map((p) => p.id));
    const caps = free.map((r) => ({ ...defaultPart(iso0, 'cap', { ...port0, size: { w: r.w, h: r.h } }, null), from: key, at: { l: r.l, b: r.b }, sz: { w: r.w, h: r.h }, auto: true }));
    s.mut((st) => ({ isos: st.isos.map((i) => (i.id === st.cur ? { ...i, parts: [...i.parts.filter((p) => !oldAuto.has(p.id) && !(p.from && oldAuto.has(p.from.split(':')[0]))), ...caps] } : i)) }));
  },
  patchPart: (id, patch) => get().mut((s) => ({ isos: s.isos.map((i) => (i.id === s.cur ? { ...i, parts: i.parts.map((p) => (p.id === id ? { ...p, ...patch } : p)) } : i)) })),
  addNoz: (tid) => get().mut((s) => ({ isos: s.isos.map((i) => {
    if (i.id !== s.cur) return i;
    const tk = i.parts.find((p) => p.id === tid); if (!tk) return i;
    const id = Math.max(0, ...(tk.noz || []).map((x) => x.id)) + 1, D = i.size?.D || 100;
    const stut = defaultPart(i, 'stutzen', { key: tid + ':n' + id, size: { D } }, null);
    return { ...i, parts: [...i.parts.map((p) => (p.id === tid ? { ...p, noz: [...(p.noz || []), { id, ang: 0, h: Math.round(tankOutline(tk).x0 + (tk.len || 1000) / 2), D, loc: 'mantel' }] } : p)), stut] };
  }) })),
  setNoz: (id, noz, delKey) => get().mut((s) => ({ isos: s.isos.map((i) => { if (i.id !== s.cur) return i; let parts = delKey ? removePortChildren(i, delKey) : i.parts; return { ...i, parts: parts.map((p) => (p.id === id ? { ...p, noz } : p)) }; }) })),
  delPart: (id) => get().mut((s) => ({ isos: s.isos.map((i) => (i.id === s.cur ? { ...i, parts: removePart(i, id) } : i)), sel: null, selPort: 'start' })),
  snap: () => { const s = get(); set({ past: [...s.past.slice(-40), { site: s.site, isos: s.isos, cur: s.cur }] }); },
  patchLive: (id, patch) => { set((s) => ({ isos: s.isos.map((i) => (i.id === s.cur ? { ...i, parts: i.parts.map((p) => (p.id === id ? { ...p, ...patch } : p)) } : i)) })); get()._save(); },
  addCut: (id, cut) => get().mut((s) => ({ isos: s.isos.map((i) => (i.id === s.cur ? { ...i, parts: i.parts.map((p) => (p.id === id ? { ...p, cuts: [...(p.cuts || []), cut] } : p)) } : i)) })),
  patchCut: (id, cid, patch) => get().mut((s) => ({ isos: s.isos.map((i) => (i.id === s.cur ? { ...i, parts: i.parts.map((p) => (p.id === id ? { ...p, cuts: (p.cuts || []).map((c) => (c.id === cid ? { ...c, ...patch } : c)) } : p)) } : i)) })),
  delCut: (id, cid) => get().mut((s) => ({ isos: s.isos.map((i) => (i.id === s.cur ? { ...i, parts: i.parts.map((p) => (p.id === id ? { ...p, cuts: (p.cuts || []).filter((c) => c.id !== cid) } : p)) } : i)) })),
  setCutMode: (m) => set((s) => ({ cutMode: s.cutMode === m ? null : m })),
  setView3d: (v) => set({ view3d: v, cutMode: null }),
  select: (id) => set({ sel: id }),
  selectPort: (k) => set({ selPort: k }),
  setMount: (m) => set({ mount: m }),
  mountRev: false,
  setMountRev: (v) => set({ mountRev: !!v }),
  addMount: (on) => {
    const s = get(), iso = s.isos.find((q) => q.id === s.cur), lay = layoutIso(iso), part = mountPart(iso, lay, on, undefined, s.mountRev);
    s.mut((st) => ({ isos: st.isos.map((q) => (q.id === st.cur ? { ...q, parts: [...q.parts, part] } : q)), sel: part.id, selPort: part.id + ':a', mount: null }));
  },
  setShowDim: (v) => { try { localStorage.setItem('isolab.showdim', v ? '1' : '0'); } catch { /* egal */ } set({ showDim: v }); },
  setShowNo: (v) => { try { localStorage.setItem('isolab.showno', v ? '1' : '0'); } catch { /* egal */ } set({ showNo: v }); },
  setRot: (r) => set({ rot: ((r % 4) + 4) % 4 }),
}));

const Field = ({ label, children }) => <div className="row"><span className="lbl">{label}</span>{children}</div>;
const N = ({ label, v, set, unit = 'mm', extra }) => {
  const st = unit === 'mm' ? 5 : 1, cur = v ?? 0;
  return (
    <Field label={label}>
      <span className="stepper">
        <button type="button" tabIndex={-1} onClick={() => set(Math.round((cur - st) * 100) / 100)} aria-label="weniger">−</button>
        <Num w={70} value={cur} onCommit={set} label={label} unit={unit} />
        <button type="button" tabIndex={-1} onClick={() => set(Math.round((cur + st) * 100) / 100)} aria-label="mehr">+</button>
      </span>
      <span>{unit}</span>{extra}
    </Field>
  );
};
function Sect({ title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="sect">
      <button type="button" className="sect-h" onClick={() => setOpen(!open)}><span>{title}</span><span className="chev">{open ? '▾' : '▸'}</span></button>
      {open && <div className="sect-b">{children}</div>}
    </div>
  );
}
const ICONS = {
  straight: <><rect x="3" y="10" width="26" height="12" rx="1" /><path d="M10 10v12M22 10v12" /></>,
  elbow: <><path d="M5 27V15A10 10 0 0 1 15 5h12" /><path d="M15 27V19a4 4 0 0 1 4-4h8" /><path d="M5 27h10M27 5v10" /></>,
  tee: <path d="M3 15h9V4h8v11h9v13H3z" />,
  reducer: <><path d="M4 5v22M4 5l24 8M4 27l24-8M28 13v6" /></>,
  torect: <><ellipse cx="8" cy="16" rx="4" ry="9" /><path d="M8 7l19-2v22L8 25M27 5v22" /></>,
  torund: <><ellipse cx="24" cy="16" rx="4" ry="9" /><path d="M24 7L5 5v22l19-2M5 5v22" /></>,
  flat: <path d="M22 6.8A11 11 0 1 0 22 25.2Z" />,
  cap: <><rect x="4" y="6" width="24" height="20" rx="2" /><circle cx="16" cy="16" r="5" /></>,
  kantung: <><rect x="11" y="11" width="10" height="10" /><path d="M11 11 5 5M21 11 27 5M11 21 5 27M21 21 27 27" /></>,
  kappe: <><path d="M4 26V14a8 8 0 0 1 8-8h8a8 8 0 0 1 8 8v12" /><path d="M4 26h24" /></>,
  hose: <path d="M3 13h8l6-7h12v6H18l-3 4 3 4h11v6H17l-6-7H3z" />,
  rev: <><path d="M4 24h24" /><path d="M12 24V12h8v12" /><rect x="9" y="7" width="14" height="5" /></>,
  stutzen: <><path d="M4 22h24" /><path d="M12 22V9h8v13" /><path d="M9 24h14" /></>,
  tank: <><path d="M9 7h14a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4z" /><path d="M12 7v18M20 7v18" /></>,
};
const TypeIcon = ({ k }) => <svg className="ticon" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[k] || <rect x="8" y="8" width="16" height="16" />}</svg>;

function CutEditor({ iso, pt }) {
  const S = useIso.getState;
  const mode = useIso((s) => s.cutMode);
  const cuts = pt.cuts || [];
  return (
    <div className="sysblock">
      <b>Teilungen auf der Kappe</b>
      <div className="row">
        <button className={mode === 'q' ? 'on' : ''} onClick={() => S().setCutMode('q')} title="Dann in der Zeichnung auf die Kappe tippen">✎ Quer anzeichnen</button>
        <button className={mode === 'l' ? 'on' : ''} onClick={() => S().setCutMode('l')} title="Dann in der Zeichnung auf die Kappe tippen">✎ Längs anzeichnen</button>
      </div>
      {cuts.map((c) => (
        <div className="row" key={c.id}>
          {c.k === 'q' ? <><span className="lbl">Quer bei</span><Num w={70} label="Quer bei" unit="mm" value={c.pos} onCommit={(v) => S().patchCut(pt.id, c.id, { pos: Math.min(pt.len, Math.max(0, v)) })} /><span>mm</span></>
            : <><span className="lbl">Längs</span><select value={c.ang} onChange={(e) => S().patchCut(pt.id, c.id, { ang: +e.target.value })}>{Array.from({ length: 24 }, (_, i) => <option key={i} value={i * 15}>{seamText(iso, i * 15)}{i % 2 ? ' (halb)' : ''}</option>)}</select></>}
          <button className="danger ico" onClick={() => S().delCut(pt.id, c.id)}>✕</button>
        </div>
      ))}
    </div>
  );
}

function HoleEditor({ pt, rund, size, up, lay, kids }) {
  const holes = capHoles(pt);
  const set = (hs) => up({ holes: hs, hole: undefined });
  const add = (k) => {
    const m = rund ? size.D : Math.min(size.w, size.h), w = Math.max(10, Math.round(m / 3 / 5) * 5);
    set([...holes, { id: uid(), k, w, h: w, x: 0, y: 0 }]);
  };
  const patch = (id, pa) => set(holes.map((h) => (h.id === id ? { ...h, ...pa } : h)));
  return (
    <div className="sysblock">
      <div className="row">
        <button onClick={() => add('r')}>＋ Ausschnitt eckig</button>
        <button onClick={() => add('o')}>＋ Ausschnitt rund</button>
      </div>
      {holes.map((h, i) => (
        <div key={h.id} className="finrow">
          <div className="row"><b>A{i + 1} {h.k === 'o' ? 'rund' : 'eckig'}</b><button className="danger ico" onClick={() => set(holes.filter((x) => x.id !== h.id))}>✕</button></div>
          {h.k === 'o'
            ? <N label="Ø" v={h.w} set={(v) => patch(h.id, { w: Math.max(1, v), h: Math.max(1, v) })} />
            : <><N label="Breite" v={h.w} set={(v) => patch(h.id, { w: Math.max(1, v) })} /><N label="Höhe" v={h.h} set={(v) => patch(h.id, { h: Math.max(1, v) })} /></>}
          {!rund && size.w != null
            ? <>
              <N label="Abstand links" v={Math.round((size.w / 2 - (h.x || 0) - h.w / 2) * 10) / 10} set={(v) => patch(h.id, { x: size.w / 2 - v - h.w / 2 })} />
              <N label="Abstand unten" v={Math.round((size.h / 2 + (h.y || 0) - h.h / 2) * 10) / 10} set={(v) => patch(h.id, { y: v - size.h / 2 + h.h / 2 })} />
            </>
            : <>
              <N label="Lage seitlich (ab Mitte)" v={h.x || 0} set={(v) => patch(h.id, { x: v })} />
              <N label="Lage hoch (ab Mitte)" v={h.y || 0} set={(v) => patch(h.id, { y: v })} />
            </>}
          {!rund && size.w != null && <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
            <span className="lbl">In Ecke</span>
            {[['↖', -1, 1], ['↗', 1, 1], ['↙', -1, -1], ['↘', 1, -1]].map(([t, sx, sy]) => (
              <button key={t} className="mini" title="Ausschnitt bündig in die Ecke (Ansicht von außen)" onClick={() => patch(h.id, { x: -sx * (size.w - h.w) / 2, y: sy * (size.h - h.h) / 2 })}>{t}</button>
            ))}
          </div>}
          {(() => { const k = pt.id + ':h' + h.id, kid = kids.find((q) => q.from === k); const no = kid && lay.entries.find((e) => e.part.id === kid.id)?.no;
            return kid
              ? <div className="hint">Angeschlossen: Pos {no}</div>
              : <button onClick={() => useIso.getState().selectPort(k)}>Hier anschließen (Teil unten wählen)</button>; })()}
        </div>
      ))}
    </div>
  );
}

// Winkel um die Achse als Uhrzeit (Halbstunden) mit Richtungsangabe; 0° = Richtung u, 90° = Richtung sA
function ClockSel({ label, value, set, u, sA }) {
  const v = ((Math.round(value || 0) % 360) + 360) % 360, rad = (a) => (a * Math.PI) / 180;
  const clock = (a) => `${Math.floor(a / 30) || 12}${a % 30 ? ':30' : ''} Uhr`;
  const dirAt = (a) => dirLabel(vadd(vmul(u, Math.cos(rad(a))), vmul(sA, Math.sin(rad(a)))));
  const opts = Array.from({ length: 24 }, (_, i) => i * 15).filter((a) => a % 15 === 0 && a % 30 === 0);
  const list = opts.includes(v) ? opts : [...opts, v].sort((x, y) => x - y);
  return <Field label={label}><select value={v} onChange={(e) => set(+e.target.value)}>{list.map((a) => <option key={a} value={a}>{opts.includes(a) ? clock(a) : `${a}°`} · {dirAt(a)}</option>)}</select></Field>;
}
function NozFields({ tank, nz, title, onDel, uT, sT }) {
  const S = useIso.getState, stehend = tank.lage === 'stehend';
  const setZ = (patch) => S().setNoz(tank.id, tank.noz.map((x) => (x.id === nz.id ? { ...x, ...patch } : x)));
  const loc = nz.loc || 'mantel';
  return (
    <div className="nozbox">
      <b>{title}</b>
      <Field label="Ort"><select value={loc} onChange={(e) => setZ({ loc: e.target.value })}><option value="mantel">Mantel</option><option value="k0">{stehend ? 'Kopf ↓ unten (Boden)' : 'Kopf ↗ hinten rechts'}</option><option value="k1">{stehend ? 'Kopf ↑ oben (Deckel)' : 'Kopf ↙ vorne links'}</option></select></Field>
      {loc === 'mantel' && <N label="Höhe ab Kopfspitze" v={nz.h} set={(v) => setZ({ h: Math.max(0, v) })} />}
      <ClockSel label="Lage am Umfang" value={nz.ang} set={(v) => setZ({ ang: v })} u={uT} sA={sT} />
      {onDel && <button className="mini" onClick={onDel}>Anschluss löschen</button>}
    </div>
  );
}
function StutzenFields({ iso, pt, up, lay }) {
  const kanalSf = !!useIso((s) => s.site)?.kanal?.stehfalz;
  const tank = iso.parts.find((x) => x.type === 'tank' && (x.from === pt.id + ':a' || pt.from.startsWith(x.id + ':n')));
  const nz = tank && (tank.noz || []).find((z) => (z.inc ? tank.from === pt.id + ':a' : pt.from === tank.id + ':n' + z.id));
  const upOn = (patch) => up({ on: { ...pt.on, ...patch } });
  const he = pt.on ? lay.entries.find((x) => x.part.id === pt.on.id) : null, ms = he && mountSurface(he, pt.on, pt.D || 100, pt.w || 0, pt.h || 0);
  const tankEntry = tank && lay.entries.find((x) => x.part.id === tank.id);
  const tu = tankEntry ? tankEntry.pin.u : [0, 0, 1], ts = tankEntry ? vcross(tankEntry.pin.d, tankEntry.pin.u) : [0, 1, 0];
  const size = pt.D != null || pt.w == null
    ? <N label="Rohr Ø" v={pt.D} set={(v) => up({ D: Math.max(10, v) })} />
    : <>
      <N label="Breite" v={pt.w} set={(v) => up({ w: Math.max(10, v) })} />
      <N label="Höhe" v={pt.h} set={(v) => up({ h: Math.max(10, v) })} />
    </>;
  // Richtung des seitlichen Versatzes (Tangente auf der Wirtsfläche)
  const tg = ms && !ms.round ? (ms.tg || vcross(ms.n, ms.A)) : null;
  const tgVert = tg && Math.abs(tg[2]) > 0.7, tgSign = tg && (tgVert ? tg[2] : 1) >= 0;
  const offLabel = tg ? (tgVert ? (tgSign ? 'Versatz nach oben (− = unten)' : 'Versatz nach unten (− = oben)') : `Versatz nach ${dirLabel(tg)} (− = Gegenrichtung)`) : '';
  return <>
    {size}
    <N label={pt.on ? 'Länge ab Bauteil' : 'Länge ab Behälter'} v={pt.l ?? 150} set={(v) => up({ l: Math.max(10, v) })} />
    {pt.rev && <N label="Deckel-Überstand" v={pt.rov ?? REV_OV} set={(v) => up({ rov: Math.max(0, v) })} />}
    {pt.on && ms && <>
      <b className="sub">Lage auf {ms.round ? 'dem Rohr' : 'dem Kanal'}</b>
      <N label={ms.round ? 'Stutzenachse ab Rohranfang' : 'Stutzenmitte ab Kanalanfang'} v={Math.round(pt.on.x || 0)} set={(v) => upOn({ x: Math.max(0, Math.min(ms.L, v)) })} />
      {ms.round
        ? <ClockSel label="Lage am Umfang" value={pt.on.ang || 0} set={(v) => upOn({ ang: v })} u={ms.u} sA={ms.sA} />
        : <>
          <Field label="Seite"><select value={ms.side} onChange={(e) => upOn({ ang: +e.target.value * 90 })}>{[ms.u, ms.sA, vmul(ms.u, -1), vmul(ms.sA, -1)].map((n, k) => <option key={k} value={k}>{dirLabel(n)}</option>)}</select></Field>
          <N label={offLabel} v={Math.round(pt.on.t || 0)} set={(v) => upOn({ t: v })} />
        </>}
      {(() => { const b = Math.round(pt.on.bang ?? 90), ang = Math.min(b, 180 - b), tow = b <= 90, setB = (a, t) => upOn({ bang: Math.max(20, Math.min(160, t ? a : 180 - a)) });
        return <>
          <N label="Neigungswinkel" v={ang} unit="°" set={(v) => setB(Math.max(20, Math.min(90, Math.round(v))), tow)} />
          {ang !== 90 && <Field label="Neigung zeigt nach"><select value={tow ? 1 : 0} onChange={(e) => setB(ang, e.target.value === '1')}>
            <option value={1}>{dirLabel(ms.A)} (Achsrichtung)</option>
            <option value={0}>{dirLabel(vmul(ms.A, -1))} (gegen Achsrichtung)</option>
          </select></Field>}
        </>; })()}
    </>}
    {pt.on && ms && !ms.round && pt.w != null && (() => {
      const lid = ms.n[2] > Math.cos((10 * Math.PI) / 180), steh = lid && kanalSf, on = pt.sn || pt.sf;
      return <>
        <b className="sub">Anschlussblech</b>
        <Field label="Anschlussblech teilen"><select value={on ? (pt.sfq || 'q') : ''} onChange={(e) => (e.target.value ? up({ sn: true, sf: false, sfq: e.target.value, sfp: undefined }) : up({ sn: false, sf: false }))}><option value="">nein</option><option value="q">quer teilen</option><option value="l">längs teilen</option></select></Field>
        {on && <N label={(pt.sfq === 'l') ? (steh ? 'Stehfalz längs, ab Kanalmitte' : 'Naht längs, ab Kanalmitte') : (steh ? 'Stehfalz quer, ab Kanalanfang' : 'Naht quer, ab Kanalanfang')} v={Math.round(pt.sfp != null ? pt.sfp : (pt.sfq === 'l' ? 0 : (pt.on.x || 0) - (pt.h || 0) / 2))} set={(v) => up({ sfp: v })} />}
      </>;
    })()}
    {tank && nz && <NozFields tank={tank} nz={nz} title="Lage am Behälter" uT={tu} sT={ts} />}
  </>;
}
function PartEditor({ iso, entry, lay, onEnd, onDel, onDelNoz }) {
  const S = useIso.getState;
  const pt = entry.part, rund = entry.round;
  const up = (patch) => S().patchPart(pt.id, patch);
  const OffN = (ax, other) => {
    const r = offRef(pt, ax), lb = kantungLabels(entry.pin), k = ax === 'oy' ? [1, 0] : [3, 2];
    const dv = ax === 'oy' ? entry.pin.u : vcross(entry.pin.d, entry.pin.u);
    const label = `Versatz nach ${dirLabel(dv)}`;
    return <>
      <Field label="Versatz gemessen">
        <select value={r} onChange={(e) => up({ [ax + 'r']: e.target.value })}>
          <option value="n">Kante {lb[k[0]]} bis Kante {lb[k[0]]}</option>
          <option value="p">Kante {lb[k[1]]} bis Kante {lb[k[1]]}</option>
          <option value="m">Mitte bis Mitte</option>
        </select>
      </Field>
      <N label={label + ' (− = Gegenrichtung)'} v={offShow(pt, entry.pin, ax, r)} extra={<button type="button" className={'mini' + (!pt[ax] ? ' on' : '')} onClick={() => up({ [ax]: 0, [ax + 'r']: r })} title="Austritt mittig zum Eintritt (symmetrisch)">mittig</button>} set={(v) => up({ [ax]: offSet(pt, entry.pin, ax, v, r), [ax + 'r']: r, ...(other ? { [other]: pt[other] ?? 0 } : {}) })} />
    </>;
  };
  const turns = turnOptions(entry.pin.d);
  const turnSel = (label) => (
    <Field label={label}>
      <select value={turns.includes(pt.turn) ? pt.turn : turns[0]} onChange={(e) => up({ turn: e.target.value })}>
        {turns.map((t) => <option key={t} value={t}>{AXIS_LABEL[t]}</option>)}
      </select>
    </Field>
  );
  const hasSeam = rund && !!entry.frames && !['cap', 'torect', 'torund', 'tank', 'kappe'].includes(pt.type);
  return (
    <div className="isoed">
      <div className="isohead"><b>{pt.type === 'kantung' ? `Kantung (an Pos ${entry.no})` : `Pos ${entry.no} · ${partName(pt, rund)}`}</b>
        <button className="danger" onClick={() => onDel(pt.id)} title="Teil und alles was daran hängt löschen">Löschen</button></div>
      {entry.collide && entry.collide.length > 0 && <div className="isowarn">⚠ Kollision mit Pos {[...new Set(entry.collide)].join(', ')}</div>}
      {pt.from === 'start' && <>
        {rund
          ? <N label="Ø" v={iso.size.D} set={(v) => S().patchIso({ size: { D: Math.max(10, v) } })} />
          : <><N label="Breite" v={iso.size.w} set={(v) => S().patchIso({ size: { ...iso.size, w: Math.max(10, v) } })} /><N label="Höhe" v={iso.size.h} set={(v) => S().patchIso({ size: { ...iso.size, h: Math.max(10, v) } })} /></>}
        <Field label="Startteil"><select value={iso.stand ? '1' : ''} onChange={(e) => S().patchIso({ stand: !!e.target.value })}><option value="">liegend</option><option value="1">stehend</option></select></Field>
      </>}
      {pt.from !== 'start' && entry && pt.type !== 'kappe' && pt.type !== 'tank' && pt.type !== 'stutzen' && pt.type !== 'cap' && !isKappe(pt) && <Field label={rund ? 'Eintritt Ø' : 'Eintritt Breite × Höhe'}><span>{entry.pin.size.D != null ? `Ø${Math.round(entry.pin.size.D)}` : `${Math.round(entry.pin.size.w)} × ${Math.round(entry.pin.size.h)}`} mm</span></Field>}
      {pt.type === 'straight' && <N label="Länge" v={pt.len} set={(v) => up({ len: Math.max(1, v) })} />}
      {pt.type === 'elbow' && <>
        <N label="Winkel" v={pt.angle} unit="°" set={(v) => up({ angle: Math.min(180, Math.max(1, v)) })} />
        {turnSel('Biegt nach')}
        <Field label="Ausführung">
          <select value={pt.gore > 0 ? 'e' : 'r'} onChange={(e) => (e.target.value === 'e'
            ? up({ gore: rund ? 3 : 2, ...(rund ? {} : { Ri: pt.Ri ?? 0 }) })
            : up({ gore: 0 }))}>
            <option value="r">{rund ? 'glatt gebogen' : 'mit Radius'}</option><option value="e">Gehrung (Segmente)</option>
          </select>
        </Field>
        {pt.gore > 0 && <N label="Anzahl Außenecken" v={pt.gore} unit="" set={(v) => up({ gore: Math.min(12, Math.max(1, Math.round(v))) })} />}
        {!rund
          ? <N label="Innenradius" v={pt.Ri ?? 0} set={(v) => up({ Ri: Math.max(0, v) })} />
          : <N label="Radius (Achse)" v={pt.R} set={(v) => up({ R: Math.max(1, v) })} />}
        {rund
          ? <N label="Austritt Ø" v={pt.D2 || entry.pin.size.D} set={(v) => up({ D2: v > 0 && Math.round(v) !== Math.round(entry.pin.size.D) ? v : undefined })} />
          : <><N label="Austritt Breite" v={pt.w2 || entry.pin.size.w} set={(v) => up({ w2: Math.max(1, v) })} /><N label="Austritt Höhe" v={pt.h2 || entry.pin.size.h} set={(v) => up({ h2: Math.max(1, v) })} /></>}
      </>}
      {pt.type === 'hose' && <>
        <N label="Länge Stamm" v={pt.len} set={(v) => up({ len: Math.max(1, v) })} />
        {turnSel('Ast 1 biegt nach (Ast 2 entgegengesetzt)')}
        <Sect title="Ast 1" defaultOpen>
          <N label="Breite" v={pt.wa} set={(v) => up({ wa: Math.max(1, v) })} /><N label="Höhe" v={pt.ha} set={(v) => up({ ha: Math.max(1, v) })} />
          <N label="Astlänge" v={pt.la} set={(v) => up({ la: Math.max(1, v) })} /><N label="Winkel zur Stammachse" v={pt.aa} unit="°" set={(v) => up({ aa: Math.min(80, Math.max(0, v)) })} />
        </Sect>
        <Sect title="Ast 2" defaultOpen>
          <N label="Breite" v={pt.wb} set={(v) => up({ wb: Math.max(1, v) })} /><N label="Höhe" v={pt.hb} set={(v) => up({ hb: Math.max(1, v) })} />
          <N label="Astlänge" v={pt.lb} set={(v) => up({ lb: Math.max(1, v) })} /><N label="Winkel zur Stammachse" v={pt.ab} unit="°" set={(v) => up({ ab: Math.min(80, Math.max(0, v)) })} />
        </Sect>
      </>}
      {pt.type === 'tee' && <>
        <N label="Länge Hauptrohr" v={pt.len} set={(v) => up({ len: Math.max(1, v) })} />
        <b className="sub">Abzweig</b>
        <N label="Abzweig-Position ab Anfang" v={pt.bpos} set={(v) => up({ bpos: Math.max(0, v) })} />
        {turnSel('Abzweig nach')}
        {rund ? <N label="Abzweig Ø" v={pt.Db} set={(v) => up({ Db: Math.max(1, v) })} /> : <>
          <N label="Abzweig Breite" v={pt.w2} set={(v) => up({ w2: Math.max(1, v) })} /><N label="Abzweig Höhe" v={pt.h2} set={(v) => up({ h2: Math.max(1, v) })} /></>}
        <N label={rund ? 'Abzweiglänge ab Achse' : 'Abzweiglänge ab Kanal'} v={pt.Lb} set={(v) => up({ Lb: Math.max(1, v) })} />
        {rund && <N label="Abzweigwinkel" v={pt.bang ?? 90} unit="°" set={(v) => up({ bang: Math.min(160, Math.max(20, Math.round(v))) })} />}
        {!rund && <Field label="Lage des Abzweigs">
          <select value={pt.bl || 'm'} onChange={(e) => up({ bl: e.target.value })}>
            <option value="m">Mitte</option><option value="o">oben bündig</option><option value="u">unten bündig</option><option value="f">Höhe frei</option>
          </select>
        </Field>}
        {!rund && pt.bl === 'f' && <N label="Versatz nach oben (− = unten)" v={pt.bz || 0} set={(v) => up({ bz: v })} />}
      </>}
      {pt.type === 'reducer' && <>
        <N label="Länge" v={pt.len} set={(v) => up({ len: Math.max(1, v) })} />
        {rund ? <>
          <N label="Austritt Ø" v={pt.D2} set={(v) => up({ D2: Math.max(1, v) })} />
          <Field label="Exzentrisch"><input type="checkbox" checked={!!pt.ecc} onChange={(e) => up(e.target.checked ? { ecc: true, ox: 0, oy: Math.round(((entry.pin.size.D - pt.D2) / 2) / 5) * 5 } : { ecc: false, ox: undefined, oy: undefined })} /></Field>
          {pt.ecc && <>{OffN('ox', 'oy')}{OffN('oy', 'ox')}</>}
        </> : <>
          <N label="Austritt Breite" v={pt.w2} set={(v) => up({ w2: Math.max(1, v) })} /><N label="Austritt Höhe" v={pt.h2} set={(v) => up({ h2: Math.max(1, v) })} />
          {OffN('ox')}{OffN('oy')}
        </>}
      </>}
      {pt.type === 'torect' && <>
        <N label="Länge" v={pt.len} set={(v) => up({ len: Math.max(1, v) })} />
        <N label="Austritt Breite" v={pt.w2} set={(v) => up({ w2: Math.max(1, v) })} /><N label="Austritt Höhe" v={pt.h2} set={(v) => up({ h2: Math.max(1, v) })} />
        {OffN('ox')}{OffN('oy')}
      </>}
      {pt.type === 'torund' && <>
        <N label="Länge" v={pt.len} set={(v) => up({ len: Math.max(1, v) })} />
        <N label="Austritt Ø" v={pt.D2} set={(v) => up({ D2: Math.max(1, v) })} />
        {OffN('ox')}{OffN('oy')}
      </>}
      {!rund && pt.type === 'cap' && (() => {
        const par = lay.ports.get(pt.from);
        if (!par || par.size.w == null) return null;
        const r = childRect(pt, par.size.w, par.size.h), setR = (patch) => S().setChild(pt.id, r, patch);
        return <Sect title="Lage auf der Endfläche">
          <N label="Breite" v={r.w} set={(v) => setR({ w: Math.max(5, v) })} />
          <N label="Höhe" v={r.h} set={(v) => setR({ h: Math.max(5, v) })} />
          <N label="Abstand links" v={r.l} set={(v) => setR({ l: Math.max(0, v) })} />
          <N label="Abstand unten" v={r.b} set={(v) => setR({ b: Math.max(0, v) })} />
          <button type="button" className="endbtn" onClick={() => onEnd(pt.from)}>▦ Endfläche aufteilen …</button>
        </Sect>;
      })()}
      {pt.type === 'cap' && <HoleEditor pt={pt} rund={rund} size={entry.pin.size} up={up} lay={lay} kids={iso.parts.filter((q) => q.from && q.from.startsWith(pt.id + ':'))} />}
      {!rund && pt.type === 'kantung' && (() => {
        const ks = kantungSides(pt), labs = kantungLabels(entry.pin);
        const setSide = (k, patch) => up({ sd: [0, 1, 2, 3].map((i) => ({ ...ks[i], ...(i === k ? patch : {}) })) });
        const row = (v, set, key) => <>
          <Field label="Breite der Kantung"><Num w={70} label="Breite der Kantung" unit="mm" value={v.b} onCommit={(x) => set({ b: Math.max(0, x) })} /><span>mm</span></Field>
          <Field label="Richtung"><select value={v.dir} onChange={(e) => set({ dir: e.target.value })}><option value="out">nach außen</option><option value="in">nach innen</option></select></Field>
          <Field label="Winkel zum Bauteil"><Num w={70} label="Winkel zum Bauteil" unit="°" value={v.ang} onCommit={(x) => set({ ang: Math.min(175, Math.max(5, x)) })} /><span>°</span></Field>
        </>;
        return <Sect title="Kantung">
          {!pt.sides && row(ks[0], (patch) => up(patch), 'all')}
          <label className="chk"><input type="checkbox" checked={!!pt.sides} onChange={(e) => up(e.target.checked ? { sides: true, sd: ks.map((q) => ({ ...q })) } : { sides: false, b: ks[0].b, dir: ks[0].dir, ang: ks[0].ang })} /> Seiten einzeln einstellen</label>
          {pt.sides && ks.map((q, k) => <div className="sysblock" key={k}><b>Seite {k + 1} · {labs[k]}</b>{row(q, (patch) => setSide(k, patch), k)}</div>)}
        </Sect>;
      })()}
      {pt.type === 'flat' && <>
        <N label="Länge" v={pt.len} set={(v) => up({ len: Math.max(1, v) })} />
        <N label="Tiefe der Abflachung" v={pt.ft} set={(v) => up({ ft: Math.max(1, Math.min(entry.pin.size.D * 0.9, v)) })} />
        <Field label="Lage der Abflachung">
          <select value={pt.fang ?? 0} onChange={(e) => up({ fang: +e.target.value })}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i * 30}>{i === 0 ? 12 : i} Uhr</option>)}
          </select>
        </Field>
      </>}
      {pt.type === 'stutzen' && <StutzenFields iso={iso} pt={pt} up={up} lay={lay} />}
      {isKappe(pt) && (() => {
        const ba = bauartOf(pt), toK = (patch) => up({ type: 'kappe', bauart: ba, menge: pt.menge ?? 1, kmat: pt.kmat || matCodeOf(iso.sheet), teil: pt.teil || 'A', ...patch });
        return <>
          <Field label="Bauart"><select value={ba} onChange={(e) => toK({ bauart: e.target.value })}>{Object.entries(BAUART).map(([k, n]) => <option key={k} value={k}>{k} · {n}</option>)}</select></Field>
          <Field label="Teilung"><select value={pt.teil || 'A'} onChange={(e) => toK({ teil: e.target.value })}>{['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>
          <N label={ba === 'KK' ? 'Breite' : 'Breite / Ø'} v={pt.Dc} set={(v) => toK({ Dc: Math.max(1, v) })} />
          <N label="Länge" v={pt.len} set={(v) => toK({ len: Math.max(1, v) })} />
          {ba !== 'FK' && <>
            <N label="Tiefe (gesamt)" v={pt.hn} set={(v) => toK({ hn: Math.max(1, v) })} />
            {turnSel('Haube nach')}
          </>}
          <Field label="Bemerkung"><input className="txt" type="text" value={pt.bem || ''} placeholder="z. B. stehend, Riffelbord, genietet …" onChange={(e) => toK({ bem: e.target.value })} /></Field>
        </>;
      })()}
      {pt.type === 'tank' && (() => {
        const hs = pt.heads || [defaultHead('kalotte'), defaultHead('kalotte')], setH = (i, patch) => up({ heads: [0, 1].map((k) => (k === i ? { ...(hs[k] || defaultHead('kalotte')), ...patch } : hs[k] || defaultHead('kalotte'))) });
        const sel = (label, val, opts, set) => <Field label={label}><select value={val} onChange={(e) => set(e.target.value)}>{opts.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>;
        const nahtSel = (label, key) => <>
          {sel(label, pt[key] == null ? 'std' : 'son', [['std', 'Standard'], ['son', 'Sondermaß']], (v) => up({ [key]: v === 'std' ? null : 50 }))}
          {pt[key] != null && <N label="Sondermaß" v={pt[key]} set={(v) => up({ [key]: Math.max(0, v) })} />}
        </>;
        return <>
          {sel('Behälterlage', pt.lage || 'liegend', [['stehend', 'stehend'], ['liegend', 'liegend']], (v) => up({ lage: v }))}
          <N label="Behälter Ø (ohne Isolierung)" v={pt.Dc} set={(v) => up({ Dc: Math.max(10, v) })} />
          <N label="Isolierdicke" v={pt.iso ?? 0} set={(v) => up({ iso: Math.max(0, v) })} />
          <Field label="Gesamt Ø"><span>{Math.round(tankDims(pt).Dt)} mm</span></Field>
          <N label="Mantellänge (Naht zu Naht)" v={pt.len} set={(v) => up({ len: Math.max(1, v) })} />
          {(pt.lage === 'stehend' ? [1, 0] : [0, 1]).map((i) => { const h = hs[i] || defaultHead('kalotte'); return (
            <Sect key={i} title={i === 0 ? (pt.lage === 'stehend' ? 'Kopf ↓ unten' : 'Kopf ↗ hinten rechts') : (pt.lage === 'stehend' ? 'Kopf ↑ oben' : 'Kopf ↙ vorne links')} defaultOpen={false}>
              {sel('Kopfform', h.form, Object.entries(KOPF), (v) => setH(i, { form: v, ...(v !== 'eben' && !(h.h > 5) ? { h: defaultHead(v, pt.Dc / 2).h } : {}) }))}
              {h.form === 'eben' && sel('Ausführung', h.sub || 'loser', [['loser', 'Loser Deckel'], ['stoss', 'Stoßkappe']], (v) => setH(i, { sub: v }))}
              {(h.form === 'kalotte' || h.form === 'zeppelin') && sel('Mannloch-Ø', h.dstd !== false ? 'std' : 'man', [['std', 'Standard'], ['man', 'Sondermaß']], (v) => setH(i, { dstd: v === 'std' }))}
              {h.dstd === false && <N label="Mannloch-Ø" v={h.D} set={(v) => setH(i, { D: Math.max(0, v) })} />}
              {h.form !== 'eben' && <N label="Höhe" v={h.h} set={(v) => setH(i, { h: Math.max(1, v) })} />}
              {h.form !== 'zeppelin' && <N label="Zarge" v={h.z ?? 0} set={(v) => setH(i, { z: Math.max(0, v) })} />}
              {h.form === 'zeppelin' && <N label="Bordhöhe" v={h.bh ?? 0} set={(v) => setH(i, { bh: Math.max(0, v) })} />}
              <N label="Segmente" v={h.seg ?? 4} unit="Stk" set={(v) => setH(i, { seg: Math.max(1, Math.round(v)) })} />
            </Sect>
          ); })}
          <Sect title="Nähte" defaultOpen={false}>
            {nahtSel('Überlappung Rundnaht', 'rn')}
            {nahtSel('Überlappung Längsnaht', 'ln')}
            {(pt.seams || []).map((g, i) => (
              <ClockSel key={i} label={`Nahtlage ${i + 1}`} value={g} u={entry.pin.u} sA={vcross(entry.pin.d, entry.pin.u)} set={(v) => up({ seams: pt.seams.map((x, k) => (k === i ? v : x)) })} />
            ))}
            {(pt.seams || []).length > 0 && <button className="mini" onClick={() => up({ seams: pt.seams.slice(0, -1) })}>letzte Nahtlage entfernen</button>}
            <button className="endbtn" onClick={() => up({ seams: [...(pt.seams || []), (((pt.seams || []).slice(-1)[0] ?? -90) + 90) % 360] })}>+ Nahtlage</button>
          </Sect>
          <Sect title="Rohranschlüsse (Stutzen)" defaultOpen>
            {(pt.noz || []).map((nz, i) => <NozFields key={nz.id} tank={pt} nz={nz} title={`Anschluss ${i + 1}${nz.inc ? ' (Zulauf)' : ''}`} uT={entry.pin.u} sT={vcross(entry.pin.d, entry.pin.u)} onDel={nz.inc ? null : () => onDelNoz(pt, nz, i)} />)}
            <button className="endbtn" onClick={() => S().addNoz(pt.id)}>+ Anschluss (Stutzen)</button>
          </Sect>
          <Field label="Bemerkung"><input className="txt" type="text" value={pt.bem || ''} onChange={(e) => up({ bem: e.target.value })} /></Field>
        </>;
      })()}
      {hasSeam && <Sect title="Nähte" defaultOpen={false}>
      {hasSeam && (
        <Field label="Nahtlage">
          <select value={pt.seam ?? ''} onChange={(e) => up({ seam: e.target.value === '' ? null : +e.target.value })}>
            <option value="">keine</option>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i * 30}>{i === 0 ? 12 : i} Uhr</option>)}
          </select>
        </Field>
      )}
      {hasSeam && pt.seam != null && <>
        {(pt.seamMore || []).map((g, i) => (
          <Field key={i} label={`Nahtlage ${i + 2}`}>
            <select value={g} onChange={(e) => up({ seamMore: pt.seamMore.map((x, k) => (k === i ? +e.target.value : x)) })}>
              {Array.from({ length: 12 }, (_, j) => <option key={j} value={j * 30}>{j === 0 ? 12 : j} Uhr</option>)}
            </select>
            <button className="mini" onClick={() => up({ seamMore: pt.seamMore.filter((_, k) => k !== i) })}>✕</button>
          </Field>
        ))}
        <button type="button" className="endbtn" onClick={() => { const all = [pt.seam, ...(pt.seamMore || [])]; const nx = [180, 90, 270, 0, 120, 240, 30, 60, 150, 210, 300, 330].map((o) => (all[0] + o) % 360).find((a) => !all.includes(a)); up({ seamMore: [...(pt.seamMore || []), nx ?? 0] }); }}>+ weitere Nahtlage</button>
      </>}
      </Sect>}
      {(entry.ends || []).length > 0 && <Sect title="Verbindungen" defaultOpen={false}>
        {entry.ends.map((en) => {
          const f = pt.fin?.[en.k] || {};
          const setF = (patch) => up({ fin: { ...(pt.fin || {}), [en.k]: { ...f, ...patch } } });
          return (
            <div key={en.k} className="finrow">
              <Field label={`${en.label}: Verbindungsart`}>
                <select value={f.t || ''} onChange={(e) => setF({ t: e.target.value })}>
                  {Object.entries(FIN_LABEL).map(([k, v]) => <option key={k} value={k}>{k === '' ? 'keine Angabe' : v}</option>)}
                </select>
              </Field>
              {entry.finEff?.[en.k]?.t === 'DK' && <N label="DK-Maß" v={f.x ?? FIN_X} set={(v) => setF({ x: Math.max(1, v) })} />}
            </div>
          );
        })}
      </Sect>}
      
      {pt.type !== 'tank' && !isKappe(pt) && <Field label="Bemerkung"><input className="txt" placeholder="z.B. Revisionsöffnung, Sicken…" value={pt.note || ''} onChange={(e) => up({ note: e.target.value })} /></Field>}
    </div>
  );
}

function IsoView({ iso, lay, xdims, selOv }) {
  const sel0 = useIso((s) => s.sel), sel = selOv || sel0, selPort = useIso((s) => s.selPort), rot = useIso((s) => s.rot);
  const cutMode = useIso((s) => s.cutMode), showNo = useIso((s) => s.showNo), showDim = useIso((s) => s.showDim);
  const site0 = useIso((s) => s.site);
  const kanal = useMemo(() => kanalOf(site0), [site0.kanal]);
  const scene = useMemo(() => buildScene(iso, lay, { rot, sel, selPort, handles: true, kanal, nos: showNo, dims: showDim, xdims }), [iso, lay, rot, sel, selPort, kanal, showNo, showDim, xdims]);
  const svgRef = useRef(null);
  const [vb, setVb] = useState(null);
  const drag = useRef(null);
  const pts = useRef(new Map());
  const fit = scene.bbox;
  const box = vb || [fit[0], fit[1], fit[2] - fit[0], fit[3] - fit[1]];
  // Anfasspunkte behalten ihre Bildschirmgröße: beim Hineinzoomen werden sie relativ zur Zeichnung kleiner
  const zf = Math.max(0.08, Math.min(1, box[2] / Math.max(1, fit[2] - fit[0])));
  const zPrims = useMemo(() => (zf >= 0.999 ? scene.prims : scene.prims.map((p) => (p.k === 'circ' && p.handle !== undefined ? { ...p, r: p.r * zf, sw: p.sw * Math.max(0.5, zf) } : p))), [scene, zf]);
  useEffect(() => { setVb(null); }, [iso.id, rot]);
  const norm = () => { // aktuelle sichtbare Box mit Seitenverhältnis des Fensters
    const r = svgRef.current.getBoundingClientRect();
    const sc = Math.max(box[2] / r.width, box[3] / r.height);
    return [box[0] + (box[2] - r.width * sc) / 2, box[1] + (box[3] - r.height * sc) / 2, r.width * sc, r.height * sc];
  };
  const zoomAt = (cx, cy, f) => {
    const r = svgRef.current.getBoundingClientRect(), b = norm();
    const wx = b[0] + ((cx - r.left) / r.width) * b[2], wy = b[1] + ((cy - r.top) / r.height) * b[3];
    const w = b[2] * f, h = b[3] * f;
    setVb([wx - ((cx - r.left) / r.width) * w, wy - ((cy - r.top) / r.height) * h, w, h]);
  };
  const onWheel = (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY > 0 ? 1.15 : 1 / 1.15); };
  useEffect(() => { const el = svgRef.current; el.addEventListener('wheel', onWheel, { passive: false }); return () => el.removeEventListener('wheel', onWheel); });
  const world = (e, b) => { const r = svgRef.current.getBoundingClientRect(); return [b[0] + ((e.clientX - r.left) / r.width) * b[2], b[1] + ((e.clientY - r.top) / r.height) * b[3]]; };
  const onDown = (e) => {
    svgRef.current.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (e.button === 2) { drag.current = { rotating: true, x0: e.clientX, base: rot, moved: true }; return; }
    drag.current = { moved: false, b: norm(), x: e.clientX, y: e.clientY, d0: null };
    const hEl = e.target.closest?.('[data-handle]');
    const se = lay.entries.find((x) => x.part.id === sel);
    if (hEl && se) {
      const h = handlesOf(iso, se)[+hEl.getAttribute('data-handle')];
      if (h) { const b0 = norm(); setVb(b0); useIso.getState().snap(); drag.current = { handle: h, id: sel, b: b0, w0: world(e, b0), pd: projDir(h.axis, rot), moved: true }; }
    }
  };
  const onMove = (e) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, [e.clientX, e.clientY]);
    const r = svgRef.current.getBoundingClientRect();
    if (drag.current?.rotating) { useIso.getState().setRot(drag.current.base + Math.round((e.clientX - drag.current.x0) / 80)); return; }
    if (drag.current?.handle) {
      const dh = drag.current, w = world(e, dh.b);
      const dl = ((w[0] - dh.w0[0]) * dh.pd[0] + (w[1] - dh.w0[1]) * dh.pd[1]) / (dh.pd[0] * dh.pd[0] + dh.pd[1] * dh.pd[1] || 1);
      let v = Math.round((dh.handle.val + dl) / 5) * 5;
      v = Math.max(dh.handle.min, dh.handle.max != null ? Math.min(dh.handle.max, v) : v);
      if (v !== dh.last) { dh.last = v; useIso.getState().patchLive(dh.id, { [dh.handle.key]: v }); }
      return;
    }
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (drag.current.d0) { zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, drag.current.d0 / d); }
      drag.current.d0 = d; drag.current.moved = true; return;
    }
    const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
    if (!drag.current.moved && Math.hypot(dx, dy) < 5) return;
    drag.current.moved = true;
    const b = drag.current.b;
    setVb([b[0] - (dx / r.width) * b[2], b[1] - (dy / r.height) * b[3], b[2], b[3]]);
  };
  const onUp = (e) => {
    pts.current.delete(e.pointerId);
    const d = drag.current;
    if (d && !d.moved && pts.current.size === 0) {
      const t = document.elementFromPoint(e.clientX, e.clientY);
      const port = t?.closest?.('[data-port]')?.getAttribute('data-port');
      const part = t?.closest?.('[data-part]')?.getAttribute('data-part');
      const S = useIso.getState();
      const ce = part && lay.entries.find((x) => x.part.id === part && isKappe(x.part));
      if (S.cutMode && ce) { S.addCut(part, cutFromClick(iso, ce, S.cutMode, world(e, norm()), rot)); S.select(part); }
      else if (port) S.selectPort(port);
      else if (part) S.select(part);
      else S.select(null);
    }
    if (pts.current.size === 0) drag.current = null;
  };
  const b = vb || (() => box)();
  return (
    <div className="isocv">
      <svg ref={svgRef} viewBox={b.join(' ')} preserveAspectRatio="xMidYMid meet" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} style={{ touchAction: 'none' }}
        dangerouslySetInnerHTML={{ __html: primsToSVG(zPrims) }} />
      {cutMode && <div className="cuthint">Teilung {cutMode === 'q' ? 'quer' : 'längs'}: auf die Kappe tippen</div>}
      <div className="isocv-btns">
        <button className="ico" onClick={() => useIso.getState().setRot(rot - 1)} title="Ansicht drehen">⟲</button>
        <button className="ico" onClick={() => useIso.getState().setRot(rot + 1)} title="Ansicht drehen">⟳</button>
        <button className={'ico' + (showNo ? ' on' : '')} onClick={() => useIso.getState().setShowNo(!showNo)} title={showNo ? 'Positionsnummern ausblenden' : 'Positionsnummern einblenden'}>Pos</button>
        <button className={'ico' + (showDim ? ' on' : '')} onClick={() => useIso.getState().setShowDim(!showDim)} title={showDim ? 'Maßlinien ausblenden' : 'Maßlinien einblenden'}>Maß</button>
        <button className="ico" onClick={() => setVb(null)} title="Einpassen">⤢</button>
      </div>
    </div>
  );
}

export default function IsoMode({ onExit, crumb, askKanal, onKanalDone }) {
  const S = useIso.getState;
  const site = useIso((s) => s.site), isos = useIso((s) => s.isos), cur = useIso((s) => s.cur), sel = useIso((s) => s.sel), selPort = useIso((s) => s.selPort), canUndo = useIso((s) => s.past.length > 0), view3d = useIso((s) => s.view3d), showNo3 = useIso((s) => s.showNo);
  const iso = isos.find((i) => i.id === cur) || isos[0];
  const lay = useMemo(() => { setKanalCtx(site.kanal); return layoutIso(iso); }, [iso, site.kanal]);
  const checks = useMemo(() => { try { return checkIso(iso, lay, site.kanal); } catch { return []; } }, [iso, lay, site.kanal]);
  const mount = useIso((s) => s.mount);
  const ghostMount = useMemo(() => {
    if (!mount) return null;
    const gp = mountPart(iso, lay, mount.on, 'ghost', useIso.getState().mountRev), isoG = { ...iso, parts: [...iso.parts, gp] }, layG = layoutIso(isoG);
    return { iso: isoG, lay: layG, xd: mountDims(layG, mount.on, gp.D || gp.h, gp.w || 0, gp.D || gp.h) };
  }, [mount, iso, lay]);
  const selMountDims = useMemo(() => { const p = lay.entries.find((e) => e.part.id === sel)?.part; return p && p.on ? mountDims(lay, p.on, p.D || p.h || 100, p.w || 0, p.D || p.h || 100) : undefined; }, [lay, sel]);
  const entry = lay.entries.find((e) => e.part.id === sel);
  const rows = useMemo(() => isoRows(iso, lay), [iso, lay]);
  const port = lay.free.find((f) => f.key === selPort) || lay.free[lay.free.length - 1];
  const rund = iso.kind === 'rund';
  const [msg, setMsg] = useState('');
  const [kdlg, setKdlg] = useState(!!askKanal);
  const [bdlg, setBdlg] = useState(false);
  const [endKey, setEndKey] = useState(null);
  // D2.5: Löschen nur nach Rückfrage; die Folgeteile werden mit derselben Logik ermittelt wie beim Löschen selbst (removePart / removePortChildren)
  const [partAsk, setPartAsk] = useState(null);
  const descr = (p) => { const en = lay.entries.find((x) => x.part.id === p.id); return en ? (p.type === 'kantung' ? `Kantung (an Pos ${en.no})` : `Pos ${en.no} · ${partName(p, rund)}`) : partName(p, rund); };
  const askDel = (id) => {
    const e = lay.entries.find((x) => x.part.id === id);
    if (!e) return;
    const keep = new Set(removePart(iso, id).map((p) => p.id));
    const gone = iso.parts.filter((p) => !keep.has(p.id) && p.id !== id);
    setPartAsk({ label: e.part.type === 'kantung' ? `die Kantung an Position ${e.no}` : `Position ${e.no} (${partName(e.part, rund)})`, items: gone.map(descr), run: () => S().delPart(id) });
  };
  const askDelNoz = (tank, nz, i) => {
    const key = tank.id + ':n' + nz.id, keep = new Set(removePortChildren(iso, key).map((p) => p.id));
    const gone = iso.parts.filter((p) => !keep.has(p.id)), te = lay.entries.find((x) => x.part.id === tank.id);
    setPartAsk({ label: `Anschluss ${i + 1} am Behälter${te ? ` Position ${te.no}` : ''}`, items: gone.map(descr), nozzle: true, run: () => S().setNoz(tank.id, tank.noz.filter((x) => x.id !== nz.id), key) });
  };
  const [bg, setBg] = useState(() => { try { return localStorage.getItem('isolab.bg') || 'hell'; } catch { return 'hell'; } });
  const cycleBg = () => { const n = { hell: 'grau', grau: 'dunkel', dunkel: 'hell' }[bg]; setBg(n); try { localStorage.setItem('isolab.bg', n); } catch { /* egal */ } };
  const [delAsk, setDelAsk] = useState(null);
  const [pdfParts, setPdfParts] = useState(() => { try { return localStorage.getItem('isolab.pdfparts') === '1'; } catch { return false; } });
  const togglePdfParts = (v) => { setPdfParts(v); try { localStorage.setItem('isolab.pdfparts', v ? '1' : '0'); } catch { /* egal */ } };
  const kanal = useMemo(() => kanalOf(site), [site.kanal]);
  const [ghost, setGhost] = useState(null);
  const nearestPort = (ev) => {
    if (S().view3d) return pick3D.fn ? pick3D.fn(ev.clientX, ev.clientY) : null;
    const cv = document.querySelector('.isocv svg');
    if (!cv) return null;
    let best = null, bd = Infinity;
    cv.querySelectorAll('circle[data-port]').forEach((c) => { const b = c.getBoundingClientRect(); const dd = Math.hypot(ev.clientX - (b.left + b.width / 2), ev.clientY - (b.top + b.height / 2)); if (dd < bd) { bd = dd; best = c.getAttribute('data-port'); } });
    return best;
  };
  // Bauteil aus der Leiste in die Zeichnung ziehen: rastet am nächsten freien „+“ ein; einfaches Tippen fügt am gewählten Ende an
  // Stutzen: auf ein Bauteil ziehen, Vorschau mit Maßen, Loslassen setzt ihn
  const snapAt = (ev) => {
    const svg = document.querySelector('.isocv svg');
    if (!svg || S().view3d) return null;
    const r = svg.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return null;
    const vbx = svg.getAttribute('viewBox').split(/[ ,]+/).map(Number), sc = Math.max(vbx[2] / r.width, vbx[3] / r.height), b0 = [vbx[0] + (vbx[2] - r.width * sc) / 2, vbx[1] + (vbx[3] - r.height * sc) / 2];
    const wp = [b0[0] + (ev.clientX - r.left) * sc, b0[1] + (ev.clientY - r.top) * sc], rot = S().rot;
    const hit = snapMount(lay, (q) => projectPt(q, rot), (n) => facingPt(n, rot), wp);
    return hit && hit.dist < 120 * sc ? { on: { id: hit.id, x: hit.x, ang: hit.ang, t: hit.t } } : null;
  };
  const startMount = (e) => {
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const mv = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      moved = true;
      S().setMount(snapAt(ev));
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (ev.type === 'pointercancel') { S().setMount(null); return; } // Leiste wurde gescrollt: nichts anfuegen
      if (!moved) { // Tippen: auf das gewählte Bauteil in der Mitte setzen
        S().setMount(null);
        const he = lay.entries.find((x) => x.part.id === S().sel && MOUNT_HOSTS.includes(x.part.type)) || [...lay.entries].reverse().find((x) => MOUNT_HOSTS.includes(x.part.type));
        if (he) S().addMount({ id: he.part.id, x: Math.round(hostLen(he) / 2 / 5) * 5, ang: upAng(he, Math.round(hostLen(he) / 2 / 5) * 5), t: 0 });
        return;
      }
      const m = S().mount;
      if (m) S().addMount(m.on); else S().setMount(null);
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const startDrag = (e, type) => {
    if (type === 'stutzen' || type === 'rev') { S().setMountRev(type === 'rev'); return startMount(e); }
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const mv = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      moved = true;
      setGhost({ x: ev.clientX, y: ev.clientY, l: typesOf(port?.size?.D != null)[type] });
      const k = nearestPort(ev);
      if (k) S().selectPort(k);
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      setGhost(null);
      if (ev.type === 'pointercancel') return; // Leiste wurde gescrollt: nichts anfuegen
      if (!moved) { S().addPart(type); return; }
      const cv = S().view3d ? document.querySelector('.iso3d') : document.querySelector('.isocv svg');
      if (!cv) return;
      const r = cv.getBoundingClientRect();
      if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) { const k = nearestPort(ev); if (k) S().selectPort(k); S().addPart(type); }
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const flashT = useRef(null);
  const flash = (t) => { setMsg(t); clearTimeout(flashT.current); flashT.current = setTimeout(() => setMsg(''), /UNVOLLST/.test(t) ? 20000 : t.length > 20 ? 9000 : 2500); }; // alter Timer darf neue Meldung nicht vorzeitig löschen
  const [chk, setChk] = useState(null);
  const pdfGo = async (all) => {
    const list = all ? isos : [iso];
    try {
      const blob = isoPDF(site, list, S().rot, { parts: pdfParts });
      const inc = PDF_INCOMPLETE.slice();
      await saveFile(`${safeName(site.name || 'Baustelle')}_Isometrie_${all ? 'alle' : iso.name}${inc.length ? '_UNVOLLSTAENDIG' : ''}.pdf`, blob, 'application/pdf');
      flash(inc.length ? `⚠ PDF UNVOLLSTÄNDIG – nicht gezeichnet: ${inc.join(' | ')}. Nicht als vollständigen Plan verwenden!` : PDF_WARN.length ? `PDF erstellt, aber ${PDF_WARN.length} Linie(n) fehlen: ${PDF_WARN[0]}` : 'PDF erstellt');
    } catch (err) { flash('PDF-Fehler: ' + (err && err.message ? err.message : err)); }
  };
  const pdf = (all) => {
    const groups = checkAll(all ? isos : [iso], site.kanal).map((g) => ({ name: 'Isometrie ' + g.iso.name, list: g.list }));
    setKanalCtx(site.kanal);
    if (groups.some((g) => g.list.length)) setChk({ groups, all });
    else pdfGo(all);
  };
  const json = async () => { try { await saveFile(`${safeName(site.name || 'Baustelle')}_Isometrien.json`, buildIsosFile(site, isos), 'application/json'); markExported(); } catch (e) { flash('Sichern fehlgeschlagen: ' + (e && e.message ? e.message : e)); } };
  const [impAsk, setImpAsk] = useState(null);
  // Datei lesen → prüfen → erst nach Bestätigung die Isometrien dieser Bestellung ersetzen (Rückgängig bleibt möglich)
  const importJson = (f) => {
    const r = new FileReader();
    r.onerror = () => flash('Die Datei konnte nicht gelesen werden.');
    r.onload = () => {
      const res = parseFile(String(r.result));
      if (!res.ok) flash('Nicht geladen: ' + res.msg);
      else if (res.kind !== 'isos') flash('Diese Datei enthält Projekte, keine Isometrien. Bitte auf der Projektseite über „Import“ laden.');
      else if (!S().isos.some((q) => q.parts.length)) applyImport(res); // nichts Vorhandenes, das überschrieben würde
      else setImpAsk({ res, name: f.name });
    };
    r.readAsText(f);
  };
  const applyImport = (res) => { S().mut(() => ({ site: res.site || { name: '' }, isos: res.isos, cur: res.isos[0].id, sel: null, selPort: 'start' })); flash('Isometrien geladen'); };
  const doImport = () => { const { res } = impAsk; setImpAsk(null); applyImport(res); };
  const sizeEd = rund
    ? <><span className="lbl">Blech-Ø</span><Num w={70} label="Blech-Ø" unit="mm" value={iso.size.D} onCommit={(v) => S().patchIso({ size: { D: Math.max(10, v) } })} /></>
    : <><span className="lbl">Blech B×H</span><Num w={64} label="Blech Breite" unit="mm" value={iso.size.w} onCommit={(v) => S().patchIso({ size: { ...iso.size, w: Math.max(10, v) } })} /><span>×</span><Num w={64} label="Blech Höhe" unit="mm" value={iso.size.h} onCommit={(v) => S().patchIso({ size: { ...iso.size, h: Math.max(10, v) } })} /></>;
  return (
    <div className={`iso bg-${bg}`}>
      <header className="top">
        {onExit && <button onClick={onExit} title="Zurück zur Bestellung">← Zurück</button>}
        {crumb && <span className="title crumb">{crumb}</span>}
        <button onClick={() => setKdlg(true)} title="Aufbau der Kanäle: Ecken, Stehfalz, Diagonalen">Kanalaufbau</button>
        <button onClick={() => setBdlg(true)} title="Firma, Lieferadresse, Termin … für Kappen-/Behälter-Blatt">Bestelldaten</button>
        <button className="ico" onClick={cycleBg} title="Hintergrund: hell / grau / dunkel">◐</button>
        <button className="ico" disabled={!canUndo} onClick={() => S().undo()} title="Rückgängig">↶</button>
        <div className="seg"><button className={!view3d ? 'on' : ''} onClick={() => S().setView3d(false)}>2D Isometrie</button><button className={view3d ? 'on' : ''} onClick={() => S().setView3d(true)}>3D</button></div>
        <span className="spacer" />
        <label className="chk" title="Im PDF: Hauptseite, Stückliste und danach jedes Bauteil einzeln mit allen Maßen"><input type="checkbox" checked={pdfParts} onChange={(e) => togglePdfParts(e.target.checked)} /> mit Einzelteil-Blättern</label>
        <button onClick={() => pdf(false)}>PDF {iso.name}</button>
        {isos.length > 1 && <button onClick={() => pdf(true)}>PDF alle</button>}
        <button className="ico" onClick={json} title="Isometrien als Datei sichern">⭳</button>
        <label className="btnlike" title="Isometrien aus Datei laden">⭱<input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; f && importJson(f); }} /></label>
      </header>
      <div className="isotabs">
        {isos.map((i) => <button key={i.id} className={i.id === iso.id ? 'on' : ''} onClick={() => S().setCur(i.id)}>{i.name}</button>)}
        <button className="danger" title="Aktuelles Blatt löschen" onClick={() => { if (delAsk === iso.id) { setDelAsk(null); S().delIso(iso.id); } else { setDelAsk(iso.id); setTimeout(() => setDelAsk(null), 4000); } }}>{delAsk === iso.id ? `Wirklich löschen? (${iso.parts.length} Teile)` : `🗑 Blatt ${iso.name} löschen`}</button>
        <button onClick={() => S().addIso(iso.kind)}>＋ Isometrie</button>
      </div>
      <div className="isomain">
        {view3d ? <Iso3D showNo={showNo3} onToggleNo={() => S().setShowNo(!showNo3)} iso={iso} lay={lay} kanal={kanal} sel={sel} selPort={selPort} onSelect={(id) => S().select(id)} onPort={(k) => S().selectPort(k)} /> : <IsoView iso={ghostMount ? ghostMount.iso : iso} lay={ghostMount ? ghostMount.lay : lay} xdims={ghostMount ? ghostMount.xd : selMountDims} selOv={ghostMount ? 'ghost' : undefined} />}
        <div className="isopanel">
          <CheckList list={checks} onPick={(id) => S().select(id)} onFix={(c) => { S().patchPart(c.id, c.fix.patch); flash('Geändert: ' + c.fix.changes.map((x) => `${x.what} ${x.from} → ${x.to} ${x.unit}`).join('; ')); }} />
          <div className="isobox"><Sect key={iso.id} title={`Isometrie ${iso.name} · Einstellungen`} defaultOpen={iso.parts.length === 0}>
            <div className="row"><span className="lbl">Isometrie</span><input className="txt" style={{ maxWidth: 80 }} value={iso.name} onChange={(e) => S().patchIso({ name: e.target.value })} /><select value={iso.kind} disabled={iso.parts.length > 0} title={iso.parts.length ? 'Startquerschnitt nur bei leerer Isometrie änderbar' : ''} onChange={(e) => S().setKind(e.target.value)}><option value="eckig">Start eckig</option><option value="rund">Start rund</option></select>
              </div>
            <div className="row">{sizeEd}</div>
            <div className="row"><span className="lbl">Startteil</span><select value={iso.stand ? '1' : ''} onChange={(e) => S().patchIso({ stand: !!e.target.value })}><option value="">liegend</option><option value="1">stehend</option></select></div>
            <div className="row"><span className="lbl">Blech</span><select value={iso.sheet} onChange={(e) => S().patchIso({ sheet: e.target.value })}>{[...new Set([...BLECH, iso.sheet])].map((b) => <option key={b} value={b}>{b}</option>)}</select></div>
            <div className="row"><span className="lbl">Notiz</span><input className="txt" value={iso.note} onChange={(e) => S().patchIso({ note: e.target.value })} placeholder="z.B. Raum, Strang, Stockwerk" /></div>
          </Sect></div>
          {entry && <div className="isobox"><PartEditor key={entry.part.id} iso={iso} entry={entry} lay={lay} onEnd={setEndKey} onDel={askDel} onDelNoz={askDelNoz} /></div>}
          <div className="isobox"><Sect title={`Teileliste Isometrie ${iso.name}`} defaultOpen={false}>
            <table className="isotab"><thead><tr><th>Pos</th><th>Teil</th><th>Maße</th>{rows.some((r) => r[3] !== '–') && <th>Naht</th>}</tr></thead>
              <tbody>{lay.entries.filter((e) => !e.dup).map((e, i) => (
                <tr key={e.part.id} className={e.part.id === sel ? 'on' : ''} onClick={() => S().select(e.part.id)}>
                  <td>{e.no}</td><td>{partName(e.part, e.round)}{e.qty > 1 ? ` (${e.qty}×)` : ''}</td><td>{partDims(iso, e)}</td>{rows.some((r) => r[3] !== '–') && <td>{rows[i][3]}</td>}</tr>))}
                {!lay.entries.length && <tr><td colSpan={4} className="muted">Noch kein Teil – wähle oben ein Bauteil am Startpunkt.</td></tr>}
              </tbody></table>
          </Sect></div>
        </div>
      </div>
      <div className="palette">
        <span className="chip pchip">{port ? port.label : '–'}</span>
        <div className="isotypes">
          {Object.entries(typesOf(port?.size?.D != null)).filter(([k]) => k !== 'tee').map(([k, l]) => <button key={k} className="pbtn" disabled={!port && k !== 'stutzen' && k !== 'rev'} onPointerDown={(e) => startDrag(e, k)}><TypeIcon k={k} /><span>{l}</span></button>)}
        </div>
      </div>
      {partAsk && (
        <Confirm title={partAsk.nozzle ? 'Anschluss löschen?' : 'Bauteil löschen?'} yes="Endgültig löschen" danger onYes={() => { const a = partAsk; setPartAsk(null); a.run(); }} onNo={() => setPartAsk(null)}>
          <p>Möchtest du <b>{partAsk.label}</b> wirklich löschen?</p>
          {partAsk.items.length > 0
            ? <><p>{partAsk.nozzle ? <>Dabei {partAsk.items.length === 1 ? 'wird' : 'werden'} <b>{partAsk.items.length} angeschlossene{partAsk.items.length === 1 ? 's Bauteil' : ' Bauteile'}</b> entfernt:</> : <>Dabei {partAsk.items.length === 1 ? 'wird' : 'werden'} zusätzlich <b>{partAsk.items.length} abhängige{partAsk.items.length === 1 ? 's Bauteil' : ' Bauteile'}</b> entfernt:</>}</p>
              <ul className="delitems">{partAsk.items.slice(0, 12).map((t, k) => <li key={k}>{t}</li>)}{partAsk.items.length > 12 && <li>… und {partAsk.items.length - 12} weitere</li>}</ul>
              <p>Diese Aktion kann Auswirkungen auf den weiteren Leitungsverlauf haben.</p></>
            : <p>Es werden keine weiteren Bauteile entfernt.</p>}
          <p className="muted">Mit „Rückgängig“ lässt sich das zurücknehmen.</p>
        </Confirm>
      )}
      {impAsk && (
        <Confirm title="Isometrien ersetzen?" yes="Ersetzen" danger onYes={doImport} onNo={() => setImpAsk(null)}>
          <p>Datei <b>{impAsk.name}</b> enthält {impAsk.res.isos.length} Isometrie{impAsk.res.isos.length === 1 ? '' : 'n'} mit {impAsk.res.info.counts.parts} Teilen{impAsk.res.info.legacy ? ' (ältere Datei ohne Prüfsumme)' : ' (Prüfsumme in Ordnung)'}.</p>
          <p>Die jetzigen {isos.length} Isometrie{isos.length === 1 ? '' : 'n'} dieser Bestellung ({isos.reduce((n, q) => n + q.parts.length, 0)} Teile) werden ersetzt. Mit „Rückgängig“ lässt sich das zurücknehmen.</p>
        </Confirm>
      )}
      {endKey && <EndDialog iso={iso} lay={lay} portKey={endKey} onClose={() => setEndKey(null)} actions={{ setChild: (id, cur, patch) => S().setChild(id, cur, patch), add: (k2, t, r) => S().addChild(k2, t, r), del: (id) => askDel(id), close: (k2) => S().closeFace(k2) }} />}
      {bdlg && <BestellDialog bd={site.bd} pname={site.pname} onChange={(b) => S().setBd(b)} onClose={() => setBdlg(false)} />}
      {kdlg && <KanalDialog kanal={kanal} size={lay.entries.find((e) => !e.round)?.pin.size || iso.size} onChange={(k) => S().setKanal(k)} onClose={() => { setKdlg(false); onKanalDone && onKanalDone(); }} />}
      {chk && <CheckDialog groups={chk.groups} onCancel={() => setChk(null)} onGo={() => { const a = chk.all; setChk(null); pdfGo(a); }} />}
      {msg && <div className="toast">{msg}</div>}
      {ghost && <div className="ghost" style={{ left: ghost.x, top: ghost.y }}>{ghost.l}</div>}
    </div>
  );
}
