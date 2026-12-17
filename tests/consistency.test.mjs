// D1: Konsistenz zwischen Zeichnung, Teileliste (App), Stückliste im PDF und Einzelblättern im PDF – auch bei unvollständigen Plänen.
// Es wird KEINE eigene Berechnung nachgebaut: Erwartungswerte kommen aus denselben Funktionen wie in der App
// (layoutIso, isoRows, partName, partDims, checkIso). Geprüft wird, dass das erzeugte PDF genau das enthält, was diese Quellen liefern.
// Die einzige nachgebildete Formel ist die der Teileliste in IsoMode.jsx (partName + „(n×)“, partDims), sie steht dort im JSX-Code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { allScenes } from './lib/allScenes.mjs';
import { rect, round, chain, addPart, layoutIso, setKanalCtx, checkIso, KANAL, partDims } from './lib/scenes.mjs';
import { BAD } from './lib/invalid.mjs';
import { partName, entryUndrawn } from '../src/isoModel.js';
import { isoPDF, isoRows, PDF_INCOMPLETE, buildScene } from '../src/isoDraw.js';

// ---- Textaufzeichnung des PDF: jeder doc.text-Aufruf mit Seitennummer ----
const LOG = [];
// Haken beim Anlegen jedes PDF-Dokuments: jeder text()-Aufruf wird mit Seitennummer mitgeschrieben (Ausgabe bleibt unverändert)
jsPDF.API.events.push(['initialized', function () {
  const doc = this, t0 = doc.text;
  doc.text = function (t, ...r) { LOG.push({ page: doc.internal.getCurrentPageInfo().pageNumber, text: [].concat(t).map(String).join(' ') }); return t0.call(doc, t, ...r); };
}]);
const norm = (s) => String(s).replace(/\s+/g, '').replace(/NaN|undefined|Infinity/g, '?');

function makePdf(isos, kn, parts = true) {
  LOG.length = 0; setKanalCtx(kn);
  const b = isoPDF({ name: 't', kanal: kn }, isos, 0, { parts });
  return { log: LOG.slice(), incomplete: PDF_INCOMPLETE.slice(), blob: b };
}
/** Seiten je Isometrie: Beginn = Aufruf mit genau dem Titel „Isometrie <Name>“ */
function regionsOf(log, isos) {
  const starts = isos.map((iso) => { const e = log.find((l) => l.text === `Isometrie ${iso.name}`); assert.ok(e, `Titelseite der Isometrie ${iso.name} fehlt im PDF`); return e.page; });
  return isos.map((iso, i) => ({ iso, from: starts[i], to: i + 1 < isos.length ? starts[i + 1] - 1 : Infinity }));
}
const inRegion = (log, r) => log.filter((l) => l.page >= r.from && l.page <= r.to);

