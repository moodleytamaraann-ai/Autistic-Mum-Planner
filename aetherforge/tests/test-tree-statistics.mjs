// The tree's stochastic claims, measured across 12 seeds. Rules that hold on every seed are built-in script tests;
// these hold in most or some runs, so they are stated as frequencies. Observed on 10 Dec 2026: 11/12, 12/12, 6/12 and 6/6.
import fs from 'fs';
import { World, DT } from '../src/runtime/ScriptRuntime.js';
const L = id => JSON.parse(fs.readFileSync(new URL(`../scripts/${id}.json`, import.meta.url)));
const tree = L('structure.tree'), camp = L('element.campfire'), gusty = L('force.gusty-wind');
function trial(seed, x, ctl, secs) {
  const w = new World({ seed }); Object.assign(w.ctl, { wind: 0, gust: 0, spread: 8, sun: .2, dir: 1 }, ctl); w.add(gusty); w.add(camp);
  const t = w.add({ ...tree, setup: { ...tree.setup, at: [x, 520] } }); for (let i = 0; i < secs / DT; i++) w.step();
  return { baseBeforeTop: t.metric('baseBeforeTop', 'trunk'), leafBeforeTrunk: t.metric('ignitedBefore', 'leafcl:trunk'), ignited: t.metric('partsIgnited') };
}
let fails = 0; const ok = (c, m, x = '') => { console.log((c ? 'PASS: ' : 'FAIL: ') + m + (x ? '  ' + x : '')); if (!c) fails++; };
const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
const near = seeds.map(s => trial(s, 275, {}, 300));
ok(near.filter(r => r.baseBeforeTop).length >= 9, 'beside the fire, the trunk base catches before the top in most runs (at least 9 of 12)', near.filter(r => r.baseBeforeTop).length + '/12');
const far = seeds.map(s => trial(s, 450, { wind: 0.264 }, 400));
const caught = far.filter(r => r.ignited > 0).length;
ok(caught >= 2 && caught <= 10, '200 units downwind in a light breeze (2.6 m/s), catching is a chance event (between 2 and 10 of 12 runs)', caught + '/12');
ok(far.filter(r => r.ignited > 0).every(r => r.leafBeforeTrunk === 1), 'whenever the tree does catch there, the leaves go before the trunk', far.filter(r => r.ignited > 0 && r.leafBeforeTrunk === 1).length + '/' + caught);
const dw = seeds.map(s => [trial(s, 350, { wind: 0.264, dir: 1 }, 600).ignited, trial(s, 350, { wind: 0.264, dir: -1 }, 600).ignited]);
ok(dw.every(([d, u]) => d > u), '100 units away, downwind always burns more than upwind (12 of 12)', dw.filter(([d, u]) => d > u).length + '/12');
if (fails) { console.log(fails + ' FAILED'); process.exit(1); }
console.log('tree statistics tests passed');
