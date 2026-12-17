# IsoLab – offene Punkte (Stand v144 + D0/D1/D2, 17.12.2026)

Als erledigt ist nur markiert, was umgesetzt UND getestet ist (jeweils mit der genannten Einschränkung). Alles andere ist offen. Weitere Punkte erst nach ausdrücklicher Rückmeldung des Anwenders als erledigt markieren.

## Fachlich
1. **Sechs Fertigungsfragen aus Phase A** (offen, keine Grenzwerte eingeführt): max./min. Maße; Winkel, ab dem ein Übergang Fehler statt Warnung ist (derzeit Warnung > 60°); Mindestabstand Stutzen zu Kante/Naht; zulässige Bogenradien/Segmentzahlen; Blech-/Tafelgröße; ob Phase D gewohnte Abläufe ändern darf.
2. **Isometrie C**: kurzer Stutzen, Zeichenreihenfolge (nicht reproduziert).
3. **Projekt-Export zu Isometrie C fehlt** (Voraussetzung für die Untersuchung).

## Technisch
4. ~~**Speicherung bei vollem Speicher**: `_save` schluckt Fehler~~ **ERLEDIGT in D2.1** (`src/storage.js`: Rückprüfung jedes Schreibvorgangs, Fehlerarten unterschieden, dauerhafter Hinweis, alter Stand bleibt). Getestet nur in der Arbeitsumgebung (Node-Simulator + Browser-Vorschau mit simuliertem „Speicher voll“), nicht auf dem Gerät.
5. ~~**Sichtbare Fehlermeldung bei Speicherproblemen**~~ **ERLEDIGT in D2.1** (roter Hinweis unten, Marke „Nicht gespeichert“, „Als Datei sichern“). Einschränkung wie 4.
6. ~~**Datensicherung und Wiederherstellung**~~ **ERLEDIGT in D2.2** (Sicherungsdatei mit SHA-256, validierter Import, Rückfrage, genau eine Sicherheitskopie). Einschränkung wie 4; Dateiauswahl und Teilen-Dialog auf Android (Capacitor) ungeprüft, siehe 8.
7. ~~**Datenmigration**~~ **ERLEDIGT in D2.3** (Schema 1, reine wiederholbare Schritte, Kopie vor Migration, Schreibsperre bei neuerer Version/Beschädigung). Einschränkung wie 4. Bisher gibt es genau einen Schritt (0→1, „gesendet“→„bestellt“); echte Feldumbauten gab es nicht und wurden nicht erfunden.
8. **APK-Bau und Gerätetests**: APK nie gebaut (kein Android-SDK); alles bisher nur in Node-Tests und Browser-Vorschau. Besonders ungeprüft: Speichergrenze des Android-WebView (localStorage), Export über Capacitor-Filesystem/Share, Dateiauswahl beim Import, Rückfragen/Meldungen per Touch.
9. **Vollständige visuelle PDF-Prüfung** aller Seiten (bisher nur einzelne Seiten angesehen).
10. ~~App-Tests liegen außerhalb des Projekts~~ **ERLEDIGT in D1**: t158, t201, t206, t302 (`tests/ui/`, `npm run test:ui`) und h5, h7, h21 (`tests/integration/`, in `npm test`) übernommen. Einschränkung: die UI-Skripte bewerten nur Seitenfehler und einzelne Ausgabezeilen, keine Bildinhalte.

