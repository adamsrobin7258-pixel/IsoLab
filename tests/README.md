# IsoLab – Testbasis

Start: `npm test` (alle) · `npm test -- geometry` (nur Dateien mit diesem Namensteil) · `npm run test:baseline` (Referenz neu erzeugen).
Die Tests laufen mit Node ohne Browser; esbuild bündelt sie wie die App. Dauer ca. 30 s.

| Datei | Prüft |
|---|---|
| `geometry.test.mjs` | Bauteilgeometrie gegen unabhängig berechnete Sollwerte: gerade Stücke, Rohrbogen (Kreisbogen), Kanalbogen (Gehrung: Radius, Tangentenlängen), Übergänge, T-Stück, Hosenstück, Enddeckel-Ausschnitte, Stutzen |
| `invariants.test.mjs` | je Szene: endliche Zahlen, d ⟂ u, Eintritt = Anschluss des Vorgängers (Lage, Richtung, Größe), Längen-/Querschnittsmaße = Abstand der Maßpunkte |
| `fuzz.test.mjs` | 2000 reproduzierbare Zufallsszenen (Startwert = Nummer) mit denselben Invarianten |
| `measures.test.mjs` | Zuschnitt (alle Eckenarten), Umfang, Fläche, Maßtexte |
| `collision.test.mjs` | Kollisionsprüfung: Bausteine, bekannte Fälle (flach/breit, Toleranz, Konus, Kreuzung, Schleife, Stutzen), Gegenprobe per Stichprobe, Vergleich mit der alten Näherung |
| `invalid.test.mjs` | ungültige und extreme Eingaben: kein Absturz, endlicher Bildausschnitt, Fehlermeldung wo eindeutig ungültig |
| `render.test.mjs` | 2D in 4 Ansichten, Maß-Schalter, Querschnittsmaße, PDF für alle Szenen, 2D/3D-Quelle |
| `regression.test.mjs` | Vergleich mit den gesicherten Referenzwerten (287 Szenen, 579 Bauteile) |

## Referenzwerte
* `tests/reference-v142/` – **unveränderte Sicherung vor Phase B** (Stand v142). Nicht überschreiben.
* `tests/baseline/` – aktuelle Referenz, gegen die `regression.test.mjs` prüft. Sie wird nur nach fachlich begründeter Abweichung neu erzeugt (`npm run test:baseline`); die Abweichung gehört dann in den Änderungsbericht.
* `tests/fixtures/` – echte Projekte (Dunlop, Test-Bestellung).

## Einschränkungen (bewusst, dokumentiert)
* **Kollision:** geprüft werden die gezeichneten Körper (Kanal-/Rohrsegmente, Übergänge, Abzweige, Stutzen) als konvexe Stücke. Runde Querschnitte sind ein 16-Eck (max. 1,9 % unter dem Kreis). Nicht geprüft: Enddeckel/Platten ohne Dicke, Kantungsrahmen, Sattelschnitte, Kappenprofile mit Innenraum, Behälterköpfe als Hohlkörper. Toleranz 1 mm (wie zuvor bei eckigen Teilen). Unmittelbar verbundene Teile (Eltern–Kind) werden nie gemeldet.
* **3D:** `Iso3D.jsx` benötigt WebGL; getestet wird nur, dass 2D und 3D dieselben `layoutIso`-Daten nutzen (Quelltextprüfung), nicht das 3D-Bild.
* **PDF:** getestet wird, dass der Export für alle Szenen ohne Fehler läuft; das Aussehen der Seiten wird nicht automatisch geprüft.
* **Todo (Phase C):** Prüfung meldet bei T-Stück mit Länge 0 oder Abzweigbreite 0 noch nichts (`invalid.test.mjs`, als „todo“ markiert).

## Phase C (Prüfsystem)
- `collision-regular.test.mjs`: keine falschen Kollisionsmeldungen an regulären Verbindungen (alle Teil-an-Teil-Paare an jedem Ausgang, mehrere Drehrichtungen, gedrehte Hauptleitungen; Zufallsketten gegen die Stichprobe).
- `check.test.mjs`: Fehler/Warnung, Code und Hinweis je Meldung, fehlende/ungültige Maße (jede Zahl jedes Teils wird gelöscht/ungültig gemacht – jede dadurch nicht gezeichnete Geometrie MUSS als Fehler mit „fehlt im Plan“ gemeldet werden), Korrekturvorschläge (rein lesend, Vorher/Nachher, nur genanntes Feld).
- `pdf-incomplete.test.mjs`: unvollständiger Plan wird in `PDF_INCOMPLETE` genannt und im PDF mit rotem Balken gekennzeichnet.

## Struktur und Befehle (Stand D1)
| Bereich | Ort | Befehl | Voraussetzung |
|---|---|---|---|
| Einheits-/Regressions-/Fuzz-/Prüf-/PDF-Tests, Konsistenz, h-Skripte | `tests/*.test.mjs`, `tests/integration/` | `npm test` (≈ 90 s) | nur Node (`npm ci`) |
| Teilmenge | | `npm test -- consistency` (Dateinamen-Teil) | |
| UI (Browser, Playwright für Python) | `tests/ui/` | `npm run test:ui` (baut zuerst `dist/`, ≈ 50 s) | Python 3, `pip install -r tests/ui/requirements.txt`, `playwright install chromium` |
| Referenzwerte neu erzeugen | `tests/baseline/` | `npm run test:baseline` | nur nach fachlicher Prüfung |

