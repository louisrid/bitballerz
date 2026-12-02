import {TYPE} from './type-meta.mjs?v=34';
const knownText = new Map(Object.entries(TYPE).map(([id,t])=>[t.text,{id,...t}]));
export function paintFixedLabels(root,href='./assets/ui/type.svg?v=34') {
  if(!root)return;
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const selected=[];
  while(walk.nextNode()){
    const node=walk.currentNode, parent=node.parentElement;
    if(!parent||parent.closest('script,style,textarea,input,select,option,svg,.fixed-label,.club,.handle,.code-box,.player-info,.score,.clock'))continue;
    const t=knownText.get(node.nodeValue.trim());
    if(t)selected.push([node,t]);
  }
  for(const [node,t] of selected){
    const span=document.createElement('span');span.className='fixed-label';
    const text=document.createElement('span');text.className='fixed-accessible';text.textContent=node.nodeValue;span.append(text);
    const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), use=document.createElementNS(ns,'use');
    const [,,w,h]=t.view.split(' ');svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');use.setAttribute('href',`${href}#type-${t.id}`);use.setAttribute('width',w);use.setAttribute('height',h);svg.append(use);span.append(svg);node.replaceWith(span);
  }
}
