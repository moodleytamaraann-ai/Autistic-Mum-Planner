import fs from 'fs';
import { CATALOGUE, PRESETS, defaultsFor, buildScript, kindOf } from '../src/creator/designer.js';
import { validateScript } from '../src/scripts/standard.js';
import { runScriptTests } from '../src/runtime/ScriptRuntime.js';
let fails = 0, n = 0; const ok = (c, m, x = '') => { if (!c) { console.log('FAIL: ' + m + (x ? '  ' + x : '')); fails++; } };
const lib = JSON.parse(fs.readFileSync(new URL('../scripts/library.json', import.meta.url))).scripts.map(id => JSON.parse(fs.readFileSync(new URL(`../scripts/${id}.json`, import.meta.url))));
for (const [cat, C] of Object.entries(CATALOGUE)) for (const [type, T] of Object.entries(C.types)) for (const [variant, V] of Object.entries(T.variants)) {
  const d = { category: cat, type, variant, name: V.label, colourName: 'test', ...defaultsFor(cat, type, variant) };
  const s = buildScript(d), v = validateScript(s); n++;
  ok(v.valid, `${cat}/${type}/${variant} builds a valid script`, v.errors.join(' | '));
  if (v.valid) { const r = runScriptTests(s, { library: lib }); for (const t of r.results) ok(t.pass, `${cat}/${type}/${variant}: ${t.name}`, `${t.value} ${t.op} ${t.against}`); }
}
// personality presets change behaviour weights
const base = { category: 'animal', type: 'mammal', variant: 'cat', name: 'Cat', colourName: 'brown', ...defaultsFor('animal', 'mammal', 'cat') };
const wary = buildScript({ ...base, ...PRESETS.wary }), bold = buildScript({ ...base, ...PRESETS.confident });
const fleeW = s => s.behaviours.find(b => b.id === 'flee').terms[0].weight; ok(fleeW(wary) > fleeW(bold), 'a wary preset weights fleeing more than a confident one', `${fleeW(wary)} vs ${fleeW(bold)}`);
ok(wary.tendencies.threatFromDisturbance.value >= bold.tendencies.threatFromDisturbance.value - .01, 'threat sensitivity carries into the script');
console.log(fails ? `\n${fails} FAILED of ${n} variants` : `\ndesigner tests passed: ${n} variants build valid scripts that pass their own tests`); process.exit(fails ? 1 : 0);
