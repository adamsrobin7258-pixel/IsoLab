import { useEffect, useMemo, useState } from 'react';
import { saveFile } from './io';
import { getState, subscribe, dismissNote, readBackupCopy, readDefekt, lastExported, fmtTs, REASON } from './storage';

const cnt = (c) => `${c.projects} Projekt${c.projects === 1 ? '' : 'e'} · ${c.orders} Bestellung${c.orders === 1 ? '' : 'en'} · ${c.isos} Isometrie${c.isos === 1 ? '' : 'n'} · ${c.parts} Teile`;

// Dauerhafte Meldung bei Speicherproblemen (bleibt, bis wieder erfolgreich gespeichert wurde) + Hinweise vom Laden.
export function SaveBanner({ exportAll }) {
  const [s, setS] = useState(getState());
  const [hid, setHid] = useState(null);
  useEffect(() => subscribe(setS), []);
  const err = s.lock ? { key: 'lock', text: s.lock.text } : s.fail ? { key: s.fail.since, text: s.fail.text } : null;
  const rawOut = async () => { const d = readDefekt(); if (d) await saveFile(`IsoLab_Rohdaten_defekt_${new Date(d.ts).toISOString().slice(0, 10)}.json`, d.raw, 'application/json'); };
  return (
    <>
      {err && hid === err.key && <button className="savepill" onClick={() => setHid(null)}>⚠ Nicht gespeichert</button>}
      {(err && hid !== err.key) || s.notes.length ? (
        <div className="savebanner" role="alert">
          {err && hid !== err.key && (
            <div className="sb err">
              <span>{err.text}</span>
              <span className="sbbtn"><button onClick={exportAll}>Als Datei sichern</button><button onClick={() => setHid(err.key)}>Ausblenden</button></span>
            </div>
          )}
          {s.notes.map((n) => (
            <div key={n.id} className={`sb ${n.level}`}>
              <span>{n.text}</span>
              <span className="sbbtn">{n.act === 'defekt' && <button onClick={rawOut}>Rohdaten sichern</button>}<button onClick={() => dismissNote(n.id)}>OK</button></span>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

export function BackupDialog({ projects, onClose, onSaveAll, onFile, onCopy, flash }) {
  const copy = useMemo(() => readBackupCopy(), []);
  const bad = useMemo(() => readDefekt(), []);
  const last = lastExported();
  const c = { projects: projects.length, orders: 0, isos: 0, parts: 0 };
  projects.forEach((p) => p.orders.forEach((o) => { c.orders++; o.isos.forEach((i) => { c.isos++; c.parts += i.parts.length; }); }));
  const rawOut = async () => { try { await saveFile(`IsoLab_Rohdaten_defekt_${new Date(bad.ts).toISOString().slice(0, 10)}.json`, bad.raw, 'application/json'); } catch (e) { flash('Sichern fehlgeschlagen: ' + (e && e.message ? e.message : e), 8000); } };
  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg bkdlg" onClick={(e) => e.stopPropagation()}>
        <h3>Datensicherung</h3>
        <p className="muted">In der App: {cnt(c)}<br />Letzte Sicherungsdatei: {last ? fmtTs(last) : 'noch keine erstellt'}</p>
        <button onClick={() => { onClose(); onSaveAll(); }}>Alle Projekte als Datei sichern</button>
        <label className="btnlike">Sicherung aus Datei wiederherstellen …<input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; f && onFile(f); }} /></label>
        <p className="muted small">Die Sicherungsdatei enthält alle Projekte samt Prüfsumme. Speichere sie außerhalb der App (Cloud, E-Mail, PC). Vor dem Wiederherstellen wird gefragt; der jetzige Stand wird vorher als Sicherheitskopie abgelegt.</p>
        {copy && copy.valid && <button onClick={() => onCopy(copy)}>Vorherigen Stand wiederherstellen ({fmtTs(copy.ts)}, {REASON[copy.reason] || copy.reason})</button>}
        {copy && !copy.valid && <p className="bkbad">{copy.text}</p>}
        {bad && <button onClick={rawOut}>Unlesbare Rohdaten vom {fmtTs(bad.ts)} als Datei sichern</button>}
        <button onClick={onClose}>Schließen</button>
      </div>
    </div>
  );
}

export function RestoreDialog({ res, from, name, reason, current, onCancel, onDo }) {
  const c = res.info.counts;
  return (
    <div className="modal" onClick={onCancel}>
      <div className="dlg bkdlg" onClick={(e) => e.stopPropagation()}>
        <h3>Sicherung wiederherstellen?</h3>
        <p>{from === 'kopie' ? <>Sicherheitskopie vom <b>{fmtTs(new Date(res.info.created).getTime())}</b> ({REASON[reason] || reason})</> : <>Datei <b>{name}</b>{res.info.created ? <> · erstellt {fmtTs(new Date(res.info.created).getTime())}</> : null}{res.info.legacy ? ' · ältere Datei ohne Prüfsumme' : ' · Prüfsumme in Ordnung'}</>}</p>
        <p>Enthält: <b>{cnt(c)}</b><br />Aktuell in der App: <b>{cnt(current)}</b></p>
        <p className="bkwarn"><b>Alles ersetzen</b> löscht alle jetzigen Projekte und setzt die Sicherung an ihre Stelle. Der jetzige Stand wird vorher als Sicherheitskopie abgelegt. <b>Hinzufügen</b> lässt alles Vorhandene unverändert und legt die gesicherten Projekte zusätzlich an.</p>
        <div className="bkbtns"><button onClick={onCancel}>Abbrechen</button><button onClick={() => onDo('add')}>Zu vorhandenen hinzufügen</button><button className="danger" onClick={() => onDo('replace')}>Alles ersetzen</button></div>
      </div>
    </div>
  );
}
