import {TYPE} from './type-meta.mjs?v=41';
import {LETTER_ART} from './type-art.mjs?v=41';

// Every visible label is the same original letter artwork. Inputs remain real
// HTML inputs for keyboards, editing, accessibility, clipboard and validation.
const NS='http://www.w3.org/2000/svg', HEIGHT=2170, TOP=-1710, PAD=80;
const knownText=new Map(Object.entries(TYPE).map(([id,t])=>[t.text,{id,...t}]));
const artInputs=new Map();
let currentHref='./assets/ui/type.svg?v=41',observer=null;
const element=(tag,attrs={})=>{const node=document.createElementNS(NS,tag);for(const [key,v] of Object.entries(attrs))node.setAttribute(key,String(v));return node};
const normalise={ '\u2018':"'",'\u2019':"'",'\u2013':'-','\u2014':'-','\u2212':'-','\u2026':'...','\u00b7':'.','\u00a0':' '};
function letters(text,masked=false){
  const glyphs=[],positions=[0];let x=0,index=0;
  for(const char of String(text)){
    let piece=masked?'.':(normalise[char]??(LETTER_ART[char]?char:char.normalize('NFKD').replace(/\p{M}/gu,'')));
    if(!piece||[...piece].some(c=>!LETTER_ART[c]))piece='?';
    for(const c of piece){const [id,offset,advance]=LETTER_ART[c];if(id)glyphs.push({id,x:x-offset});x+=advance;}
    for(let i=0;i<char.length;i++)positions[++index]=x;
  }
  return {glyphs,positions,width:x};
}
function artwork(layout,href){const g=element('g',{transform:'scale(1 -1)',fill:'#000','fill-rule':'nonzero'});for(const v of layout.glyphs)g.append(element('use',{href:`${href}#${v.id}`,transform:`translate(${v.x} 0)`}));return g;}
function accessibleText(value){const span=document.createElement('span');span.className='fixed-accessible';span.textContent=value;return span;}
function wordSVG(value,href){const layout=letters(value),w=Math.max(1,layout.width+PAD*2);const svg=element('svg',{viewBox:`${-PAD} ${TOP} ${w} ${HEIGHT}`,'aria-hidden':'true',focusable:'false'});svg.style.aspectRatio=`${w}/${HEIGHT}`;svg.append(artwork(layout,href));return svg;}
function paintNode(node,href){
  const parent=node.parentElement,value=node.nodeValue,trimmed=value?.trim();
  if(!parent||!trimmed||parent.closest('script,style,textarea,input,select,option,svg,.fixed-label,.letter-input,[contenteditable]'))return;
  const wrapper=document.createElement('span');wrapper.className='fixed-label';wrapper.append(accessibleText(value));
  const t=knownText.get(trimmed);
  if(t){const [,,w,h]=t.view.split(' '),svg=element('svg',{viewBox:`0 0 ${w} ${h}`,'aria-hidden':'true',focusable:'false'});svg.append(element('use',{href:`${href}#type-${t.id}`,width:w,height:h}));wrapper.append(svg)}
  else if(parent.closest('.club-title')){wrapper.append(wordSVG(trimmed,href))}
  else{
    wrapper.classList.add('vector-label');
    // Render words individually so arbitrary club names and messages wrap.
    const chunks=trimmed.split(/\s+/u);
    for(const chunk of chunks){const word=document.createElement('span');word.className='vector-word';word.append(wordSVG(chunk,href));wrapper.append(word);}
  }
  node.replaceWith(wrapper);
}
function paintTree(root,href){
  if(!root)return;
  if(root.nodeType===Node.TEXT_NODE){paintNode(root,href);return;}
  if(root.nodeType!==Node.ELEMENT_NODE||root.closest('svg,.fixed-label,.letter-input,script,style'))return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes)paintNode(node,href);
  if(root.matches('input'))mountInput(root,href);
  for(const input of root.querySelectorAll('input'))mountInput(input,href);
}
function refreshInput(entry,force=false){
  const {input,overlay,href}=entry;if(!input.isConnected)return;
  const style=getComputedStyle(input),focused=document.activeElement===input;
  const fontSize=parseFloat(style.fontSize)||16,pxHeight=fontSize*1.3,scale=pxHeight/HEIGHT;
  const left=parseFloat(style.paddingLeft)+parseFloat(style.borderLeftWidth),right=parseFloat(style.paddingRight)+parseFloat(style.borderRightWidth);
  const viewport=Math.max(1,input.getBoundingClientRect().width-left-right);
  const value=input.value,placeholder=!value&&!focused?input.placeholder:'',secret=input.type==='password';
  const start=input.selectionStart??0,end=input.selectionEnd??start;
  const signature=JSON.stringify([value,placeholder,focused,start,end,fontSize,viewport,left,right,input.disabled,input.readOnly]);
  if(!force&&entry.signature===signature)return;entry.signature=signature;
  const layout=letters(value||placeholder,secret&&!!value);entry.layout=layout;entry.scale=scale;entry.focused=focused;
  const w=viewport/scale,caret=layout.positions[input.selectionDirection==='backward'?start:end]??layout.width;
  let scroll=focused?entry.scroll||0:0;
  if(focused){if(caret-scroll+PAD>w-120)scroll=caret+PAD-w+120;if(caret-scroll+PAD<0)scroll=caret+PAD;}
  scroll=Math.max(0,Math.min(scroll,Math.max(0,layout.width+PAD*2-w)));entry.scroll=scroll;
  overlay.style.left=`${left}px`;overlay.style.right=`${right}px`;overlay.style.height=`${pxHeight}px`;
  const svg=element('svg',{viewBox:`${scroll-PAD} ${TOP} ${w} ${HEIGHT}`,preserveAspectRatio:'none','aria-hidden':'true',focusable:'false'});
  if(focused&&start!==end&&value){const x1=layout.positions[start]??0,x2=layout.positions[end]??x1;svg.append(element('rect',{x:x1,y:TOP+80,width:Math.max(0,x2-x1),height:HEIGHT-160,fill:'#d9d9d9'}));}
  const g=artwork(layout,href);if(placeholder)g.setAttribute('opacity','.48');svg.append(g);
  if(focused&&start===end&&!input.disabled&&!input.readOnly){const caretEl=element('rect',{x:caret-50,y:TOP+70,width:Math.max(100,1.4/scale),height:HEIGHT-160,fill:'#000',class:'letter-caret'});svg.append(caretEl);}
  overlay.replaceChildren(svg);
}
function mountInput(input,href){
  if(artInputs.has(input)||!['text','password','search','email','tel','url'].includes(input.type))return;
  const wrapper=document.createElement('div');wrapper.className='letter-input';
  input.before(wrapper);wrapper.append(input);const overlay=document.createElement('div');overlay.className='letter-overlay';overlay.setAttribute('aria-hidden','true');wrapper.append(overlay);
  input.classList.add('letter-native');input.setAttribute('spellcheck','false');input.setAttribute('autocorrect','off');
  const entry={input,overlay,href,scroll:0,signature:''};artInputs.set(input,entry);
  const refresh=()=>refreshInput(entry);for(const name of ['input','focus','blur','select','keyup','change','compositionupdate','compositionend'])input.addEventListener(name,refresh);
  let down=null;
  input.addEventListener('pointerdown',ev=>{down={x:ev.clientX,y:ev.clientY,time:performance.now(),focused:document.activeElement===input}});
  input.addEventListener('click',ev=>{if(down?.focused&&ev.detail<=1&&performance.now()-down.time<500&&Math.abs(ev.clientX-down.x)<6&&Math.abs(ev.clientY-down.y)<6&&input.selectionStart===input.selectionEnd&&entry.layout&&input.value){const x=(ev.clientX-overlay.getBoundingClientRect().left)/entry.scale+entry.scroll-PAD;let best=0,distance=Infinity;entry.layout.positions.forEach((p,i)=>{if(Math.abs(p-x)<distance){distance=Math.abs(p-x);best=i}});input.setSelectionRange(best,best)}down=null;refresh()});
  refresh();requestAnimationFrame(refresh);
}
export function refreshInputs(){for(const [input,entry] of artInputs){if(!input.isConnected)artInputs.delete(input);else refreshInput(entry)}}
export function paintFixedLabels(root,href=currentHref){currentHref=href;paintTree(root,href);refreshInputs()}
export function startTypography(root=document.body,href=currentHref){
  currentHref=href;paintFixedLabels(root,href);
  if(observer)return;
  observer=new MutationObserver(records=>{for(const m of records){if(m.type==='characterData')paintNode(m.target,href);else for(const node of m.addedNodes)paintTree(node,href)}refreshInputs()});
  observer.observe(root,{childList:true,subtree:true,characterData:true});
  document.addEventListener('selectionchange',refreshInputs);window.addEventListener('resize',refreshInputs);window.visualViewport?.addEventListener('resize',refreshInputs);
}
