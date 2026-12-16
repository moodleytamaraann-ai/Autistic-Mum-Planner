const { chromium } = require('playwright');
// Neural Database link on the Behaviour tab. Usage: node tm-motion-studio/tests/browser/neural-link.cjs
const path = require('path'); const D = 'file://' + path.resolve(__dirname, '../../think_mechanics_motion_visual_fx_studio_v13.html');
let fails = 0; const ok = (c, m, d = '') => { console.log((c ? 'PASS: ' : 'FAIL: ') + m + (d ? '  ' + d : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await p.addInitScript(() => { let s = 12345; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; window.requestAnimationFrame = () => 0; });
  await p.goto(D, { waitUntil: 'domcontentloaded' }); await p.addStyleTag({ content: '.hidden{display:none!important}' }); await p.waitForTimeout(900);
  const hash0 = await p.evaluate(() => TM.stateHash());
  await p.click('button[data-studio-tab="behaviour"]'); await p.waitForTimeout(300);
  const panel = await p.$eval('#neuralDb', e => e.textContent).catch(() => '');
  ok(/Neural Database/.test(panel), 'the Neural Database panel is on the Behaviour tab');
  ok((await p.$$eval('#ndPreset option', o => o.length)) === 4, 'the preset list has the three presets plus the default');
  await p.evaluate(() => { const $ = id => document.getElementById(id); $('afFireType').value = 'element.campfire'; $('afFireType').dispatchEvent(new Event('change')); $('afFireOn').checked = true; $('afFireOn').dispatchEvent(new Event('change')); });
  await p.waitForTimeout(700);
  const r1 = await p.evaluate(() => ({ checks: document.getElementById('ndChecks').textContent, seed: null }));
  ok(/flicker|pass/.test(r1.checks) || /hz/.test(r1.checks), 'the flicker check runs against the database ceiling', r1.checks.slice(0, 120));
  ok(/tick|budget/.test(r1.checks), 'the frame-time check runs against the database budget');
  await p.selectOption('#ndPreset', 'PRESET:TM:BULLET_TIME_GLASS_RAYS'); await p.waitForTimeout(800);
  const r2 = await p.evaluate(() => ({ info: document.getElementById('ndPresetInfo').textContent, world: __afHost.world() ? __afHost.world().seed : null, status: document.getElementById('afFireStatus').textContent }));
  ok(/Seed 104729/.test(r2.info), 'choosing the Bullet-Time preset sets its seed (104729)', r2.info.slice(0, 80));
  ok(r2.world === 104729, 'the running scene uses that seed', String(r2.world));
  await p.selectOption('#ndPreset', ''); await p.waitForTimeout(400);
  const seed0 = await p.evaluate(() => __afHost.world() ? __afHost.world().seed : null);
  ok(seed0 === 7, 'choosing None restores the scene seed (7)', String(seed0));
  const hash1 = await p.evaluate(() => TM.stateHash());
  ok(hash1 === hash0, 'the page state hash is unchanged by the panel', hash1);
  ok(/Not used by this scene: dof_gain, max_coc/.test(r2.info) && !/Not used by this scene: [^<]*shutter_deg/.test(r2.info), 'the Bullet-Time parameters: shutter is used, dof and coc are listed as not used', r2.info.slice(0,160));
  // database-driven: shutter from the Bullet-Time preset (180 deg = 50%)
  await p.selectOption('#ndPreset', 'PRESET:TM:BULLET_TIME_GLASS_RAYS'); await p.waitForTimeout(300);
  const shut = await p.$eval('#sliderShutterTrail', e => e.value); ok(shut === '50', 'the Bullet-Time preset sets the shutter trail to 50% (180 deg)', shut);
  await p.selectOption('#ndPreset', ''); await p.waitForTimeout(200);
  // database-driven: wind smoothing (EMA 0.35, deadband 0.05) follows a slider jump over frames
  await p.check('#ndFilter'); await p.evaluate(() => { const sl = document.getElementById('sliderCgiWind'); sl.value = '80'; sl.dispatchEvent(new Event('input', { bubbles: true })); });
  const w1 = await p.evaluate(() => { mainLoop(performance.now()); return state.cgi.wind; }); await p.evaluate(() => { for (let i = 1; i < 30; i++) mainLoop(performance.now() + i * 16); }); const w2 = await p.evaluate(() => state.cgi.wind);
  ok(w1 < 0.8 && w2 > w1, 'with the filter on, a wind jump is smoothed over frames', 'after first frame ' + w1.toFixed(3) + ', later ' + w2.toFixed(3));
  await p.uncheck('#ndFilter'); await p.evaluate(() => { const sl = document.getElementById('sliderCgiWind'); sl.value = '0'; sl.dispatchEvent(new Event('input', { bubbles: true })); });
  // database-driven: bokeh blur from the Bullet-Time circle-of-confusion (0.20 x 120 = 24 px)
  await p.selectOption('#ndPreset', 'PRESET:TM:BULLET_TIME_GLASS_RAYS'); await p.waitForTimeout(200);
  const bk = await p.$eval('#sliderBokehBlur', e => e.value); ok(bk === '24', 'the Bullet-Time circle-of-confusion sets the aperture bokeh to 24 px', bk);
  await p.selectOption('#ndPreset', ''); await p.waitForTimeout(150);
  // database-driven: flicker override moves toward its target at no more than 1.5 Hz per second, and stays under the 11.2 Hz ceiling
  await p.evaluate(() => { document.getElementById('sliderCgiWind').value = '0'; });
  await p.check('#ndFlicker'); await p.evaluate(() => { const sl = document.getElementById('ndFlickerHz'); sl.value = '8'; sl.dispatchEvent(new Event('input', { bubbles: true })); });
  const f0 = await p.evaluate(() => { mainLoop(1000); return __afHost.world().get('element.campfire').base.flickerHz; });
  const f1 = await p.evaluate(() => { for (let i = 1; i <= 30; i++) mainLoop(1000 + i * 1000 / 60); return __afHost.world().get('element.campfire').base.flickerHz; });   // 0.5 s
  ok(f1 > f0 && f1 - f0 <= 0.76, 'flicker moves toward 8 Hz at no more than 1.5 Hz/s (0.5 s step)', f0.toFixed(3) + ' -> ' + f1.toFixed(3));
  const f2 = await p.evaluate(() => { for (let i = 31; i <= 900; i++) mainLoop(1000 + i * 1000 / 60); return __afHost.world().get('element.campfire').base.flickerHz; });   // to 15 s
  ok(Math.abs(f2 - 8) < 0.02, 'flicker reaches its 8 Hz target', f2.toFixed(3));
  await p.uncheck('#ndFlicker');
  const real = errs.filter(e => !/tailwind/i.test(e)); ok(real.length === 0, 'no page errors', real.join(' | '));
  const el = await p.$('#behaviourFire'); await el.scrollIntoViewIfNeeded(); await p.$('#neuralDb').then(x => x.screenshot({ path: path.join(process.cwd(), 'neural-link-panel.png') }));
  await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
