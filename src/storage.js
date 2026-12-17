// Speicherschicht von IsoLab (Phase D2).
//
// Aufgaben: Speicherfehler erkennen und melden (D2.1), Sicherheitskopie + Sicherungsdatei +
// validierte Wiederherstellung (D2.2), Schema/Migration (D2.3).
// Keine React-Abhängigkeit, der Speicher ist für Tests austauschbar (setStore).
//
// DATENFORMAT (Schema 1) unter localStorage-Schlüssel `isolab.proj.v1` (Schlüssel bewusst unverändert):
//   { schema: 1, projects: [ { id, name, ort, kanal, kanalSet, upd, done?, orders: [ { id, name, nr, date, lieferant,
//     status ('offen'|'bestellt'|'geliefert'), upd, bd?, cur, isos: [ { id, name, kind ('rund'|'eckig'), size, sheet, note, parts: [...] } ] } ] } ] }
// Schema 0 = dieselbe Struktur ohne `schema` (alle Versionen bis v144), Status 'gesendet' hieß später 'bestellt'.
// Legacy: Schlüssel `isolab.iso.v1` { site, isos, cur } (Altbestand aus Version 1) wird als ein Projekt übernommen.
import { sha256 } from './sha256';

export const SCHEMA = 1;
export const STATUS = ['offen', 'bestellt', 'geliefert'];
export const KEY = 'isolab.proj.v1';
export const OLD = 'isolab.iso.v1';
export const BAK = 'isolab.proj.v1.bak'; // genau EINE Sicherheitskopie (wird überschrieben, nie angehäuft)
export const BAD = 'isolab.proj.v1.defekt'; // genau EIN Platz für unlesbare Rohdaten
export const LASTEXP = 'isolab.lastexport';

// ---------- Speicherzugriff ----------
let store = null;
export const setStore = (s) => { store = s; };
const ls = () => store || globalThis.localStorage;

const T = {
  voll: 'Speichern fehlgeschlagen: Der Gerätespeicher ist voll. Deine letzten Änderungen sind noch nicht sicher gespeichert. Gib Speicherplatz frei oder sichere die Daten als Datei.',
  'nicht-verfuegbar': 'Speichern fehlgeschlagen: Der Speicher der App ist nicht verfügbar. Deine Änderungen bleiben nur erhalten, solange die App geöffnet ist. Sichere die Daten als Datei.',
  schreiben: 'Speichern fehlgeschlagen: Die Daten konnten nicht geschrieben werden. Deine letzten Änderungen sind noch nicht sicher gespeichert.',
  pruefung: 'Speichern nicht bestätigt: Die gespeicherten Daten stimmen nicht mit deinem Arbeitsstand überein. Deine letzten Änderungen sind noch nicht sicher gespeichert.',
  umwandeln: 'Speichern fehlgeschlagen: Die Daten konnten nicht in das Speicherformat umgewandelt werden. Deine letzten Änderungen sind noch nicht sicher gespeichert.',
  lesen: 'Die gespeicherten Daten konnten nicht gelesen werden. Es wird nichts überschrieben, solange das so bleibt.',
};
export const MSG = T;

export function classify(e) {
  const n = (e && e.name) || '', c = e && e.code, m = String((e && e.message) || '');
  if (n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || c === 22 || c === 1014 || /quota/i.test(m)) return 'voll';
  if (n === 'SecurityError' || c === 18 || /denied|not available|nicht verf/i.test(m)) return 'nicht-verfuegbar';
  return 'schreiben';
}

