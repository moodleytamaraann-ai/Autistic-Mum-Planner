const { chromium } = require('playwright');
// Studio Behaviour tab: dry leaves and moths with the campfire. Usage: node tm-motion-studio/tests/browser/behaviour-life.cjs
const path = require('path'); const D = 'file://' + path.resolve(__dirname, '../../think_mechanics_motion_visual_fx_studio_v13.html');
let fails = 0; const ok = (c, m, d = '') => { console.log((c ? 'PASS: ' : 'FAIL: ') + m + (d ? '  ' + d : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await p.addInitScript(() => { let s = 12345; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; window.requestAnimationFrame = () => 0; });
  await p.goto(D, { waitUntil: 'domcontentloaded' }); await p.addStyleTag({ content: '.hidden{display:none!important}' }); await p.waitForTimeout(900);
  const hash = await p.evaluate(() => TM.stateHash());
  await p.click('button[data-studio-tab="behaviour"]'); await p.waitForTimeout(300);
  const r = await p.evaluate(() => {
    const $ = id => document.getElementById(id), set = (id, v) => { const e = $(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event(e.type === 'checkbox' ? 'change' : 'input')); e.dispatchEvent(new Event('change')); };
    const out = { label: $('afFireOn').parentElement.textContent.trim() };
    set('afEnv', false); set('afFireType', 'element.campfire'); set('afSrcX', 420); set('afLeaves', true); set('afMoths', true); set('afSmoke', true); set('afGusty', true);
    state.cgi.wind = .15; set("afFireOn", true);
    const w = __afHost.world(); w.ctl.sun = .05;   // dusk
    let t = 1000, drawn = 0, step = () => { t += 1000 / 60; __afHost.stepTo(t); };
    const moths = () => w.get('creature.moth').individuals, leaves = () => w.get('object.leaves').bodies;
    for (let i = 0; i < 60 * 20; i++) { step(); drawn = Math.max(drawn, moths().filter(m => m.fsm.state === 'drawn').length); }
    out.mothsDrawnAtDusk = drawn; out.mothCount = moths().length; out.leafCount = leaves().length;
    for (let i = 0; i < 60 * 200; i++) step();
    const L = {}; leaves().forEach(o => { L[o.fsm.state] = (L[o.fsm.state] || 0) + 1; }); out.leafStates = L;
    for (let i = 0; i < 20; i++) { t += 1000 / 60; mainLoop(t); }
    out.ids = w.instances.map(i => i.script.id); out.brain = $('afBrain').textContent;
    return out;
  });
  const el = await p.$('#behaviourFire'); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(process.cwd(), 'behaviour-life.png') });
  ok(r.label === 'Run behaviour scene', 'the switch is named "Run behaviour scene"', r.label);
  ok(r.leafCount === 14 && r.mothCount === 4, 'leaves and moths are in the scene', `${r.leafCount} leaves, ${r.mothCount} moths`);
  ok(r.mothsDrawnAtDusk >= 2, 'at dusk, moths are drawn to the lantern', `${r.mothsDrawnAtDusk} of 4`);
  ok(Object.keys(r.leafStates).length >= 2, 'leaves change state near the fire (not all dry)', JSON.stringify(r.leafStates));
  await p.waitForTimeout(300); r.brain = await p.$eval('#afBrain', e => e.textContent);
  ok(/10 of 10 scripts match/.test(r.brain), 'the page confirms its 10 scripts match the Brain record', r.brain);
  const real = errs.filter(e => !/tailwind/i.test(e)); ok(real.length === 0, 'no page errors', real.join(' | '));
  console.log(JSON.stringify({ hash, ids: r.ids }));
  await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
