import subprocess,time
import os; HERE=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(HERE,'..','.build','ui-out'); DATA=os.path.join(HERE,'data'); os.makedirs(OUT,exist_ok=True)  # Pfade fuer das Projekt (einzige Aenderung am Original)
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','4173'],cwd=os.path.join(HERE,'..','..','dist'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(1)
try:
  with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':1300,'height':850},accept_downloads=True)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:4173');pg.wait_for_timeout(1700)
    pg.locator('.fab').click();pg.wait_for_timeout(300)
    pg.get_by_text('Bestellung 1').first.click();pg.wait_for_timeout(400)
    pg.get_by_text('Fertig').click()
    pg.locator('.isobox .row').filter(has_text='Isometrie').first.locator('select').select_option('eckig');pg.wait_for_timeout(300)
    pg.locator('.isotypes button',has_text='Gerade').first.click();pg.wait_for_timeout(300)
    btn=pg.locator('.isotypes button',has_text='Stutzen').first
    bb=btn.bounding_box()
    pg.mouse.move(bb['x']+20,bb['y']+20);pg.mouse.down()
    pg.mouse.move(500,300,steps=8);pg.mouse.move(520,340,steps=5);pg.wait_for_timeout(400)
    pg.screenshot(path=OUT+'/m1.png',clip={'x':0,'y':100,'width':920,'height':650})
    pg.mouse.up();pg.wait_for_timeout(500)
    pg.screenshot(path=OUT+'/m2.png')
    inp=pg.get_by_text('Neigungswinkel').locator('xpath=..').locator('input').first
    inp.fill('45');inp.press('Enter');pg.wait_for_timeout(600)
    pg.screenshot(path=OUT+'/m7.png')
    pg.locator('.chk input').first.check()
    with pg.expect_download() as dd: pg.get_by_role('button',name='PDF A',exact=True).click()
    dd.value.save_as(OUT+'/m9.pdf')
    pg.get_by_text('3D',exact=True).first.click();pg.wait_for_timeout(1200)
    pg.screenshot(path=OUT+'/m8.png')
    print(errs);b.close()
finally: srv.kill()
