import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateBlueprint} from './src/core/BlueprintLoader.js';
import {smokeProfile} from './src/entities/smokeProfile.js';
import {geckoProfile} from './src/entities/geckoProfile.js';
import {SmokeParticleAdapter} from './src/adapters/SmokeParticleAdapter.js';
import {GeckoAdapter} from './src/adapters/GeckoAdapter.js';
for (const [file,profile,Adapter] of [['smoke.blueprint.json',smokeProfile,SmokeParticleAdapter],['gecko.blueprint.json',geckoProfile,GeckoAdapter]]) {
 const bp=JSON.parse(await readFile(new URL(`./profiles/${file}`,import.meta.url),'utf8'));
 const result=validateBlueprint(bp,profile,Adapter);
 assert.equal(result.valid,true,`${file}: ${result.errors.join(', ')}`);
 assert.deepEqual(new Set(bp.behaviourIds),new Set(profile.behaviours.map(x=>x.id)));
 console.log(`PASS: ${bp.id} blueprint validates against profile and adapter`);
}
const invalid={id:'bad',name:'Bad',schemaVersion:'9',entityType:'animal',autonomyTier:9,decisionStrategy:'x',perceptionCapabilities:[],behaviourIds:['missing'],simulationAdapter:'Missing'};
const result=validateBlueprint(invalid,geckoProfile,null);
assert.equal(result.valid,false);assert.ok(result.errors.length>=5);
console.log('PASS: invalid blueprint rejected with actionable validation errors');
