// Live Scene page: every element on screen is a behaviour script run by the shared runtime.
import { World, runScriptTests, W, H, GROUND, GW, GH, DT, CELL, clamp, RUNTIME_VERSION } from '../runtime/ScriptRuntime.js';
import { validateScript, TYPES, SENSES, DERIVED } from '../scripts/standard.js';
import { LIBRARY } from '../scripts/library.js';
import { createSoundscape, LAYERS } from './soundscape.js';

const root = document.getElementById('page-living');
if (root) {
  const css = document.createElement('style');
  css.textContent = `
  .lv-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(300px,.95fr);gap:12px}@media(max-width:1020px){.lv-grid{grid-template-columns:1fr}}
  .lv-canvas{width:100%;display:block;border-radius:10px;background:#08131b;touch-action:none;cursor:crosshair}
  .lv-probe{font:11px ui-monospace,monospace;color:#91a8b3;margin-top:6px;min-height:15px}
  .lv-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.lv-ctl{display:grid;gap:8px;margin-top:6px}
  .lv-tag{display:inline-block;font:10px ui-monospace,monospace;padding:1px 6px;border-radius:8px;border:1px solid #2b4653;color:#91a8b3;margin-right:3px}
  .lv-tag.assumed{color:#f3c969;border-color:#6b5a2a}.lv-tag.artistic{color:#c9a8f3;border-color:#54406b}.lv-tag.source{color:#7ee0a8;border-color:#2a6b49}.lv-tag.calculated{color:#8fc7ff;border-color:#2a4f6b}
  .lv-tag.ok{color:#7ee0a8;border-color:#2a6b49}.lv-tag.bad{color:#ff9a9a;border-color:#6b2a2a}
  .lv-table{width:100%;border-collapse:collapse;font-size:11px}.lv-table td{padding:4px 5px;border-bottom:1px solid #223845;vertical-align:top}
  .lv-bar{height:6px;border-radius:3px;background:#1a2c37;margin-top:3px;overflow:hidden}.lv-bar i{display:block;height:100%;background:linear-gradient(90deg,#4aa6b8,#9be0c4)}
  .lv-log{font:10.5px/1.5 ui-monospace,monospace;max-height:190px;overflow:auto;background:#08131b;border:1px solid #2b424e;border-radius:9px;padding:8px;white-space:pre-wrap}
  .lv-h{font-size:11px;letter-spacing:.08em;color:#7fc9d8;text-transform:uppercase;margin:12px 0 4px}
  .lv-script{display:grid;grid-template-columns:auto 1fr auto;gap:6px;align-items:center;padding:6px 4px;border-bottom:1px solid #223845;font-size:12px}
  .lv-script button{padding:3px 8px;font-size:11px}.lv-script.sel{background:#14303b;border-radius:6px}
  .lv-res{font:10.5px/1.45 ui-monospace,monospace;margin-top:4px}
  .lv-strip{display:grid;grid-template-columns:1fr auto;gap:6px 10px;align-items:center;padding:8px 10px;border:1px solid #2e4b57;border-radius:10px;background:#132530}.lv-strip input[type=range]{grid-column:1/3;width:100%}
  .lv-clock{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:2px 0 10px}.lv-time{font:600 28px/1 ui-monospace,monospace;color:#e6f0f3;letter-spacing:.04em}
  `; document.head.appendChild(css);

  root.innerHTML = `
  <div class="pagehead"><div><div class="eyebrow">07 / Live scene</div><h2>Live Scene</h2>
  <div class="sub">Every element here runs from its own behaviour script. Switch scripts on or off, test them, import your own, and draw paths for creatures to follow.</div></div>
  <div class="row"><button class="btn" id="lvPause">Pause</button><button class="btn" id="lvReset">Reset</button></div></div>
  <div class="lv-grid">
   <div class="panel"><h3>Live scene</h3>
    <canvas id="lvCanvas" class="lv-canvas" width="${W}" height="${H}"></canvas>
    <div class="lv-probe" id="lvProbe"></div>
    <div class="lv-row">
      <button class="btn primary" id="lvGust">Gust now</button><button class="btn" id="lvBlast">Blast now</button><button class="btn" id="lvDir">Wind → right</button>
      <button class="btn" id="lvArrows">Wind arrows: off</button><button class="btn" id="lvSpeed">Speed ×1</button><button class="btn" id="lvReplay">Replay check</button>
    </div>
    <div class="lv-row lv-modes"><span class="tiny" style="color:var(--muted)">Click on the scene to</span>
      <button class="btn selected" id="lvModeSelect">Select</button><button class="btn" id="lvModePath">Draw path</button><button class="btn" id="lvModeBlast">Blast where I click</button>
      <label class="tiny" style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="lvLoop" checked> Loop path</label><button class="btn" id="lvClearPath">Clear path</button><label class="control-range" style="min-width:230px;flex:1"><span>Size of selected <output id="lvScaleO">100%</output></span><input id="lvScale" type="range" min="50" max="300" value="100"></label>
    </div>
    <div class="lv-probe" id="lvModeHint"></div>
    <div class="notice" id="lvReplayOut" style="margin-top:8px"></div>
    <div class="lv-h" style="display:flex;justify-content:space-between;align-items:center">Reaction log <span style="display:flex;gap:6px"><button class="btn" id="lvCopyLog">Copy log</button><button class="btn" id="lvExportLog">Export CSV</button></span></div><div class="lv-log" id="lvLog"></div><div class="lv-probe" id="lvLogInfo"></div>
   </div>
   <div>
    <div class="panel"><h3>Scripts in this world</h3>
      <div id="lvScripts"></div>
      <div class="lv-row"><label class="btn" style="cursor:pointer">Import script (.json)<input id="lvImport" type="file" accept=".json,application/json" style="display:none"></label><button class="btn" id="lvTestAll">Run all tests</button></div>
      <div class="lv-res" id="lvImportOut"></div>
    </div>
    <div class="panel" style="margin-top:12px"><h3>World conditions</h3>
      <div class="lv-clock"><div><div class="lv-time" id="lvTime">12:00</div><div class="tiny" id="lvPhase" style="color:var(--muted)">Midday</div></div><button class="btn primary" id="lvClockToggle">Start day–night cycle</button></div>
      <div class="lv-ctl">
      <label class="control-range"><span>Time of day <output id="lvHourO">12:00</output></span><input id="lvHour" type="range" min="0" max="1439" value="720"></label>
      <label class="control-range"><span>Time-lapse speed <output id="lvDayO"></output></span><input id="lvDay" type="range" min="0" max="100" value="45"></label>
      <label class="tiny" style="display:flex;align-items:center;gap:8px;color:var(--muted)"><input type="checkbox" id="lvTempFollows" checked> Temperature follows the time of day (warmest mid-afternoon)</label>
      <label class="control-range"><span>Wind (0 to 10 m/s) <output id="lvWindO"></output></span><input id="lvWind" type="range" min="0" max="100" value="15"></label>
      <label class="control-range"><span>Gustiness <output id="lvGustO"></output></span><input id="lvGustAmt" type="range" min="0" max="100" value="40"></label>
      <label class="control-range"><span>Temperature <output id="lvTempO"></output></span><input id="lvTemp" type="range" min="0" max="35" value="14"></label>
      <label class="control-range"><span>Air moisture (T − dew point) <output id="lvSpreadO"></output></span><input id="lvSpread" type="range" min="5" max="120" value="60"></label>
      <label class="control-range"><span>Sunlight <output id="lvSunO"></output></span><input id="lvSun" type="range" min="0" max="100" value="35"></label>
      <div class="tiny" id="lvDerived" style="color:#91a8b3"></div>
    </div></div>
    <div class="panel" style="margin-top:12px"><h3>Sound</h3>
      <div class="lv-row" style="margin-top:0"><button class="btn primary" id="lvSound">Turn sound on</button><span class="tiny" id="lvSoundState" style="color:var(--muted)">Sound is generated live from the scene.</span></div>
      <div class="lv-ctl" style="margin-top:10px"><label class="control-range"><span>Master volume <output id="lvVolO_master">70%</output></span><input type="range" min="0" max="100" value="70" data-vol="master"></label>
      ${LAYERS.map(([k, l]) => `<label class="control-range"><span>${l} <output id="lvVolO_${k}"></output></span><input type="range" min="0" max="100" data-vol="${k}"></label>`).join('')}</div>
    </div>
    <div class="panel" style="margin-top:12px"><h3>Element mixer</h3>
      <div class="tiny" style="color:var(--muted);margin-bottom:8px">Fade each element up or down and mute it. The presets set the weather for the whole scene.</div>
      <div class="lv-row" id="lvMacros"><button class="btn" data-macro="dry">Dry</button><button class="btn" data-macro="damp">Damp</button><button class="btn" data-macro="windy">Windy</button><button class="btn" data-macro="calm">Calm</button><button class="btn" data-macro="reset">Reset faders</button></div>
      <div class="lv-ctl" id="lvMixer" style="margin-top:10px"></div>
    </div>
    <div class="panel" style="margin-top:12px"><h3>Script inspector</h3>
      <select id="lvPick" class="btn" style="width:100%"></select>
      <div id="lvScript"></div>
    </div>
   </div>
  </div>`;

  const $ = id => document.getElementById(id);
  const cv = $('lvCanvas'), ctx = cv.getContext('2d');
  let scripts = LIBRARY.map(s => JSON.parse(JSON.stringify(s)));   // the working set (library + imports)
  const enabled = new Map(scripts.map(s => [s.id, s.defaultOn !== false]));
  const mixes = new Map();
  const sizes = new Map();
  const testResults = new Map();
  let world, paused = false, speed = 1, arrows = false, probe = null, acc = 0, last = 0, pick = null;
  const off = document.createElement('canvas'); off.width = GW; off.height = GH; const octx = off.getContext('2d'), oimg = octx.createImageData(GW, GH);

  function build() {
    const ctl = world ? JSON.parse(JSON.stringify(world.ctl)) : null;
    world = new World({ seed: 7 }); if (ctl) Object.assign(world.ctl, ctl);
    for (const s of scripts) { try { world.add(s, { enabled: enabled.get(s.id) !== false }); } catch (e) { /* invalid scripts are listed with their errors, not run */ } }
    world.instances.forEach(applyScale); if (typeof sound !== 'undefined') sound.reset(world); readControls(); world.instances.forEach(i => { i.mix = mixes.get(i.script.id) ?? 1; i.flameScale = sizes.get(i.script.id) ?? 1; }); readClock(); renderScripts(); renderPicker(); clockUI(); renderMixer();
  }
  // ---- conditions ----
  const bind = (id, out, fmt, set) => { const el = $(id), o = $(out); const f = () => { if (world) set(+el.value); o.textContent = fmt(+el.value); }; el.oninput = f; return f; };
  const binders = [bind('lvWind', 'lvWindO', v => (v / 10).toFixed(1) + ' m/s', v => world.ctl.wind = v / 100), bind('lvGustAmt', 'lvGustO', v => v + '%', v => world.ctl.gust = v / 100),
    bind('lvTemp', 'lvTempO', v => v + ' °C', v => world.ctl.temp = v), bind('lvSpread', 'lvSpreadO', v => (v / 10).toFixed(1) + ' °C', v => world.ctl.spread = v / 10), bind('lvSun', 'lvSunO', v => v + '%', v => world.ctl.sun = v / 100)];
  const readControls = () => binders.forEach(f => f());
  // ---- size of the selected element (kept across Reset) ----
  const scales = new Map();
  function applyScale(inst) { const k = scales.get(inst.script.id) || 1; inst.scale = k; if (inst.base.size !== undefined) { inst._size ??= inst.base.size; inst.base.size = inst._size * k; } if (inst.base.personalSpace !== undefined) { inst._ps ??= inst.base.personalSpace; inst.base.personalSpace = inst._ps * k; } }
  $('lvScale').oninput = () => { const v = +$('lvScale').value; $('lvScaleO').textContent = v + '%'; if (!pick) return; const sid = pick.split('#')[0]; scales.set(sid, v / 100); const inst = world.get(sid); if (inst) applyScale(inst); };
  function syncScale() { const sid = pick ? pick.split('#')[0] : null, v = Math.round((scales.get(sid) || 1) * 100); if (document.activeElement !== $('lvScale')) { $('lvScale').value = v; $('lvScaleO').textContent = v + '%'; } }
  // ---- sound ----
  const sound = createSoundscape();
  document.querySelectorAll('[data-vol]').forEach(el => { const k = el.dataset.vol; el.value = Math.round(sound.vol[k] * 100); $('lvVolO_' + k).textContent = el.value + '%'; el.oninput = () => { sound.setVolume(k, el.value / 100); $('lvVolO_' + k).textContent = el.value + '%'; }; });
  $('lvSound').onclick = () => { if (sound.running) { sound.stop(); $('lvSound').textContent = 'Turn sound on'; $('lvSoundState').textContent = 'Sound is off.'; } else { try { sound.start(); sound.reset(world); $('lvSound').textContent = 'Turn sound off'; $('lvSoundState').textContent = 'Listening to the scene.'; } catch (e) { $('lvSoundState').textContent = 'This browser blocked audio: ' + e.message; } } };
  // ---- element mixer ----
  function renderMixer() {
    const box = $('lvMixer'); if (!box) return;
    const rows = world.instances.filter(i => ['force', 'particles', 'fire', 'volume', 'structure'].includes(i.script.type));
    box.innerHTML = rows.length ? rows.map(i => { const id = i.script.id, v = Math.round((i.mix ?? 1) * 100); return `<div class="lv-strip"><div><b>${i.script.name}</b> <span class="lv-tag">${i.script.type}</span></div><label class="tiny" style="display:flex;gap:6px;align-items:center;color:var(--muted)"><input type="checkbox" data-mix-on="${id}" ${i.enabled ? 'checked' : ''}> on</label>${i.script.type === 'structure' ? '' : `<input type="range" min="0" max="150" value="${v}" data-mix="${id}"><output class="tiny" style="grid-column:1/3;color:var(--cyan)">${v}%</output>`}${i.script.type === 'fire' ? `<label class="tiny" style="grid-column:1/3;color:var(--muted)">Flame size <span data-fsize-out="${id}" style="color:var(--cyan)">${Math.round((i.flameScale ?? 1) * 100)}%</span></label><input type="range" min="50" max="250" value="${Math.round((i.flameScale ?? 1) * 100)}" data-fsize="${id}">` : ''}</div>`; }).join('') : '<div class="tiny" style="color:var(--muted)">No elements are running. Switch one on in Scripts in this world.</div>';
    box.querySelectorAll('[data-fsize]').forEach(r => r.oninput = () => { const inst = world.get(r.dataset.fsize); if (inst) inst.flameScale = r.value / 100; sizes.set(r.dataset.fsize, r.value / 100); box.querySelector(`[data-fsize-out="${r.dataset.fsize}"]`).textContent = r.value + '%'; });
    box.querySelectorAll('[data-mix]').forEach(r => r.oninput = () => { const inst = world.get(r.dataset.mix); if (inst) inst.mix = r.value / 100; mixes.set(r.dataset.mix, r.value / 100); r.nextElementSibling.textContent = r.value + '%'; });
    box.querySelectorAll('[data-mix-on]').forEach(c => c.onchange = () => { const inst = world.get(c.dataset.mixOn); if (inst) inst.enabled = c.checked; enabled.set(c.dataset.mixOn, c.checked); renderScripts(); });
  }
  const MACROS = { dry: { lvSpread: 120, lvSun: 45, lvWind: 10, lvGustAmt: 10, lvTemp: 20 }, damp: { lvSpread: 20, lvSun: 10, lvWind: 15, lvGustAmt: 20, lvTemp: 10 }, windy: { lvWind: 80, lvGustAmt: 70 }, calm: { lvWind: 5, lvGustAmt: 0 } };
  document.querySelectorAll('[data-macro]').forEach(b => b.onclick = () => {
    const m = b.dataset.macro;
    if (m === 'reset') { mixes.clear(); sizes.clear(); world.instances.forEach(i => { i.mix = 1; i.flameScale = 1; }); renderMixer(); return; }
    for (const [id, v] of Object.entries(MACROS[m])) { const el = $(id); if (!el) continue; if (id === 'lvSun' && world.ctl.clock.on) continue; el.value = v; el.dispatchEvent(new Event('input')); }
    renderMixer();
  });
  // ---- day–night cycle ----
  const daySecs = v => Math.round(10 * Math.pow(360, v / 100));
  const fmtDur = s => s < 60 ? s + ' s' : s < 3600 ? (s / 60).toFixed(s < 600 ? 1 : 0).replace('.0', '') + ' min' : '1 hour';
  const phaseOf = h => h < 5 ? 'Night' : h < 6.5 ? 'Dawn' : h < 11 ? 'Morning' : h < 13.5 ? 'Midday' : h < 17 ? 'Afternoon' : h < 19 ? 'Dusk' : h < 21.5 ? 'Evening' : 'Night';
  function clockUI() { const c = world.ctl.clock; $('lvTime').textContent = world.timeLabel(); $('lvPhase').textContent = phaseOf(c.hour) + (c.on ? ' · running' : ''); $('lvHourO').textContent = world.timeLabel(); if (document.activeElement !== $('lvHour')) $('lvHour').value = Math.round(c.hour * 60);
    $('lvClockToggle').textContent = c.on ? 'Pause day–night cycle' : 'Start day–night cycle';
    if (c.on || clockSet) { $('lvSun').value = Math.round(world.ctl.sun * 100); $('lvSunO').textContent = Math.round(world.ctl.sun * 100) + '%'; if (c.swing > 0) $('lvTempO').textContent = world.ctl.temp.toFixed(1) + ' °C'; }
    $('lvSun').disabled = c.on; }
  let clockSet = false;
  const readClock = () => { const c = world.ctl.clock; c.dayLength = daySecs(+$('lvDay').value); $('lvDayO').textContent = `1 day = ${fmtDur(c.dayLength)} · 1 hour = ${fmtDur(Math.max(1, Math.round(c.dayLength / 24)))}`; c.swing = $('lvTempFollows').checked ? 6 : 0; c.mean = +$('lvTemp').value; };
  $('lvDay').oninput = readClock; $('lvTempFollows').onchange = () => { readClock(); if (!world.ctl.clock.swing) { world.ctl.temp = +$('lvTemp').value; } else world.applyClock(); clockUI(); };
  $('lvHour').oninput = () => { world.ctl.clock.hour = +$('lvHour').value / 60; clockSet = true; readClock(); world.applyClock(); clockUI(); };
  $('lvClockToggle').onclick = () => { const c = world.ctl.clock; readClock(); c.on = !c.on; if (c.on) { clockSet = true; world.applyClock(); } clockUI(); };
  $('lvTemp').addEventListener('input', () => { if (world) { world.ctl.clock.mean = +$('lvTemp').value; if (world.ctl.clock.on || clockSet) world.applyClock(); } });
  $('lvSun').addEventListener('input', () => { clockSet = false; });
  $('lvPause').onclick = () => { paused = !paused; $('lvPause').textContent = paused ? 'Resume' : 'Pause'; };
  $('lvReset').onclick = () => build();
  $('lvGust').onclick = () => world.gust();
  $('lvBlast').onclick = () => world.blast(500, GROUND - 30);
  $('lvDir').onclick = () => { world.ctl.dir *= -1; $('lvDir').textContent = world.ctl.dir > 0 ? 'Wind → right' : 'Wind ← left'; };
  $('lvArrows').onclick = () => { arrows = !arrows; $('lvArrows').textContent = 'Wind arrows: ' + (arrows ? 'on' : 'off'); };
  $('lvSpeed').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? .5 : 1; $('lvSpeed').textContent = 'Speed ×' + speed; };
  $('lvReplay').onclick = () => {
    const run = () => { const w = new World({ seed: 7 }); Object.assign(w.ctl, JSON.parse(JSON.stringify(world.ctl))); for (const s of scripts) { try { w.add(s, { enabled: enabled.get(s.id) !== false }); } catch { } } for (let i = 0; i < 900; i++) { if (i === 240) w.blast(); if (i === 420) w.gust(); w.step(); } return w.hash(); };
    const t0 = performance.now(), a = run(), b = run(), ms = Math.round(performance.now() - t0);
    $('lvReplayOut').textContent = (a === b ? 'Identical: ' : 'Different: ') + a + ' vs ' + b + ` (${ms} ms)`;
  };
  const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  let mode = 'select', drawing = null;
  const modeBtns = { select: 'lvModeSelect', path: 'lvModePath', blast: 'lvModeBlast' };
  const setMode = m => { mode = m; for (const [k, id] of Object.entries(modeBtns)) $(id).classList.toggle('selected', k === m); cv.style.cursor = m === 'path' ? 'crosshair' : m === 'blast' ? 'cell' : 'pointer'; updateHint(); };
  for (const [k, id] of Object.entries(modeBtns)) $(id).onclick = () => setMode(k);
  function targetName() { if (!pick) return null; const t = world.pathTarget(pick); return t ? (t.name || t.script.name) : null; }
  function updateHint() { const n = targetName();
    $('lvModeHint').textContent = mode === 'select' ? (pick ? 'Selected. Click empty space or press Esc to deselect.' : 'Click a creature or a smoke source to select it.') : mode === 'blast' ? 'Blast mode is on: click anywhere in the scene to set off a blast there.' : n ? `Drag on the scene to draw a path for ${n}. It follows the path but still reacts to danger.` : 'Select a creature or smoke source first (Select mode or the inspector list), then draw its path.'; }
  function hitTest(x, y) { let best = null, bd = 34; for (const inst of world.instances) { if (!inst.enabled) continue;
      if (inst.individuals) for (const i of inst.individuals) { const d = Math.hypot(i.x - x, i.y - y); if (d < bd) { bd = d; best = inst.individuals.length > 1 ? i.id : inst.script.id; } }
      else if (inst.script.type === 'particles') { const src = inst.src || inst.world.tag(inst.script.setup.at) || {}; const d = Math.hypot((src.x ?? -999) - x, (src.y ?? -999) - y); if (d < bd) { bd = d; best = inst.script.id; } } }
    return best; }
  cv.addEventListener('pointerdown', e => { const [x, y] = pt(e);
    if (mode === 'blast') { world.blast(x, Math.min(y, GROUND - 10)); $('lvModeHint').textContent = `Blast at (${x | 0}, ${y | 0}). Click again for another.`; return; }
    if (mode === 'select') { pick = hitTest(x, y) || null; renderPicker(); renderScripts(); inspect(); updateHint(); return; }   // empty space clears the selection
    if (mode === 'path') { if (!targetName()) { updateHint(); return; } drawing = [[x, y]]; try { cv.setPointerCapture(e.pointerId); } catch { } } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.classList.contains('hidden')) { drawing = null; pick = null; renderPicker(); renderScripts(); inspect(); updateHint(); } });
  cv.addEventListener('pointermove', e => { if (!drawing) return; const [x, y] = pt(e), l = drawing.at(-1); if (Math.hypot(x - l[0], y - l[1]) > 12) drawing.push([x, Math.min(y, GROUND - 4)]); });
  const endDraw = () => { if (!drawing) return; if (drawing.length >= 2) world.setPath(pick, drawing, { loop: $('lvLoop').checked }); drawing = null; updateHint(); };
  cv.addEventListener('pointerup', endDraw); cv.addEventListener('pointercancel', endDraw);
  $('lvLoop').onchange = () => { const t = pick && world.pathTarget(pick); if (t && t.path) { t.path.loop = $('lvLoop').checked; if (t.path.loop) t.path.done = false; } };
  $('lvClearPath').onclick = () => { if (pick) world.clearPath(pick); };
  const logRows = () => world.log.map(l => [l.t, l.who, l.msg]);
  $('lvExportLog').onclick = () => { const csv = 'time_s,who,reaction\n' + logRows().map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'reaction-log.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  $('lvCopyLog').onclick = async () => { const txt = logRows().map(r => r.join('\t')).join('\n'); try { await navigator.clipboard.writeText(txt); $('lvLogInfo').textContent = `Copied ${world.log.length} entries.`; } catch { $('lvLogInfo').textContent = 'Copying is blocked here; use Export CSV in the downloaded file.'; } };
  setTimeout(() => setMode('select'), 0);
  cv.addEventListener('pointermove', e => { probe = pt(e); }); cv.addEventListener('pointerleave', () => { probe = null; });

  // ---- scripts panel ----
  const typeIcon = {};
  function renderScripts() {
    $('lvScripts').innerHTML = scripts.map(s => {
      const v = validateScript(s), tr = testResults.get(s.id);
      const tests = tr ? (tr.valid ? `<span class="lv-tag ${tr.failed ? 'bad' : 'ok'}">tests ${tr.passed}/${tr.passed + tr.failed}</span>` : '') : '';
      return `<div class="lv-script ${pick && pick.startsWith(s.id) ? 'sel' : ''}"><input type="checkbox" data-on="${s.id}" ${enabled.get(s.id) !== false ? 'checked' : ''} ${v.valid ? '' : 'disabled'} title="run this script">
        <div><b>${s.name}</b> <span class="lv-tag">${s.type}</span><span class="lv-tag">${s.status}</span><span class="lv-tag ${v.valid ? 'ok' : 'bad'}">${v.valid ? 'valid' : 'invalid'}</span>${tests}
        ${v.valid ? '' : `<div class="lv-res" style="color:#ff9a9a">${v.errors.slice(0, 3).join('<br>')}</div>`}</div>
        <div style="display:flex;gap:4px"><button class="btn" data-test="${s.id}" ${v.valid ? '' : 'disabled'}>Test</button><button class="btn" data-export="${s.id}">Export</button><button class="btn" data-inspect="${s.id}">Inspect</button></div></div>`;
    }).join('');
    $('lvScripts').querySelectorAll('[data-on]').forEach(cb => cb.onchange = () => { enabled.set(cb.dataset.on, cb.checked); const inst = world.get(cb.dataset.on); if (inst) inst.enabled = cb.checked; if (!cb.checked && inst) { if (inst.p) inst.p.length = 0; if (inst.g) inst.g.fill(0); } });
    $('lvScripts').querySelectorAll('[data-test]').forEach(b => b.onclick = () => { runTests(b.dataset.test); pick = b.dataset.test; lastInspect = 0; renderPicker(); inspect(); });
    $('lvScripts').querySelectorAll('[data-export]').forEach(b => b.onclick = () => { const s = scripts.find(x => x.id === b.dataset.export); const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = s.id + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
    $('lvScripts').querySelectorAll('[data-inspect]').forEach(b => b.onclick = () => { pick = b.dataset.inspect; renderPicker(); renderScripts(); inspect(); });
  }
  function runTests(id) { const s = scripts.find(x => x.id === id); const r = runScriptTests(s, { library: scripts }); testResults.set(id, r); world.addLog('tests', `${s.name}: ${r.passed}/${r.passed + r.failed} passed`); renderScripts(); return r; }
  $('lvTestAll').onclick = () => { let p = 0, f = 0; for (const s of scripts) if (validateScript(s).valid) { const r = runTests(s.id); p += r.passed; f += r.failed; } $('lvImportOut').textContent = `All tests: ${p} passed, ${f} failed.`; };
  $('lvImport').onchange = async e => {
    const file = e.target.files && e.target.files[0]; if (!file) return; let s;
    try { s = JSON.parse(await file.text()); } catch { $('lvImportOut').innerHTML = '<span style="color:#ff9a9a">That file is not valid JSON.</span>'; return; }
    const v = validateScript(s);
    if (!v.valid) { $('lvImportOut').innerHTML = `<span style="color:#ff9a9a">Not imported — ${v.errors.length} problem(s):<br>${v.errors.join('<br>')}</span>`; return; }
    const i = scripts.findIndex(x => x.id === s.id); if (i >= 0) scripts[i] = s; else scripts.push(s); enabled.set(s.id, true);
    $('lvImportOut').innerHTML = `<span style="color:#7ee0a8">Imported "${s.name}" (${s.type}).</span>${v.warnings.length ? '<br>' + v.warnings.join('<br>') : ''}`; pick = s.id; build(); e.target.value = '';
  };

  // ---- inspector ----
  let lastOpts = '';
  function renderPicker() {
    const opts = [];
    for (const s of scripts) { opts.push([s.id, `${s.name} (script)`]); const inst = world && world.get(s.id); if (inst && inst.individuals && inst.individuals.length > 1) inst.individuals.forEach(i => opts.push([i.id, '    ' + i.name])); }
    opts.unshift(['', 'Nothing selected']); if (pick && !opts.some(o => o[0] === pick)) pick = null;
    const html = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    if (html !== lastOpts) { $('lvPick').innerHTML = html; lastOpts = html; }   // don't rebuild while the list is open
    if ($('lvPick').value !== (pick || '')) $('lvPick').value = pick || '';
  }
  $('lvPick').onchange = e => { pick = e.target.value || null; renderScripts(); inspect(); updateHint && updateHint(); };
  const tag = l => `<span class="lv-tag ${l === 'source-derived' ? 'source' : l}">${l}</span>`;
  let lastInspect = 0;
  function inspect() {
    if (!pick) { $('lvScript').innerHTML = '<div class="tiny" style="color:var(--muted);margin-top:8px">Nothing selected. Click an element in the scene or choose one above.</div>'; return; } const sid = pick.split('#')[0], s = scripts.find(x => x.id === sid); if (!s) return;
    const inst = world.get(sid), def = TYPES[s.type]; let h = '';
    h += `<div class="lv-h">${s.name} · ${s.type} · rev ${s.revision} · ${s.status}</div><div class="tiny" style="color:#91a8b3">${s.description || ''}</div>`;
    h += `<div class="tiny" style="margin-top:4px">engine: ${def.meaning}</div><div class="tiny">senses: ${s.senses.join(', ')} · writes: ${s.writes.join(', ') || 'nothing'}</div>`;
    h += '<div class="lv-h">Tendencies</div><table class="lv-table">' + Object.entries(def.tendencies).map(([k, d]) => { const t = (s.tendencies || {})[k]; return `<tr><td><b>${k}</b><br>${t ? tag(t.label) : '<span class="lv-tag">default</span>'}</td><td>${t ? t.value : d.default}${d.unit ? ' ' + d.unit : ''}</td><td style="color:#91a8b3">${(t && t.note) || d.meaning}</td></tr>`; }).join('') + '</table>';
    if (s.type === 'structure') h += '<div class="lv-h">Materials (value · label)</div><table class="lv-table">' + Object.entries(s.materials).map(([mn, m]) => `<tr><td colspan="3"><b>${mn}</b></td></tr>` + Object.entries(m).map(([k, p]) => `<tr><td>${k}</td><td>${p.value}${p.unit ? ' ' + p.unit : ''}</td><td>${tag(p.label)}</td></tr>`).join('')).join('') + '</table><div class="lv-h">Parts</div>' + s.parts.map(p => `<div class="tiny">${p.count} × <b>${p.id}</b> (${p.kind}, ${p.material})${p.attachedTo ? ' on ' + p.attachedTo : ''}</div>`).join('') + '<div class="lv-h">States</div><div class="tiny">' + Object.keys(s.states).join(' → ') + '</div>';
    if ((s.reactions || []).length) h += '<div class="lv-h">Reactions</div>' + s.reactions.map(r => `<div class="tiny">when <b>${r.when.sense}</b> ${r.when.above !== undefined ? '> ' + r.when.above : '< ' + r.when.below} → ${r.change.tendency} ${r.change.times !== undefined ? '× ' + r.change.times : '+ ' + r.change.plus} ${tag(r.label)} <span style="color:#91a8b3">${r.note || ''}</span></div>`).join('');
    if (s.type === 'creature' && s.states) h += '<div class="lv-h">States</div><div class="tiny">' + Object.keys(s.states).join(', ') + '</div>' + (s.transitions || []).map(t => `<div class="tiny">${t.from} → ${t.to} ${tag(t.label)}${t.note ? ' <span style="color:#91a8b3">' + t.note + '</span>' : ''}</div>`).join('');
    if (s.type === 'creature') h += '<div class="lv-h">Behaviours (score = base + terms)</div>' + s.behaviours.map(b => `<div class="tiny"><b>${b.label}</b> = ${b.base} ${(b.terms || []).map(t => `${t.weight >= 0 ? '+' : '−'} ${Math.abs(t.weight)}×${t.invert ? '(1−' : ''}${(t.inputs || [t.input]).join('×')}${t.invert ? ')' : ''}${t.above !== undefined ? ' above ' + t.above : ''}`).join(' ')} → ${b.move.mode}${b.move.target ? ' ' + b.move.target : ''}</div>`).join('');
    const tr = testResults.get(sid);
    h += '<div class="lv-h">Built-in tests</div>' + (s.tests || []).map((t, i) => { const r = tr && tr.results && tr.results[i]; return `<div class="tiny"><span class="lv-tag ${r ? (r.pass ? 'ok' : 'bad') : ''}">${r ? (r.pass ? 'pass' : 'fail') : 'not run'}</span> ${t.name}${r ? ` <span style="color:#91a8b3">(${r.value} ${r.op} ${r.against}${r.compared ? ', comparison run' : ''})</span>` : ''}</div>`; }).join('') + '';
    if (inst) {
      const live = inst.inspect ? inst.inspect() : {}; h += `<div class="lv-h">Live</div><div class="tiny" style="color:#91a8b3">${Object.entries(live).map(([k, v]) => `${k} ${v}`).join(' · ')}${inst.enabled ? '' : ' · switched off'}${inst.codeError ? ' · ' + inst.codeError : ''}</div>`;
      const ind = inst.individuals && (inst.individuals.find(i => i.id === pick) || inst.individuals[0]);
      if (ind && ind.last) {
        const sn = ind.last.snapshot, p = ind.traits;
        h += `<div class="tiny" style="margin-top:4px"><b>${ind.name}</b>${ind.fsm ? ` is <b>${ind.fsm.state}</b> and` : ''} chose <b>${ind.last.execution.behaviour.label}</b> · caution ${p.caution} · reactivity ${p.reactivity} · curiosity ${p.curiosity} · sensitisation +${ind.sens.toFixed(3)}</div>`;
        h += '<div style="margin-top:6px">' + ind.last.decision.ranked.map(r => `<div class="tiny" style="display:flex;justify-content:space-between"><span>${r.label || r.id}</span><span>${r.score.toFixed(2)}</span></div><div class="lv-bar"><i style="width:${clamp(r.score) * 100}%"></i></div>`).join('') + '</div>';
        h += '<div class="lv-h">What it senses (0–1)</div><div class="tiny" style="color:#91a8b3">' + Object.entries(sn).filter(([, v]) => typeof v === 'number').map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' · ') + '</div>';
        h += '<div class="lv-h">Decision history (recorded, not learned)</div><div class="lv-log" style="max-height:110px">' + ind.history.slice(-8).map(x => `t=${x.t}s ${x.label} — ${x.why}`).join('\n') + '</div>';
      }
    }
    $('lvScript').innerHTML = h;
  }

  // ---- drawing ----
  const lerp = (a, b, t) => a + (b - a) * t;
  const hexRGB = h => { const n = parseInt((h || '#888888').slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  function drawScene() {
    const c = world.ctl, sun = c.sun, dusk = 1 - sun, T = world.tags;
    const g = ctx.createLinearGradient(0, 0, 0, GROUND); g.addColorStop(0, `rgb(${lerp(12, 84, sun) | 0},${lerp(18, 140, sun) | 0},${lerp(36, 190, sun) | 0})`); g.addColorStop(1, `rgb(${lerp(28, 170, sun) | 0},${lerp(36, 196, sun) | 0},${lerp(60, 205, sun) | 0})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    { const hr = world.ctl.clock.hour, night = Math.max(0, 1 - sun * 6); if (night > 0) { ctx.fillStyle = `rgba(235,240,255,${.75 * night})`; for (let k = 0; k < 90; k++) { const sx = (k * 137.5) % W, sy = (k * 61.7) % (GROUND - 80); ctx.globalAlpha = (.35 + ((k * 7) % 10) / 15) * night; ctx.fillRect(sx, sy, 1.6, 1.6); } ctx.globalAlpha = 1;
        const mh = (hr + 12) % 24, me = Math.sin(Math.PI * (mh - 6) / 12); if (me > 0) { const mx = W * (mh - 6) / 12, my = GROUND - me * 380; ctx.fillStyle = `rgba(240,240,225,${.85 * night})`; ctx.beginPath(); ctx.arc(mx, my, 13, 0, 6.3); ctx.fill(); ctx.fillStyle = `rgba(18,26,48,${.9 * night})`; ctx.beginPath(); ctx.arc(mx + 5, my - 3, 11, 0, 6.3); ctx.fill(); } }
      const se = Math.sin(Math.PI * (hr - 6) / 12); if (se > -.05 && (world.ctl.clock.on || clockSet)) { const sx = W * (hr - 6) / 12, sy = GROUND - Math.max(0, se) * 400 + 10; const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, 60); sg.addColorStop(0, `rgba(255,${Math.round(lerp(150, 240, Math.max(0, se)))},${Math.round(lerp(90, 200, Math.max(0, se)))},.95)`); sg.addColorStop(.25, 'rgba(255,220,160,.35)'); sg.addColorStop(1, 'rgba(255,220,160,0)'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 60, 0, 6.3); ctx.fill(); } }
    ctx.fillStyle = `rgb(${lerp(26, 70, sun) | 0},${lerp(36, 96, sun) | 0},${lerp(34, 62, sun) | 0})`; ctx.fillRect(0, GROUND, W, H - GROUND);
    if (T.pond) { ctx.fillStyle = `rgb(${lerp(14, 52, sun) | 0},${lerp(40, 112, sun) | 0},${lerp(70, 150, sun) | 0})`; ctx.fillRect(T.pond.x0, GROUND, T.pond.x1 - T.pond.x0, 60); }
    for (const o of world.obstacles) { ctx.fillStyle = '#56636a'; ctx.beginPath(); ctx.moveTo(o.x, GROUND); ctx.lineTo(o.x + 8, GROUND - o.h); ctx.lineTo(o.x + o.w - 12, GROUND - o.h + 8); ctx.lineTo(o.x + o.w, GROUND); ctx.fill(); }
    if (T.shelter) { const S = T.shelter, x0 = S.x - S.w / 2; ctx.fillStyle = '#10181c'; ctx.beginPath(); ctx.moveTo(x0, GROUND); ctx.lineTo(x0 + 14, GROUND - S.h); ctx.lineTo(x0 + S.w - 14, GROUND - S.h); ctx.lineTo(x0 + S.w, GROUND); ctx.fill(); ctx.strokeStyle = '#3a4d55'; ctx.stroke(); }
    if (T.warm) { ctx.fillStyle = `rgba(214,150,96,${.25 + .55 * sun})`; ctx.beginPath(); ctx.ellipse(T.warm.x, GROUND - 3, T.warm.w / 2, 11, 0, 0, 6.3); ctx.fill(); }
    if (T.lantern) { const L = T.lantern, lg = ctx.createRadialGradient(L.x, L.y, 2, L.x, L.y, 90); lg.addColorStop(0, `rgba(255,224,150,${.35 + .55 * dusk})`); lg.addColorStop(1, 'rgba(255,224,150,0)'); ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(L.x, L.y, 90, 0, 6.3); ctx.fill(); ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(L.x, L.y, 5, 0, 6.3); ctx.fill(); }
    if (T.smokeSource) { ctx.fillStyle = '#d6a05c'; ctx.beginPath(); ctx.arc(T.smokeSource.x, GROUND - 2, 4, 0, 6.3); ctx.fill(); }
    ctx.fillStyle = 'rgba(230,240,243,.55)'; ctx.font = '10px system-ui'; ctx.textAlign = 'center';
    for (const [n, t] of Object.entries(T)) if (!/Top|Shade/.test(n)) ctx.fillText(n.replace(/([A-Z])/g, ' $1').toLowerCase(), t.x, n === 'lantern' ? t.y - 14 : GROUND + 14);
    // instances, drawn by their look hint (rendering is separate from behaviour)
    for (const inst of world.instances) { if (!inst.enabled) continue; const look = inst.script.look || {}, col = hexRGB(look.colour);
      if (inst.script.type === 'volume') drawVolume(inst, col);
      else if (inst.script.type === 'particles') for (const p of inst.p) { const a = clamp(1 - p.age / inst.base.life) * .22, r = p.size + p.age * inst.base.growth; const sg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); sg.addColorStop(0, `rgba(${lerp(col[0] * .8, 150, p.th) | 0},${lerp(col[1] * .8, 125, p.th) | 0},${lerp(col[2] * .8, 100, p.th) | 0},${a * 1.6})`); sg.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.3); ctx.fill(); }
      else if (inst.script.type === 'object') for (const o of inst.bodies) {
        if (!o.fsm) { if (!o.burnt) drawBody(o, inst.base.size, o.burn > 0 ? [224, 118, 58] : col, look.draw); continue; }
        const st = o.fsm.state;   // bodies with states: drawn by state (artistic looks; the simulation is unaffected)
        if (st === 'ash') { ctx.fillStyle = 'rgba(120,120,120,.55)'; ctx.beginPath(); ctx.ellipse(o.x, o.y, inst.base.size * .45, inst.base.size * .2, 0, 0, 6.3); ctx.fill(); continue; }
        drawBody(o, inst.base.size, st === 'wet' ? [90, 74, 42] : st === 'smouldering' ? [150, 60, 30] : st === 'flaming' ? [255, 150, 60] : col, look.draw);
        if (st === 'flaming' || st === 'smouldering') { const fl = st === 'flaming', r = inst.base.size * (fl ? 2.2 : 1.4), g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r); g.addColorStop(0, fl ? 'rgba(255,200,90,.85)' : 'rgba(210,80,30,.55)'); g.addColorStop(1, 'rgba(255,120,30,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, o.y - (fl ? r * .3 : 0), r, 0, 6.3); ctx.fill(); }
      }
      else if (inst.script.type === 'fire') drawFire(inst);
      else if (inst.script.type === 'structure') drawStructure(inst);
      else if (inst.script.type === 'creature') for (const ind of inst.individuals) look.draw === 'gecko' ? drawGecko(ind, col, inst.scale || 1) : look.draw === 'moth' ? drawMoth(ind, col, inst.scale || 1) : drawDot(ind, col, inst.scale || 1);
    }
    const drawPath = (P, sel) => { if (!P || P.points.length < 2) return; ctx.save(); ctx.strokeStyle = sel ? 'rgba(125,211,252,.9)' : 'rgba(125,211,252,.4)'; ctx.lineWidth = sel ? 2.2 : 1.4; ctx.setLineDash([7, 6]); ctx.beginPath(); P.points.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); if (P.loop) ctx.closePath(); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = ctx.strokeStyle; const nx = P.points[P.i]; if (nx) { ctx.beginPath(); ctx.arc(nx[0], nx[1], 4, 0, 6.3); ctx.fill(); } ctx.restore(); };
    for (const inst of world.instances) { if (inst.individuals) for (const i of inst.individuals) drawPath(i.path, pick && (pick === i.id || (pick === inst.script.id && inst.individuals[0] === i))); else drawPath(inst.path, pick === inst.script.id); }
    if (drawing) { ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.beginPath(); drawing.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.restore(); }
    { const t = pick && world.pathTarget(pick); if (t) { const p = t.individuals ? null : (t.src || null); const x = t.x ?? p?.x, y = t.y ?? p?.y; if (x !== undefined) { ctx.save(); ctx.strokeStyle = 'rgba(125,211,252,.95)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, y, 22, 0, 6.3); ctx.stroke(); ctx.restore(); } } }
    for (const b of world.blasts) { const age = world.t - b.t0; ctx.strokeStyle = `rgba(255,236,190,${Math.exp(-age / 1.2) * .7})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, 320 * age, 0, 6.3); ctx.stroke(); }
    if (arrows) { ctx.strokeStyle = 'rgba(160,220,235,.55)'; ctx.fillStyle = 'rgba(160,220,235,.55)'; ctx.lineWidth = 1.2; for (let y = 60; y < GROUND; y += 70) for (let x = 40; x < W; x += 80) { const [u, v] = world.wind(x, y), m = Math.hypot(u, v); if (m < 4) continue; const k = Math.min(30, m * .25) / m; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + u * k, y + v * k); ctx.stroke(); ctx.beginPath(); ctx.arc(x + u * k, y + v * k, 2.2, 0, 6.3); ctx.fill(); } }
  }
  // structures: parts drawn by state (the look hints are artistic; they never change the simulation). Wind sway is a render offset.
  function drawStructure(inst) {
    const S = inst.script.states, t = world.t, P = inst.parts;
    const sway = p => Math.sin(t * 2.2 + p.n * 1.7) * 7 * p.sway;
    const colourOf = (p) => { const st = p.state, look = (S[st] && S[st].look) || {}; if (st === 'intact') return p.kind === 'leafCluster' ? '#4a7a3a' : '#6b4a2a'; return look.colour || '#6b4a2a'; };
    ctx.save(); ctx.lineCap = 'round';
    for (const p of P) { if (p.state === 'ash') continue; const q = p.parent >= 0 ? P[p.parent] : null; if (!q || q.state === 'ash') continue; ctx.strokeStyle = colourOf(p === q ? q : (p.kind === 'leafCluster' ? q : p)); ctx.globalAlpha = .9; ctx.lineWidth = p.kind === 'branch' ? 5 : p.kind === 'twig' ? 2 : 1.5; ctx.beginPath(); ctx.moveTo(q.x + sway(q), q.y); ctx.lineTo(p.x + sway(p), p.y); ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (const p of P) {
      const x = p.x + sway(p), y = p.y;
      if (p.state === 'ash') { ctx.fillStyle = 'rgba(110,110,110,.25)'; ctx.beginPath(); ctx.arc(x, y, p.r * .5, 0, 6.3); ctx.fill(); continue; }
      ctx.fillStyle = colourOf(p);
      if (p.kind === 'trunk') ctx.fillRect(x - 7, y - p.r, 14, p.r * 2); else if (p.kind === 'leafCluster') { ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.3); ctx.fill(); } else { ctx.beginPath(); ctx.arc(x, y, p.kind === 'branch' ? 4 : 2.5, 0, 6.3); ctx.fill(); }
      if (p.state === 'smouldering' || p.state === 'flaming') {
        const flame = p.state === 'flaming', g = ctx.createRadialGradient(x, y, 0, x, y, p.r * (flame ? 2.4 : 1.6));
        g.addColorStop(0, flame ? 'rgba(255,200,90,.9)' : 'rgba(210,80,30,.6)'); g.addColorStop(1, 'rgba(255,120,30,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - (flame ? p.r * .4 : 0), p.r * (flame ? 2.4 : 1.6), 0, 6.3); ctx.fill();
      }
    }
    for (const e of inst.embers) { ctx.fillStyle = `rgba(255,${120 + 100 * e.th | 0},50,${.2 + .7 * e.th})`; ctx.beginPath(); ctx.arc(e.x, e.y, 1.8, 0, 6.3); ctx.fill(); }
    ctx.restore();
  }
  function drawFire(inst) {
    // RENDER ONLY: the flame-size control scales the drawing about the fire's source. It never changes the physics.
    const fsc = inst.flameScale || 1, fx = inst.src.x, fy = inst.src.y;
    for (const q0 of inst.p) {
      const q = { ...q0, x: fx + (q0.x - fx) * fsc, y: fy + (q0.y - fy) * fsc, size: q0.size * fsc };
      const t = clamp(q.th);
      if (q.kind === 'flame') {
        const r = q.size * (2.1 + (1 - t) * .7), al = clamp(1 - q.age / q.life) * (.6 + .35 * t);
        ctx.fillStyle = `rgba(255,236,180,${al * .8})`; ctx.beginPath(); ctx.arc(q.x, q.y, r * .42, 0, 6.3); ctx.fill();
        const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r * 2.4); g.addColorStop(0, `rgba(255,${lerp(150, 250, t) | 0},${lerp(60, 210, t) | 0},${al})`); g.addColorStop(.45, `rgba(255,${lerp(80, 150, t) | 0},20,${al * .55})`); g.addColorStop(1, 'rgba(255,70,10,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, r * 2.4, 0, 6.3); ctx.fill();
      } else {
        ctx.fillStyle = `rgba(255,${lerp(90, 200, t) | 0},${lerp(30, 90, t) | 0},${t * .9})`; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (.6 + t * .4), 0, 6.3); ctx.fill();
      }
    }
    if (inst.heatNow > .02) { const g = ctx.createRadialGradient(inst.src.x, inst.src.y, 2, inst.src.x, inst.src.y, 70); g.addColorStop(0, `rgba(255,170,80,${.35 * inst.heatNow})`); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(inst.src.x, inst.src.y, 70, 0, 6.3); ctx.fill(); }
  }
  function drawVolume(inst, col) { const d = oimg.data, G = inst.g; for (let k = 0; k < GW * GH; k++) { d[k * 4] = col[0]; d[k * 4 + 1] = col[1]; d[k * 4 + 2] = col[2]; d[k * 4 + 3] = Math.min(.72, G[k] * .8) * 255; } octx.putImageData(oimg, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(off, 0, 0, GW * CELL, GH * CELL); }
  function drawBody(o, size, col, draw) { ctx.save(); ctx.translate(o.x, o.y - size * .3); ctx.rotate(o.ang); ctx.fillStyle = `rgb(${col.join(',')})`;
    if (draw === 'leaf') { ctx.beginPath(); ctx.ellipse(0, 0, size * .9, size * .45, 0, 0, 6.3); ctx.fill(); ctx.strokeStyle = 'rgba(80,45,20,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-size * .9, 0); ctx.lineTo(size * .9, 0); ctx.stroke(); }
    else { ctx.fillRect(-size / 2, -size / 2, size, size); } ctx.restore(); }
  function drawGecko(g, col, sc = 1) {
    const dir = g.vx < -1 ? -1 : g.vx > 1 ? 1 : (g._dir || 1); g._dir = dir; ctx.save(); ctx.translate(g.x, g.y - 6 * (sc - 1)); ctx.scale(dir * sc, sc); const c = `rgb(${col.join(',')})`;
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, 23, 11, 0, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.arc(21, -4, 9, 0, 6.3); ctx.fill();
    ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-20, 2); ctx.quadraticCurveTo(-40, 12, -50, 0); ctx.stroke();
    ctx.lineWidth = 3; const s = Math.sin(world.t * 9) * (Math.abs(g.vx) > 1 ? 4 : 0); for (const lx of [-10, 12]) { ctx.beginPath(); ctx.moveTo(lx, 6); ctx.lineTo(lx + s, 14); ctx.stroke(); }
    ctx.fillStyle = '#101a1b'; ctx.beginPath(); ctx.arc(24, -7, 2.3, 0, 6.3); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#e6f0f3'; ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(g.name + ' · ' + (g.last?.execution.behaviour.label || ''), g.x, g.y - 26 * sc);
  }
  function drawMoth(m, col, sc = 1) { const flap = Math.sin(m.phase) * (m.behaviourId === 'brace' || m.behaviourId === 'roost' ? .25 : 1);
    ctx.save(); ctx.translate(m.x, m.y); ctx.scale(sc, sc); ctx.fillStyle = `rgba(${col.join(',')},.92)`; ctx.beginPath(); ctx.ellipse(-5, -2, 8, 4 + 4 * flap, -.5, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.ellipse(5, -2, 8, 4 + 4 * flap, .5, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#6b5f48'; ctx.beginPath(); ctx.ellipse(0, 1, 2, 5, 0, 0, 6.3); ctx.fill(); ctx.restore();
    ctx.fillStyle = 'rgba(230,240,243,.75)'; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.fillText((m.last?.execution.behaviour.label || '').toLowerCase(), m.x, m.y - 12 * sc); }
  function drawDot(d, col, sc = 1) { ctx.fillStyle = `rgb(${col.join(',')})`; ctx.beginPath(); ctx.arc(d.x, d.y, 6 * sc, 0, 6.3); ctx.fill(); ctx.fillStyle = 'rgba(230,240,243,.75)'; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.fillText((d.last?.execution.behaviour.label || '').toLowerCase(), d.x, d.y - 10); }

  // ---- loop ----
  let frame = 0;
  function loop(ts) {
    const page = !root.classList.contains('hidden'); const strip = document.getElementById('liveControls'); if (strip) strip.style.display = page ? 'none' : '';
    if (page && world) {
      const dt = Math.min(.1, (ts - (last || ts)) / 1000); acc += (paused ? 0 : dt) * speed; let n = 0;
      while (acc >= DT && n < 12) { world.step(); acc -= DT; n++; } if (n === 12) acc = 0;
      drawScene();
      if (probe) { const [x, y] = probe; const [u, v] = world.wind(x, y); const ch = [...world.channels.keys()].map(k => `${k} ${world.density(k, x, y).toFixed(2)}`).join(' · '); $('lvProbe').textContent = `probe (${x | 0}, ${y | 0}) · T ${world.temperature(x, y).toFixed(1)} °C · RH ${(world.relHumidity(x, y) * 100).toFixed(0)}% · wind ${Math.hypot(u, v).toFixed(0)} px/s · visibility ${world.visibility(x, y).toFixed(2)} · ${ch}`; }
      if (frame % 40 === 2) document.querySelectorAll('[data-mix-on]').forEach(c => { const i = world.get(c.dataset.mixOn); if (i) c.checked = i.enabled; });
      if (frame % 6 === 0 && sound.running) sound.update(world, .1);
      if (frame++ % 10 === 0) {
        $('lvLogInfo').textContent = `${world.log.length} reactions recorded this session (cleared on Reset).`; $('lvLog').textContent = world.log.slice(-14).map(l => `${String(l.t).padStart(5)}s  ${String(l.who).padEnd(8)} ${l.msg}`).join('\n');
        clockUI(); const c = world.ctl; $('lvDerived').textContent = `Dew point ${(c.temp - c.spread).toFixed(1)} °C · ground-level air ${world.temperature(300, GROUND - 6).toFixed(1)} °C · humidity there ${(world.relHumidity(300, GROUND - 6) * 100).toFixed(0)}% (fog forms above 100%)`;
        if (frame % 20 === 1) { const keep = pick; renderPicker(); pick = keep; inspect(); } syncScale();
      }
    }
    last = ts; requestAnimationFrame(loop);
  }
  build(); requestAnimationFrame(loop);
  function addScript(s) { const v = validateScript(s); if (!v.valid) return v; const i = scripts.findIndex(x => x.id === s.id); if (i >= 0) scripts[i] = s; else scripts.push(s); enabled.set(s.id, true); pick = s.id; build(); world.addLog('designer', `added ${s.name}`); return v; }
  window.__living = { get world() { return world; }, get scripts() { return scripts; }, runTests, validateScript, addScript };
}