function handle() {
  let s;
  try { s = ls(); } catch (e) { return { err: e, kind: 'nicht-verfuegbar' }; }
  if (!s) return { kind: 'nicht-verfuegbar' };
  return { s };
}
export function getRaw(key) {
  const h = handle();
  if (!h.s) return { ok: false, kind: h.kind, err: h.err };
  try { const v = h.s.getItem(key); return { ok: true, value: v == null ? null : v }; } catch (e) { return { ok: false, kind: 'lesen', err: e }; }
}
// Schreiben MIT Rückprüfung: nur was nachweislich gespeichert ist, gilt als gespeichert.
export function putRaw(key, str) {
  const h = handle();
  if (!h.s) return { ok: false, kind: h.kind, err: h.err };
  try { h.s.setItem(key, str); } catch (e) { return { ok: false, kind: classify(e), err: e }; }
  let back;
  try { back = h.s.getItem(key); } catch (e) { return { ok: false, kind: 'lesen', err: e }; }
  return back === str ? { ok: true } : { ok: false, kind: 'pruefung' };
}
function delRaw(key) { const h = handle(); if (!h.s) return; try { h.s.removeItem(key); } catch { /* egal */ } }

// ---------- Zustand für die Oberfläche ----------
// fail: letzter Schreibversuch fehlgeschlagen (verschwindet nach dem nächsten erfolgreichen Speichern)
// lock: Schreiben gesperrt, damit nichts Unlesbares/Neueres überschrieben wird (gilt bis zum Neustart)
// notes: Hinweise vom Laden (wegklickbar)
let st = { fail: null, lock: null, notes: [] };
const subs = new Set();
const emit = (n) => { st = n; subs.forEach((f) => f(st)); };
export const getState = () => st;
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const resetState = () => emit({ fail: null, lock: null, notes: [] });
export const dismissNote = (id) => emit({ ...st, notes: st.notes.filter((n) => n.id !== id) });
let nid = 0;
const addNote = (level, text, act) => emit({ ...st, notes: [...st.notes, { id: ++nid, level, text, act }] });
const setFail = (kind, err) => { emit({ ...st, fail: { kind, text: T[kind] || T.schreiben, since: Date.now(), err: err ? String(err.message || err) : undefined } }); return { ok: false, kind }; };
const clearFail = () => { if (st.fail) emit({ ...st, fail: null }); };
const setLock = (kind, text) => emit({ ...st, lock: { kind, text } });

// ---------- Hilfen ----------
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const clone = (x) => JSON.parse(JSON.stringify(x));
const tryParse = (s) => { try { return { ok: true, value: JSON.parse(s) }; } catch (e) { return { ok: false, err: e }; } };
const isId = (x) => (typeof x === 'string' && x !== '') || (typeof x === 'number' && Number.isFinite(x));
export const fmtTs = (t) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const countsOf = (projects) => {
  const c = { projects: projects.length, orders: 0, isos: 0, parts: 0 };
  for (const p of projects) for (const o of p.orders || []) { c.orders++; for (const i of o.isos || []) { c.isos++; c.parts += (i.parts || []).length; } }
  return c;
};
const sameCounts = (a, b) => ['projects', 'orders', 'isos', 'parts'].every((k) => a && b && a[k] === b[k]);