/** Prüft eine Isometrie vollständig gegen App-Quellen und PDF. Gibt Auffälligkeiten als Liste von Texten zurück. */
function checkOne(iso, kn, pdfLog, region, expectPartsPages = true) {
  const bad = [];
  setKanalCtx(kn);
  const lay = layoutIso(iso), uniq = lay.entries.filter((e) => !e.dup), rows = isoRows(iso, lay);
  const texts = inRegion(pdfLog, region), pages = [...new Set(texts.map((l) => l.page))];
  // 1) Positionen: eindeutig, ganzzahlig, 1..n; Zeichnung ↔ Liste
  // Gleiche Teile teilen sich eine Position (Menge n×); angehängte Kantungen tragen keine eigene Nummer. Eindeutig sind die Nummern der Zeilen der Teileliste.
  const nos = uniq.map((e) => e.no);
  if (new Set(nos).size !== nos.length) bad.push('Positionsnummern der Teileliste doppelt');
  if (!nos.every((n) => Number.isInteger(n) && n >= 1)) bad.push('Positionsnummer ungültig');
  for (const e of lay.entries.filter((x) => x.dup && x.part.type !== 'kantung')) if (!nos.includes(e.no)) bad.push(`Duplikat ${e.part.id} hat Pos ${e.no} ohne Teileliste-Zeile`);
  for (const e of lay.entries.filter((x) => x.part.type === 'kantung' && x.attach)) if (!e.dup) bad.push('Kantung mit Elternteil muss als Zusatz (dup) geführt werden');
  // Bekannter Befund (siehe test.todo unten): Kantung ganz ohne Elternteil hat weder Position noch Zeile in Teileliste/Stückliste
  // 2) Teileliste der App (IsoMode.jsx) ↔ isoRows (Quelle der PDF-Stückliste)
  if (rows.length !== uniq.length) bad.push(`Zeilen ${rows.length} ≠ Teile ${uniq.length}`);
  uniq.forEach((e, i) => {
    const appName = partName(e.part, e.round) + (e.qty > 1 ? ` (${e.qty}×)` : '');
    if (rows[i][0] !== String(e.no)) bad.push(`Pos ${e.no}: Stückliste-Pos ${rows[i][0]}`);
    if (rows[i][1] !== appName) bad.push(`Pos ${e.no}: Bezeichnung „${rows[i][1]}“ ≠ „${appName}“`);
    if (rows[i][2] !== partDims(iso, e)) bad.push(`Pos ${e.no}: Maße Stückliste ≠ Teileliste`);
  });
  // 3) Mengen: Summe der Mengen + angehängte Kantungen = alle Bauteile
  const kantDup = lay.entries.filter((e) => e.dup && e.part.type === 'kantung').length;
  const qsum = uniq.reduce((a, e) => a + (e.qty || 1), 0);
  if (qsum + kantDup !== lay.entries.length) bad.push(`Mengen ${qsum}+${kantDup} ≠ Bauteile ${lay.entries.length}`);
  // 4) Stückliste im PDF: jede nicht leere Zelle von isoRows steht im PDF (Pos/Bezeichnung/Maße/Naht/Blech/Bemerkung)
  const pdfCells = new Set(texts.map((l) => norm(l.text)));
  rows.forEach((r, i) => r.forEach((c, k) => { if (c && !pdfCells.has(norm(c)) && !(k === 3 && c === '–') && !(k === 4 && false)) bad.push(`Stückliste PDF: Zeile ${i + 1} Spalte ${k} „${String(c).slice(0, 40)}“ fehlt`); }));
  // 5) Hauptzeichnung: Positionsnummern aller Teile stehen auf der ersten Seite der Isometrie
  const mainTexts = new Set(texts.filter((l) => l.page === region.from).map((l) => l.text));
  for (const e of uniq) if (!entryUndrawn(e) && e.part.type !== 'tank' && !mainTexts.has(String(e.no))) bad.push(`Pos ${e.no} fehlt in der Hauptzeichnung`); // Behälter: bekannter Befund, siehe test.todo
  // 6) Einzelblätter: je Teil ein Blatt mit Titel, Maßzeile, Fußzeile „Teil i von n“
  if (expectPartsPages) {
    uniq.forEach((e, i) => {
      const title = `Isometrie ${iso.name} · Pos ${e.no}${e.qty > 1 ? ` (${e.qty}×)` : ''} · ${partName(e.part, e.round)}`;
      const hits = texts.filter((l) => norm(l.text) === norm(title));
      if (hits.length !== 1) { bad.push(`Einzelblatt Pos ${e.no}: ${hits.length}× gefunden`); return; }
      const pg = texts.filter((l) => l.page === hits[0].page).map((l) => norm(l.text));
      const sub = `${partDims(iso, e)} · Blech: ${e.part.mat || iso.sheet || '–'}`;
      if (!pg.includes(norm(sub))) bad.push(`Einzelblatt Pos ${e.no}: Maßzeile fehlt`);
      if (!pg.includes(norm(`Teil ${i + 1} von ${uniq.length} der Isometrie ${iso.name} · Maße in mm`))) bad.push(`Einzelblatt Pos ${e.no}: Fußzeile „Teil ${i + 1} von ${uniq.length}“ fehlt`);
    });
    const nSheets = texts.filter((l) => /^Isometrie .+ · Pos \d+/.test(l.text)).length;
    if (nSheets !== uniq.length) bad.push(`Einzelblätter ${nSheets} ≠ Teile ${uniq.length}`);
  }
  // 7) Unvollständigkeit: Banner genau dann, wenn Teile nicht gezeichnet werden; Einzelblatt-Banner nur an betroffenen Positionen
  const undrawnNos = lay.entries.filter((e) => entryUndrawn(e)).map((e) => e.no);
  const bannerMain = texts.some((l) => l.page === region.from && /UNVOLLSTÄNDIGER PLAN/.test(l.text));
  const sc = buildScene(iso, lay, { rot: 0, ports: false, kanal: kn, dims: false, collide: false });
  const droppedAny = sc.dropped.length > 0 || sc.droppedOther > 0 || undrawnNos.length > 0;
  const orphans = iso.parts.filter((q) => !lay.entries.some((e) => e.part.id === q.id)).length;
  if (bannerMain !== (droppedAny || orphans > 0)) bad.push(`Hauptbanner ${bannerMain} aber unvollständig=${droppedAny || orphans > 0}`);
  const checks = checkIso(iso, lay, kn);
  const checkUndrawnNos = [...new Set(checks.filter((c) => c.undrawn && c.no != null).map((c) => c.no))];
  for (const n of undrawnNos) if (!checkUndrawnNos.includes(n)) bad.push(`Pos ${n}: im PDF unvollständig, Prüfsystem meldet es nicht`);
  for (const n of checkUndrawnNos) if (!bannerMain) bad.push(`Pos ${n}: Prüfsystem meldet „fehlt im Plan“, PDF ohne Hinweis`);
  return bad;
}

