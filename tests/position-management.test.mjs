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
