import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createHandler} from '../server/account.mjs';import {PRESETS,validBadge,kitColours,contrast,SHAPES,SYMBOLS,PALETTES,PATTERNS,renderBadge} from '../src/badges.mjs';import {MemoryStore} from './store.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
function fixture(){let now=100000;const store=new MemoryStore(),handler=createHandler({store,ownerClaimHash:sha('test-owner-code-not-production'),rateSecret:'test-rate-secret',clock:()=>now});const clients=[];function client(){let cookie='';const n='client_nonce_'+String(clients.length+1).padStart(32,'0');const call=async(action,params={},origin='https://bitballerz.test')=>{const r=await handler(new Request('https://bitballerz.test/api/club',{method:'POST',headers:{'content-type':'application/json',origin,cookie},body:JSON.stringify({action,...params})}),{ip:'127.0.0.1'});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];assert.equal(r.headers.get('cache-control'),'private, no-store, max-age=0');return {status:r.status,...await r.json()}};const c={call,create:()=>call('create',{nonce:n}),get cookie(){return cookie}};clients.push(c);return c}return {client,advance:ms=>now+=ms,store}}
async function onboard(c,name,user){let r=await c.create();assert.equal(r.status,200);r=await c.call('save',{rev:r.account.rev,step:1,patch:{club:name,abbreviation:'ABC',badge:PRESETS[5]}});assert.equal(r.status,200);r=await c.call('save',{rev:r.account.rev,step:2,patch:{badge:PRESETS[5]}});assert.equal(r.status,200);if(user){r=await c.call('save',{rev:r.account.rev,step:3,patch:{username:user}});assert.equal(r.status,200);r=await c.call('save',{rev:r.account.rev,step:4,patch:{}});assert.equal(r.status,200)}return r.account}
test('anonymous session, idempotent creation, server persistence, reserved names',async()=>{const f=fixture(),a=f.client();assert.equal((await a.call('session')).account,null);const r=await a.create();assert.equal(r.status,200);assert.match(a.cookie,/^__Host-bb_session=/);assert.equal((await a.create()).account.id,r.account.id);assert.equal((await a.call('available',{username:'LOUIS'})).available,false);assert.equal((await a.call('available',{username:'Administrator'})).available,false);assert.equal((await a.call('save',{rev:r.account.rev,step:4,patch:{}})).status,400);assert.equal((await a.call('session',{},'https://other.example')).status,403);assert.equal((await a.call('search',{query:'louis'})).players.length,0)});
test('case-insensitive uniqueness under concurrent writes, draft and badge validation',async()=>{const f=fixture(),a=f.client(),b=f.client();const aa=await onboard(a,'Forest FC'),bb=await onboard(b,'River Town');assert.equal((await a.call('save',{rev:aa.rev,step:3,patch:{username:'not allowed'}})).status,400);assert.equal((await a.call('save',{rev:aa.rev,step:2,patch:{badge:{shape:900}}})).status,400);const results=await Promise.all([a.call('save',{rev:aa.rev,step:3,patch:{username:'SameName'}}),b.call('save',{rev:bb.rev,step:3,patch:{username:'samename'}})]);assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);assert.notEqual(aa.id,bb.id)});
test('owner activation, recovery, same identity on second device, stale-write protection',async()=>{const f=fixture(),a=f.client(),b=f.client(),other=f.client();let aa=await onboard(a,'Northbridge City');await onboard(other,'United FC');assert.equal((await a.call('claim-owner',{code:'wrong'})).status,403);let r=await a.call('claim-owner',{code:'test-owner-code-not-production'});assert.equal(r.status,200);assert.equal(r.account.username,'Louis');assert.equal(r.account.id,aa.id);assert.equal((await other.call('claim-owner',{code:'test-owner-code-not-production'})).status,409);assert.equal((await other.call('search',{query:'louis'})).players[0].id,aa.id);assert.equal((await other.call('search',{query:''})).players.length,0);r=await a.call('save',{rev:r.account.rev,step:4,patch:{}});assert.equal(r.account.complete,true);r=await a.call('set-password',{password:'north-pass'});assert.equal(r.status,200);assert.equal(r.account.hasPassword,true);let restored=await b.call('login',{username:'louis',password:'north-pass'});assert.equal(restored.account.id,aa.id);assert.equal(restored.account.username,'Louis');const rev=restored.account.rev;let change=await b.call('save',{rev,step:4,patch:{club:'Northbridge Athletic'}});assert.equal(change.status,200);let stale=await a.call('save',{rev,step:4,patch:{club:'Stale FC'}});assert.equal(stale.status,409);assert.equal(stale.account.club,'Northbridge Athletic');assert.equal((await a.call('save',{rev:change.account.rev,step:4,patch:{username:'other'}})).status,400);assert.equal((await a.call('set-password',{password:'changed-pass'})).status,200);assert.equal((await f.client().call('login',{username:'Louis',password:'north-pass'})).status,403);assert.equal((await f.client().call('login',{username:'@louis',password:'changed-pass'})).status,200)});
test('friend lifecycle, self and duplicate requests, block and unblock, request cooldown',async()=>{const f=fixture(),a=f.client(),b=f.client();const aa=await onboard(a,'Forest FC','forest'),bb=await onboard(b,'River FC','river');assert.equal((await a.call('friend',{target:aa.id,op:'request'})).status,400);assert.equal((await a.call('friend',{target:bb.id,op:'request'})).status,200);assert.equal((await a.call('friend',{target:bb.id,op:'request'})).status,409);assert.equal((await a.call('friend',{target:bb.id,op:'accept'})).status,403);assert.equal((await b.call('friend',{target:aa.id,op:'decline'})).status,200);assert.equal((await a.call('friend',{target:bb.id,op:'request'})).status,429);f.advance(86400001);assert.equal((await a.call('friend',{target:bb.id,op:'request'})).status,200);assert.equal((await a.call('friend',{target:bb.id,op:'cancel'})).status,200);f.advance(60001);assert.equal((await a.call('friend',{target:bb.id,op:'request'})).status,200);assert.equal((await b.call('friend',{target:aa.id,op:'accept'})).friends[0].status,'accepted');assert.equal((await a.call('session')).friends[0].status,'accepted');assert.equal((await b.call('friend',{target:aa.id,op:'remove'})).friends.length,0);f.advance(60001);assert.equal((await a.call('friend',{target:bb.id,op:'request'})).status,200);assert.equal((await b.call('friend',{target:aa.id,op:'block'})).status,200);assert.equal((await a.call('search',{query:'river'})).players.length,0);assert.equal((await a.call('friend',{target:bb.id,op:'request'})).status,404);assert.equal((await b.call('friend',{target:aa.id,op:'unblock'})).status,200);assert.equal((await a.call('search',{query:'river'})).players[0].id,bb.id)});
test('removed match actions leave existing account state untouched', async () => {
 const f=fixture(), a=f.client();
 const account=await onboard(a,'Forest FC','forest');
 const saved=await f.store.getWithMetadata('world',{type:'json'});
 const existing=saved.data.accounts[account.id];
 existing.match={id:'legacy-match',started:100000};
 existing.stats={played:3,won:2,drawn:1,lost:0,goals:5};
 await f.store.set('world',JSON.stringify(saved.data));
 for(const action of ['match-start','match-finish','match-abandon']){
  assert.deepEqual(await a.call(action,{match:'legacy-match',goals:1,conceded:0}),{status:400,error:'Unknown action.'});
 }
 assert.equal((await a.call('session')).account.id,account.id);
 assert.deepEqual((await f.store.getWithMetadata('world',{type:'json'})).data,saved.data);
});
test('crest schema, preset and palette coverage, kit contrast and small SVG sizes',()=>{assert.equal(SHAPES.length,8);assert.equal(SYMBOLS.length,24);assert.equal(PALETTES.length,20);assert.equal(PATTERNS.length,5);assert.equal(PRESETS.length,30);assert.equal(new Set(PRESETS.map(JSON.stringify)).size,30);for(const b of PRESETS){assert.ok(validBadge(b));for(const size of [24,48,96,192]){const s=renderBadge(b,size);assert.ok(s.includes(`width="${size}" height="${size}"`));assert.ok(!s.includes('NaN'))}}for(let p=0;p<20;p++){const k=kitColours({...PRESETS[0],palette:p});assert.ok(contrast(k.home.shirt,k.away.shirt)>=3.2,PALETTES[p][0]);assert.notEqual(k.keeper.shirt,k.home.shirt);assert.notEqual(k.keeper.shirt,k.away.shirt)}});

