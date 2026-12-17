# Phase D2.4 (Eingabehinweise) und D2.5 (Loeschen mit Rueckfrage) im Browser, inkl. Tastatur und Fokus.
import subprocess, time, json, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '.build', 'ui-out'); os.makedirs(OUT, exist_ok=True)
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3', '-m', 'http.server', '4173'], cwd=os.path.join(HERE, '..', '..', 'dist'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)

def straight(i, frm, ln, turn='+x'): return {'id': i, 'type': 'straight', 'from': frm, 'turn': turn, 'len': ln}
ISO = {'id': 'i1', 'name': 'A', 'kind': 'eckig', 'size': {'w': 400, 'h': 300}, 'sheet': 'verzinkt', 'note': '', 'parts': [
    straight('p1', 'start', 1000, '+z'), straight('p2', 'p1:a', 500), straight('p3', 'p2:a', 600, '+y'), straight('p4', 'p3:a', 700, '+z')]}
DATA = {'schema': 1, 'projects': [{'id': 'pr', 'name': 'Test', 'ort': '', 'kanalSet': True, 'upd': 1, 'orders': [{'id': 'o1', 'name': 'Bestellung 1', 'nr': '', 'date': '2026-12-01', 'lieferant': '', 'status': 'offen', 'upd': 1, 'isos': [ISO], 'cur': 'i1'}]}]}
res = []; errs = []
def ck(name, ok, info=''):
    res.append((name, bool(ok))); print(('OK   ' if ok else 'FAIL ') + name + ((' | ' + str(info)) if info and not ok else ''))
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1200, 'height': 850}); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:4173'); pg.wait_for_timeout(300)
        pg.evaluate("v => localStorage.setItem('isolab.proj.v1', v)", json.dumps(DATA)); pg.reload(); pg.wait_for_timeout(1700)
        ls = lambda: json.loads(pg.evaluate("() => localStorage.getItem('isolab.proj.v1')"))
        parts = lambda: ls()['projects'][0]['orders'][0]['isos'][0]['parts']
        pg.locator('.pcard .hmain').click(); pg.wait_for_timeout(300); pg.locator('.ocard .hmain').first.click(); pg.wait_for_timeout(700)
        pg.get_by_text('Teileliste Isometrie A').click(); pg.wait_for_timeout(200)
        # ---------------- D2.5 Loeschen ----------------
        pg.locator('tbody tr').nth(1).click(); pg.wait_for_timeout(300)
        ck('Pos 2 ausgewählt', 'Pos 2' in pg.locator('.isohead').inner_text(), pg.locator('.isohead').inner_text())
        pg.locator('.isohead .danger').click(); pg.wait_for_timeout(250)
        dlg = pg.locator('.confirm'); t = dlg.inner_text() if dlg.count() else ''
        ck('Dialog erscheint vor dem Löschen, nichts gelöscht', dlg.count() == 1 and len(parts()) == 4, t)
        ck('Dialog nennt Position und Bezeichnung', 'Position 2' in t and 'Gerader Kanal' in t or 'Position 2 (' in t, t)
        ck('Dialog nennt Anzahl der Folgeteile (2) und Hinweis', '2 abhängige Bauteile' in t and 'Leitungsverlauf' in t, t)
        ck('Folgeteile aufgelistet (Pos 3, Pos 4)', 'Pos 3' in t and 'Pos 4' in t, t)
        ck('Schaltflächen Abbrechen / Endgültig löschen', dlg.get_by_role('button', name='Abbrechen').count() == 1 and dlg.get_by_role('button', name='Endgültig löschen').count() == 1)
        pg.screenshot(path=OUT + '/d2_5_loeschen.png')
        before = json.dumps(parts(), sort_keys=True)
        dlg.get_by_role('button', name='Abbrechen').click(); pg.wait_for_timeout(200)
        ck('Abbrechen: Zustand vollständig unverändert, Teil noch gewählt', json.dumps(parts(), sort_keys=True) == before and pg.locator('.confirm').count() == 0 and 'Pos 2' in pg.locator('.isohead').inner_text())
        pg.locator('.isohead .danger').click(); pg.wait_for_timeout(200); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
        ck('Escape bricht ab', pg.locator('.confirm').count() == 0 and len(parts()) == 4)
        pg.locator('.isohead .danger').click(); pg.wait_for_timeout(200); pg.locator('.confirm-bg').click(position={'x': 5, 'y': 5}); pg.wait_for_timeout(200)
        ck('Klick daneben bricht ab', pg.locator('.confirm').count() == 0 and len(parts()) == 4)
        pg.locator('.isohead .danger').click(); pg.wait_for_timeout(200); pg.get_by_role('button', name='Endgültig löschen').click(); pg.wait_for_timeout(400)
        ck('Bestätigen: Pos 2 und beide Folgeteile weg (genau wie bisherige Löschlogik)', [x['id'] for x in parts()] == ['p1'], [x['id'] for x in parts()])
        pg.locator('button[title="Rückgängig"]').click(); pg.wait_for_timeout(400)
        ck('Rückgängig stellt alle vier Teile wieder her', [x['id'] for x in parts()] == ['p1', 'p2', 'p3', 'p4'], [x['id'] for x in parts()])
        # einzelnes Teil ohne Folgeteile
        pg.locator('tbody tr').nth(3).click(); pg.wait_for_timeout(300); pg.locator('.isohead .danger').click(); pg.wait_for_timeout(250)
        t = pg.locator('.confirm').inner_text()
        ck('Einzelnes Teil: Hinweis „keine weiteren Bauteile“', 'Position 4' in t and 'keine weiteren Bauteile' in t and 'abhängige' not in t, t)
        pg.get_by_role('button', name='Endgültig löschen').click(); pg.wait_for_timeout(400)
        ck('Einzelnes Teil gelöscht, Rest bleibt', [x['id'] for x in parts()] == ['p1', 'p2', 'p3'])
        pg.locator('button[title="Rückgängig"]').click(); pg.wait_for_timeout(300)
        # ---------------- D2.4 Eingaben ----------------
        pg.locator('tbody tr').nth(1).click(); pg.wait_for_timeout(300)
        lf = pg.get_by_text('Länge', exact=True).first.locator('xpath=..').locator('input').first
        note = lambda: pg.locator('.inote').inner_text() if pg.locator('.inote').count() else ''
        def typ(s, key='Enter'):
            lf.click(); lf.fill(s)
            if key == 'Enter': lf.press('Enter')
            else: lf.press('Tab')
            pg.wait_for_timeout(250)
        ck('Startwert 500', lf.input_value() == '500', lf.input_value())
        typ('-5'); n = note()
        ck('Negativ: begrenzt auf 1, Meldung nennt Eingabe und Ergebnis', lf.input_value() == '1' and '-5 mm' in n and 'zu klein' in n and 'auf 1 mm begrenzt' in n, (lf.input_value(), n))
        ck('Feld zeigt den tatsächlichen Wert (kein stehengebliebenes „-5“)', lf.input_value() == '1')
        pg.screenshot(path=OUT + '/d2_4_begrenzt.png')
        typ('0'); n = note(); ck('Null: begrenzt auf 1', lf.input_value() == '1' and 'begrenzt' in n, n)
        typ('abc'); n = note(); ck('Keine Zahl: abgelehnt, Wert bleibt, Meldung passt', lf.input_value() == '1' and 'keine gültige Zahl' in n and 'bleibt 1 mm' in n, (lf.input_value(), n))
        typ('12abc'); n = note(); ck('„12abc“ wird nicht mehr still als 12 gelesen', lf.input_value() == '1' and 'keine gültige Zahl' in n, (lf.input_value(), n))
        typ(''); n = note(); ck('Leer: nichts übernommen, Meldung', lf.input_value() == '1' and 'Leere Eingabe' in n, (lf.input_value(), n))
        typ('-'); n = note(); ck('Unvollständig („-“)', lf.input_value() == '1' and 'unvollständig' in n, n)
        typ('1.200,5'); n = note(); ck('Mehrere Trennzeichen abgelehnt', lf.input_value() == '1' and 'Trennzeichen' in n, n)
        ck('Während der Ablehnungen blieb der Wert gespeichert unverändert (1)', parts()[1]['len'] == 1, parts()[1])
        typ('250,5'); n = note()
        ck('Dezimalzahl mit Komma wird übernommen, keine Warnung', parts()[1]['len'] == 250.5 and n == '', (parts()[1]['len'], n))
        typ('300.25', 'Tab'); ck('Dezimalpunkt, Bestätigen mit Tab', parts()[1]['len'] == 300.25 and note() == '', parts()[1]['len'])
        ck('Tab/Enter verlassen das Feld (Fokus weg)', lf.evaluate("el => document.activeElement !== el"))
        typ('300,25'); ck('Gleicher Wert: still, keine Meldung', note() == '')
        # Winkel am Hosenstück: 0-80, auf Grenze begrenzt
        pg.get_by_role('button', name=re.compile('Hosenst')).click(); pg.wait_for_timeout(500)
        af = pg.locator('.isoed').get_by_text('Winkel zur Stammachse').first.locator('xpath=..').locator('input').first
        af.click(); af.fill('95'); af.press('Enter'); pg.wait_for_timeout(300); n = note()
        ck('Hosenast-Winkel 95 -> 80, Meldung nennt Grenze', af.input_value() == '80' and '95°' in n and '80°' in n and 'begrenzt' in n, (af.input_value(), n))
        af.click(); af.fill('-3'); af.press('Enter'); pg.wait_for_timeout(300); n = note()
        ck('Hosenast-Winkel -3 -> 0', af.input_value() == '0' and 'begrenzt' in n, (af.input_value(), n))
        pg.wait_for_timeout(300); pg.screenshot(path=OUT + '/d2_4_winkel.png')
        # Meldung verschwindet von selbst
        pg.wait_for_timeout(7600); ck('Meldung verschwindet nach einigen Sekunden', pg.locator('.inote').count() == 0)
        # ---------------- D2.5: Behaelter-Anschluss loeschen (haengt Folgeteile mit) ----------------
        RISO = {'id': 'r1', 'name': 'A', 'kind': 'rund', 'size': {'D': 200}, 'sheet': 'verzinkt', 'note': '', 'parts': [{'id': 'q1', 'type': 'straight', 'from': 'start', 'turn': '+z', 'len': 1000}]}
        D2 = {'schema': 1, 'projects': [{'id': 'pr2', 'name': 'Rund', 'ort': '', 'kanalSet': True, 'upd': 2, 'orders': [{'id': 'o2', 'name': 'Bestellung 1', 'nr': '', 'date': '2026-12-01', 'lieferant': '', 'status': 'offen', 'upd': 1, 'isos': [RISO], 'cur': 'r1'}]}]}
        pg.evaluate("v => localStorage.setItem('isolab.proj.v1', v)", json.dumps(D2)); pg.reload(); pg.wait_for_timeout(1700)
        pg.locator('.pcard .hmain').click(); pg.wait_for_timeout(300); pg.locator('.ocard .hmain').first.click(); pg.wait_for_timeout(700)
        rparts = lambda: ls()['projects'][0]['orders'][0]['isos'][0]['parts']
        pg.get_by_role('button', name=re.compile('Behälter')).first.click(); pg.wait_for_timeout(500)
        pg.get_by_role('button', name=re.compile(r'\+ Anschluss')).click(); pg.wait_for_timeout(400)
        n0 = len(rparts())
        pg.locator('.nozbox .mini', has_text='Anschluss löschen').first.click(); pg.wait_for_timeout(250)
        t = pg.locator('.confirm').inner_text() if pg.locator('.confirm').count() else ''
        ck('Anschluss löschen: Rückfrage mit Anzahl der betroffenen Bauteile', pg.locator('.confirm').count() == 1 and 'Anschluss' in t and ('angeschlossene' in t), t)
        ck('Anschluss löschen: vor Bestätigung nichts gelöscht', len(rparts()) == n0)
        pg.get_by_role('button', name='Abbrechen').click(); pg.wait_for_timeout(200); ck('Anschluss: Abbrechen lässt alles unverändert', len(rparts()) == n0 and pg.locator('.confirm').count() == 0)
        pg.locator('.nozbox .mini', has_text='Anschluss löschen').first.click(); pg.wait_for_timeout(200); pg.get_by_role('button', name='Endgültig löschen').click(); pg.wait_for_timeout(400)
        ck('Anschluss: Bestätigen entfernt den Stutzen', len(rparts()) == n0 - 1, (n0, len(rparts())))
        pg.locator('button[title="Rückgängig"]').click(); pg.wait_for_timeout(300); ck('Anschluss: Rückgängig', len(rparts()) == n0)
        # ---------------- D2.5: Loeschen ueber den Dialog "Endflaeche aufteilen" (liegt UEBER diesem Dialog) ----------------
        pg.evaluate("() => localStorage.clear()"); pg.reload(); pg.wait_for_timeout(1700)
        pg.locator('.fab').click(); pg.wait_for_timeout(300); pg.get_by_text('Bestellung 1').first.click(); pg.wait_for_timeout(400); pg.get_by_text('Fertig').click()
        sel = pg.locator('select').filter(has_text='Start rund')
        (sel if sel.count() else pg.locator('select').filter(has_text='Start eckig')).select_option('eckig'); pg.wait_for_timeout(300)
        pg.locator('.isotypes button', has_text='Gerade').first.click(); pg.wait_for_timeout(300)
        pg.locator('.isotypes button', has_text='Enddeckel').first.click(); pg.wait_for_timeout(300)
        pg.get_by_text('Ausschnitt eckig').click(); pg.wait_for_timeout(300); pg.get_by_role('button', name='↖').click(); pg.wait_for_timeout(400)
        pg.get_by_text('Hier anschließen').click(); pg.wait_for_timeout(300)
        pg.locator('.isotypes button', has_text='Gerade').first.click(); pg.wait_for_timeout(500)
        eparts = lambda: len(ls()['projects'][0]['orders'][0]['isos'][0]['parts'])
        e0 = eparts()
        pg.get_by_text('Teileliste Isometrie A').click(); pg.wait_for_timeout(200); pg.locator('tbody tr').nth(1).click(); pg.wait_for_timeout(300)
        pg.get_by_text('Endfläche aufteilen').first.click(); pg.wait_for_timeout(400)
        pg.locator('.endrow .danger').first.click(); pg.wait_for_timeout(300)
        c = pg.locator('.confirm')
        ck('Endfläche-Dialog: Rückfrage liegt sichtbar darüber', c.count() == 1 and c.is_visible() and 'Position 2' in c.inner_text() and '1 abhängiges Bauteil' in c.inner_text(), c.inner_text() if c.count() else '')
        ck('Endfläche-Dialog: vor Bestätigung nichts gelöscht', eparts() == e0)
        c.get_by_role('button', name='Abbrechen').click(); pg.wait_for_timeout(200); ck('Endfläche-Dialog: Abbrechen lässt alles', eparts() == e0 and pg.locator('.endrow').count() == 1)
        pg.locator('.endrow .danger').first.click(); pg.wait_for_timeout(200); pg.get_by_role('button', name='Endgültig löschen').click(); pg.wait_for_timeout(400)
        ck('Endfläche-Dialog: Bestätigen löscht Enddeckel samt Folgeteil', eparts() == e0 - 2, (e0, eparts()))
        b.close()
finally:
    srv.terminate()
bad = [n for n, ok in res if not ok]
print('%d von %d Prüfungen bestanden' % (len(res) - len(bad), len(res))); print(errs)
