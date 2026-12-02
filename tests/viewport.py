"""Viewport regression tests: exact release CSS + head sizing script.
Browser chrome, real iOS keyboard, and installed PWA are not simulated here.
"""
from pathlib import Path
import re, base64, io
from PIL import Image
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
html=(root/'index.html').read_text();css=(root/'src/typography.css').read_text()+(root/'src/style.css').read_text()
pitch='data:image/svg+xml;base64,'+base64.b64encode((root/'assets/images/splash.svg').read_bytes()).decode()
html=html.replace('./assets/images/splash.svg?v=40',pitch);css=css.replace('../assets/images/splash.svg?v=40',pitch)
html=re.sub(r'<link[^>]*>','',html)
html=html.replace('</head>','<style>'+css+'</style></head>').replace('<script type="module" src="./src/game.js?v=40"></script>','')
html=html.replace('<html lang="en-GB" data-screen="loading">','<html lang="en-GB" data-screen="home">')
html=re.sub(r'<section id="screen"[\s\S]*?</section>','<section id="screen" class="screen"><div class="page"><div class="content centered"><input id="test-input" value="Club name"/></div><div class="footer"><button id="test-continue" class="primary">Continue</button></div></div></section>',html,count=1)
# Only geometry is tested here; the full integrated screen flow is tested separately.
def check(page,w,h,desktop=False):
 page.wait_for_timeout(100)
 g=page.locator('#game').bounding_box();s=page.locator('#screen').bounding_box();b=page.locator('#test-continue').bounding_box()
 assert abs(g['y'])<1.1 and g['height']>=h-1.1,(g,w,h)
 assert abs(s['y']+s['height']-h)<1.1,(s,w,h)
 assert b['y']+b['height']<=h+.5,(b,w,h)
 if desktop: assert abs(g['width']-h*9/19.5)<1.1 and abs(g['x']-(w-g['width'])/2)<1.1 and abs(g['height']-h)<1.1,g
 else: assert abs(g['width']-w)<1.1 and abs(g['x'])<1.1,g
 png=Image.open(io.BytesIO(page.screenshot())).convert('RGB');assert png.size==(w,h),png.size
 # Both grass shades must reach the bottom; a solid fallback strip fails.
 pixels=[png.getpixel((int(g['x']+g['width']*f),h-1)) for f in [.1,.25,.5,.75,.9]]
 assert all(max(c)>40 for c in pixels),pixels
 row=[png.getpixel((x,h-1)) for x in range(int(g['x'])+1,int(g['x']+g['width'])-1)]
 assert (101,237,0) in row and (160,250,0) in row,(w,h,'unpatterned bottom edge')
 if desktop:assert png.getpixel((0,h-1))==(0,0,0) and png.getpixel((w-1,h-1))==(0,0,0)
 print(('desktop' if desktop else 'touch'),w,h,'full-height frame; last row covered')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 for w,h in [(320,568),(375,667),(390,844),(430,932),(844,390),(768,1024),(1024,768)]:
  c=browser.new_context(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,device_scale_factor=1);q=c.new_page();q.set_content(html,wait_until='load');check(q,w,h);c.close()
 c=browser.new_context(viewport={'width':1440,'height':900});q=c.new_page();q.set_content(html,wait_until='load');check(q,1440,900,True);q.set_viewport_size({'width':1024,'height':440});check(q,1024,440,True);c.close()
 c=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1);q=c.new_page();q.set_content(html,wait_until='load');check(q,390,844);q.set_viewport_size({'width':390,'height':600});check(q,390,600);q.set_viewport_size({'width':390,'height':844});check(q,390,844)
 # Regression: the root must still paint the exact same pitch if the game
 # container becomes shorter during an OS/browser viewport transition.
 q.evaluate("document.querySelector('#screen').style.visibility='hidden';document.querySelector('#header').style.visibility='hidden'")
 full=Image.open(io.BytesIO(q.screenshot())).convert('RGB').tobytes()
 q.evaluate("document.querySelector('#game').style.height='760px'")
 q.wait_for_timeout(80)
 assert Image.open(io.BytesIO(q.screenshot())).convert('RGB').tobytes()==full,'Shortened game exposed a background seam'
 q.evaluate("document.querySelector('#game').style.height='';document.querySelector('#screen').style.visibility='';document.querySelector('#header').style.visibility=''")
 print('Root canvas regression: shortened game cannot expose a black strip')
 # Emulate changing browser chrome / keyboard without shrinking the painted pitch.
 q.evaluate("document.querySelector('#screen').style.visibility='hidden';document.querySelector('#header').style.visibility='hidden'")
 before=q.screenshot()
 q.evaluate("""()=>{const v=window.visualViewport;Object.defineProperty(v,'height',{configurable:true,value:490});Object.defineProperty(v,'offsetTop',{configurable:true,value:25});v.dispatchEvent(new Event('resize'))}""");q.wait_for_timeout(100)
 g=q.locator('#game').bounding_box();s=q.locator('#screen').bounding_box();b=q.locator('#test-continue').bounding_box()
 assert abs(g['height']-844)<1.1 and abs(g['y'])<1.1,g
 assert abs(s['y']+s['height']-515)<1.1 and b['y']+b['height']<=515.5,(s,b)
 assert Image.open(io.BytesIO(before)).tobytes()==Image.open(io.BytesIO(q.screenshot())).tobytes(),'Pitch changed when visible viewport shrank'
 q.evaluate("""()=>{const v=window.visualViewport;delete v.height;delete v.offsetTop;v.dispatchEvent(new Event('resize'));document.querySelector('#screen').style.visibility='';document.querySelector('#header').style.visibility='';document.querySelector('#game').style.setProperty('--top','47px');document.querySelector('#game').style.setProperty('--bottom','34px')}""");check(q,390,844)
 b=q.locator('#test-continue').bounding_box();assert b['y']+b['height']<=810.5,b
 q.evaluate("document.documentElement.dataset.screen='loading'");q.wait_for_timeout(100);g=q.locator('#game').bounding_box();assert g['height']>=844
 c.close();browser.close()
print('Viewport resize, simulated keyboard and safe-area recovery: PASS')
