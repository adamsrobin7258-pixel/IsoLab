#!/usr/bin/env python3
"""UI-Tests (Playwright fuer Python) gegen die gebaute App (dist/).

Aufruf:  npm run test:ui      (baut zuerst die App: vite build)
Voraussetzung (einmalig):  pip install -r tests/ui/requirements.txt && playwright install chromium

Die Skripte t158/t201/t206/t302 sind die urspruenglichen Pruefskripte (nur Pfade angepasst; t302 klickt seit D2.2 die Rueckfrage "Ersetzen" beim Import weg). d2_*.py sind neu (Phase D2). Sie starten selbst einen
lokalen Server auf Port 4173 und melden Seitenfehler. Hier wird jedes nacheinander ausgefuehrt und die Ausgabe bewertet.
Screenshots/PDFs landen in tests/.build/ui-out/.
"""
import os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))

# Erwartung je Skript: letzte Zeile (Liste der Seitenfehler) muss leer sein; zusaetzlich Pflichtzeilen / verbotene Texte
CASES = {
    't158.py': dict(must=[], forbid=[]),   # Schraegstutzen aufziehen, Neigung 45, PDF mit Einzelblaettern, 3D
    't201.py': dict(must=['dialog 1', 'closed 0', 'pdf trotzdem ok'], forbid=[]),   # Projekt mit Fehlern: Pruefliste, Dialog, "Trotzdem erstellen"
    't206.py': dict(must=[], forbid=[]),   # Enddeckel mit Ausschnitt, Teil am Ausschnitt anschliessen, 3D
    'd2_speicher.py': dict(must=['Prüfungen bestanden'], forbid=['FAIL ']),   # Phase D2.1-D2.3: Migration, Speicher voll, Sicherungsdatei, Wiederherstellung
    'd2_eingabe.py': dict(must=['Prüfungen bestanden'], forbid=['FAIL ']),   # Phase D2.4/D2.5: Eingabehinweise, Loeschen mit Rueckfrage
    'd2_6_leisten.py': dict(must=['Prüfungen bestanden'], forbid=['FAIL ']),   # Phase D2.6: Werkzeugleiste (Touch), Zeichenflaeche bei verschiedenen Anzeigen, Dialog-Rueckkehr
    't302.py': dict(must=['_UNVOLLSTAENDIG'], forbid=['False', 'KEIN TOAST']),   # Phase C: Vorschlag/Vorschau/Uebernehmen, Dialog bei Warnungen, unvollstaendiges PDF
}

if not os.path.isdir(os.path.join(ROOT, 'dist')):
    print('dist/ fehlt – zuerst "npm run build" (npm run test:ui macht das selbst).'); sys.exit(2)
try:
    import playwright  # noqa: F401
except ImportError:
    print('Playwright (Python) fehlt: pip install -r tests/ui/requirements.txt && playwright install chromium'); sys.exit(2)

fails = []
for name, c in CASES.items():
    r = subprocess.run([sys.executable, os.path.join(HERE, name)], cwd=ROOT, capture_output=True, text=True, timeout=300)
    lines = [l for l in r.stdout.strip().split('\n') if l.strip()]
    last = lines[-1] if lines else ''
    problems = []
    if r.returncode != 0: problems.append('Abbruch: ' + (r.stderr.strip().split('\n')[-1] if r.stderr.strip() else 'returncode %d' % r.returncode))
    if last != '[]': problems.append('Seitenfehler/Ausgabe: ' + last[:200])
    for m in c['must']:
        if m not in r.stdout: problems.append('fehlt in der Ausgabe: ' + m)
    for m in c['forbid']:
        if m in r.stdout: problems.append('unerwartet in der Ausgabe: ' + m)
    print(('OK   ' if not problems else 'FEHLER ') + name + ('' if not problems else ' -> ' + ' | '.join(problems)))
    if problems: fails.append(name)
print('UI-Tests: %d von %d bestanden' % (len(CASES) - len(fails), len(CASES)))
sys.exit(1 if fails else 0)