## Neu aus D0/D1
11. **Remote**: Das GitHub-Repository `adamsrobin7258-pixel/IsoLab` ist leer. Die Historie (Branch `phase-d`, Tag `v144-referenz`) liegt nur **lokal** in der Arbeitsumgebung. Es wurde nichts gepusht (keine Freigabe). Solange nicht gepusht ist, existiert die Sicherung nur hier und in `isolab-v144-referenz.zip`.
12. **Standard-Branch** existiert im Remote noch nicht; die Entscheidung, wie er entsteht (z. B. erster Push von `phase-d` oder separat), liegt beim Anwender.
13. **Befund (nicht behoben)**: Behälter (Pos z. B. 14 in Test_Bestellung_3 / A) erhält in der 2D-Zeichnung/PDF-Hauptzeichnung **keine Positionsnummer** (Teileliste, Stückliste, Einzelblatt haben sie). Ob Absicht, ist unklar. Test als `todo` in `tests/consistency.test.mjs`.
14. **Befund (nicht behoben)**: Eine **Kantung ohne Elternteil** (z. B. als erstes Teil) hat weder Position noch Zeile in Teileliste/Stückliste. Test als `todo`.
15. Die App-Tests (UI) liefen nur in dieser Arbeitsumgebung (Chromium headless, Python 3.13, Playwright 1.63.0); auf dem Android-Gerät nicht.

## Neu aus D2 (verbleibende Risiken, nichts davon behoben)
16. **Speichergrenze unbekannt**: localStorage ist begrenzt (Größe je Gerät/WebView verschieden, nicht gemessen). Die Sicherheitskopie belegt höchstens einen weiteren Datensatz (getestet: Gesamtbelegung < 2,3 × Bestand). Bei sehr großen Beständen können Migration oder „Alles ersetzen“ am fehlenden Platz scheitern; das ist gewollt (dann bleibt alles unverändert, Schreibsperre bzw. Fehlermeldung), aber für den Anwender lästig. Abhilfe wäre IndexedDB/Dateispeicher – nicht umgesetzt.
17. **Arbeit im Speicher ist nur so sicher wie die offene App**: Bei Speicherfehler bleiben die Änderungen nur im Arbeitsspeicher. Wird die App dann beendet, sind sie weg. Der Hinweis warnt und bietet „Als Datei sichern“ an; verhindern lässt es sich ohne anderen Speicher nicht.
18. **Zahleneingabe strenger**: „12abc“, „1e3“, „1.200,5“ werden jetzt abgelehnt (früher still 12 / 1000 / 1,2). Bewusst. Nicht erkannt bleibt der mehrdeutige Tausenderpunkt ohne Komma („1.250“ gilt als 1,25).
19. **Meldung „begrenzt“** entsteht aus dem Vergleich Eingabe ↔ tatsächlich gültiger Wert (keine zweite Grenzenliste). Felder, die einen Wert im Hintergrund umrechnen (z. B. Anzeige in ganzen mm), melden „gerundet“. Nicht jedes Feld wurde einzeln im Browser geprüft (geprüft: Länge, Hosenast-Winkel; Unit-Tests für Parser und Texte).
20. **Löschen ohne Rückfrage bleibt**, wo es bisher schon eine eigene Bestätigung gibt (Projekt, Bestellung, Blatt: Zweiklick) und bei Teilen ohne Folgewirkung außerhalb von D2.5: Ausschnitt im Enddeckel (✕ in „Lage auf der Endfläche“), Schnitt/Ausschnitt-Zeile, weitere Nahtlage. Ob das Löschen eines Ausschnitts angeschlossene Teile verwaist, wurde nicht untersucht.
21. **Import von Isometrien in eine leere Bestellung** (nur leere Blätter) fragt nicht nach, da nichts überschrieben wird.
22. Defekte Rohdaten und Sicherheitskopie belegen je einen eigenen Platz im Speicher (`isolab.proj.v1.defekt`, `.bak`); es gibt keine Oberfläche zum gezielten Löschen (werden bei der nächsten passenden Sicherung überschrieben).
23. Die Hinweise (Banner, Eingabe-Meldung, Rückfragen) wurden nur in der Desktop-Vorschau (Chromium, 1100–1300 px) angesehen, nicht in Handy-Breite/Touch.

## Phasenstand
A, B, C abgeschlossen. D0 (Git lokal, Referenz-Tag), D1 (Testbasis) und D2 (D2.1–D2.5) umgesetzt. **D3 und folgende bleiben gesperrt.** E, F offen. Teststand siehe Abschlussbericht D2.
