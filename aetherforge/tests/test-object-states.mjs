// Batch 2: objects (leaves) carry states per body through the shared state machine (standard 1.1).
import fs from 'fs';
import { validateScript } from '../src/scripts/standard.js';
import { World, DT, runScriptTests } from '../src/runtime/ScriptRuntime.js';
let fails = 0; const ok = (c, m, x = '') => { console.log((c ? 'PASS: ' : 'FAIL: ') + m + (x ? '  ' + x : '')); if (!c) fails++; };
const L = id => JSON.parse(fs.readFileSync(new URL(`../scripts/${id}.json`, import.meta.url)));
const clone = o => JSON.parse(JSON.stringify(o));
const leaves = L('object.leaves'), gusty = L('force.gusty-wind'), fire = L('element.fire'), tree = L('structure.tree'), gecko = L('creature.gecko');

// validator
ok(validateScript(leaves).valid, 'the leaves with states are valid', validateScript(leaves).errors.join(' | '));
const bad = (name, script, edit, want) => { const s = clone(script); edit(s); const r = validateScript(s); ok(!r.valid && r.errors.some(e => want.test(e)), 'rejected: ' + name, r.valid ? 'was accepted' : (r.errors.find(e => want.test(e)) || r.errors[0])); };
bad('an object with states on version 1.0', leaves, s => { s.version = '1.0'; }, /object with states needs "version": "1.1"/);
bad('immobile on a structure', tree, s => { s.states.ash.immobile = true; }, /"immobile" is only for objects/);
bad('aboveProperty on a creature', gecko, s => { s.transitions[2].when = { sense: 'heat', aboveProperty: 'speed' }; }, /objects only/);
bad('aboveProperty naming something that is not a tendency', leaves, s => { s.transitions[2].when.aboveProperty = 'colour'; }, /must name one of the object's tendencies/);
bad('an object state that spawns', leaves, s => { s.states.flaming.spawns = { embers: { rate: 1, label: 'assumed' } }; }, /object states cannot spawn yet/);
bad('an object state writing a channel not in writes', leaves, s => { s.writes = ['heat']; }, /not in the script's "writes"/);
const plain = clone(leaves); ['states', 'initialState', 'transitions'].forEach(k => delete plain[k]); plain.version = '1.0'; plain.writes = []; plain.senses = plain.senses.filter(x => x !== 'wetness'); ok(validateScript(plain).valid, 'leaves without states are still valid on version 1.0');

// mechanics: step the leaves directly, clearing the heat field each step as the world does
const setup = () => { const w = new World({ seed: 7 }); Object.assign(w.ctl, { wind: 0, gust: 0, spread: 8, sun: .2 }); w.add(gusty); const inst = w.add(leaves); return { w, inst }; };
const stepWith = (w, inst, secs, heatAt) => { for (let i = 0; i < Math.round(secs / DT); i++) { const G = w.channel('heat').grid; G.fill(0); if (heatAt) for (const [x, y, v] of heatAt()) { const [ci, cj] = w.cellOf(x, y); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (cj + b) * 50 + ci + a; if (k >= 0 && k < G.length) G[k] = v; } } inst.step(DT); w.t += DT; w.steps++; } };
// heat on one leaf: a dry leaf catches, a wet one does not
{ const { w, inst } = setup(); const o = inst.bodies[0]; stepWith(w, inst, 4, () => [[o.x, o.y, .6]]); ok(['flaming', 'ash'].includes(o.fsm.state), 'a dry leaf held in heat 0.6 catches (smoulders, then flames)', o.fsm.state); }
{ const { w, inst } = setup(); const o = inst.bodies[0]; w.channel('wetness', true).grid.fill(.9); stepWith(w, inst, 2.5); ok(o.fsm.state === 'wet', 'wetness above 0.5 for 2 s makes a leaf wet', o.fsm.state); stepWith(w, inst, 6, () => [[o.x, o.y, .6]]); ok(o.fsm.state === 'wet', 'a wet leaf in the same heat does not catch', o.fsm.state); }
// smouldering goes out when the heat goes away early
{ const { w, inst } = setup(); const o = inst.bodies[0]; stepWith(w, inst, .6, () => [[o.x, o.y, .6]]); ok(o.fsm.state === 'smouldering', 'after 0.6 s of heat the leaf smoulders', o.fsm.state); stepWith(w, inst, 3.5); ok(o.fsm.state === 'dry', 'with the heat gone, it goes out and stays dry', o.fsm.state); }
// spread: a flaming leaf lights a touching leaf, not one far away
{ const { w, inst } = setup(); const [a, b, c] = inst.bodies; inst.bodies.forEach((o, i) => { o.x = 900 + i; }); a.x = 300; b.x = 306; c.x = 520; a.fsm.state = 'flaming'; a.fsm.tIn = 0; stepWith(w, inst, 1.1);
  ok(['smouldering', 'flaming', 'ash'].includes(b.fsm.state), 'a flaming leaf lights a leaf 6 units away', b.fsm.state); ok(c.fsm.state === 'dry', 'a leaf 220 units away stays dry', c.fsm.state); }
// ash stays where it fell, even in a fresh breeze (10 m/s)
{ const w = new World({ seed: 7 }); Object.assign(w.ctl, { wind: 1, gust: .8, spread: 8, sun: .7 }); w.add(gusty); const inst = w.add(leaves); const o = inst.bodies[0]; o.fsm.state = 'ash'; o.burnt = true; const x0 = o.x, y0 = o.y; for (let i = 0; i < 60 * 8; i++) w.step();
  ok(o.x === x0 && o.y === y0, 'ash does not move in a gusty 10 m/s wind', `moved ${Math.hypot(o.x - x0, o.y - y0).toFixed(1)}`); ok(inst.metric('airborne') >= 3, 'while the other leaves still lift', inst.metric('airborne') + ' airborne'); }
// fire life cycle: validator
{ const camp = L('element.campfire'), smoke = L('element.smoke');
  ok(validateScript(camp).valid, 'the campfire with life-cycle states is valid', validateScript(camp).errors.join(' | '));
  bad('states on a smoke (particles) script', smoke, s => { s.version = '1.1'; s.states = { a: {} }; s.initialState = 'a'; s.transitions = []; }, /structures, creatures, objects and fires so far/);
  bad('a fire state that writes', camp, s => { s.states.developed.writes = { heat: .5 }; }, /fire states cannot write or spawn yet/);
  bad('a fire condition on an unknown self quantity', camp, s => { s.transitions[0].when.sense = 'self:temperature'; }, /is not in the script's senses list/);
  bad('a campfire with states on version 1.0', camp, s => { s.version = '1.0'; }, /fire with states needs "version": "1.1"/);
  const plain = clone(fire); ok(validateScript(plain).valid && !plain.states, 'the test fire has no states and keeps its fuel thresholds'); }
// built-in tests through the normal runner
{ const r = runScriptTests(leaves, { library: [gusty, fire] }); ok(r.valid && r.failed === 0, 'the leaves pass all their built-in tests (' + r.passed + '/' + (r.passed + r.failed) + ')', JSON.stringify(r.results.map(x => [x.name.slice(0, 30), x.value]))); }
if (fails) { console.log(fails + ' FAILED'); process.exit(1); }
console.log('object state tests passed');
