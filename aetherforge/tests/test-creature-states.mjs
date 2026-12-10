// Generality check: creatures carry states through the same fields as structures (standard 1.1).
import fs from 'fs';
import { validateScript } from '../src/scripts/standard.js';
import { World, DT, runScriptTests } from '../src/runtime/ScriptRuntime.js';
let fails = 0; const ok = (c, m, x = '') => { console.log((c ? 'PASS: ' : 'FAIL: ') + m + (x ? '  ' + x : '')); if (!c) fails++; };
const L = id => JSON.parse(fs.readFileSync(new URL(`../scripts/${id}.json`, import.meta.url)));
const clone = o => JSON.parse(JSON.stringify(o));
const gecko = L('creature.gecko'), gusty = L('force.gusty-wind'), fire = L('element.fire');

// validator
ok(validateScript(gecko).valid, 'the gecko with states is valid', validateScript(gecko).errors.join(' | '));
const bad = (name, script, edit, want) => { const s = clone(script); edit(s); const r = validateScript(s); ok(!r.valid && r.errors.some(e => want.test(e)), 'rejected: ' + name, r.valid ? 'was accepted' : (r.errors.find(e => want.test(e)) || r.errors[0])); };
bad('states on a wind force', gusty, s => { s.version = '1.1'; s.states = { a: {} }; s.initialState = 'a'; s.transitions = []; }, /supported on structures, creatures, objects and fires so far/);
bad('a creature with states on version 1.0', gecko, s => { s.version = '1.0'; }, /creature with states needs "version": "1.1"/);
bad('a creature state that writes heat', gecko, s => { s.states.scorched.writes = { heat: .2 }; }, /cannot write or spawn yet/);
bad('a creature condition on a material', gecko, s => { s.transitions[0].when = { sense: 'heat', aboveMaterial: 'ignitionHeat' }; }, /needs materials, which only structures have/);
bad('a behaviour term on an undefined state', gecko, s => { s.behaviours[0].terms.push({ input: 'state:asleep', weight: .1 }); }, /names a state the script does not define/);
bad('a transition to an undefined state', gecko, s => { s.transitions[0].to = 'panicked'; }, /"to" panicked is not a defined state/);
bad('an unreachable creature state', gecko, s => { s.states.asleep = {}; }, /can never be reached/);
const plain = clone(gecko); delete plain.states; delete plain.initialState; delete plain.transitions; plain.version = '1.0'; plain.behaviours.forEach(b => b.terms = b.terms.filter(t => !/^state:/.test(t.input || ''))); ok(validateScript(plain).valid, 'a creature without states is still valid on version 1.0');

// mechanics
const world = (seed = 7) => { const w = new World({ seed }); w.add(gusty); const inst = w.add(gecko); return { w, inst, ind: inst.individuals[0] }; };
{ const { w, ind } = world(); const seq = []; for (let i = 0; i < 60 * 30; i++) { if (i === 120) w.blast(ind.x + 90, 490, 330); w.step(); if (i % 60 === 59) seq.push(ind.fsm.state); }
  const firstAlert = seq.indexOf('alert'), backCalm = seq.indexOf('calm', firstAlert);
  ok(firstAlert >= 1 && firstAlert <= 3, 'a blast at 2 s makes it alert straight away', 'alert at ' + (firstAlert + 1) + ' s');
  ok(backCalm - firstAlert >= 8 && backCalm - firstAlert <= 12, 'it stays alert for about 8 s of quiet, then calms', (backCalm - firstAlert) + ' s alert'); }