// ---------- Prüfung der Struktur (nur Pflichtfelder, nichts wird ergänzt oder umgerechnet) ----------
export function validateIso(i) {
  if (!isObj(i)) return 'Isometrie ist kein Objekt';
  if (!isId(i.id)) return 'Isometrie ohne ID';
  if (i.kind !== 'rund' && i.kind !== 'eckig') return `Isometrie ${i.name ?? ''}: Querschnittsart fehlt`;
  const sz = i.size;
  const num = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!isObj(sz) || (i.kind === 'rund' ? !num(sz.D) : !(num(sz.w) && num(sz.h)))) return `Isometrie ${i.name ?? ''}: Querschnittsmaß fehlt oder ist ungültig`;
  if (!Array.isArray(i.parts)) return `Isometrie ${i.name ?? ''}: Teileliste fehlt`;
  for (const p of i.parts) {
    if (!isObj(p)) return `Isometrie ${i.name ?? ''}: ein Teil ist kein Objekt`;
    if (!isId(p.id)) return `Isometrie ${i.name ?? ''}: ein Teil ohne ID`;
    if (typeof p.type !== 'string' || !p.type) return `Isometrie ${i.name ?? ''}: ein Teil ohne Typ`;
    if (typeof p.from !== 'string') return `Isometrie ${i.name ?? ''}: ein Teil ohne Anschluss („from“)`;
  }
  return null;
}
export function validateProject(p) {
  if (!isObj(p)) return 'Projekt ist kein Objekt';
  if (!isId(p.id)) return 'Projekt ohne ID';
  if (!Array.isArray(p.orders)) return 'Bestellungen fehlen';
  for (const k of ['name', 'ort']) if (p[k] != null && typeof p[k] !== 'string') return `Feld „${k}“ ist kein Text`;
  for (const o of p.orders) {
    if (!isObj(o)) return 'Eine Bestellung ist kein Objekt';
    if (!isId(o.id)) return 'Eine Bestellung ohne ID';
    if (!Array.isArray(o.isos)) return `Bestellung ${o.name ?? ''}: Isometrien fehlen`;
    if (o.status != null && typeof o.status !== 'string') return `Bestellung ${o.name ?? ''}: Status ungültig`;
    for (const i of o.isos) { const r = validateIso(i); if (r) return `Bestellung ${o.name ?? ''}: ${r}`; }
  }
  return null;
}
export function validateProjects(list) {
  if (!Array.isArray(list)) return { good: [], bad: [{ index: -1, reason: 'Projektliste fehlt' }] };
  const good = [], bad = [];
  list.forEach((p, index) => { const r = validateProject(p); if (r) bad.push({ index, name: isObj(p) ? p.name : undefined, reason: r }); else good.push(p); });
  return { good, bad };
}

// ---------- Migration (rein, ohne Seiteneffekte, wiederholbar) ----------
// Jeder Schritt hebt Schema n auf n+1 und liefert die Zahl der geänderten Einträge.
export const STEPS = {
  // 0 → 1: Daten ohne Versionsmarke. Einzige inhaltliche Änderung: Status „gesendet“ heißt „bestellt“.
  0: (d) => {
    let n = 0;
    for (const p of d.projects) for (const o of (isObj(p) && Array.isArray(p.orders) ? p.orders : [])) if (isObj(o) && o.status === 'gesendet') { o.status = 'bestellt'; n++; }
    return n;
  },
};
const schemaOf = (d) => (d.schema === undefined ? 0 : d.schema);
export function migrate(input, steps = STEPS) {
  if (!isObj(input) || !Array.isArray(input.projects)) return { ok: false, code: 'struktur', msg: 'Die Daten haben nicht die erwartete Struktur.' };
  const from = schemaOf(input);
  if (!Number.isInteger(from) || from < 0) return { ok: false, code: 'schema', msg: 'Die Schemaversion der Daten ist ungültig.' };
  if (from > SCHEMA) return { ok: false, code: 'zukunft', msg: `Die Daten stammen aus einer neueren IsoLab-Version (Schema ${from}, diese App kennt bis Schema ${SCHEMA}).` };
  const d = clone(input); // Eingabe bleibt unverändert
  const log = [];
  try {
    for (let v = from; v < SCHEMA; v++) {
      if (!steps[v]) return { ok: false, code: 'schritt', msg: `Für Schema ${v} gibt es keinen Migrationsschritt.` };
      log.push({ from: v, to: v + 1, changed: steps[v](d) });
    }
  } catch (e) { return { ok: false, code: 'fehler', msg: 'Die Migration ist fehlgeschlagen: ' + (e && e.message ? e.message : e) }; }
  d.schema = SCHEMA;
  return { ok: true, data: d, from, to: SCHEMA, steps: log };
}

