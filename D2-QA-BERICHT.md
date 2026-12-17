# IsoLab – D2-QA-Bericht

Datum: 17.12.2026 · Branch `phase-d` · reine Prüf- und Diagnosephase (kein Anwendungscode geändert)

## Kurzfassung (ehrlich)

- **Die APK konnte NICHT gebaut werden.** Android-SDK, Gradle-Distribution und Maven-Repositories sind in dieser Umgebung per Netzwerkfreigabe gesperrt. **Es gab keinen Test auf einem echten Android-Gerät und keinen Test im Android-WebView.** Alles unten ist Node-Test bzw. Chromium-Headless (Playwright), auch die „Touch“-Läufe (nur Emulation).
- Regression unverändert grün: 768 Tests / 766 bestanden / 0 Fehler / 2 todo; UI 6/6.
- **6 Befunde**, keiner ist ein Datenverlust-Fehler der Speicher-/Restore-Logik selbst. Der wichtigste (F-01): Löschen eines Projekts/einer Bestellung läuft ohne jeden Hinweis weiter, wenn die Sicherheitskopie nicht geschrieben werden konnte. Zweitwichtigster (F-02): „1.250“ wird bei Feldern mit kleinem Minimum (z. B. Länge) still als 1,25 mm übernommen.
- Nichts wurde behoben (wie gefordert).

## 1. Git

| | Stand |
|---|---|
| Ausgangsstand | Branch `phase-d`, Commit `a9f0789`, Arbeitsbaum sauber (0 Änderungen) |
| Tags | `v144-referenz` = Tag-Objekt 4078d2f → Commit 2534dbc (unverändert), `d2-ausgangspunkt` = 922b815 (unverändert) |
| Bundle | `isolab-phase-d.bundle` gültig („complete history“), SHA-256 423c4ff6…3518 |
| Neuer Sicherungspunkt | Tag `d2qa-ausgangspunkt` = `a9f0789` (neu, nichts verschoben) |
| Endstand | Anwendungscode unverändert (`git diff` leer). Nur zwei neue Dokumentdateien (siehe Git-Abschluss unten) |

## 2. Android-SDK-/Build-Status

| Punkt | Befund |
|---|---|
| Java | OpenJDK 21.0.13 vorhanden |
| Gradle | 8.14.3 lokal vorhanden; der Wrapper des Projekts verlangt 8.11.1 (Download gesperrt) |
| Android-SDK | **nicht vorhanden** (`ANDROID_HOME` leer, kein `adb`, kein `sdkmanager`) |
| Download SDK / Gradle / Maven | **gesperrt** (HTTP 403 vom Proxy für dl.google.com, services.gradle.org, maven.google.com, repo.maven.apache.org) |
| Capacitor | 7, `appId app.isolab.private`, `webDir dist`, `npx cap sync android` läuft durch |
| Android-Projekt | `compileSdk 35`, `minSdk 23`, `targetSdk 35`, `versionCode 1`, `versionName "1.0"` (unverändert) |
| Manifest | nur `INTERNET`-Berechtigung + FileProvider; nicht verändert |

**Debug-APK: NICHT AUSFÜHRBAR.** Fehlende Voraussetzung: Zugriff auf die Android-SDK-/Gradle-/Maven-Quellen (Freigabe der vier Hosts) oder ein vorinstalliertes SDK. Es wurde nicht versucht, die Sperre zu umgehen.
**APK-Pfad / SHA-256: keine APK erstellt.**
**ADB-Gerät:** keines erreichbar (`adb` nicht vorhanden). Deshalb: **Android-Gerät/-Version: NICHT AUF ECHTEM GERÄT GETESTET.**

Stattdessen: `D2-QA-GERAETETEST_ANLEITUNG.md` (Schritt-für-Schritt-Anleitung) und `D2-QA-Testdateien.zip` (Dateien für die Importtests).

## 3. Ausgeführte Tests

