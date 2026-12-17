// Bestellblätter (Kappen / Behälter) für den Lieferanten – werden hinten an die PDF angehängt
import { TEIL_ANG, layoutIso, isKappe, bauartOf, BAUART, KMAT, KOPF, matCodeOf, tankDims } from './isoModel';

const W = 297, M = 10;
export const BD_KEYS = [['firma', 'Firma'], ['adresse', 'Lieferadresse'], ['ansprech', 'Ansprechpartner'], ['tel', 'Telefon'], ['termin', 'Liefertermin'], ['projekt', 'Bauvorhaben / Projekt']];
const n0 = (v) => (v == null || v === '' || Number.isNaN(+v) ? '' : String(Math.round(+v * 10) / 10).replace('.', ','));

export function collectOrderParts(isos) {
  const kappen = [], tanks = [];
  isos.forEach((iso) => {
    if (iso.kind !== 'rund' && !iso.parts.some((p) => p.type === 'kappe' || p.type === 'tank' || p.type === 'armcap' || p.type === 'flcap')) return;
    const lay = layoutIso(iso);
    lay.entries.forEach((e) => {
      if (e.dup) return;
      const pos = isos.length > 1 ? `${iso.name}/${e.no}` : String(e.no), qty = e.qty || 1;
      if (e.part.type === 'tank') tanks.push({ pos, pt: e.part, iso, qty });
      else if (e.round && isKappe(e.part)) kappen.push({ pos, pt: e.part, iso, qty });
    });
  });
  return { kappen, tanks };
}

const hdr = (doc, site, title, sub) => {
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(0);
  doc.text(title, M, M + 5);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal');
  doc.text(sub, W - M, M + 4, { align: 'right' });
  doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(M, M + 8, W - M, M + 8);
};
const box = (doc, x, y, w, h, label, val, o = {}) => {
  doc.setDrawColor(90); doc.setLineWidth(0.25); doc.rect(x, y, w, h);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(o.ls || 6.5); doc.setTextColor(90);
  if (label) doc.text(label, x + 1.5, y + 3.2);
  doc.setTextColor(0); doc.setFontSize(o.fs || 9.5); doc.setFont('helvetica', 'bold');
  if (val != null && val !== '') doc.text(doc.splitTextToSize(String(val), w - 3).slice(0, o.lines || 2), x + 1.5, y + (label ? 7.6 : 4.5));
  doc.setFont('helvetica', 'normal');
};
const kopfBlock = (doc, site) => {
  const bd = site.bd || {}, y = M + 11, w = (W - 2 * M) / 3;
  const vals = { ...bd, projekt: bd.projekt || site.pname || '' };
  BD_KEYS.forEach(([k, l], i) => box(doc, M + (i % 3) * w, y + Math.floor(i / 3) * 12, w, 12, l, vals[k]));
  return y + 26;
};

// Glyphen für Teilung A–G (Kreis mit Trennlinien)
const teilGlyph = (doc, cx, cy, r, t, on) => {
  doc.setDrawColor(on ? 0 : 150); doc.setLineWidth(on ? 0.5 : 0.2);
  doc.circle(cx, cy, r, 'S');
  const ln = (a) => doc.line(cx, cy, cx + r * Math.cos(a), cy + r * Math.sin(a));
  const ang = (TEIL_ANG[t] || []).map((g) => -(g * Math.PI) / 180);
  ang.forEach(ln);
};

