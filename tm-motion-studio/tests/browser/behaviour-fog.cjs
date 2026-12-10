const { chromium } = require('playwright');
// Studio environment link: fog forms with the Foggy dawn preset, not at default conditions, and not with the link off. Usage: node tm-motion-studio/tests/browser/behaviour-fog.cjs
const path = require('path');
const D = 'file://' + path.resolve(__dirname, '../../think_mechanics_motion_visual_fx_studio_v13.html');
(async () => {
  const b = await chromium.launch();
  const run = async (preset, envOn) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
    await p.goto(D, { waitUntil: 'domcontentloaded' }); await p.addStyleTag({ content: '.hidden{display:none!important}' }); await p.waitForTimeout(900);
    const hash = await p.evaluate(() => TM.stateHash());
    await p.click('button[data-studio-tab="behaviour"]'); await p.waitForTimeout(200);
    const r = await p.evaluate(([preset, envOn]) => {
      if (preset) ENV.applyPreset(preset);
      const $ = id => document.getElementById(id), set = (id, v) => { const e = $(id); e.checked = v; e.dispatchEvent(new Event('change')); };
      set('afEnv', envOn); set('afFog', true); set('afFireOn', true);
      let t = 1000; for (let i = 0; i < 60 * 120; i++) { t += 1000 / 60; __afHost.stepTo(t); }
      for (let i = 0; i < 5; i++) { t += 1000 / 60; mainLoop(t); }
      const w = __afHost.world(); return { env: { tempC: ENV.s.tempC, rh: ENV.s.rh, sunEl: ENV.sun().el }, ctl: { temp: w.ctl.temp, spread: +w.ctl.spread.toFixed(2), sun: +w.ctl.sun.toFixed(2) }, fog: +w.get('element.fog').metric('total').toFixed(1), low: +w.get('element.fog').metric('lowFraction').toFixed(2) };
    }, [preset, envOn]);
    if (preset && envOn) { const el = await p.$('#behaviourFire'); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(process.cwd(), 'behaviour-fog.png') }); }
    await p.close(); return { preset: preset || 'default', envOn, hash, ...r, errs: errs.filter(e => !/tailwind/i.test(e)) };
  };
  for (const [pr, on] of [[null, true], ['Foggy dawn', true], ['Foggy dawn', false]]) console.log(JSON.stringify(await run(pr, on)));
  await b.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
