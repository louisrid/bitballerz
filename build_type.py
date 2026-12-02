from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from pathlib import Path
import json, math, zipfile, re
from xml.sax.saxutils import escape
root=Path(__file__).parent
font=TTFont('/mnt/data/Fluid Lighter.otf'); glyphs=font.getGlyphSet(); cmap=font.getBestCmap(); advances=font['hmtx'].metrics
# SVG lettering only; no font binary is distributed.
labels={
 'brand':('BitBallerz',False),'loading':('Loading...',False),'name':('Club name',False),'welcome':("Let's create your club!",True),'welcome-top':("Let's create",True),'welcome-bottom':('your club!',True),'badge':('Your badge',False),'username':('Pick a username',False),'friends':('Add friends',False),
 'continue':('Continue',True),'letsplay':("Let's play",True),'start':('Start match',True),'save':('Save changes',True),'retry':('Try again',True),'backhome':('Back to club',True),'shape':('Shape',False),'symbol':('Symbol',False),'colours':('Colours',False),'pattern':('Pattern',False),'profile':('Your club',False),'settings':('Club settings',False),'account':('Account settings',False),'recovery':('Account access',False),'editbadge':('Edit badge',True),'editclub':('Edit club',True),'friendsbutton':('Friends',True),'accountbutton':('Account',True),'homekit':('Home',True),'awaykit':('Away',True),'keeperkit':('Keeper',True),'match':('Practice match',False),'shoot':('Shoot',True),'matchresult':('Full time',False),'gallery':('Badge gallery',False),'refresh':('Refresh',False),'close':('Close',False),'error':('Connection unavailable',False),'link':('Link device',True),'recoverycode':('Recovery code',False),'claim':('Claim @Louis',True),'recover':('Use existing account',True),'recoverbutton':('Restore account',True),'play':('Play',False),'back':('Back',False),'coming-soon':('Coming soon',False),
}
# Exact glyphs and kerning retained where provided; modest tracking avoids merging outlines.
cache={}
def get(ch):
 name=cmap.get(ord(ch),cmap.get(ord('?')))
 if name not in cache:
  pen=SVGPathPen(glyphs);glyphs[name].draw(pen); bp=BoundsPen(glyphs);glyphs[name].draw(bp);cache[name]=(pen.getCommands(),bp.bounds,advances[name][0])
 return cache[name]
def create(text,ink):
 runs=[];x=0
 for ch in text:
  d,b,a=get(ch)
  if b and d:runs.append((x,d,b))
  x+=a+(55 if ch!=' ' else 0)
 if not runs: raise RuntimeError(text)
 margin=200 if not ink else 60
 x0=math.floor(min(x+b[0] for x,d,b in runs))-margin;x1=math.ceil(max(x+b[2] for x,d,b in runs))+margin
 # Fit actual glyph bounds, but normalise cap/descender space for matching optical size.
 y0=min(0,math.floor(min(b[1] for x,d,b in runs)))-margin; y1=max(1650,math.ceil(max(b[3] for x,d,b in runs)))+margin
 view=f'{x0} {-y1} {x1-x0} {y1-y0}'
 paths=''.join(f'<path transform="translate({x} 0)" d="{d}"/>' for x,d,b in runs)
 props='fill="#000"' if ink else 'fill="#fff" stroke="#000" stroke-width="315" paint-order="stroke fill" stroke-linejoin="round"'
 return view,f'<g transform="scale(1 -1)" fill-rule="nonzero" {props}>{paths}</g>'
meta={};symbols=[]
for id,(text,ink) in labels.items():
 view,art=create(text,ink);meta[id]={'text':text,'view':view,'ratio':round(int(view.split()[2])/int(view.split()[3]),5)};symbols.append(f'<symbol id="type-{id}" viewBox="{view}">{art}</symbol>')
 # Retain original paths referenced by older game code and icon labels.
 aliases={'brand':'wordmark','loading':'loading','back':'back','coming-soon':'coming-soon','refresh':'refresh-label','close':'close-label','play':'play'}
 if id in aliases:
  w,h=view.split()[2:];(root/'assets/ui'/f'{aliases[id]}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{view}"><title>{escape(text)}</title>{art}</svg>\n')
(root/'assets/ui/type.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg">'+''.join(symbols)+'</svg>\n')
(root/'src/type-meta.mjs').write_text('export const TYPE='+json.dumps(meta,separators=(',',':'))+';\n')
# Import only selected, original Coolicons from user's archive, with uniform visual weight.
with zipfile.ZipFile('/mnt/data/coolicons-5.5.0.zip') as z:
 (root/'assets/ui/COOLICONS-LICENSE.txt').write_bytes(z.read('LICENSE'))
 names=['arrow-left','arrow-right','chevron-left','chevron-right','shuffle','search','dice','check','settings','users','menu','close','reload','play']
 for n in names:
  raw=z.read(f'svg/line/round/{n}.svg').decode()
  # Preserve exact paths, replace colour and stroke width in dual-layer treatment.
  # Some source icons have individual path styles; extract all path/line/polyline/circle/rect elements.
  import xml.etree.ElementTree as ET
  el=ET.fromstring(raw);groups=[]
  for p in el.iter():
   tag=p.tag.split('}')[-1]
   if tag not in ('path','line','polyline','polygon','circle','rect','ellipse'):continue
   attrs={k:v for k,v in p.attrib.items() if k not in ('stroke','stroke-width','stroke-linecap','stroke-linejoin','fill','class','style')}
   groups.append('<'+tag+' '+ ' '.join(f'{k}="{escape(v)}"' for k,v in attrs.items())+'/>')
  if not groups: raise RuntimeError(n)
  shape=''.join(groups)
  svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 26 26" width="26" height="26" fill="none"><!-- Coolicons 5.5.0; MIT. Original geometry, adapted outlines. --><g stroke-linecap="round" stroke-linejoin="round"><g stroke="#000" stroke-width="5.6">{shape}</g><g stroke="#fff" stroke-width="2.6">{shape}</g></g></svg>\n'
  out={'menu':'menu-icon','close':'close-icon','reload':'refresh-icon'}.get(n,n+'-icon');(root/'assets/ui'/f'{out}.svg').write_text(svg)
print('font',font['name'].getDebugName(1),len(meta),'labels; sprite bytes',(root/'assets/ui/type.svg').stat().st_size)
