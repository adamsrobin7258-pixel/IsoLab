# IsoLab

Privater Editor für Isometrien, 2D-Zeichnungen und 3D-Geometrien (Rohrleitungen, Behälter, Kanäle) mit Raster und Snap.
Eigenentwicklung auf Basis von React, three.js und Capacitor. Alle Daten bleiben lokal auf dem Gerät.

## Funktionen
- Raster mit Snap (10–1000 mm), Arbeitsebenen XY/XZ/YZ mit Höhen-Offset, Fang auf Endpunkte
- Ansichten: 3D, Isometrie, Draufsicht, Vorderansicht, Seitenansicht
- Zeichnen: Rohrstrang (automatische Bögen, Radius = Faktor × Ø), Linie, Maßlinie; Koordinateneingabe `x,y,z` oder `@dx,dy,dz`
- Vorgefertigte Bauteile: T-Stück, Reduzierung, Flansch, Zylinder, Behälter (Klöpperboden), Kanal/Quader; DN-Tabelle DN15–DN500
- Baugruppen-Baum (Baugruppe > Unterbaugruppe > Elemente), Ein-/Ausblenden, Verschieben zwischen Gruppen
- Zeichnungsblatt A4/A3/A2 mit Schriftfeld und automatischem Maßstab
- Export: GLB (mit Baugruppen-Hierarchie), DXF (1:1 mm, Layer), PDF/SVG/PNG, Projekt-JSON
- Undo/Redo, Autosave, mehrere Projekte

