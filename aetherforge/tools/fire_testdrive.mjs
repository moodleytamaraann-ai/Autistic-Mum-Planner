// Test drive of the fire script on the shared runtime, using SAMPLE values. Writes a report to docs/testdrives/.
import fs from 'fs';
import { World, DT } from '../src/runtime/ScriptRuntime.js';
const lib = JSON.parse(fs.readFileSync(new URL('../scripts/library.json', import.meta.url))).scripts.map(id => JSON.parse(fs.readFileSync(new URL(`../scripts/${id}.json`, import.meta.url))));
const fire = lib.find(s => s.id === 'element.fire'), leaves = lib.find(s => s.id === 'object.leaves');
const world = new World({ seed: 7 }); Object.assign(world.ctl, { wind: .3, gust: .2, spread: 8, sun: .3, temp: 14 });
const f = world.add(fire), l = world.add(leaves);
const seconds = 30, steps = Math.round(seconds / DT), H = [], fuel = [], embers = [], burntT = [];
for (let k = 0; k < steps; k++) {
  world.step();
  const flames = f.p.filter(q => q.kind === 'flame');
  const newborn = flames.filter(q => q.age < 2 * DT);   // flames as they are born: the flicker is set at emission
  H.push(newborn.length ? newborn.reduce((a, q) => a + Math.abs(q.vy), 0) / newborn.length : 0);
  fuel.push(f.fuel); embers.push(f.p.filter(q => q.kind === 'ember').length);
  burntT.push(l.bodies.filter(o => o.burnt).length);
}
// dominant flicker frequency of the flame height (detrended)
const fs_ = 1 / DT, mean = H.reduce((a, b) => a + b, 0) / H.length, x = H.map(v => v - mean);
const N = x.length, dft = (hz) => { let re = 0, im = 0; for (let n = 0; n < N; n++) { const t = n / fs_, w = 2 * Math.PI * hz * t; re += x[n] * Math.cos(w); im -= x[n] * Math.sin(w); } return re * re + im * im; };
let best = { hz: 0, p: -1 }; for (let hz = .5; hz <= 15; hz += .05) { const p = dft(hz); if (p > best.p) best = { hz, p }; }
const hMin = Math.min(...H), hMax = Math.max(...H);
const r = {
  data: 'SAMPLE VALUES. No measured reference used. Runtime test drive only.',
  scenario: { seconds, wind: .3, gust: .2, humidity_spread_C: 8, sun: .3, leaves: 14 },
  flicker_sample_set_hz: fire.tendencies.flickerHz.value,
  flicker_observed_hz: +best.hz.toFixed(2),
  flicker_measure: 'rise speed of newly born flames, sampled every step',
  flame_height_px: { mean: +mean.toFixed(1), min: +hMin.toFixed(1), max: +hMax.toFixed(1) },
  fuel_start: fuel[0], fuel_end: +fuel.at(-1).toFixed(3),
  embers_max_alive: Math.max(...embers),
  leaves_burnt_end: burntT.at(-1), leaves_total: l.bodies.length,
  stage_end: f.stage
};
fs.writeFileSync(new URL('../docs/testdrives/fire-sample-001.json', import.meta.url), JSON.stringify(r, null, 2));
console.log(JSON.stringify(r, null, 2));
