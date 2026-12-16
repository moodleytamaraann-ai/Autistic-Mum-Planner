const { chromium } = require('playwright');
// Depth-blur comparison on the Parallax planes: default bokeh (8 px) vs Bullet-Time (24 px). Writes dof-default-8px.png and dof-bullet-time-24px.png to the current directory.
// Needs a plate: set DOF_PLATE to an image path.
const path = require('path'); const D = 'file://' + path.resolve(__dirname, '../../think_mechanics_motion_visual_fx_studio_v13.html');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await p.addInitScript(() => { let s = 12345; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; });
  await p.goto(D, { waitUntil: 'domcontentloaded' }); await p.addStyleTag({ content: '.hidden{display:none!important}' }); await p.waitForTimeout(900);
  await p.click('button[data-studio-tab="parallax"]'); await p.waitForTimeout(400);
  await p.setInputFiles('#globalUploadInput', process.env.DOF_PLATE); await p.waitForTimeout(2000);
  await p.evaluate(() => { state.parallax.focusPlane = 'near'; });
  for (const [px, name] of [[8, 'default-8px'], [24, 'bullet-time-24px']]) {
    await p.evaluate((px) => { const sl = document.getElementById('sliderBokehBlur'); sl.value = String(px); sl.dispatchEvent(new Event('input', { bubbles: true })); }, px);
    await p.waitForTimeout(700);
    const far = await p.$('#canvasFar'); await far.scrollIntoViewIfNeeded(); await far.screenshot({ path: path.join(process.cwd(), `dof-${name}.png`) });
    console.log(name, await p.evaluate(() => document.getElementById('canvasFar').style.filter || '(no filter on canvas)'));
  }
  await b.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