// ---------- Sicherheitskopie (genau ein Platz) ----------
// Wird nur durch eine gültige Datenmenge überschrieben – eine beschädigte Kopie ersetzt nie eine gute.
const looksValid = (raw) => { const p = tryParse(raw); return p.ok && isObj(p.value) && Array.isArray(p.value.projects); };
export function saveBackupCopy(reason, raw) {
  if (raw == null || raw === '') return { ok: true, skipped: true };
  if (!looksValid(raw)) return { ok: false, kind: 'ungueltig' };
  const env = JSON.stringify({ format: 'isolab-sicherheitskopie', ts: Date.now(), reason, sha256: sha256(raw), raw });
  const r = putRaw(BAK, env);
  return r.ok ? { ok: true } : r;
}
export function readBackupCopy() {
  const r = getRaw(BAK);
  if (!r.ok || r.value == null) return null;
  const p = tryParse(r.value);
  if (!p.ok || !isObj(p.value) || p.value.format !== 'isolab-sicherheitskopie' || typeof p.value.raw !== 'string') return { valid: false, text: 'Die Sicherheitskopie ist beschädigt und wird nicht verwendet.' };
  const e = p.value;
  if (sha256(e.raw) !== e.sha256) return { valid: false, text: 'Die Sicherheitskopie ist beschädigt (Prüfsumme stimmt nicht) und wird nicht verwendet.' };
  const d = tryParse(e.raw);
  if (!d.ok) return { valid: false, text: 'Die Sicherheitskopie ist beschädigt und wird nicht verwendet.' };
  const m = migrate(d.value);
  if (!m.ok) return { valid: false, text: m.msg };
  const v = validateProjects(m.data.projects);
  if (v.bad.length) return { valid: false, text: 'Die Sicherheitskopie enthält beschädigte Projekte und wird nicht verwendet.' };
  return { valid: true, ts: e.ts, reason: e.reason, counts: countsOf(v.good), projects: v.good };
}
export const REASON = { migration: 'vor der Datenaktualisierung', wiederherstellung: 'vor einer Wiederherstellung', loeschen: 'vor dem Löschen' };

// ---------- Defekte Rohdaten (genau ein Platz) ----------
function quarantine(raw, why) {
  const r = putRaw(BAD, JSON.stringify({ format: 'isolab-defekt', ts: Date.now(), why, raw }));
  return r.ok;
}
export function readDefekt() {
  const r = getRaw(BAD);
  if (!r.ok || r.value == null) return null;
  const p = tryParse(r.value);
  return p.ok && isObj(p.value) && typeof p.value.raw === 'string' ? { ts: p.value.ts, why: p.value.why, raw: p.value.raw } : null;
}

