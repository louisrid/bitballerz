from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess,time,urllib.request,urllib.error,json,base64,mimetypes,re
root=Path(__file__).resolve().parent.parent;out=root/'test-results';out.mkdir(exist_ok=True)
server=subprocess.Popen(['node','tests/preview.mjs'],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT);url='http://127.0.0.1:18773/'
try:
 for _ in range(30):
  try:urllib.request.urlopen(url,timeout=1);break
  except:time.sleep(.1)
 # The managed browser does not permit local navigation. Fulfil API calls through
 # the real local Node handler and mount exactly the static SVG/HTML/JS geometry.
 assets={}
 for p in (root/'assets').rglob('*'):
  if p.is_file() and p.suffix in ['.svg','.webp','.png'] and p.name!='type.svg':
   mime=mimetypes.guess_type(p.name)[0];assets[p.name]='data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode()
 css=(root/'src/typography.css').read_text()+(root/'src/style.css').read_text();html=(root/'index.html').read_text();sprite=(root/'assets/ui/type.svg').read_text().replace('<svg xmlns=','<svg style="position:absolute;width:0;height:0;overflow:hidden" xmlns=',1)
 for name,data in assets.items():
  for source in ['../assets/images/','./assets/images/','../assets/ui/','./assets/ui/','./assets/icons/']:
   html=html.replace(source+name+'?v=35',data).replace(source+name+'"',data+'"');css=css.replace(source+name+'?v=35',data)
 html=re.sub(r'<link[^>]+(?:rel="manifest"|rel="apple-touch-icon"|rel="icon"|rel="preload"|rel="modulepreload")[^>]*>','',html);html=html.replace('<link rel="stylesheet" href="./src/style.css?v=35">','<style>'+css+'</style>')
 html=html.replace('<link rel="stylesheet" href="./src/typography.css?v=35">','');html=html.replace('<body>','<body>'+sprite)
 src='\n'.join(re.sub(r'^import .*?;\n','',re.sub(r'^export\s+','', (root/f'src/{name}').read_text(),flags=re.M),flags=re.M) for name in ['badges.mjs','type-meta.mjs','type-art.mjs','typography.mjs','practice.mjs'])
 js=(root/'src/game.js').read_text();js=re.sub(r'^import .*?;\n','',js,flags=re.M)
 js=js.replace('const asset=name=>`./assets/ui/${name}.svg?v=${VERSION}`;',"const asset=name=>name==='type'?'':__ASSETS[name+'.svg'];").replace('const image=name=>`./assets/images/${name}?v=${VERSION}`;',"const image=name=>__ASSETS[name];").replace("if('serviceWorker'in navigator)","if(false)").replace('crypto.randomUUID()+crypto.randomUUID().replaceAll(\'-\',\'\')',"('local-test-nonce-'+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2))")
 base=html.replace('<script type="module" src="./src/game.js?v=35"></script>','<script type="module">const __ASSETS='+json.dumps(assets)+';'+src+'\n'+js+'</script>')
 class Client:
  def __init__(self):self.cookie='';self.storage={}
  def call(self,body):
   req=urllib.request.Request(url+'api/club',data=body.encode(),method='POST',headers={'Origin':url.rstrip('/'),'Content-Type':'application/json','Cookie':self.cookie})
   try:r=urllib.request.urlopen(req,timeout=4)
   except urllib.error.HTTPError as exc:r=exc
   if r.headers.get('Set-Cookie'):self.cookie=r.headers.get('Set-Cookie').split(';')[0]
   return {'status':r.status,'body':r.read().decode()}
  def open(self,browser,viewport,touch=True):
   ctx=browser.new_context(viewport=viewport,is_mobile=touch,has_touch=touch,device_scale_factor=1,service_workers='block');page=ctx.new_page();page.expose_function('__localApi',self.call);self.mount(page);return ctx,page
  def mount(self,page):
   setup='<script>window.__testStorage='+json.dumps(self.storage)+';Object.defineProperty(window,"localStorage",{value:{getItem:k=>window.__testStorage[k]??null,setItem:(k,v)=>window.__testStorage[k]=String(v),removeItem:k=>delete window.__testStorage[k]}});const oldFetch=window.fetch;window.fetch=async(url,opts)=>String(url)==="/api/club"?await __localApi(opts.body).then(r=>new Response(r.body,{status:r.status,headers:{"Content-Type":"application/json"}})):oldFetch(url,opts);</script>'
   page.set_content(base.replace('<body>','<body>'+setup,1),wait_until='load')
  def reload(self,page):self.storage=page.evaluate('window.__testStorage');self.mount(page)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);errors=[]
  a=Client();ctx,page=a.open(browser,{'width':390,'height':844});page.on('pageerror',lambda e:errors.append(str(e)));page.locator('#club-input').wait_for(timeout=12000);page.wait_for_timeout(500);page.screenshot(path=str(out/'01-name.png'))
  field=page.locator('#club-input');assert field.input_value();field.click();assert field.input_value()=='';assert field.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(255, 255, 255)';assert field.get_attribute('spellcheck')=='false';assert field.evaluate("e=>getComputedStyle(e).webkitTextFillColor")=='rgba(0, 0, 0, 0)';field.press_sequentially('Northbridge Athletic');assert field.input_value()=='Northbridge Athletic';assert page.locator('.letter-overlay svg use').count()>=19;field.blur();field.click();assert field.input_value()=='Northbridge Athletic';page.screenshot(path=str(out/'input-edited.png'));print('Input: first click clears suggestion, white background, thick weight, typed value retained: PASS',flush=True)
  page.locator('#random-name').click();assert field.input_value();field.click();assert field.input_value()==''
  page.locator('#club-input').fill('Northbridge Athletic');page.locator('#continue').click();page.locator('#badge-preview').wait_for();page.wait_for_timeout(250);page.screenshot(path=str(out/'02-badge.png'))
  page.locator('[data-cat="1"]').click();
  for _ in range(3):
   if page.locator('[data-choice="3"]').count(): break
   page.locator('#next-options').click()
  page.locator('[data-choice="3"]').click();page.locator('#header-back').click();assert page.locator('#club-input').input_value()=='Northbridge Athletic';page.locator('#continue').click();page.locator('#badge-preview').wait_for();page.locator('[data-cat="1"]').click();assert page.locator('[data-choice="3"]').get_attribute('aria-pressed')=='true';page.locator('[data-cat="2"]').click();
  for _ in range(3):
   if page.locator('[data-choice="2"]').count(): break
   page.locator('#next-options').click()
  page.locator('[data-choice="2"]').click();a.storage=page.evaluate('window.__testStorage');ctx.close();ctx,page=a.open(browser,{'width':390,'height':844});page.on('pageerror',lambda e:errors.append(str(e)));page.locator('#badge-preview').wait_for(timeout=12000);page.locator('[data-cat="2"]').click();assert page.locator('[data-choice="2"]').get_attribute('aria-pressed')=='true';page.locator('#continue').click();page.locator('#username-input').wait_for();page.locator('#username-input').fill('northbridge');page.wait_for_function("document.querySelector('#username-message')?.textContent==='Available'");page.screenshot(path=str(out/'03-username.png'));page.locator('#continue').click();page.locator('#friend-query').wait_for();page.wait_for_timeout(300);page.screenshot(path=str(out/'04-friends.png'));page.locator('#continue').click();page.locator('#start-match').wait_for();page.wait_for_timeout(400);page.screenshot(path=str(out/'05-home.png'))
  page.locator('#profile-link').click();page.locator('#club-account').wait_for();page.wait_for_timeout(260);page.screenshot(path=str(out/'06-profile.png'));page.locator('#club-account').click();page.locator('#generate-code').click();page.locator('#recovery-value').wait_for();code=page.locator('#recovery-value').text_content();assert code.startswith('BB-')
  b=Client();ctx2,p2=b.open(browser,{'width':430,'height':932});p2.on('pageerror',lambda e:errors.append(str(e)));p2.locator('#restore-link').wait_for(timeout=12000);p2.locator('#restore-link').click();p2.locator('#recovery-input').fill(code);p2.locator('#continue').click();p2.locator('#start-match').wait_for();assert p2.locator('.identity .club').text_content()=='Northbridge Athletic';p2.locator('#profile-link').click();p2.locator('#edit-club').click();p2.locator('#edit-name').fill('Northbridge City');p2.locator('#continue').click();p2.locator('#edit-club').wait_for();a.storage=page.evaluate('window.__testStorage');ctx.close();ctx,page=a.open(browser,{'width':390,'height':844});page.on('pageerror',lambda e:errors.append(str(e)));page.locator('#start-match').wait_for(timeout=12000);assert page.locator('.identity .club').text_content()=='Northbridge City';page.locator('#start-match').click();page.locator('#match-pitch').wait_for();page.locator('#shoot').click();page.wait_for_timeout(900);page.screenshot(path=str(out/'07-practice.png'));page.on('dialog',lambda d:d.accept());page.locator('#header-back').click();page.locator('#start-match').wait_for();print('Full flow via local Node API bridge: PASS',errors,flush=True);assert not errors,errors
  a.storage=page.evaluate('window.__testStorage')
  for name,w,h,touch in [('small',320,568,True),('large',430,932,True),('desktop',1440,900,False),('short-desktop',1024,440,False)]:
   c,q=a.open(browser,{'width':w,'height':h},touch);q.locator('#start-match').wait_for(timeout=12000);data=q.evaluate('''()=>{const r=e=>e.getBoundingClientRect(),g=r(document.querySelector('#game')),b=r(document.querySelector('#start-match')),l=r(document.querySelector('.wordmark'));return {frame:[g.x,g.y,g.width,g.height],footer:[b.x,b.y,b.width,b.height],logo:[l.x,l.y,l.width,l.height],bodyWidth:document.body.scrollWidth,bodyHeight:document.body.scrollHeight,innerWidth,innerHeight}}''');print(name,data,flush=True);assert data['footer'][1]+data['footer'][3]<=data['frame'][1]+data['frame'][3]+1;assert data['logo'][0]+data['logo'][2]<=data['frame'][0]+data['frame'][2]+1;assert data['bodyWidth']<=w+1;q.screenshot(path=str(out/f'{name}.png'));c.close()
  g=browser.new_page(viewport={'width':1050,'height':800});gallery=(root/'gallery.html').read_text().replace("import {SHAPES,SYMBOLS,PALETTES,PATTERNS,PRESETS,renderBadge} from './src/badges.mjs?v=35';",re.sub(r'^export\s+','',(root/'src/badges.mjs').read_text(),flags=re.M));gallery=gallery.replace('<link rel="stylesheet" href="./src/typography.css?v=35">','<style>'+(root/'src/typography.css').read_text()+'</style>').replace('<body>','<body>'+sprite);gallery=gallery.replace("import {paintFixedLabels,startTypography} from './src/typography.mjs?v=35';",re.sub(r'^import .*?;\n','',re.sub(r'^export\s+','',(root/'src/type-meta.mjs').read_text()+'\n'+(root/'src/type-art.mjs').read_text()+'\n'+(root/'src/typography.mjs').read_text(),flags=re.M),flags=re.M)).replace('startTypography(document.body);',"startTypography(document.body,'');");g.set_content(gallery);g.locator('.size-row').first.wait_for();assert g.locator('article').count()==87;assert g.locator('.size-row svg.crest, .size-row svg:not(.fixed-label svg)').count()==120;g.screenshot(path=str(out/'08-gallery.png'),full_page=True);browser.close();print('Gallery: 87 components/presets, 120 size previews rendered',flush=True)
finally:server.terminate();server.wait(timeout=5)
