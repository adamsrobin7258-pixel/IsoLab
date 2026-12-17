import { useState, useMemo, useEffect } from 'react';
import { create } from 'zustand';
import IsoMode, { useIso, setSaveHook } from './IsoMode';
import { newIso, uid, layoutIso, isoArea, checkAll } from './isoModel';
import { CheckDialog } from './Checks';
import { isoPDF, PDF_WARN, PDF_INCOMPLETE, buildScene, primsToSVG } from './isoDraw';
import { saveFile, safeName } from './io';
import { loadAll as loadStored, readCurrent, persist, replaceAll, backupBeforeDelete, buildBackupFile, buildProjectFile, parseFile, markExported, countsOf, STATUS } from './storage';
import { SaveBanner, BackupDialog, RestoreDialog } from './Backup';
import { NoticeHost } from './Notice';

// Daten: siehe src/storage.js (Schema 1): { schema, projects: [ { id, name, ort, kanal, upd, orders: [ { id, name, nr, date, lieferant, status, upd, isos, cur } ] } ] }
export { STATUS };
const today = () => new Date().toISOString().slice(0, 10);
const newOrder = (name) => ({ id: uid(), name, nr: '', date: today(), lieferant: '', status: 'offen', upd: Date.now(), isos: [newIso('A', 'eckig')], cur: null });
const newProject = (name) => { const o = newOrder('Bestellung 1'); o.cur = o.isos[0].id; return { id: uid(), name, ort: '', kanal: undefined, kanalSet: false, upd: Date.now(), orders: [o] }; };
// Altbestand (Schlüssel isolab.iso.v1) als ein Projekt übernehmen
const legacyProject = (o) => { const p = newProject(o.site?.name || 'Altbestand'); p.kanal = o.site?.kanal; p.orders[0].isos = o.isos; p.orders[0].cur = o.cur || o.isos[0].id; return p; };

const useProj = create((set, get) => ({
  projects: loadStored(legacyProject),
  _save: () => persist(get().projects),
  mutP: (pid, fn) => { set((s) => ({ projects: s.projects.map((p) => (p.id === pid ? { ...fn(p), upd: Date.now() } : p)) })); get()._save(); },
  mutO: (pid, oid, fn) => get().mutP(pid, (p) => ({ ...p, orders: p.orders.map((o) => (o.id === oid ? { ...fn(o), upd: Date.now() } : o)) })),
  addProject: (name) => { const p = newProject(name); set((s) => ({ projects: [p, ...s.projects] })); get()._save(); return p; },
  delProject: (pid) => { backupBeforeDelete(); set((s) => ({ projects: s.projects.filter((p) => p.id !== pid) })); get()._save(); },
  dupProject: (pid) => { const p = get().projects.find((x) => x.id === pid); if (!p) return; const c = JSON.parse(JSON.stringify(p)); c.id = uid(); c.name += ' (Kopie)'; c.upd = Date.now(); c.orders.forEach((o) => { o.id = uid(); }); set((s) => ({ projects: [c, ...s.projects] })); get()._save(); },
  addOrder: (pid, copyOf) => get().mutP(pid, (p) => {
    const src = copyOf && p.orders.find((o) => o.id === copyOf);
    const o = src ? { ...JSON.parse(JSON.stringify(src)), id: uid(), name: `${src.name} (Kopie)`, status: 'offen', date: today() } : newOrder(`Bestellung ${p.orders.length + 1}`);
    if (!o.cur) o.cur = o.isos[0].id;
    return { ...p, orders: [o, ...p.orders] };
  }),
  delOrder: (pid, oid) => { backupBeforeDelete(); return get().mutP(pid, (p) => ({ ...p, orders: p.orders.filter((o) => o.id !== oid) })); },
  // d: bereits von parseFile geprüftes Projekt (frische Kopie). Fügt hinzu, überschreibt nichts.
  importProject: (d) => { d.id = uid(); d.upd = Date.now(); d.orders.forEach((o) => { o.id = uid(); }); set((s) => ({ projects: [d, ...s.projects] })); get()._save(); },
  // Wiederherstellung: erst in den Speicher schreiben (mit Sicherheitskopie), nur bei Erfolg den Zustand übernehmen.
  restoreAll: (list, mode) => {
    const fresh = list.map((p) => ({ ...JSON.parse(JSON.stringify(p)) }));
    if (mode === 'add') { fresh.forEach((p) => { p.id = uid(); p.orders.forEach((o) => { o.id = uid(); }); }); }
    const next = mode === 'add' ? [...fresh, ...get().projects] : fresh;
    const r = replaceAll(next);
    if (r.ok) set({ projects: readCurrent(legacyProject) }); // Zustand aus dem tatsächlich Gespeicherten neu laden
    return r;
  },
}));

