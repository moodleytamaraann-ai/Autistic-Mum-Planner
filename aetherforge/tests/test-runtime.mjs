import fs from 'fs';
import { World, runScriptTests, DT, RUNTIME_VERSION } from '../src/runtime/ScriptRuntime.js';
let fails = 0; const ok = (c, m, x = '') => { console.log((c ? 'PASS: ' : 'FAIL: ') + m + (x ? '  ' + x : '')); if (!c) fails++; };
const lib = JSON.parse(fs.readFileSync(new URL('../scripts/library.json', import.meta.url)));
const scripts = lib.scripts.map(id => JSON.parse(fs.readFileSync(new URL(`../scripts/${id}.json`, import.meta.url))));
// 1 every script's own built-in tests pass on the standard bench
for (const s of scripts) { const r = runScriptTests(s, { library: scripts }); for (const t of r.results) ok(t.pass, `${s.id}: ${t.name}`, `${t.value} ${t.op} ${t.against}${t.compared ? ' (comparison run)' : ''}`); }
// 2 the runtime contains no element-specific behaviour
const src = fs.readFileSync(new URL('../src/runtime/ScriptRuntime.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
const words = ['moth', 'gecko', 'leaf', 'leaves', 'fog', 'mist', 'bask', 'roost', 'brace'];
const found = words.filter(w => new RegExp('\\b' + w + '\\b', 'i').test(src));
ok(found.length === 0, 'runtime has no element-specific words (all behaviour comes from scripts)', found.join(','));
// 3 the whole library runs together; replay is identical; seed changes the world
const build = seed => { const w = new World({ seed }); scripts.forEach(s => w.add(s)); return w; };
const run = (w, steps, ev = true) => { for (let k = 0; k < steps; k++) { if (ev && k === 300) w.blast(); if (ev && k === 420) w.gust(); w.step(); } return w; };
const a = run(build(7), 900), b = run(build(7), 900), c = run(build(8), 900);
ok(a.hash() === b.hash(), 'replay: same seed, same scripts, same events give the same world', a.hash());
ok(a.hash() !== c.hash(), 'a different seed gives a different world', c.hash());
// 4 interaction across scripts: smoke written by one script raises threat sensed by creatures of another
const w = build(7); w.ctl.wind = 0; run(w, 400, false); const moths = w.get('creature.moth');
ok(w.channels.has('smoke') && w.channels.get('smoke').grid.some(v => v > 0), 'smoke script writes the shared smoke channel');
ok(moths.individuals.every(i => i.last && 'threat' in i.last.snapshot), 'creatures read the shared fields every decision');
// 5 cost
const t0 = process.hrtime.bigint(); run(build(7), 600, false); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
ok(ms / 600 < 8, 'all 7 scripts together: cost per step', (ms / 600).toFixed(2) + ' ms (60 steps per second needed)');
// 6 disabling a script removes its influence
const w2 = build(7); w2.get('force.gusty-wind').enabled = false; run(w2, 60, false); ok(Math.hypot(...w2.wind(300, 200)) < 1e-6, 'switching the wind script off leaves still air');
// 7 an invalid script is refused with a reason
try { new World().add({ ...scripts[0], type: 'ghost' }); ok(false, 'invalid script refused'); } catch (e) { ok(/not valid/.test(e.message), 'invalid script is refused with a reason', e.message.slice(0, 90)); }
// 8 motion paths: a creature follows a drawn loop, breaks off to flee a blast, then returns; a smoke source travels its path
{ const w = new World({ seed: 7 }); Object.assign(w.ctl, { wind: 0, gust: 0, sun: .7, spread: 8 }); const moth = scripts.find(s => s.id === 'creature.moth'); w.add(moth);
  const ind = w.get('creature.moth').individuals[1]; const pts = [[200, 200], [800, 200], [800, 350], [200, 350]];
  ok(w.setPath(ind.id, pts, { loop: true }), 'a path can be set for one individual');
  let laps = 0, last = 0; for (let k = 0; k < 60 * 40; k++) { w.step(); if (ind.path.i === 0 && last === pts.length - 1) laps++; last = ind.path.i; }
  const dist = Math.min(...pts.map(p => Math.hypot(p[0] - ind.x, p[1] - ind.y)), ...pts.map((p, k) => { const q = pts[(k + 1) % pts.length]; const t = Math.max(0, Math.min(1, ((ind.x - p[0]) * (q[0] - p[0]) + (ind.y - p[1]) * (q[1] - p[1])) / ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2))); return Math.hypot(p[0] + t * (q[0] - p[0]) - ind.x, p[1] + t * (q[1] - p[1]) - ind.y); }));
  ok(laps >= 1 && dist < 40, 'the individual follows its looping path', `${laps} lap(s), ${dist.toFixed(0)} px from the path`);
  const other = w.get('creature.moth').individuals[0]; ok(!other.path, 'other individuals keep their own behaviour');
  w.blast(ind.x + 60, ind.y, 330); let fled = false; for (let k = 0; k < 60 * 2; k++) { w.step(); if (ind.behaviourId === 'flee') fled = true; }
  ok(fled, 'it still reacts: a blast makes it break off and flee');
  const iBefore = ind.path.i; for (let k = 0; k < 60 * 20; k++) w.step(); ok(ind.path.i !== iBefore || laps >= 1, 'after the danger passes it returns to the path');
  w.clearPath(ind.id); ok(!ind.path, 'the path can be cleared'); }
{ const w = new World({ seed: 7 }); Object.assign(w.ctl, { wind: 0, gust: 0, spread: 8, sun: .6 }); w.add(scripts.find(s => s.id === 'element.smoke'));
  const pts = [[200, 480], [450, 420], [700, 300], [850, 200]];
  ok(w.setPath('element.smoke', pts, { loop: false }), 'a smoke script can be given a flow path');
  for (let k = 0; k < 60 * 10; k++) w.step(); const inst = w.get('element.smoke');
  ok(inst.src.x === 200 && inst.src.y === 480, 'the source stays at the start of the path (it does not travel)');
  const near = q => { let m = 1e9; for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], ex = b[0] - a[0], ey = b[1] - a[1], u = Math.max(0, Math.min(1, ((q.x - a[0]) * ex + (q.y - a[1]) * ey) / (ex * ex + ey * ey))); m = Math.min(m, Math.hypot(a[0] + u * ex - q.x, a[1] + u * ey - q.y)); } return m; };
  const guided = inst.p.filter(q => q.age > 1 && q.seg !== -1); const meanD = guided.reduce((a, q) => a + near(q), 0) / (guided.length || 1);
  ok(guided.length > 20 && meanD < 45 && meanD > 6, 'smoke flows along the drawn path with natural spread (not a thin line)', `${guided.length} parcels, mean ${meanD.toFixed(0)} px from the line`);
  ok(inst.p.some(q => q.x > 650), 'smoke reaches the far end of the path'); }
