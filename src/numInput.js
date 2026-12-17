// Zahleneingabe (D2.4): strenges Lesen der Eingabe und verständliche Rückmeldungen.
// Die Grenzen selbst (Math.max/min in den Feldern) bleiben unverändert – hier wird nur beschrieben, was passiert ist.

// Erlaubt: [+-]Ziffern mit höchstens EINEM Komma oder Punkt als Dezimaltrenner („12“, „12,5“, „.5“, „12.“).
// Früher las parseFloat auch „12abc“ als 12 und „1.200,5“ als 1,2 – das wird jetzt abgelehnt statt still falsch gelesen.
export function parseNumInput(raw) {
  const s = String(raw ?? '').trim();
  if (s === '') return { ok: false, kind: 'leer' };
  if (/^[+-]?[.,]?$/.test(s)) return { ok: false, kind: 'unvollstaendig' };
  if (/[.,].*[.,]/.test(s)) return { ok: false, kind: 'trenner' };
  if (!/^[+-]?(\d+[.,]?\d*|[.,]\d+)$/.test(s)) return { ok: false, kind: 'ungueltig' };
  const v = Number(s.replace(',', '.'));
  if (!Number.isFinite(v)) return { ok: false, kind: 'zugross' };
  return { ok: true, v };
}

export const fmtNum = (x) => String(Math.round(x * 1000) / 1000).replace('.', ',');
const withUnit = (x, unit) => fmtNum(x) + (unit === '°' ? '°' : unit ? ' ' + unit : '');

// kind: leer | unvollstaendig | trenner | ungueltig | zugross | abgelehnt | begrenzt | gerundet
export function inputNote(kind, { raw, v, cur, label, unit } = {}) {
  const pre = label ? `${label}: ` : '';
  const stay = Number.isFinite(cur) ? ` Der Wert bleibt ${withUnit(cur, unit)}.` : '';
  switch (kind) {
    case 'leer': return `${pre}Leere Eingabe – nichts übernommen.${stay}`;
    case 'unvollstaendig': return `${pre}„${raw}“ ist unvollständig – bitte eine Zahl eingeben.${stay}`;
    case 'trenner': return `${pre}„${raw}“ enthält mehrere Trennzeichen. Bitte nur ein Komma oder einen Punkt als Dezimaltrenner schreiben, ohne Tausenderpunkt.${stay}`;
    case 'ungueltig': return `${pre}„${raw}“ ist keine gültige Zahl.${stay}`;
    case 'zugross': return `${pre}„${raw}“ ist als Zahl zu groß.${stay}`;
    case 'abgelehnt': return `${pre}Die Eingabe wurde nicht übernommen. Bitte prüfe den Wert.${stay}`;
    case 'gerundet': return `${pre}${withUnit(v, unit)} wurde auf die ganze Zahl ${withUnit(cur, unit)} gerundet.`;
    case 'begrenzt': return `${pre}${withUnit(v, unit)} ist ${cur > v ? 'zu klein' : 'zu groß'} und wurde auf ${withUnit(cur, unit)} begrenzt.`;
    default: return `${pre}Eingabe geändert.`;
  }
}

// Vergleicht die Eingabe mit dem, was nach dem Übernehmen tatsächlich gilt. null = alles wie eingegeben.
export function classifyResult(v, cur) {
  if (!Number.isFinite(cur)) return null;
  if (Math.abs(cur - v) < 0.0051) return null; // reine Anzeige-Rundung auf 2 Stellen
  if (cur === Math.round(v)) return 'gerundet';
  return 'begrenzt';
}