function kappenSheet(doc, site, list, first) {
  const rows = 14, pages = Math.max(1, Math.ceil(list.length / rows));
  const cols = [['Pos.', 14], ['Menge', 14], ['Material', 20], ['Bauart', 18], ['Teilung', 18], ['Breite/Ø (mm)', 26], ['Tiefe (mm)', 22], ['Ausladung (mm)', 26], ['Länge (mm)', 22], ['Bemerkung', 0]];
  const used = cols.reduce((a, c) => a + c[1], 0); cols[cols.length - 1][1] = W - 2 * M - used;
  for (let pg = 0; pg < pages; pg++) {
    if (!first || pg > 0) doc.addPage('a4', 'landscape');
    hdr(doc, site, 'Bestellblatt Kappen', `${site.name || ''}  ·  ${new Date().toLocaleDateString('de-DE')}${pages > 1 ? `  ·  Seite ${pg + 1}/${pages}` : ''}`);
    let y = kopfBlock(doc, site);
    // Legende
    const lw = (W - 2 * M) / 3;
    box(doc, M, y, lw, 24, 'Material', '', {});
    doc.setFontSize(7.5); doc.setTextColor(0);
    Object.entries(KMAT).forEach(([k, n], i) => doc.text(`${k} = ${n}`, M + 2, y + 8 + i * 3.4));
    box(doc, M + lw, y, lw, 24, 'Bauarten', '', {});
    Object.entries(BAUART).forEach(([k, n], i) => doc.text(`${k} = ${n}`, M + lw + 2, y + 8 + i * 3.4));
    doc.setFontSize(6.5); doc.setTextColor(90); doc.text(doc.splitTextToSize('Bemerkung z. B.: stehend, Riffelbord, genietet, Haften, selbstsichernde Schlösser, abgeflacht, Radiusangabe bei abgerundeten Kappen', lw - 4), M + lw + 2, y + 19.5);
    box(doc, M + 2 * lw, y, lw, 24, 'Teilung', '', {});
    ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach((t, i) => { const cx = M + 2 * lw + 8 + i * 10.5; teilGlyph(doc, cx, y + 13, 4, t); doc.setFontSize(7); doc.setTextColor(0); doc.text(t, cx, y + 21.5, { align: 'center' }); });
    y += 28;
    const rh = 8.2;
    let x = M;
    doc.setFillColor(235, 235, 235); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(0);
    cols.forEach(([t, w]) => { doc.setFillColor(235, 235, 235); doc.rect(x, y, w, 9, 'FD'); doc.setTextColor(0); doc.text(doc.splitTextToSize(t, w - 2), x + w / 2, y + 4, { align: 'center' }); x += w; });
    y += 9; doc.setFont('helvetica', 'normal');
    for (let r = 0; r < rows; r++) {
      const it = list[pg * rows + r], pt = it?.pt, ba = pt ? bauartOf(pt) : '';
      const vals = pt ? [it.pos, n0((pt.menge ?? 1) * (it.qty || 1)), pt.kmat || matCodeOf(it.iso.sheet), ba, pt.teil || 'A', n0(pt.Dc), ba === 'FK' ? '' : n0(pt.hn), ba === 'FK' ? '' : n0(pt.aus || ''), n0(pt.len), pt.bem || ''] : [];
      x = M;
      cols.forEach(([, w], c) => { doc.setDrawColor(90); doc.setLineWidth(0.2); doc.rect(x, y, w, rh); doc.setFontSize(9); if (vals[c]) doc.text(String(vals[c]), c === cols.length - 1 ? x + 1.5 : x + w / 2, y + 5.4, c === cols.length - 1 ? {} : { align: 'center' }); x += w; });
      y += rh;
    }
    doc.setFontSize(6.5); doc.setTextColor(110); doc.text('Pos. = Positionsnummer in der Zeichnung · Maße in mm', M, 205); doc.setTextColor(0);
  }
}