| Test | Ergebnis |
|---|---|
| `npm test` (Node) | **BESTANDEN** – 768 Tests, 766 bestanden, 0 Fehler, 2 todo (die zwei bekannten D1-Befunde) |
| `npm run test:ui` (Chromium-Headless) | **BESTANDEN** – 6/6 |
| Web-Build (`vite build`, `build:single`) | **BESTANDEN** |
| `npx cap sync android` | **BESTANDEN** (Synchronisation, kein Build) |
| Zusatzprüfungen dieser Phase (Playwright, Skripte `q_*.py`, nicht im Repo) | siehe Abschnitte 5–11 |
| Android-Debug-Build | **NICHT AUSFÜHRBAR** (Abschnitt 2) |
| Alle Tests im Android-WebView / auf Gerät | **NICHT AUF ECHTEM GERÄT GETESTET** |

Die 287 Referenzszenen und Golden-Dateien sind unverändert (Tests grün, `git status` sauber).

## 4. Nicht ausführbare Tests (mit Grund)

- Installation/Start der App, Neustart, Zwangsbeenden, App-Absturz während eines Schreibvorgangs: keine APK/kein Gerät. **NICHT AUF ECHTEM GERÄT GETESTET.**
- Tatsächliche Speicherkapazität des Android-WebView-localStorage: nur am Gerät messbar. **NICHT AUF ECHTEM GERÄT GETESTET.**
- Dateiausgabe „Als Datei sichern“ über Capacitor Filesystem + Share-Dialog: im Browser läuft ein anderer Zweig (Download). **NICHT AUF ECHTEM GERÄT GETESTET.**
- Dateiauswahl („Sicherung aus Datei wiederherstellen“) mit dem Android-Dateiauswähler: **NICHT AUF ECHTEM GERÄT GETESTET.**
- Touch, Bildschirmtastatur, Scrollen mit dem Finger, echte Displaygröße: **NICHT AUF ECHTEM GERÄT GETESTET.**

## 5. Speicherprüfung (Chromium; localStorage simuliert)

| Prüfpunkt | Ergebnis |
|---|---|
| Projekte/Isometrien nach Neuladen vollständig | BESTANDEN (Browser; Neuladen ≠ App-Neustart auf Gerät) |
| Schreibfehler „Speicher voll“ sichtbar (rotes Banner „Speichern fehlgeschlagen: …noch nicht sicher gespeichert…“) | BESTANDEN |
| Bisher gespeicherte Daten bleiben bei Fehler erhalten | BESTANDEN |
| Spätere Eingaben werden nach Behebung wieder gespeichert | BESTANDEN (Test `d2_speicher`) |
| Text eindeutig („noch nicht sicher gespeichert“) | BESTANDEN |
| „Als Datei sichern“ funktioniert bei Speicherfehler | BESTANDEN (Browser-Download); Gerät: NICHT AUF ECHTEM GERÄT GETESTET |
| App-Absturz/Beenden mitten im Schreiben | NICHT AUF ECHTEM GERÄT GETESTET. Code-Befund: pro Speicherschlüssel ein einzelnes `setItem` mit Rückprüfung (Lesen nach Schreiben); ein halber Schreibvorgang auf Anwendungsebene ist nicht möglich, das Verhalten des WebView bei hartem Abbruch aber ungeprüft |
| Speicherkapazität WebView | NICHT AUF ECHTEM GERÄT GETESTET |

## 6. Backup- und Restore-Prüfung (Testprojekt: 2 Projekte, 2 Bestellungen, 4 Isometrien, 6 Teile)

Datei: `IsoLab_Sicherung_20261217_1325.json`, 2581 Byte, Kopf: Format `isolab-sicherung`, Schema 1, Zählung 2/2/4/6, SHA-256.

