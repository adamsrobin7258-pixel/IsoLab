# IsoLab – offene Punkte (Stand v144, 17.12.2026)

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
10. **App-Tests liegen außerhalb des Projekts** (Playwright-/Node-Skripte t158, t201, t206, t302, h5/h7/h21 in /tmp): in `tests/` übernehmen.

## Phasenstand
A, B, C abgeschlossen (C: 723 Tests grün). Phase D gesperrt bis zur ausdrücklichen Freigabe. E, F offen.
