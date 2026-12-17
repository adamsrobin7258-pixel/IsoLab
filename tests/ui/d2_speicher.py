# Phase D2.1-D2.3 im Browser: Migration beim Start, Speicher voll (Banner, nichts geht verloren), Sicherungsdatei,
# beschaedigte/unvollstaendige Dateien, Wiederherstellung (Abbrechen / Ersetzen), Sicherheitskopie.
import subprocess, time, json, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '.build', 'ui-out'); os.makedirs(OUT, exist_ok=True)
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3', '-m', 'http.server', '4173'], cwd=os.path.join(HERE, '..', '..', 'dist'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)

def iso(i):
    return {'id': 'i' + i, 'name': 'A', 'kind': 'eckig', 'size': {'w': 400, 'h': 300}, 'sheet': 'verzinkt', 'note': '', 'parts': [{'id': 'p1', 'type': 'straight', 'from': 'start', 'turn': '+z', 'len': 1000}, {'id': 'p2', 'type': 'elbow', 'from': 'p1:a', 'turn': '+x', 'angle': 90}]}
def proj(i, name, status='offen'):
    return {'id': 'p' + i, 'name': name, 'ort': '', 'kanalSet': True, 'upd': 1000 + int(i), 'orders': [{'id': 'o' + i, 'name': 'Bestellung 1', 'nr': '', 'date': '2026-12-01', 'lieferant': '', 'status': status, 'upd': 1, 'isos': [iso(i)], 'cur': 'i' + i}]}
V0 = {'projects': [proj('1', 'Alpha', 'gesendet'), proj('2', 'Beta')]}  # Schema 0 (ohne Versionsmarke), Status "gesendet"
res = []
def ck(name, ok, info=''):
    res.append((name, bool(ok)))
    print(('OK   ' if ok else 'FAIL ') + name + ((' | ' + str(info)) if info and not ok else ''))
