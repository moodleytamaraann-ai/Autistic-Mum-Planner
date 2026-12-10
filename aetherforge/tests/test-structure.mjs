// Parts, states and reactions (script standard v1.1): validator rules and engine mechanics.
import fs from 'fs';
import { validateScript } from '../src/scripts/standard.js';
import { World, runScriptTests, DT } from '../src/runtime/ScriptRuntime.js';
let fails = 0; const ok = (c, m, x = '') => { console.log((c ? 'PASS: ' : 'FAIL: ') + m + (x ? '  ' + x : '')); if (!c) fails++; };
const clone = o => JSON.parse(JSON.stringify(o));
const campfire = JSON.parse(fs.readFileSync(new URL('../scripts/element.campfire.json', import.meta.url)));
const gusty = JSON.parse(fs.readFileSync(new URL('../scripts/force.gusty-wind.json', import.meta.url)));

// a small structure used only by these tests: three kinds of part with different materials
const L = (value, unit = '') => ({ value, unit, label: 'assumed' });
const base = {
  schema: 'aetherforge.script', version: '1.1', id: 'structure.testrig', name: 'Test rig', revision: 1, status: 'draft', type: 'structure',
  senses: ['heat', 'flameContact', 'emberLanding', 'wind', 'wetness'], writes: ['heat', 'smoke'],
  setup: { at: [275, 520], layout: { kind: 'tree', trunkHeight: 150 }, partLimit: 60 },
  materials: {
    bark: { moistureContent: L(.3), ignitionHeat: L(.45), burnTime: L(60), ashTime: L(100000), charRate: L(.002), stiffness: { value: .95, label: 'artistic' } },
    limb: { moistureContent: L(.3), ignitionHeat: L(.45), burnTime: L(60), ashTime: L(100000), charRate: L(.002), stiffness: { value: .6, label: 'artistic' } },
    leaf: { moistureContent: L(.6), ignitionHeat: L(.25), burnTime: L(8), ashTime: L(120), charRate: L(.05), stiffness: { value: .1, label: 'artistic' } },
  },
  parts: [{ id: 'trunk', kind: 'trunk', count: 4, material: 'bark' }, { id: 'branch', kind: 'branch', count: 6, material: 'limb', attachedTo: 'trunk' }, { id: 'leaf', kind: 'leafCluster', count: 12, material: 'leaf', attachedTo: 'branch' }],
  states: { intact: {}, drying: {}, smouldering: { writes: { heat: .25, smoke: .6 } }, flaming: { writes: { heat: .9, smoke: .3 }, spawns: { embers: { rate: .4, label: 'assumed' } } }, charred: { writes: { heat: .05, smoke: .1 } }, ash: { terminal: true } },
  initialState: 'intact',
  transitions: [
    { from: 'intact', to: 'drying', when: { sense: 'heat', above: .15, for: 3 }, label: 'assumed' },
    { from: 'drying', to: 'intact', when: { sense: 'heat', below: .05, for: 6 }, label: 'assumed' },
    { from: 'drying', to: 'smouldering', when: { sense: 'heat', aboveMaterial: 'ignitionHeat', for: 4 }, label: 'assumed' },
    { from: 'smouldering', to: 'flaming', when: { any: [{ sense: 'flameContact', above: .5 }, { sense: 'emberLanding', above: .5 }] }, label: 'assumed' },
    { from: 'flaming', to: 'charred', when: { elapsedInState: { atLeastMaterial: 'burnTime' } }, label: 'assumed' },
    { from: 'charred', to: 'ash', when: { elapsedInState: { atLeastMaterial: 'ashTime' } }, label: 'assumed' },
  ],
  reactions: [{ when: { sense: 'wetness', above: .5 }, change: { material: '*', tendency: 'ignitionHeat', times: 1.6 }, label: 'assumed' }],
  tests: [{ name: 'a rig beside the fire has parts burning', seconds: 600, with: ['element.campfire'], structureAt: [275, 520], measure: 'partsBurning', expect: { op: '>', value: 0 } }],
};

