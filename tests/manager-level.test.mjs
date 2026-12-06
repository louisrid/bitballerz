import test from 'node:test';
import assert from 'node:assert/strict';
import {managerLevel,matchXp} from '../src/manager-elo.mjs';
test('levels count lifetime results and never lose XP for a loss',()=>{assert.deepEqual(managerLevel(),{level:1,xp:0,progress:0,target:500});assert.equal(managerLevel({won:5}).level,2);assert.equal(managerLevel({won:45}).level,10);assert.equal(managerLevel({won:5,lost:1}).xp,525);assert.equal(matchXp('drawn'),50);});
