// Phase D2.1–D2.3: Speicherfehler, Sicherung/Wiederherstellung, Schema/Migration.
// Der Browser-Speicher wird durch einen Simulator ersetzt (voll, nicht verfügbar, still verschluckt, Abbruch zwischen Schritten).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  SCHEMA, KEY, OLD, BAK, BAD, setStore, resetState, getState, loadAll, persist, replaceAll, migrate, STEPS, parseFile, buildBackupFile, buildProjectFile, buildIsosFile,
  saveBackupCopy, readBackupCopy, readDefekt, countsOf, validateProject, MSG, backupBeforeDelete, persistLegacyIso, readCurrent,
} from '../src/storage.js';
import { sha256 } from '../src/sha256.js';

class Mem {
  constructor(o = {}) { this.m = new Map(); this.o = o; this.n = 0; }
  getItem(k) { if (this.o.getThrows) throw new DOMException('denied', 'SecurityError'); return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) {
    this.n++;
    const f = this.o.failOn && this.o.failOn(k, this.n, this); if (f) throw f;
    if (this.o.silent && this.o.silent(k)) return; // „Erfolg“, aber nichts gespeichert
    if (this.o.quota != null) { let t = String(v).length; for (const [kk, vv] of this.m) if (kk !== k) t += vv.length; if (t > this.o.quota) throw new DOMException('full', 'QuotaExceededError'); }
    this.m.set(k, String(v));
  }
  removeItem(k) { this.m.delete(k); }
}
const full = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError');
const fresh = (o) => { const s = new Mem(o); setStore(s); resetState(); return s; };

const iso = (id = 'i1') => ({ id, name: 'A', kind: 'eckig', size: { w: 400, h: 300 }, sheet: 'verzinkt', note: '', parts: [{ id: 'p1', type: 'straight', from: 'start', turn: '+z', len: 1000 }, { id: 'p2', type: 'elbow', from: 'p1:a', turn: '+x', angle: 90 }] });
const order = (id, status = 'offen') => ({ id, name: 'Bestellung ' + id, nr: '', date: '2026-12-01', lieferant: '', status, upd: 1, isos: [iso('i' + id)], cur: 'i' + id });
const project = (id, status) => ({ id, name: 'Projekt ' + id, ort: '', kanalSet: false, upd: 1, orders: [order('o' + id, status)] });
const json = (x) => JSON.stringify(x);
const stored = (s, k = KEY) => (s.m.has(k) ? JSON.parse(s.m.get(k)) : null);
const mk = (o) => ({ id: 'legacy', name: o.site?.name || 'Altbestand', ort: '', kanalSet: false, upd: 1, orders: [{ id: 'lo', name: 'Bestellung 1', status: 'offen', isos: o.isos, cur: o.isos[0].id }] });

