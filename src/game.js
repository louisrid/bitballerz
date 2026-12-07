import {SHAPES,SYMBOLS,PALETTES,PATTERNS,randomBadge,validBadge,renderBadge,kitColours,renderKit} from './badges.mjs?v=133';
import {LABELS} from './labels.mjs?v=133';

const VERSION=document.querySelector('meta[name="bitballerz-version"]').content;
const screen=document.querySelector('#screen'), header=document.querySelector('#header-left'), progress=document.querySelector('#progress'), notice=document.querySelector('#notice');
const asset=name=>`./assets/ui/${name}.svg?v=${VERSION}`;
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=x=>JSON.parse(JSON.stringify(x));
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const storage={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}},remove(k){try{localStorage.removeItem(k)}catch{}}};
const icon=name=>`<img src="${asset(name+'-icon')}" alt="" width="30" height="30" draggable="false">`;
const ib=(name,label,id,extra='')=>`<button type="button" class="icon-btn ${extra}" id="${id}" aria-label="${e(label)}">${icon(name)}</button>`;
const title=name=>{
  const words = name === 'name' ? 'Name your<br>club' : name === 'badge' ? 'Create your<br>club badge' : e(LABELS[name]);
  return `<h1 class="page-title"><span>${words}</span></h1>`;
};
const primary=(name,id='continue',symbol='')=>`<button type="button" class="primary" id="${id}"><span>${e(LABELS[name])}</span>${symbol?icon(symbol):''}</button>`;
const secondary=(name,id)=>`<button type="button" class="secondary" id="${id}">${e(LABELS[name])}</button>`;
const paragraph=(s,cl='body-text')=>`<p class="${cl}">${e(s)}</p>`;
const badge=(b,size)=>renderBadge(b,size).replace('role="img"','class="crest" role="img"');
const $=id=>document.getElementById(id);
const bind=(id,fn)=>{const n=$(id);if(n)n.addEventListener('click',fn)};
const nonce=()=>crypto.randomUUID()+crypto.randomUUID().replaceAll('-','');
const STEPS=['name','badge','username','friends'];
const namesA=['Ashford','Bramley','Brookfield','Cedarwick','Crestwood','Eastmere','Elmstead','Foxbridge','Hawthorn','Highfield','Kingsmere','Larkstone','Millhaven','Northgate','Oakridge','Redbrook','Riverdale','Silvermere','Southbank','Stonebridge','Westmoor','Willowvale'];
const namesB=['Athletic','City','County','FC','Rovers','Sporting','Town','United','Wanderers'];
const randomName=()=>namesA[Math.floor(Math.random()*namesA.length)]+' '+namesB[Math.floor(Math.random()*namesB.length)];
function abbr(s){let letters=(s.normalize('NFKD').replace(/[^A-Za-z0-9 ]/g,'').toUpperCase().match(/[A-Z0-9]+/g)||[]);const initials=letters.filter(x=>x!=='FC'&&x!=='AFC').map(w=>w[0]).join('');return (initials.length>=3?initials:letters.join('').slice(0,3)).padEnd(3,'X').slice(0,3)}
function cleanName(s){return s.normalize('NFKC').replace(/[\u2018\u2019]/g,"'").trim().replace(/\s+/g,' ')}
const validName=n=>n.length>=2&&n.length<=28&&/^[\p{L}\p{N} .'&-]+$/u.test(n);
const validUser=n=>/^[A-Za-z0-9_]{3,16}$/.test(n);
let enterGame=false,returnToGame=false,launchRedirecting=false;
// Opened from the game's settings: finishing or going back returns to the game.
const backToGame=fallback=>{if(returnToGame){location.replace('./career-preview.html');return true;}fallback();return false;};
let account=null, friends=[], draft={}, route='loading', activeStep=0, category=-1, optionPage=0, busy=false, dirty=false, generation=0, syncRunning=false, lastError='', recoveryCode='', menu=null, recoveryFrom='name', settingsFrom='profile', friendsFrom='profile', noticeTimer, suggestTimer, lookupTimer, searchSeq=0, usernameSeq=0;
let connectionStarted=false, operationEpoch=0;
class ApiError extends Error{constructor(status,body){super(body.error||'The club service is unavailable.');this.status=status;this.body=body}}
async function api(action,params={}){
  const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),12000);let response;try{response=await fetch('/api/club',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:abort.signal,body:JSON.stringify({action,...params})})}finally{clearTimeout(timeout)}
  let data;try{data=await response.json()}catch{throw new ApiError(response.status||503,{error:'The club service is unavailable. Try again.'})}
  if(!response.ok)throw new ApiError(response.status,data);return data;
}
function notify(message){clearTimeout(noticeTimer);notice.textContent=message;notice.hidden=false;noticeTimer=setTimeout(()=>{notice.hidden=true},4800)}
function showMessage(id,text,good=false){const n=$(id);if(n){n.textContent=text;n.classList.toggle('good',good);n.classList.toggle('bad',!good&&!!text&&!text.startsWith('Checking'));n.classList.toggle('checking',text.startsWith('Checking'));const input=n.parentElement?.querySelector('input');if(input)input.setAttribute('aria-invalid',String(n.classList.contains('bad')))}}

function ask(question, action, secret = false) {
  const dialog = $('game-dialog');
  if (dialog.open) return Promise.resolve(null);
  dialog.innerHTML = `<form method="dialog">
    <h2 id="dialog-title">${e(question)}</h2>
    ${secret?'<input id="owner-code" type="password" aria-label="Owner activation code" autocomplete="off" required>':''}
    <div class="action-row">
      <button class="secondary" type="button" id="dialog-cancel" autofocus>Cancel</button>
      <button class="secondary" type="submit" id="dialog-confirm" value="accept">${e(action)}</button>
    </div>
  </form>`;
  dialog.returnValue = '';
  bind('dialog-cancel', () => dialog.close());
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      const value = dialog.returnValue === 'accept' ? (secret ? $('owner-code').value.trim() : true) : null;
      dialog.replaceChildren();
      resolve(value);
    }, {once: true});
    dialog.showModal();
  });
}
function claimOwner(button, next) {
  return run(button, async () => {
    const code = await ask('Enter your private owner activation code.', 'Continue', true);
    if (!code) return;
    const out = await api('claim-owner', {code});
    applySnapshot(out);
    next();
  });
}

