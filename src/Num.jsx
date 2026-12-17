import { useEffect, useRef } from 'react';
import { parseNumInput, inputNote, classifyResult } from './numInput';
import { notify, clearNotice } from './Notice';

// Zahlenfeld. Übernimmt beim Verlassen (oder Enter). Jede Abweichung zwischen Eingabe und gültigem Wert wird gemeldet;
// die Grenzen selbst liegen weiterhin in den onCommit-Funktionen der Felder.
export function Num({ value, onCommit, w, label, unit }) {
  const ref = useRef(null);
  const latest = useRef(value);
  latest.current = value;
  useEffect(() => { const el = ref.current; if (el && document.activeElement !== el) el.value = String(value ?? ''); }, [value]);
  const flag = (el) => { el.classList.add('numadj'); setTimeout(() => el.classList.remove('numadj'), 3500); };
  const commit = (el) => {
    const raw = el.value, r = parseNumInput(raw), cur0 = latest.current;
    if (!r.ok) { el.value = String(cur0 ?? ''); flag(el); notify(inputNote(r.kind, { raw: String(raw).trim(), cur: cur0, label, unit }), 'warn', 8000); return; }
    if (r.v === cur0) { el.value = String(cur0 ?? ''); clearNotice(); return; }
    let ok;
    try { ok = onCommit(r.v); } catch { ok = false; }
    if (ok === false) { el.value = String(latest.current ?? ''); flag(el); notify(inputNote('abgelehnt', { cur: latest.current, label, unit }), 'warn', 8000); return; }
    // nach dem Rendern prüfen, was tatsächlich gilt
    setTimeout(() => {
      const cur = latest.current, kind = classifyResult(r.v, cur);
      if (el.isConnected && document.activeElement !== el) el.value = String(cur ?? '');
      if (kind) { if (el.isConnected) flag(el); notify(inputNote(kind, { v: r.v, cur, label, unit }), 'warn', 7000); } else clearNotice(); // eine alte Meldung gilt nach einer ordentlichen Eingabe nicht mehr
    }, 0);
  };
  return (
    <input
      ref={ref} className="num" style={w ? { width: w } : null} defaultValue={String(value ?? '')} inputMode="decimal"
      onBlur={(e) => commit(e.target)}
      onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
    />
  );
}