const kn0 = (sc) => sc.kn || KANAL;
const scenes = allScenes();

test('Referenzszenen: Zeichnung, Teileliste, PDF-Stückliste und Einzelblätter stimmen überein (alle 287 Szenen, vollständige Pläne ohne Hinweisbalken)', () => {
  const bad = []; let n = 0;
  for (const sc of scenes) {
    const kn = kn0(sc), { log, incomplete } = makePdf([sc.iso], kn);
    const reg = regionsOf(log, [sc.iso])[0];
    const b = checkOne(sc.iso, kn, log, reg);
    if (incomplete.length) b.push('Referenzszene unerwartet unvollständig: ' + incomplete.join(' | '));
    if (b.length) bad.push(`${sc.name}: ${b.slice(0, 3).join(' ; ')}`);
    n++;
  }
  assert.equal(n, scenes.length); assert.ok(n >= 280, 'Szenenzahl ' + n);
  assert.deepEqual(bad.slice(0, 15), [], `${bad.length} Szenen mit Abweichung`);
});

test('mehrere Isometrien in einem PDF: Abschnitte und Positionen getrennt, Reihenfolge erhalten', () => {
  const fx = scenes.filter((s) => s.set === 'fixtures');
  const byFile = new Map(); for (const s of fx) { const f = s.key.split('#')[0]; if (!byFile.has(f)) byFile.set(f, []); byFile.get(f).push(s); }
  assert.ok(byFile.size >= 2);
  for (const [f, list] of byFile) {
    const kn = kn0(list[0]), isos = list.map((s) => s.iso);
    const { log, incomplete } = makePdf(isos, kn);
    const regs = regionsOf(log, isos);
    assert.ok(regs.every((r, i) => i === 0 || r.from > regs[i - 1].from), 'Reihenfolge der Isometrien im PDF');
    const bad = regs.flatMap((r) => checkOne(r.iso, kn, log, r).map((t) => `${r.iso.name}: ${t}`));
    assert.deepEqual(bad.slice(0, 8), [], f);
    assert.deepEqual(incomplete, [], f + ' unerwartet unvollständig');
  }
});

// ---- Unvollständige Pläne (Phase C) ----
const incompleteCases = [];
for (const kind of ['eckig', 'rund']) {
  for (const over of [{ len: undefined }, { len: NaN }, { len: '' }]) incompleteCases.push([`${kind}: Gerade ${JSON.stringify(over)} in der Mitte`, () => { const i = kind === 'eckig' ? rect() : round(); chain(i, [['straight', {}], ['straight', over], ['straight', {}], ['elbow', {}]]); return i; }]);
  incompleteCases.push([`${kind}: erstes Teil ohne Länge`, () => { const i = kind === 'eckig' ? rect() : round(); chain(i, [['straight', { len: undefined }], ['straight', {}]]); return i; }]);
  incompleteCases.push([`${kind}: Teil an fehlendem Anschluss`, () => { const i = kind === 'eckig' ? rect() : round(); chain(i, [['straight', {}], ['straight', {}], ['straight', {}]]); i.parts[1].from = 'weg:a'; return i; }]);
}
incompleteCases.push(['eckig: Reduzierung ohne Zielmaß + Folgeteile', () => { const i = rect(); chain(i, [['straight', {}], ['reducer', { w2: undefined }], ['straight', {}], ['elbow', {}]]); return i; }]);
incompleteCases.push(['eckig: Hosenstück mit ungültigem Ast', () => { const i = rect(); chain(i, [['straight', {}], ['hose', { wa: NaN }]]); return i; }]);
incompleteCases.push(['rund: Bogen ohne Radius', () => { const i = round(); chain(i, [['straight', {}], ['elbow', { R: undefined }], ['straight', {}]]); return i; }]);
for (const kind of ['eckig', 'rund']) for (const [type, list] of Object.entries(BAD[kind])) list.forEach(([over], k) => { if (['len', 'angle', 'R', 'D2', 'w2', 'h2'].some((f) => f in over && !Number.isFinite(over[f]) )) incompleteCases.push([`${kind}:${type}${JSON.stringify(over)}`, () => { const i = kind === 'eckig' ? rect() : round(); chain(i, [[type, over], ['straight', {}]]); return i; }]); });