function key(){return account?'bb.draft.'+account.id:'bb.guest.draft'}
function storeDraft(){const k=key();if(!k)return;storage.set(k,JSON.stringify({rev:account?.rev??null,activeStep,draft,dirty}));}
function cleanDraft(a){return {club:a.club||'',abbreviation:a.abbreviation||'',username:a.username||'',badge:validBadge(a.badge)?clone(a.badge):randomBadge()}}
function applySnapshot(data,{restore=false,preserve=false}={}){
  if(!data.account)return;
  const same=account?.id===data.account.id,oldRev=account?.rev;
  account=data.account;friends=data.friends||[];
  if(!same||!preserve){draft=cleanDraft(account);dirty=false}
  if(restore){
    let saved;try{saved=JSON.parse(storage.get(key())||'null')}catch{}
    if(saved?.rev===account.rev&&saved.draft&&validBadge(saved.draft.badge)&&!account.complete){
      draft={...draft,...saved.draft};activeStep=Math.max(0,Math.min(account.step,saved.activeStep|0));dirty=!!saved.dirty;
    }else{activeStep=Math.min(3,account.step);if(saved&&saved.rev!==account.rev&&saved.dirty)notify('Club updated on another device.');}
  }
  if(preserve&&same&&oldRev!==account.rev){draft=cleanDraft(account);dirty=false}
  storage.set('bb.hasAccount','1');if(!account.complete)storeDraft();else{storage.remove(key());storage.set('bb.complete','1');storage.remove('bb.loggedOut');}
}
function changeDraft(patch){Object.assign(draft,patch);dirty=true;storeDraft()}
function accountReady(){return !!account&&account.complete}
async function session(){return api('session')}
async function connect({forceNew=false}={}){
  if(connectionStarted)return;
  connectionStarted=true;
  try{
    const current=await session();
    if(current.expired){storage.set('bb.hasAccount','1');return false}
    if(current.account){applySnapshot(current,{restore:true});return true}
    // Do not silently create a replacement for a previously known account.
    if(storage.get('bb.hasAccount')&&!forceNew)return false;
    if(!forceNew)return null;
    let n=storage.get('bb.bootstrap');if(!n){n=nonce();storage.set('bb.bootstrap',n)}
    const out=await api('create',{nonce:n});storage.remove('bb.bootstrap');applySnapshot(out,{restore:true});return true;
  }finally{connectionStarted=false}
}
function showError(err){lastError=err?.message||'The club service is unavailable.';render('error')}
function conflict(err){if(err instanceof ApiError&&err.status===409&&err.body.account){const unsaved=clone(draft),edited=dirty,prior=cleanDraft(account);applySnapshot(err.body);if(edited){const changes={};for(const k of ['club','abbreviation','username','badge'])if(JSON.stringify(unsaved[k])!==JSON.stringify(prior[k]))changes[k]=unsaved[k];changeDraft(changes)}notify('Club changed on another device. Review and save.');return true}return false}
async function run(button,task){
  if(busy)return;busy=true;operationEpoch++;
  const btn=typeof button==='string'?$(button):button;
  if(btn){btn.disabled=true;btn.setAttribute('aria-busy','true')}
  screen.inert=true;screen.setAttribute('aria-busy','true');
  try{return await task()}catch(err){if(conflict(err))render(route);else if(err.status===401){account=null;friends=[];recoveryCode='';render('access');notify('Log in to continue.')}else notify(err.message||'Connection unavailable. Try again.')}
  finally{busy=false;operationEpoch++;screen.inert=false;screen.removeAttribute('aria-busy');if(btn?.isConnected){btn.disabled=false;btn.removeAttribute('aria-busy')}}
}
async function save(step,patch){const previous=clone(draft),base=cleanDraft(account);const result=await api('save',{rev:account.rev,step,patch});applySnapshot(result);if(!account.complete){const remaining={};for(const k of ['club','abbreviation','username','badge'])if(!(k in patch)&&JSON.stringify(previous[k])!==JSON.stringify(base[k]))remaining[k]=previous[k];if(Object.keys(remaining).length)changeDraft(remaining)}return result}
function goStep(n){activeStep=Math.max(0,Math.min(3,n));storeDraft();render(STEPS[activeStep])}
function closeMenu(restoreFocus=false){if(menu){menu.remove();menu=null}const toggle=$('menu-toggle');if(toggle){toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Menu');toggle.innerHTML=icon('menu');if(restoreFocus)toggle.focus({preventScroll:true})}}
function setBottomBack(action,label='Go back'){
 const row=$('game-back-row'),button=$('header-back');
 row.hidden=button.hidden=!action;
 $('game').dataset.hasBack=String(!!action);
 button.setAttribute('aria-label',label);
 button.onclick=action?()=>{if(!busy)action();}:null;
}
function setHeader(name){header.replaceChildren();progress.hidden=true;progress.replaceChildren();setBottomBack(null);const onboarding=STEPS.includes(name);if(onboarding){const n=STEPS.indexOf(name);setBottomBack(()=>{if(n>0)goStep(n-1);else render('access')},n>0?'Previous setup step':'Back to welcome');progress.hidden=false;progress.innerHTML=`<span>${n+1} of ${STEPS.length}</span><span class="progress-dots" aria-hidden="true">${STEPS.map((_,i)=>`<i class="${i<n?'done':i===n?'active':''}"></i>`).join('')}</span>`;
    progress.setAttribute('aria-label',`Step ${n+1} of ${STEPS.length}`);return}
  if(name==='loading')return;
  if(name==='home'&&accountReady()){
    header.innerHTML=`<button class="header-badge" id="profile-link" aria-label="Open club profile">
      ${badge(account.badge,54)}<span class="header-club"><span class="club-title">${e(account.club)}</span><span class="header-handle">@${e(account.username)}</span></span>
    </button>`;
    bind('profile-link',()=>{if(!busy)render('profile')});
    return;
  }
  if(name==='access'||name==='error')return;
  setBottomBack(()=>{if(name==='settings'){backToGame(()=>render(settingsFrom));return}if(name==='friends-page'){backToGame(()=>render('home'));return}if(name==='badge-edit'||name==='account'){backToGame(()=>render('profile'));return}if(name==='recover'){render(recoveryFrom);return}render(accountReady()?'home':'name')},name==='recover'?'Back to previous screen':name==='badge-edit'||name==='account'?'Back to club':'Back to previous screen');
}
function toggleMenu(){
  if(menu){closeMenu(true);return}
  const toggle=$('menu-toggle'),anchor=toggle?.closest('.menu-anchor');if(!anchor)return;
  menu=document.createElement('div');menu.id='game-menu';menu.className='menu-pop paper';menu.setAttribute('role','group');menu.setAttribute('aria-label','Game menu');
  menu.innerHTML=`<button type="button" id="menu-refresh" aria-label="Refresh">${icon('refresh')}${e(LABELS.refresh)}</button><button type="button" id="menu-close" aria-label="Close">${icon('close')}${e(LABELS.close)}</button>`;
  anchor.append(menu);toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','Close menu');toggle.innerHTML=icon('close');
  bind('menu-close',()=>closeMenu(true));bind('menu-refresh',()=>run('menu-refresh',async()=>{closeMenu(true);await refreshGame()}));
}
document.addEventListener('pointerdown',event=>{if(menu&&!event.target.closest('.menu-anchor'))closeMenu()});
document.addEventListener('keydown',event=>{if(!menu)return;if(event.key==='Escape'){event.preventDefault();closeMenu(true);return}if(!event.target.closest('.menu-anchor'))return;const buttons=[...menu.querySelectorAll('button')];if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const n=buttons.indexOf(document.activeElement);const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:event.key==='ArrowDown'?(n+1)%buttons.length:n<=0?buttons.length-1:n-1;buttons[next]?.focus({preventScroll:true})}});
document.addEventListener('focusin',event=>{if(menu&&!event.target.closest('.menu-anchor'))closeMenu()});

function page(content,footer='',classes='') {
  screen.innerHTML=`<div class="page"><div class="content ${classes}">${content}</div>${footer?`<div class="footer">${footer}</div>`:''}</div>`;
  const shell=screen.firstElementChild,body=shell.querySelector(':scope > .content');
  const heading=body.firstElementChild;
  if(heading?.matches('.page-title'))shell.insertBefore(heading,body);
  const foot=shell.querySelector(':scope > .footer');
  if(foot){const main=foot.querySelector('#new-club')||[...foot.children].filter(n=>n.classList.contains('primary')).at(-1);if(main){main.classList.add('footer-main');foot.append(main)}}
}
function render(name){
  const retainedScroll=route===name?(screen.querySelector('.content')?.scrollTop||0):0;
  generation++;clearTimeout(suggestTimer);clearTimeout(lookupTimer);usernameSeq++;searchSeq++;closeMenu();
  if($('game-dialog').open)$('game-dialog').close();
  route=name;document.documentElement.dataset.screen=name;screen.setAttribute('aria-label',LABELS[name]||({home:'Homepage',access:'Welcome','badge-edit':'Edit badge','friends-page':'Friends',recover:'Log in'}[name]||name));setHeader(name);
  ({name:renderName,badge:()=>renderBadgeEditor(false),username:renderUsername,friends:()=>renderFriends(true),home:renderHome,profile:renderProfile,settings:renderSettings,'badge-edit':()=>renderBadgeEditor(true),account:renderAccount,'friends-page':()=>renderFriends(false),access:renderAccess,recover:renderRecover,error:renderError}[name]||renderError)();

  const content=screen.querySelector('.content');if(content&&retainedScroll)content.scrollTop=retainedScroll;
  if(!launchRedirecting)window.bbLaunch?.reveal();
}
function startNew(){return run('new-club',async()=>{const result=await connect({forceNew:true});if(result){activeStep=Math.min(account.step,3);render(accountReady()?'home':STEPS[activeStep])}else render('access')})}
function renderAccess(){page(`<div class="welcome"><img class="welcome-mark" src="./assets/icons/icon-512.png?v=${VERSION}" alt="" width="96" height="96"><h1 class="welcome-word">bitballerz.</h1><p class="welcome-tag">live football. every 3 minutes.</p></div>`,`<button type="button" class="secondary" id="existing">Log in</button><button type="button" class="primary" id="new-club"><span>Create your club</span></button>`,'welcome-content');$('new-club').setAttribute('aria-label','Create your club');bind('existing',()=>{recoveryFrom='access';render('recover')});bind('new-club',async()=>{if(storage.get('bb.hasAccount')&&!await ask('Create a new club instead of logging in?','Create club'))return;account=null;friends=[];draft={};dirty=false;activeStep=0;storage.remove('bb.hasAccount');storage.remove('bb.bootstrap');startNew()})}
function renderError(){
 page(`<button id="retry" class="error-retry" type="button" aria-label="Retry loading game"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10a8 8 0 1 0-2 8.2M20 4v6h-6"/></svg><span>retry</span></button>`,'','error-content');
 bind('retry',()=>run('retry',async()=>{
 const minimum=new Promise(resolve=>setTimeout(resolve,450));
 try{const result=await connect();await minimum;if(result)render(accountReady()?'home':STEPS[activeStep]);else render(result===null?'name':'access');}
 catch(error){await minimum;throw error;}
 }));
}
function renderName(){
  if(!account&&!Object.hasOwn(draft,'club')){let saved;try{saved=JSON.parse(storage.get('bb.guest.draft')||'null')}catch{}const club=randomName();draft=saved?.draft&&validBadge(saved.draft.badge)?saved.draft:{club,abbreviation:abbr(club),username:'',badge:randomBadge(),clubSuggested:true};storeDraft()}
  if(account&&!draft.club&&draft.clubSuggested===undefined){const club=randomName();changeDraft({club,abbreviation:abbr(club),clubSuggested:true})}
  const value=draft.club||'';
  page(`${title('name')}<div class="field"><label for="club-input">Club name</label><div class="field-row"><input id="club-input" type="text" maxlength="28" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="words" value="${e(value)}" placeholder="Your club name">${ib('dice','Randomise club name','random-name')}</div><p class="message" id="name-message" aria-live="polite"></p></div>`,`${primary('continue','continue','arrow-right')} ${!account?'<button class="link-btn" id="restore-link">Already have a club? Log in</button>':''}`);
  const input=$('club-input');
  // A displayed name is a starting value, not a selection. Clear it on the
  // first entry into this field, including restored names. Never clear text
  // again while the player is editing, unless they randomise or re-enter this step.
  let replaceOnEntry=!!input.value;
  const changed=()=>{replaceOnEntry=false;const club=input.value;changeDraft({club,abbreviation:abbr(club),clubSuggested:false});showMessage('name-message','')};
  const beginEdit=()=>{if(!replaceOnEntry)return;replaceOnEntry=false;input.value='';input.setSelectionRange(0,0);changed()};
  input.addEventListener('input',changed);
  // Pointer entry handles a dice-generated value even if Safari retained focus.
  // Native focus/default actions remain untouched, preserving the mobile keyboard.
  input.addEventListener('pointerdown',beginEdit);
  input.addEventListener('focus',beginEdit);
  bind('random-name',()=>{const club=randomName();input.value=club;replaceOnEntry=true;changeDraft({club,abbreviation:abbr(club),clubSuggested:true});showMessage('name-message','')});
  bind('restore-link',()=>{recoveryFrom='name';render('recover')});
  bind('continue',()=>run('continue',async()=>{const club=cleanName(input.value);if(!validName(club)){showMessage('name-message','Use at least 2 characters. Maximum 28.');return}const selection=clone({...draft,club,abbreviation:abbr(club)});if(!account){const ok=await connect({forceNew:true});if(!ok){render('access');return}}const initialBadge=validBadge(selection.badge)?selection.badge:randomBadge();changeDraft({...selection,badge:initialBadge,clubSuggested:false});await save(1,{club,abbreviation:account.club===club&&account.abbreviation?account.abbreviation:abbr(club),badge:initialBadge});storage.remove('bb.guest.draft');category=-1;optionPage=0;goStep(1)}));
  input.addEventListener('keydown',event=>{if(event.key==='Enter')$('continue').click()});
}

const CATEGORIES = [['shape','shape',SHAPES], ['symbol','symbol',SYMBOLS], ['palette','colours',PALETTES], ['pattern','pattern',PATTERNS]];
const OPTIONS_PER_PAGE = 8;
const patternPreviews = [
  'M4 4H20V20H4Z',
  'M4 4H7V20H4ZM10.5 4H13.5V20H10.5ZM17 4H20V20H17Z',
  'M4 4H20V7H4ZM4 10.5H20V13.5H4ZM4 17H20V20H4Z',
  'M4 6L6 4H10L4 10ZM4 15L15 4H20L4 20ZM9 20L20 9V14L14 20Z',
  'M4 4H12V20H4Z',
];

function optionArt(key, index) {
  if (key === 'palette') {
    const [, first, second] = PALETTES[index];
    return `<span class="swatch"><span style="background:${first}"></span><span style="background:${second}"></span></span>`;
  }
  if (key === 'shape') {
    return `<svg viewBox="0 0 120 120" fill="#fff" stroke="#000" stroke-width="10" stroke-linejoin="round"><path d="${SHAPES[index][1]}"/></svg>`;
  }
  if (key === 'symbol') {
    return `<svg viewBox="0 0 64 64"><path d="${SYMBOLS[index][1]}" fill="#fff" fill-rule="evenodd"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="2" fill="#fff" stroke="#000" stroke-width="2"/><path d="${patternPreviews[index]}"/></svg>`;
}

function renderBadgeEditor(edit) {
  if (!validBadge(draft.badge)) changeDraft({badge: randomBadge()});
  page(`${title(edit?'badge-edit':'badge')}
    <div class="badge-preview-row"><div></div><div class="badge-preview" id="badge-preview"></div>${ib('dice','Randomise badge','random-badge')}</div>
    <div class="badge-picker" role="group" aria-label="Badge options">
      ${CATEGORIES.map(([, label], i) => `<div>
        <button type="button" class="badge-category" data-cat="${i}" aria-expanded="false" aria-controls="badge-options-${i}">
          <span>${e(LABELS[label])}</span><span class="category-strip" aria-hidden="true"></span>${icon('chevron-right')}
        </button>
        <div class="category-options paper" id="badge-options-${i}" hidden></div>
      </div>`).join('')}
    </div>`, primary(edit?'save':'continue','continue',edit?'check':'arrow-right'));

  screen.querySelectorAll('[data-cat]').forEach(button => button.addEventListener('click', () => {
    const next = Number(button.dataset.cat);
    category = category === next ? -1 : next;
    if (category >= 0) optionPage = Math.floor(draft.badge[CATEGORIES[category][0]] / OPTIONS_PER_PAGE);
    updateBadgeOptions();
    if (category >= 0) $('badge-options-' + category).parentElement.scrollIntoView({block: 'nearest'});
  }));
  bind('random-badge', () => {
    let next = randomBadge();
    for (let i = 0; i < 4 && JSON.stringify(next) === JSON.stringify(draft.badge); i++) next = randomBadge();
    changeDraft({badge: next});
    if (category >= 0) optionPage = Math.floor(next[CATEGORIES[category][0]] / OPTIONS_PER_PAGE);
    updateBadgeOptions();
  });
  updateBadgeOptions();
  bind('continue', () => run('continue', async () => {
    await save(edit ? account.step : 2, {badge: draft.badge});
    if (edit) backToGame(() => render('profile'));
    else goStep(2);
  }));
}

function updateBadgeOptions() {
  const current = draft.badge;
  $('badge-preview').innerHTML = badge(current, 248);
  CATEGORIES.forEach(([key, label, items], index) => {
    const button = screen.querySelector(`[data-cat="${index}"]`);
    const chosen = current[key];
    const above = Math.min(Math.floor(chosen / 4) * 4, items.length - 4);
    button.querySelector('.category-strip').innerHTML = items.slice(above, above + 4).map((_, i) => {
      const value = above + i;
      return `<span class="category-sample${value===chosen?' selected':''}">${optionArt(key, value)}</span>`;
    }).join('');
    const expanded = index === category;
    button.setAttribute('aria-expanded', String(expanded));
    const panel = $('badge-options-' + index);
    panel.hidden = !expanded;
    if (!expanded) {
      panel.replaceChildren();
      return;
    }
    const total = Math.ceil(items.length / OPTIONS_PER_PAGE);
    const first = optionPage * OPTIONS_PER_PAGE;
    const nameOf = item => key === 'pattern' ? item : item[0];
    panel.innerHTML = `<div class="option-grid" role="group" aria-label="${e(LABELS[label])}">
      ${items.slice(first, first + OPTIONS_PER_PAGE).map((item, i) => {
        const value = first + i;
        const selected = value === chosen;
        return `<button class="option${selected?' selected':''}" type="button" data-choice="${value}" aria-label="${e(nameOf(item))}" aria-pressed="${selected}">${optionArt(key, value)}</button>`;
      }).join('')}
    </div><p class="badge-caption" aria-live="polite">${e(nameOf(items[chosen]))}</p>
    ${total > 1 ? `<div class="pager">${ib('chevron-left','Previous options','prev-options')}<span>${optionPage+1} / ${total}</span>${ib('chevron-right','Next options','next-options')}</div>` : ''}`;
    panel.querySelectorAll('[data-choice]').forEach(option => option.addEventListener('click', () => {
      const value = Number(option.dataset.choice);
      changeDraft({badge: {...current, [key]: value}});
      updateBadgeOptions();
      panel.querySelector(`[data-choice="${value}"]`).focus({preventScroll:true});
    }));
    for (const [id, offset] of [['prev-options', -1], ['next-options', 1]]) {
      bind(id, () => {
        optionPage = (optionPage + offset + total) % total;
        updateBadgeOptions();
        $(id).focus({preventScroll:true});
      });
    }
  });
}
function identity(a,profile=false){return `<div class="identity">${badge(a.badge,profile?160:112)}<div class="club">${e(a.club)}</div>${a.username?`<div class="handle">@${e(a.username)}</div>`:''}</div>`}
async function checkUsername(n,id='username-message'){const seq=++usernameSeq;if(!validUser(n)){showMessage(id,'Use letters, numbers or underscores. Minimum 3 characters, maximum 16.');return false}showMessage(id,'Checking availability…');try{const a=await api('available',{username:n});if(seq!==usernameSeq)return false;showMessage(id,a.available?'Available':a.reserved?'Reserved username':'Username is taken',a.available);return a.available}catch(err){if(seq===usernameSeq)showMessage(id,err.message);return false}}
async function suggestUsername(){const gen=generation,seq=++usernameSeq;try{const a=await api('suggest-username');if(gen!==generation||seq!==usernameSeq||!$('username-input')||$('username-input').value.trim()||document.activeElement===$('username-input')||draft.usernameSuggested===false)return;if(a.username){$('username-input').value=a.username;changeDraft({username:a.username,usernameSuggested:true});showMessage('username-message','Available',true)}}catch(err){if(gen===generation&&seq===usernameSeq)showMessage('username-message','Choose your own username.')}}
function renderUsername(){page(`${title('username')}${identity({...draft,username:''})}<div class="field"><label for="username-input">Username</label><div class="input-prefix"><span>@</span><input id="username-input" value="${e(draft.username)}" placeholder="username" maxlength="16" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="username-message"></div><p class="message" id="username-message" aria-live="polite"></p></div><div class="field"><label for="password-input">Password</label><input id="password-input" type="password" autocomplete="new-password" maxlength="100" placeholder="at least 6 characters" aria-describedby="password-message"><p class="message" id="password-message" aria-live="polite">Use your username and password to log in on your other devices.</p></div>`,`${primary('continue')}<button class="link-btn" id="owner-access">Owner access</button>`);
 const input=$('username-input');const schedule=()=>{clearTimeout(suggestTimer);changeDraft({username:input.value,usernameSuggested:false});usernameSeq++;showMessage('username-message','');if(input.value.trim())suggestTimer=setTimeout(()=>checkUsername(input.value),230)};
 input.addEventListener('input',schedule);input.addEventListener('focus',()=>{if(draft.usernameSuggested===true){input.value='';schedule()}else if(!input.value){schedule()}});if(input.value)checkUsername(input.value);else if(draft.usernameSuggested!==false)suggestUsername();
 bind('continue',()=>run('continue',async()=>{const n=input.value.trim(),password=$('password-input').value;if(!validUser(n)){showMessage('username-message','Use letters, numbers or underscores. Minimum 3 characters, maximum 16.');return}if(password.length<6){showMessage('password-message','Choose a password of at least 6 characters.');$('password-input').focus();return}try{await save(3,{username:n});applySnapshot(await api('set-password',{password}));goStep(3)}catch(err){if(conflict(err))render('username');else showMessage('username-message',err.message)}}));$('password-input').addEventListener('keydown',ev=>{if(ev.key==='Enter')$('continue').click()});input.addEventListener('keydown',ev=>{if(ev.key==='Enter')$('continue').click()});
 bind('owner-access',()=>claimOwner('owner-access',()=>goStep(3)))
}
function friendButtons(p,relationship='none',incoming=false){let options=[];if(relationship==='pending'){options=incoming?[['accept','Accept'],['decline','Decline']]:[['cancel','Cancel request']]}else if(relationship==='accepted')options=[['remove','Remove']];else options=[['add','Add friend']];options.push(['block','Block']);return options.map(([op,label])=>`<button type="button" class="small-btn${op==='block'?' danger quiet-action':''}" data-friend="${op}" data-target="${e(p.id)}">${label}</button>`).join('')}
function playerCard(p,buttons){return `<div class="player paper">${badge(p.badge,44)}<div class="player-info">${accountReady()&&route==='friends-page'?`<a class="player-profile-link" href="./career-preview.html?clubProfile=${encodeURIComponent(p.id)}"><strong>${e(p.club)}</strong><span>@${e(p.username)} view club</span></a>`:`<strong>${e(p.club)}</strong><span>@${e(p.username)}</span>`}</div><div class="player-actions">${buttons}</div></div>`}
function relationships(){const grouped=[['Incoming requests',friends.filter(f=>f.status==='pending'&&f.to===account.id)],['Friends',friends.filter(f=>f.status==='accepted')],['Sent requests',friends.filter(f=>f.status==='pending'&&f.from===account.id)]];return grouped.map(([name,list])=>list.length?`<h2 class="section-label">${name}</h2>${list.map(f=>playerCard(f.player,friendButtons(f.player,f.status,f.to===account.id))).join('')}`:'').join('')}
function bindFriendActions(root,refresh){root.querySelectorAll('[data-friend]').forEach(b=>b.addEventListener('click',()=>run(b,async()=>{const op=b.dataset.friend;if(['remove','block'].includes(op)&&!await ask(op==='block'?'Block this player?':'Remove this friend?',op==='block'?'Block':'Remove'))return;const out=await api('friend',{target:b.dataset.target,op});applySnapshot(out);await refresh();notify({add:'Friend added',request:'Request sent',accept:'Friend added',decline:'Request declined',cancel:'Request cancelled',remove:'Friend removed',block:'Player blocked',unblock:'Player unblocked'}[op])}))) }
async function searchPlayers(q=''){const gen=generation,seq=++searchSeq,list=$('search-results');if(!list)return;list.innerHTML=q?paragraph('Searching…','subtle'):'';try{const result=await api('search',{query:q});if(gen!==generation||seq!==searchSeq)return;const players=(result.players||[]).filter(p=>!friends.some(f=>f.player.id===p.id));list.innerHTML=players.length?`${q?'':'<h2 class="section-label">Suggested friend</h2>'}${players.map(p=>playerCard(p,friendButtons(p,p.relationship,p.incoming))).join('')}`:(q?paragraph('No new players found.','empty-state'): '');bindFriendActions(list,async()=>{renderRelationshipList();await searchPlayers($('friend-query')?.value.trim()||'')})}catch(err){if(gen===generation&&seq===searchSeq)list.innerHTML=paragraph(err.message,'subtle')}}
function renderRelationshipList(){const root=$('relationship-list');if(root){root.innerHTML=relationships();bindFriendActions(root,async()=>{renderRelationshipList();await searchPlayers($('friend-query')?.value.trim()||'')})}}
function renderFriends(onboarding){page(`${title(onboarding?'friends':'friends-page')}<div class="search-row"><div class="input-prefix"><span>@</span><input id="friend-query" aria-label="Search username" placeholder="Search username" maxlength="17" autocomplete="off" autocapitalize="none" spellcheck="false"></div>${ib('search','Search usernames','search-friends')}</div><div id="relationship-list" class="player-list"></div><div id="search-results" class="player-list" aria-live="polite"></div>`,onboarding?primary('letsplay','continue'):'','');const input=$('friend-query');const search=()=>{clearTimeout(lookupTimer);searchPlayers(input.value.trim().replace(/^@/,''))};input.addEventListener('input',()=>{clearTimeout(lookupTimer);lookupTimer=setTimeout(search,300)});input.addEventListener('keydown',ev=>{if(ev.key==='Enter')search()});bind('search-friends',search);renderRelationshipList();searchPlayers();bind('continue',()=>run('continue',async()=>{if(onboarding){await save(4,{});storage.remove(key());enterGame=true;render('home')}else backToGame(()=>render('home'))}))}

const KIT_NAMES = [['home','Home'],['away','Away'],['keeper','Keeper']];
function kitsMarkup(account, interactive = false) {
  const kits = kitColours(account.badge);
  return `<div class="kits">${KIT_NAMES.map(([key, label]) => interactive
    ? `<button type="button" class="kit" data-kit="${key}" aria-pressed="${key==='home'}" aria-label="Preview ${label.toLowerCase()} kit">${renderKit(kits[key], 64)}<span>${label}</span></button>`
    : `<div class="kit">${renderKit(kits[key], 64)}<span>${label}</span></div>`).join('')}</div>`;
}
function openFriends() {
  friendsFrom = route;
  render('friends-page');
}
function openSettings() {
  settingsFrom = route;
  draft = cleanDraft(account);
  dirty = false;
  render('settings');
}
function renderHome() {
  if (!accountReady()) {
    goStep(Math.min(account?.step || 0, 3));
    return;
  }
  const preview=location.hostname==='bitballerz.netlify.app'||/^(deploy-preview-\d+|v44-match-preview)--bitballerz\.netlify\.app$/.test(location.hostname);
  const params=new URLSearchParams(location.search);
  const view=params.get('view');
  if((preview||params.get('club')==='1')&&['friends','settings','badge','account'].includes(view)){
    launchRedirecting=true;
    location.replace('./career-preview.html?page='+(view==='friends'?'friends-search':'account'));
    return;
  }
  // Straight into the game after setup or log in, with no club home in between.
  if(preview&&(!params.has('club')||enterGame)){launchRedirecting=true;location.replace('./career-preview.html');return;}
  const incoming = friends.filter(friend => friend.status === 'pending' && friend.to === account.id).length;
  const careerLink = preview
    ? '<a class="primary paper play-career" href="./career-preview.html">Play career</a>' : '';
  const tiles = [
    ['home-settings', 'settings', 'Settings', ''],
    ['home-friends', 'users', 'Friends', incoming ? `${incoming} pending ${incoming===1?'request':'requests'}` : ''],
  ];
  const kits = kitColours(account.badge);
  page(`${careerLink}<div class="menu-anchor">${ib('menu','Menu','menu-toggle','surface-icon')}</div>
    <div class="home-hero">
      <div id="kit-preview" class="kit-preview" role="img" aria-label="Home kit">${renderKit(kits.home, 144)}</div>
      <div class="home-kit"><h2 class="kit-label">Kit</h2><div class="paper">${kitsMarkup(account, true)}</div></div>
    </div>
    <div class="home-controls">${tiles.map(([id, symbol, label, description]) => `<button type="button" class="home-tile" id="${id}">${icon(symbol)}<span class="tile-label">${label}</span>${description?`<span class="tile-description">${description}</span>`:''}</button>`).join('')}</div>`,
    primary('profile','home-profile','arrow-right'), 'home-content');

  const menuToggle = $('menu-toggle');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-controls', 'game-menu');
  bind('menu-toggle', () => { if (!busy) toggleMenu(); });
  bind('home-profile', () => render('profile'));
  bind('home-settings', openSettings);
  bind('home-friends', openFriends);

  const kitPreview = $('kit-preview');
  const buttons = [...screen.querySelectorAll('[data-kit]')];
  buttons.forEach(button => button.addEventListener('click', () => {
    buttons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    const key = button.dataset.kit;
    kitPreview.setAttribute('aria-label', `${key} kit`);
    kitPreview.innerHTML = renderKit(kits[key], 144);
  }));
}
function renderProfile(){page(`${title('profile')}${identity(account,true)}${kitsMarkup(account)}<div class="action-row">${secondary('editclub','edit-club')}${secondary('editbadge','edit-badge')}</div><div class="action-row">${secondary('friendsbutton','club-friends')}${secondary('accountbutton','club-account')}</div>${paragraph(`${friends.filter(f=>f.status==='accepted').length} friends${friends.filter(f=>f.status==='pending'&&f.to===account.id).length?' '+friends.filter(f=>f.status==='pending'&&f.to===account.id).length+' requests':''}`,'subtle')}`,'','');bind('continue',()=>render('home'));bind('edit-club',openSettings);bind('edit-badge',()=>{draft=cleanDraft(account);dirty=false;category=-1;optionPage=0;render('badge-edit')});bind('club-friends',openFriends);bind('club-account',()=>render('account'));}
function renderSettings(){page(`${title('settings')}<div class="settings-fields"><div class="field"><label for="edit-name">Club name</label><input id="edit-name" maxlength="28" value="${e(draft.club)}" autocomplete="off" autocorrect="off" spellcheck="false"></div><div class="field"><label for="edit-abbr">Abbreviation</label><input id="edit-abbr" spellcheck="false" autocorrect="off" maxlength="3" value="${e(draft.abbreviation)}" autocapitalize="characters" autocomplete="off"></div><div class="field"><label for="edit-username">Username</label><div class="input-prefix"><span>@</span><input id="edit-username" maxlength="16" value="${e(draft.username)}" autocomplete="off" autocapitalize="none" spellcheck="false" ${account.isOwner?'readonly':''}></div><p class="message" id="edit-user-message"></p></div></div>`,primary('save','continue'));
 const read=()=>changeDraft({club:$('edit-name').value,abbreviation:$('edit-abbr').value.toUpperCase(),username:$('edit-username').value});for(const id of ['edit-name','edit-abbr','edit-username'])$(id).addEventListener('input',read);$('edit-username').addEventListener('input',()=>{clearTimeout(suggestTimer);suggestTimer=setTimeout(()=>checkUsername($('edit-username')?.value||'','edit-user-message'),250)});bind('continue',()=>run('continue',async()=>{read();const club=cleanName(draft.club),abbreviation=draft.abbreviation.trim().toUpperCase(),username=draft.username.trim();if(!validName(club)||!(/^[A-Z0-9]{3}$/).test(abbreviation)||!validUser(username)){notify('Check the name, abbreviation and username.');return}await save(4,{club,abbreviation,username,badge:draft.badge});backToGame(()=>render(settingsFrom))}))}
function renderAccount(){page(`${title('account')}<div class="info-panel"><strong>Password</strong><p>${account.hasPassword?`Log in on any device with @${e(account.username)} and your password.`:'Set a password for other devices.'}</p><div class="field"><label for="new-password">${account.hasPassword?'New password':'Password'}</label><input id="new-password" type="password" autocomplete="new-password" maxlength="100" placeholder="at least 6 characters"><p class="message" id="password-message" aria-live="polite"></p></div><button class="secondary wide" id="save-password">${account.hasPassword?'Change password':'Set password'}</button></div><div class="info-panel"><strong>Log out</strong><p>Sign this device out. Log back in any time with your username and password.</p><button class="secondary wide" id="log-out">Log out</button></div>${account.blocked?.length?`<h2 class="section-label">Blocked players</h2><div class="player-list" id="blocked-list">${account.blocked.map(p=>playerCard(p,`<button class="small-btn" data-friend="unblock" data-target="${e(p.id)}">Unblock</button>`)).join('')}</div>`:''}<details class="account-details"><summary>Advanced account options</summary><div class="info-panel"><strong>Account ID</strong><p class="code-box paper">${e(account.id)}</p>${account.isOwner?'<p>Verified owner @Louis</p>':'<button class="secondary wide" id="owner-account">Owner access</button>'}<a href="./gallery.html" class="link-btn" aria-label="Open badge gallery">Badge gallery</a></div></details>`,'','');bind('continue',()=>render('home'));bind('save-password',()=>run('save-password',async()=>{const password=$('new-password').value;if(password.length<6){showMessage('password-message','Choose a password of at least 6 characters.');return}try{applySnapshot(await api('set-password',{password}));render('account');notify('Password saved')}catch(err){showMessage('password-message',err.message)}}));bind('log-out',()=>run('log-out',async()=>{if(!await ask('Log out of this device?','Log out'))return;await logOut()}));bind('owner-account',()=>claimOwner('owner-account',()=>render('account')));if($('blocked-list'))bindFriendActions($('blocked-list'),async()=>render('account'))}
async function logOut(){await api('logout');account=null;friends=[];draft={};recoveryCode='';storage.set('bb.hasAccount','1');storage.set('bb.loggedOut','1');storage.remove('bb.complete');storage.remove('bb.bootstrap');render('access');notify('Logged out')}
function renderRecover(){page(`${title('recovery')}<div class="field"><label for="login-username">Username</label><div class="input-prefix"><span>@</span><input id="login-username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="16"></div></div><div class="field"><label for="login-password">Password</label><input id="login-password" type="password" autocomplete="current-password" maxlength="100"><p id="login-message" class="message" aria-live="polite"></p></div>`,primary('recoverbutton','continue'));const go=()=>run('continue',async()=>{const username=$('login-username').value.trim(),password=$('login-password').value;if(!username||!password){showMessage('login-message','Enter your username and password.');return}try{const out=await api('login',{username,password});enterGame=true;applySnapshot(out,{restore:true});recoveryCode='';storage.remove('bb.bootstrap');render(accountReady()?'home':STEPS[activeStep])}catch(err){showMessage('login-message',err.message)}});bind('continue',go);for(const id of ['login-username','login-password'])$(id).addEventListener('keydown',ev=>{if(ev.key==='Enter')go()})}
async function synchronize(force=false){
 if(syncRunning||(!force&&busy)||!account||['loading','recover','access','error'].includes(route)||document.hidden)return;
 const capturedId=account.id,capturedRev=account.rev,epoch=operationEpoch,gen=generation;syncRunning=true;
 try{
  const out=await session();
  if(operationEpoch!==epoch||generation!==gen||account?.id!==capturedId||account?.rev!==capturedRev||(!force&&busy))return;
  if(!out.account){account=null;friends=[];recoveryCode='';render('access');notify('You were logged out. Log in to continue.');return}
  if(out.account.id!==capturedId){recoveryCode='';applySnapshot(out,{restore:true});render(accountReady()?'home':STEPS[activeStep]);return}
  if(out.account.rev!==capturedRev){
   if(dirty){return}
   applySnapshot(out);
   if(account.complete&&STEPS.includes(route))render('home');else if(!account.complete&&STEPS.includes(route)&&account.step>activeStep)goStep(Math.min(3,account.step));else if(['home','profile','account','settings','friends','friends-page','badge-edit'].includes(route))render(route);
  }else{
   const changed=JSON.stringify(friends)!==JSON.stringify(out.friends||[]);friends=out.friends||[];
   if(changed&&['friends','friends-page'].includes(route)){renderRelationshipList();if(!$('friend-query')?.value.trim())await searchPlayers('')}
   else if(changed&&['home','profile'].includes(route))render(route);
  }
 }catch(err){if(err.status===401&&operationEpoch===epoch&&generation===gen){account=null;friends=[];recoveryCode='';render('access');notify('Log in to continue.')}}finally{syncRunning=false}
}
let registration=null;if('serviceWorker'in navigator){registration=navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>null)}
async function refreshGame(){window.bbLaunch?.hide();registration?.then(reg=>reg?.update().catch(()=>{}));try{const r=await fetch(`./?refresh=${Date.now()}`,{cache:'no-store'});const text=await r.text();const version=new DOMParser().parseFromString(text,'text/html').querySelector('meta[name="bitballerz-version"]')?.content;if(version&&version!==VERSION){location.replace(`./?refresh=${Date.now()}`);return}}catch{}await synchronize(true);window.bbLaunch?.reveal();notify('Club refreshed')}
window.addEventListener('focus',()=>synchronize());document.addEventListener('visibilitychange',()=>{if(!document.hidden)synchronize()});window.addEventListener('pageshow',event=>{if(event.persisted)Promise.resolve(synchronize()).finally(()=>window.bbLaunch?.reveal())});window.addEventListener('storage',ev=>{if(ev.key==='bb.hasAccount')synchronize()});setInterval(synchronize,12000);
(async()=>{let result,error;try{result=await connect()}catch(err){error=err}if(error){showError(error);return}if(result===true)render(accountReady()?'home':STEPS[activeStep]);else if(result===false)render('access');else{activeStep=0;render('name')}})();
