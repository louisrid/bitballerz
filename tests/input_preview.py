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
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);errors=[]
  a=Client();ctx,page=a.open(browser,{'width':390,'height':844});page.on('pageerror',lambda e:errors.append(str(e)));field=page.locator('#club-input');field.wait_for(timeout=12000);page.wait_for_timeout(250)
  assert field.input_value();field.tap();assert field.input_value()=='';assert field.evaluate("e=>document.activeElement===e");assert field.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(255, 255, 255)';assert page.locator('.letter-overlay svg use').count()==0;assert page.locator('.letter-caret').count()==1;page.screenshot(path=str(out/'blank-name.png'))
  field.press_sequentially('Riverdale County');assert field.input_value()=='Riverdale County';assert page.locator('.letter-overlay svg use').count()==15;field.blur();field.tap();assert field.input_value()=='Riverdale County';page.screenshot(path=str(out/'typed-name.png'))
  page.locator('#random-name').tap();assert field.input_value();field.tap();assert field.input_value()=='';assert page.locator('.letter-overlay svg use').count()==0
  field.fill('Riverdale County');page.locator('#continue').tap();page.locator('#badge-preview').wait_for();page.locator('#header-back').tap();field=page.locator('#club-input');assert field.input_value()=='Riverdale County';field.tap();assert field.input_value()=='';field.press_sequentially('Westmoor City');assert field.input_value()=='Westmoor City';field.blur();field.tap();assert field.input_value()=='Westmoor City';assert not errors,errors
  page.locator('#continue').tap();page.locator('#badge-preview').wait_for();page.locator('#header-back').tap();a.storage=page.evaluate('window.__testStorage');ctx.close();ctx,page=a.open(browser,{'width':390,'height':844});field=page.locator('#club-input');field.wait_for(timeout=12000);assert field.input_value()=='Westmoor City';field.tap();assert field.input_value()=='';assert field.evaluate("e=>document.activeElement===e");ctx.close()
  b=Client();ctx,page=b.open(browser,{'width':1440,'height':900},False);field=page.locator('#club-input');field.wait_for(timeout=12000);assert field.input_value();field.click();assert field.input_value()=='';field.press_sequentially('Oakridge Town');assert field.input_value()=='Oakridge Town';assert field.evaluate("e=>getComputedStyle(e).webkitTextFillColor")=='rgba(0, 0, 0, 0)';browser.close();print('PASS: fresh, randomised, saved, restored names clear on first tap; typed text survives refocus; touch and desktop; vector input and caret.',flush=True)
finally:server.terminate();server.wait(timeout=5)
