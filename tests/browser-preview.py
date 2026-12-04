import os
from pathlib import Path
from browser_support import OUT, assert_match_focus_frame, assert_phone_frame
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright
import json, re
root=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root/'dist')); Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/match-preview.html'
results=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('BITBALLERZ_TEST_BROWSER'),headless=True,args=['--no-sandbox'])
  for w,h in [(390,844),(320,568),(1440,900),(844,430)]:
   page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1)
   errors=[]; page.on('pageerror',lambda err: errors.append(str(err)))
   page.goto(url,wait_until='domcontentloaded'); page.wait_for_function("document.querySelector('#minute').textContent !== 'loading'",timeout=30000)
   assert page.locator('#error').is_hidden(),page.locator('#error').text_content()
   assert_phone_frame(page)
   assert re.fullmatch(r'\d+ : \d+',page.locator('#score').text_content())
   assert page.locator('#pitch').is_visible()
   assert not page.locator('#character, img[src*="guide.webp"]').count()
   page.locator('[data-page=squad]').click();assert page.locator('#content .item').count()==18
   page.locator('#back').click();page.locator('[data-page=league]').click();page.select_option('#division-select','League Two');assert page.locator('#club-options button').count()==24
   page.locator('#club-options button').first.click();assert page.locator('#home').is_visible()
   page.locator('[data-page=squad]').click();page.locator('[data-player]').first.click()
   assert page.locator('.attribute meter').count() >= 3
   page.locator('#back').click();assert page.locator('#content .item').count()==18
   page.locator('#back').click();page.locator('#fixture-view').click();assert page.locator('#match-focus').is_visible();assert page.locator('#match-focus #pitch').count()==1
   assert_match_focus_frame(page)
   if w==1440 and page.locator('#match-device-fullscreen').is_visible():
    page.locator('#match-device-fullscreen').click()
    page.wait_for_function("document.fullscreenElement?.id === 'match-focus-surface'")
    assert_match_focus_frame(page)
    page.locator('#match-device-fullscreen').click()
    page.wait_for_function('document.fullscreenElement === null')
   page.locator('#match-focus-close').click();assert page.locator('#home #pitch').count()==1
   page.locator('#fixture-view').click();page.locator('#match-focus-stats').click();assert page.locator('.match-stats div').count()==4
   page.locator('#back').click();assert page.locator('#home').is_visible()
   assert not errors,errors
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   results.append({'viewport':[w,h],'navigation':'PASS','score':page.locator('#score').text_content(),'errors':errors})
   if w==390:
    OUT.mkdir(exist_ok=True)
    page.screenshot(path=str(OUT/'exhibition-mobile.png'))
   page.close()
  browser.close()
finally:server.shutdown()
print(json.dumps(results,indent=2))
