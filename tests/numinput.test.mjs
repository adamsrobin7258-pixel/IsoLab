// Phase D2.4: Zahleneingabe – strenges Lesen, vier Arten von Rückmeldung, Meldungen passen zum tatsächlichen Verhalten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNumInput, inputNote, classifyResult, fmtNum } from '../src/numInput.js';

test('D2.4 gültige Zahlen: Dezimalzahlen mit Komma oder Punkt, negative Werte, Null', () => {
  const ok = { '12': 12, '12,5': 12.5, '12.5': 12.5, '.5': 0.5, ',5': 0.5, '12.': 12, '12,': 12, '+5': 5, '-5': -5, '-0,25': -0.25, '0': 0, ' 80 ': 80, '007': 7, '1000000': 1e6 };
  for (const [s, v] of Object.entries(ok)) { const r = parseNumInput(s); assert.equal(r.ok, true, s); assert.equal(r.v, v, s); }
});
test('D2.4 leere und unvollständige Eingaben', () => {
  for (const s of ['', '   ', null, undefined]) assert.equal(parseNumInput(s).kind, 'leer');
  for (const s of ['-', '+', ',', '.', '-,', '+.']) assert.equal(parseNumInput(s).kind, 'unvollstaendig', s);
});
test('D2.4 keine gültige Zahl: Buchstaben, Reste, Exponent, Doppel-Vorzeichen (früher las parseFloat „12abc“ still als 12)', () => {
  for (const s of ['abc', '12abc', '12 mm', '1e3', '--5', '5-', '∞', 'NaN', 'Infinity', '1 000', '0x10', '12°']) assert.equal(parseNumInput(s).kind, 'ungueltig', s);
});
test('D2.4 mehrere Trennzeichen (Tausenderpunkt, „1.200,5“ las parseFloat still als 1,2)', () => {
  for (const s of ['1.200,5', '1,2,3', '1..2', '1.2.3', '1,200.5']) assert.equal(parseNumInput(s).kind, 'trenner', s);
});
test('D2.4 zu große Zahl', () => { assert.equal(parseNumInput('9'.repeat(400)).kind, 'zugross'); });
test('D2.4 Ergebnisvergleich: wie eingegeben / Anzeige-Rundung / ganze Zahl / begrenzt', () => {
  assert.equal(classifyResult(80, 80), null);
  assert.equal(classifyResult(12.345, 12.35), null, 'Anzeige-Rundung auf 2 Stellen ist keine Änderung');
  assert.equal(classifyResult(12.5, 13), 'gerundet'); assert.equal(classifyResult(34.4, 34), 'gerundet');
  assert.equal(classifyResult(95, 80), 'begrenzt'); assert.equal(classifyResult(-5, 1), 'begrenzt'); assert.equal(classifyResult(0.4, 1), 'begrenzt');
  assert.equal(classifyResult(5, NaN), null);
});
test('D2.4 Meldungen: passen zur Art, nennen Eingabe, Ergebnis und Einheit; jede Art ist verschieden', () => {
  const m = {
    leer: inputNote('leer', { cur: 80, label: 'Winkel', unit: '°' }),
    unv: inputNote('unvollstaendig', { raw: '-', cur: 80, unit: '°' }),
    trenner: inputNote('trenner', { raw: '1.200,5', cur: 12, unit: 'mm' }),
    ung: inputNote('ungueltig', { raw: '12abc', cur: 12, unit: 'mm', label: 'Länge' }),
    abg: inputNote('abgelehnt', { cur: 12, unit: 'mm' }),
    beg: inputNote('begrenzt', { v: 95, cur: 80, unit: '°', label: 'Winkel zur Stammachse' }),
    beg2: inputNote('begrenzt', { v: -5, cur: 1, unit: 'mm', label: 'Länge' }),
    rund: inputNote('gerundet', { v: 12.5, cur: 13, unit: 'mm' }),
  };
  assert.equal(m.beg, 'Winkel zur Stammachse: 95° ist zu groß und wurde auf 80° begrenzt.');
  assert.equal(m.beg2, 'Länge: -5 mm ist zu klein und wurde auf 1 mm begrenzt.');
  assert.equal(m.ung, 'Länge: „12abc“ ist keine gültige Zahl. Der Wert bleibt 12 mm.');
  assert.equal(m.abg, 'Die Eingabe wurde nicht übernommen. Bitte prüfe den Wert. Der Wert bleibt 12 mm.');
  assert.equal(m.leer, 'Winkel: Leere Eingabe – nichts übernommen. Der Wert bleibt 80°.');
  assert.match(m.unv, /unvollständig/); assert.match(m.trenner, /Trennzeichen/); assert.match(m.rund, /12,5 mm wurde auf die ganze Zahl 13 mm gerundet/);
  assert.equal(new Set(Object.values(m)).size, Object.keys(m).length);
  assert.equal(fmtNum(12.5), '12,5'); assert.equal(fmtNum(80), '80');
});