test('neon palette contrast and flat crest silhouettes',()=>{for(let p=0;p<PALETTES.length;p++){const [name,a,b]=PALETTES[p];assert.ok(Math.max(Math.min(contrast('#FFFFFF',a),contrast('#FFFFFF',b)),Math.min(contrast('#111820',a),contrast('#111820',b)))>=3,name);for(let pattern=0;pattern<PATTERNS.length;pattern++){const svg=renderBadge({...PRESETS[0],palette:p,pattern});assert.ok(!svg.includes('stroke='),name+' has no perimeter or silhouette stroke');assert.ok(!svg.includes('stroke-width="12"'));assert.ok(!svg.includes('stroke="#FFFFFF"'))}}});

test('username suggestions are valid, available, and never reserve system handles',async()=>{const f=fixture(),a=f.client(),b=f.client(),c=f.client();await onboard(a,'FC');const s=await a.call('suggest-username');assert.equal(s.status,200);assert.match(s.username,/^[a-zA-Z0-9_]{3,16}$/);assert.equal((await a.call('available',{username:s.username})).available,true);await onboard(b,'Another Club',s.username);const second=await a.call('suggest-username');assert.notEqual(second.username,s.username);assert.equal((await a.call('available',{username:second.username})).available,true);await onboard(c,'Louis');assert.notEqual((await c.call('suggest-username')).username.toLowerCase(),'louis')});
test('expired session clears cookie and restores the same permanent account',async()=>{const f=fixture(),a=f.client();const before=await onboard(a,'Forest FC','forest');assert.equal((await a.call('set-password',{password:'forest-pass'})).status,200);f.advance(181*86400000);const expired=await a.call('session');assert.equal(expired.status,200);assert.equal(expired.expired,true);assert.equal(expired.account,null);assert.equal(a.cookie,'__Host-bb_session=');const restored=await a.call('login',{username:'forest',password:'forest-pass'});assert.equal(restored.status,200);assert.equal(restored.account.id,before.id)});
test('invalid recovery and owner claim attempts are persistently rate-limited',async()=>{const f=fixture(),a=f.client();await onboard(a,'Forest FC');for(let i=0;i<8;i++)assert.equal((await a.call('claim-owner',{code:'incorrect'})).status,403);assert.equal((await a.call('claim-owner',{code:'test-owner-code-not-production'})).status,429);for(let i=0;i<20;i++)assert.equal((await a.call('login',{username:'forest',password:'wrong-pass'})).status,403);assert.equal((await a.call('login',{username:'forest',password:'wrong-pass'})).status,429);f.advance(3600001);assert.equal((await a.call('claim-owner',{code:'test-owner-code-not-production'})).status,200)});