// ---------- Laden ----------
// makeProject(o): erzeugt aus dem Altbestand (isolab.iso.v1) ein Projekt.
export function loadAll(makeProject) {
  const r = getRaw(KEY);
  if (!r.ok) {
    setLock('lesen', T.lesen + ' Sichere nichts mehr über die App, sondern starte sie neu.');
    return [];
  }
  const raw = r.value;
  if (raw == null || raw === '') return legacy(makeProject);
  const refuse = (why) => {
    // Rohdaten behalten: erst in den Defekt-Platz kopieren, sonst Schreiben sperren. KEY selbst bleibt unangetastet.
    if (quarantine(raw, why)) addNote('warn', `Die gespeicherten Daten waren nicht lesbar (${why}). Die Rohdaten sind gesichert und über „Datensicherung“ als Datei abrufbar. Es startet ohne Projekte.`, 'defekt');
    else setLock('defekt', `Die gespeicherten Daten sind nicht lesbar (${why}) und konnten nicht gesichert werden. Es wird nichts gespeichert, damit sie nicht überschrieben werden. Starte die App neu.`);
    return [];
  };
  const p = tryParse(raw);
  if (!p.ok) return refuse('kein gültiges JSON');
  const m = migrate(p.value);
  if (!m.ok) {
    if (m.code === 'zukunft') { setLock('zukunft', m.msg + ' Es wird nichts gespeichert, damit deine Daten nicht beschädigt werden. Bitte aktualisiere IsoLab.'); return []; }
    return refuse(m.msg);
  }
  const v = validateProjects(m.data.projects);
  if (v.bad.length && !quarantine(raw, `${v.bad.length} beschädigte Projekte`)) {
    setLock('defekt', 'Ein Teil der gespeicherten Projekte ist beschädigt und konnte nicht gesichert werden. Es wird nichts gespeichert, damit nichts verloren geht. Starte die App neu.');
    return v.good;
  }
  if (v.bad.length) addNote('warn', `${v.bad.length} beschädigte${v.bad.length === 1 ? 's Projekt wurde' : ' Projekte wurden'} nicht geladen. Die Rohdaten sind gesichert und über „Datensicherung“ als Datei abrufbar.`, 'defekt');
  if (m.steps.length) {
    // Migration: erst Sicherheitskopie des alten Stands (Pflicht), dann der neue Stand – beides geprüft.
    const b = saveBackupCopy('migration', raw);
    if (!b.ok) {
      setLock('migration', 'Das Datenformat sollte aktualisiert werden, aber eine Sicherheitskopie war nicht möglich (Speicher voll?). Es wird nichts gespeichert. Sichere die Daten als Datei und gib Speicherplatz frei.');
      return v.good;
    }
    const w = putRaw(KEY, JSON.stringify({ schema: SCHEMA, projects: v.good }));
    if (!w.ok) { if (w.kind === 'pruefung') putRaw(KEY, raw); setFail(w.kind, w.err); } else addNote('info', 'Die Daten wurden auf das aktuelle Format gebracht. Der alte Stand liegt als Sicherheitskopie bereit.');
  }
  return v.good;
}
function legacy(makeProject) {
  const r = getRaw(OLD);
  if (r.ok && r.value) {
    const p = tryParse(r.value);
    const o = p.ok ? p.value : null;
    if (isObj(o) && Array.isArray(o.isos) && o.isos.length && makeProject && o.isos.every((i) => !validateIso(i))) {
      const pr = makeProject(o);
      return [pr];
    }
  }
  return [];
}

// ---------- Speichern ----------
export function persist(projects) {
  if (st.lock) return { ok: false, kind: 'gesperrt' };
  let json;
  try { json = JSON.stringify({ schema: SCHEMA, projects }); } catch (e) { return setFail('umwandeln', e); }
  const r = putRaw(KEY, json);
  if (!r.ok) return setFail(r.kind, r.err);
  clearFail();
  return { ok: true };
}
// Gesamten Bestand ersetzen (Wiederherstellung): Sicherheitskopie ZUERST, dann schreiben; bei Fehler bleibt der alte Stand.
export function replaceAll(projects, reason = 'wiederherstellung') {
  if (st.lock) return { ok: false, kind: 'gesperrt', text: st.lock.text };
  const cur = getRaw(KEY);
  if (!cur.ok) return { ok: false, kind: cur.kind, text: T[cur.kind] || T.lesen };
  if (cur.value) {
    if (!looksValid(cur.value)) { if (!quarantine(cur.value, 'vor Wiederherstellung unlesbar')) return { ok: false, kind: 'sicherung', text: 'Der aktuelle Datenbestand ist unlesbar und konnte nicht gesichert werden. Es wurde nichts verändert.' }; } else {
      const b = saveBackupCopy(reason, cur.value);
      if (!b.ok) return { ok: false, kind: 'sicherung', text: 'Es war keine Sicherheitskopie des aktuellen Stands möglich (Speicher voll?). Es wurde nichts verändert.' };
    }
  }
  let json;
  try { json = JSON.stringify({ schema: SCHEMA, projects }); } catch { return { ok: false, kind: 'umwandeln', text: T.umwandeln }; }
  const w = putRaw(KEY, json);
  if (!w.ok) {
    if (w.kind === 'pruefung' && cur.value != null) putRaw(KEY, cur.value);
    return { ok: false, kind: w.kind, text: (T[w.kind] || T.schreiben).replace('Speichern fehlgeschlagen', 'Wiederherstellung fehlgeschlagen') + ' Der bisherige Datenbestand ist unverändert.' };
  }
  clearFail();
  return { ok: true };
}
// Vor dem Löschen eines Projekts/einer Bestellung: bestmöglich, blockiert nie (Löschen gibt Platz frei).
export function backupBeforeDelete() {
  const cur = getRaw(KEY);
  if (cur.ok && cur.value) saveBackupCopy('loeschen', cur.value);
}
export function readCurrent(makeProject) { return loadAllQuiet(makeProject); }
function loadAllQuiet(makeProject) {
  const r = getRaw(KEY);
  if (!r.ok || !r.value) return legacy(makeProject);
  const p = tryParse(r.value);
  if (!p.ok) return [];
  const m = migrate(p.value);
  return m.ok ? validateProjects(m.data.projects).good : [];
}

