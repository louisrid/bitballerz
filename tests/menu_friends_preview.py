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
   html=html.replace(source+name+'?v=41',data).replace(source+name+'"',data+'"');css=css.replace(source+name+'?v=41',data)
 html=re.sub(r'<link[^>]+(?:rel="manifest"|rel="apple-touch-icon"|rel="icon"|rel="preload"|rel="modulepreload")[^>]*>','',html);html=html.replace('<link rel="stylesheet" href="./src/style.css?v=41">','<style>'+css+'</style>')
 html=html.replace('<link rel="stylesheet" href="./src/typography.css?v=41">','');html=html.replace('<body>','<body>'+sprite)
 src='\n'.join(re.sub(r'^import .*?;\n','',re.sub(r'^export\s+','', (root/f'src/{name}').read_text(),flags=re.M),flags=re.M) for name in ['badges.mjs','type-meta.mjs','type-art.mjs','typography.mjs','practice.mjs'])
 js=(root/'src/game.js').read_text();js=re.sub(r'^import .*?;\n','',js,flags=re.M)
 js=js.replace('const asset=name=>`./assets/ui/${name}.svg?v=${VERSION}`;',"const asset=name=>name==='type'?'':__ASSETS[name+'.svg'];").replace('const image=name=>`./assets/images/${name}?v=${VERSION}`;',"const image=name=>__ASSETS[name];").replace("if('serviceWorker'in navigator)","if(false)").replace('crypto.randomUUID()+crypto.randomUUID().replaceAll(\'-\',\'\')',"('local-test-nonce-'+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2))")
 base=html.replace('<script type="module" src="./src/game.js?v=41"></script>','<script type="module">const __ASSETS='+json.dumps(assets)+';'+src+'\n'+js+'</script>')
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
 def register(c,club,handle):
  def call(action,**kwargs):
   r=c.call(json.dumps(dict(action=action,**kwargs)));assert r['status']==200,r;return json.loads(r['body'])
  a=call('create',nonce='test_nonce_'+handle.ljust(45,'_'))['account']
  a=call('save',rev=a['rev'],step=1,patch={'club':club,'abbreviation':'LOU','badge':{'shape':0,'symbol':0,'palette':0,'pattern':0}})['account']
  a=call('save',rev=a['rev'],step=2,patch={})['account']
  a=call('save',rev=a['rev'],step=3,patch={'username':handle})['account']
  return call('save',rev=a['rev'],step=4,patch={})['account']
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);errors=[]
  lou=Client();real=register(lou,'Lou United','lou');a=Client();me=register(a,'Valley Town','valley')
  a.storage={'bb.hasAccount':'1'}
  for w,h,touch in [(390,844,True),(320,568,True),(1440,900,False),(1024,440,False)]:
   ctx,page=a.open(browser,{'width':w,'height':h},touch);page.set_default_timeout(8000);page.on('pageerror',lambda e:errors.append(str(e)));page.locator('#menu-toggle').wait_for(timeout=12000)
   toggle=page.locator('#menu-toggle');toggle.click();panel=page.locator('#game-menu');panel.wait_for();assert toggle.get_attribute('aria-expanded')=='true';g=page.locator('#game').bounding_box();m=panel.bounding_box();b=toggle.bounding_box();assert abs(m['x']-b['x'])<1.1 and abs(m['y']-(b['y']+b['height']+5))<1.1,(m,b);assert m['x']+m['width']<=g['x']+g['width']+1,(m,g);assert panel.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(255, 255, 255)';assert panel.locator('button').count()==2
   if w==390:page.screenshot(path=str(out/'menu-v40.png'))
   page.keyboard.press('ArrowDown');assert page.locator('#menu-refresh').evaluate('e=>document.activeElement===e');page.keyboard.press('ArrowDown');assert page.locator('#menu-close').evaluate('e=>document.activeElement===e');page.keyboard.press('Escape');assert panel.count()==0;assert toggle.get_attribute('aria-expanded')=='false';assert toggle.evaluate('e=>document.activeElement===e')
   toggle.click();page.locator('#menu-close').click();assert panel.count()==0;toggle.click();page.mouse.click(g['x']+g['width']-4,g['y']+5);assert panel.count()==0;ctx.close();print('Menu geometry and interactions PASS',w,h,flush=True)
  ctx,page=a.open(browser,{'width':390,'height':844});page.on('pageerror',lambda e:errors.append(str(e)));page.locator('#home-friends').wait_for(timeout=12000);page.locator('#home-friends').click();card=page.locator('#search-results .player');card.wait_for();assert '@lou' in card.text_content();assert 'Lou United' in card.text_content();assert card.locator('[data-friend="request"]').get_attribute('data-target')==real['id'];page.screenshot(path=str(out/'recommended-v40.png'));card.locator('[data-friend="request"]').click();page.locator('#relationship-list .player').wait_for();page.wait_for_function("!document.querySelector('#search-results .player')");assert '@lou' in page.locator('#relationship-list').text_content();assert not errors,errors;ctx.close();browser.close()
  print('PASS: genuine recommendation and real request; anchored menu at four viewport sizes; toggle, outside click, keyboard navigation and focus return.',flush=True)
finally:server.terminate();server.wait(timeout=5)