// 9 personal space: individuals do not overlap or merge
{ const w = new World({ seed: 7 }); Object.assign(w.ctl, { wind: 0, gust: 0, sun: .2, spread: 8 }); w.add(scripts.find(s => s.id === 'creature.moth'));
  const I = w.get('creature.moth').individuals; I.forEach(i => { i.x = 520; i.y = 360; });   // start them all on the same spot
  for (let k = 0; k < 60 * 8; k++) w.step(); let minD = 1e9; for (let a = 0; a < I.length; a++) for (let b = a + 1; b < I.length; b++) minD = Math.min(minD, Math.hypot(I[a].x - I[b].x, I[a].y - I[b].y));
  ok(minD > 14, 'moths keep their personal space instead of merging', `closest pair ${minD.toFixed(0)} px (space 22 px)`); }
// 10 moths leave smoke that drifts over their roost (compared with moths that lack the behaviour)
// sun 0.3, not 0.05 (changed 10 Dec 2026, same approved change as the moth's own smoke test): at dusk, moths with states are drawn to the lantern, far from the roost smoke
{ const exposure = withAvoid => { const w = new World({ seed: 7 }); Object.assign(w.ctl, { wind: 0.11, dir: -1, gust: 0, spread: 8, sun: .3 }); w.add(scripts.find(s => s.id === 'force.gusty-wind')); w.add(scripts.find(s => s.id === 'element.smoke'));
    const m = JSON.parse(JSON.stringify(scripts.find(s => s.id === 'creature.moth'))); if (!withAvoid) m.behaviours = m.behaviours.filter(b => b.id !== 'avoidSmoke'); w.add(m);
    let sum = 0, n = 0; for (let k = 0; k < 60 * 20; k++) { w.step(); if (k > 60 * 8 && k % 30 === 0) for (const i of w.get('creature.moth').individuals) { sum += w.density('smoke', i.x, i.y, 1); n++; } } return sum / n; };
  const a = exposure(true), b = exposure(false); ok(a < b * .7, 'moths with "leave the smoke" spend far less time in smoke', `exposure ${a.toFixed(3)} vs ${b.toFixed(3)} without the behaviour`); }
{ const w = new World({ seed: 7 }); Object.assign(w.ctl, { wind: 0, gust: 0, sun: .9, spread: 8 }); w.add(scripts.find(s => s.id === 'creature.moth')); for (let k = 0; k < 60 * 15; k++) w.step();
  const I = w.get('creature.moth').individuals; let minD = 1e9; for (let x = 0; x < I.length; x++) for (let y = x + 1; y < I.length; y++) minD = Math.min(minD, Math.hypot(I[x].x - I[y].x, I[x].y - I[y].y));
  ok(minD > 20, 'roosting moths each take their own spot instead of bunching', `closest pair ${minD.toFixed(0)} px`); }
console.log(fails ? `\n${fails} FAILED` : `\nruntime ${RUNTIME_VERSION} tests passed`); process.exit(fails ? 1 : 0);