export const markExported = () => { putRaw(LASTEXP, String(Date.now())); };
export const lastExported = () => { const r = getRaw(LASTEXP); const n = r.ok ? Number(r.value) : 0; return Number.isFinite(n) && n > 0 ? n : 0; };

// ---------- Dateien (Sicherung / Export / Import) ----------
const PAYLOAD = { sicherung: ['projects'], projekt: ['project'], isos: ['site', 'isos'] };
const pick = (d, keys) => { const o = {}; for (const k of keys) if (d[k] !== undefined) o[k] = d[k]; return o; };

function buildFile(kind, payload, counts) {
  const body = JSON.stringify(pick(payload, PAYLOAD[kind]));
  const head = { format: 'isolab-' + kind, schema: SCHEMA, created: new Date().toISOString(), counts, sha256: sha256(body) };
  const text = JSON.stringify({ ...head, ...JSON.parse(body) }, null, 1);
  // Selbstprüfung: eine fehlerhafte Datei wird nie ausgegeben.
  const chk = parseFile(text);
  if (!chk.ok || chk.kind !== kind) throw new Error('Die Datei wurde nicht fehlerfrei erstellt (' + (chk.msg || 'Prüfung fehlgeschlagen') + '). Es wurde nichts ausgegeben.');
  return text;
}
export const buildBackupFile = (projects) => buildFile('sicherung', { projects }, countsOf(projects));
export const buildProjectFile = (project) => buildFile('projekt', { project }, countsOf([project]));
export const buildIsosFile = (site, isos) => buildFile('isos', { site, isos }, { projects: 0, orders: 0, isos: isos.length, parts: isos.reduce((s, i) => s + ((i && i.parts) || []).length, 0) });

