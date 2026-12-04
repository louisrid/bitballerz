import test from 'node:test';
import assert from 'node:assert/strict';
import {fitsRole,bestLineup,bestFormation,effectiveOvr,roleAttributes} from '../src/squad-tools.mjs';
import {FORMATIONS} from '../src/vendor/match-sim/dist/engine/config.js';
import {careerPaint,PRESETS,PALETTES} from '../src/badges.mjs';
test('documented positions override legacy aliases and automatic XI never uses an invalid role',()=>{
 const p={id:'livramento',position:'RB',primaryPosition:'RB',secondaryPositions:['LB'],gamePositions:['RB','CAM'],ovr:85,attributes:{passing:80,speed:90}};
 assert(!fitsRole(p,'CAM'));assert(fitsRole(p,'RB'));assert(!fitsRole(p,'LB'));assert.equal(bestLineup([p],['CAM']),null);assert(effectiveOvr(p,'CAM')<40);assert(roleAttributes(p,'CAM').passing<40);
 const roster=FORMATIONS['4-3-3'].map(([position],i)=>({id:'p'+i,position,ovr:60+i}));
 const best=bestFormation([...roster,p],FORMATIONS,'4-3-3');
 assert(best);assert(best.lineup.every((id,i)=>fitsRole([...roster,p].find(p=>p.id===id),FORMATIONS[best.formation][i][0])));
});
test('all club colours are non-white; opponent is always white',()=>{for(let palette=0;palette<PALETTES.length;palette++){const [home,away]=careerPaint({...PRESETS[0],palette});assert.notEqual(home.colour.toLowerCase(),'#ffffff');assert.equal(away.colour,'#ffffff');}});

test('higher rated strikers have higher key finishing attributes, while other skills remain distinct',async()=>{
 const {calibratedStrikerAttributes}=await import('../src/squad-tools.mjs');
 const low={position:'ST',ovr:79,attributes:{finishing:91,attacking:90,positioning:89,speed:72,headers:92}};
 const high={position:'ST',ovr:83,attributes:{finishing:69,attacking:70,positioning:68,speed:90,headers:74}};
 const a=calibratedStrikerAttributes(low),b=calibratedStrikerAttributes(high);
 for(const k of ['finishing','attacking','positioning'])assert(b[k]>a[k]);
 assert.equal(b.speed,90);assert.equal(a.headers,92);assert.equal(high.attributes.finishing,69);
 assert.deepEqual(calibratedStrikerAttributes({...low,attributeStatus:'starter-provisional'}),low.attributes);
 assert.deepEqual(calibratedStrikerAttributes({...high,position:'CB'}),high.attributes);
});
