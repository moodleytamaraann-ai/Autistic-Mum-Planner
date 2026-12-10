// Phase 0 safety net for the Motion Studio: open every lab tab and every TM Core tab in headless Chromium.
// Usage: node tests/browser/click-through.cjs [studio.html]   (needs Playwright; offline; external CDNs are blocked on purpose)
const { chromium } = require('playwright'); const path = require('path');
const file = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'think_mechanics_motion_visual_fx_studio_v12.html'));
const res = []; const ok = (c, m, x = '') => { res.push(!!c); console.log((c ? 'PASS: ' : 'FAIL: ') + m + (x ? '  ' + x : '')); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await p.goto('file://' + file, { waitUntil: 'domcontentloaded' }); await p.addStyleTag({ content: '.hidden{display:none!important}' }); await p.waitForTimeout(800);
  const real = () => errs.filter(e => !/tailwind/i.test(e));
  ok(real().length === 0, 'studio loads without errors', real().slice(0, 2).join(' | '));
  const tabs = await p.$$eval('#studioModuleNav [data-studio-tab]', n => n.map(x => x.dataset.studioTab));
  for (const t of tabs) { await p.click(`#studioModuleNav [data-studio-tab="${t}"]`); await p.waitForTimeout(350); }
  ok(real().length === 0, `all ${tabs.length} lab tabs open by clicking`, tabs.join(','));
  await p.click('#tmCoreToggle'); await p.waitForTimeout(300);
  const dt = await p.$$eval('[data-tm-tab]', n => [...new Set(n.map(x => x.dataset.tmTab))]);
  for (const t of dt) { await p.click(`[data-tm-tab="${t}"]`); await p.waitForTimeout(200); }
  ok(real().length === 0 && dt.length >= 8, `TM Core drawer: ${dt.length} tabs open`, dt.join(','));
  await p.click('#studioModuleNav [data-studio-tab="quantum"]'); await p.waitForTimeout(400);
  const qc = await p.locator('#quantumCanvas').boundingBox(); if (qc) { await p.mouse.click(qc.x + qc.width * .4, qc.y + qc.height * .5); await p.waitForTimeout(300); }
  ok(real().length === 0, 'Quantum Lab measure click works');
  const h1 = await p.evaluate(() => (typeof TM !== 'undefined' && TM.stateHash) ? TM.stateHash() : null); ok(!!h1, 'replay state hash available', h1);
  ok(real().length === 0, 'no errors at the end', real().slice(0, 3).join(' | '));
  await b.close(); const f = res.filter(x => !x).length; console.log(f ? `\n${f} FAILED` : `\nclick-through passed (${res.length} checks)`); process.exit(f ? 1 : 0);
})();