// ================= D2.1 Speicherung =================
test('D2.1 Speichern ok: Format mit Schema, Rückprüfung, keine Fehlermeldung', () => {
  const s = fresh();
  const r = persist([project('1')]);
  assert.equal(r.ok, true);
  assert.deepEqual(stored(s), { schema: SCHEMA, projects: [project('1')] });
  assert.equal(getState().fail, null);
});
test('D2.1 Speicher voll: Fehler wird gemeldet, alter Stand bleibt unversehrt, Meldung nennt den Grund', () => {
  const s = fresh();
  persist([project('1')]);
  const before = s.m.get(KEY);
  s.o.quota = before.length + 5;
  const r = persist([project('1'), project('2')]);
  assert.equal(r.ok, false); assert.equal(r.kind, 'voll');
  assert.equal(s.m.get(KEY), before, 'alter Stand unverändert');
  assert.match(getState().fail.text, /Gerätespeicher ist voll/); assert.match(getState().fail.text, /nicht sicher gespeichert/);
  // weitere Änderungen: jeder neue Versuch speichert den GESAMTEN Arbeitsstand, sobald wieder Platz ist
  s.o.quota = undefined;
  assert.equal(persist([project('1'), project('2'), project('3')]).ok, true);
  assert.equal(stored(s).projects.length, 3); assert.equal(getState().fail, null, 'Meldung verschwindet erst nach erfolgreichem Speichern');
});
test('D2.1 Speicher nicht verfügbar (Zugriff wirft SecurityError / fehlt ganz)', () => {
  setStore(null); resetState();
  const d = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
    assert.equal(persist([project('1')]).kind, 'nicht-verfuegbar');
    assert.match(getState().fail.text, /nicht verfügbar/);
    resetState();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
    assert.equal(persist([project('1')]).kind, 'nicht-verfuegbar');
  } finally { if (d) Object.defineProperty(globalThis, 'localStorage', d); else delete globalThis.localStorage; }
});
test('D2.1 Allgemeiner Schreibfehler, still verschluckter Schreibvorgang, nicht serialisierbare Daten – drei verschiedene Meldungen', () => {
  const s = fresh({ failOn: () => new Error('io') });
  assert.equal(persist([project('1')]).kind, 'schreiben'); const a = getState().fail.text;
  const s2 = fresh({ silent: () => true });
  assert.equal(persist([project('1')]).kind, 'pruefung'); const b = getState().fail.text;
  fresh(); const circ = project('1'); circ.self = circ;
  assert.equal(persist([circ]).kind, 'umwandeln'); const c = getState().fail.text;
  assert.equal(new Set([a, b, c, MSG.voll, MSG['nicht-verfuegbar']]).size, 5, 'jede Fehlerart hat ihre eigene Meldung');
  assert.equal(s.m.size, 0); assert.equal(s2.m.size, 0);
});
test('D2.1 Unterbrochener Schreibvorgang: setItem ist atomar – KEY ist entweder alt oder vollständig neu', () => {
  const s = fresh();
  persist([project('1')]); const old = s.m.get(KEY);
  s.o.failOn = (k) => (k === KEY ? new Error('Abbruch') : null);
  assert.equal(persist([project('1'), project('2')]).ok, false);
  assert.equal(s.m.get(KEY), old);
  assert.doesNotThrow(() => JSON.parse(s.m.get(KEY)));
});
test('D2.1 Lesefehler beim Start: nichts wird überschrieben, Schreiben ist gesperrt', () => {
  const s = fresh();
  s.m.set(KEY, json({ schema: 1, projects: [project('1')] })); const raw = s.m.get(KEY);
  s.o.getThrows = true;
  assert.deepEqual(loadAll(mk), []);
  assert.match(getState().lock.text, /nicht gelesen/);
  s.o.getThrows = false;
  assert.equal(persist([project('9')]).ok, false, 'gesperrt');
  assert.equal(s.m.get(KEY), raw);
});
test('D2.1 Der Speicherstatus wird an Beobachter gemeldet', async () => {
  const { subscribe } = await import('../src/storage.js');
  const s = fresh(); const seen = [];
  const un = subscribe((x) => seen.push(!!x.fail));
  s.o.failOn = () => full(); persist([project('1')]); s.o.failOn = null; persist([project('1')]); un();
  assert.deepEqual(seen, [true, false]);
});

