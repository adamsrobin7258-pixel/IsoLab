# IsoLab – offene Punkte (Stand v144 + D0/D1, 17.12.2026)

Nichts hiervon ist erledigt. Erst nach ausdrücklicher Rückmeldung des Anwenders als erledigt markieren.

## Fachlich
1. **Sechs Fertigungsfragen aus Phase A** (offen, keine Grenzwerte eingeführt): max./min. Maße; Winkel, ab dem ein Übergang Fehler statt Warnung ist (derzeit Warnung > 60°); Mindestabstand Stutzen zu Kante/Naht; zulässige Bogenradien/Segmentzahlen; Blech-/Tafelgröße; ob Phase D gewohnte Abläufe ändern darf.
2. **Isometrie C**: kurzer Stutzen, Zeichenreihenfolge (nicht reproduziert).
3. **Projekt-Export zu Isometrie C fehlt** (Voraussetzung für die Untersuchung).

## Technisch
4. **Speicherung bei vollem Speicher**: `_save` in Home.jsx und IsoMode.jsx schluckt Fehler stillschweigend (`catch { /* voll */ }`).
5. **Sichtbare Fehlermeldung bei Speicherproblemen** (siehe 4).
6. **Datensicherung und Wiederherstellung** (automatische Sicherungskopie, Export/Import-Pfad prüfen).
7. **Datenmigration** (Schemaversion, nachvollziehbare Migration; bisher nur ad-hoc-Umwandlungen in Home.jsx `load`).
8. **APK-Bau und Gerätetests**: APK nie gebaut (kein Android-SDK); alles bisher nur in Node-Tests und Browser-Vorschau.
9. **Vollständige visuelle PDF-Prüfung** aller Seiten (bisher nur einzelne Seiten angesehen).
10. ~~App-Tests liegen außerhalb des Projekts~~ **ERLEDIGT in D1**: t158, t201, t206, t302 (`tests/ui/`, `npm run test:ui`) und h5, h7, h21 (`tests/integration/`, in `npm test`) übernommen. Einschränkung: die UI-Skripte bewerten nur Seitenfehler und einzelne Ausgabezeilen, keine Bildinhalte.

## Neu aus D0/D1
11. **Remote**: Das GitHub-Repository `adamsrobin7258-pixel/IsoLab` ist leer. Die Historie (Branch `phase-d`, Tag `v144-referenz`) liegt nur **lokal** in der Arbeitsumgebung. Es wurde nichts gepusht (keine Freigabe). Solange nicht gepusht ist, existiert die Sicherung nur hier und in `isolab-v144-referenz.zip`.
12. **Standard-Branch** existiert im Remote noch nicht; die Entscheidung, wie er entsteht (z. B. erster Push von `phase-d` oder separat), liegt beim Anwender.
13. **Befund (nicht behoben)**: Behälter (Pos z. B. 14 in Test_Bestellung_3 / A) erhält in der 2D-Zeichnung/PDF-Hauptzeichnung **keine Positionsnummer** (Teileliste, Stückliste, Einzelblatt haben sie). Ob Absicht, ist unklar. Test als `todo` in `tests/consistency.test.mjs`.
14. **Befund (nicht behoben)**: Eine **Kantung ohne Elternteil** (z. B. als erstes Teil) hat weder Position noch Zeile in Teileliste/Stückliste. Test als `todo`.
15. Die App-Tests (UI) liefen nur in dieser Arbeitsumgebung (Chromium headless, Python 3.13, Playwright 1.63.0); auf dem Android-Gerät nicht.

## Phasenstand
A, B, C abgeschlossen. D0 (Git lokal, Referenz-Tag) und D1 (Testbasis) umgesetzt: 732 Tests (730 bestanden, 2 todo = Befunde 13/14, 0 fehlgeschlagen). **D2 und folgende bleiben gesperrt.** E, F offen.
