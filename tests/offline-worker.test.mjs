import assert from 'node:assert/strict';
import test from 'node:test';
import {offlineAccountRecord,mirrorOfflineAccount,PREVIEW_ACCOUNT_STORE} from '../netlify/lib/career-preview.mjs';
import {PREVIEW_SITE} from '../netlify/lib/career-host.mjs';

const preview={site:{id:PREVIEW_SITE},deploy:{context:'deploy-preview'}};
const club={id:'7f6c2f1e-1d1a-4c55-9d7e-1b2a3c4d5e6f',club:'East London',abbreviation:'ELO',username:'lou',
 badge:{shape:'Shield'},stats:{played:3},rev:9,recoveryHash:'secret',isOwner:true,complete:true};

function recordingStore(){
 const calls=[];
 return {calls,async mirrorOfflineAccount(name,record){calls.push([name,record]);}};
}

test('only public club details are copied for offline settlement',()=>{
 assert.deepEqual(offlineAccountRecord(club),{id:club.id,club:'East London',abbreviation:'ELO',username:'lou',badge:{shape:'Shield'}});
 const keys=Object.keys(offlineAccountRecord(club));
 for(const hidden of ['recoveryHash','rev','isOwner','stats','complete'])assert(!keys.includes(hidden),hidden);
});

test('clubs are copied from the game preview only, tagged with the current store, once per change',async()=>{
 const store=recordingStore();
 await mirrorOfflineAccount(store,club,{site:{id:'other-site'},deploy:{context:'deploy-preview'}});
 await mirrorOfflineAccount(store,club,{site:{id:PREVIEW_SITE},deploy:{context:'production'}});
 assert.equal(store.calls.length,0,'never written outside the game preview');
 await mirrorOfflineAccount(store,club,preview);
 await mirrorOfflineAccount(store,club,preview);
 assert.equal(store.calls.length,1,'an unchanged club is not rewritten');
 assert.equal(store.calls[0][0],PREVIEW_ACCOUNT_STORE);
 assert.equal(PREVIEW_ACCOUNT_STORE,'bitballerz-preview-accounts-v2');
 await mirrorOfflineAccount(store,{...club,club:'East London FC'},preview);
 assert.equal(store.calls.length,2,'a renamed club is copied again');
});

test('a failed copy never breaks the signed-in request',async()=>{
 const failing={async mirrorOfflineAccount(){throw Error('database down');}};
 await assert.doesNotReject(mirrorOfflineAccount(failing,{...club,id:'0d1e2f3a-4b5c-4d6e-8f70-112233445566'},preview));
});
