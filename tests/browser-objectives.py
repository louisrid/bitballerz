# Browser regression for mixed completed and incomplete objective cards.
import json
from playwright.sync_api import sync_playwright, expect
from browser_support import preview, launch, open_page, screen

with preview() as url, sync_playwright() as pw:
 browser=launch(pw)
 for w,h in [(320,720),(390,844),(1440,932)]:
  ctx,page=open_page(browser,w,h,w<480)
  page.goto(url);screen(page,'name','#club-input')
  page.locator('#club-input').fill('Objective Layout');page.locator('#continue').click()
  screen(page,'badge','#badge-preview');page.locator('#continue').click()
  screen(page,'username','#username-input')
  page.locator('#username-input').fill(f'objtest_{w}');page.locator('#password-input').fill('career-pass');page.locator('#continue').click()
  screen(page,'friends','#friend-query');page.locator('#continue').click();screen(page,'home','#home-profile')
  page.goto(url+'career-preview.html');expect(page.locator('#guide')).to_be_visible(timeout=18000);page.locator('#guide-close').click()
  expect(page.locator('html')).to_have_attribute('data-launch','ready',timeout=20000)
  page.locator('.dock-tab[data-tab=shop]').click()
  page.locator('[data-shop-tab=rewards]').click()
  expect(page.locator('#active-objectives .objective-card')).to_have_count(3)
  # Verify the exact screenshot state: two earned objectives and one unearned.
  assert ctx.request.post(url+'test/objective-layout').ok
  page.reload();expect(page.locator('html')).to_have_attribute('data-launch','ready',timeout=20000)
  page.locator('.dock-tab[data-tab=shop]').click()
  page.locator('[data-shop-tab=rewards]').click()
  expect(page.locator('#active-objectives .objective-ready')).to_have_count(2)
  expect(page.locator('#active-objectives .objective-card')).to_have_count(3)
  expect(page.locator('#active-objectives .objective-meta button')).to_have_count(2)
  page.locator('#active-objectives').scroll_into_view_if_needed()
  audit=page.locator('#active-objectives').evaluate('''e=>{
   const r=e.getBoundingClientRect(),dock=getComputedStyle(document.querySelector('.dock'));
   return [...e.children].map(card=>{
    const c=card.getBoundingClientRect(),s=getComputedStyle(card),
      copy=card.querySelector('.objective-copy').getBoundingClientRect(),
      meta=card.querySelector('.objective-meta').getBoundingClientRect(),
      prog=card.querySelector('progress'),p=prog.getBoundingClientRect(),
      button=card.querySelector('button'),b=button?.getBoundingClientRect();
    return {label:card.textContent.trim(),height:c.height,
     center:Math.abs((copy.top+copy.bottom-meta.top-meta.bottom)/2),
     pad:[copy.left-c.left,c.right-meta.right,Math.min(copy.top,meta.top)-c.top,c.bottom-p.bottom],
     track:[p.left-c.left,c.right-p.right,p.height,p.top-Math.max(copy.bottom,meta.bottom)],
     border:[s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth],
     divider:dock.borderTopWidth,trackColor:getComputedStyle(prog).backgroundColor,
     action:button?{border:getComputedStyle(button).borderTopWidth,fill:getComputedStyle(button).backgroundColor,center:Math.abs((b.top+b.bottom-meta.top-meta.bottom)/2)}:null,
     overflow:card.scrollWidth>card.clientWidth+1||copy.right>meta.left+1,
    };
   })
  }''')
  print('OBJECTIVE GEOMETRY',w,json.dumps(audit),flush=True)
  assert len(audit)==3
  assert max(x['height'] for x in audit)-min(x['height'] for x in audit)<1
  assert all(x['center']<1 and min(x['pad'])>=16 and abs(x['pad'][0]-x['pad'][1])<1 and abs(x['track'][0]-x['track'][1])<1 and x['track'][2]==3 and x['track'][3]>=16 and len(set(x['border']+[x['divider']]))==1 and x['trackColor']=='rgb(56, 56, 56)' and not x['overflow'] and (not x['action'] or (x['action']['border']=='0px' and x['action']['fill']=='rgb(0, 255, 69)' and x['action']['center']<1)) for x in audit),audit
  # Real claim handler remains connected after wrapping the action.
  page.locator('#active-objectives .objective-ready button').first.click()
  expect(page.locator('#active-objectives .objective-ready')).to_have_count(1)

  ctx.close()
 browser.close()
print('Objective layout and claiming passed.',flush=True)