// ================= D2.2 Sicherung und Wiederherstellung =================
test('D2.2 Sicherungsdatei: Rundreise ohne Verlust, Kopf mit Zählung und Prüfsumme', () => {
  const ps = [project('1'), project('2', 'bestellt')];
  const t = buildBackupFile(ps);
  const d = JSON.parse(t);
  assert.equal(d.format, 'isolab-sicherung'); assert.equal(d.schema, SCHEMA); assert.match(d.created, /^\d{4}-/);
  assert.deepEqual(d.counts, { projects: 2, orders: 2, isos: 2, parts: 4 });
  assert.equal(d.sha256, crypto.createHash('sha256').update(JSON.stringify({ projects: ps })).digest('hex'), 'Prüfsumme = SHA-256 der Nutzdaten');
  const r = parseFile(t);
  assert.equal(r.ok, true); assert.equal(r.kind, 'sicherung'); assert.deepEqual(r.projects, ps); assert.equal(r.info.legacy, false);
});
test('D2.2 SHA-256 stimmt mit node:crypto überein (leer, Umlaute, Blockgrenzen)', () => {
  for (const s of ['', 'abc', 'Größe äöüß ∅ 80°', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(63), 'x'.repeat(64), 'x'.repeat(65), 'y'.repeat(100000)]) assert.equal(sha256(s), crypto.createHash('sha256').update(s).digest('hex'));
});
test('D2.2 Echte Projektdaten (Fixtures) überstehen Sicherung und Prüfung', () => {
  for (const f of ['Dunlop_Wittlich_LKW-Pressen', 'Test_Bestellung_3_Isometrien']) {
    const d = JSON.parse(fs.readFileSync(`tests/fixtures/${f}.json`, 'utf8'));
    const p = { id: 'x', name: f, ort: '', upd: 1, orders: [{ id: 'o', name: 'B', status: 'offen', upd: 1, isos: d.isos, cur: d.isos[0].id }] };
    const r = parseFile(buildBackupFile([p]));
    assert.equal(r.ok, true, f); assert.deepEqual(r.projects[0].orders[0].isos, d.isos);
    const r2 = parseFile(buildIsosFile(d.site, d.isos)); assert.equal(r2.ok, true); assert.deepEqual(r2.isos, d.isos);
  }
});
test('D2.2 Beschädigte und unvollständige Dateien werden abgelehnt (mit passender Meldung)', () => {
  const good = buildBackupFile([project('1'), project('2')]);
  const bad = (t) => parseFile(t);
  assert.equal(bad(good.slice(0, good.length >> 1)).code, 'json', 'abgeschnitten');
  assert.equal(bad(good.replace('"Projekt 1"', '"Projekt X"')).code, 'pruefsumme', 'ein Zeichen geändert');
  assert.equal(bad(good.replace('"len": 1000', '"len": 1001')).code, 'pruefsumme', 'Zahl verändert');
  const d = JSON.parse(good);
  assert.equal(bad(json({ ...d, sha256: undefined })).code, 'pruefsumme', 'Prüfsumme fehlt');
  const removed = { ...d, projects: d.projects.slice(0, 1) };
  assert.equal(bad(json(removed)).code, 'pruefsumme', 'Projekt entfernt');
  const body = { projects: d.projects.slice(0, 1) };
  assert.equal(bad(json({ ...d, ...body, sha256: sha256(json(body)) })).code, 'zaehlung', 'Projekt entfernt UND Prüfsumme neu gerechnet – Kopfzählung deckt es auf');
  assert.equal(bad('').code, 'leer'); assert.equal(bad('   ').code, 'leer');
  assert.equal(bad('[]').code, 'format'); assert.equal(bad(json({ hallo: 1 })).code, 'format'); assert.equal(bad(json({ format: 'andere-app' })).code, 'format');
  assert.equal(bad(json({ format: 'isolab-quatsch' })).code, 'format');
  assert.equal(bad(json({ ...d, schema: SCHEMA + 1 })).code, 'zukunft', 'neuere Version');
  assert.equal(bad(json({ ...d, schema: -1 })).code, 'schema');
  for (const m of ['', 'abc', 'x']) assert.ok(bad(m).msg.length > 10);
  // Pflichtfelder
  const noOrders = { projects: [{ id: 'p', name: 'x' }] }; const sum = (b) => ({ format: 'isolab-sicherung', schema: 1, counts: countsOf([]), sha256: sha256(json(b)), ...b });
  assert.equal(bad(json(sum(noOrders))).code, 'struktur');
  const noKind = { projects: [{ id: 'p', orders: [{ id: 'o', isos: [{ id: 'i', parts: [] }] }] }] };
  assert.equal(bad(json(sum(noKind))).code, 'struktur');
  const noFrom = { projects: [{ id: 'p', orders: [{ id: 'o', isos: [{ ...iso(), parts: [{ id: 'a', type: 'straight' }] }] }] }] };
  assert.equal(bad(json(sum(noFrom))).code, 'struktur');
});
test('D2.2 Ältere Dateien (ohne Kopf) werden gelesen und als solche gekennzeichnet; Status „gesendet“ wird migriert', () => {
  const p = project('1', 'gesendet');
  const a = parseFile(json({ project: p })); assert.equal(a.ok, true); assert.equal(a.kind, 'projekt'); assert.equal(a.info.legacy, true); assert.equal(a.projects[0].orders[0].status, 'bestellt');
  const b = parseFile(json(p)); assert.equal(b.ok, true); assert.equal(b.kind, 'projekt');
  const c = parseFile(json({ site: { name: 'S' }, isos: [iso()] })); assert.equal(c.ok, true); assert.equal(c.kind, 'isos'); assert.equal(c.info.legacy, true);
  assert.equal(parseFile(json({ site: {}, isos: [] })).code, 'struktur');
  assert.equal(p.orders[0].status, 'gesendet', 'Eingabe bleibt unverändert');
});
test('D2.2 Export prüft sich selbst: fehlerhafte Daten erzeugen keine Datei', () => {
  assert.throws(() => buildProjectFile({ id: 'x', name: 'ohne Bestellungen' }), /nicht fehlerfrei|nichts ausgegeben/);
  assert.throws(() => buildBackupFile([{ id: 'x' }]), /nichts ausgegeben/);
  assert.throws(() => buildIsosFile({}, [{ id: 'i' }]), /nichts ausgegeben/);
});
test('D2.2 Wiederherstellung (Ersetzen): Sicherheitskopie zuerst, dann Schreiben; Kopie ist gültig und enthält den alten Stand', () => {
  const s = fresh();
  persist([project('1'), project('2')]); const old = s.m.get(KEY);
  const r = replaceAll([project('9')]);
  assert.equal(r.ok, true);
  assert.deepEqual(stored(s).projects.map((p) => p.id), ['9']);
  const c = readBackupCopy();
  assert.equal(c.valid, true); assert.equal(c.reason, 'wiederherstellung'); assert.deepEqual(c.projects.map((p) => p.id), ['1', '2']);
  assert.equal(JSON.parse(s.m.get(BAK)).raw, old, 'Kopie = alter Rohstand, Byte für Byte');
  // Zurückholen aus der Kopie klappt
  assert.equal(replaceAll(c.projects).ok, true); assert.deepEqual(stored(s).projects.map((p) => p.id), ['1', '2']);
});
test('D2.2 Fehlgeschlagene Wiederherstellung: alter Datenbestand bleibt erhalten (Speicher voll / Abbruch / keine Sicherheitskopie möglich)', () => {
  const s = fresh();
  persist([project('1')]); const old = s.m.get(KEY);
  // a) KEY kann nicht geschrieben werden
  s.o.failOn = (k) => (k === KEY ? full() : null);
  let r = replaceAll([project('9'), project('8')]); assert.equal(r.ok, false); assert.match(r.text, /unverändert/); assert.equal(s.m.get(KEY), old);
  // b) Sicherheitskopie nicht möglich -> es wird gar nicht erst geschrieben
  s.o.failOn = (k) => (k === BAK ? full() : null); s.m.delete(BAK);
  r = replaceAll([project('9')]); assert.equal(r.ok, false); assert.equal(r.kind, 'sicherung'); assert.equal(s.m.get(KEY), old);
  // c) Schreiben „gelingt“, wird aber nicht gespeichert (Rückprüfung schlägt an) -> alter Stand wird wiederhergestellt
  s.o.failOn = null; s.o.silent = (k) => k === KEY; r = replaceAll([project('9')]); assert.equal(r.ok, false); assert.equal(s.m.get(KEY), old);
  // d) gesperrt
  s.o.silent = null; fresh(); const t = fresh(); t.m.set(KEY, json({ schema: 99, projects: [] })); loadAll(mk); assert.equal(replaceAll([project('1')]).kind, 'gesperrt');
});
test('D2.2 Sicherheitskopie: genau ein Platz, wird nicht durch Ungültiges überschrieben, Beschädigung wird erkannt', () => {
  const s = fresh();
  persist([project('1')]); replaceAll([project('2')]); replaceAll([project('3')]); replaceAll([project('4')]);
  assert.deepEqual([...s.m.keys()].sort(), [BAK, KEY].sort(), 'keine Ansammlung von Kopien');
  assert.deepEqual(readBackupCopy().projects.map((p) => p.id), ['3']);
  const good = s.m.get(BAK);
  assert.equal(saveBackupCopy('x', 'kein json').ok, false); assert.equal(saveBackupCopy('x', json({ a: 1 })).ok, false);
  assert.equal(s.m.get(BAK), good, 'gute Kopie bleibt');
  // Beschädigung: Nutzdaten verändert / abgeschnitten / Fremdformat
  const env = JSON.parse(good);
  s.m.set(BAK, json({ ...env, raw: env.raw.replace('Projekt 3', 'Projekt X') })); assert.equal(readBackupCopy().valid, false);
  s.m.set(BAK, good.slice(0, 40)); assert.equal(readBackupCopy().valid, false);
  s.m.set(BAK, json({ format: 'x' })); assert.equal(readBackupCopy().valid, false);
  s.m.delete(BAK); assert.equal(readBackupCopy(), null);
});
test('D2.2 Sicherheitskopie kostet höchstens etwa einen weiteren Datensatz (keine Vervielfachung)', () => {
  const s = fresh(); const big = Array.from({ length: 30 }, (_, i) => project(String(i)));
  persist(big); replaceAll(big.slice(0, 20)); replaceAll(big);
  const total = [...s.m.values()].reduce((n, v) => n + v.length, 0);
  assert.ok(total < s.m.get(KEY).length * 2.3, `Gesamtbelegung ${total} vs. Bestand ${s.m.get(KEY).length}`);
});
test('D2.2 Löschen: Sicherheitskopie best effort – blockiert nie, auch wenn der Speicher voll ist', () => {
  const s = fresh();
  persist([project('1'), project('2')]);
  backupBeforeDelete(); assert.deepEqual(readBackupCopy().projects.map((p) => p.id), ['1', '2']); assert.equal(readBackupCopy().reason, 'loeschen');
  s.o.failOn = (k) => (k === BAK ? full() : null);
  assert.doesNotThrow(() => backupBeforeDelete());
});
test('D2.2 Wiederherstellung wirkt: neu laden liefert genau den wiederhergestellten Stand', () => {
  const s = fresh(); persist([project('1')]);
  replaceAll([project('7'), project('8')]);
  assert.deepEqual(readCurrent(mk).map((p) => p.id), ['7', '8']);
  assert.deepEqual(loadAll(mk).map((p) => p.id), ['7', '8']);
  assert.equal(s.m.size, 2);
});

