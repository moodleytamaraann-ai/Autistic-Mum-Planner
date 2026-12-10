import fs from 'fs';
import { World } from '../src/runtime/ScriptRuntime.js';
const load = id => JSON.parse(fs.readFileSync(new URL(`../scripts/${id}.json`, import.meta.url), 'utf8'));
const scen = {
  smokeWind: { ids: ['force.gusty-wind', 'element.smoke'], ctl: { wind: 0.22, gust: .6, spread: 8, sun: .3 } },
  smokeCalm: { ids: ['force.gusty-wind', 'element.smoke'], ctl: { wind: 0, gust: 0, spread: 12, sun: .3 } },
  fogDamp:   { ids: ['force.gusty-wind', 'element.fog', 'element.mist'], ctl: { wind: 0.088, gust: .2, spread: 1, sun: .05, temp: 8 } },
  leavesWind:{ ids: ['force.gusty-wind', 'object.leaves'], ctl: { wind: 0.308, gust: .8, spread: 8, sun: .3 } },
  all:       { ids: ['force.gusty-wind', 'element.smoke', 'element.fog', 'element.mist', 'object.leaves', 'element.fire'], ctl: { wind: 0.198, gust: .5, spread: 4, sun: .2 } },
};
const out = {};
for (const [name, sc] of Object.entries(scen)) {
  const w = new World({ seed: 7 }); Object.assign(w.ctl, sc.ctl); for (const id of sc.ids) w.add(load(id));
  const mid = [];
  for (let i = 1; i <= 1800; i++) { w.step(); if (i === 300 || i === 900) mid.push(w.hash()); }
  const extra = {};
  for (const id of sc.ids) { const inst = w.get(id); if (!inst) continue;
    if (inst.script.type === 'volume') extra[id] = [+inst.metric('total').toFixed(6), +inst.metric('lowFraction').toFixed(6)];
    if (inst.script.type === 'particles') extra[id] = [inst.metric('count'), +(inst.metric('meanHeight') || 0).toFixed(6), +(inst.metric('meanX') || 0).toFixed(6)];
    if (inst.script.type === 'object') extra[id] = [inst.metric('burnt'), +inst.metric('meanX').toFixed(6)]; }
  out[name] = { hashes: [...mid, w.hash()], extra };
}
console.log(JSON.stringify(out));
