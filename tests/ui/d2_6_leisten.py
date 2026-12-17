# Phase D2.6: untere Werkzeugleiste (Touch-Scrollen, Antippen, Ziehen), Zeichenflaeche bei verschiedenen Bildschirmen,
# Rueckkehr aus Dialogen. Chromium mit Touch-Emulation – ersetzt KEINEN Test auf dem Geraet (Statusleiste/Navigationsleiste
# gehoeren zum Android-System und sind im Browser nicht vorhanden).
import subprocess, time, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '.build', 'ui-out'); os.makedirs(OUT, exist_ok=True)
from playwright.sync_api import sync_playwright
DIST = os.environ.get('ISOLAB_DIST') or os.path.join(HERE, '..', '..', 'dist')
MESSEN = os.environ.get('ISOLAB_MESSEN') == '1'   # nur messen (z. B. gegen den Stand vor D2.6), keine Pruefungen auswerten
srv = subprocess.Popen(['python3', '-m', 'http.server', '4173'], cwd=DIST, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)

def straight(i, frm, ln, turn='+x'): return {'id': i, 'type': 'straight', 'from': frm, 'turn': turn, 'len': ln}
ISO = {'id': 'i1', 'name': 'A', 'kind': 'eckig', 'size': {'w': 400, 'h': 300}, 'sheet': 'verzinkt', 'note': '', 'parts': [straight('p1', 'start', 1000, '+z'), straight('p2', 'p1:a', 500)]}
DATA = {'schema': 1, 'projects': [{'id': 'pr', 'name': 'Test', 'ort': '', 'kanalSet': True, 'upd': 1, 'orders': [{'id': 'o1', 'name': 'Bestellung 1', 'nr': '', 'date': '2026-12-01', 'lieferant': '', 'status': 'offen', 'upd': 1, 'isos': [ISO], 'cur': 'i1'}]}]}
res = []; errs = []
def ck(name, ok, info=''):
    res.append((name, bool(ok))); print(('OK   ' if ok else 'FAIL ') + name + ((' | ' + str(info)) if info and not ok else ''))

MEASURE = """() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, sw: e.scrollWidth, cw: e.clientWidth, sl: e.scrollLeft }; };
  const pal = document.querySelector('.palette .isotypes'); const btns = [...document.querySelectorAll('.palette .pbtn')];
  const last = btns[btns.length - 1]; const lb = last ? last.getBoundingClientRect() : null; const pb = pal.getBoundingClientRect();
  return { vw: innerWidth, vh: innerHeight, cv: r('.isocv'), cb: r('.isocv-btns'), top: r('.top'), tabs: r('.isotabs'), pal: r('.palette'), isotypes: r('.palette .isotypes'), nbtn: btns.length,
           lastRight: lb && lb.right, palRight: pb.right, docScrollX: document.documentElement.scrollWidth > innerWidth };
}"""
def swipe(cdp, x0, y0, x1, y1, steps=8):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
    for i in range(1, steps + 1):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + (x1 - x0) * i / steps, 'y': y0 + (y1 - y0) * i / steps}]}); time.sleep(0.02)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