// ================= D2.3 Migration =================
test('D2.3 Aktuelles Format: unverändert geladen, kein Schreibzugriff, keine Kopie', () => {
  const s = fresh(); const raw = json({ schema: 1, projects: [project('1', 'bestellt')] }); s.m.set(KEY, raw); s.n = 0;
  const ps = loadAll(mk);
  assert.deepEqual(ps, [project('1', 'bestellt')]); assert.equal(s.n, 0, 'nichts geschrieben'); assert.equal(s.m.get(KEY), raw); assert.equal(s.m.has(BAK), false);
  assert.equal(getState().notes.length, 0);
});
test('D2.3 Älteres Format (Schema 0, „gesendet“): Kopie des alten Stands, dann neues Format, beides geprüft', () => {
  const s = fresh(); const old = json({ projects: [project('1', 'gesendet'), project('2', 'offen')] }); s.m.set(KEY, old);
  const ps = loadAll(mk);
  assert.deepEqual(ps.map((p) => p.orders[0].status), ['bestellt', 'offen']);
  assert.equal(stored(s).schema, 1); assert.equal(stored(s).projects[0].orders[0].status, 'bestellt');
  assert.equal(JSON.parse(s.m.get(BAK)).raw, old, 'alter Stand liegt unverändert als Kopie bereit');
  assert.equal(getState().notes.some((n) => n.level === 'info'), true);
});
test('D2.3 Wiederholte Migration: ändert nichts mehr, Kopie bleibt unberührt', () => {
  const s = fresh(); s.m.set(KEY, json({ projects: [project('1', 'gesendet')] }));
  loadAll(mk); const k1 = s.m.get(KEY), b1 = s.m.get(BAK);
  resetState(); loadAll(mk); loadAll(mk);
  assert.equal(s.m.get(KEY), k1); assert.equal(s.m.get(BAK), b1);
  const m1 = migrate({ projects: [project('1', 'gesendet')] }); const m2 = migrate(m1.data);
  assert.deepEqual(m2.data, m1.data); assert.deepEqual(m2.steps, []);
});
test('D2.3 migrate ist rein: Eingabe wird nie verändert; Schemafehler und Fremdes werden abgelehnt', () => {
  const inp = { projects: [project('1', 'gesendet')] }; const copy = JSON.parse(json(inp));
  migrate(inp); assert.deepEqual(inp, copy);
  assert.equal(migrate({ schema: 5, projects: [] }).code, 'zukunft'); assert.equal(migrate({ schema: 'a', projects: [] }).code, 'schema'); assert.equal(migrate({ schema: 1.5, projects: [] }).code, 'schema');
  assert.equal(migrate(null).code, 'struktur'); assert.equal(migrate({ projects: {} }).code, 'struktur');
  assert.equal(migrate({ projects: [] }, {}).code, 'schritt');
  const boom = migrate(inp, { 0: () => { throw new Error('kaputt'); } }); assert.equal(boom.ok, false); assert.match(boom.msg, /kaputt/); assert.deepEqual(inp, copy);
  assert.equal(migrate({ projects: [project('1')] }).from, 0); assert.equal(Object.keys(STEPS).length, SCHEMA);
});
test('D2.3 Fehlende optionale Felder: nichts wird erfunden oder ergänzt', () => {
  const s = fresh(); const p = { id: 'p', orders: [{ id: 'o', isos: [iso()] }] }; s.m.set(KEY, json({ schema: 1, projects: [p] }));
  assert.deepEqual(loadAll(mk), [p]); assert.equal(Object.keys(p).join(), 'id,orders');
  assert.equal(validateProject(p), null);
});
test('D2.3 Ungültige Pflichtfelder: betroffene Projekte werden nicht geladen, Rohdaten gesichert, Rest bleibt', () => {
  const s = fresh(); const badp = { id: 'b', name: 'kaputt' }; const raw = json({ schema: 1, projects: [project('1'), badp, project('3')] }); s.m.set(KEY, raw);
  const ps = loadAll(mk);
  assert.deepEqual(ps.map((p) => p.id), ['1', '3']);
  assert.equal(s.m.get(KEY), raw, 'beim Laden wird nichts überschrieben'); assert.equal(readDefekt().raw, raw, 'Rohdaten liegen separat bereit');
  assert.ok(getState().notes.some((n) => n.level === 'warn' && /nicht geladen/.test(n.text)));
  persist(ps); assert.deepEqual(stored(s).projects.map((p) => p.id), ['1', '3']); assert.equal(readDefekt().raw, raw, 'Original bleibt in der Rohdaten-Ablage');
});
test('D2.3 Unlesbare Daten (kaputtes JSON): Rohdaten gesichert; ist das nicht möglich, wird das Schreiben gesperrt', () => {
  let s = fresh(); const raw = '{"schema":1,"projects":[{"id":"p"'; s.m.set(KEY, raw);
  assert.deepEqual(loadAll(mk), []); assert.equal(readDefekt().raw, raw); assert.ok(getState().notes.length === 1);
  s = fresh({ failOn: (k) => (k === BAD ? full() : null) }); s.m.set(KEY, raw);
  assert.deepEqual(loadAll(mk), []); assert.ok(getState().lock); assert.equal(persist([project('1')]).ok, false); assert.equal(s.m.get(KEY), raw);
});
test('D2.3 Unbekannte künftige Schemaversion: nichts wird geladen oder überschrieben', () => {
  const s = fresh(); const raw = json({ schema: SCHEMA + 3, projects: [project('1')], neu: { x: 1 } }); s.m.set(KEY, raw); s.n = 0;
  assert.deepEqual(loadAll(mk), []); assert.match(getState().lock.text, /neueren IsoLab-Version/);
  assert.equal(persist([project('2')]).ok, false); assert.equal(s.m.get(KEY), raw); assert.equal(s.n, 0);
});
test('D2.3 Abgebrochene Migration: nie ein halber Zustand; beim nächsten Start wird sauber nachgeholt', () => {
  const old = json({ projects: [project('1', 'gesendet')] });
  // a) Sicherheitskopie nicht möglich (voll): Migration wird NICHT geschrieben, Schreiben gesperrt, alte Daten bleiben
  let s = fresh({ failOn: (k) => (k === BAK ? full() : null) }); s.m.set(KEY, old);
  let ps = loadAll(mk); assert.equal(s.m.get(KEY), old); assert.ok(getState().lock); assert.equal(ps[0].orders[0].status, 'bestellt', 'Arbeit im Speicher möglich'); assert.equal(persist(ps).ok, false);
  // b) Kopie ok, neuer Stand kann nicht geschrieben werden: KEY bleibt der alte, Fehler wird gemeldet
  s = fresh({ failOn: (k) => (k === KEY ? full() : null) }); s.m.set(KEY, old);
  ps = loadAll(mk); assert.equal(s.m.get(KEY), old); assert.ok(getState().fail); assert.equal(JSON.parse(s.m.get(BAK)).raw, old);
  // c) „Absturz“ nach der Kopie: neuer Start mit denselben Daten setzt ohne Verlust fort
  s.o.failOn = null; resetState(); ps = loadAll(mk);
  assert.equal(stored(s).schema, 1); assert.equal(stored(s).projects[0].orders[0].status, 'bestellt'); assert.equal(JSON.parse(s.m.get(BAK)).raw, old);
  // d) Schritt wirft: nichts geschrieben
  const r = migrate(JSON.parse(old), { 0: () => { throw new Error('x'); } }); assert.equal(r.ok, false);
  // e) Schreiben „gelingt“ nicht nachweisbar: alter Stand wird wiederhergestellt
  s = fresh({ silent: (k) => k === KEY }); s.m.set(KEY, old); loadAll(mk); assert.equal(s.m.get(KEY), old);
});
test('D2.3 Altbestand (isolab.iso.v1) wird übernommen, ohne ihn zu verändern', () => {
  const s = fresh(); const o = json({ site: { name: 'Alt', kanal: undefined }, isos: [iso()], cur: 'i1' }); s.m.set(OLD, o); s.n = 0;
  const ps = loadAll(mk); assert.equal(ps.length, 1); assert.equal(ps[0].name, 'Alt'); assert.equal(s.m.get(OLD), o); assert.equal(s.n, 0);
  s.m.set(OLD, '{kaputt'); assert.deepEqual(loadAll(mk), []);
  s.m.set(OLD, json({ site: {}, isos: [{ id: 'x' }] })); assert.deepEqual(loadAll(mk), [], 'ungültige Isometrien werden nicht übernommen');
  assert.equal(persistLegacyIso({ site: {}, isos: [iso()], cur: 'i1' }).ok, true);
});
