// Regression: five multi-entity scenarios (smoke, fog, mist, wind, leaves, fire) must reproduce the recorded state exactly.
// If a change is MEANT to alter behaviour, regenerate with:  node tests/baseline-scenarios.mjs > tests/baseline-scenarios.expected.json
import { execFileSync } from 'child_process';
import fs from 'fs';
const got = JSON.parse(execFileSync('node', [new URL('./baseline-scenarios.mjs', import.meta.url).pathname], { encoding: 'utf8' }));
const want = JSON.parse(fs.readFileSync(new URL('./baseline-scenarios.expected.json', import.meta.url), 'utf8'));
let fails = 0;
for (const k of Object.keys(want)) { const same = JSON.stringify(got[k]) === JSON.stringify(want[k]); console.log((same ? 'PASS: ' : 'FAIL: ') + 'scenario ' + k + ' reproduces the recorded state'); if (!same) { fails++; console.log('  expected', JSON.stringify(want[k])); console.log('  got     ', JSON.stringify(got[k])); } }
if (fails) { console.log(fails + ' FAILED'); process.exit(1); }
console.log('scenario regression tests passed');