test(`unvollständige Pläne (${incompleteCases.length} Fälle): PDF kennzeichnet, Stückliste vollständig, Prüfsystem und PDF nennen dieselben Positionen`, () => {
  const bad = []; let flagged = 0;
  for (const [name, mk] of incompleteCases) {
    const iso = mk(), kn = KANAL;
    let res; try { res = makePdf([iso], kn); } catch (e) { bad.push(`${name}: PDF-Absturz ${e.message}`); continue; }
    const reg = regionsOf(res.log, [iso])[0], b = checkOne(iso, kn, res.log, reg);
    // Das Prüfsystem muss mindestens einen Fehler melden, wenn das PDF unvollständig ist
    if (res.incomplete.length) {
      flagged++;
      const lay = layoutIso(iso); setKanalCtx(kn);
      if (!checkIso(iso, lay, kn).some((c) => c.lvl === 'err')) b.push('PDF unvollständig, aber kein Fehler im Prüfsystem');
      if (!res.log.some((l) => /UNVOLLSTÄNDIGER PLAN/.test(l.text))) b.push('Hinweisbalken fehlt');
      if (res.log.some((l) => /NaN|undefined/.test(l.text))) b.push('„NaN/undefined“ im PDF-Text');
    }
    if (b.length) bad.push(`${name}: ${b.slice(0, 3).join(' ; ')}`);
  }
  assert.ok(flagged >= 8, 'zu wenige unvollständige Fälle erzeugt: ' + flagged);
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} Abweichungen`);
});

test('Einzelblatt-Banner nur an den betroffenen Positionen', () => {
  const iso = rect(); chain(iso, [['straight', {}], ['straight', { len: undefined }], ['straight', {}]]);
  const { log } = makePdf([iso], KANAL); setKanalCtx(KANAL);
  const lay = layoutIso(iso), bad = lay.entries.filter((e) => entryUndrawn(e)).map((e) => e.no), ok = lay.entries.filter((e) => !entryUndrawn(e)).map((e) => e.no);
  assert.deepEqual(ok, [1]); assert.deepEqual(bad, [2, 3]);
  const pageOf = (no) => log.find((l) => /^Isometrie .+ · Pos \d+/.test(l.text) && l.text.includes(`Pos ${no}`)).page;
  for (const n of bad) assert.ok(log.some((l) => l.page === pageOf(n) && /UNVOLLSTÄNDIGES BLATT/.test(l.text)), `Pos ${n} ohne Blatt-Banner`);
  for (const n of ok) assert.ok(!log.some((l) => l.page === pageOf(n) && /UNVOLLSTÄNDIGES BLATT/.test(l.text)), `Pos ${n} fälschlich markiert`);
});

// ---- Befunde dieser Prüfung (D1): vorhanden, NICHT behoben (D1 ändert keine Anwendung). Als „todo“ sichtbar gehalten, bis entschieden ist. ----
test('Befund: Behälter erhält in der Zeichnung keine Positionsnummer (obwohl er in Teileliste/Stückliste/Einzelblatt eine hat)', { todo: 'D1-Befund: in der Zeichnung wird die Nummer nur bei Teilen mit Mittelpunkt gezeichnet (isoDraw.js: if (e.mid && !e.attach)). Absicht unklar.' }, () => {
  const sc = scenes.find((x) => x.set === 'fixtures' && /Test_Bestellung_3/.test(x.name) && x.name.endsWith('A'));
  setKanalCtx(kn0(sc)); const lay = layoutIso(sc.iso), tank = lay.entries.find((e) => e.part.type === 'tank');
  const t = buildScene(sc.iso, lay, { rot: 0, ports: false, kanal: kn0(sc), dims: false, collide: false }).prims.filter((p) => p.k === 'text').map((p) => p.s);
  assert.ok(t.includes(String(tank.no)), `Pos ${tank.no} (Behälter) fehlt in der 2D-Zeichnung`);
});
test('Befund: Kantung ohne Elternteil (z. B. als erstes Teil) taucht in Teileliste und Stückliste nicht auf', { todo: 'D1-Befund: kParent liefert kein Elternteil → Eintrag wird als Zusatz (dup) geführt, ohne Position und ohne Zeile.' }, () => {
  const iso = rect(); chain(iso, [['kantung', {}]]); setKanalCtx(KANAL);
  const lay = layoutIso(iso), rows = isoRows(iso, lay);
  assert.equal(rows.length, 1, 'Die Kantung müsste als Position geführt werden');
});
