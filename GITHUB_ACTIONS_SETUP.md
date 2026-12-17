# IsoLab – GitHub Actions: Einrichtung und Android-Build

Stand 17.12.2026 · lokal vorbereitet auf Branch `phase-d` · **nichts gepusht, kein echter Actions-Lauf**

## Wichtig vorab (ehrlich)
- **Ein echter GitHub-Actions-Lauf wurde NICHT ausgeführt** (kein Push erlaubt, Repository auf GitHub leer). Der Workflow ist **ungetestet auf GitHub**. Lokal geprüft: YAML-Syntax, `actionlint` 1.7.12 (ohne Befund; Gegenprobe mit absichtlich fehlerhafter Datei schlägt an), alle `steps.<id>`-Referenzen, Pinning der Actions, sowie die Schritte `npm ci` / `npm test` / `npm run test:ui` / `npm run build` / `npx cap sync android` (Ergebnis: 768 Tests, 766 bestanden, 0 Fehler, 2 todo; UI 6/6).
- **Der Gradle-/Android-Schritt konnte lokal nicht ausgeführt werden** (kein SDK, Netz gesperrt). Es kann sein, dass der erste Lauf auf GitHub kleine Anpassungen braucht (z. B. SDK-Pfad/Build-Tools). Das Actions-Log zeigt dann die genaue Ursache.
- Git-Stand: Branch `phase-d`, Tags `v144-referenz`, `d2-ausgangspunkt`, `d2qa-ausgangspunkt` unverändert, Bundle erhalten, Remote `origin` = `https://github.com/adamsrobin7258-pixel/IsoLab.git`, keine Versionserhöhung. Anwendungscode unverändert.

## 1. Erstellte Dateien
| Datei | Zweck |
|---|---|
| `.github/workflows/android-build.yml` | Tests, Web-Build, Debug-APK, Artefakt-Upload |
| `.github/CODEOWNERS` | Änderungen an `.github/` und `android/` gehören dem Eigentümer (wirkt nur mit Branch-Schutzregel „Require review from Code Owners“) |
| `GITHUB_ACTIONS_SETUP.md` | dieser Bericht |

## 2. Verwendete Versionen (aus den Projektdateien abgeleitet)
| Komponente | Version | Quelle |
|---|---|---|
| Runner | `ubuntu-24.04` (fest, nicht „latest“) | Workflow |
| Java | **21** (Temurin) | `android/app/capacitor.build.gradle` (Capacitor 7: `VERSION_21`) |
| Gradle | **8.11.1** über den Wrapper (`./gradlew`) | `android/gradle/wrapper/gradle-wrapper.properties` |
| Android Gradle Plugin | 8.7.2 | `android/build.gradle` |
| compileSdk / targetSdk / minSdk | 35 / 35 / 23 | `android/variables.gradle` |
| SDK-Plattform / Build-Tools | `platforms;android-35` / `build-tools;34.0.0` (Standard von AGP 8.7.2; Annahme, nicht verifiziert) | Workflow |
| Node | 22 (lokal getestet mit 22.23.5) | Workflow |
| Python (UI-Tests) | 3.13, Playwright ≥ 1.40 (`tests/ui/requirements.txt`) + Chromium | Workflow |
| App | `app.isolab.mobile` (zuvor `app.isolab.private` – wegen des Java-Schlüsselworts `private` vom Android-Build abgelehnt), versionCode 1, versionName 1.0 (unverändert) | `android/app/build.gradle` |

Verwendete fremde Actions (ausschließlich offizielle `actions/*`, auf Commit-SHA festgelegt; SHAs am 17.12.2026 per `git ls-remote` aus den Tags aufgelöst):
`checkout` v4 `11d5960a…7262`, `setup-node` v4 `49933ea5…0820`, `setup-java` v4 `cf277c60…6f3`, `setup-python` v5 `a26af69b…5065`, `upload-artifact` v4 `ea165f8d…6fa7`. Hinweis: Das sind die zum Abfragezeitpunkt aktuellen Stände der Major-Tags; ich habe sie nicht inhaltlich geprüft.

## 3. Build-Ablauf
1. Checkout (ohne gespeicherte Zugangsdaten) → Node, Java, Python einrichten (npm- und Gradle-Cache)
2. `npm ci`
3. **Node-Tests** `npm test`
4. Playwright/Chromium installieren → **UI-Tests** `npm run test:ui`
5. **Web-Build** `npm run build` (Prüfung `dist/index.html` vorhanden)
6. `npx cap sync android`
7. Android-SDK: Lizenzen akzeptieren, Plattform 35 + Build-Tools installieren (vorinstalliertes SDK des Runners)
8. **Android-Build** `./gradlew assembleDebug` im Ordner `android`
9. APK umbenennen, SHA-256 berechnen, als Artefakt hochladen
10. Zusammenfassung (immer): Tabelle Node-Tests / UI-Tests / Web-Build / Android-Build / APK-Artefakt mit „bestanden / FEHLGESCHLAGEN / nicht ausgeführt“
11. Bei Fehlern: Testausgaben (UI-Screenshots, Gradle-Reports) als zweites Artefakt (14 Tage)

Schlägt ein Schritt fehl, werden alle folgenden übersprungen: **bei fehlgeschlagenen Tests entsteht keine APK und der Lauf ist rot.** Fehlermeldungen stehen vollständig im Log (Gradle mit `--stacktrace`). Keine Release-Signierung, keine Schlüssel, keine Secrets.

