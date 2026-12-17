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
