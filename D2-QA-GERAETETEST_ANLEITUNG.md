# IsoLab – Gerätetest-Anleitung (D2-QA)

Ich konnte keine APK bauen und keinen Test auf einem Android-Gerät durchführen. Diese Anleitung ist dafür gedacht, dass du die Prüfungen selbst machst. Nutze ein **Testprojekt**, keine echten Projekte. Notiere bei jedem Punkt: bestanden / nicht bestanden / was passiert ist (Foto oder Screenshot hilft).

## A. APK bauen (einmalig, am PC)
1. Android Studio installieren (enthält SDK und Java). Node.js (LTS) installieren.
2. `isolab-projekt.zip` entpacken. Im Ordner ein Terminal öffnen und ausführen: `npm ci`, dann `npm run build`, dann `npx cap sync android`.
3. In Android Studio den Ordner `android` öffnen, warten bis die Synchronisation fertig ist.
4. Menü **Build → Build Bundle(s) / APK(s) → Build APK(s)** (Debug). Die Datei liegt danach unter `android/app/build/outputs/apk/debug/app-debug.apk`.
5. Handy: **Einstellungen → Entwickleroptionen → USB-Debugging** an, oder die APK per Kabel/Cloud kopieren und installieren („Installation aus unbekannter Quelle“ erlauben).
Hinweis: Nichts an Version oder Einstellungen ändern.

Ohne APK (nur Teiltest): `IsoLab_Vorschau.html` im Handy-Chrome öffnen. Das prüft Touch/Anzeige, **ersetzt aber nicht den Test in der App** (anderer Speicher, andere Dateiausgabe).

## B. Tests (jeweils mit dem Testprojekt)
**B1 Speichern und Neustart.** Projekt „QA Test“ mit 2 Isometrien und ein paar Teilen anlegen. App über die Übersichtstaste schließen und aus der App-Liste **wegwischen** (erzwungen beenden), neu starten. Erwartet: alles vorhanden, Maße gleich.
**B2 Absturz beim Schreiben.** Länge ändern und sofort nach Enter die App wegwischen. Neu starten. Erwartet: entweder neuer oder alter Wert, nie ein leeres/kaputtes Projekt.
**B3 Sicherungsdatei.** Projekte → **Sicherung** → „Alle Projekte als Datei sichern“. Im Teilen-Fenster in „Dateien/Drive/E-Mail“ speichern. Erwartet: Datei `IsoLab_Sicherung_JJJJMMTT_HHMM.json` vorhanden (Größe merken). Wichtig: Auch den Fall **Teilen-Fenster abbrechen** probieren und prüfen, ob unter „Letzte Sicherungsdatei“ trotzdem eine neue Zeit steht (wäre ein Fehler).
**B4 Wiederherstellen.** ACHTUNG: „Alles ersetzen“ ersetzt alle Projekte der App – nur auf einem Testgerät oder nachdem du deine echten Projekte als Datei gesichert hast. Dateien `D2-QA-Testdateien.zip` auf das Handy kopieren und entpacken. Sicherung → „Sicherung aus Datei wiederherstellen“ und nacheinander wählen:
 - `f_ok_sicherung.json` → Dialog mit Zählung; erst „Zu vorhandenen hinzufügen“ prüfen, dann „Alles ersetzen“.
 - danach „Vorherigen Stand wiederherstellen“.
 - `f_sum.json` (falsche Prüfsumme), `f_edit.json` (Maß verändert), `f_future.json` (neuere Version), `f_junk.json` (kein JSON), `f_trunc.json` (abgeschnitten): jeweils Erwartung „Nicht geladen: …“, vorhandene Daten unverändert.
**B5 Speicher voll.** Schwer nachzustellen: Handy-Speicher fast voll machen (große Dateien kopieren), dann Maße ändern. Erwartet: rotes Banner „Speichern fehlgeschlagen …“, „Als Datei sichern“ funktioniert. Danach Platz schaffen, erneut ändern: Banner verschwindet. Banner **lesbar?** Ist „Ausblenden“ komplett sichtbar? (bekannter Verdacht F-04)
**B6 Löschen mit Sicherheitskopie.** Testprojekt löschen („Löschen“ → „Wirklich löschen?“), dann Sicherung → „Vorherigen Stand wiederherstellen“. Erwartet: Projekt kommt zurück.
**B7 Zahleneingaben.** Länge eines Bauteils: `12`, `12,5`, `12.5`, `12abc`, `1e3`, `1.200,5`, `1.250`, `0`, `-5`, leer. Erwartet: ungültige werden abgelehnt mit Meldung. Bei `1.250` notieren, was passiert (bekannter Verdacht F-02: wird 1,25).
**B8 Löschen von Bauteilen.** Teil mit Folgeteilen löschen: Dialog mit Position, Folgeteilen, „Abbrechen“ / „Endgültig löschen“; Abbrechen ändert nichts; Rückgängig stellt wieder her.
**B9 Enddeckel-Ausschnitt.** Enddeckel mit Ausschnitt, Gerade anschließen, Ausschnitt mit ✕ löschen. Notieren: Rückfrage? Fehlermeldung in der Prüfliste? (bekannter Befund F-03)
**B10 Bedienung.** Auf dem Handy: Dialoge (Sicherung, Wiederherstellen, Löschen) ganz sichtbar? Buttons mit dem Finger gut treffbar? Tastatur verdeckt das Eingabefeld oder den Hinweis? Scrollen in Dialogen möglich? Dateiauswahl öffnet sich?

## C. Rückmeldung
Schick mir pro Punkt B1–B10 „bestanden/nicht bestanden“ plus Gerätemodell, Android-Version, und bei Fehlern ein Foto oder eine kurze Beschreibung.