Auslöser: manuell (`workflow_dispatch`), Push auf `phase-d`, Pull Requests gegen `phase-d`. Rechte: nur `contents: read`.
Artefaktname: `IsoLab-debug-apk-build<Laufnummer>-<Commit7>`; Datei `IsoLab-debug-build<Laufnummer>-<Commit7>.apk` + `.sha256`; Aufbewahrung **30 Tage**.
APK-Pfad im Projekt: `android/app/build/outputs/apk/debug/app-debug.apk`.

## 4. Voraussetzungen auf GitHub (noch nicht erfüllt)
1. Das Repository ist **leer**. Die Historie muss von dir veröffentlicht werden (Schritt unten). Es darf keine neue, unabhängige Historie hochgeladen werden.
2. **Standard-Branch:** GitHub zeigt „Run workflow“ nur, wenn die Workflow-Datei auf dem **Standard-Branch** liegt. Im leeren Repository wird der erste gepushte Branch zum Standard-Branch. Variante A: `phase-d` als ersten Branch pushen (er wird Standard, Knopf funktioniert sofort). Variante B: später einen anderen Standard-Branch festlegen. Das ist deine Entscheidung; ich habe nichts angelegt.
3. Actions müssen im Repository aktiviert sein (Settings → Actions → General → „Allow actions“; empfohlen: nur GitHub-eigene Actions erlauben).
4. Empfohlen: Workflow-Berechtigung des `GITHUB_TOKEN` auf „Read repository contents“ (Settings → Actions → General → Workflow permissions) und Branch-Schutz mit Code-Owner-Prüfung.
5. Der Push von `.github/workflows/*` erfordert bei Token-/App-Zugang das Recht „workflow“ bzw. „Workflows“; dein eigener Account hat es.

Vorgeschlagene Veröffentlichung (**nicht ausgeführt, nur nach deiner ausdrücklichen Freigabe**):
```
git push origin phase-d v144-referenz d2-ausgangspunkt d2qa-ausgangspunkt
```
Das lädt die vorhandenen Commits und Tags hoch (kein Force). Vorher `git log --oneline origin/phase-d` ist nicht nötig, da das Repository leer ist; ein erneuter Blick auf `git ls-remote origin` direkt vor dem Push schützt davor, etwas zu überschreiben.

## 5. Benötigte GitHub-Berechtigungen
- **Für den Workflow:** nur `contents: read` (bereits so gesetzt). Keine Secrets, keine Schreibrechte, kein `id-token`.
- **Für dich:** Schreibzugriff zum Pushen; Admin nur für Actions-/Branch-Einstellungen.
- **Für Claude (siehe 6):** nur Lesezugriff auf Actions-Läufe, falls gewünscht.

## 6. Claude und GitHub Actions (Recherche, Stand Dokumentation 17.12.2026)
- Die offizielle Claude-Code-Action kann Ergebnisse von Actions-Läufen (Läufe, Job-Logs, Testergebnisse) lesen, wenn im Workflow die zusätzliche Berechtigung `actions: read` gesetzt ist (Dokumentation der Action).
- Die **Claude GitHub App** wird mit Rechten für Contents, Issues und Pull Requests jeweils **lesen und schreiben** installiert; ein GitHub-App-Rechtesatz gilt für alle Claude-Funktionen gemeinsam. Ein berichteter Fall (GitHub-Issue 1289 im Action-Repository) deutet darauf hin, dass die `permissions:`-Angabe im Workflow die Rechte der App-Anmeldedaten nicht einschränkt. Das ist eine Meldung aus der Community, ich habe es nicht selbst geprüft. Konsequenz: Wer keine automatischen Änderungen will, sollte in den GitHub-App-Einstellungen für das Repository Contents auf „Read-only“ setzen und Branch-Schutz verwenden.
- **Ich habe bewusst keinen Claude-Workflow angelegt, keine App installiert und keine Rechte vergeben.** Für reine Fehleranalyse reicht ein Lesezugang: In dieser Umgebung kann Claude nach einer Freigabe das Repository anhängen und Läufe/Logs lesen (`gh run list`, `gh run view --log-failed`) und Ursachen sowie Korrekturvorschläge als Text liefern, ohne zu pushen.
- Empfehlung: Fertigungs- und Geometriecode bleibt außerhalb jeder automatischen Änderung; Änderungen nur lokal vorgeschlagen und von dir freigegeben.

## 7. Manueller Start
Nach der Veröffentlichung: GitHub → Repository → **Actions** → links „Android Debug Build“ → **Run workflow** → Branch `phase-d` wählen → grüner Knopf. Alternativ startet jeder Push auf `phase-d` den Lauf.

## 8. APK herunterladen
Actions → den Lauf öffnen → unten im Bereich **Artifacts** `IsoLab-debug-apk-build…` anklicken (ZIP, enthält `.apk` und `.sha256`). Entpacken, APK aufs Handy kopieren und installieren (Debug-APK, „Installation aus unbekannter Quelle“ erlauben). Zur Kontrolle SHA-256 mit der `.sha256`-Datei vergleichen. Die Zusammenfassung oben im Lauf zeigt, ob Tests und Build bestanden haben.

## 9. Offene Schritte
1. Deine Entscheidung zum Standard-Branch und die Freigabe für `git push` (siehe 4).
2. Ersten Lauf ausführen, Ergebnis prüfen; bei Android-Fehlern Log an mich (oder Lesezugang), ich analysiere ohne Änderungen.
3. Erst danach: Gerätetests nach `D2-QA-GERAETETEST_ANLEITUNG.md`.
4. Unverändert gesperrt: D3, Korrekturen F-01 bis F-06 (warten auf deine Freigabe).
