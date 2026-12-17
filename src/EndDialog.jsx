import { useState } from 'react';
import { Num } from './Num';
import { typesOf, partName, childRect, freeRects, overlaps } from './isoModel';

// Endfläche mit mehreren Anschlüssen: Teile auf Ausschnitten der Fläche, Rest mit Deckeln verschließen
export default function EndDialog({ iso, lay, portKey, actions, onClose }) {
  const port = lay.ports.get(portKey);
  const [type, setType] = useState('straight');
  if (!port || port.size.w == null) return null;
  const W = port.size.w, H = port.size.h;
  const kids = iso.parts.filter((p) => p.from === portKey);
  const rectOf = (p) => childRect(p, W, H);
  const solid = kids.filter((p) => !p.auto);
  const rects = kids.map(rectOf);
  const free = freeRects(W, H, solid.map(rectOf));
  const bad = overlaps(rects) || rects.some((r) => r.l < -0.01 || r.b < -0.01 || r.l + r.w > W + 0.01 || r.b + r.h > H + 0.01);
  const noOf = (p) => lay.entries.find((e) => e.part.id === p.id)?.no;
  const nm = (p) => `Pos ${noOf(p) ?? '?'} · ${partName(p, false)}${p.auto ? ' (automatisch)' : ''}`;
  const colors = ['#4f8cff', '#35b37e', '#e0711a', '#9a6bff', '#d64f7a'];
  const SW = 220, k = SW / W, SH = H * k;
  const set = (p, patch) => actions.setChild(p.id, rectOf(p), patch);
  const fld = (p, key, label) => {
    const r = rectOf(p);
    return <label className="endf"><span>{label}</span><Num w={64} label={label} unit="mm" value={Math.round(r[key] * 100) / 100} onCommit={(v) => set(p, { [key]: v })} /></label>;
  };
  return (
    <div className="modal" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg">
        <div className="row"><b>Endfläche {lay.ports.get(portKey).label} · {Math.round(W)} × {Math.round(H)} mm</b><span className="spacer" /><button onClick={onClose}>Fertig</button></div>
        <div className="dlgbody">
          <div>
            <svg width={SW + 24} height={SH + 24} viewBox={`-12 -12 ${SW + 24} ${SH + 24}`} style={{ background: '#fff', borderRadius: 8 }}>
              <rect x="0" y="0" width={SW} height={SH} fill="#f3f6fa" stroke="#334" strokeWidth="1.2" strokeDasharray="4 3" />
              {free.map((r, i) => <rect key={'f' + i} x={r.l * k} y={SH - (r.b + r.h) * k} width={r.w * k} height={r.h * k} fill="#ffe3b3" stroke="#e0711a" strokeDasharray="3 2" opacity="0.8" />)}
              {kids.map((p, i) => { const r = rectOf(p); return <g key={p.id}><rect x={r.l * k} y={SH - (r.b + r.h) * k} width={r.w * k} height={r.h * k} fill={p.auto ? '#cfd8e3' : colors[i % colors.length]} fillOpacity={p.auto ? 0.9 : 0.55} stroke="#223" /><text x={(r.l + r.w / 2) * k} y={SH - (r.b + r.h / 2) * k + 4} fontSize="12" textAnchor="middle" fill="#111" fontWeight="700">{noOf(p)}</text></g>; })}
              <text x={SW / 2} y={-2} fontSize="10" textAnchor="middle" fill="#556">oben</text>
            </svg>
          </div>
          <div style={{ flex: 1, minWidth: 240 }}>
            {kids.map((p) => (
              <div key={p.id} className="endrow">
                <div className="row"><b style={{ fontSize: 13 }}>{nm(p)}</b><span className="spacer" /><button className="danger" onClick={() => actions.del(p.id)} title="Teil und alles was daran hängt löschen">✕</button></div>
                {!p.auto || true ? <div className="endgrid">{fld(p, 'w', 'Breite')}{fld(p, 'h', 'Höhe')}{fld(p, 'l', 'Links')}{fld(p, 'b', 'Unten')}</div> : null}
              </div>
            ))}
            {bad && <div style={{ color: '#ff6b6b', fontSize: 13, margin: '6px 0' }}>Achtung: Teile überschneiden sich oder ragen über die Endfläche hinaus.</div>}
            <div className="row" style={{ marginTop: 8, gap: 6 }}>
              <select value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(typesOf(false)).filter(([t]) => t !== 'torund' && t !== 'rev').map(([t, n]) => <option key={t} value={t}>{n}</option>)}
              </select>
              <button disabled={!free.length} onClick={() => actions.add(portKey, type, free.reduce((a, r) => (r.w * r.h > a.w * a.h ? r : a), free[0]))}>+ Teil anschließen</button>
            </div>
            <div style={{ marginTop: 10 }}>
              {free.length > 0
                ? <><div style={{ fontSize: 13, marginBottom: 4 }}>Freie Restfläche: {free.map((r) => `${Math.round(r.w)}×${Math.round(r.h)}`).join(', ')} mm</div>
                  <button onClick={() => actions.close(portKey)}>Rest mit Deckeln verschließen ({free.length})</button></>
                : <div style={{ fontSize: 13 }}>Die Endfläche ist vollständig belegt.</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