// ---------- 1. validator ----------
const v0 = validateScript(base); ok(v0.valid, 'a well-formed structure is accepted', v0.errors.join(' | '));
const bad = (name, edit, want) => { const s = clone(base); edit(s); const r = validateScript(s); ok(!r.valid && r.errors.some(e => want.test(e)), 'rejected: ' + name, r.valid ? 'was accepted' : r.errors.filter(e => want.test(e))[0] || r.errors[0]); };
bad('version 1.0 for a structure', s => { s.version = '1.0'; }, /version.*1\.1/i);
bad('transition to an undefined state', s => { s.transitions[0].to = 'melted'; }, /"to" melted is not a defined state/);
bad('a state that can never be reached', s => { s.states.frozen = {}; }, /can never be reached/);
bad('initialState not defined', s => { s.initialState = 'nowhere'; }, /initialState/);
bad('part with an undefined material', s => { s.parts[0].material = 'steel'; }, /material "steel" is not defined/);
bad('attachedTo a part that does not exist', s => { s.parts[1].attachedTo = 'roots'; }, /attachedTo "roots"/);
bad('attachedTo loop', s => { s.parts[0].attachedTo = 'leaf'; }, /loop/);
bad('too many parts', s => { s.parts[2].count = 80; }, /more than the limit/);
bad('transition sense not in senses', s => { s.senses = ['heat']; }, /is not in the script's senses/);
bad('aboveMaterial a material does not define', s => { delete s.materials.leaf.ignitionHeat; }, /does not define "ignitionHeat"/);
bad('material value without a label', s => { delete s.materials.bark.burnTime.label; }, /needs an evidence "label"/);
bad('source-derived without a source', s => { s.materials.bark.burnTime.label = 'source-derived'; }, /no source/);
bad('unknown state field', s => { s.states.flaming.colour = 'red'; }, /unknown field "colour"/);
bad('state writes a channel the script does not write', s => { s.states.flaming.writes.mist = .2; }, /not in the script's "writes"/);
bad('a structure with tendencies', s => { s.tendencies = { x: { value: 1, label: 'assumed' } }; }, /no tendencies/);
bad('baseBeforeTop without a part', s => { s.tests[0].measure = 'baseBeforeTop'; }, /needs 1 argument/);
bad('a test measure missing its arguments', s => { s.tests[0].measure = 'partsInState:trunk'; }, /needs 2 arguments/);
bad('structureAt on a non-structure test', s => { s.tests[0].structureAt = [1]; }, /structureAt/);
// existing scripts are untouched
const lib = fs.readdirSync(new URL('../scripts/', import.meta.url)).filter(f => f.endsWith('.json') && f !== 'library.json').map(f => JSON.parse(fs.readFileSync(new URL('../scripts/' + f, import.meta.url))));
ok(lib.every(s => validateScript(s).valid), 'every existing script still validates', lib.length + ' scripts, versions ' + [...new Set(lib.map(s => s.version))].join(','));

// ---------- 2. mechanics ----------
const make = (script, { seed = 7, fire = true, ctl = {}, wind = false } = {}) => { const w = new World({ seed }); Object.assign(w.ctl, { wind: 0, gust: 0, spread: 8, sun: .2 }, ctl); if (wind) w.add(gusty); if (fire) w.add(campfire); const inst = w.add(script); return { w, inst }; };
const run = (w, secs) => { for (let i = 0; i < Math.round(secs / DT); i++) w.step(); };
const st = (inst, id, state) => inst.parts.filter(p => p.id === id && p.state === state).length;

// determinism
{ const a = make(base), b = make(base); run(a.w, 400); run(b.w, 400); ok(a.w.hash() === b.w.hash(), 'the same seed gives the same result', a.w.hash()); const c = make(base, { seed: 8 }); run(c.w, 400); ok(JSON.stringify(a.inst.parts.map(p => [p.x, p.y])) !== JSON.stringify(c.inst.parts.map(p => [p.x, p.y])), 'a different seed lays the parts out differently'); }
// the layout respects the part counts and stacks the trunk as segments
{ const { inst } = make(base, { fire: false }); ok(inst.parts.length === 22, 'the layout builds exactly the counted parts', inst.parts.length); const tr = inst.parts.filter(p => p.id === 'trunk').map(p => p.y); ok(tr.every((y, i) => i === 0 || y < tr[i - 1]), 'trunk segments stack upward from the ground'); }
// no fire, nothing happens
{ const { w, inst } = make(base, { fire: false }); run(w, 300); ok(st(inst, 'trunk', 'intact') === 4 && inst.metric('partsBurning') === 0, 'with no fire, every part stays intact'); }
// distance: beside the fire parts burn; far away nothing does
{ const near = make(base); run(near.w, 900); const far = make({ ...base, setup: { ...base.setup, at: [620, 520] } }); run(far.w, 900);
  ok(near.inst.metric('partsBurning') > 0 || st(near.inst, 'trunk', 'charred') > 0, 'beside the fire, parts catch', JSON.stringify(near.inst.inspect().states));
  ok(far.inst.metric('partsBurning') === 0 && st(far.inst, 'trunk', 'intact') === 4, 'far from the fire, nothing is touched', JSON.stringify(far.inst.inspect().states)); }
// the base of the trunk goes before the top
{ const { w, inst } = make(base); run(w, 900); const t = inst.parts.filter(p => p.id === 'trunk'); const ig = t.map(p => p.ignitedAt === null ? Infinity : p.ignitedAt); ok(ig[0] < ig[3], 'the base of the trunk catches before the top', 'base ' + ig[0].toFixed(0) + ' s, top ' + (ig[3] === Infinity ? 'never' : ig[3].toFixed(0) + ' s')); }
// a hold is required: a brief heat pulse does not change state
{ const { w, inst } = make(base, { fire: false }); const p = inst.parts[0]; const ch = w.channel('heat').grid; const pulse = secs => { for (let i = 0; i < Math.round(secs / DT); i++) { ch.fill(0); const [ci, cj] = w.cellOf(p.x, p.y); ch[cj * 50 + ci] = 1; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (cj + b) * 50 + ci + a; if (k >= 0 && k < ch.length) ch[k] = 1; } inst.step(DT); } };
  pulse(1.0); ok(p.state === 'intact', 'one second of heat is not enough (needs 3 s)', p.state); pulse(3.5); ok(p.state === 'drying', 'a sustained 3 s of heat dries the part', p.state); }
// thin leaf catches before thick bark under the same heat; wet leaf later than dry
{ const HEAT = .35;   // between the leaf (0.25) and bark (0.45) ignition heats
  const t = (mutate) => { const { w, inst } = make(base, { fire: false }); inst.parts.forEach(p => { p.x = 275; p.y = 495; }); mutate && mutate(w, inst); const src = w.channel('heat').grid; const cell = w.cellOf(275, 495); const ign = {};
    for (let i = 0; i < Math.round(240 / DT); i++) { src.fill(0); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) src[(cell[1] + b) * 50 + cell[0] + a] = HEAT; inst.step(DT);
      for (const p of inst.parts) if (ign[p.id] === undefined && (p.state === 'smouldering' || p.state === 'flaming')) ign[p.id] = i * DT; } return ign; };
  const dry = t(); ok(dry.leaf !== undefined && dry.trunk === undefined && dry.branch === undefined, 'at a heat of 0.35, leaves (ignition 0.25) catch and bark (0.45) does not', JSON.stringify(dry));
  const wet = t((w) => { const g = w.channel('wetness', true).grid; g.fill(.9); }); ok(wet.leaf === undefined, 'a wet leaf (ignition heat raised 1.6x to 0.40) does not catch at the same heat', 'dry ' + dry.leaf + ' s, wet ' + wet.leaf); }
