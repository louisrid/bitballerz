import {createHash,createHmac,randomBytes,randomUUID,scryptSync,timingSafeEqual} from 'node:crypto';
import {validBadge,PRESETS,kitColours} from '../src/badges.mjs';
const SESSION='__Host-bb_session';
const TTL=180*86400000, DAY=86400000;
const recommendedHandle='lou';
const reserved=new Set(['louis','admin','administrator','root','system','support','moderator','mod','staff','bitballerz','official','null','undefined','constructor','prototype','__proto__','security','owner','help','api','netlify']);
const hash=x=>createHash('sha256').update(x).digest('hex');
const secret=()=>randomBytes(32).toString('base64url');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const fail=(status,message,extra={})=>{throw Object.assign(new Error(message),{status,extra})};
// Passwords are stored only as a salted scrypt hash.
const SCRYPT={N:16384,r:8,p:1};
const validPassword=p=>typeof p==='string'&&p.length>=6&&p.length<=100;
function passwordHash(p){const salt=randomBytes(16);return 's1$'+salt.toString('base64url')+'$'+scryptSync(p,salt,32,SCRYPT).toString('base64url')}
function passwordMatches(p,stored){if(!validPassword(p)||typeof stored!=='string')return false;const [v,salt,key]=stored.split('$');if(v!=='s1'||!salt||!key)return false;return equal(scryptSync(p,Buffer.from(salt,'base64url'),32,SCRYPT).toString('base64url'),key)}
const isID=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const username=x=>typeof x==='string'&&/^[a-zA-Z0-9_]{3,16}$/.test(x);
const cleanName=x=>typeof x==='string'?x.normalize('NFKC').replace(/[\u2018\u2019]/g,"'").trim().replace(/\s+/g,' '):'';
const validName=x=>x.length>=2&&x.length<=28&&/^[\p{L}\p{N} .'&-]+$/u.test(x);
const blank=()=>({schema:1,ownerId:null,accounts:{},sessions:{},bootstraps:{},links:{},rates:{}});
const pair=(a,b)=>[a,b].sort().join(':');
const cookie=(token)=>`${SESSION}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(TTL/1000)}`;
const getToken=req=>{const t=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(SESSION+'='))?.slice(SESSION.length+1);return t&&/^[\w-]{43}$/.test(t)?t:null};
function publicAccount(a){return {id:a.id,club:a.club,abbreviation:a.abbreviation,username:a.username,badge:a.badge,stats:a.stats}}
function ownAccount(w,a){return {...publicAccount(a),rev:a.rev,step:a.step,complete:a.step===4,hasPassword:!!a.passwordHash,isOwner:w.ownerId===a.id,kits:kitColours(a.badge),blocked:a.blocks.map(id=>w.accounts[id]).filter(Boolean).map(publicAccount)}}
function allowedName(w,a,name){if(!username(name))return false;const n=name.toLowerCase();if(reserved.has(n)&&!(n==='louis'&&w.ownerId===a.id))return false;return !Object.values(w.accounts).some(p=>p.id!==a.id&&p.username?.toLowerCase()===n)}
const blocked=(w,a,b)=>a.blocks.includes(b.id)||b.blocks.includes(a.id);
function links(w,a){return Object.values(w.links).filter(l=>['pending','accepted'].includes(l.status)&&(l.from===a.id||l.to===a.id)).map(l=>({from:l.from,to:l.to,status:l.status,player:publicAccount(w.accounts[l.from===a.id?l.to:l.from])}))}
function snapshot(w,a){return {account:ownAccount(w,a),friends:links(w,a)}}
function issueSession(w,id,now){const token=secret();for(const [k,v] of Object.entries(w.sessions))if(v.until<=now)delete w.sessions[k];const owned=Object.entries(w.sessions).filter(([,v])=>v.id===id).sort((a,b)=>a[1].created-b[1].created);while(owned.length>=12)delete w.sessions[owned.shift()[0]];w.sessions[hash(token)]={id,until:now+TTL,created:now};return token}
function findAccount(w,token,now){if(!token)return null;const s=w.sessions[hash(token)];return s&&s.until>now?w.accounts[s.id]||null:null}
function rate(w,key,limit,ms,now){for(const [k,v] of Object.entries(w.rates))if(v.end<=now)delete w.rates[k];const v=w.rates[key]||{n:0,end:now+ms};if(v.n>=limit)fail(429,'Too many attempts. Try again later.');v.n++;w.rates[key]=v}
function revise(a){a.rev++;a.updated=Date.now()}
function assertRevision(w,a,rev){if(rev!==a.rev)fail(409,'Your club changed on another device. Latest data loaded.',snapshot(w,a))}
async function transact(store,operation){for(let i=0;i<8;i++){const entry=await store.getWithMetadata('world',{type:'json',consistency:'strong'});const w=entry?.data??blank();if(w.schema!==1)fail(503,'Account service needs an update.');const outcome=operation(w);if(!outcome.write)return outcome;const value=JSON.stringify(w);if(Buffer.byteLength(value)>5*1024*1024)fail(503,'Account storage is at capacity.');const result=await store.set('world',value,entry?{onlyIfMatch:entry.etag}:{onlyIfNew:true});if(result.modified)return outcome;await new Promise(r=>setTimeout(r,12+Math.random()*24))}fail(409,'The club service is busy. Please try again.')}
// The owner secret may be set as its sha256 hex digest or as the plain secret.
export function ownerHashFrom(value){const v=typeof value==='string'?value.trim():'';return !v?'':/^[0-9a-f]{64}$/i.test(v)?v.toLowerCase():hash(v);}
export function createHandler({store,ownerClaimHash='',rateSecret='',clock=Date.now}={}){return async(req,context={})=>{
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','Netlify-CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Cookie'};
 const response=(body,status=200,token=null,clear=false)=>new Response(JSON.stringify(body),{status,headers:token?{...headers,'Set-Cookie':cookie(token)}:clear?{...headers,'Set-Cookie':`${SESSION}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`}:headers});
 try{
  const url=new URL(req.url);
  if(req.method==='GET'){const e=await store.getWithMetadata('world',{type:'json',consistency:'strong'});if(e&&e.data?.schema!==1)fail(503,'Storage schema mismatch');return response({ok:true,service:'bitballerz-accounts',schema:1})}
  if(req.method!=='POST')return response({error:'Method not allowed'},405);
  if(req.headers.get('origin')!==url.origin||req.headers.get('sec-fetch-site')==='cross-site')return response({error:'Invalid request origin'},403);
  if(!req.headers.get('content-type')?.startsWith('application/json'))return response({error:'JSON required'},415);
  const raw=await req.text();if(raw.length>8192)fail(413,'Request too large');let body;try{body=JSON.parse(raw)}catch{fail(400,'Invalid JSON')};if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'Invalid request');const action=body.action,now=clock(),token=getToken(req);
  const out=await transact(store,w=>{
    let a=findAccount(w,token,now);
    if(action==='session'){if(token&&!a)return {write:false,clear:true,body:{account:null,friends:[],expired:true}};return {write:false,body:a?snapshot(w,a):{account:null,friends:[]}}}
    if(action==='create'){
      if(a)return {write:false,body:snapshot(w,a)};
      if(token)fail(401,'Your session expired. Log in again.');
      if(typeof body.nonce!=='string'||!/^[\w-]{32,100}$/.test(body.nonce))fail(400,'Invalid account request.');
      for(const [key,v] of Object.entries(w.bootstraps))if(v.until<=now)delete w.bootstraps[key];
      const key=hash(body.nonce);const previous=w.bootstraps[key];
      if(previous&&w.accounts[previous.id]){a=w.accounts[previous.id];return {write:true,body:snapshot(w,a),token:issueSession(w,a.id,now)}}
      if(context.ip&&rateSecret)rate(w,'create:'+createHmac('sha256',rateSecret).update(context.ip).digest('hex'),12,3600000,now);
      if(Object.keys(w.accounts).length>=8000)fail(503,'New accounts are temporarily paused.');
      const id=randomUUID();a={id,club:'',abbreviation:'',username:'',badge:{...PRESETS[0]},rev:0,step:0,blocks:[],sent:[],stats:{played:0,won:0,drawn:0,lost:0,goals:0},passwordHash:null,created:now,updated:now};w.accounts[id]=a;w.bootstraps[key]={id,until:now+600000};return {write:true,body:snapshot(w,a),token:issueSession(w,id,now)};
    }
    if(action==='login'){
      if(context.ip&&rateSecret)rate(w,'login:'+createHmac('sha256',rateSecret).update(context.ip).digest('hex'),20,3600000,now);
      const name=typeof body.username==='string'?body.username.trim().replace(/^@/,'').toLowerCase():'',password=typeof body.password==='string'?body.password:'';
      const wrong={write:true,status:403,body:{error:'Wrong username or password.'}};
      if(!/^[a-z0-9_]{3,16}$/.test(name)||!password||password.length>100)return {...wrong,write:!!(context.ip&&rateSecret)};
      rate(w,'login-user:'+name,30,3600000,now);
      // The owner can always log in as louis with the owner secret.
      if(name==='louis'&&ownerClaimHash&&equal(hash(password.trim()),ownerClaimHash)){
        const owner=w.ownerId&&w.accounts[w.ownerId];
        if(!owner)return {write:true,status:409,body:{error:'The louis club has not been created yet. Go back, tap Create your club and choose the username louis.'}};
        return {write:true,body:snapshot(w,owner),token:issueSession(w,owner.id,now)};
      }
      const found=Object.values(w.accounts).find(p=>p.username&&p.username.toLowerCase()===name);
      if(!found||!passwordMatches(password,found.passwordHash))return wrong;
      return {write:true,body:snapshot(w,found),token:issueSession(w,found.id,now)};
    }
    if(action==='logout'){if(token)delete w.sessions[hash(token)];return {write:!!token,clear:true,body:{account:null,friends:[]}}}
    if(!a)fail(401,'Session required.');
    if(action==='available'){const n=body.username;return {write:false,body:{available:allowedName(w,a,n),reserved:typeof n==='string'&&reserved.has(n.toLowerCase())&&!(n.toLowerCase()==='louis'&&w.ownerId===a.id)}}}
    if(action==='suggest-username'){
      if(a.username)return {write:false,body:{username:a.username}};
      let base=a.club.normalize('NFKD').replace(/[^a-zA-Z0-9]/g,'').toLowerCase().slice(0,12)||'club';
      if(base.length<3)base=(base+'_club').slice(0,12);
      if(allowedName(w,a,base))return {write:false,body:{username:base}};
      for(let n=10;n<10000;n++){const candidate=base+n;if(allowedName(w,a,candidate))return {write:false,body:{username:candidate}}}
      return {write:false,body:{username:null}};
    }
    if(action==='search'){
      const q=typeof body.query==='string'?body.query.trim().replace(/^@/,'').toLowerCase():'';if(q&&!/^[a-z0-9_]{2,16}$/.test(q))return {write:false,body:{players:[]}};
      // The default suggestion comes only from the real registered @lou account.
      // Never seed a profile or substitute another player if the handle is absent.
      const list=q?Object.values(w.accounts).filter(p=>p.username?.toLowerCase().startsWith(q)):Object.values(w.accounts).filter(p=>p.username?.toLowerCase()===recommendedHandle&&!['pending','accepted'].includes(w.links[pair(a.id,p.id)]?.status));
      const players=list.filter(p=>p&&p.id!==a.id&&p.username&&p.club&&p.step>=3&&!blocked(w,a,p)).sort((x,y)=>Number(y.username.toLowerCase()===q)-Number(x.username.toLowerCase()===q)).slice(0,12).map(p=>({...publicAccount(p),relationship:w.links[pair(a.id,p.id)]?.status||'none',incoming:w.links[pair(a.id,p.id)]?.to===a.id}));return {write:false,body:{players}};
    }
    if(action==='save'){
      assertRevision(w,a,body.rev);const step=body.step;
      if(!Number.isInteger(step)||step<0||step>4||step>a.step+1)fail(400,'Invalid setup step.');
      const p=body.patch||{};if(typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['club','abbreviation','badge','username'].includes(k)))fail(400,'Invalid club fields.');
      if('club'in p){const n=cleanName(p.club);if(!validName(n))fail(400,'Use a club name of 2-28 characters.');a.club=n}
      if('abbreviation'in p){if(typeof p.abbreviation!=='string'||!(/^[A-Z0-9]{3}$/).test(p.abbreviation))fail(400,'Use three letters or numbers.');a.abbreviation=p.abbreviation}
      if('badge'in p){if(!validBadge(p.badge))fail(400,'Invalid badge selection.');a.badge=Object.fromEntries(['shape','symbol','palette','pattern'].map(k=>[k,p.badge[k]]))}
      if('username'in p){if(!username(p.username))fail(400,'Use 3-16 letters, numbers or underscores.');if(a.id===w.ownerId&&p.username.toLowerCase()!=='louis')fail(400,'The owner username is permanent.');if(!allowedName(w,a,p.username))fail(409,'That username is unavailable.');a.username=a.id===w.ownerId?'Louis':p.username}
      if(step>=1&&(!validName(a.club)||!(/^[A-Z0-9]{3}$/).test(a.abbreviation)))fail(400,'Choose your club name first.');
      if(step>=3&&!username(a.username))fail(400,'Choose your username first.');
      a.step=Math.max(a.step,step);revise(a);return {write:true,body:snapshot(w,a)};
    }
    if(action==='claim-owner'){
      if(w.ownerId&&w.ownerId!==a.id)fail(409,'The owner username has already been claimed.');
      rate(w,'owner:'+a.id,8,3600000,now);
      if(!ownerClaimHash||typeof body.code!=='string'||body.code.length>100||!equal(hash(body.code.trim()),ownerClaimHash))return {write:true,status:403,body:{error:'Owner activation code not recognised.'}};
      if(!a.club||a.step<2)fail(400,'Create your club and badge first.');
      w.ownerId=a.id;a.username='Louis';a.step=Math.max(a.step,3);revise(a);return {write:true,body:snapshot(w,a)};
    }
    if(action==='set-password'){
      if(a.step<3||!a.username)fail(403,'Choose your username first.');
      if(!validPassword(body.password))fail(400,'Use a password of 6 to 100 characters.');
      a.passwordHash=passwordHash(body.password);delete a.recoveryHash;revise(a);return {write:true,body:snapshot(w,a)};
    }
    if(action==='friend'){
      if(!a.username||a.step<3)fail(403,'Finish choosing your username first.');
      if(!isID(body.target)||body.target===a.id)fail(400,'Choose another player.');const p=w.accounts[body.target];if(!p||!p.username||p.step<3)fail(404,'Player not found.');const id=pair(a.id,p.id),l=w.links[id],op=body.op;
      if(op==='block'){if(!a.blocks.includes(p.id)){if(a.blocks.length>=250)fail(429,'Block list is full.');a.blocks.push(p.id)}delete w.links[id];revise(a);return {write:true,body:snapshot(w,a)}}
      if(op==='unblock'){a.blocks=a.blocks.filter(x=>x!==p.id);revise(a);return {write:true,body:snapshot(w,a)}}
      if(blocked(w,a,p))fail(404,'Player not available.');
      if(op==='add'){
        if(l?.status==='accepted')return {write:false,body:snapshot(w,a)};
        if(l?.status!=='pending'){
          if(l&&now-l.updated<(l.status==='declined'?DAY:60000))fail(429,'Please wait before adding this player again.');
          a.sent=a.sent.filter(t=>now-t<DAY);if(a.sent.length>=10)fail(429,'Daily friend add limit reached.');
          if(links(w,a).length>=250||links(w,p).length>=250)fail(429,'Friend list is full.');
          a.sent.push(now);
        }
        w.links[id]={from:a.id,to:p.id,status:'accepted',updated:now};
      }else if(op==='request'){
        if(l&&['pending','accepted'].includes(l.status))fail(409,'Already connected or requested.');if(l&&now-l.updated< (l.status==='declined'?DAY:60000))fail(429,'Please wait before sending another request.');
        a.sent=a.sent.filter(t=>now-t<DAY);if(a.sent.length>=10)fail(429,'Daily friend request limit reached.');
        if(links(w,a).length>=250||links(w,p).length>=250)fail(429,'Friend list is full.');
        a.sent.push(now);w.links[id]={from:a.id,to:p.id,status:'pending',updated:now};
      }else if(op==='accept'||op==='decline'){if(l?.status!=='pending'||l.to!==a.id)fail(403,'No incoming request.');l.status=op==='accept'?'accepted':'declined';l.updated=now}
      else if(op==='cancel'){if(l?.status!=='pending'||l.from!==a.id)fail(403,'No outgoing request.');l.status='cancelled';l.updated=now}
      else if(op==='remove'){if(l?.status!=='accepted')fail(404,'Not friends.');l.status='removed';l.updated=now}
      else fail(400,'Unknown friend action.');return {write:true,body:snapshot(w,a)};
    }
    fail(400,'Unknown action.');
  });return response(out.body,out.status||200,out.token,out.clear);
 }catch(err){if(!err.status)console.error('BitBallerz account service:',err.name,err.message);return response({error:err.status?err.message:'The club service is unavailable. Try again.',...(err.extra||{})},err.status||503)}
}}