## Isolierer-Funktionen
- Systeme (Heizung, Kälte, Sanitär, Lüftung rund/eckig) mit Farbe, Dämmdicke, Dämmstoff, Blech und Nahtlage als Vorgabe; einzelne Bauteile können abweichen
- Nahtlage als Uhrzeigerstellung je Strang (Blick in Strangrichtung), als orange Linie in 3D und Zeichnung
- Dämmungshülle transparent in 3D, Dämmkontur in der Zeichnung (umschaltbar)
- Stückliste: Rohre/Kanäle gerade, Formteile je Typ und Größe, Dämmung, Mantelblech inkl. Zuschlag, Zuschnitt in Schüssen; Export CSV und PDF
- Objektfang: fährst du über Rohr/Kanal, rastet der Punkt auf dessen Mittellinie ein (Höhe wird übernommen), die Arbeitsebene folgt dem zuletzt gesetzten Punkt
- Bemaßung automatisch (Schalter „Maße auto"): Längen, Größen, Winkel in Zeichnung und Export
- Freie Bögen: Rohrbogen, Kanalbogen eckig/rund mit beliebigem Winkel und Radius (×Ø bzw. ×B oder mm); Radius steht in der Stückliste
- Positionsnummern: Schalter „Pos-Nr.“ zeigt Ballons in Zeichnung/PDF/SVG/PNG/DXF; gleiche Nummern in der Stückliste (Spalte Pos), immer über alle sichtbaren Bauteile nummeriert
- Behälter: Isolierdicke, Material, Blechdicke, Stückzahl, Schüsse mit Nahtlage in Grad, Überlappungen; Böden Ebene/Trichter/Kalotte/Zeppelin/Klöpper/Korb (Standard-Maße aus Ø oder Sondermaß, Zarge, Mannloch, Segmente, Verbindung, Loser Deckel, Stoßkappe)
- Kopfdaten für den Lieferanten (Optionen) und Behälter-Blatt als PDF (Export) im Aufbau des Lieferantenformulars
- Stückliste zusätzlich als Excel (.xlsx, ein Blatt je Abschnitt, Summen als Formel)
- Bemaßung dezenter (kleine Pfeile, 2 mm Schrift)
- Bei Auswahl lassen sich die Maße des Bauteils in der unteren Leiste ändern
- Abflachung = echte Einkerbung in der Dämmung nach innen (Dreieck oder Öhrchen), Länge, Tiefe, Lage und eigene Nahtlage per Uhrzeit; wird beim Klick auf den Strang an Richtung/Größe/System angepasst; eigener Stücklistenabschnitt
- Formteile per Klick im Raster: Klick 1 Position, Klick 2 Richtung (rastet auf X/Y/Z), bei Bogen/T-Stück/Y/Armatur Klick 3 für Biege-/Abzweigseite; Vorschau dreht live mit
- Menü: Rohrleitung / Kanal / Sonderteile mit Untermenü, Maße in der Leiste unten, Vorschau am Cursor, Bauteil bleibt aktiv
- Nahtlage je Bauteil in den Eigenschaften (Systeme liefern nur die Vorgabe)
- Neue Formteile: Übergang eckig→rund (auch exzentrisch), Dämmung-Endstelle Rohr/Kanal (eigene Stücklistenposition), Y-Abzweig mit frei einstellbarem Winkel
- Größen je Formteil (Ø Haupt/Abzweig, B×H Anfang/Ende), Winkel und Dämmdicke sind in den Eigenschaften pro Teil änderbar
- Achsfang beim Zeichnen: rastet auf die X/Y/Z-Achse durch den letzten Punkt ein (Länge im Raster), Taste X/Y/Z erzwingt eine Achse, Umschalter in der Statusleiste
- Verschieben: ausgewähltes Bauteil zeigt Pfeil-Griffe (X rot, Y grün, Z blau) und einen Ebenen-Griff; Ziehen verschiebt im Raster, ein Zug = ein Undo-Schritt

## Entwickeln
    npm install
    npm run dev

## Android-APK bauen
Voraussetzung: Android Studio (oder JDK 17 + Android SDK).

    npm install
    npm run build
    npx cap sync android
    npx cap open android      # in Android Studio: Build > Build APK(s)

Ohne Android Studio, per Kommandozeile (SDK muss installiert und ANDROID_HOME gesetzt sein):

    cd android && ./gradlew assembleDebug
    # APK: android/app/build/outputs/apk/debug/app-debug.apk

## Speichern, Sicherung und Datenformat (Phase D2)

**Speichern.** Alle Daten liegen im lokalen Speicher der App (`isolab.proj.v1`). Jeder Schreibvorgang wird zurückgelesen und verglichen; nur was nachweislich gespeichert ist, gilt als gespeichert. Schlägt es fehl, erscheint ein roter Hinweis unten (bleibt, bis wieder erfolgreich gespeichert wurde; „Ausblenden“ lässt oben eine kleine rote Marke „Nicht gespeichert“ stehen). Unterschieden werden: Speicher voll, Speicher nicht verfügbar, allgemeiner Schreibfehler, nicht bestätigter Schreibvorgang, Daten nicht umwandelbar, Daten nicht lesbar. Der bisherige Stand bleibt bei jedem Fehler unverändert (ein einzelner Schreibvorgang ist atomar). Weiterarbeiten ist möglich; jede weitere Änderung versucht erneut, den **gesamten** Arbeitsstand zu speichern, nichts geht verloren, solange die App geöffnet bleibt. Im Hinweis gibt es „Als Datei sichern“.

**Datensicherung** (Projektliste → „🛟 Sicherung“):
- *Alle Projekte als Datei sichern*: `IsoLab_Sicherung_JJJJMMTT_HHMM.json` mit Kennung (`format: isolab-sicherung`), Schemaversion, Erstellzeit, Zählung (Projekte/Bestellungen/Isometrien/Teile) und SHA-256-Prüfsumme der Nutzdaten. Der Export prüft sich selbst; eine fehlerhafte Datei wird nie ausgegeben. Der Dateiname enthält Datum und Uhrzeit, eine neue Sicherung überschreibt keine alte.
- *Sicherung aus Datei wiederherstellen* (oder „⭱ Import“): Die Datei wird vollständig geprüft (gültiges JSON, Kennung, Schemaversion, Prüfsumme, Zählung, Pflichtfelder). Beschädigte oder unvollständige Dateien werden mit passender Meldung abgelehnt; es wird nichts verändert. Bei gültiger Datei erscheint eine Rückfrage mit Gegenüberstellung (Datei ↔ aktueller Stand): **Abbrechen**, **Zu vorhandenen hinzufügen** (nichts Vorhandenes wird verändert, neue IDs) oder **Alles ersetzen**.
- Vor „Alles ersetzen“ wird der bisherige Stand als **Sicherheitskopie** abgelegt (`isolab.proj.v1.bak`) und erst dann geschrieben. Scheitert eines von beiden, bleibt der alte Stand erhalten. Nach Erfolg wird der Zustand aus dem tatsächlich Gespeicherten neu geladen.
- *Vorherigen Stand wiederherstellen*: holt die Sicherheitskopie zurück (wieder mit Rückfrage). Es gibt **genau einen** Platz; er wird bei Wiederherstellung, Datenaktualisierung und vor dem Löschen eines Projekts/einer Bestellung überschrieben (beim Löschen nur bestmöglich, es blockiert nie). Eine Kopie wird nur durch gültige Daten ersetzt; eine beschädigte Kopie (Prüfsumme/Struktur) wird nicht angeboten.
- Einzelne Projekte (Menü „Als Datei sichern“) und die Isometrien einer Bestellung (Editor, ⭳) tragen dieselbe Kennung und Prüfsumme. Ältere Dateien ohne Kennung werden weiter gelesen und als „ältere Datei ohne Prüfsumme“ gekennzeichnet. Das Importieren von Isometrien in eine Bestellung mit vorhandenen Teilen fragt vorher nach (Rückgängig bleibt möglich).

**Datenformat und Migration.** Schema 1 = `{ schema: 1, projects: [...] }`; Schema 0 = dasselbe ohne `schema` (alle Versionen bis v144; Status „gesendet“ hieß später „bestellt“); Altbestand `isolab.iso.v1` wird als ein Projekt übernommen (unverändert gelassen). Beim Start wird die Version geprüft: aktuelle Daten werden nicht angefasst. Ältere Daten werden durch reine, wiederholbare Schritte (`STEPS` in `src/storage.js`) migriert: erst Sicherheitskopie des alten Rohstands (Pflicht, sonst keine Migration und Schreibsperre), dann der neue Stand, beides mit Rückprüfung. Unbekannte **neuere** Schemaversion: nichts wird geladen, geschrieben oder überschrieben (Hinweis, Schreibsperre bis Neustart). **Beschädigte** Daten (kaputtes JSON, fehlende Pflichtfelder): betroffene Projekte werden nicht geladen, die Rohdaten kommen in einen eigenen Platz (`isolab.proj.v1.defekt`, über „Datensicherung“ als Datei abrufbar); gelingt das nicht, wird das Schreiben gesperrt. Es werden keine Felder erfunden oder ergänzt. Nutzen der Migration 0→1: eindeutige Versionsmarke, ein nachvollziehbarer Rahmen für künftige Formatänderungen und die einmalige, gesicherte Umstellung „gesendet“ → „bestellt“ (bisher bei jedem Laden im Speicher).

**Eingaben.** Zahlenfelder lesen strenger: nur ein Komma oder ein Punkt als Dezimaltrenner; „12abc“, „1e3“ und „1.200,5“ werden abgelehnt statt still falsch gelesen (früher 12 bzw. 1,2). Meldungen (oben, ca. 7–8 s, Antippen schließt): *begrenzt* („95° ist zu groß und wurde auf 80° begrenzt“), *gerundet*, *abgelehnt*, *leer*, *unvollständig*, *mehrere Trennzeichen*, *keine gültige Zahl*. Der Wert im Feld zeigt immer den tatsächlich gültigen Wert. Die Grenzen selbst (z. B. Hosenast 0–80°, Länge ≥ 1, Blech ≥ 10) sind unverändert.

**Löschen.** „Löschen“ im Seitenbereich, ✕ im Dialog „Endfläche aufteilen“ und „Anschluss löschen“ am Behälter fragen vorher: Position und Bezeichnung, Zahl und Liste der mitgelöschten abhängigen Bauteile (ermittelt mit derselben Funktion wie das Löschen selbst), „Abbrechen“ / „Endgültig löschen“. Abbrechen (auch Esc oder Klick daneben) ändert nichts; „Rückgängig“ funktioniert wie bisher.

## Bekannte Grenzen (MVP)
- Zeichnung ohne Verdeckungsberechnung: alle Kanten sichtbar
- Keine Blech-Abwicklung, keine Schnittansichten
- Formteil-Maße sind allgemeine Näherungen (keine DIN/EN-Baulängen); Flächen und Mengen sind rechnerisch
- Flansche und Armaturen werden nicht gedämmt gerechnet; Nahtlinie nur auf geraden Abschnitten
- Nicht enthalten: Hosenstück, Kreuzstück, Muffen, Kanal-Leitbleche
- Bauteile werden per Zahlenfeld/Pfeiltasten verschoben, nicht per Ziehen

## v10 / v11
- v10: mehrere Nahtlagen je Behälter-Schuss, Höhen-Vorschau (Maßlinie zu Z=0) bei ausgewähltem Bauteil.
- v11: **Ansicht „Striche“** (Aufmaß-Isometrie: nur Linien, Texte, Kürzel P/E/T/A/RE/RC/S/KA, unmaßstäblich, Pos-Nr.-Blasen);
  **Aufmaßblatt · PDF** (Tabelle mit den 14 Spalten des Technischen Briefs Nr. 4, Kanäle als Erweiterung);
  **Plausibilitätsprüfung** im Export-Dialog (Klick springt zum Bauteil);
  **Gesamt-PDF für Lieferant** (Deckblatt, Strichisometrie, Zeichnung, Aufmaßblatt, Stückliste, Behälter-Blätter).
- v12: Dämmung **auf ganzen Strang anwenden** (Eigenschaften → System-Block); Z=0-Markierung in Vorne/Rechts (Koordinaten-/Schnelleingabe wurde bewusst entfernt);
  **stabile Positionsnummern** (project.posReg, Optionen → „Neu nummerieren“); Prüfung um Pflichtfelder (Profil wählbar), fehlendes Blech und Boden-Krempenradius/Dämmung erweitert.
- v13: Formteile entstehen beim Zeichnen automatisch (autofit.js): T-Stück/Kanal-T (Strang endet im Inneren eines anderen, rechtwinklig, durchgehender Strang wird geteilt), Reduzierung/Übergang (Größensprung bei gerader Fortsetzung), Endstelle an freien Enden; abschaltbar (project.autoFit). Alles normale, änderbare Bauteile (Flag auto).
- v14: Bögen immer eigene Bauteile (expandRun: Rohr -> Rohrstrang+Bogen, Kanal -> Kanalstrang+Kanal-Bogen; Kanal-Winkel/Gehrung bleibt Polylinie); Armaturenkappe (valveCap, folgt der Armatur, entsteht beim Platzieren, in Props abschaltbar; Stückliste/Aufmaßblatt AK); Vorschau des Rohr-/Kanalzugs als Bauteil mit Dämmung beim Zeichnen.
- v15: Asymmetrische Lüftungsteile: Übergang eckig/eckig und eckig/rund mit freiem Versatz (ox/oy), Kanalbogen mit Ausgangsgröße (w2/h2) und frei wählbarem Innenradius (Ri, 0 = scharfe Innenkante), Kanal-T-Stück mit Abzweig-Versatz längs/seitlich (ta/tb). Eingabe unten und in Eigenschaften; Stückliste/Aufmaßblatt/Strichisometrie zeigen die Versätze.
- v16: Endstellen entstehen nicht mehr automatisch; Kanalbögen werden über den Innenradius definiert (Standard ½ × Breite, Zeichenwerkzeug: Ecken Bogen/Gehrung + Innenradius, Aufmaßblatt zeigt Ri/Ra); Kanal-Kappe aus dem Menü entfernt (alte Projekte bleiben lesbar); Raster passt sich dem Zoom an (feinstes Raster = Einstellung, gröbere Stufen bei Auszoomen; abschaltbar in den Einstellungen).
- v16a: Kanal-Innenradius hat keinen Standardwert mehr: er muss vor dem Zeichnen/Setzen eines Kanalbogens eingegeben werden (hängt von Kanalradius und Dämmdicke ab).
- v17: Baugruppen-Baum und Eigenschaften-Reiter entfernt (Reiter: Systeme, Optionen). Systeme ohne Nahtlage. Untere Leiste bei Auswahl: System (gilt für den ganzen Strang), Armaturenkappe, Maße, Duplizieren, Löschen. Export ohne Baugruppen-Umfang.
- v18: Leitungsverlauf: Geraden behalten die geklickte Länge, der Bogen beginnt erst am Klickpunkt und liegt zusätzlich (Ende verschiebt sich um die Bogenschenkel); gilt für Rohr und Kanal (shiftCorners in autofit.js).
- v19: Raster liegt immer auf Z=0 (Ebene nicht mehr verschiebbar). Starthöhe (Z, in Vorne/Rechts Tiefe) als Feld in der Statusleiste für das nächste Bauteil; springt nach jedem Bauteil auf 0, Objektfang übernimmt die Höhe. Baugruppen-Reste aus Stückliste/Zeichnung/Export entfernt.
- v20: System: Luftspalt/Pufferdämmung (mm) zwischen Dämmung und Blech (Mantel wird größer; resolveEl.env = Dämmung + Spalt). Winkelanzeige im Bogen-Vorschau. Quader: Länge/Breite/Höhe/Drehung in der unteren Leiste. Zylinder aus Menü entfernt. Maßlinie: 2 Klicks, Maßtext editierbar. Striche-Beschriftung: nur Längen, Ø, Winkel, Blech-Ø (auf 10 mm aufgerundet). Texte in Parallelansichten mit fester Bildschirmgröße.
- v21: Automatik: Größe/System vom Anschluss übernehmen (Start auf vorhandenem Bauteil), Ende auf Bestand → Klickpunkte gelten als Ecken (T-Stück am Ende klappt), Flansche beidseitig an Armaturen (Schalter 'Flansche'), Übergang eckig/rund automatisch, Kreuzungen erkennen mit Ausschnitt-Vorschlag (Chip in Statusleiste), Maße auto standardmäßig an.
- v22: Rundausschnitte (Sattelschnitt folgt der Dämmungsrundung des durchgehenden Rohrs); gerade Rohrstücke werden zusammengefasst (auch bei mehreren Klicks); Arbeitsebenen-Anzeige (getönte Ebene, Fadenkreuz, Lotlinie, Badge mit Ebene + X/Y/Z).
- v23: Rohr-/Bogenkörper exakt auf den Bogenpunkten (echte 90°); Armaturenkappe folgt Dämmung-Schalter; Flansch/Kappe wählen die Armatur; Anschluss an Formteile (Ports) mit gerader Fortsetzung + Reduzierung; Formteil-Maße (Bogen R, Armatur L, Kappe Ø/L, T-Stück) in Auto-Bemaßung; Ebenenanzeige in Statusleiste.
- v24: Bogenrücken ohne Spalt (Ringe senkrecht zur echten Tangente); Armaturenkappe steht stirnseitlich um Dämmdicke über Flansche; Anschlusstoleranz 30 mm (Punkte rasten auf Anschlüsse/Mittellinien) und Fangradius 26 px; Armatur trennt Rohr und richtet sich an der Leitung aus; Behälter: Füße (stehend) / Sättel (liegend) bis Z=0, Dämmung bei aktivierter Dämmung als Hülle um den Behälterkern.
- v25: T-Stück-Erkennung: Abzweig bis ~10° schief wird rechtwinklig ausgerichtet; neue Leitung über vorhandenes Leitungsende erzeugt T-Stück (Bestand wird Abzweig); Anschluss-Erkennung (Ports) für Rohr- und Kanal-Formteile inkl. Reduzierung bei Größensprung.
- v26: Rohr: geklickte Punkte = Achsschnittpunkte (Bogen wird von den Geraden abgezogen), Maße in Zeichnung/Striche als Achsmaß (Bogen-Ecke, T-/Armatur-Mitte); Kanäle unverändert. Behälter: Rohrfüße bündig am Mantel mit Fuß-/Kopfplatte, Sättel mit Stegen, Auflageband und Fußplatte. Armaturen: Schieber, Schmutzfänger, Drei-Wege-Ventil (3 Anschlüsse/Flansche, Kappe passt sich an).
- v27: Fang-Fehler behoben (Anschlusspunkte waren verschachtelt und wurden nie gefunden): Cursor rastet jetzt an allen Formteil-/Armatur-Anschlüssen ein; Behälterfüße weiter zur Mitte, enden an der Bodenfläche.
- v28: Rohrgrößen nur noch als Außendurchmesser (inkl. Ø18/22/28/32/42/54/108); Dämmdicke je Durchmesser pro System (Systeme-Tab).
- v29: Behälterfüße schließen oben gewölbt/schräg an den Behälterboden an; Rohrgrößen auf Ø18/22/28/35/42/48/54/60/76/89/108/114/139/168/219/273/323 beschränkt.
- v30: Dämmdicke an Reduzierungen und Stutzen (T/Y) je Seite nach dem jeweiligen Durchmesser (Systeme: Dämmdicke je Durchmesser).
- v31: Armatur-Kappe und Flansche mit eigener Dämmdicke (Flansch stirnseitig +Dämmdicke); Verschieben: Anschlüsse rasten ein, danach automatisch T-Stück/Reduzierung, Ecke an Ecke → Bogen.
- v32: Neuer Modus 'Isometrien · Blechmantel' (Startmenü): einzelne Isometrien A, B, C… für Rohr/rund und Kanal eckig, Anbau an freie Anschlüsse ab Startpunkt, Nahtlage/Nahtart/Blech/Bemerkung je Teil, Teileliste, PDF je Isometrie (isoModel.js, isoDraw.js, IsoMode.jsx, Root.jsx).
- v33: Isometrie-Modus: 3D-Ansicht (Drehen/Zoomen), Anfasspunkte zum Ändern in der Zeichnung, Teilungen auf Kappen, Stirnscheibe, Kanal ohne Naht, Nahtart entfernt.
- v34: Maus (links verschieben, rechts drehen), Stirnscheibe ohne Tiefe mit Ausschnitt-Ø, 3D/2D-Spiegelung behoben, Bauteile aus der Leiste ins Bild ziehen, Kanalbögen ohne Segmentlinien, eckige Bögen (Gehrung, Außenecken, Innenradius)
- v35: 3D wie 2D (weiß, silber, Kanten, Nähte), Enddeckel, Kanalaufbau-Dialog (Ecken, Überlappung, Stehfalz, Diagonalen, Zuschnittbreiten), Blatt löschen
- v36: Stehfalz an den Verbindungen im Deckel (Steckschiene, Hochkantung einstellbar), Querschnitt mit Kanalaufbau im PDF
- v37: alter Aufmaß-Modus entfernt, T-Stück-Darstellung (Abzweig ab Außenwand), Übergänge rund/eckig, Einzelteil-Blätter im PDF, Querschnitt ohne Text
- v38: Anfügen rückwärts am Startpunkt, PDF ohne Deckblatt-Angaben/Maßlinien in Übersicht, Einzelblätter mit Maßlinien statt Tabelle, Stehfalz-Kantung beidseitig, Abzweig ab Kanal bei eckigen T-Stücken
- v39: Maßlinien im Einzelblatt abgesetzt und in Zeichenrichtung, Nähte ohne Sehnenlinie, Übersicht ohne Hinweistext, Rund ohne Armaturen-/Flanschkappe, Stehfalz an allen eckigen Enden (T-Stück 3 Seiten, Übergang)
- v40: Maßlinien bündig am Bauteilrand, Rohrenden ohne Keil, Übergang eckig/rund mit Eckfächern (2D/3D), Sicke/Doppelkante je Kanalende
- v41: Sicke/DK automatisch gegengleich am Nachbarteil (Sicke am Ende, DK Gesamtmaß unverändert), Positionsnummern mit Führungslinie bei kleinen Teilen, runde T-Stücke mit Sattelschnitt, Achsmaße an echten Bauteilkanten (vorne links bevorzugt)
- v42: fehlende Kanten in Einzelblättern ergänzt (offene Enden), Naht standardmäßig 'keine' (nur bei Auswahl sichtbar), Versatz bei Übergang eckig<->rund, Übergangsbogen (anderer Austrittsquerschnitt), Positionsnummern skalieren aufs Teil
- v43: Übergangsbogen mit konstantem Innenradius, neue Teile ohne Nahtlage, Ri-Maß außerhalb des Bauteils
- v44: Übergangsbogen eckig: Innenradius konstant, Rücken läuft gerade (Sehne) bis zum Austritts-Außenpunkt
- v45: Übergangsbogen eckig: Rücken läuft erst gerade (Differenz Austritt-Eintritt), danach normaler Außenradius; Innenradius konstant
- v46: Eckige Gehrungsbögen (1, 2, 3+ Außenecken) mit Übergang: Rücken erst gerade, dann Außenradius; fehlende Flächen in 2D behoben
- v47: Option Startteil liegend/stehend (senkrecht) pro Isometrie
- v48: Bemerkung auf Einzelblatt (rechts), Blatt-löschen ohne confirm (2-Klick), Blech-Dropdown verzinkt/Alu/VA-Blech
- v49: Erklärtexte entfernt; Enddeckel/Stirnscheibe mit mehreren Ausschnitten (eckig/rund, Lage); neues Formteil Abflachung (rund)
- v50: Uhrlage (Naht, Abflachung, Teilungen): 12 Uhr immer oben (Welt-Z), auch nach Bögen nach unten
- v51: Hauptmenü Projekte → Bestellungen → Isometrien (Home.jsx), Altbestand wird übernommen; Naht-Sichtbarkeit korrigiert
- v52: Uhrlage Naht/Abflachung gespiegelt (Blick von außen auf das Ende, gegen Fließrichtung; 3 Uhr = vorne im Standardbild)
- v53: Runder Konus exzentrisch mit Versatz seitlich/hoch (2 Achsen)
- v54: 3D-Darstellung: matt, runde Teile flach schattiert wie eckige (keine Glanzlichter)
- v55: 3D glatt+matt; Drag&Drop im 3D-Modus; Kanalaufbau-Abfrage bei neuem Projekt; Rohr/Kanal vereinheitlicht (Start rund/eckig, ＋ Isometrie)
- v56: Segmente runder Bögen (3D), Naht-Beschriftung an Linie, Ø waagerecht an Enden, Abflachung nur Länge+Tiefe+Lage
- v57: Ø nur einseitig (außer bei Größenwechsel); Abflachung mit Öhrchen an beiden Enden, Stirnscheibe danach in D-Form ohne Öhrchen
- v58: Abflachung Einzelblatt: verdecktes Öhrchen am Gegenende als volle Linie
- v59: Runde Bögen (auch Gehrung) werden über Radius Achse angegeben, kein Innenradius mehr
- v60: Einzelblatt 'Radius Achse'; Diagonalen bei T-Stück; Lage Abzweig (Mitte/oben/unten bündig/frei) mit Stehfalz an der Berührungslinie bei oben bündig
- v61: Maßlinien in der 2D-Ansicht: Hilfslinien entlang der Isometrieachsen wie im Export
- v62: Maßlinien in 2D-Ansicht an Bauteilkante, schneiden das Bauteil nicht
- v63: Biegerichtung nach schrägem Strang: alle Achsen wählbar (turnVec), gilt für alle Formteile mit Richtungswahl
- v64: Hauptmenü neu: Projektkarten mit Vorschau/Statusleiste, Suche+Filter+Sortierung, Zuletzt-Karte, Status per Tipp, ⋯-Menüs, ＋-Schaltfläche unten rechts
- v65: gesendet→bestellt, Projekt-Archiv, Zuletzt-Panel entfernt; Editor: Palette unten mit Icons, Stepper ±, einklappbare Bereiche, Hintergrund hell/grau/dunkel, größere Tippflächen, Logo+Startbild
- v66: Mantelfläche (m²) der Bestellung auf dem Bestellungs-Kärtchen hinter dem Datum; Isometrie-/Teilezahl entfernt
- v67: Maßtexte nur Zahl + mm (kein B/H); Startteil-Maße im Teile-Panel; Kanalaufbau: Hinweis/Hochkantung weg, Stehfalz ja/nein, wetterfeste Ausführung (Hinweis auf Deckblatt)
- v68: Überlappungs-/Kantlinien (orange gestrichelt) aus allen Zeichnungen entfernt; eckiger Kanalbogen mit 2 Außenecken als Standard; Querschnitt B×H im Teile-Panel auch bei Nicht-Startteilen
- v69: Versatz wahlweise bis Außenkante (Schalter 'Versatz bis: Achse/Außenkante' bei Übergang, Übergang eckig/rund und exzentrischem Konus)
- v70: Versatz nur noch bis Außenkante (Dropdown und Achs-Option entfernt), Text-Note weg, dafür Maßlinie 'Versatz x' an Außenkante
- v71: Versatz-Maßlinie in einer Linie mit der Austrittshöhe; Austrittsmaß folgt dem Versatz; Versatz = Außenkante auf der Gegenseite der Versatzrichtung
- v72: Einzelblatt wählt Ansicht, in der Breite/Höhe sich nicht überdecken; Maßlinien-Notfallplatzierung; Rückfall 'Breite/Höhe' links oben/seitlich
- v73: Einzelblatt-Ansicht frei um Z gedreht (22,5°-Schritte), damit nie frontal/verkürzt dargestellt wird
- v74: Maßlinien in der Gesamtzeichnung weichen auch anderen Bauteilen aus; Maßzahl liegt neben (nicht auf) der Maßlinie
- v75: Endfläche mit mehreren Anschlüssen (Dialog 'Endfläche aufteilen', Teilanschluss at/sz je Teil, Rest automatisch mit Deckeln verschließen)
- v76: Endfläche aufteilen jetzt im Enddeckel (Lage auf der Endfläche), nicht bei Geraden; 'mittig'-Taste bei Versatz B/H
- v77: Zeichenreihenfolge der Teile über getrennte Achsebenen (hinten→vorn), behebt falsche Überdeckung bei Teilanschlüssen
- v78: Bauteile Kappe (AK/FK/KK, Teilung A–G, ersetzt Armaturen-/Flanschkappe) und Behälter (Walze + Köpfe), Bestelldaten je Bestellung, Bestellblätter Kappen/Behälter hinten in der PDF
- v79: Kappe/Behälter-Editor entschlackt; Behälter: eigene Rundnähte an Zargen/Köpfen, mehrere Nahtlagen, stehend, mehrere Rohranschlüsse (Lage/Höhe) mit Weiterführung
- v80: Kappenquerschnitte AK (Bogen)/FK (Kreis)/KK (Rundeck) in 2D/3D; Behälter erzeugt am Rohr automatisch Zulauf-Anschluss und sitzt daran
- v81: Kappen-Teilung rot gestrichelt (2D/3D), Tiefe AK/KK = Gesamttiefe, gleiche Rundteile bekommen gleiche Pos-Nummer (Stückliste/Einzelblätter/Bestellblätter mit Anzahl)
- v82: Behälteranschlüsse als eigene Stutzen-Bauteile (Sattelschnitt, Mantel/Deckel/Boden, Zulauf-Stutzen), AK Bogen fest/flache Seite wandert, Kopf-Segmente (Anzahl, eingezeichnet), D=Standard Default, Klöpper/Korb entfernt
- v83: Stutzen-Schweif (optisch ~18 mm), rote Linien dünner, Kappen-Teilung auch bei FK
- v84: Schweif an Stutzen und rundem T-Stück (am Sattelschnitt, enge Stelle bis 90°), Schrägstutzen (Winkel Abzweig am T-Stück), Teilung A–G bei Behälter-Deckeln eben (loser Deckel/Stoßkappe)
- v85: Kappen-Teilung auch auf den Stirnseiten (bei angeschlossenem Rohr nur der Restring)
- v86: Teilung A–G nach Originalskizze, Richtungen Z+ (oben)/Z− (unten) beschriftet
- v87: Armaturen-/Kofferkappe: Haube = flache Seite zeigt in gewählte Richtung
- v88: Schalter 'Pos' in 2D- und 3D-Ansicht zum Ein-/Ausblenden der Positionsnummern
- v89: Teilung läuft durch die Mitte (Ø/2, unabhängig von der Tiefe); Anfasspunkte behalten Bildschirmgröße beim Zoomen
- v90: Einzelblatt Kappe: eigenes Ø/B statt Ø des Nachbarteils; Teilungslinie am Wölbungsscheitel sichtbar (Silhouette); Maßtexte weichen Texten/Maßlinien aus (verschieben, sonst verkleinern)
- v91: Armaturenkappe: scharfe Kanten zwischen Seitenwand und flacher Seite als Linie (2D/3D/PDF)
- v92: Stutzen-Einzelblatt: Ø Stutzen am Rohrende, Behälter-Ø am Behälterende; Kollisionswarnung (rot in 2D/3D, Hinweis im Panel, im PDF nicht rot)
- v93: Kollision: Abflachung wird dünner gerechnet, nahe Nachbarn (bis 3 Schritte im Anschlussbaum) nie gemeldet, Teil-Editor nennt Kollisionspartner
- v94: Kollision ab 10 mm Überlappung + Start/Startb-Nachbarn nie; Behälter ebene Fläche mit Segmenten statt Teilung; Maß-Schalter; Kuppelumriss als Außenkontur
- v95: Kollision ab 0 mm; Stutzen als eigenes Bauteil auf beliebigem Wirtsteil (Gerade/Bogen/Reduzierung/Abflachung/Übergang/Behälter/Kanal), Ziehen mit Vorschau + Maßen, T-Stück aus der Palette entfernt
- v96: Stutzen für eckige Bauteile (B×H, Abkantung 30 mm, Überlappung an Kante, Option Stehfalz oben), seitliche Maße
- v97: Stehfalz am eckigen Stutzen: Deckel geteilt (Lage wählbar), 30 mm Aufkantung Deckel, keine Abkantung des Stutzens an der Naht
- v98: Stehfalz: Deckelteilung frei (quer/längs, Lage in mm), 30 mm Aufkantung ringsum in Stutzenmaßen
- v99: Stehfalz-Naht als Stehfalz-Blech, Aufkantung+Stehfalz erscheinen auf Einzelblatt des Wirtsteils
- v100: Stehfalz/Aufkantung: fehlende Begrenzungslinien (Zeichenreihenfolge, Unterkante), Maße Ausschnitt B/H + Lage Stehfalz im Einzelblatt
- v101: Kollisionsprüfung eckig gegen eckig mit echten Quadern (Trennachsen-Test, >1 mm Eindringtiefe) statt Rohr-Näherung
- v102: Stutzen-Stehfalz wie normale Stehfalze (Blech mit Dicke), Naht folgt dem Teil bis zum Ende, Stehfalz nur auf Deckel, seitlich/unten nur Naht, Abkantung am Bauteilende knickt ab
- v103: Schrägstutzen (Winkel zum Wirtsteil, rund+eckig), Richtungsangaben als Pfeil+X/Y/Z (Stutzen-Lage, Behälterköpfe, Nahtlage), Standardlage = Seite Richtung Z+, Stehfalz am Kanalende schließt Abkantung aus
- v104: Schrägstutzen eckig mit echtem Anschnitt (längere/kürzere Seite), Teilung des Anschlussblechs (quer/längs, Lage): Stehfalz nur am Deckel (Welt-Z+) bei aktivem Stehfalz, sonst Naht
- v105: Stutzen-Schräge: Endring sichtbar; Stehfalz nur bei Deckel mit max ±10° Neigung (sonst Naht)
- v106: Stutzen eckig: Höhe = senkrecht (Z) bei waagerechtem Abgang, Breite waagerecht; Fußabdruck/Abkantung/Teilung danach ausgerichtet
- v107: Kein Stehfalz am Anschluss eines aufgesetzten Stutzens (liegt auf dem Wirtsteil, kein Kanalende)
- v108: Aufkantung/Ausschnitt/Naht im Deckel folgen dem schrägen Fußabdruck des Stutzens
- v109: Naht/Stehfalz auf Bogen stetig (Gehrungsversatz), Aufkantung am Schrägstutzen im Stutzenwinkel, Aufkantung vor dem Stutzen gezeichnet
- v110: Aufkantungen am Stutzen nur auf Einzelblatt (nicht in 2D/3D)
- v111: Naht auf Bogen reicht bis zur Stutzenkante (Projektion statt Bogenmaß)
- v112: Stehfalz-Naht am Stutzen: Zeichenreihenfolge (vorderes Blech vor der Stutzenwand)
- v113: Stehfalz-Naht am Stutzen = normale Stehfalz-Höhe (Aufkantung bleibt 30); Einzelansicht: verdeckte Kanten gestrichelt, bessere Blickrichtung für Stutzen, keine Wirtsteil-Angabe, Winkel zum Wirtsteil als Maß/Teileliste
- v114: verdeckte Kanten in allen Einzelansichten gestrichelt (Rohr, Bogen, T-Stück, Übergang, Sattelstutzen, eckige Teile)
- v115: PDF-Erstellung abgesichert (Fallback ohne gestrichelte Linien, Fehlermeldung wird angezeigt)
- v116: PDF-Fehler 'jsPDF.lines' behoben (ungültige Koordinaten werden übersprungen)
- v117: PDF: Querschnitt gegen ungültige Größen abgesichert, ungültige Linien werden übersprungen und gemeldet (Ort der Meldung zeigt Bauteil)
- v118: PDF-Absturz behoben: Behälter ohne Maße (an eckigem Anschluss angelegt) bekommt Standardwerte; Behälter am eckigen Anschluss nutzt max(B,H) als Durchmesser
- v119: Runde Stutzen zeigen Ø des Wirtsrohrs; verdeckte Linien liegen oben (auch hinter Deckflächen) und sind in allen Einzelansichten gestrichelt, inkl. Gehrungsfugen, Flansch und Naht
- v120: Linien auf Behälterköpfen/Kappen liegen über den Flächen (Segmentlinien der sichtbaren Köpfe fehlten), verdeckte Linien in der Einzelansicht strikt nach Sichtbarkeit
- v121: Neues Bauteil 'Kantung' (nur eckig): Breite, innen/außen, Winkel, optional je Seite; 2D/3D/Einzelansicht/Teileliste
- v122: Kantung gehört zum vorangehenden Bauteil (keine eigene Nummer/Teileliste/Einzelblatt), Beschriftung 'K30, nach innen 90°' je Seite am Bauteil, Stehfalz entfällt an Deckelseite mit Kantung
- v123: Kantung am Startpunkt (Port startb) gehört zum Startteil; Stehfalz dort entfällt, wenn Kantung die Deckelseite belegt
- v124: Kantung-Beschriftungen in der Einzelansicht als Liste links/rechts neben der Zeichnung mit Hinweislinie (keine Überdeckung mit Maßen)
- v125: Versatz bei Übergängen mit wählbarer Messung (Kante–Kante je Seite oder Mitte–Mitte, vorzeichenrichtig, kein Springen mehr); gleiche Kantungs-Beschriftungen zusammengefasst
- v126: Achsenbezeichnungen in Worten (oben/unten, vorne links/rechts, hinten links/rechts) überall; Achsenkreuz beschriftet, Hinweis bei gedrehter Ansicht
- v127: Achsenkreuz-Beschriftung neben dem Achsenende (keine Überdeckung durch die Achslinie)
- v128: Zeichenreihenfolge verbundener Teile über die Anschlussebene (Bogen Pos 13/15 in gedrehten Ansichten falsch überdeckt)
- v129: Prüfung (checkIso): Maße/Geometrie, offene Anschlüsse, Kantung/Stehfalz; Live-Liste im Editor, vor dem PDF Dialog bei Fehlern (Trotzdem erstellen)
- v130: Hosenstück (eckig, frei je Ast: Querschnitt/Länge/Winkel, Ast 1 und 2, kein Zuschnitt) und Revisionsöffnung (Stutzen mit abnehmbarem Deckel, Überstand einstellbar, 20 mm Standard)
- v131: Prüfung erkennt runde Teile über das Teil selbst (falscher Fehler 'Zielmaß fehlt' bei Reduzierung behoben)
- v132: Prüfung 'Anschluss doppelt belegt' erlaubt Teilanschlüsse (Abgänge + Restöffnungs-Blech); Fehler nur bei Überlappung oder zwei Teilen auf ganzer Fläche
- v133: Behälter stehend: Kopf unten/oben waren vertauscht (Kopf 1 = unten) – Reihenfolge korrigiert
- v134: Behälter stehend: Abschnitt Kopf oben vor Kopf unten im Editor; Kopfform-Wechsel setzt sinnvolle Höhe, wenn die Höhe fast 0 ist
- v135: runde Reduzierung/Kegel: Umriss als Tangenten der Randellipsen; schräger Stutzen auf Rohr liegt jetzt auf einer Achse (war versetzt/konisch); Stutzen größer als Rohr läuft konisch zum Wirtsteil zu, Prüfung meldet das nicht mehr als Fehler
- v136: mehrere Nahtlagen je rundem Bauteil (seam + seamMore, Liste im Editor, 2D/3D/Teileliste/PDF)
- v137: Schrägstutzen Neigungsrichtung wählbar (Winkel 20-90° + Richtung nach/gegen Achsrichtung)
- v138: Ausschnitte im Enddeckel sind Anschlüsse (Teil/Kanal anschließbar, Ecken-Buttons, mehrere je Endstelle)
- v139: Zeichenreihenfolge: Trennebenen-Suche (SAT) zwischen allen Teilpaaren, Stutzen/Revision je nach Seite der Wirtsfläche vor/hinter dem Wirtsteil; Absturz bei Abflachung ohne Normale behoben
- v140: Querschnittsmaße an den sichtbaren Seiten (2D + Einzelansichten); Seitenleiste neu beschriftet/geordnet (Stutzen, Bogen, Hosenstück, T-Stück, Übergänge, Behälter, Enddeckel), Uhr-Auswahl, Hinweistexte entfernt, Nähte/Verbindungen getrennt
- v141: Querschnittsmaße an jedem Querschnitt, mittig an der Kante, lesbar ausgerichtet, nur auf sichtbarer Fläche ohne Verdeckung (verkleinert bei Platzmangel)
- v142: Blech nur noch einmal pro Isometrie (Teil-Auswahl entfernt), Querschnittsmaße folgen dem Maß-Button, Maße/Maßlinien in Orange-Rot
- v143: Phase B – Testbasis (npm test, 696 Tests, Referenz v142), Abzweig am gedrehten Kanal rechtwinklig, genauere Kollisionsprüfung (collide.js), Absturzschutz bei fehlendem Maß
- v144: Phase C – Prüfsystem: Fehler/Warnung getrennt (Marke, Hinweis, ggf. Korrekturvorschlag mit Vorher/Nachher nur nach Bestätigung), alle Maße prüfen (T-Stück, Abflachung, Kantung, Deckel-Ausschnitte, Kappe/Behälter), Prüfdialog vor dem PDF auch bei Warnungen, unvollständiger PDF-Plan: roter Balken + Meldung + Dateizusatz _UNVOLLSTAENDIG, NaN nie im PDF
- (Doku) Phase C abgeschlossen, v144 = Referenzstand; offene Punkte siehe OFFENE_PUNKTE.md
- (Doku) Phase D2: Speicherfehler sichtbar, Datensicherung/Wiederherstellung, Schema 1 + Migration, Eingabehinweise, Löschbestätigung (Versionsnummer unverändert v144; Geometrie/Fertigung unverändert)
- (Android, ohne Versionsaenderung) Phase D2.6: Statusleiste ausgeblendet, WebView vor die Navigationsleiste eingerueckt (adjustMarginsForEdgeToEdge), untere Werkzeugleiste per Touch scrollbar, kompaktere Leisten, groessere Zeichenflaeche; nur auf dem Geraet endgueltig pruefbar.
