# IsoLab – Phase D2.6: Android-Vollbild und Werkzeugleisten

Stand 17.12.2026 · lokal vorbereitet auf `phase-d` (wird als `claude/isolab-phase-d` veröffentlicht) · **nicht gepusht**, **kein Android-Build dieser Änderung** (läuft erst nach deiner Freigabe über GitHub Actions) · Version unverändert.

## Wichtig vorab (ehrlich)
- Die Statusleisten-/Navigationsleisten-Änderungen sind **nativer Android-Code** (`MainActivity.java`, `capacitor.config.json`). Ich habe hier **kein Android-SDK und keinen Emulator**; der Java-Code wurde nur auf Syntax geprüft (Klassen von Android fehlen lokal). Ob er baut, zeigt erst GitHub Actions; ob er auf deinem Handy wirkt, zeigt nur ein Test auf dem Gerät. Gestensteuerung und Drei-Tasten-Navigation **NICHT AUF ECHTEM GERÄT GETESTET** (im Browser gibt es keine Android-Systemleisten).
- Im Browser (Chromium, Touch-Emulation) geprüft: Werkzeugleiste, Touch-Scrollen, Zeichenfläche, Hoch-/Querformat, Dialoge.

## 1. Ursachen (aus Code und Messung)
1. **Obere Schaltflächen hinter der Statusleiste und untere Leiste teilweise verdeckt:** Die App hat `targetSdk 35`. Ab Android 15 zeichnen Apps verpflichtend unter den Systemleisten (Edge-to-Edge). In Capacitor 7.6.11 steht `adjustMarginsForEdgeToEdge` standardmäßig auf `disable`, die WebView bekommt also keinen Abstand zu Statusleiste/Navigationsleiste. Die App-CSS verlässt sich nur für unten auf `env(safe-area-inset-bottom)` und hat oben keinen Abstand; das Verhalten dieser Werte in der Android-WebView ist nicht verlässlich. Im Browser sind beide Bereiche unauffällig (Leiste lag dort vollständig im Bild), das Problem entsteht also am System, nicht im Layout.
2. **Untere Leiste nicht scrollbar:** Jedes Werkzeug-Feld trug `touch-action: none` (für das Ziehen ins Bild). Damit beansprucht der Browser keine Wischgeste, die auf einem Werkzeug beginnt; die Leiste ließ sich nur über die schmalen Lücken scrollen. **Nachgewiesen:** Im Stand vor der Änderung scrollt ein Wisch auf einem Werkzeug die Leiste nicht (Test fehlgeschlagen), danach schon.
3. **Zeichenfläche zu klein:** Kopfleiste (57 px) + Blattleiste (57 px) + Werkzeugleiste (88 px) waren hoch; im Hochformat war die Zeichenfläche auf 46 % der Restfläche festgelegt, im Querformat bis 820 px Breite ebenfalls als Spalte (740 × 360: Zeichenfläche nur 740 × 72 px).

## 2. Umgesetzt
- `capacitor.config.json`: `android.adjustMarginsForEdgeToEdge: "force"` → WebView wird vor Navigationsleiste und Display-Aussparung eingerückt (Gesten- und Drei-Tasten-Navigation).
- `MainActivity.java`: Statusleiste ausblenden (Wischen vom oberen Rand zeigt sie kurz), Wiederherstellung bei Start, `onResume` und `onWindowFocusChanged` (nach Dialogen, Dateiauswahl, Teilen-Fenster, Rückkehr aus anderen Apps), Inhalt bis in die Aussparung (`SHORT_EDGES`), dunkler Fensterhintergrund, helle Symbole in der Navigationsleiste. Keine neuen Berechtigungen, kein neues Plugin.
- `IsoMode.jsx`: `touch-action: none` an den Werkzeugen entfernt; ein Abbruch durch Scrollen (`pointercancel`) fügt kein Bauteil an. Antippen und Ziehen ins Bild funktionieren unverändert.
- `styles.css`: Werkzeugleiste mit `pan-x` und ohne Scrollbalken auf Touch-Geräten, Werkzeuge etwas schmaler (angeschnittenes nächstes Werkzeug zeigt, dass es weitergeht), kompaktere Kopf-/Blatt-/Werkzeugleiste, Zeichenfläche im Hochformat 56 %, Querformat (Höhe ≤ 520 px) mit Zeichnung neben dem Bedienfeld und flachen Leisten, Ansichts-Schaltflächen bei kleinen Anzeigen in einer Reihe, Dialoghöhen mit `dvh`.
- Keine Änderung an Geometrie, Berechnung, Zeichnung, Fertigungslogik, Speicherung, Referenzdaten, Tags, Versionsnummer.

## 3. Messung (Chromium-Emulation, Zeichenfläche in Prozent der Anzeige, vorher → nachher)
| Anzeige | vorher | nachher |
|---|---|---|
| 320 × 568 hoch | 168 px hoch, 30 % | 216 px hoch, 38 % |
| 360 × 740 hoch | 247 px, 33 % | 312 px, 42 % |
| 412 × 915 hoch | 328 px, 36 % | 410 px, 45 % |
| 740 × 360 quer | 72 px, 20 % | 229 px, 37 % |
| 892 × 412 quer | 210 px, 29 % | 281 px, 42 % |
| 800 × 1280 Tablet | 496 px, 39 % | 615 px, 48 % |

Leistenhöhen: Kopf 57 → 53 px (quer 43), Blätter 57 → 53 (quer 39), Werkzeugleiste 88 → 76 (quer 49).

## 4. Testergebnisse
- `npm test`: 768 Tests, 766 bestanden, 0 Fehler, 2 todo (unverändert).
- `npm run test:ui`: **7 von 7** (neu: `d2_6_leisten.py`, 40 Prüfungen: sechs Anzeigegrößen inkl. Querformat und Tablet, alle Werkzeuge nach Scrollen erreichbar, Touch-Wisch scrollt, Wisch fügt nichts an, Antippen fügt an, Ziehen in die Zeichnung fügt an, Dialog-Rückkehr, 3D-Fläche passt sich beim Drehen an, Ansichts-Schaltflächen innerhalb der Zeichenfläche, keine Seitenfehler).
- Web-Build, Single-Build, `cap sync android`, `actionlint`: bestanden.
- **Android-Build über GitHub Actions: NICHT AUSGEFÜHRT** (wartet auf Push-Freigabe).
- **Neue Debug-APK: noch nicht erzeugt.**
- Geräte-/Systemverhalten (Statusleiste weg, Abstände, Gesten- und 3-Tasten-Navigation, Hoch-/Querformat auf dem Handy): **NICHT AUF ECHTEM GERÄT GETESTET**.

## 5. Bekannte Einschränkungen / Risiken
- Native Änderung ist unkompiliert; schlägt der Build fehl, steht die Ursache im Actions-Log.
- Auf älteren Android-Versionen (< 15) bestimmt `force` die Ränder ebenfalls; Verhalten dort ungeprüft.
- Die Statusleiste erscheint kurz, wenn man vom oberen Rand wischt (Systemverhalten, gewollt).
- Bildschirmtastatur: nicht untersucht (die Ränder berücksichtigen nur Systemleisten, nicht die Tastatur).
- Die obere Kopfleiste ist weiterhin horizontal scrollbar (Schaltflächen rechts außerhalb des Bildes, bei 360 px „Bestelldaten“ usw.); ob das auf dem Gerät ausreicht, ist offen.
- Das angeschnittene nächste Werkzeug ist der einzige Hinweis auf weitere Werkzeuge (kein Verlauf/Pfeil).
