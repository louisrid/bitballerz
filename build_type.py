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
labels.update({'fixed-000': ('Username', False), 'fixed-001': ('Abbreviation', False), 'fixed-002': ('Owner access', False), 'fixed-003': ('Create a new club', False), 'fixed-004': ('Already have a club? Restore account', False), 'fixed-005': ('Available', False), 'fixed-006': ('Reserved username', False), 'fixed-007': ('Username is taken', False), 'fixed-008': ('Checking availability…', False), 'fixed-009': ('Choose your own username.', False), 'fixed-010': ('Accept', False), 'fixed-011': ('Decline', False), 'fixed-012': ('Cancel request', False), 'fixed-013': ('Remove', False), 'fixed-014': ('Add friend', False), 'fixed-015': ('Block', False), 'fixed-016': ('Unblock', False), 'fixed-017': ('Incoming requests', False), 'fixed-018': ('Sent requests', False), 'fixed-019': ('Suggested friend', False), 'fixed-020': ('Searching…', False), 'fixed-021': ('No new players found.', False), 'fixed-022': ('Optional. Add friends now or later.', False), 'fixed-023': ('Find players by username.', False), 'fixed-024': ('Played', False), 'fixed-025': ('Won', False), 'fixed-026': ('Drawn', False), 'fixed-027': ('Lost', False), 'fixed-028': ('45-second practice', False), 'fixed-029': ('Account recovery', False), 'fixed-030': ('Copy recovery code', False), 'fixed-031': ('Generate new code', False), 'fixed-032': ('Create recovery code', False), 'fixed-033': ('Blocked players', False), 'fixed-034': ('Advanced account options', False), 'fixed-035': ('Account ID', False), 'fixed-036': ('Verified owner · @Louis', False), 'fixed-037': ('Save result', False), 'fixed-038': ('Goal!', False), 'fixed-039': ('Saved', False), 'fixed-040': ('Practice result saved.', False), 'fixed-041': ('Result could not be saved yet.', False), 'fixed-042': ('Back to BitBallerz', False), 'fixed-043': ('30 starter badges', False), 'fixed-044': ('8 shapes', False), 'fixed-045': ('24 symbols', False), 'fixed-046': ('20 palettes', False), 'fixed-047': ('5 patterns', False), 'fixed-048': ('24 / 48 / 96 / 192 px', False), 'fixed-049': ('Solid', False), 'fixed-050': ('Stripes', False), 'fixed-051': ('Hoops', False), 'fixed-052': ('Diagonal', False), 'fixed-053': ('Halved', False), 'fixed-054': ('24px', False), 'fixed-055': ('48px', False), 'fixed-056': ('96px', False), 'fixed-057': ('192px', False), 'fixed-058': ('Classic', False), 'fixed-059': ('Heritage', False), 'fixed-060': ('Round', False), 'fixed-061': ('Oval', False), 'fixed-062': ('Diamond', False), 'fixed-063': ('Hexagon', False), 'fixed-064': ('Pennant', False), 'fixed-065': ('Crown crest', False), 'fixed-066': ('Lion', False), 'fixed-067': ('Eagle', False), 'fixed-068': ('Wolf', False), 'fixed-069': ('Bear', False), 'fixed-070': ('Fox', False), 'fixed-071': ('Stag', False), 'fixed-072': ('Bull', False), 'fixed-073': ('Ram', False), 'fixed-074': ('Tiger', False), 'fixed-075': ('Owl', False), 'fixed-076': ('Raven', False), 'fixed-077': ('Falcon', False), 'fixed-078': ('Shark', False), 'fixed-079': ('Dolphin', False), 'fixed-080': ('Horse', False), 'fixed-081': ('Serpent', False), 'fixed-082': ('Boar', False), 'fixed-083': ('Panther', False), 'fixed-084': ('Crown', False), 'fixed-085': ('Fortress', False), 'fixed-086': ('Crossed swords', False), 'fixed-087': ('Fleur', False), 'fixed-088': ('Trident', False), 'fixed-089': ('Anchor', False), 'fixed-090': ('Neon red', False), 'fixed-091': ('Electric blue', False), 'fixed-092': ('Midnight blue', False), 'fixed-093': ('Laser green', False), 'fixed-094': ('Ultraviolet', False), 'fixed-095': ('Cherry', False), 'fixed-096': ('Black & blue', False), 'fixed-097': ('Sky blue', False), 'fixed-098': ('Aqua', False), 'fixed-099': ('Red & blue', False), 'fixed-100': ('Hot pink', False), 'fixed-101': ('Ice blue', False), 'fixed-102': ('Indigo', False), 'fixed-103': ('Emerald', False), 'fixed-104': ('Periwinkle', False), 'fixed-105': ('Coral', False), 'fixed-106': ('Electric plum', False), 'fixed-107': ('Mint', False), 'fixed-108': ('Ocean', False), 'fixed-109': ('Graphite blue', False), 'fixed-110': ('Starter 01', False), 'fixed-111': ('Starter 02', False), 'fixed-112': ('Starter 03', False), 'fixed-113': ('Starter 04', False), 'fixed-114': ('Starter 05', False), 'fixed-115': ('Starter 06', False), 'fixed-116': ('Starter 07', False), 'fixed-117': ('Starter 08', False), 'fixed-118': ('Starter 09', False), 'fixed-119': ('Starter 10', False), 'fixed-120': ('Starter 11', False), 'fixed-121': ('Starter 12', False), 'fixed-122': ('Starter 13', False), 'fixed-123': ('Starter 14', False), 'fixed-124': ('Starter 15', False), 'fixed-125': ('Starter 16', False), 'fixed-126': ('Starter 17', False), 'fixed-127': ('Starter 18', False), 'fixed-128': ('Starter 19', False), 'fixed-129': ('Starter 20', False), 'fixed-130': ('Starter 21', False), 'fixed-131': ('Starter 22', False), 'fixed-132': ('Starter 23', False), 'fixed-133': ('Starter 24', False), 'fixed-134': ('Starter 25', False), 'fixed-135': ('Starter 26', False), 'fixed-136': ('Starter 27', False), 'fixed-137': ('Starter 28', False), 'fixed-138': ('Starter 29', False), 'fixed-139': ('Starter 30', False)})
# Original glyph shapes and modest consistent tracking; no added text outline.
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
 margin=60
 x0=math.floor(min(x+b[0] for x,d,b in runs))-margin;x1=math.ceil(max(x+b[2] for x,d,b in runs))+margin
 # Fit actual glyph bounds, but normalise cap/descender space for matching optical size.
 y0=min(-400,math.floor(min(b[1] for x,d,b in runs)))-margin; y1=max(1650,math.ceil(max(b[3] for x,d,b in runs)))+margin
 view=f'{x0} {-y1} {x1-x0} {y1-y0}'
 paths=''.join(f'<path transform="translate({x} 0)" d="{d}"/>' for x,d,b in runs)
 props='fill="#000"'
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
