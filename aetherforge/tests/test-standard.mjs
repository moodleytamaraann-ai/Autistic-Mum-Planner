import { validateScript } from '../src/scripts/standard.js';
import fs from 'fs';
let fails = 0; const ok = (c, m, x = '') => { console.log((c ? 'PASS: ' : 'FAIL: ') + m + (x ? '\n      ' + x : '')); if (!c) fails++; };
const lib = JSON.parse(fs.readFileSync(new URL('../scripts/library.json', import.meta.url)));
const load = id => JSON.parse(fs.readFileSync(new URL(`../scripts/${id}.json`, import.meta.url)));
for (const id of lib.scripts) { const r = validateScript(load(id)); ok(r.valid, `example "${id}" is valid`, r.errors.join(' | ')); }
const clone = id => JSON.parse(JSON.stringify(load(id)));
const broken = [
  ['wrong type', s => { s.type = 'ghost'; }, /"type" must be one of/],
  ['unknown tendency for the engine', s => { s.tendencies.flapSpeed = { value: 3, label: 'assumed' }; }, /does not use a tendency called "flapSpeed"/],
  ['value outside safe range', s => { s.tendencies.buoyancy.value = 5000; }, /outside the safe range/],
  ['missing evidence label', s => { delete s.tendencies.heatDecay.label; }, /needs an evidence "label"/],
  ['source-derived without a source', s => { s.tendencies.heatDecay.label = 'source-derived'; }, /has no source/],
  ['senses something no host provides', s => { s.senses.push('telepathy'); }, /senses "telepathy", which no host provides/],
  ['reaction to a sense not listed', s => { s.reactions.push({ when: { sense: 'light', above: .5 }, change: { tendency: 'buoyancy', times: 2 }, label: 'assumed' }); }, /not in its senses list/],
  ['creature with one behaviour', s => { s.behaviours = s.behaviours.slice(0, 1); }, /at least two "behaviours"/],
  ['code that uses forbidden globals', s => { s.code = { source: 'self.x += Math.random()*fetch("x")', reviewed: true }; }, /may not use/],
  ['test with an unknown measure', s => { s.tests[0].measure = 'happiness'; }, /"measure" must be one of/]
];
const owner = { 'creature with one behaviour': 'creature.moth', 'code that uses forbidden globals': 'creature.moth', 'test with an unknown measure': 'object.leaves' };
for (const [name, mut, re] of broken) {
  const s = clone(owner[name] || 'element.smoke'); mut(s); const r = validateScript(s);
  ok(!r.valid && r.errors.some(e => re.test(e)), `rejects: ${name}`, r.errors.join(' | ') || 'no errors given');
}
console.log(fails ? `\n${fails} FAILED` : '\nscript standard tests passed'); process.exit(fails ? 1 : 0);
