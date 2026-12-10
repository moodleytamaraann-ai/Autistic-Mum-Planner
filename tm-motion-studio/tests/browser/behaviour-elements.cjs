const { chromium } = require('playwright');
// Studio Behaviour tab: campfire with tree, smoke, fog and gusty wind, 4 simulated minutes. Usage: node tm-motion-studio/tests/browser/behaviour-elements.cjs
const path = require('path'); const D = 'file://' + path.resolve(__dirname, '../../think_mechanics_motion_visual_fx_studio_v13.html');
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
    set('afFireType', 'element.campfire'); set('afTree', true); set('afTreeDist', 50); set('afSmoke', true); set('afFog', true); set('afGusty', true);
    state.cgi.wind = .3; set('afFireOn', true);
    let t = 1000; for (let i = 0; i < 60 * 240; i++) { t += 1000 / 60; __afHost.stepTo(t); }
    for (let i = 0; i < 20; i++) { t += 1000 / 60; mainLoop(t); }
    const w = __afHost.world(), tr = __afHost.tree();
    return { status: $('afFireStatus').textContent, ids: w.instances.map(i => i.script.id), treeIgnited: tr.metric('partsIgnited'), treeStates: tr.inspect().states, smokeParcels: w.get('element.smoke').p.length, fogTotal: +w.get('element.fog').metric('total').toFixed(2), ctlWind: w.ctl.wind };
  });
  const el = await p.$('#behaviourFire'); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(process.cwd(), 'behaviour-elements.png') });
  console.log(JSON.stringify({ hash, ...r, errs: errs.filter(e => !/tailwind/i.test(e)) }, null, 1));
  await b.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
