import React, { useState } from 'react';

// Fehler = Maß fehlt/ist ungültig oder Geometrie unmöglich → Plan/PDF kann falsch oder unvollständig sein.
// Warnung = Plan ist zeichenbar, aber auffällig (Berührung, ungewöhnliche Form, offener Abzweig …).
const countTxt = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function Row({ c, onPick, onFix }) {
  const [open, setOpen] = useState(false);
  const err = c.lvl === 'err';
  return (
    <li className={'chkrow ' + (err ? 'e' : 'w') + (c.id && onPick ? ' pick' : '')} onClick={() => c.id && onPick && onPick(c.id)}>
      <span className={'chktag ' + (err ? 'e' : 'w')}>{err ? 'FEHLER' : 'WARNUNG'}</span>
      {c.undrawn && <span className="chktag miss">fehlt im Plan</span>}
      <span className="chktxt">{c.text}</span>
      {c.hint && <div className="chkhint">→ {c.hint}</div>}
      {c.fix && onFix && !open && <button className="chkfixbtn" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>Vorschlag ansehen</button>}
      {c.fix && !onFix && <div className="chkhint">Korrekturvorschlag: {c.fix.label} (in der Prüfliste der Isometrie ansehen und bestätigen)</div>}
      {c.fix && open && (
        <div className="chkfix" onClick={(e) => e.stopPropagation()}>
          <b>{c.fix.label}</b>
          <ul>{c.fix.changes.map((ch, i) => <li key={i}>{ch.what}: <s>{ch.from} {ch.unit}</s> → <b>{ch.to} {ch.unit}</b></li>)}</ul>
          <div className="chknote">Es wird nichts geändert, bevor du bestätigst. Alles andere bleibt unverändert.</div>
          <button className="chkok" onClick={() => { setOpen(false); onFix(c); }}>Übernehmen</button>
          <button onClick={() => setOpen(false)}>Verwerfen</button>
        </div>
      )}
    </li>
  );
}

// Liste der Prüfergebnisse: Fehler (rot) zuerst, dann Warnungen (gelb). Klick auf eine Zeile wählt das Teil.
export function CheckList({ list, onPick, onFix }) {
  if (!list || !list.length) return null;
  const errs = list.filter((c) => c.lvl === 'err'), warns = list.filter((c) => c.lvl !== 'err');
  return (
    <div className={'ischeck ' + (errs.length ? 'err' : 'warn')}>
      <b>{errs.length ? `⚠ ${countTxt(errs.length, 'Fehler', 'Fehler')}` : ''}{errs.length && warns.length ? ' · ' : ''}{warns.length ? countTxt(warns.length, 'Warnung', 'Warnungen') : ''}</b>
      <ul>{errs.map((c, i) => <Row key={'e' + i} c={c} onPick={onPick} onFix={onFix} />)}{warns.map((c, i) => <Row key={'w' + i} c={c} onPick={onPick} onFix={onFix} />)}</ul>
    </div>
  );
}

// Dialog vor dem PDF-Export: groups = [{ name, list }]. Zeigt alle Fehler UND Warnungen.
export function CheckDialog({ groups, onGo, onCancel }) {
  const all = groups.flatMap((g) => g.list);
  const ne = all.filter((c) => c.lvl === 'err').length, nw = all.length - ne, miss = all.some((c) => c.undrawn);
  return (
    <div className="chkback" onClick={onCancel}>
      <div className="chkdlg" onClick={(e) => e.stopPropagation()}>
        <h3>Vor dem PDF prüfen</h3>
        <p><b>{[ne ? countTxt(ne, 'Fehler', 'Fehler') : '', nw ? countTxt(nw, 'Warnung', 'Warnungen') : ''].filter(Boolean).join(' und ')}</b>
          {ne ? ' – Fehler können zu falschen oder fehlenden Teilen im PDF führen.' : ' – der Plan ist zeichenbar, bitte kurz prüfen.'}</p>
        {miss && <p className="chkmiss">Achtung: Mindestens ein Teil fehlt im PDF oder ist unvollständig. Das PDF wird dann deutlich als „UNVOLLSTÄNDIG“ gekennzeichnet und der Dateiname erhält den Zusatz „_UNVOLLSTAENDIG“.</p>}
        {groups.filter((g) => g.list.length).map((g, i) => (
          <div key={i}>{groups.length > 1 && <h4>{g.name}</h4>}<CheckList list={g.list} /></div>
        ))}
        <div className="chkbtn"><button onClick={onCancel}>Zurück zur Korrektur</button><button className={ne ? 'danger' : ''} onClick={onGo}>{ne ? (miss ? 'Trotzdem erstellen (unvollständig)' : 'Trotzdem erstellen') : 'PDF erstellen'}</button></div>
      </div>
    </div>
  );
}