test('default recommendation is the genuine @lou profile, never another or a fake account',async()=>{
 const f=fixture(),a=f.client(),b=f.client(),lou=f.client(),other=f.client();
 const aa=await onboard(a,'Valley Town','valley'),bb=await onboard(b,'Forest Town','forest');
 await onboard(other,'Other Town','louisville');
 assert.deepEqual((await a.call('search',{query:''})).players,[]);
 const real=await onboard(lou,'Lou United','LoU');
 for(const c of [a,b]){const r=await c.call('search',{query:''});assert.equal(r.status,200);assert.equal(r.players.length,1);assert.equal(r.players[0].id,real.id);assert.equal(r.players[0].username,'LoU');assert.equal(r.players[0].club,real.club);assert.deepEqual(r.players[0].badge,real.badge)}
 assert.equal((await lou.call('search',{query:''})).players.length,0);
 assert.equal((await a.call('friend',{target:real.id,op:'request'})).status,200);
 assert.equal((await a.call('search',{query:''})).players.length,0);
 assert.equal((await lou.call('friend',{target:aa.id,op:'accept'})).status,200);
 assert.equal((await a.call('search',{query:''})).players.length,0);
 assert.equal((await lou.call('friend',{target:bb.id,op:'block'})).status,200);
 assert.equal((await b.call('search',{query:''})).players.length,0);
 assert.equal((await b.call('search',{query:'lou'})).players.some(p=>p.id===real.id),false);
});
test('the owner secret can be set plain or hashed, and logs louis in on any device',async()=>{
 const {ownerHashFrom}=await import('../server/account.mjs');
 assert.equal(ownerHashFrom('test-owner-code-not-production'),sha('test-owner-code-not-production'));
 assert.equal(ownerHashFrom(' '+sha('x').toUpperCase()+' '),sha('x'));
 assert.equal(ownerHashFrom(''),'');assert.equal(ownerHashFrom(undefined),'');
 const f=fixture(),a=f.client(),laptop=f.client();const aa=await onboard(a,'Northbridge City');
 assert.equal((await laptop.call('login',{username:'louis',password:'test-owner-code-not-production'})).status,409);
 assert.equal((await a.call('claim-owner',{code:'test-owner-code-not-production'})).status,200);
 assert.equal((await laptop.call('login',{username:'louis',password:'not-the-owner-code'})).status,403);
 assert.equal((await laptop.call('login',{username:'someone',password:'test-owner-code-not-production'})).status,403);
 const signedIn=await laptop.call('login',{username:'Louis',password:'test-owner-code-not-production'});
 assert.equal(signedIn.status,200);assert.equal(signedIn.account.id,aa.id);assert.equal(signedIn.account.username,'Louis');
 assert.equal((await laptop.call('session')).account.id,aa.id);
});
test('passwords: set after a username, hashed at rest, log out ends only that device',async()=>{
 const f=fixture(),phone=f.client(),laptop=f.client(),fresh=f.client();
 await fresh.create();assert.equal((await fresh.call('set-password',{password:'too-early'})).status,403);
 const club=await onboard(phone,'River Town','river');
 assert.equal((await phone.call('set-password',{password:'short'})).status,400);
 assert.equal((await phone.call('set-password',{password:'river-town-9'})).status,200);
 const stored=f.store.data;assert(!stored.includes('river-town-9'));assert.match(stored,/"passwordHash":"s1\$/);
 assert.equal((await laptop.call('login',{username:'river',password:'river-town-8'})).status,403);
 assert.equal((await laptop.call('login',{username:'nobody',password:'river-town-9'})).status,403);
 const r=await laptop.call('login',{username:'RIVER',password:'river-town-9'});assert.equal(r.status,200);assert.equal(r.account.id,club.id);
 const out=await laptop.call('logout');assert.equal(out.account,null);assert.equal(laptop.cookie,'__Host-bb_session=');
 assert.equal((await laptop.call('session')).account,null);assert.equal((await phone.call('session')).account.id,club.id);
 assert.equal((await phone.call('recover',{code:'BB-'+'x'.repeat(43)})).status,400);
});

test('one-tap add creates a mutual friendship immediately and respects blocks',async()=>{const f=fixture(),a=f.client(),b=f.client();const aa=await onboard(a,'Forest FC','forest'),bb=await onboard(b,'River FC','river');const added=await a.call('friend',{target:bb.id,op:'add'});assert.equal(added.status,200);assert.equal(added.friends[0].status,'accepted');assert.equal((await b.call('session')).friends[0].status,'accepted');assert.equal((await a.call('friend',{target:bb.id,op:'add'})).friends.length,1);await b.call('friend',{target:aa.id,op:'block'});assert.equal((await a.call('friend',{target:bb.id,op:'add'})).status,404);});

test('complete club appearance saves atomically and persists all selections after login',async()=>{
 const f=fixture(),a=f.client();let me=await onboard(a,'Appearance FC','appearance_fc');
 const chosen={shape:2,symbol:4,palette:8,pattern:1};
 const saved=await a.call('save',{rev:me.rev,step:4,patch:{badge:chosen}});
 assert.equal(saved.status,200);assert.deepEqual(saved.account.badge,chosen);
 assert.equal(saved.account.kits.home.shirt,PALETTES[8][1]);
 assert.equal((await a.call('save',{rev:me.rev,step:4,patch:{badge:PRESETS[2]}})).status,409);
 assert.deepEqual((await a.call('session')).account.badge,chosen);
 assert.equal((await a.call('set-password',{password:'appearance-pass'})).status,200);
 const recovered=await f.client().call('login',{username:'appearance_fc',password:'appearance-pass'});
 assert.deepEqual(recovered.account.badge,chosen);
});