export async function readCareerIdentity(store,request,{now=Date.now(),includeDirectory=false}={}){
 const world=(await store.getWithMetadata('world',{type:'json',consistency:'strong'}))?.data;
 if(!world)return null;
 if(world.schema!==1)fail(503,'Account service needs an update.');
 const account=findAccount(world,getToken(request),now);
 if(account?.step!==4)return null;
 const peers=links(world,account)
  .filter(link=>link.status==='accepted'&&link.player&&world.accounts[link.player.id]?.step===4)
  .map(link=>world.accounts[link.player.id])
  .filter(peer=>!blocked(world,account,peer));
 const identity=entry=>({id:entry.id,club:entry.club,username:entry.username,badge:entry.badge});
 return {
  account:{...publicAccount(account),complete:true},
  friends:[account,...peers].map(identity),
  ...(includeDirectory?{directory:Object.values(world.accounts)
   .filter(entry=>entry.step===4&&!blocked(world,account,entry)).map(entry=>({...identity(entry),relationship:world.links[pair(account.id,entry.id)]?.status??'none',incoming:world.links[pair(account.id,entry.id)]?.to===account.id}))}:{})
 };
}

export async function readActiveClubs(store){
 const world=(await store.getWithMetadata('world',{type:'json',consistency:'strong'}))?.data;
 if(!world)return new Map();
 if(world.schema!==1)fail(503,'Account service needs an update.');
 return new Map(Object.values(world.accounts).filter(account=>account.step===4)
  .map(account=>[account.id,publicAccount(account)]));
}