VIEWS = [('320x568 Hochformat', 320, 568), ('360x740 Hochformat', 360, 740), ('412x915 Hochformat', 412, 915), ('740x360 Querformat', 740, 360), ('892x412 Querformat', 892, 412), ('800x1280 Tablet hoch', 800, 1280)]
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True, device_scale_factor=2); pg = ctx.new_page()
        cdp = ctx.new_cdp_session(pg)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:4173'); pg.wait_for_timeout(300)
        pg.evaluate("v => localStorage.setItem('isolab.proj.v1', v)", json.dumps(DATA)); pg.reload(); pg.wait_for_timeout(1700)
        pg.locator('.pcard .hmain').tap(); pg.wait_for_timeout(300); pg.locator('.ocard .hmain').first.tap(); pg.wait_for_timeout(900)
        parts = lambda: len(json.loads(pg.evaluate("() => localStorage.getItem('isolab.proj.v1')"))['projects'][0]['orders'][0]['isos'][0]['parts'])
        print('== Messung je Anzeige (Zeichenflaeche = .isocv) ==')
        for name, w, h in VIEWS:
            pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(500)
            m = pg.evaluate(MEASURE); cv = m['cv']
            print(f"{name:22} Zeichenflaeche {cv['w']:.0f}x{cv['h']:.0f} = {100*cv['w']*cv['h']/(w*h):.0f}% | Kopf {m['top']['h']:.0f}px, Blaetter {m['tabs']['h']:.0f}px, Leiste {m['pal']['h']:.0f}px | Leiste scrollbar: {m['isotypes']['sw'] > m['isotypes']['cw']}")
            if MESSEN: continue
            ck(f'{name}: Werkzeugleiste vollstaendig im Bild (unterer Rand <= Anzeigehoehe)', m['pal']['b'] <= h + 0.5 and m['pal']['t'] >= 0, m['pal'])
            ck(f'{name}: Zeichenflaeche nutzt Platz (>= 35% der Anzeige)', cv['w'] * cv['h'] >= 0.35 * w * h, cv)
            ck(f'{name}: Seite scrollt nicht seitlich', not m['docScrollX'])
            ck(f'{name}: Ansichts-Schaltflaechen liegen innerhalb der Zeichenflaeche', m['cb']['b'] <= cv['b'] + 0.5 and m['cb']['l'] >= cv['l'] - 0.5, (m['cb'], cv))
            pg.evaluate("() => { const e = document.querySelector('.palette .isotypes'); e.scrollLeft = e.scrollWidth; }"); pg.wait_for_timeout(150)
            m2 = pg.evaluate(MEASURE)
            ck(f'{name}: letztes Werkzeug nach Scrollen vollstaendig erreichbar', m2['lastRight'] <= m2['palRight'] + 1, (m2['lastRight'], m2['palRight']))
            pg.evaluate("() => { document.querySelector('.palette .isotypes').scrollLeft = 0; }")
        if not MESSEN:
            # ---- Touch-Verhalten der Werkzeugleiste (360x740) ----
            pg.set_viewport_size({'width': 360, 'height': 740}); pg.wait_for_timeout(400)
            pb = pg.locator('.palette .pbtn').nth(1).bounding_box(); cy = pb['y'] + pb['height'] / 2; cx = pb['x'] + pb['width'] / 2
            n0 = parts()
            swipe(cdp, cx + 80, cy, cx - 120, cy); pg.wait_for_timeout(400)
            sl = pg.evaluate("() => document.querySelector('.palette .isotypes').scrollLeft")
            ck('Wischen AUF einem Werkzeug scrollt die Leiste horizontal', sl > 20, sl)
            ck('Wischen fuegt kein Bauteil hinzu', parts() == n0, (n0, parts()))
            pg.evaluate("() => { document.querySelector('.palette .isotypes').scrollLeft = 0; }"); pg.wait_for_timeout(150)
            pg.locator('.palette .pbtn').first.tap(); pg.wait_for_timeout(400)
            ck('Antippen fuegt weiterhin ein Bauteil an', parts() == n0 + 1, (n0, parts()))
            # Ziehen (senkrecht) in die Zeichenflaeche
            n1 = parts(); pb = pg.locator('.palette .pbtn').first.bounding_box(); cv = pg.evaluate(MEASURE)['cv']
            swipe(cdp, pb['x'] + pb['width'] / 2, pb['y'] + pb['height'] / 2, cv['l'] + cv['w'] / 2, cv['t'] + cv['h'] / 2, steps=14); pg.wait_for_timeout(500)
            ck('Ziehen aus der Leiste in die Zeichenflaeche fuegt ein Bauteil an', parts() == n1 + 1, (n1, parts()))
            pg.screenshot(path=OUT + '/d2_6_hoch.png')
            # ---- Dialoge: Rueckkehr zur Hauptansicht ----
            before = pg.evaluate(MEASURE)
            pg.get_by_text('Kanalaufbau').first.tap(); pg.wait_for_timeout(500)
            ck('Dialog „Kanalaufbau“ geoeffnet', pg.locator('.modal').count() >= 1)
            pg.get_by_role('button', name='Fertig').first.tap(); pg.wait_for_timeout(500)
            after = pg.evaluate(MEASURE)
            ck('Nach dem Dialog: Zeichenflaeche und Werkzeugleiste unveraendert', abs(before['cv']['h'] - after['cv']['h']) < 1 and abs(before['pal']['b'] - after['pal']['b']) < 1 and pg.locator('.modal').count() == 0, (before['cv'], after['cv']))
            # 3D-Ansicht und zurueck: Flaeche wird neu berechnet
            pg.get_by_text('3D', exact=True).first.tap(); pg.wait_for_timeout(1500)
            c3 = pg.evaluate("() => { const e = document.querySelector('.iso3d canvas'); return e ? [e.clientWidth, e.clientHeight] : null; }")
            ck('3D-Flaeche hat die Groesse des Zeichenbereichs', c3 and c3[0] > 300 and c3[1] > 200, c3)
            pg.set_viewport_size({'width': 740, 'height': 360}); pg.wait_for_timeout(700)
            c3b = pg.evaluate("() => { const e = document.querySelector('.iso3d canvas'); return e ? [e.clientWidth, e.clientHeight] : null; }")
            ck('3D-Flaeche passt sich beim Drehen (Querformat) an', c3b and c3b != c3 and c3b[1] <= 360, (c3, c3b))
            pg.get_by_text('2D Isometrie').first.tap(); pg.wait_for_timeout(1500)
            pg.screenshot(path=OUT + '/d2_6_quer.png')
            m = pg.evaluate(MEASURE)
            ck('Querformat: nach Rueckkehr in 2D Leiste im Bild, Zeichnung >= 35%', m['pal']['b'] <= 360.5 and m['cv']['w'] * m['cv']['h'] >= 0.35 * 740 * 360, m['cv'])
        ck('Keine Seitenfehler', not errs, errs)
        b.close()
finally: srv.kill()
if not MESSEN:
    print(f"{sum(1 for _, o in res if o)} von {len(res)} Prüfungen bestanden")
print(errs)
