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
 base=html.replace('<script type="module" src="./src/game.js?v=41"></script>','<script type="module">const __ASSETS='+json.dumps(assets)+';'+src+'\n'+js+'\nwindow.__layoutTestRender=render;</script>')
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
 def geometry(page):
  return page.evaluate("""()=>{const rect=s=>{const n=document.querySelector(s);if(!n)return null;const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};return Object.fromEntries(Object.entries({header:'.game-header',logo:'.wordmark',title:'.page-title',main:'.footer-main',preview:'#badge-preview',grid:'.option-grid',caption:'.badge-caption',pager:'.pager'}).map(([k,v])=>[k,rect(v)]))}""")
 def equal(a,b,keys):
  for k in keys:
   assert a[k] and b[k] and all(abs(x-y)<1.1 for x,y in zip(a[k],b[k])),(k,a[k],b[k])
 def capture(page,name):
  page.wait_for_timeout(100);g=geometry(page);assert g['title'] and g['main'],(name,g);print(name,round(g['title'][1],2),round(g['main'][1],2),flush=True);return g
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);errors=[]
  a=Client();ctx,page=a.open(browser,{'width':390,'height':844});page.on('pageerror',lambda e:errors.append(str(e)));page.locator('#club-input').wait_for(timeout=12000);keys=['header','logo','title','main']
  g=capture(page,'name');page.locator('#club-input').fill('Northbridge Athletic');page.locator('#continue').click();page.locator('#badge-preview').wait_for();b=capture(page,'badge');equal(g,b,keys)
  for cat in [1,2,3,0]:
   page.locator(f'[data-cat="{cat}"]').click();page.wait_for_timeout(50);equal(b,geometry(page),keys+['preview','grid','caption','pager'])
   if cat in [1,2]:
    page.locator('#next-options').click();page.locator('#next-options').click();equal(b,geometry(page),keys+['preview','grid','caption','pager'])
  page.locator('#continue').click();page.locator('#username-input').wait_for();equal(g,capture(page,'username'),keys);page.locator('#username-input').fill('northbridge');page.wait_for_function("document.querySelector('#username-message')?.textContent==='Available'");equal(g,capture(page,'availability'),keys)
  page.locator('#continue').click();page.locator('#friend-query').wait_for();equal(g,capture(page,'friends'),keys);page.locator('#continue').click();page.locator('#start-match').wait_for();equal(g,capture(page,'home'),keys);page.screenshot(path=str(out/'aligned-home.png'))
  for w,h in [(390,844),(320,568),(430,932),(844,390)]:
   page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(150);page.evaluate("window.__layoutTestRender('profile')");ref=capture(page,f'{w}x{h} profile')
   for route in ['home','settings','badge-edit','friends-page','account','recover','access','error']:
    page.evaluate('(route)=>window.__layoutTestRender(route)',route);v=capture(page,route);equal(ref,v,keys);assert v['main'][1]+v['main'][3]<=h+1.1,(w,h,route,v)
   page.evaluate("window.__layoutTestRender('badge-edit')");b=geometry(page)
   for cat in [1,2,3,0]:
    page.locator(f'[data-cat="{cat}"]').click();equal(b,geometry(page),keys+['preview','grid','caption','pager'])
  a.storage=page.evaluate('window.__testStorage');ctx.close();ctx,page=a.open(browser,{'width':1440,'height':900},False);page.on('pageerror',lambda e:errors.append(str(e)));page.locator('#start-match').wait_for(timeout=12000);ref=capture(page,'desktop home')
  for route in ['profile','settings','badge-edit','friends-page','account','recover','access','error']:
   page.evaluate('(route)=>window.__layoutTestRender(route)',route);equal(ref,capture(page,route),keys)
  assert not errors,errors
  browser.close();print('PASS: fixed header, title, primary action and badge editor geometry.',flush=True)
finally:server.terminate();server.wait(timeout=5)
