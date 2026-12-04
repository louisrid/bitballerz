import assert from 'node:assert/strict';
import test from 'node:test';
import {offlineAccountRecord,mirrorOfflineAccount,PREVIEW_ACCOUNT_STORE,LIVE_ACCOUNT_STORE} from '../netlify/lib/career-preview.mjs';
import {PREVIEW_SITE,GAME_SITE,LIVE_HOST,accountStoreFor,isCareerHost,isLiveSettlement} from '../netlify/lib/career-host.mjs';

const club={id:'7f6c2f1e-1d1a-4c55-9d7e-1b2a3c4d5e6f',club:'East London',abbreviation:'ELO',username:'lou',
 badge:{shape:'Shield'},stats:{played:3},rev:9,recoveryHash:'secret',isOwner:true,complete:true};
function recordingStore(){const calls=[];return {calls,async mirrorOfflineAccount(name,record){calls.push([name,record]);}};}

test('only public club details are copied for offline settlement',()=>{
 assert.deepEqual(offlineAccountRecord(club),{id:club.id,club:'East London',abbreviation:'ELO',username:'lou',badge:{shape:'Shield'}});
 for(const hidden of ['recoveryHash','rev','isOwner','stats','complete'])assert(!(hidden in offlineAccountRecord(club)),hidden);
});

test('clubs are copied with the store they belong to, once per change',async()=>{
 const store=recordingStore();
 await mirrorOfflineAccount(store,club,undefined);
 assert.equal(store.calls.length,0,'no store, no copy');
 await mirrorOfflineAccount(store,club,LIVE_ACCOUNT_STORE);
 await mirrorOfflineAccount(store,club,LIVE_ACCOUNT_STORE);
 assert.equal(store.calls.length,1,'an unchanged club is not rewritten');
 assert.equal(store.calls[0][0],'bitballerz-accounts-v2');
 await mirrorOfflineAccount(store,{...club,club:'East London FC'},LIVE_ACCOUNT_STORE);
 assert.equal(store.calls.length,2,'a renamed club is copied again');
 const other=recordingStore();
 await mirrorOfflineAccount(other,{...club,id:'1a2b3c4d-1111-4222-8333-444455556666'},PREVIEW_ACCOUNT_STORE);
 assert.equal(other.calls[0][0],'bitballerz-preview-accounts-v2');
});

test('a failed copy never breaks the signed-in request',async()=>{
 const failing={async mirrorOfflineAccount(){throw Error('database down');}};
 await assert.doesNotReject(mirrorOfflineAccount(failing,{...club,id:'0d1e2f3a-4b5c-4d6e-8f70-112233445566'},LIVE_ACCOUNT_STORE));
});

test('the live address uses live accounts; every other address uses preview accounts',()=>{
 assert.equal(LIVE_HOST,'bitballerz.netlify.app');
 assert.equal(accountStoreFor('bitballerz.netlify.app'),'bitballerz-accounts-v2');
 for(const host of ['deploy-preview-1--bitballerz.netlify.app','v44-match-preview--bitballerz.netlify.app','main--bitballerz.netlify.app','6b12e2--bitballerz.netlify.app','localhost'])
  assert.equal(accountStoreFor(host),'bitballerz-preview-accounts-v2',host);
});

test('career mode answers on the live address and game previews only',()=>{
 for(const host of ['bitballerz.netlify.app','deploy-preview-7--bitballerz.netlify.app','v44-match-preview--bitballerz.netlify.app'])assert(isCareerHost(host),host);
 for(const host of ['main--bitballerz.netlify.app','6b12e2--bitballerz.netlify.app','bitballerz-offline-worker.netlify.app','evil.example','bitballerz.netlify.app.evil.example'])assert(!isCareerHost(host),host);
});

test('the live game settles its own matches only on its published production deploy',()=>{
 assert.equal(GAME_SITE,PREVIEW_SITE);
 assert(isLiveSettlement({site:{id:GAME_SITE},deploy:{context:'production',published:true}}));
 assert(!isLiveSettlement({site:{id:GAME_SITE},deploy:{context:'production',published:false}}));
 assert(!isLiveSettlement({site:{id:GAME_SITE},deploy:{context:'deploy-preview',published:true}}));
 assert(!isLiveSettlement({site:{id:'worker-site'},deploy:{context:'production',published:true}}));
});
