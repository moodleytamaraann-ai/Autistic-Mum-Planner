import assert from 'node:assert/strict';
import {EntityIntelligenceCore} from './src/core/EntityIntelligenceCore.js';
import {UtilitySelector} from './src/core/UtilitySelector.js';
import {smokeProfile} from './src/entities/smokeProfile.js';
import {geckoProfile} from './src/entities/geckoProfile.js';
const strategy=new UtilitySelector();
const run=(profile,world,state={energy:.8,ticks:0})=>new EntityIntelligenceCore({profile,decisionStrategy:strategy}).tick(world,state);
const smokeWorld={wind:.1,windDirection:1,heat:.8,confinement:.05,opening:.9,obstacles:.1,energy:.9};
const smoke=run(smokeProfile,smokeWorld);assert.ok(smoke.decision.selected);assert.equal(smoke.execution.nextState.ticks,1);assert.equal(smoke.decision.ranked.length,7);
const base={heat:.58,light:.45,shelter:.3,threat:.05,obstacles:.2};
const geckoWarm=run(geckoProfile,{...base,heat:.9,light:.9},{energy:.2,ticks:0});assert.equal(geckoWarm.decision.selected,'bask');
const geckoThreat=run(geckoProfile,{...base,threat:.98,shelter:.05},{energy:.2,ticks:0});assert.equal(geckoThreat.decision.selected,'retreat');
const geckoBrightCool=run(geckoProfile,{...base,heat:.12,light:.98},{energy:.2,ticks:0});assert.equal(geckoBrightCool.decision.selected,'shade');
assert.equal(geckoThreat.decision.ranked.length,6);
console.log('PASS: smoke profile produces 7 ranked behaviours and advances state');
console.log('PASS: gecko selects bask under comfortable warmth');
console.log('PASS: gecko selects retreat under high threat');
console.log('PASS: gecko selects shade under bright/cool conditions');
console.log('PASS: both profiles use the same EntityIntelligenceCore and UtilitySelector modules');
// Exercise the gecko adapter against a minimal canvas context to ensure the renderer path executes.
import {GeckoAdapter} from './src/adapters/GeckoAdapter.js';
const noop=()=>{};
const ctx={clearRect:noop,createLinearGradient:()=>({addColorStop:noop}),fillRect:noop,beginPath:noop,ellipse:noop,fill:noop,moveTo:noop,lineTo:noop,quadraticCurveTo:noop,closePath:noop,stroke:noop,arc:noop,save:noop,translate:noop,scale:noop,restore:noop,fillText:noop};
const adapter=new GeckoAdapter({width:1000,height:645,getContext:()=>ctx});
adapter.step(1,{heat:.8}, {behaviour:{intent:'retreat'}});adapter.draw({},'RETREAT FROM THREAT');
assert.ok(adapter.x<500,'retreat intent should move gecko toward cover');
console.log('PASS: gecko adapter executes movement and draw calls without runtime exceptions');

// Hysteresis: avoid switching when the new candidate only narrowly wins.
const stable=new UtilitySelector({switchMargin:.06});
const retained=stable.select({candidates:[{id:"bask"},{id:"explore"}],interpretation:{},internalState:{lastBehaviour:"bask"},score:b=>b.id==="explore"?.53:.50});
assert.equal(retained.selected,"bask");
const switched=stable.select({candidates:[{id:"bask"},{id:"explore"}],interpretation:{},internalState:{lastBehaviour:"bask"},score:b=>b.id==="explore"?.60:.50});
assert.equal(switched.selected,"explore");
console.log('PASS: hysteresis retains current behaviour for marginal score differences and switches for a clear winner');