errs = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1100, 'height': 800}, accept_downloads=True); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:4173'); pg.wait_for_timeout(300)
        pg.evaluate("v => localStorage.setItem('isolab.proj.v1', v)", json.dumps(V0)); raw0 = json.dumps(V0)
        pg.reload(); pg.wait_for_timeout(1700)
        ls = lambda k: pg.evaluate("k => localStorage.getItem(k)", k)
        # --- D2.3 Migration beim Start
        d = json.loads(ls('isolab.proj.v1'))
        ck('Migration: Schema 1 gespeichert', d.get('schema') == 1)
        ck('Migration: gesendet -> bestellt', d['projects'][0]['orders'][0]['status'] == 'bestellt')
        bak = json.loads(ls('isolab.proj.v1.bak') or 'null')
        ck('Migration: Sicherheitskopie = alter Stand', bak and bak['raw'] == raw0)
        ck('Migration: Hinweis sichtbar', pg.locator('.savebanner .sb.info').count() == 1, pg.locator('.savebanner').all_inner_texts())
        pg.screenshot(path=OUT + '/d2_1_migration.png')
        pg.locator('.savebanner .sb.info button', has_text='OK').click(); pg.wait_for_timeout(150)
        ck('Hinweis wegklickbar', pg.locator('.savebanner').count() == 0)
        pg.reload(); pg.wait_for_timeout(1700); ck('Zweiter Start: keine erneute Migration', pg.locator('.savebanner').count() == 0)
        # --- D2.1 Speicher voll im Editor
        pg.locator('.pcard .hmain', has_text='Alpha').click(); pg.wait_for_timeout(300)
        pg.locator('.ocard .hmain').first.click(); pg.wait_for_timeout(600)
        n_before = len(json.loads(ls('isolab.proj.v1'))['projects'][0]['orders'][0]['isos'][0]['parts'])
        pg.evaluate("""() => { window.__full = true; const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (window.__full && k === 'isolab.proj.v1') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); return o.call(this, k, v); }; }""")
        pg.get_by_role('button', name=re.compile('Gerader Kanal|Gerade', re.I)).first.click(); pg.wait_for_timeout(400)
        ck('Voll: Fehlerbanner sichtbar', pg.locator('.savebanner .sb.err').count() == 1)
        t = pg.locator('.savebanner .sb.err').inner_text() if pg.locator('.savebanner .sb.err').count() else ''
        ck('Voll: Text nennt Grund und Folge', 'Gerätespeicher ist voll' in t and 'nicht sicher gespeichert' in t, t)
        ck('Voll: gespeicherter Stand unverändert', len(json.loads(ls('isolab.proj.v1'))['projects'][0]['orders'][0]['isos'][0]['parts']) == n_before)
        pg.screenshot(path=OUT + '/d2_2_voll.png')
        pg.get_by_role('button', name=re.compile('Gerader Kanal|Gerade', re.I)).first.click(); pg.wait_for_timeout(300)  # weitere Eingabe trotz Fehler
        pg.locator('.savebanner .sb.err button', has_text='Ausblenden').click(); pg.wait_for_timeout(150)
        ck('Voll: ausgeblendet bleibt ein roter Hinweis', pg.locator('.savepill').count() == 1)
        pg.evaluate("() => { window.__full = false; }")
        pg.get_by_role('button', name=re.compile('Gerader Kanal|Gerade', re.I)).first.click(); pg.wait_for_timeout(300)
        n_after = len(json.loads(ls('isolab.proj.v1'))['projects'][0]['orders'][0]['isos'][0]['parts'])
        ck('Wieder Platz: ALLE Eingaben (auch die während des Fehlers) gespeichert', n_after == n_before + 3, (n_before, n_after))
        ck('Wieder Platz: Meldung verschwindet', pg.locator('.savebanner .sb.err').count() == 0 and pg.locator('.savepill').count() == 0)
        # --- D2.2 Sicherung
        pg.get_by_role('button', name=re.compile('Projekte|←')).first.click() if pg.get_by_role('button', name=re.compile('←')).count() else None
        pg.wait_for_timeout(300)
        # zurück bis zur Projektliste
        for _ in range(3):
            if pg.get_by_role('button', name=re.compile('Sicherung')).count(): break
            bt = pg.locator('header.top button').first
            if bt.count(): bt.click(); pg.wait_for_timeout(300)
        pg.get_by_role('button', name=re.compile('Sicherung')).click(); pg.wait_for_timeout(200)
        ck('Dialog Datensicherung', pg.locator('.bkdlg h3', has_text='Datensicherung').count() == 1)
        ck('Vorherige Kopie angeboten (Migration)', pg.get_by_role('button', name=re.compile('Vorherigen Stand')).count() == 1)
        with pg.expect_download() as dl: pg.get_by_role('button', name='Alle Projekte als Datei sichern').click()
        fn = dl.value.suggested_filename; path = OUT + '/' + fn; dl.value.save_as(path); txt = open(path, encoding='utf-8').read(); bk = json.loads(txt)
        ck('Sicherungsdatei: Name mit Datum', re.match(r'IsoLab_Sicherung_\d{8}_\d{4}\.json', fn), fn)
        ck('Sicherungsdatei: Format/Prüfsumme/Zählung', bk['format'] == 'isolab-sicherung' and len(bk['sha256']) == 64 and bk['counts']['projects'] == 2, bk.get('counts'))
        # Zustand ändern: Projekt Beta löschen
        pg.wait_for_timeout(300)
        pg.locator('.pcard', has_text='Beta').locator('.more').click(); pg.get_by_text('Löschen').click(); pg.get_by_text('Wirklich löschen?').click(); pg.wait_for_timeout(300)
        ck('Beta gelöscht', pg.locator('.pcard', has_text='Beta').count() == 0)
        cur = ls('isolab.proj.v1')
        def imp(file, via='dialog'):
            pg.get_by_role('button', name=re.compile('Sicherung')).click(); pg.wait_for_timeout(150)
            pg.locator('.bkdlg input[type=file]').set_input_files(file); pg.wait_for_timeout(500)
        # beschädigt: ein Zeichen geändert
        bad = OUT + '/d2_beschaedigt.json'; open(bad, 'w', encoding='utf-8').write(txt.replace('Alpha', 'Alpho'))
        imp(bad); tt = pg.locator('.toast').inner_text() if pg.locator('.toast').count() else ''
        ck('Beschädigte Datei: abgelehnt mit Prüfsummen-Meldung', 'Prüfsumme' in tt and pg.locator('.bkdlg').count() == 0, tt)
        ck('Beschädigte Datei: Bestand unverändert', ls('isolab.proj.v1') == cur)
        trunc = OUT + '/d2_abgeschnitten.json'; open(trunc, 'w', encoding='utf-8').write(txt[: len(txt) // 2])
        pg.wait_for_timeout(2600); imp(trunc); tt = pg.locator('.toast').inner_text() if pg.locator('.toast').count() else ''
        ck('Unvollständige Datei: abgelehnt', ('beschädigt' in tt or 'unvollständig' in tt) and ls('isolab.proj.v1') == cur, tt)
        pg.wait_for_timeout(2600)
        # gültig: Dialog -> Abbrechen
        imp(OUT + '/' + fn)
        ck('Wiederherstellungsdialog mit Zählung und Prüfsummen-Hinweis', pg.locator('.bkdlg h3', has_text='Sicherung wiederherstellen').count() == 1 and 'Prüfsumme in Ordnung' in pg.locator('.bkdlg').inner_text() and '2 Projekte' in pg.locator('.bkdlg').inner_text())
        pg.screenshot(path=OUT + '/d2_3_restore.png')
        pg.get_by_role('button', name='Abbrechen').click(); pg.wait_for_timeout(200)
        ck('Abbrechen: nichts verändert', ls('isolab.proj.v1') == cur and pg.locator('.bkdlg').count() == 0)
        # Hinzufügen
        imp(OUT + '/' + fn); pg.get_by_role('button', name='Zu vorhandenen hinzufügen').click(); pg.wait_for_timeout(400)
        ck('Hinzufügen: alt + 2 neue Projekte', pg.locator('.pcard').count() == 3, pg.locator('.pcard').count())
        # Ersetzen
        pre = ls('isolab.proj.v1')
        imp(OUT + '/' + fn); pg.get_by_role('button', name='Alles ersetzen').click(); pg.wait_for_timeout(500)
        d = json.loads(ls('isolab.proj.v1'))
        ck('Ersetzen: genau die zwei gesicherten Projekte, ids wie in der Sicherung', [x['id'] for x in d['projects']] == ['p1', 'p2'] and pg.locator('.pcard').count() == 2, [x['id'] for x in d['projects']])
        ck('Ersetzen: Sicherheitskopie = Stand davor', json.loads(ls('isolab.proj.v1.bak'))['raw'] == pre)
        ck('Ersetzen: Status in Datei als „bestellt“ erhalten', d['projects'][0]['orders'][0]['status'] == 'bestellt')
        # Ersetzen scheitert (Speicher voll): alter Stand bleibt
        pre2 = ls('isolab.proj.v1')
        pg.evaluate("() => { window.__full = true; }")
        pg.locator('.pcard', has_text='Alpha').locator('.more').click(); pg.get_by_text('Löschen').click(); pg.get_by_text('Wirklich löschen?').click(); pg.wait_for_timeout(300)  # (Löschen scheitert beim Speichern -> Banner)
        ck('Löschen bei vollem Speicher: Fehler wird gemeldet', pg.locator('.savebanner .sb.err').count() == 1 and ls('isolab.proj.v1') == pre2)
        imp(OUT + '/' + fn); pg.get_by_role('button', name='Alles ersetzen').click(); pg.wait_for_timeout(500)
        tt = pg.locator('.toast').inner_text() if pg.locator('.toast').count() else ''
        ck('Wiederherstellung bei vollem Speicher scheitert sichtbar, Stand unverändert', 'fehlgeschlagen' in tt and 'unverändert' in tt and ls('isolab.proj.v1') == pre2, tt)
        pg.screenshot(path=OUT + '/d2_4_fehler.png')
        pg.evaluate("() => { window.__full = false; }")
        # Kopie zurückholen
        pg.get_by_role('button', name=re.compile('Sicherung')).click(); pg.get_by_role('button', name=re.compile('Vorherigen Stand')).click(); pg.wait_for_timeout(200)
        ck('Dialog für Sicherheitskopie', 'Sicherheitskopie vom' in pg.locator('.bkdlg').inner_text())
        pg.get_by_role('button', name='Alles ersetzen').click(); pg.wait_for_timeout(500)
        ck('Zurückgeholt', json.loads(ls('isolab.proj.v1'))['projects'][0]['id'] in ('p1',) )
        # Neustart: gleicher Stand
        before = ls('isolab.proj.v1'); pg.reload(); pg.wait_for_timeout(1700)
        ck('Nach Neustart derselbe Stand', ls('isolab.proj.v1') == before and pg.locator('.pcard').count() == len(json.loads(before)['projects']))
        b.close()
finally:
    srv.terminate()
bad = [n for n, ok in res if not ok]
print('%d von %d Prüfungen bestanden' % (len(res) - len(bad), len(res)))
print(errs)
