import { useState } from 'react';
import { CORNER_TYPES, CORNER_NAMES, zuschnitt, defaultKanal } from './isoModel';
import { Num } from './Num';

// Glyph einer Eckverbindung (Ecke bei 0,0; Blech läuft nach +x bzw. +y nach innen)
function Glyph({ t, ov }) {
  const L = 62, F = Math.max(8, Math.min(34, ov * 1.1)), g = 5;
  const P = (pts, c, w = 2.2, dash) => <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke={c} strokeWidth={w} strokeDasharray={dash} strokeLinecap="round" />;
  const hor = '#4a5d70', side = '#6d8bab', fl = '#e0711a';
  switch (t) {
    case 'h-aussen': return <>{P([[g, g], [g, L]], side)}{P([[0, 0], [L, 0]], hor)}{P([[0, 0], [0, F]], fl, 2.6)}</>;
    case 'h-innen': return <>{P([[0, 0], [0, L]], side)}{P([[g, g], [L, g]], hor)}{P([[g, g], [g, g + F]], fl, 2.6)}</>;
    case 's-aussen': return <>{P([[0, g], [L, g]], hor)}{P([[0, 0], [0, L]], side)}{P([[0, 0], [F, 0]], fl, 2.6)}</>;
    case 's-innen': return <>{P([[0, 0], [L, 0]], hor)}{P([[g, g], [g, L]], side)}{P([[g, g], [g + F, g]], fl, 2.6)}</>;
    default: return <>{P([[0, 0], [L, 0]], hor)}{P([[0, g], [0, L]], side)}</>;
  }
}

const CORNER_POS = [[1, 0, -1, 1], [0, 0, 1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]; // [x-Rand, y-Rand, sx, sy]

export default function KanalDialog({ kanal, size, onChange, onClose }) {
  const [k, setK] = useState(0);
  const kn = kanal;
  const W = 400, H = 300, x0 = 90, x1 = 310, y0 = 70, y1 = 230;
  const setC = (i, patch) => onChange({ ...kn, corners: kn.corners.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const z = zuschnitt(size.w ? size : { w: 400, h: 300 }, kn);
  return (
    <div className="modal" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg">
        <div className="row"><b>Kanalaufbau (gilt für das ganze Projekt)</b><span className="spacer" /><button onClick={onClose}>Fertig</button></div>
        <div className="dlgbody">
          <svg viewBox={`0 0 ${W} ${H}`} className="kansvg">
            <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="#f4f7fa" stroke="#aab7c4" strokeDasharray="4 3" />
            <text x={(x0 + x1) / 2} y={(y0 + y1) / 2} textAnchor="middle" fontSize="12" fill="#7a8a9a">Querschnitt</text>
            <text x={(x0 + x1) / 2} y={y0 - 28} textAnchor="middle" fontSize="11" fill="#5b6b7b">Deckel</text>
            <text x={(x0 + x1) / 2} y={y1 + 36} textAnchor="middle" fontSize="11" fill="#5b6b7b">Boden</text>
            {CORNER_POS.map(([bx, by, sx, sy], i) => {
              const cx = bx ? x1 : x0, cy = by ? y1 : y0;
              return (
                <g key={i} style={{ cursor: 'pointer' }} onClick={() => setK(i)}>
                  <circle cx={cx} cy={cy} r={i === k ? 26 : 20} fill={i === k ? '#2f6fed22' : 'transparent'} stroke={i === k ? '#2f6fed' : 'transparent'} />
                  <g transform={`translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${sx > 0 ? 0 : 0} 0)`}><Glyph t={kn.corners[i].t} ov={kn.corners[i].ov} /></g>
                  <circle cx={cx} cy={cy} r="4" fill={i === k ? '#2f6fed' : '#333'} />
                  <text x={cx + (bx ? 12 : -12)} y={cy + (by ? 22 : -14)} textAnchor={bx ? 'start' : 'end'} fontSize="10.5" fill="#2f6fed">{i + 1}</text>
                </g>
              );
            })}
          </svg>
          <div className="kanctl">
            <div className="row"><b>Ecke {k + 1} · {CORNER_NAMES[k]}</b></div>
            <svg viewBox="-8 -8 150 125" className="kansvg" style={{ width: 200, alignSelf: 'center' }}>
              <g transform="translate(18 18) scale(1.6)"><Glyph t={kn.corners[k].t} ov={kn.corners[k].ov} /></g>
              <text x="2" y="112" fontSize="6.5" fill="#5b6b7b">grau = Deckel/Boden · blau = Seite · orange = Kantung</text>
            </svg>
            <div className="row"><span className="lbl">Ausführung</span>
              <select value={kn.corners[k].t} onChange={(e) => setC(k, { t: e.target.value })}>{Object.entries(CORNER_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            {kn.corners[k].t !== 'stumpf' && <div className="row"><span className="lbl">Überlappung</span><Num w={64} label="Überlappung" unit="mm" value={kn.corners[k].ov} onCommit={(v) => setC(k, { ov: Math.max(1, v) })} /> mm</div>}
            <div className="row"><button onClick={() => onChange({ ...kn, corners: kn.corners.map(() => ({ ...kn.corners[k] })) })}>Auf alle 4 Ecken übertragen</button></div>
            <div className="row" style={{ marginTop: 8 }}><label><input type="checkbox" checked={!!kn.stehfalz} onChange={(e) => onChange({ ...kn, stehfalz: e.target.checked })} /> Stehfalz</label></div>
            <div className="row"><label><input type="checkbox" checked={!!kn.diag} onChange={(e) => onChange({ ...kn, diag: e.target.checked })} /> Diagonalen</label></div>
            <div className="row"><label><input type="checkbox" checked={!!kn.wetter} onChange={(e) => onChange({ ...kn, wetter: e.target.checked })} /> wetterfeste Ausführung</label></div>
            <div className="row"><button onClick={() => onChange(defaultKanal())}>Zurücksetzen</button></div>
          </div>
        </div>
      </div>
    </div>
  );
}
