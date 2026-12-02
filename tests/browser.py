from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, time, json, urllib.request
root=Path(__file__).resolve().parent.parent
out=root/'test-results';out.mkdir(exist_ok=True)
server=subprocess.Popen(['node','tests/preview.mjs'],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
url='http://127.0.0.1:18773/'
try:
 for _ in range(30):
  try: urllib.request.urlopen(url,timeout=1);break
  except:time.sleep(.1)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1,service_workers='allow')
  page=ctx.new_page(); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(url,wait_until='domcontentloaded');page.locator('#club-input').wait_for(timeout=15000)
  page.screenshot(path=str(out/'01-name.png'));page.locator('#club-input').fill('Northbridge Athletic');page.locator('#continue').click();page.locator('#badge-preview').wait_for(timeout=10000);page.wait_for_timeout(400);page.screenshot(path=str(out/'02-badge.png'))
  page.locator('[data-cat="1"]').click();
  for _ in range(3):
   if page.locator('[data-choice="3"]').count(): break
   page.locator('#next-options').click()
  page.locator('[data-choice="3"]').click();page.locator('#header-back').click();assert page.locator('#club-input').input_value()=='Northbridge Athletic';page.locator('#continue').click();page.locator('#badge-preview').wait_for();page.locator('[data-cat="1"]').click();assert page.locator('[data-choice="3"]').get_attribute('aria-pressed')=='true';page.locator('[data-cat="2"]').click();
  for _ in range(3):
   if page.locator('[data-choice="2"]').count(): break
   page.locator('#next-options').click()
  page.locator('[data-choice="2"]').click();page.reload();page.locator('#badge-preview').wait_for(timeout=12000);page.locator('[data-cat="2"]').click();assert page.locator('[data-choice="2"]').get_attribute('aria-pressed')=='true';page.locator('#continue').click();page.locator('#username-input').wait_for();page.locator('#username-input').fill('northbridge');page.wait_for_function("document.querySelector('#username-message')?.textContent==='Available'");page.screenshot(path=str(out/'03-username.png'));page.locator('#continue').click();page.locator('#friend-query').wait_for();page.wait_for_timeout(300);page.screenshot(path=str(out/'04-friends.png'));page.locator('#continue').click();page.locator('#start-match').wait_for();page.wait_for_timeout(700);page.screenshot(path=str(out/'05-home.png'))
  page.locator('#profile-link').click();page.locator('#club-account').wait_for();page.wait_for_timeout(260);page.screenshot(path=str(out/'06-profile.png'));page.locator('#club-account').click();page.locator('#generate-code').click();page.locator('#recovery-value').wait_for();code=page.locator('#recovery-value').text_content();assert code.startswith('BB-');
  # Recover from a distinct browser context; same permanent account, not a second profile.
  ctx2=browser.new_context(viewport={'width':430,'height':932},is_mobile=True,has_touch=True);p2=ctx2.new_page();p2.on('pageerror',lambda e:errors.append(str(e)));p2.goto(url);p2.locator('#restore-link').wait_for(timeout=15000);p2.locator('#restore-link').click();p2.locator('#recovery-input').fill(code);p2.locator('#continue').click();p2.locator('#start-match').wait_for();assert p2.locator('.identity .club').text_content()=='Northbridge Athletic';p2.locator('#profile-link').click();p2.locator('#edit-club').click();p2.locator('#edit-name').fill('Northbridge City');p2.locator('#continue').click();p2.locator('#edit-club').wait_for();page.reload();page.locator('#start-match').wait_for(timeout=15000);assert page.locator('.identity .club').text_content()=='Northbridge City';page.locator('#start-match').click();page.locator('#match-pitch').wait_for();page.locator('#shoot').click();page.wait_for_timeout(900);page.screenshot(path=str(out/'07-practice.png'));page.on('dialog',lambda d:d.accept());page.locator('#header-back').click();page.locator('#start-match').wait_for();
  print('FULL FLOW PASS: name, badge back, refresh, username, onboarding, recovery, cross-device change, practice start/shoot/leave; browser errors',errors,flush=True);assert not errors,errors
  # Same returning club in four additional sizes, full header + footer inside portrait game frame.
  state=ctx.storage_state()
  for name,w,h,touch in [('small',320,568,True),('large',430,932,True),('desktop',1440,900,False),('short-desktop',1024,440,False)]:
   c=browser.new_context(viewport={'width':w,'height':h},is_mobile=touch,has_touch=touch,storage_state=state);q=c.new_page();q.on('pageerror',lambda e:errors.append(str(e)));q.goto(url);q.locator('#start-match').wait_for(timeout=15000)
   data=q.evaluate('''()=>{const r=e=>e.getBoundingClientRect(),g=r(document.querySelector('#game')),b=r(document.querySelector('#start-match')),l=r(document.querySelector('.wordmark'));return {frame:[g.x,g.y,g.width,g.height],footer:[b.x,b.y,b.width,b.height],logo:[l.x,l.y,l.width,l.height],bodyWidth:document.body.scrollWidth,bodyHeight:document.body.scrollHeight,innerWidth,innerHeight}}''');print(name,data,flush=True);assert data['footer'][1]+data['footer'][3]<=data['frame'][1]+data['frame'][3]+1;assert data['logo'][0]+data['logo'][2]<=data['frame'][0]+data['frame'][2]+1;assert data['bodyWidth']<=w+1
   q.screenshot(path=str(out/f'{name}.png'));c.close()
  page.goto(url+'gallery.html');page.locator('.size-row').first.wait_for();assert page.locator('article').count()==87;assert page.locator('.size-row svg').count()==120;page.screenshot(path=str(out/'08-gallery.png'),full_page=True);assert not errors,errors;browser.close()
finally:
 server.terminate();server.wait(timeout=5)
