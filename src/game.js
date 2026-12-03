import {SHAPES,SYMBOLS,PALETTES,PATTERNS,randomBadge,validBadge,renderBadge,kitColours,renderKit} from './badges.mjs?v=42';
import {LABELS} from './labels.mjs?v=42';
import {startPractice} from './practice.mjs?v=42';

const VERSION=document.querySelector('meta[name="bitballerz-version"]').content;
const screen=document.querySelector('#screen'), header=document.querySelector('#header-left'), progress=document.querySelector('#progress'), notice=document.querySelector('#notice');
const asset=name=>`./assets/ui/${name}.svg?v=${VERSION}`;
const image=name=>`./assets/images/${name}?v=${VERSION}`;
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
const primary=(name,id='continue',symbol='')=>`<button type="button" class="primary" id="${id}">${symbol==='play'?icon(symbol):''}<span>${e(LABELS[name])}</span>${symbol&&symbol!=='play'?icon(symbol):''}</button>`;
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
let account=null, friends=[], draft={}, route='loading', activeStep=0, category=-1, optionPage=0, busy=false, dirty=false, generation=0, syncRunning=false, lastError='', recoveryCode='', matchController=null, menu=null, recoveryFrom='name', settingsFrom='profile', friendsFrom='profile', noticeTimer, suggestTimer, lookupTimer, searchSeq=0, usernameSeq=0;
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
    }else{activeStep=Math.min(3,account.step);if(saved&&saved.rev!==account.rev&&saved.dirty)notify('Your club was updated on another device.');}
  }
  if(preserve&&same&&oldRev!==account.rev){draft=cleanDraft(account);dirty=false}
  storage.set('bb.hasAccount','1');if(!account.complete)storeDraft();else storage.remove(key());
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
function conflict(err){if(err instanceof ApiError&&err.status===409&&err.body.account){const unsaved=clone(draft),edited=dirty,prior=cleanDraft(account);applySnapshot(err.body);if(edited){const changes={};for(const k of ['club','abbreviation','username','badge'])if(JSON.stringify(unsaved[k])!==JSON.stringify(prior[k]))changes[k]=unsaved[k];changeDraft(changes)}notify('Another device changed this club. Review your choices and save again.');return true}return false}
async function run(button,task){
  if(busy)return;busy=true;operationEpoch++;
  const btn=typeof button==='string'?$(button):button;
  if(btn){btn.disabled=true;btn.setAttribute('aria-busy','true')}
  screen.inert=true;screen.setAttribute('aria-busy','true');
  try{return await task()}catch(err){if(conflict(err))render(route);else if(err.status===401){account=null;friends=[];recoveryCode='';render('access');notify('Restore your club to continue.')}else notify(err.message||'Connection unavailable. Try again.')}
  finally{busy=false;operationEpoch++;screen.inert=false;screen.removeAttribute('aria-busy');if(btn?.isConnected){btn.disabled=false;btn.removeAttribute('aria-busy')}}
}
async function save(step,patch){const previous=clone(draft),base=cleanDraft(account);const result=await api('save',{rev:account.rev,step,patch});applySnapshot(result);if(!account.complete){const remaining={};for(const k of ['club','abbreviation','username','badge'])if(!(k in patch)&&JSON.stringify(previous[k])!==JSON.stringify(base[k]))remaining[k]=previous[k];if(Object.keys(remaining).length)changeDraft(remaining)}return result}
function goStep(n){activeStep=Math.max(0,Math.min(3,n));storeDraft();render(STEPS[activeStep])}
function closeMenu(restoreFocus=false){if(menu){menu.remove();menu=null}const toggle=$('menu-toggle');if(toggle){toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Menu');toggle.innerHTML=icon('menu');if(restoreFocus)toggle.focus({preventScroll:true})}}
function setHeader(name){header.replaceChildren();progress.hidden=true;progress.replaceChildren();const onboarding=STEPS.includes(name);if(onboarding){const n=STEPS.indexOf(name);header.innerHTML=ib('arrow-left','Back','header-back');bind('header-back',()=>{if(busy)return;if(n>0)goStep(n-1);else render('access')});progress.hidden=false;progress.innerHTML=`<span>${n+1} of ${STEPS.length}</span><span class="progress-dots" aria-hidden="true">${STEPS.map((_,i)=>`<i class="${i<n?'done':i===n?'active':''}"></i>`).join('')}</span>`;
    progress.setAttribute('aria-label',`Step ${n+1} of ${STEPS.length}`);return}
  if(name==='loading')return;
  if(name==='home'&&accountReady()){
    header.innerHTML=`<button class="header-badge" id="profile-link" aria-label="Open club profile">
      ${badge(account.badge,54)}<span class="header-club"><span class="club-title">${e(account.club)}</span><span class="header-handle">@${e(account.username)}</span></span>
    </button>`;
    bind('profile-link',()=>{if(!busy)render('profile')});
    return;
  }
  if(name==='access')return;
  header.innerHTML=ib('arrow-left','Back','header-back');bind('header-back',()=>{if(busy)return;if(name==='match'){leaveMatch();return}if(name==='settings'){render(settingsFrom);return}if(name==='friends-page'){render(friendsFrom);return}if(name==='badge-edit'||name==='account'){render('profile');return}if(name==='recover'){render(recoveryFrom);return}if(name==='error'){render('access');return}render(accountReady()?'home':'name')});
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
  if(matchController&&name!=='match'){matchController.destroy();matchController=null}
  if($('game-dialog').open)$('game-dialog').close();
  route=name;document.documentElement.dataset.screen=name;screen.setAttribute('aria-label',LABELS[name]||({home:'Homepage',access:'Account access','badge-edit':'Edit badge','friends-page':'Friends',recover:'Restore account',match:'Practice match'}[name]||name));setHeader(name);
  ({name:renderName,badge:()=>renderBadgeEditor(false),username:renderUsername,friends:()=>renderFriends(true),home:renderHome,profile:renderProfile,settings:renderSettings,'badge-edit':()=>renderBadgeEditor(true),account:renderAccount,'friends-page':()=>renderFriends(false),access:renderAccess,recover:renderRecover,error:renderError,match:renderMatch,'match-result':renderResult}[name]||renderError)();

  const content=screen.querySelector('.content');if(content&&retainedScroll)content.scrollTop=retainedScroll;
}
function startNew(){return run('new-club',async()=>{const result=await connect({forceNew:true});if(result){activeStep=Math.min(account.step,3);render(accountReady()?'home':STEPS[activeStep])}else render('access')})}
function renderAccess(){page(`${title('recovery')}${paragraph('Create a club or restore your existing account.')}`,`${primary('recoverbutton','existing')}<button class="secondary" id="new-club">Create a new club</button>`);$('new-club').setAttribute('aria-label','Create a new club');bind('existing',()=>{recoveryFrom='access';render('recover')});bind('new-club',async()=>{if(storage.get('bb.hasAccount')&&!await ask('Create a separate club instead of restoring your existing one?','Create club'))return;account=null;friends=[];draft={};dirty=false;activeStep=0;storage.remove('bb.hasAccount');storage.remove('bb.bootstrap');startNew()})}
function renderError(){page(`${title('error')}${paragraph(lastError||'Check your connection and try again.')}`,`${primary('retry','retry')}<button class="link-btn" id="access-link">Use existing account</button>`);bind('retry',()=>run('retry',async()=>{const result=await connect();if(result)render(accountReady()?'home':STEPS[activeStep]);else render(result===null?'name':'access')}));bind('access-link',()=>{recoveryFrom='access';render('recover')})}
function renderName(){
  if(!account&&!Object.hasOwn(draft,'club')){let saved;try{saved=JSON.parse(storage.get('bb.guest.draft')||'null')}catch{}const club=randomName();draft=saved?.draft&&validBadge(saved.draft.badge)?saved.draft:{club,abbreviation:abbr(club),username:'',badge:randomBadge(),clubSuggested:true};storeDraft()}
  if(account&&!draft.club&&draft.clubSuggested===undefined){const club=randomName();changeDraft({club,abbreviation:abbr(club),clubSuggested:true})}
  const value=draft.club||'';
  page(`${title('name')}<div class="welcome-scene"><img class="welcome-guide" src="${image('guide.webp')}" alt="Waving football character" width="643" height="1000" draggable="false"><div class="welcome-dialogue"><img class="welcome-bubble" src="${image('speech-bubble.webp')}" alt="" width="704" height="546"><div class="welcome-dialogue-text paper"><span>Welcome to <span class="brand-inline">bitballerz</span>!</span><span>Let’s set up your club!</span></div></div></div><div class="field"><label for="club-input">Club name</label><div class="field-row"><input id="club-input" type="text" maxlength="28" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="words" value="${e(value)}" placeholder="Your club name">${ib('dice','Randomise club name','random-name')}</div><p class="message" id="name-message" aria-live="polite"></p></div>`,`${primary('continue','continue','arrow-right')} ${!account?'<button class="link-btn" id="restore-link">Already have a club? Restore account</button>':''}`);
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
  bind('continue',()=>run('continue',async()=>{const club=cleanName(input.value);if(!validName(club)){showMessage('name-message','Use 2–28 letters, numbers, spaces or punctuation.');return}const selection=clone({...draft,club,abbreviation:abbr(club)});if(!account){const ok=await connect({forceNew:true});if(!ok){render('access');return}}const initialBadge=validBadge(selection.badge)?selection.badge:randomBadge();changeDraft({...selection,badge:initialBadge,clubSuggested:false});await save(1,{club,abbreviation:account.club===club&&account.abbreviation?account.abbreviation:abbr(club),badge:initialBadge});storage.remove('bb.guest.draft');category=-1;optionPage=0;goStep(1)}));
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
    return `<svg viewBox="0 0 64 64"><path d="${SYMBOLS[index][1]}" fill="#000" fill-rule="evenodd"/></svg>`;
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
    if (edit) render('profile');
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
async function checkUsername(n,id='username-message'){const seq=++usernameSeq;if(!validUser(n)){showMessage(id,'Use 3–16 letters, numbers or underscores.');return false}showMessage(id,'Checking availability…');try{const a=await api('available',{username:n});if(seq!==usernameSeq)return false;showMessage(id,a.available?'Available':a.reserved?'Reserved username':'Username is taken',a.available);return a.available}catch(err){if(seq===usernameSeq)showMessage(id,err.message);return false}}
async function suggestUsername(){const gen=generation,seq=++usernameSeq;try{const a=await api('suggest-username');if(gen!==generation||seq!==usernameSeq||!$('username-input')||$('username-input').value.trim()||document.activeElement===$('username-input')||draft.usernameSuggested===false)return;if(a.username){$('username-input').value=a.username;changeDraft({username:a.username,usernameSuggested:true});showMessage('username-message','Available',true)}}catch(err){if(gen===generation&&seq===usernameSeq)showMessage('username-message','Choose your own username.')}}
function renderUsername(){page(`${title('username')}${identity({...draft,username:''})}<div class="field"><label for="username-input">Username</label><div class="input-prefix"><span>@</span><input id="username-input" value="${e(draft.username)}" placeholder="username" maxlength="16" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="username-message"></div><p class="message" id="username-message" aria-live="polite"></p></div>`,`${primary('continue')}<button class="link-btn" id="owner-access">Owner access</button>`);
 const input=$('username-input');const schedule=()=>{clearTimeout(suggestTimer);changeDraft({username:input.value,usernameSuggested:false});usernameSeq++;showMessage('username-message','');if(input.value.trim())suggestTimer=setTimeout(()=>checkUsername(input.value),230)};
 input.addEventListener('input',schedule);input.addEventListener('focus',()=>{if(draft.usernameSuggested===true){input.value='';schedule()}else if(!input.value){schedule()}});if(input.value)checkUsername(input.value);else if(draft.usernameSuggested!==false)suggestUsername();
 bind('continue',()=>run('continue',async()=>{const n=input.value.trim();if(!validUser(n)){showMessage('username-message','Use 3–16 letters, numbers or underscores.');return}try{await save(3,{username:n});goStep(3)}catch(err){if(conflict(err))render('username');else showMessage('username-message',err.message)}}));input.addEventListener('keydown',ev=>{if(ev.key==='Enter')$('continue').click()});
 bind('owner-access',()=>claimOwner('owner-access',()=>goStep(3)))
}
function friendButtons(p,relationship='none',incoming=false){let options=[];if(relationship==='pending'){options=incoming?[['accept','Accept'],['decline','Decline']]:[['cancel','Cancel request']]}else if(relationship==='accepted')options=[['remove','Remove']];else options=[['request','Add friend']];options.push(['block','Block']);return options.map(([op,label])=>`<button type="button" class="small-btn${op==='block'?' danger quiet-action':''}" data-friend="${op}" data-target="${e(p.id)}">${label}</button>`).join('')}
function playerCard(p,buttons){return `<div class="player paper">${badge(p.badge,44)}<div class="player-info"><strong>${e(p.club)}</strong><span>@${e(p.username)}</span></div><div class="player-actions">${buttons}</div></div>`}
function relationships(){const grouped=[['Incoming requests',friends.filter(f=>f.status==='pending'&&f.to===account.id)],['Friends',friends.filter(f=>f.status==='accepted')],['Sent requests',friends.filter(f=>f.status==='pending'&&f.from===account.id)]];return grouped.map(([name,list])=>list.length?`<h2 class="section-label">${name}</h2>${list.map(f=>playerCard(f.player,friendButtons(f.player,f.status,f.to===account.id))).join('')}`:'').join('')}
function bindFriendActions(root,refresh){root.querySelectorAll('[data-friend]').forEach(b=>b.addEventListener('click',()=>run(b,async()=>{const op=b.dataset.friend;if(['remove','block'].includes(op)&&!await ask(op==='block'?'Block this player?':'Remove this friend?',op==='block'?'Block':'Remove'))return;const out=await api('friend',{target:b.dataset.target,op});applySnapshot(out);await refresh();notify({request:'Request sent',accept:'Friend added',decline:'Request declined',cancel:'Request cancelled',remove:'Friend removed',block:'Player blocked',unblock:'Player unblocked'}[op])}))) }
async function searchPlayers(q=''){const gen=generation,seq=++searchSeq,list=$('search-results');if(!list)return;list.innerHTML=q?paragraph('Searching…','subtle'):'';try{const result=await api('search',{query:q});if(gen!==generation||seq!==searchSeq)return;const players=(result.players||[]).filter(p=>!friends.some(f=>f.player.id===p.id));list.innerHTML=players.length?`${q?'':'<h2 class="section-label">Suggested friend</h2>'}${players.map(p=>playerCard(p,friendButtons(p,p.relationship,p.incoming))).join('')}`:(q?paragraph('No new players found.','empty-state'): '');bindFriendActions(list,async()=>{renderRelationshipList();await searchPlayers($('friend-query')?.value.trim()||'')})}catch(err){if(gen===generation&&seq===searchSeq)list.innerHTML=paragraph(err.message,'subtle')}}
function renderRelationshipList(){const root=$('relationship-list');if(root){root.innerHTML=relationships();bindFriendActions(root,async()=>{renderRelationshipList();await searchPlayers($('friend-query')?.value.trim()||'')})}}
function renderFriends(onboarding){page(`${title(onboarding?'friends':'friends-page')}${paragraph(onboarding?'Find friends by username, or continue to your club.':'Find players by username.','body-text')}<div class="search-row"><div class="input-prefix"><span>@</span><input id="friend-query" aria-label="Search username" placeholder="Search username" maxlength="17" autocomplete="off" autocapitalize="none" spellcheck="false"></div>${ib('search','Search usernames','search-friends')}</div><div id="relationship-list" class="player-list"></div><div id="search-results" class="player-list" aria-live="polite"></div>`,primary(onboarding?'letsplay':'backhome','continue'),'');const input=$('friend-query');const search=()=>{clearTimeout(lookupTimer);searchPlayers(input.value.trim().replace(/^@/,''))};input.addEventListener('input',()=>{clearTimeout(lookupTimer);lookupTimer=setTimeout(search,300)});input.addEventListener('keydown',ev=>{if(ev.key==='Enter')search()});bind('search-friends',search);renderRelationshipList();searchPlayers();bind('continue',()=>run('continue',async()=>{if(onboarding){await save(4,{});storage.remove(key());render('home')}else render(friendsFrom)}))}

const KIT_NAMES = [['home','Home'],['away','Away'],['keeper','Keeper']];
function kitsMarkup(account, interactive = false) {
  const kits = kitColours(account.badge);
  return `<div class="kits">${KIT_NAMES.map(([key, label]) => interactive
    ? `<button type="button" class="kit" data-kit="${key}" aria-pressed="${key==='home'}" aria-label="Preview ${label.toLowerCase()} kit">${renderKit(kits[key], 64)}<span>${label}</span></button>`
    : `<div class="kit">${renderKit(kits[key], 64)}<span>${label}</span></div>`).join('')}</div>`;
}
function statMarkup(a){const s=a.stats||{};return `<div class="stats">${[['played','Played'],['won','Won'],['drawn','Drawn'],['lost','Lost']].map(([key,label])=>`<div class="stat paper"><strong>${Number(s[key])||0}</strong><span>${label}</span></div>`).join('')}</div>`}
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
function startMatch(button) {
  return run(button, async () => {
    let data;
    try {
      data = await api('match-start');
    } catch (err) {
      if (err.status !== 409 || !err.body.activeMatch) throw err;
      if (!await ask('Restart the unfinished practice match?', 'Restart match')) return;
      data = await api('match-start', {restart: err.body.activeMatch});
    }
    activeMatch = data.match;
    render('match');
  });
}
function renderHome() {
  if (!accountReady()) {
    goStep(Math.min(account?.step || 0, 3));
    return;
  }
  const incoming = friends.filter(friend => friend.status === 'pending' && friend.to === account.id).length;
  const tiles = [
    ['home-profile', 'profile', 'Profile', 'View club stats'],
    ['home-settings', 'settings', 'Settings', 'Edit club details'],
    ['home-friends', 'users', 'Friends', incoming ? `${incoming} pending ${incoming===1?'request':'requests'}` : 'Add and manage friends'],
    ['practice-match', 'whistle', 'Practice match', '45-second practice'],
  ];
  page(`<div class="menu-anchor">${ib('menu','Menu','menu-toggle','surface-icon')}</div>
    <div class="home-hero">
      <canvas id="kit-character" class="kit-character" width="321" height="500" role="img" aria-label="Your player in the home kit"></canvas>
      <div class="home-kit"><h2 class="kit-label">Kit</h2><div class="paper">${kitsMarkup(account, true)}</div></div>
    </div>
    <div class="home-controls">${tiles.map(([id, symbol, label, description]) => `<button type="button" class="home-tile" id="${id}">${icon(symbol)}<span class="tile-label">${label}</span><span class="tile-description">${description}</span></button>`).join('')}</div>`,
    primary('start','start-match','play'), 'home-content');

  const menuToggle = $('menu-toggle');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-controls', 'game-menu');
  bind('menu-toggle', () => { if (!busy) toggleMenu(); });
  bind('home-profile', () => render('profile'));
  bind('home-settings', openSettings);
  bind('home-friends', openFriends);
  bind('practice-match', () => startMatch('practice-match'));
  bind('start-match', () => startMatch('start-match'));

  const kits = kitColours(account.badge);
  const canvas = $('kit-character');
  recolourCharacter(canvas, kits.home);
  const buttons = [...screen.querySelectorAll('[data-kit]')];
  buttons.forEach(button => button.addEventListener('click', () => {
    buttons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    canvas.setAttribute('aria-label', `Your player in the ${button.dataset.kit} kit`);
    recolourCharacter(canvas, kits[button.dataset.kit]);
  }));
}
function renderProfile(){page(`${title('profile')}${identity(account,true)}${statMarkup(account)}${kitsMarkup(account)}<div class="action-row">${secondary('editclub','edit-club')}${secondary('editbadge','edit-badge')}</div><div class="action-row">${secondary('friendsbutton','club-friends')}${secondary('accountbutton','club-account')}</div>${paragraph(`${friends.filter(f=>f.status==='accepted').length} friends${friends.filter(f=>f.status==='pending'&&f.to===account.id).length?' · '+friends.filter(f=>f.status==='pending'&&f.to===account.id).length+' requests':''}`,'subtle')}`,primary('backhome','continue'),'');bind('continue',()=>render('home'));bind('edit-club',openSettings);bind('edit-badge',()=>{draft=cleanDraft(account);dirty=false;category=-1;optionPage=0;render('badge-edit')});bind('club-friends',openFriends);bind('club-account',()=>render('account'));}
function renderSettings(){page(`${title('settings')}<div class="settings-fields"><div class="field"><label for="edit-name">Club name</label><input id="edit-name" maxlength="28" value="${e(draft.club)}" autocomplete="off" autocorrect="off" spellcheck="false"></div><div class="field"><label for="edit-abbr">Abbreviation</label><input id="edit-abbr" spellcheck="false" autocorrect="off" maxlength="3" value="${e(draft.abbreviation)}" autocapitalize="characters" autocomplete="off"></div><div class="field"><label for="edit-username">Username</label><div class="input-prefix"><span>@</span><input id="edit-username" maxlength="16" value="${e(draft.username)}" autocomplete="off" autocapitalize="none" spellcheck="false" ${account.isOwner?'readonly':''}></div><p class="message" id="edit-user-message"></p></div></div>`,primary('save','continue'));
 const read=()=>changeDraft({club:$('edit-name').value,abbreviation:$('edit-abbr').value.toUpperCase(),username:$('edit-username').value});for(const id of ['edit-name','edit-abbr','edit-username'])$(id).addEventListener('input',read);$('edit-username').addEventListener('input',()=>{clearTimeout(suggestTimer);suggestTimer=setTimeout(()=>checkUsername($('edit-username')?.value||'','edit-user-message'),250)});bind('continue',()=>run('continue',async()=>{read();const club=cleanName(draft.club),abbreviation=draft.abbreviation.trim().toUpperCase(),username=draft.username.trim();if(!validName(club)||!(/^[A-Z0-9]{3}$/).test(abbreviation)||!validUser(username)){notify('Check the name, abbreviation and username.');return}await save(4,{club,abbreviation,username,badge:draft.badge});render(settingsFrom)}))}
function renderAccount(){page(`${title('account')}<div class="info-panel"><strong>Account recovery</strong><p>${account.hasRecovery?'You have a recovery code. Generating another will revoke the old code.':'Save a private recovery code to restore this club on another device.'}</p>${recoveryCode?`<div class="code-box paper" id="recovery-value">${e(recoveryCode)}</div><button class="small-btn" id="copy-code">Copy recovery code</button>`:''}<button class="secondary wide" id="generate-code">${account.hasRecovery?'Generate new code':'Create recovery code'}</button><button class="secondary wide" id="restore-account">${e(LABELS.recover)}</button></div>${account.blocked?.length?`<h2 class="section-label">Blocked players</h2><div class="player-list" id="blocked-list">${account.blocked.map(p=>playerCard(p,`<button class="small-btn" data-friend="unblock" data-target="${e(p.id)}">Unblock</button>`)).join('')}</div>`:''}<details class="account-details"><summary>Advanced account options</summary><div class="info-panel"><strong>Account ID</strong><p class="code-box paper">${e(account.id)}</p>${account.isOwner?'<p>Verified owner · @Louis</p>':'<button class="secondary wide" id="owner-account">Owner access</button>'}<a href="./gallery.html" class="link-btn" aria-label="Open badge gallery">Badge gallery</a></div></details>`,primary('backhome','continue'),'');bind('continue',()=>render('home'));bind('generate-code',()=>run('generate-code',async()=>{if(account.hasRecovery&&!await ask('Replace your existing recovery code?','Replace code'))return;const out=await api('recovery-create');applySnapshot(out);recoveryCode=out.code;render('account')}));bind('copy-code',()=>run('copy-code',async()=>{await navigator.clipboard.writeText(recoveryCode);notify('Recovery code copied. Keep it private.')}));bind('restore-account',()=>{recoveryCode='';recoveryFrom='account';render('recover')});bind('owner-account',()=>claimOwner('owner-account',()=>render('account')));if($('blocked-list'))bindFriendActions($('blocked-list'),async()=>render('account'))}
function renderRecover(){page(`${title('recovery')}<div class="field"><label for="recovery-input">Recovery code</label><input id="recovery-input" type="password" placeholder="BB-…" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="46"><p id="recovery-message" class="message" aria-live="polite"></p></div>${paragraph('Use the private code saved on your other device. Your club, friends and progress will be restored.','subtle')}`,primary('recoverbutton','continue'));bind('continue',()=>run('continue',async()=>{try{const code=$('recovery-input').value.trim(),out=await api('recover',{code});applySnapshot(out,{restore:true});recoveryCode='';storage.remove('bb.bootstrap');render(accountReady()?'home':STEPS[activeStep])}catch(err){showMessage('recovery-message',err.message)}}))}
let activeMatch=null,matchResult=null;
function renderMatch(){if(!activeMatch){render('home');return}screen.innerHTML=`<div class="page"><div class="match-content"><div class="scoreboard paper"><span>${e(account.abbreviation)}</span><span class="score" id="match-score">0 : 0</span><span class="clock" id="match-clock">0:45</span></div><div class="pitch-wrap"><canvas class="pitch-canvas" id="match-pitch" width="300" height="460" aria-label="Football practice pitch"></canvas><div id="match-flash" class="match-flash" hidden></div></div><div class="match-controls"><div class="match-joystick">${ib('arrow-left','Move up','move-up','up')}${ib('arrow-left','Move left','move-left','left')}${ib('arrow-left','Move right','move-right','right')}${ib('arrow-left','Move down','move-down','down')}</div>${primary('shoot','shoot')}</div><p class="match-tip">Move using arrows or drag on the pitch. Shoot past the keeper.</p></div></div>`;const id=activeMatch;matchController=startPractice({canvas:$('match-pitch'),flashLabel:$('match-flash'),score:$('match-score'),clock:$('match-clock'),shoot:$('shoot'),directions:{up:$('move-up'),down:$('move-down'),left:$('move-left'),right:$('move-right')},kits:kitColours(account.badge),async finish(goals,conceded){if(activeMatch!==id)return;matchResult={goals,conceded,saved:false};try{const out=await api('match-finish',{match:id,goals,conceded});applySnapshot(out);matchResult.saved=true;activeMatch=null}catch(err){notify(err.message)}render('match-result')}})}
async function leaveMatch(){if(route==='match'&&!await ask('Leave this practice match?','Leave match'))return;const id=activeMatch;activeMatch=null;if(matchController){matchController.destroy();matchController=null}if(id)try{await api('match-abandon',{match:id})}catch{}render('home')}
function renderResult(){const r=matchResult||{goals:0,conceded:0,saved:false};page(`${title('match-result')}${identity(account)}<div class="scoreboard paper"><span>${e(account.abbreviation)}</span><strong class="score">${r.goals} : ${r.conceded}</strong><span>Keeper</span></div>${paragraph(r.saved?'Practice result saved.':'Result could not be saved yet.')}`,`${!r.saved&&activeMatch?'<button class="primary" id="retry-result">Save result</button>':''}${primary('backhome','continue')}`);bind('retry-result',()=>run('retry-result',async()=>{const out=await api('match-finish',{match:activeMatch,goals:r.goals,conceded:r.conceded});applySnapshot(out);activeMatch=null;r.saved=true;render('match-result')}));bind('continue',()=>{if(activeMatch)leaveMatch();else render('home')})}
const characterJobs=new WeakMap();
async function recolourCharacter(canvas,kit){if(!canvas)return;const job=Symbol();characterJobs.set(canvas,job);const img=new Image();img.src=image('guide.webp');try{await img.decode()}catch{return}if(!canvas.isConnected||characterJobs.get(canvas)!==job)return;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,canvas.width,canvas.height);const data=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=data.data;const rgb=kit.shirt.slice(1).match(/../g).map(n=>parseInt(n,16));for(let i=0;i<pixels.length;i+=4){const y=Math.floor(i/4/canvas.width)/canvas.height,r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(y>.38&&y<.70&&pixels[i+3]>0&&r>g*1.65&&r>b*1.28&&g<100&&r>85){const lum=r/255;pixels[i]=Math.round(rgb[0]*lum);pixels[i+1]=Math.round(rgb[1]*lum);pixels[i+2]=Math.round(rgb[2]*lum)}}ctx.putImageData(data,0,0)}
async function synchronize(force=false){
 if(syncRunning||(!force&&busy)||!account||['loading','match','recover','access','error'].includes(route)||document.hidden)return;
 const capturedId=account.id,capturedRev=account.rev,epoch=operationEpoch,gen=generation;syncRunning=true;
 try{
  const out=await session();
  if(operationEpoch!==epoch||generation!==gen||account?.id!==capturedId||account?.rev!==capturedRev||(!force&&busy))return;
  if(!out.account){account=null;friends=[];recoveryCode='';render('access');notify('Your session ended. Restore your club.');return}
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
 }catch(err){if(err.status===401&&operationEpoch===epoch&&generation===gen){account=null;friends=[];recoveryCode='';render('access');notify('Restore your club to continue.')}}finally{syncRunning=false}
}
let registration=null;if('serviceWorker'in navigator){registration=navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>null)}
async function refreshGame(){const reg=await registration;if(reg)await reg.update().catch(()=>{});try{const r=await fetch(`./?refresh=${Date.now()}`,{cache:'no-store'});const text=await r.text();const version=new DOMParser().parseFromString(text,'text/html').querySelector('meta[name="bitballerz-version"]')?.content;if(version&&version!==VERSION){location.replace(`./?refresh=${Date.now()}`);return}}catch{}await synchronize(true);notify('Club refreshed')}
window.addEventListener('focus',()=>synchronize());document.addEventListener('visibilitychange',()=>{if(!document.hidden)synchronize()});window.addEventListener('pageshow',event=>{if(event.persisted)synchronize()});window.addEventListener('storage',ev=>{if(ev.key==='bb.hasAccount')synchronize()});setInterval(synchronize,12000);
(async()=>{const start=performance.now();let result,error;try{result=await connect()}catch(err){error=err}await pause(Math.max(0,4600-(performance.now()-start)));if(error){showError(error);return}if(result===true)render(accountReady()?'home':STEPS[activeStep]);else if(result===false)render('access');else{activeStep=0;render('name')}})();