// state timings: flaming ends after the material burn time, ash follows
{ const { w, inst } = make(base, { fire: false }); const p = inst.parts.find(q => q.id === 'leaf'); p.state = 'flaming'; p.tIn = 0; run(w, 7.5); ok(p.state === 'flaming', 'a leaf is still flaming just before its burn time (8 s)', p.state); run(w, 1.0); ok(p.state === 'charred', 'a leaf chars after its burn time', p.state); run(w, 119); ok(p.state === 'charred', 'charred holds for 120 s', p.state); run(w, 2); ok(p.state === 'ash', 'then it turns to ash', p.state); }
// ashTime is per material: a leaf turns to ash, a trunk stays charred
{ const { w, inst } = make(base, { fire: false }); const lf = inst.parts.find(q => q.id === 'leaf'), tk = inst.parts.find(q => q.id === 'trunk'); lf.state = 'charred'; lf.tIn = 0; tk.state = 'charred'; tk.tIn = 0; run(w, 130); ok(lf.state === 'ash' && tk.state === 'charred', 'a charred leaf turns to ash (120 s) but a charred trunk stays charred (ashTime 100000 s)', lf.state + ' / ' + tk.state); }
// a burning part writes heat and smoke, then stops
{ const { w, inst } = make(base, { fire: false }); const p = inst.parts.find(q => q.id === 'branch'); p.state = 'flaming'; p.tIn = 0; w.step(); const h1 = w.density('heat', p.x, p.y, 3), s1 = w.density('smoke', p.x, p.y, 3); ok(h1 > .5 && s1 > 0, 'a flaming part writes heat and smoke into the world', 'heat ' + h1.toFixed(2) + ', smoke ' + s1.toFixed(3)); run(w, 61 + 5); w.step(); ok(w.density('heat', p.x, p.y, 3) < .1, 'once charred it gives off almost no heat', w.density('heat', p.x, p.y, 3).toFixed(3)); }
// fire spreads between parts by contact and heat, and not beyond reach
{ const { w, inst } = make(base, { fire: false }); inst.parts.forEach(p => { p.x = -500; }); const a = inst.parts[0], b = inst.parts[1], c = inst.parts[2]; a.x = 300; a.y = 495; b.x = 312; b.y = 495; c.x = 420; c.y = 495; a.state = 'flaming'; a.tIn = 0; b.state = 'smouldering'; b.tIn = 0; run(w, 20);
  ok(b.state === 'flaming', 'a flaming part sets a touching smouldering neighbour alight', b.state); ok(c.state === 'intact', 'a part 120 units away is untouched', c.state); }