function tankSheet(doc, site, it, first, idx, total) {
  const pt = it.pt, bd = site.bd || {};
  if (!first) doc.addPage('a4', 'landscape');
  hdr(doc, site, `Bestellblatt Behälter · Pos ${it.pos}`, `${site.name || ''}  ·  ${new Date().toLocaleDateString('de-DE')}${total > 1 ? `  ·  ${idx + 1}/${total}` : ''}`);
  let y = kopfBlock(doc, site);
  const cw = (W - 2 * M) / 4, Dt = tankDims(pt).Dt, hs = pt.heads || [];
  const row = (cells, h = 12) => { cells.forEach(([l, v, span = 1], i) => box(doc, M + cells.slice(0, i).reduce((a, c) => a + (c[2] || 1), 0) * cw, y, cw * span, h, l, v)); y += h; };
  row([['Anfrage / Auftrag', pt.art || 'Anfrage'], ['Material', `${pt.kmat || matCodeOf(it.iso.sheet)} · ${KMAT[pt.kmat || matCodeOf(it.iso.sheet)] || ''}`], ['Anzahl Stück', n0((pt.menge ?? 1) * (it.qty || 1))], ['Behälterlage', pt.lage || 'liegend']]);
  row([['Blechdicke (mm)', n0(pt.blech)], ['Behälter Ø ohne Isolierung (mm)', n0(pt.Dc)], ['Isolierdicke (mm)', n0(pt.iso)], ['Gesamt Ø (mm)', n0(Dt)]]);
  row([['Mantellänge Schweißnaht zu Schweißnaht (mm)', n0(pt.len), 2], ['Rundnahtüberlappung (mm)', pt.rn == null ? 'Standard' : `Sondermaß ${n0(pt.rn)}`], ['Längsnahtüberlappung (mm)', pt.ln == null ? 'Standard' : `Sondermaß ${n0(pt.ln)}`]]);
  row([['Lage der Längsnähte', (pt.seams || []).length ? (pt.seams || []).map((g) => `${g}°`).join(', ') : '–'], ['Bemerkung', pt.bem || '', 3]]);
  y += 3;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(0); doc.text('Behälterköpfe (alle Maße inkl. Isolierung)', M, y + 3); y += 6;
  const hw = (W - 2 * M) / 2;
  [0, 1].forEach((i) => {
    const h = hs[i] || {}, x0 = M + i * hw, bw = hw - (i ? 0 : 2);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(i === 0 ? 'Kopf oben / links' : 'Kopf unten / rechts', x0, y + 3);
    const sub = h.form === 'eben' ? (h.sub === 'stoss' ? 'Stoßkappe' : 'Loser Deckel') : '';
    const cells = [['Kopfform', `${KOPF[h.form] || ''}${sub ? ` (${sub})` : ''}`], ['D / Mannloch (mm)', h.dstd !== false ? 'D = Standard' : n0(h.D)], ['Höhe (mm)', h.form === 'eben' ? '' : n0(h.h)], [h.form === 'zeppelin' ? 'Bordhöhe (mm)' : 'Zarge (mm)', n0(h.form === 'zeppelin' ? h.bh : h.z)], ['Anzahl pro Behälter', '1'], ['Teilung Segmente', `${h.seg ?? 4} Segmente`]];
    cells.forEach(([l, v], k) => box(doc, x0 + (k % 2) * (bw / 2), y + 5 + Math.floor(k / 2) * 12, bw / 2, 12, l, v));
    // kleine Skizze des Kopfs
    const sx = x0 + 2, sy = y + 44, sw = bw - 4;
    doc.setDrawColor(90); doc.setLineWidth(0.3);
    const hh = Math.min(10, Math.max(4, (h.h || 20) * 0.06)), r = 8, cx = sx + sw / 2;
    doc.rect(sx, sy - 1, sw, 34);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(90); doc.text('Skizze (nicht maßstäblich)', sx + 1.5, sy + 2); doc.setTextColor(0);
    const bx = cx - 20, ex = cx + 20, by = sy + 30;
    doc.line(bx, by, bx, by - 2 * r + 2); doc.line(ex, by, ex, by - 2 * r + 2);
    doc.line(bx, by, ex, by);
    const yTop = by - 2 * r + 2;
    if (h.form === 'trichter') { doc.line(bx, yTop, cx - 8, yTop - hh); doc.line(ex, yTop, cx + 8, yTop - hh); doc.line(cx - 8, yTop - hh, cx + 8, yTop - hh); }
    else if (h.form === 'kalotte' || h.form === 'zeppelin') { doc.ellipse(cx, yTop, 20, hh, 'S'); }
    else doc.line(bx, yTop, ex, yTop);
  });
  doc.setFontSize(6.5); doc.setTextColor(110); doc.text('Maße in mm · Position in der Zeichnung: ' + it.pos, M, 205); doc.setTextColor(0);
  void bd;
}

export function appendOrderSheets(doc, site, isos, noFirst) {
  const { kappen, tanks } = collectOrderParts(isos);
  let first = !!noFirst;
  const addP = () => { if (!first) doc.addPage('a4', 'landscape'); first = false; };
  if (kappen.length) { addP(); kappenSheet(doc, site, kappen, true); }
  tanks.forEach((t, i) => { addP(); tankSheet(doc, site, t, true, i, tanks.length); });
  return kappen.length + tanks.length;
}
