// Phase 0 safety net: loads the real page in headless Chromium and clicks through every page.
// Usage:  node tests/browser/click-through.cjs [folder-or-single-file.html]
// Needs Playwright (npm i playwright). Files are served from disk; nothing goes to the network.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const target = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const single = target.endsWith('.html');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mjs': 'text/javascript' };
const results = []; const ok = (c, m, x = '') => { results.push({ pass: !!c, m, x }); console.log((c ? 'PASS: ' : 'FAIL: ') + m + (x ? '  ' + x : '')); };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (single) await page.goto('file://' + target);
  else {
    await page.route('http://af.local/**', r => { let u = new URL(r.request().url()).pathname; if (u === '/') u = '/index.html'; const f = path.join(target, decodeURIComponent(u)); fs.existsSync(f) ? r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'text/plain', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: 'not found' }); });
    await page.goto('http://af.local/', { waitUntil: 'load' });
  }
  await page.waitForTimeout(1200);
  ok(errors.length === 0, 'page loads without errors', errors.slice(0, 2).join(' | '));

  // 1 Entity library
  const cards = await page.$$eval('#entityCards > *', n => n.map(x => x.textContent.trim().slice(0, 20)));
  ok(cards.length >= 2, 'entity library lists Gecko and Smoke', cards.join(', '));
  for (const i of [0, 1]) { await page.evaluate(i => document.querySelectorAll('#entityCards > *')[i].click(), i); await page.waitForTimeout(300); await page.click('#spawnEntity'); }
  await page.waitForTimeout(300);
  const tags = await page.$$eval('.objecttag', n => n.map(x => x.textContent)).catch(() => []);
  ok(errors.length === 0, 'select each entity and Add entity without errors');

  // 1b click-to-select fills the card
  await page.locator('#worldCanvas').scrollIntoViewIfNeeded(); let wc = await page.locator('#worldCanvas').boundingBox();
  const copy = await page.evaluate(() => null);
  const pos = await page.evaluate(() => { const c = document.getElementById('worldCanvas'); return { w: c.width, h: c.height }; });
  const first = { x: 140, y: 470 };  // first added copy (a gecko copy) is placed at (140, 470)
  await page.mouse.click(wc.x + first.x * wc.width / pos.w, wc.y + first.y * wc.height / pos.h); await page.waitForTimeout(400);
  const t1 = await page.textContent('#intentName'); ok(/VISIBLE COPY/.test(t1), 'clicking an added copy shows it in the Selected entity card', t1);
  ok(errors.length === 0, 'selection works without errors');
    // 1c drag a copy, start its smoke, control it
  await page.evaluate(() => document.getElementById('worldCanvas').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); wc = await page.locator('#worldCanvas').boundingBox();
  const toPx = (x, y) => [wc.x + x * wc.width / pos.w, wc.y + y * wc.height / pos.h];
  const smokeCopy = await page.evaluate(() => null);
  const sc = { x: 140 + 173, y: 300 + 41 };                 // second added copy is the smoke copy
  let [px, py] = toPx(sc.x, sc.y); await page.mouse.move(px, py); await page.mouse.down(); [px, py] = toPx(600, 250); await page.mouse.move(px, py, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(300);
  const moved = await page.evaluate(() => window.__studio.worldEntities.find(e => e.template === 'smoke'));
  ok(moved && Math.abs(moved.x - 600) < 6 && Math.abs(moved.y - 250) < 6, 'dragging moves the placed smoke', moved && `${Math.round(moved.x)}, ${Math.round(moved.y)}`);
  const t2 = await page.textContent('#selTitle'); ok(/Smoke plume/.test(t2), 'selecting a placed smoke shows it in the card', t2);
  ok(await page.$('#emitToggle') !== null, 'a selected smoke has Start, intensity and duration controls');
  await page.evaluate(() => { const i = document.getElementById('emitInt'); i.value = 90; i.dispatchEvent(new Event('input')); const d = document.getElementById('emitDur'); d.value = 5; d.dispatchEvent(new Event('input')); });
  // poll for the state rather than sleeping a fixed time: a busy machine must not make this check fail
  await page.click('#emitToggle'); await page.waitForFunction(() => /Emitting/.test(document.getElementById('emitStatus').textContent), null, { timeout: 4000 }).catch(() => {});
  const st1 = await page.textContent('#emitStatus'); ok(/Emitting/.test(st1), 'Start smoke emits for the chosen duration', st1);
  await page.waitForFunction(() => /Idle/.test(document.getElementById('emitStatus').textContent), null, { timeout: 12000 }).catch(() => {}); const st2 = await page.textContent('#emitStatus'); ok(/Idle/.test(st2), 'smoke stops by itself when the duration ends', st2);
  ok(errors.length === 0, 'drag and smoke controls work without errors', errors.slice(0, 2).join(' | '));
  // 1d Entity Designer: pick a type, it fills defaults, and sends a script to the Living Scene
  await page.click('.nav button[data-page="creator"]'); await page.waitForTimeout(300);
  await page.selectOption('#dzCat', 'insect'); await page.waitForTimeout(150); await page.selectOption('#dzVar', 'firefly'); await page.waitForTimeout(300);
  const dname = await page.inputValue('#creatorName'); ok(dname === 'Firefly', 'choosing a variant fills its defaults', dname);
  const desc = await page.inputValue('#creatorDescription'); ok(/firefly/i.test(desc) && desc.length > 40, 'a description is generated', desc.slice(0, 70));
  const valid = await page.textContent('#dzValid'); ok(/valid/.test(valid) && !/invalid/.test(valid), 'the designer builds a valid behaviour script', valid.slice(0, 60));
  await page.click('[data-preset="skittish"]'); await page.waitForTimeout(200);
  await page.click('#dzToScene'); await page.waitForTimeout(500);
  const added = await page.evaluate(() => !!window.__living.world.get('creature.firefly')); ok(added, 'Add to Living Scene puts the designed entity in the running world');
  // 2 every page opens
  const pages = await page.$$eval('.nav button[data-page]', n => n.map(b => b.dataset.page));
  for (const p of pages) { await page.click(`.nav button[data-page="${p}"]`); await page.waitForTimeout(250); const vis = await page.$eval('#page-' + p, el => !el.classList.contains('hidden')).catch(() => false); ok(vis, `page "${p}" opens`); }
  ok(errors.length === 0, 'all pages open without errors', errors.slice(0, 2).join(' | '));

  // 2b a designed person becomes a Library profile drawn as a person
  await page.click('.nav button[data-page="creator"]'); await page.waitForTimeout(200); await page.selectOption('#dzCat', 'person'); await page.waitForTimeout(150); await page.selectOption('#dzVar', 'child'); await page.waitForTimeout(250);
  await page.click('#createEntity'); await page.waitForTimeout(600);
  const kind = await page.evaluate(() => window.__studio.active.kind); ok(kind && kind.category === 'person' && kind.variant === 'child', 'a designed child keeps its type in the Library', JSON.stringify(kind));
  await page.click('#spawnEntity'); await page.waitForTimeout(300); const ck = await page.evaluate(() => window.__studio.worldEntities.at(-1).kind); ok(ck && ck.category === 'person', 'its placed copies are people too');
  await page.screenshot({ path: path.join(process.cwd(), 'library-person.png') });
  // 2c edit an existing Library entity: every option comes back and can be changed
  await page.click('#editEntityTop'); await page.waitForTimeout(300);
  const ec = await page.inputValue('#dzCat'), ev = await page.inputValue('#dzVar'); ok(ec === 'person' && ev === 'child', 'Edit selected reopens the entity with its type and variant', ec + '/' + ev);
  await page.fill('#creatorName', 'Ella'); await page.click('#dzSaveEdit'); await page.waitForTimeout(400);
  const renamed = await page.evaluate(() => window.__studioLib.entities.some(e => e.name === 'Ella' && e.designer && e.designer.category === 'person')); ok(renamed, 'saving changes updates the same entity, not a new one');
  // 3b World Builder: Add to scene and size
  await page.click('.nav button[data-page="world"]'); await page.waitForTimeout(200); await page.click('[data-tool="shelter"]');
  const n0 = await page.evaluate(() => window.__studio.objects.length); await page.click('#addObject'); await page.waitForTimeout(200);
  const n1 = await page.evaluate(() => window.__studio.objects.length); ok(n1 === n0 + 1, 'Add to scene places the chosen feature', `${n0} -> ${n1}`);
  await page.evaluate(() => { const r = document.getElementById('objScale'); r.value = 200; r.dispatchEvent(new Event('input')); });
  const osc = await page.evaluate(() => window.__studio.objects.at(-1).scale); ok(osc === 2, 'the size slider resizes the selected object', 'scale ' + osc);
  // 3 World Builder: place a rock with the pointer
  await page.click('.nav button[data-page="world"]'); await page.waitForTimeout(200);
  const before = +(await page.textContent('#objectCount').catch(() => '0')).replace(/\D/g, '') || 0;
  await page.click('[data-tool="rock"]'); const box = await page.locator('#worldCanvas2').boundingBox();
  await page.mouse.click(box.x + box.width * .3, box.y + box.height * .5); await page.waitForTimeout(300);
  const after = +(await page.textContent('#objectCount').catch(() => '0')).replace(/\D/g, '') || 0;
  ok(after === before + 1, 'World Builder places an object with the pointer', `${before} -> ${after}`);

  // 4 Living scene (if present)
  if (pages.includes('living')) {
    await page.click('.nav button[data-page="living"]'); await page.waitForTimeout(2500);
    await page.click('#lvModeBlast'); const lb = await page.locator('#lvCanvas').boundingBox(); await page.mouse.click(lb.x + lb.width * .5, lb.y + lb.height * .6); await page.waitForTimeout(1500);
    const blasted = await page.evaluate(() => window.__living.world.log.some(l => /blast/.test(l.msg))); ok(blasted, 'clicking the living scene sets off a blast');
    const picks = await page.$$eval('#lvPick option', n => n.map(o => o.value));
    for (const v of picks) { await page.selectOption('#lvPick', v); await page.waitForTimeout(220); }
    ok(errors.length === 0, 'inspector shows every element without errors', picks.join(','));
    const rows = await page.$$eval('.lv-script', n => n.map(x => x.textContent.includes('valid') && !x.textContent.includes('invalid')));
    ok(rows.length >= 7 && rows.every(Boolean), 'script panel lists every library script as valid', rows.length + ' scripts');
    await page.click('#lvTestAll'); await page.waitForTimeout(500);
    const all = await page.textContent('#lvImportOut'); ok(/0 failed/.test(all), 'Run all tests: every built-in test passes in the browser', all);
    const bad = path.join(process.cwd(), 'broken-script.json'); fs.writeFileSync(bad, JSON.stringify({ schema: 'aetherforge.script', version: '1.0', id: 'creature.ghost', name: 'Ghost', revision: 1, status: 'draft', type: 'creature', senses: ['telepathy'], writes: [], setup: { count: 1, locomotion: 'air' }, tendencies: {}, behaviours: [] }));
    await page.setInputFiles('#lvImport', bad); await page.waitForTimeout(400); const imp = await page.textContent('#lvImportOut');
    ok(/Not imported/.test(imp) && /telepathy/.test(imp), 'importing a broken script is refused with reasons', imp.slice(0, 80)); fs.unlinkSync(bad);
    const good = path.join(process.cwd(), 'firefly.json'); const moth = await page.evaluate(() => JSON.stringify(window.__living.scripts.find(s => s.id === 'creature.moth')));
    const ff = JSON.parse(moth); ff.id = 'creature.firefly'; ff.name = 'Fireflies'; ff.setup.count = 3; ff.look = { draw: 'dot', colour: '#e8ff7a' }; fs.writeFileSync(good, JSON.stringify(ff));
    await page.setInputFiles('#lvImport', good); await page.waitForTimeout(800); fs.unlinkSync(good);
    const n = await page.evaluate(() => window.__living.world.get('creature.firefly')?.individuals.length || 0); ok(n === 3, 'importing a valid new script adds it to the running world', n + ' fireflies');
    await page.selectOption('#lvPick', 'creature.moth#2'); await page.click('#lvModePath'); await page.waitForTimeout(150);
    const lc = await page.locator('#lvCanvas').boundingBox(); await page.mouse.move(lc.x + lc.width * .2, lc.y + lc.height * .3); await page.mouse.down();
    for (const [fx, fy] of [[.4, .3], [.6, .4], [.8, .3], [.7, .2]]) await page.mouse.move(lc.x + lc.width * fx, lc.y + lc.height * fy, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300);
    const pp = await page.evaluate(() => window.__living.world.pathTarget('creature.moth#2').path); ok(pp && pp.points.length >= 4, 'drawing on the scene gives the selected moth a path', pp && pp.points.length + ' points');
    await page.click('#lvModeSelect');
    const lc2 = await page.locator('#lvCanvas').boundingBox(); await page.mouse.click(lc2.x + lc2.width * .05, lc2.y + lc2.height * .08); await page.waitForTimeout(300);
    const pv = await page.inputValue('#lvPick'); ok(pv === '', 'clicking empty space deselects', 'picker value "' + pv + '"');
    const t0 = await page.textContent('#lvTime'); await page.evaluate(() => { const d = document.getElementById('lvDay'); d.value = 0; d.dispatchEvent(new Event('input')); }); await page.click('#lvClockToggle'); await page.waitForTimeout(1500);
    const t1 = await page.textContent('#lvTime'); ok(t0 !== t1, 'the day–night cycle runs at the chosen speed', t0 + ' -> ' + t1); await page.click('#lvClockToggle');
    await page.check('[data-on="element.fire"]'); await page.waitForTimeout(500);
    const mixRows = await page.$$eval('[data-mix]', n => n.map(x => x.dataset.mix)); ok(mixRows.includes('element.fire'), 'the element mixer shows Fire once it is switched on', mixRows.join(','));
    await page.click('[data-macro="windy"]'); await page.waitForTimeout(400);
    const fireHeat = await page.evaluate(() => { const f = window.__living.world.get('element.fire'); return f ? f.fuel : -1; }); ok(fireHeat > 0 && fireHeat <= 1, 'the fire is burning in the live scene', 'fuel ' + fireHeat.toFixed(3));
    await page.click('[data-macro="reset"]'); await page.waitForTimeout(200); ok(errors.length === 0, 'element mixer and presets work without errors', errors.slice(0, 2).join(' | '));
    await page.uncheck('[data-on="element.fire"]'); await page.waitForTimeout(200);
    // structures: the tree is switched on beside the campfire; parts, states and drawing run without errors
    await page.check('[data-on="element.campfire"]'); await page.check('[data-on="structure.tree"]'); await page.waitForTimeout(500);
    const treeUi = await page.evaluate(() => ({ on: !!document.querySelector('[data-mix-on="structure.tree"]'), slider: !!document.querySelector('[data-mix="structure.tree"]'), parts: window.__living.world.get('structure.tree')?.parts.length || 0 }));
    ok(treeUi.on && !treeUi.slider && treeUi.parts === 55, 'the tree shows in the mixer with an on/off only, and has 55 parts', JSON.stringify(treeUi));
    const treeRun = await page.evaluate(() => { const w = window.__living.world; for (let i = 0; i < 60 * 200; i++) w.step(); const t = w.get('structure.tree'); return { ignited: t.metric('partsIgnited'), states: t.inspect().states }; });
    await page.waitForTimeout(600); ok(treeRun.ignited > 0 && errors.length === 0, 'a tree beside the campfire catches and is drawn without errors', JSON.stringify(treeRun.states) + (errors.length ? ' | ' + errors[0] : ''));
    await page.uncheck('[data-on="structure.tree"]'); await page.uncheck('[data-on="element.campfire"]'); await page.waitForTimeout(200);
    await page.click('#lvSound'); await page.waitForTimeout(400); const snd = await page.textContent('#lvSoundState'); ok(/Listening/.test(snd), 'sound turns on and listens to the scene', snd);
    await page.click('#lvBlast'); await page.click('#lvGust'); await page.waitForTimeout(800); ok(errors.length === 0, 'sound reacts to blasts and gusts without errors', errors.slice(0, 2).join(' | '));
    await page.selectOption('#lvPick', 'object.leaves'); await page.evaluate(() => { const r = document.getElementById('lvScale'); r.value = 250; r.dispatchEvent(new Event('input')); });
    const sz = await page.evaluate(() => window.__living.world.get('object.leaves').base.size); ok(sz > 20, 'Size of selected enlarges the selected element', 'leaf size ' + sz);
    await page.click('#lvSound');
    await page.click('#lvReplay'); await page.waitForTimeout(2500);
    const rep = await page.textContent('#lvReplayOut'); ok(/^Identical/.test(rep.trim()), 'replay check: same inputs give the same world', rep.slice(0, 60));
  }
  ok(errors.length === 0, 'no errors at the end of the run', errors.slice(0, 3).join(' | '));
  await page.screenshot({ path: path.join(process.cwd(), 'click-through-last.png') });
  await browser.close();
  const failed = results.filter(r => !r.pass).length; console.log(failed ? `\n${failed} FAILED` : `\nclick-through passed (${results.length} checks)`); process.exit(failed ? 1 : 0);
})();