const E = (code, msg) => ({ ok: false, code, msg });
// Liest eine IsoLab-Datei. Ergebnis: { ok, kind: 'sicherung'|'projekt'|'isos', projects|project|site+isos, info }
export function parseFile(text) {
  if (typeof text !== 'string' || !text.trim()) return E('leer', 'Die Datei ist leer.');
  const p = tryParse(text);
  if (!p.ok) return E('json', 'Die Datei ist beschädigt oder unvollständig (kein gültiges JSON).');
  const d = p.value;
  if (!isObj(d)) return E('format', 'Das ist keine IsoLab-Datei.');
  let kind = null, legacyFile = false;
  if (typeof d.format === 'string') {
    if (!d.format.startsWith('isolab-')) return E('format', 'Das ist keine IsoLab-Datei.');
    kind = d.format.slice(7);
    if (!PAYLOAD[kind]) return E('format', `Unbekannter Dateityp „${d.format}“.`);
  } else if (Array.isArray(d.projects)) { kind = 'sicherung'; legacyFile = true; } else if (isObj(d.project) || Array.isArray(d.orders)) { kind = 'projekt'; legacyFile = true; } else if (Array.isArray(d.isos)) { kind = 'isos'; legacyFile = true; } else return E('format', 'Das ist keine IsoLab-Datei (weder Sicherung noch Projekt noch Isometrien).');
  const fileSchema = d.schema === undefined ? 0 : d.schema;
  if (!Number.isInteger(fileSchema) || fileSchema < 0) return E('schema', 'Die Schemaversion der Datei ist ungültig.');
  if (fileSchema > SCHEMA) return E('zukunft', `Die Datei stammt aus einer neueren IsoLab-Version (Schema ${fileSchema}). Bitte aktualisiere IsoLab.`);
  const body = legacyFile ? (kind === 'projekt' && !isObj(d.project) ? { project: d } : pick(d, PAYLOAD[kind])) : pick(d, PAYLOAD[kind]);
  if (!legacyFile) {
    if (typeof d.sha256 !== 'string') return E('pruefsumme', 'Der Datei fehlt die Prüfsumme – sie ist unvollständig.');
    if (sha256(JSON.stringify(body)) !== d.sha256) return E('pruefsumme', 'Die Prüfsumme stimmt nicht – die Datei ist beschädigt oder wurde verändert.');
  }
  let projects;
  if (kind === 'sicherung') projects = body.projects;
  else if (kind === 'projekt') projects = [body.project];
  else {
    if (!Array.isArray(body.isos) || !body.isos.length) return E('struktur', 'Die Datei enthält keine Isometrien.');
    for (const i of body.isos) { const r = validateIso(i); if (r) return E('struktur', 'Die Datei ist unvollständig: ' + r + '.'); }
    if (!legacyFile && d.counts && d.counts.isos !== body.isos.length) return E('zaehlung', 'Die Anzahl der Isometrien stimmt nicht mit dem Dateikopf überein – die Datei ist unvollständig.');
    return { ok: true, kind, site: body.site, isos: body.isos, info: { created: d.created, legacy: legacyFile, schema: fileSchema, counts: { projects: 0, orders: 0, isos: body.isos.length, parts: body.isos.reduce((s, i) => s + i.parts.length, 0) } } };
  }
  if (!Array.isArray(projects)) return E('struktur', 'Die Datei enthält keine Projekte.');
  const m = migrate({ schema: fileSchema, projects });
  if (!m.ok) return E(m.code, m.msg);
  const v = validateProjects(m.data.projects);
  if (v.bad.length) return E('struktur', `Die Datei ist unvollständig oder beschädigt: ${v.bad.slice(0, 3).map((b) => `${b.name ? `„${b.name}“: ` : ''}${b.reason}`).join('; ')}${v.bad.length > 3 ? ` (+${v.bad.length - 3} weitere)` : ''}.`);
  if (kind === 'sicherung' && !legacyFile && d.counts && !sameCounts(d.counts, countsOf(v.good))) return E('zaehlung', 'Die Anzahl der Projekte, Bestellungen oder Teile stimmt nicht mit dem Dateikopf überein – die Datei ist unvollständig.');
  const counts = countsOf(v.good);
  if (kind === 'sicherung' && v.good.length === 0 && !legacyFile) { /* leere Sicherung ist gültig */ }
  return { ok: true, kind, projects: v.good, info: { created: d.created, legacy: legacyFile, schema: fileSchema, migrated: m.steps.length > 0, counts } };
}

// Fallback ohne Projekt (Altschlüssel): gleiche Fehlererkennung wie persist()
export function persistLegacyIso(obj) {
  if (st.lock) return { ok: false, kind: 'gesperrt' };
  let json;
  try { json = JSON.stringify(obj); } catch (e) { return setFail('umwandeln', e); }
  const r = putRaw(OLD, json);
  if (!r.ok) return setFail(r.kind, r.err);
  clearFail();
  return { ok: true };
}