// wind bends thin parts more than thick ones
{ const { w, inst } = make(base, { fire: false, wind: true, ctl: { wind: 0.264 } }); run(w, 2); const r = inst.metric('swayRatio', 'branch:trunk'); ok(r > 2, 'wind bends branches more than the trunk', 'ratio ' + r.toFixed(1)); }
// embers from a flaming part
{ const { w, inst } = make(base, { fire: false }); inst.parts.filter(p => p.id === 'branch').forEach(p => { p.state = 'flaming'; p.tIn = 0; }); run(w, 20); ok(inst.embers.length > 0, 'flaming parts throw embers', inst.embers.length + ' embers'); }
// a script test with structureAt and a companion runs through runScriptTests
{ const r = runScriptTests(base, { library: [campfire] }); ok(r.valid && r.failed === 0, 'runScriptTests runs a structure test with a companion fire', JSON.stringify(r.results.map(x => [x.name.slice(0, 30), x.value]))); }
// the design example in the docs is a valid script and passes its own tests
{ const ex = JSON.parse(fs.readFileSync(new URL('../docs/examples/tree.example.json', import.meta.url))); const v = validateScript(ex); ok(v.valid, 'docs/examples/tree.example.json is valid', v.errors.join(' | '));
  const r = runScriptTests(ex, { library: [campfire, gusty] }); ok(r.valid && r.failed === 0, 'the example passes its own tests (' + r.passed + '/' + (r.passed + r.failed) + ')', JSON.stringify(r.results.map(x => [x.name.slice(0, 28), x.value]))); }
// existing behaviour is untouched: the regression scenarios are checked by tests/test-scenarios.mjs
if (fails) { console.log(fails + ' FAILED'); process.exit(1); }
console.log('structure tests passed');