const cnt = (o) => ({ isos: o.isos.length, parts: o.isos.reduce((s, i) => s + i.parts.length, 0) });
const fmtM2 = (mm2) => { const v = mm2 / 1e6; return `${v.toLocaleString('de-DE', { minimumFractionDigits: v < 10 ? 2 : 1, maximumFractionDigits: v < 10 ? 2 : 1 })} m²`; };
const areaCache = new WeakMap();
const orderArea = (o) => { let v = areaCache.get(o.isos); if (v == null) { v = o.isos.reduce((a, i) => a + isoArea(i), 0); areaCache.set(o.isos, v); } return v; };
const fmtDate = (d) => (d ? d.split('-').reverse().join('.') : '');

function useDelAsk() {
  const [ask, setAsk] = useState(null);
  const click = (id, fn) => { if (ask === id) { setAsk(null); fn(); } else { setAsk(id); setTimeout(() => setAsk((a) => (a === id ? null : a)), 4000); } };
  return [ask, click];
}

export const Logo = ({ size = 28 }) => (
  <svg className="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6db3ff" /><stop offset="1" stopColor="#2766c9" /></linearGradient></defs>
    <path d="M32 6 56 19v26L32 58 8 45V19z" fill="url(#lg)" />
    <path d="M32 32 56 19M32 32 8 19M32 32v26" stroke="#fff" strokeWidth="3" strokeLinejoin="round" fill="none" opacity=".92" />
    <path d="M32 6 56 19v26L32 58 8 45V19z" fill="none" stroke="#0b1b33" strokeWidth="2.5" strokeLinejoin="round" />
  </svg>
);
const STAT_COL = { offen: '#e0a82e', bestellt: '#3b8eea', geliefert: '#2fa866' };
const nextStatus = (st) => STATUS[(STATUS.indexOf(st) + 1) % STATUS.length];
const dayFmt = (t) => { const d = new Date(t), n = new Date(), dd = Math.floor((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return dd === 0 ? 'heute' : dd === 1 ? 'gestern' : `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };

// Vorschaubild der Isometrie mit den meisten Teilen
function Thumb({ order }) {
  const svg = useMemo(() => {
    try {
      const iso = [...order.isos].sort((a, b) => b.parts.length - a.parts.length)[0];
      if (!iso || !iso.parts.length) return null;
      const sc = buildScene(iso, layoutIso(iso), { rot: 0, ports: false, dims: false });
      const b = sc.bbox;
      return `<svg viewBox="${b[0]} ${b[1]} ${b[2] - b[0]} ${b[3] - b[1]}" preserveAspectRatio="xMidYMid meet">${primsToSVG(sc.prims.filter((p) => p.k !== 'text'))}</svg>`;
    } catch { return null; }
  }, [order]);
  return svg ? <div className="thumb" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="thumb empty-thumb">▱</div>;
}

function StatusBar({ orders }) {
  const n = orders.length || 1;
  return (
    <div className="sbar" title="Status der Bestellungen">
      {STATUS.map((st) => { const c = orders.filter((o) => o.status === st).length; return c ? <span key={st} style={{ flex: c / n, background: STAT_COL[st] }} /> : null; })}
    </div>
  );
}
const StatusCounts = ({ orders }) => (
  <span className="scounts">{STATUS.map((st) => { const c = orders.filter((o) => o.status === st).length; return c ? <span key={st}><i style={{ background: STAT_COL[st] }} />{c} {st}</span> : null; })}</span>
);

function Menu({ items, onClose }) {
  return (
    <>
      <div className="menu-bg" onClick={onClose} />
      <div className="pmenu">{items.map((it) => <button key={it.label} className={it.danger ? 'danger' : ''} onClick={it.fn}>{it.label}</button>)}</div>
    </>
  );
}

function Projects({ onOpen }) {
  const projects = useProj((s) => s.projects);
  const P = useProj.getState;
  const [q, setQ] = useState('');
  const [flt, setFlt] = useState('alle');
  const [sort, setSort] = useState('upd');
  const [menu, setMenu] = useState(null);
  const [ask, delClick] = useDelAsk();
  const [msg, setMsg] = useState('');
  const [dlg, setDlg] = useState(null); // 'backup' | { restore: parsed, from: 'datei' | 'kopie' }
  const flash = (t, ms = 2500) => { setMsg(t); clearTimeout(window.__isoMsgT); window.__isoMsgT = setTimeout(() => setMsg(''), ms); };
  const list = useMemo(() => projects
    .filter((p) => !q || `${p.name} ${p.ort}`.toLowerCase().includes(q.toLowerCase()))
    .filter((p) => (flt === 'archiv' ? !!p.done : !p.done && (flt === 'alle' || p.orders.some((o) => o.status === flt))))
    .sort((a, b) => (sort === 'name' ? (a.name || '').localeCompare(b.name || '') : b.upd - a.upd)), [projects, q, flt, sort]);
  const exportP = async (p) => { try { await saveFile(`${safeName(p.name)}_Projekt.json`, buildProjectFile(p), 'application/json'); markExported(); } catch (e) { flash('Sichern fehlgeschlagen: ' + (e && e.message ? e.message : e), 8000); } };
  // Datei lesen → prüfen → je nach Art: Projekt hinzufügen (überschreibt nichts) oder Sicherung zur Bestätigung vorlegen
  const importP = (f) => {
    const r = new FileReader();
    r.onerror = () => flash('Die Datei konnte nicht gelesen werden.', 6000);
    r.onload = () => {
      const res = parseFile(String(r.result));
      if (!res.ok) { flash('Nicht geladen: ' + res.msg, 8000); return; }
      if (res.kind === 'projekt') { P().importProject(res.projects[0]); flash('Projekt geladen'); } else if (res.kind === 'sicherung') setDlg({ restore: res, from: 'datei', name: f.name });
      else flash('Diese Datei enthält Isometrien einer Bestellung, keine Projekte. Bitte in der Bestellung über „Import“ laden.', 8000);
    };
    r.readAsText(f);
  };
  const saveAll = async () => { try { await saveFile(`IsoLab_Sicherung_${new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '_')}.json`, buildBackupFile(P().projects), 'application/json'); markExported(); flash('Sicherungsdatei erstellt'); } catch (e) { flash('Sichern fehlgeschlagen: ' + (e && e.message ? e.message : e), 8000); } };
  const doRestore = (mode) => { const d = dlg; setDlg(null); const r = P().restoreAll(d.restore.projects, mode); flash(r.ok ? (mode === 'add' ? 'Sicherung hinzugefügt' : 'Sicherung wiederhergestellt') : r.text, r.ok ? 3500 : 12000); };
  return (
    <div className="home">
      <header className="top"><span className="title titlebox"><Logo size={26} />IsoLab</span><span className="spacer" />
        <button onClick={() => setDlg('backup')} title="Alle Projekte sichern oder wiederherstellen">🛟 Sicherung</button>
        <label className="btnlike" title="Projekt oder Sicherung aus Datei laden">⭱ Import<input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; f && importP(f); }} /></label>
      </header>
      <div className="homebody">
        <div className="filters">
          <input className="txt" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="upd">Zuletzt bearbeitet</option><option value="name">Name A–Z</option></select>
        </div>
        <div className="chips">{['alle', ...STATUS, 'archiv'].map((f) => <button key={f} className={`chip${flt === f ? ' on' : ''}`} onClick={() => setFlt(f)}>{f === 'alle' ? 'Alle' : f === 'archiv' ? '📁 Archiv' : <><i style={{ background: STAT_COL[f] }} />{f}</>}</button>)}</div>
        {!list.length && <div className="empty">{projects.length ? 'Nichts gefunden.' : 'Noch kein Projekt. Mit ＋ unten rechts anlegen.'}</div>}
        <div className="cards">
          {list.map((p) => {
            const newest = [...p.orders].sort((a, b) => cnt(b).parts - cnt(a).parts || b.upd - a.upd)[0];
            return (
              <div className={`hcard pcard${p.done ? ' done' : ''}`} key={p.id}>
                <div className="hmain" onClick={() => onOpen(p.id)}>
                  {newest && <Thumb order={newest} />}
                  <div className="ptxt">
                    <b>{p.name || 'Ohne Namen'}{p.done ? <span className="muted"> · abgeschlossen</span> : null}</b>
                    <span className="muted">{p.orders.length} Bestellung{p.orders.length === 1 ? '' : 'en'}</span>
                  </div>
                </div>
                <div className="hact">
                  <button className="more" onClick={() => setMenu(menu === p.id ? null : p.id)} aria-label="Mehr">⋯</button>
                  {menu === p.id && <Menu onClose={() => setMenu(null)} items={[
                    { label: p.done ? 'Wieder öffnen (aus Archiv)' : 'Abschließen (archivieren)', fn: () => { setMenu(null); P().mutP(p.id, (x) => ({ ...x, done: !x.done })); setMsg(p.done ? 'Projekt wieder aktiv' : 'Projekt archiviert'); setTimeout(() => setMsg(''), 2500); } },
                    { label: 'Duplizieren', fn: () => { setMenu(null); P().dupProject(p.id); } },
                    { label: 'Als Datei sichern', fn: () => { setMenu(null); exportP(p); } },
                    { label: ask === p.id ? 'Wirklich löschen?' : 'Löschen', danger: true, fn: () => { delClick(p.id, () => { setMenu(null); P().delProject(p.id); }); } },
                  ]} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <button className="fab" onClick={() => { const p = P().addProject('Neues Projekt'); onOpen(p.id); }}>＋ Neues Projekt</button>
      {dlg === 'backup' && <BackupDialog projects={projects} onClose={() => setDlg(null)} onSaveAll={saveAll} onFile={(f) => { setDlg(null); importP(f); }} onCopy={(copy) => setDlg({ restore: { projects: copy.projects, info: { counts: copy.counts, created: new Date(copy.ts).toISOString() } }, from: 'kopie', reason: copy.reason })} flash={flash} />}
      {dlg && dlg.restore && <RestoreDialog res={dlg.restore} from={dlg.from} name={dlg.name} reason={dlg.reason} current={countsOf(projects)} onCancel={() => setDlg(null)} onDo={doRestore} />}
      {msg && <div className="toast">{msg}</div>}
    </div>
  );
}

function Orders({ pid, onBack, onOpen }) {
  const proj = useProj((s) => s.projects.find((p) => p.id === pid));
  const P = useProj.getState;
  const [ask, delClick] = useDelAsk();
  const [msg, setMsg] = useState('');
  const [menu, setMenu] = useState(null);
  const [edit, setEdit] = useState(null);
  const [chk, setChk] = useState(null);
  if (!proj) return null;
  const site = { name: proj.name, kanal: proj.kanal };
  const pdfParts = (() => { try { return localStorage.getItem('isolab.pdfparts') === '1'; } catch { return false; } })();
  const pdfGo = async (o) => { try { const blob = isoPDF({ ...site, name: `${proj.name} · ${o.name}`, bd: o.bd, pname: proj.name }, o.isos, 0, { parts: pdfParts }); const inc = PDF_INCOMPLETE.slice(); await saveFile(`${safeName(proj.name)}_${safeName(o.name)}${inc.length ? '_UNVOLLSTAENDIG' : ''}.pdf`, blob, 'application/pdf'); setMsg(inc.length ? '⚠ PDF UNVOLLSTÄNDIG – nicht gezeichnet: ' + inc.join(' | ') + '. Nicht als vollständigen Plan verwenden!' : PDF_WARN.length ? 'PDF erstellt, aber ' + PDF_WARN.length + ' Linie(n) fehlen: ' + PDF_WARN[0] : 'PDF erstellt'); clearTimeout(window.__isoMsgT); window.__isoMsgT = setTimeout(() => setMsg(''), inc.length ? 20000 : 2500); } catch (err) { setMsg('PDF-Fehler: ' + (err && err.message ? err.message : err)); setTimeout(() => setMsg(''), 6000); } };
  const pdf = (o) => { const groups = checkAll(o.isos, proj.kanal).map((g) => ({ name: 'Isometrie ' + g.iso.name, list: g.list })); if (groups.some((g) => g.list.length)) setChk({ groups, o }); else pdfGo(o); };
  const upO = (oid, patch) => P().mutO(pid, oid, (o) => ({ ...o, ...patch }));
  return (
    <div className="home">
      <header className="top"><button onClick={onBack}>← Projekte</button><span className="spacer" /></header>
      <div className="homebody">
        <div className="phead">
          <input className="txt big" value={proj.name} placeholder="Projektname" onChange={(e) => P().mutP(pid, (p) => ({ ...p, name: e.target.value }))} />
          <input className="txt" value={proj.ort} placeholder="Ort / Auftraggeber" onChange={(e) => P().mutP(pid, (p) => ({ ...p, ort: e.target.value }))} />
          <StatusBar orders={proj.orders} /><StatusCounts orders={proj.orders} />
        </div>
        <h2>Bestellungen</h2>
        {!proj.orders.length && <div className="empty">Noch keine Bestellung. Mit ＋ unten rechts anlegen.</div>}
        <div className="cards">
          {proj.orders.map((o) => {
            const c = cnt(o);
            return (
              <div className="hcard ocard" key={o.id}>
                <div className="orow">
                  <div className="hmain" onClick={() => onOpen(o.id)}>
                    <Thumb order={o} />
                    <div className="ptxt">
                      <b>{o.name || 'Ohne Namen'}{o.nr ? <span className="muted"> · Nr. {o.nr}</span> : null}</b>
                      <span className="muted">{[o.lieferant, fmtDate(o.date) + (c.parts ? ` · ${fmtM2(orderArea(o))}` : '')].filter(Boolean).join(' · ')}</span>
                    </div>
                  </div>
                  <button className="spill" style={{ borderColor: STAT_COL[o.status], color: STAT_COL[o.status] }} onClick={() => upO(o.id, { status: nextStatus(o.status) })} title="Tippen: Status weiterschalten"><i style={{ background: STAT_COL[o.status] }} />{o.status}</button>
                  <div className="hact">
                    <button className="more" onClick={() => setMenu(menu === o.id ? null : o.id)} aria-label="Mehr">⋯</button>
                    {menu === o.id && <Menu onClose={() => setMenu(null)} items={[
                      { label: 'Details bearbeiten', fn: () => { setMenu(null); setEdit(edit === o.id ? null : o.id); } },
                      { label: 'PDF erstellen', fn: () => { setMenu(null); pdf(o); } },
                      { label: 'Duplizieren', fn: () => { setMenu(null); P().addOrder(pid, o.id); } },
                      { label: ask === o.id ? 'Wirklich löschen?' : 'Löschen', danger: true, fn: () => { delClick(o.id, () => { setMenu(null); P().delOrder(pid, o.id); }); } },
                    ]} />}
                  </div>
                </div>
                {edit === o.id && (
                  <div className="ofields">
                    <div className="row"><span className="lbl">Name</span><input className="txt" value={o.name} onChange={(e) => upO(o.id, { name: e.target.value })} /></div>
                    <div className="row"><span className="lbl">Nr.</span><input className="txt" value={o.nr} onChange={(e) => upO(o.id, { nr: e.target.value })} /></div>
                    <div className="row"><span className="lbl">Datum</span><input className="txt" type="date" value={o.date} onChange={(e) => upO(o.id, { date: e.target.value })} /></div>
                    <div className="row"><span className="lbl">Lieferant</span><input className="txt" value={o.lieferant} onChange={(e) => upO(o.id, { lieferant: e.target.value })} /></div>
                    <div className="row"><span className="lbl">Status</span><select value={o.status} onChange={(e) => upO(o.id, { status: e.target.value })}>{STATUS.map((st) => <option key={st} value={st}>{st}</option>)}</select></div>
                    <button onClick={() => setEdit(null)}>Fertig</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <button className="fab" onClick={() => P().addOrder(pid)}>＋ Neue Bestellung</button>
      {chk && <CheckDialog groups={chk.groups} onCancel={() => setChk(null)} onGo={() => { const o = chk.o; setChk(null); pdfGo(o); }} />}
      {msg && <div className="toast">{msg}</div>}
    </div>
  );
}

export default function App() {
  const [splash, setSplash] = useState(2);
  useEffect(() => { const a = setTimeout(() => setSplash(1), 900), b = setTimeout(() => setSplash(0), 1400); return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  const Splash = splash ? <div className={`splash${splash === 1 ? ' out' : ''}`}><Logo size={84} /><b>IsoLab</b><span>Isometrie &amp; Aufmaß</span></div> : null;
  const [nav, setNav] = useState({ v: 'projects', pid: null, oid: null });
  const P = useProj.getState;
  const openOrder = (pid, oid) => {
    const p = P().projects.find((x) => x.id === pid), o = p?.orders.find((x) => x.id === oid);
    if (!o) return;
    const isos = o.isos.length ? o.isos : [newIso('A', 'eckig')];
    setSaveHook(null);
    useIso.setState({ site: { name: `${p.name} · ${o.name}`, kanal: p.kanal, bd: o.bd, pname: p.name }, isos, cur: isos.find((i) => i.id === o.cur)?.id || isos[0].id, sel: null, selPort: 'start', past: [], cutMode: null, view3d: false });
    setSaveHook(({ site, isos: is, cur }) => {
      useProj.getState().mutP(pid, (pp) => ({ ...pp, kanal: site.kanal, orders: pp.orders.map((oo) => (oo.id === oid ? { ...oo, isos: is, cur, bd: site.bd, upd: Date.now() } : oo)) }));
    });
    setNav({ v: 'editor', pid, oid });
  };
  const back = () => { setSaveHook(null); setNav((n) => ({ ...n, v: 'orders', oid: null })); };
  const B = <><NoticeHost /><SaveBanner exportAll={async () => { try { await saveFile(`IsoLab_Sicherung_${new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '_')}.json`, buildBackupFile(P().projects), 'application/json'); markExported(); } catch { /* Meldung folgt über Banner */ } }} /></>;
  if (nav.v === 'editor') {
    const p = P().projects.find((x) => x.id === nav.pid), o = p?.orders.find((x) => x.id === nav.oid);
    return <>{Splash}{B}<IsoMode key={nav.oid} onExit={back} crumb={`${p?.name || ''} › ${o?.name || ''}`} askKanal={p?.kanalSet === false} onKanalDone={() => p?.kanalSet === false && P().mutP(nav.pid, (pp) => ({ ...pp, kanalSet: true }))} /></>;
  }
  if (nav.v === 'orders') return <>{Splash}{B}<Orders pid={nav.pid} onBack={() => setNav({ v: 'projects', pid: null, oid: null })} onOpen={(oid) => openOrder(nav.pid, oid)} /></>;
  return <>{Splash}{B}<Projects onOpen={(pid) => setNav({ v: 'orders', pid, oid: null })} /></>;
}