- `tests/reference-v142/` ist unveränderlich (Stand vor Phase B); `tests/baseline/` ist der aktuelle Goldstand. Beide sind byte-identisch (Stand D1).
- **Übernommene Originalskripte** (nur Pfade angepasst, Herkunft: vorherige Arbeitssitzungen):
  `tests/ui/t158.py` (Schrägstutzen aufziehen, Neigung, PDF mit Einzelblättern, 3D), `t201.py` (Projekt mit Fehlern: Prüfliste, Dialog, „Trotzdem erstellen“), `t206.py` (Enddeckel mit Ausschnitt, Anschluss, 3D), `t302.py` (Phase C: Vorschlag/Vorschau/Übernehmen, Dialog bei Warnungen, unvollständiges PDF). Daten: `tests/ui/data/` (`bad.json`, `imp.json`, `imp2.json`).
  `tests/integration/h5.mjs` (Stutzen auf jedem Wirtsteil → PDF, erwartet „ok 312“), `h7.mjs` (Zufallsketten → PDF, „ok 150“), `h21.mjs` (Kantungen, Zeichnung + PDF, „pdf ok []“); ausgeführt durch `tests/integration.test.mjs`.
  Die Skripte t158/t201/t206/t302 prüfen die Ausgabe nur auf Seitenfehler und einzelne Pflichtzeilen (`tests/ui/run.py`), nicht jeden Bildinhalt; Screenshots landen in `tests/.build/ui-out/` und sind nicht automatisch bewertet.
- `consistency.test.mjs`: Zeichnung ↔ Teileliste (App) ↔ PDF-Stückliste ↔ Einzelblätter, auch unvollständige Pläne. Erwartungswerte aus denselben Funktionen wie in der App (`layoutIso`, `isoRows`, `partName`, `partDims`, `checkIso`); das PDF wird über einen Mitschrieb aller `text()`-Aufrufe gelesen. Kontrolliert durch absichtlich eingebaute Fehler (Mutationen).

## Phase D2 (Speicherung, Sicherung, Migration, Eingaben, Löschen)
| Datei | Prüft | Befehl |
|---|---|---|
| `storage.test.mjs` (29 Tests) | Speicher-Simulator (voll, nicht verfügbar, still verschluckt, Abbruch zwischen Schritten): Fehlerarten und Meldungen, alter Stand bleibt; Sicherungsdatei (Rundreise, Prüfsumme gegen `node:crypto`, abgeschnitten/verändert/Kopf-Zählung/Pflichtfelder/Zukunftsschema, echte Fixtures); Wiederherstellung (Ersetzen, Fehlschlag in jedem Schritt, genau ein Kopienplatz, beschädigte Kopie ungültig); Migration (aktuell, Schema 0, wiederholt, rein, fehlende optionale Felder, ungültige Pflichtfelder, kaputtes JSON, Zukunftsschema, abgebrochene Migration, Altbestand) | `npm test -- storage` |
| `numinput.test.mjs` (7 Tests) | Zahlenparser (Dezimalzahlen, negativ, leer, unvollständig, ungültig, Trennzeichen, zu groß), Ergebnisvergleich, Meldungstexte | `npm test -- numinput` |
| `ui/d2_speicher.py` (31 Prüfungen) | Browser: Migration beim Start, Speicher voll im Editor (Banner, spätere Eingaben werden mitgespeichert), Sicherungsdatei, beschädigte/abgeschnittene Datei, Wiederherstellung (Abbrechen/Hinzufügen/Ersetzen/bei vollem Speicher), Sicherheitskopie, Neustart | `npm run test:ui` |
| `ui/d2_eingabe.py` (39 Prüfungen) | Browser: Eingabemeldungen (Länge, Hosenast-Winkel; Enter/Tab/Fokus), Löschdialog (Teil mit Folgeteilen, einzelnes Teil, Abbrechen/Esc/Klick daneben, Bestätigen, Rückgängig, Behälter-Anschluss, Dialog „Endfläche aufteilen“) | `npm run test:ui` |

- `t302.py` klickt seit D2.2 beim zweiten Import die neue Rückfrage „Ersetzen“ (einzige inhaltliche Anpassung eines Originalskripts).
- Gegenprobe durch absichtlich eingebaute Fehler (danach zurückgenommen): Rückprüfung entfernt, Fehler verschluckt, Prüfsumme nicht verglichen, Sicherheitskopie vor Wiederherstellung/Migration entfallen, Zukunftsschema nicht gesperrt, Migration verändert Eingabe, beschädigte Kopie gilt als gültig (alle in `storage.test.mjs` erkannt); Meldung bei Begrenzung entfernt und Löschen ohne Rückfrage (beide von `d2_eingabe.py` erkannt).
- Die zwei `todo`-Befunde aus D1 bleiben unverändert in `consistency.test.mjs`.
