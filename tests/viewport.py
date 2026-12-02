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
html=html.replace('./assets/images/splash.svg?v=35',pitch);css=css.replace('../assets/images/splash.svg?v=35',pitch)
html=re.sub(r'<link[^>]*>','',html)
html=html.replace('</head>','<style>'+css+'</style></head>').replace('<script type="module" src="./src/game.js?v=35"></script>','')
html=html.replace('<html lang="en-GB" data-screen="loading">','<html lang="en-GB" data-screen="home">')
html=re.sub(r'<section id="screen"[\s\S]*?</section>','<section id="screen" class="screen"><div class="page"><div class="content centered"><input id="test-input" value="Club name"/></div><div class="footer"><button id="test-continue" class="primary">Continue</button></div></div></section>',html,count=1)
# Only geometry is tested here; the full integrated screen flow is tested separately.
def check(page,w,h,desktop=False):
 page.wait_for_timeout(100)
 g=page.locator('#game').bounding_box();s=page.locator('#screen').bounding_box();b=page.locator('#test-continue').bounding_box()
 assert abs(g['y'])<1.1 and abs(g['height']-h)<1.1,(g,w,h)
 assert abs(s['y']+s['height']-h)<1.1,(s,w,h)
 assert b['y']+b['height']<=h+.5,(b,w,h)
 if desktop: assert abs(g['width']-h*9/19.5)<1.1 and abs(g['x']-(w-g['width'])/2)<1.1,g
 else: assert abs(g['width']-w)<1.1 and abs(g['x'])<1.1,g
 png=Image.open(io.BytesIO(page.screenshot())).convert('RGB');assert png.size==(w,h),png.size
 # Last row must stay pitch-coloured on mobile, while desktop outer gutters stay black.
 pixels=[png.getpixel((int(g['x']+g['width']*f),h-1)) for f in [.1,.25,.5,.75,.9]]
 assert all(max(c)>40 for c in pixels),pixels
 if desktop:assert png.getpixel((0,h-1))==(0,0,0) and png.getpixel((w-1,h-1))==(0,0,0)
 print(('desktop' if desktop else 'touch'),w,h,'full-height frame; last row covered')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 for w,h in [(320,568),(375,667),(390,844),(430,932),(844,390),(768,1024),(1024,768)]:
  c=browser.new_context(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,device_scale_factor=1);q=c.new_page();q.set_content(html,wait_until='load');check(q,w,h);c.close()
 c=browser.new_context(viewport={'width':1440,'height':900});q=c.new_page();q.set_content(html,wait_until='load');check(q,1440,900,True);q.set_viewport_size({'width':1024,'height':440});check(q,1024,440,True);c.close()
 c=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1);q=c.new_page();q.set_content(html,wait_until='load');check(q,390,844);q.set_viewport_size({'width':390,'height':600});check(q,390,600);q.set_viewport_size({'width':390,'height':844});check(q,390,844)
 # Emulate a visual viewport shorter than the layout viewport (like an open keyboard).
 q.evaluate('''()=>{const v=window.visualViewport;Object.defineProperty(v,'height',{configurable:true,value:490});Object.defineProperty(v,'offsetTop',{configurable:true,value:25});v.dispatchEvent(new Event('resize'))}''');q.wait_for_timeout(100);g=q.locator('#game').bounding_box();assert abs(g['height']-490)<1.1 and abs(g['y']-25)<1.1,g
 q.evaluate('''()=>{const v=window.visualViewport;delete v.height;delete v.offsetTop;v.dispatchEvent(new Event('resize'))}''');check(q,390,844);c.close();browser.close()
print('Viewport resize and simulated keyboard recovery: PASS')