| Nr. | Fall | Ergebnis |
|---|---|---|
| 1–3 | Testprojekt anlegen, Datei erstellen, Name/Größe/Inhalt | BESTANDEN |
| 4–5 | App beenden/neu starten, Projekt noch da | BESTANDEN nur als Browser-Neuladen; App-Neustart: NICHT AUF ECHTEM GERÄT GETESTET |
| 6 | Import in zweite Testumgebung (anderer Browser-Kontext, anderer Bestand) | BESTANDEN – Dialog nennt Datei, Zeit, „Prüfsumme in Ordnung“, Zählung Datei vs. aktuell |
| 7 | „Zu vorhandenen hinzufügen“ | BESTANDEN – Projekte 1, 2 + bestehendes 9, nichts überschrieben |
| 8 | „Alles ersetzen“ | BESTANDEN – danach Projekte 1, 2; Inhalt (Namen, Teiltypen, Längen, Maße, Blech, Notiz, Status, Nr.) identisch zum Original |
| 9 | Sicherheitskopie vor Ersetzen | BESTANDEN – Kopie `wiederherstellung` enthält den vorherigen Stand vollständig (Prüfsumme/Reihenfolge im Code: Kopie wird zuerst geschrieben; schlägt sie fehl → „Es wurde nichts verändert“, kein Ersetzen) |
| 10 | Vorherigen Stand über Sicherheitskopie wiederherstellen | BESTANDEN – 3 Projekte wieder da |
| 11 | Defekte Datei („{ das ist kein json“) | BESTANDEN – abgelehnt, Daten unverändert |
| 12 | Abgeschnittene Datei | BESTANDEN – abgelehnt („beschädigt oder unvollständig“), Daten unverändert |
| 13 | Falsche Prüfsumme (und inhaltlich verändertes Maß) | BESTANDEN – „Prüfsumme stimmt nicht“, Daten unverändert |
| 14 | Zukunftsschema 99 | BESTANDEN – „stammt aus einer neueren IsoLab-Version“, Daten unverändert |

Bei keinem Fehlerfall erschien ein falscher Erfolg. Hinweis: die Sicherheitskopie ist **ein einziger Platz**; „Hinzufügen“ und anschließendes „Ersetzen“ überschreiben sie nacheinander (siehe F-06).

## 7. Migration

Geprüft über die bestehenden Tests (`storage.test.mjs`: Schema 0 → 1, wiederholte Ausführung, Eingabe wird nicht verändert, Abbruch/Fehler, kaputte Daten, Zukunftsschema, Kopie vor Migration mit Sperre bei Kopierfehler) und `d2_speicher.py` (Migration beim Start im Browser, „gesendet“ → „bestellt“, andere Felder unverändert, Zukunftsschema bleibt unangetastet): **BESTANDEN** (Node/Chromium). Im Android-WebView: **NICHT AUF ECHTEM GERÄT GETESTET**. Eine eigene neue Migrationsprüfung wurde nicht entwickelt.

## 8. Zahleneingaben (Feld „Länge“, Min. 1; Feld „Blech Breite“, Min. 10)

| Eingabe | Länge | Blech Breite |
|---|---|---|
| `12` | 12 | – |
| `12,5` / `12.5` | 12,5 | 12,5 |
| `12abc` | abgelehnt, Hinweis, Wert bleibt | – |
| `1e3` | abgelehnt, Hinweis | – |
| `1.200,5` | abgelehnt („mehrere Trennzeichen … ohne Tausenderpunkt“) | – |
| `1.250` | **übernommen als 1,25 mm – ohne Hinweis** | begrenzt auf 10 mit Hinweis „1,25 mm ist zu klein …“ |
| `1,250` | wie `1.250` (1,25) | wie `1.250` |
| `1250` | 1250 | 1250 |
| `0`, `-5` | begrenzt auf 1, Hinweis | begrenzt auf 10, Hinweis |
| leer | abgelehnt, Wert bleibt, Hinweis | – |
| `99999999999999999999` | **übernommen (1e20), kein Hinweis** | – |

BESTANDEN: gültige Eingaben, Ablehnungen, Begrenzungshinweise. Auffälligkeiten: F-02, F-05.

**Untersuchung `1.250`:** Der Parser behandelt Punkt und Komma gleich als Dezimaltrenner. Im deutschen Handwerksgebrauch steht „1.250“ aber oft für 1250 mm. Folge: Wert wird um Faktor 1000 zu klein. Ein Hinweis erscheint nur zufällig, wenn das Feld ein Minimum über 1,25 hat (z. B. Blech: 10). Bei Länge (Min. 1), Kantung „Breite“ (Min. 0), „Quer bei“ (Min. 0), Ausschnitt-Maße (Min. 1) wird 1,25 still gespeichert. Das Maß erscheint danach in Zeichnung, Liste und PDF als 1,25 mm.
**Empfohlene eindeutige Regel (nicht umgesetzt):** Eingaben mit mehr als zwei Nachkommastellen ablehnen (damit werden `1.250` und `1,250` abgefangen, `12,5` und `12,25` bleiben gültig), Meldung: „Meinst du 1250 mm? Bitte ohne Tausenderpunkt eingeben.“ Das ist keine Fertigungsgrenze, sondern reine Eingabeprüfung.

## 9. Lösch- und Abhängigkeitsprüfung

| Prüfpunkt | Ergebnis |
|---|---|
| Einzelnes Bauteil, mit Folgeteilen, Abbrechen, Esc, Klick daneben, Endgültig löschen, Rückgängig | BESTANDEN (`d2_eingabe` 39/39, Chromium) |
| Löschen Projekt/Bestellung bei **erfolgreicher** Sicherheitskopie | BESTANDEN (Kopie `loeschen` wird geschrieben) |
| Löschen Projekt/Bestellung bei **fehlgeschlagener** Sicherheitskopie | **FEHLGESCHLAGEN** (F-01) |
| Löschen eines Ausschnitts im Enddeckel | **FEHLGESCHLAGEN** (F-03) – kein Datenverlust, aber ohne Rückfrage und mit „verwaistem“ Folgeteil |

**Kritischer Prüfpunkt Best-Effort-Sicherung:** Simuliert wurde ein Fehler nur beim Schreiben der Sicherheitskopie (Hauptspeicher ok). Ergebnis: Projekt wurde nach „Löschen“ → „Wirklich löschen?“ trotzdem gelöscht, Sicherheitskopie nicht vorhanden, **kein Banner, kein Hinweis**. Der Benutzer kann zwar abbrechen (Zweiklick), erfährt aber nirgends, ob eine Sicherung existiert.

## 10. Touch-/Smartphone-Prüfung (Chromium-Emulation 360 × 740, Touch-Ereignisse – **kein Nachweis für echte Touch-Prüfung**)

| Prüfpunkt | Ergebnis (Emulation) |
|---|---|
| Datensicherungsdialog | in Ordnung, nichts abgeschnitten, Buttons ≥ 30 px |
| Wiederherstellungsdialog (3 Buttons) | in Ordnung |
| Löschbestätigung | in Ordnung |
| Eingabehinweis | in Ordnung, innerhalb des Bildschirms |
| Eingabefelder | `inputmode="decimal"` gesetzt |
| **Speicherfehler-Banner** | **FEHLGESCHLAGEN** (F-04): Schaltfläche „Ausblenden“ ragt rechts über den Bildschirm (x bis 380 bei 360 px Breite), Text läuft in sehr schmaler Spalte, Banner belegt ca. 40 % der Höhe und verdeckt die untere Leiste |
| Seitliches Scrollen der Gesamtseite | keines |
| Dateiauswahl, Bildschirmtastatur, echtes Scrollen, Verdeckung durch Tastatur | **NICHT AUF ECHTEM GERÄT GETESTET** |

Beobachtung ohne Bewertung: Die Kopfleiste im Editor („Bestelldaten“ …) läuft bei 360 px rechts aus dem Bild; ob sie wischbar ist, wurde nicht geprüft.

## 11. Gefundene Fehler

### F-01 – Löschen trotz fehlgeschlagener Sicherheitskopie, ohne Hinweis (Priorität 1: Datenverlust) – Schweregrad: **hoch**
- Bereich: `src/storage.js` `backupBeforeDelete`, `src/Home.jsx` `delProject`/`delOrder`.
- Voraussetzung: Speicher so voll, dass die Sicherheitskopie nicht mehr passt, Hauptspeicher aber noch schreibbar.
- Schritte: Projektmenü → Löschen → „Wirklich löschen?“.
- Erwartet: Hinweis, dass keine Sicherheitskopie angelegt werden konnte; Möglichkeit abzubrechen/als Datei zu sichern.
- Tatsächlich: Projekt weg, keine Kopie, keine Meldung.
- Risiko: endgültiger Verlust eines ganzen Projekts bzw. einer Bestellung. Fertigungsrisiko: indirekt (Neuaufnahme der Maße).
- Vorschlag: Rückgabewert von `saveBackupCopy` auswerten. Bei Erfolg: „Sicherheitskopie angelegt (Sicherung → Vorherigen Stand)“. Bei Misserfolg: im Löschdialog ausdrücklich „Keine Sicherheitskopie möglich – bitte zuerst ‚Als Datei sichern‘“ mit Wahl Abbrechen / Trotzdem löschen. Gleichzeitig kurz erklären, dass es nur *eine* Kopie gibt.

### F-02 – `1.250` wird bei vielen Maßfeldern still als 1,25 mm gespeichert (Priorität 4: falsche technische Maße) – Schweregrad: **mittel**
- Bereich: `src/numInput.js` `parseNumInput`, `src/Num.jsx`; Felder mit Minimum ≤ 1,25 (Länge, Kantung-Breite, Quer bei, Ausschnittmaße, Endflächenmaße).
- Schritte: Bauteil wählen → Länge `1.250` → Enter.
- Erwartet: Rückfrage/Ablehnung oder 1250.
- Tatsächlich: 1,25 mm ohne Hinweis (der Hinweis erscheint nur bei Feldern mit Minimum > 1,25).
- Risiko: falsches Maß in Zeichnung/PDF/Bestellung, unbemerkt, Faktor 1000.
- Vorschlag: siehe Abschnitt 8 (mehr als zwei Nachkommastellen ablehnen).

### F-03 – Enddeckel-Ausschnitt: Löschen ohne Rückfrage, angeschlossenes Teil bleibt zurück (Priorität 5) – Schweregrad: **mittel**
- Bereich: `HoleEditor` in `src/IsoMode.jsx` (✕ ruft `set(holes.filter(...))` direkt auf), Modell: Teil hängt an `<DeckelId>:h<AusschnittId>`.
- Schritte: Enddeckel mit Ausschnitt anlegen, Gerade am Ausschnitt anschließen, Deckel wählen, Ausschnitt-✕.
- Erwartet: Rückfrage wie bei D2.5 mit Hinweis auf das angeschlossene Teil.
- Tatsächlich: sofort gelöscht, kein Dialog. Das Folgeteil bleibt in den Daten (`from` zeigt auf nicht mehr vorhandenen Anschluss), verschwindet aus Zeichnung und Teileliste. Die Phase-C-Prüfung meldet es als **FEHLER „fehlt im Plan … hängt an einem nicht (mehr) vorhandenen Anschluss und wird nicht gezeichnet“**. Rückgängig stellt alles wieder her.
- Risiko: kein Datenverlust, aber das Teil fehlt unbemerkt, wenn jemand die Prüfliste ignoriert; PDF-Erzeugung ist bei Fehlern warnend (Dialog „Trotzdem erstellen“, durch t201 abgedeckt – für diesen konkreten Fall nicht separat geprüft).
- `delPart` selbst ist nicht betroffen und wurde nicht verändert.
- Vorschlag: Bestätigungsdialog (vorhandene `Confirm`-Komponente) mit Hinweis „Pos X ist hier angeschlossen“; Entscheidung, ob das Folgeteil mit gelöscht oder bewusst freigestellt wird, braucht deine Freigabe.

### F-04 – Speicherfehler-Banner bei 360 px abgeschnitten (Priorität 6) – Schweregrad: **niedrig bis mittel**
- Bereich: `.savebanner` in `src/styles.css`, `SaveBanner` in `src/Backup.jsx`.
- Tatsächlich: „Ausblenden“ liegt teilweise außerhalb des Bildschirms, Text in schmaler Spalte, hoher Bildschirmanteil. „Als Datei sichern“ ist erreichbar.
- Vorschlag: Banner als Spalte (Text oben, Buttons darunter, umbrechend). Bestätigung nur am Gerät möglich.

### F-05 – Kein Maximum bei Längenfeldern; Anzeige uneinheitlich (Priorität 4) – Schweregrad: **niedrig**
- `99999999999999999999` wird als Länge übernommen (bestehendes Verhalten, bewusst keine neue Fertigungsgrenze). Außerdem zeigt das Feld `12.5` (Punkt), die Hinweise nutzen `12,5` (Komma).
- Vorschlag: nur mit deiner Freigabe eine Plausibilitätsgrenze (Warnung, keine Sperre) und einheitliche Dezimaldarstellung.

### F-06 – Sicherheitskopie nur ein Platz, im selben Speicher (Priorität 2) – Schweregrad: **niedrig (Designgrenze)**
- Mehrere kritische Aktionen nacheinander (Löschen → Hinzufügen → Ersetzen) überschreiben jeweils die einzige Kopie; sie ersetzt keine Datei-Sicherung. In der Oberfläche steht der Zeitpunkt der Kopie, aber nicht, dass ältere Stände weg sind.
- Vorschlag: Hinweistext im Sicherungsdialog; regelmäßige Dateisicherung als Gewohnheit (bereits Anzeige „Letzte Sicherungsdatei“).

## 12. Offene Risiken (alle nur am Gerät klärbar)

1. Share-Dialog auf Android: `markExported()` wird nach `Share.share` gesetzt; bricht der Benutzer den Dialog ab, könnte „Letzte Sicherungsdatei“ trotzdem aktualisiert werden (Code-Befund, am Gerät nicht geprüft).
2. localStorage-Größe des WebView unbekannt; große Projekte könnten früher als im Browser an die Grenze stoßen.
3. Verhalten bei hartem Abbruch während des Schreibens (WebView-Persistierung).
4. Datei-Import über den Android-Dateiauswähler (Typfilter `.json`/`application/json`) ungeprüft.
5. Schmale Anzeige: Kopfleiste und Banner (F-04); Tastatur könnte Eingabefeld/Hinweis verdecken.
6. Unverändert offen: sechs Fertigungsfragen, zwei D1-Befunde (Behälter ohne Pos.-Nr.; Kantung ohne Elternteil), Isometrie-C-Export, vollständige visuelle PDF-Prüfung.

## 13. Empfehlungen für die nächsten Schritte

1. Freigabe der Hosts (Android-SDK, Gradle, Maven) **oder** Bau der Debug-APK auf deinem PC (Anleitung liegt bei) – danach Gerätetests nach `D2-QA-GERAETETEST_ANLEITUNG.md`.
2. F-01 und F-02 zuerst beheben (kleine, klar umrissene Änderungen), danach F-03; F-04 mit Gerätetest zusammen.
3. Ein kleiner Korrektur-Schritt „D2-Fix“ mit deiner ausdrücklichen Freigabe, dann erneute Tests; erst danach D3.

## 14. Git-Abschluss

- Keine Änderung an bestehenden Commits oder Tags; kein Push, kein Merge, kein Standard-Branch, keine Versionserhöhung, keine APK.
- Nur Dokumentation geändert: `D2-QA-BERICHT.md`, `D2-QA-GERAETETEST_ANLEITUNG.md` (separater lokaler Doku-Commit).
- **D2-QA ist keine Freigabe für D3. D3 bleibt gesperrt.**
