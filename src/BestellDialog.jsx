import { BD_KEYS } from './orderSheets';

const LS = 'isolab.bd.defaults';
export const bdDefaults = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };

export default function BestellDialog({ bd, pname, onChange, onClose }) {
  const dflt = bdDefaults();
  const val = (k) => (bd?.[k] ?? (k === 'projekt' ? pname : dflt[k]) ?? '');
  const set = (k, v) => {
    const next = { ...(bd || {}) };
    BD_KEYS.forEach(([kk]) => { if (next[kk] == null) next[kk] = val(kk); });
    next[k] = v;
    if (k === 'firma' || k === 'tel') { try { localStorage.setItem(LS, JSON.stringify({ ...dflt, [k]: v })); } catch { /* egal */ } }
    onChange(next);
  };
  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
        <div className="dlghead"><b>Bestelldaten (für Kappen- und Behälter-Blatt)</b><button onClick={onClose}>Fertig</button></div>
        {BD_KEYS.map(([k, l]) => (
          <label key={k} className="row" style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0' }}>
            <span style={{ width: 130 }}>{l}</span>
            <input type={k === 'termin' ? 'date' : 'text'} style={{ flex: 1 }} value={val(k)} onChange={(e) => set(k, e.target.value)} />
          </label>
        ))}
        <div className="hint" style={{ opacity: 0.7, fontSize: 12 }}>Gilt nur für diese Bestellung. Firma und Telefon werden für neue Bestellungen vorgeschlagen.</div>
      </div>
    </div>
  );
}