const heated = heatSecs => { const { w, inst, ind } = world(); let scorched = 0; const chose = {};
  for (let i = 0; i < 60 * 40; i++) { w.channel('heat').grid.fill(0);   // the world clears non-persistent fields each step; this harness steps the gecko directly
    if (i < 60 * heatSecs) { const G = w.channel('heat').grid; const [ci, cj] = w.cellOf(ind.x, ind.y); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) G[(cj + b) * 50 + ci + a] = .8; }
    inst.step(DT); w.steps++; w.t += DT; if (ind.fsm.state === 'scorched') scorched += DT; chose[ind.behaviourId] = (chose[ind.behaviourId] || 0) + DT; }
  return { scorched, chose }; };
{ const brief = heated(1), held = heated(5), none = heated(0);
  ok(brief.scorched === 0, 'one second of heat does not scorch it (needs 1.5 s)', brief.scorched.toFixed(1) + ' s');
  ok(held.scorched >= 29.9, 'five seconds of heat scorches it for the 30 s recovery', held.scorched.toFixed(1) + ' s');
  ok((held.chose.shelter || 0) > 5 && !(none.chose.shelter), 'a scorched gecko seeks cover; an unheated one does not', 'cover ' + (held.chose.shelter || 0).toFixed(1) + ' s vs ' + (none.chose.shelter || 0).toFixed(1) + ' s');
  ok(!(held.chose.bask), 'a scorched gecko does not bask', 'bask ' + (held.chose.bask || 0).toFixed(1) + ' s'); }
{ const a = world(), b = world(); for (let i = 0; i < 600; i++) { if (i === 100) { a.w.blast(400, 490, 330); b.w.blast(400, 490, 330); } a.w.step(); b.w.step(); } ok(a.w.hash() === b.w.hash() && a.ind.fsm.state === b.ind.fsm.state, 'the same seed gives the same states'); }
// built-in tests through the normal runner
{ const r = runScriptTests(gecko, { library: [gusty] }); ok(r.valid && r.failed === 0, 'the gecko passes all its built-in tests (' + r.passed + '/' + (r.passed + r.failed) + ')', JSON.stringify(r.results.map(x => [x.name.slice(0, 32), x.value]))); }
// the moth: a second creature through the same fields
{ const moth = L('creature.moth'), smoke = L('element.smoke');
  ok(validateScript(moth).valid, 'the moth with states is valid', validateScript(moth).errors.join(' | '));
  const r = runScriptTests(moth, { library: [gusty, smoke] }); ok(r.valid && r.failed === 0, 'the moth passes all its built-in tests (' + r.passed + '/' + (r.passed + r.failed) + ')', JSON.stringify(r.results.filter(x => !x.pass).map(x => x.name)));
  const run = heatSecs => { const w = new World({ seed: 7 }); Object.assign(w.ctl, { wind: 0.022, gust: 0, spread: 8, sun: .05 }); w.add(gusty); const inst = w.add(moth); const ind = inst.individuals[0]; let singed = 0; const chose = {};
    for (let i = 0; i < 60 * 30; i++) { w.channel('heat').grid.fill(0); if (i >= 60 * 4 && i < 60 * (4 + heatSecs)) { const G = w.channel('heat').grid; const [ci, cj] = w.cellOf(ind.x, ind.y); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (cj + b) * 50 + ci + a; if (k >= 0 && k < G.length) G[k] = .8; } }
      inst.step(DT); w.steps++; w.t += DT; if (ind.fsm.state === 'singed') singed += DT; if (i >= 60 * 8) chose[ind.behaviourId] = (chose[ind.behaviourId] || 0) + DT; }
    return { singed, chose, state: ind.fsm.state }; };
  const none = run(0), brief = run(.5), held = run(3);
  ok(brief.singed === 0, 'half a second of heat does not singe a moth (needs 1 s)', brief.singed.toFixed(1) + ' s');
  ok(held.singed > 15, 'three seconds of heat singes it', held.singed.toFixed(1) + ' s singed');
  ok((held.chose.seekLight || 0) < (none.chose.seekLight || 0), 'a singed moth seeks the light less than an unhurt one', 'seek light ' + (held.chose.seekLight || 0).toFixed(1) + ' s vs ' + (none.chose.seekLight || 0).toFixed(1) + ' s');
  ok((held.chose.roost || 0) > (none.chose.roost || 0), 'a singed moth roosts more', 'roost ' + (held.chose.roost || 0).toFixed(1) + ' s vs ' + (none.chose.roost || 0).toFixed(1) + ' s'); }
if (fails) { console.log(fails + ' FAILED'); process.exit(1); }
console.log('creature state tests passed');
