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
   html=html.replace(source+name+'?v=34',data).replace(source+name+'"',data+'"');css=css.replace(source+name+'?v=34',data)
 html=re.sub(r'<link[^>]+(?:rel="manifest"|rel="apple-touch-icon"|rel="icon"|rel="preload"|rel="modulepreload")[^>]*>','',html);html=html.replace('<link rel="stylesheet" href="./src/style.css?v=34">','<style>'+css+'</style>')
 html=html.replace('<link rel="stylesheet" href="./src/typography.css?v=34">','');html=html.replace('<body>','<body>'+sprite)
 src='\n'.join(re.sub(r'^import .*?;\n','',re.sub(r'^export\s+','', (root/f'src/{name}').read_text(),flags=re.M),flags=re.M) for name in ['badges.mjs','type-meta.mjs','typography.mjs','practice.mjs'])
 js=(root/'src/game.js').read_text();js=re.sub(r'^import .*?;\n','',js,flags=re.M)
 js=js.replace('const asset=name=>`./assets/ui/${name}.svg?v=${VERSION}`;',"const asset=name=>name==='type'?'':__ASSETS[name+'.svg'];").replace('const image=name=>`./assets/images/${name}?v=${VERSION}`;',"const image=name=>__ASSETS[name];").replace("if('serviceWorker'in navigator)","if(false)").replace('crypto.randomUUID()+crypto.randomUUID().replaceAll(\'-\',\'\')',"('local-test-nonce-'+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2))")
 base=html.replace('<script type="module" src="./src/game.js?v=34"></script>','<script type="module">const __ASSETS='+json.dumps(assets)+';'+src+'\n'+js+'</script>')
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
  field=page.locator('#club-input');assert field.input_value();field.click();assert field.input_value()=='';assert field.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(255, 255, 255)';assert field.get_attribute('spellcheck')=='false';assert field.evaluate("e=>getComputedStyle(e).fontWeight")=='800';field.press_sequentially('Northbridge Athletic');assert field.input_value()=='Northbridge Athletic';field.blur();field.click();assert field.input_value()=='Northbridge Athletic';page.screenshot(path=str(out/'input-edited.png'));print('Input: first click clears suggestion, white background, thick weight, typed value retained: PASS',flush=True)
  page.locator('#random-name').click();assert field.input_value();field.click();assert field.input_value()==''
  field.fill('Northbridge Athletic');page.locator('#continue').click();page.locator('#badge-preview').wait_for();page.locator('#header-back').click();field=page.locator('#club-input');assert field.input_value()=='Northbridge Athletic';field.click();assert field.input_value()=='Northbridge Athletic';print('Saved name survives back/focus: PASS',flush=True);page.locator('#continue').click();page.locator('#badge-preview').wait_for();page.locator('#continue').click();u=page.locator('#username-input');u.wait_for();page.wait_for_function("document.querySelector('#username-input').value.length>=3");u.click();assert u.input_value()=='';u.press_sequentially('northbridge');page.wait_for_function("document.querySelector('#username-message').textContent==='Available'");u.blur();u.click();assert u.input_value()=='northbridge';print('Username clears once, availability and re-focus: PASS',flush=True);assert not errors,errors;browser.close()
finally:server.terminate();server.wait(timeout=5)
