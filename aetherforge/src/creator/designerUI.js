// Entity Designer UI on the Entity Creator page: category → type → variant, granular personality / behaviour
// controls that change with the kind of entity, and two outputs (Library profile, Live Scene behaviour script).
import { CATALOGUE, PRESETS, CONTROLS, kindOf, defaultsFor, buildScript, describe } from './designer.js';
import { validateScript } from '../scripts/standard.js';

const $ = id => document.getElementById(id);
const panel = $('page-creator')?.querySelector('.panel');
if (panel && $('creatorName')) {
  const css = document.createElement('style');
  css.textContent = `.dz-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}@media(max-width:800px){.dz-row{grid-template-columns:1fr}}
  .dz-group{margin-top:14px}.dz-group h4{margin:0 0 8px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#7fc9d8;font-weight:600}
  .dz-sliders{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media(max-width:700px){.dz-sliders{grid-template-columns:1fr}}
  .dz-presets{display:flex;flex-wrap:wrap;gap:6px}.dz-presets .btn{min-height:32px;padding:5px 12px;font-size:12px}
  .dz-out{margin-top:12px}.dz-beh{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.dz-beh span{font-size:11px;padding:3px 9px;border:1px solid #2e4b57;border-radius:999px;color:#bdeef7;background:#16303b}
  .dz-json{max-height:260px;overflow:auto;font:11px/1.45 ui-monospace,monospace;background:#08131b;border:1px solid #2b424e;border-radius:9px;padding:10px;white-space:pre}`;
  document.head.appendChild(css);

  // hide the old fixed sliders and the raw template picker; the designer drives them
  for (const id of ['newCuriosity', 'newCaution', 'newComfort', 'newEnergy']) { const f = $(id)?.closest('.field'); if (f) f.style.display = 'none'; }
  [...panel.querySelectorAll('h3')].filter(h => h.textContent.trim() === 'Tendencies').forEach(h => h.style.display = 'none');
  const tplWrap = $('creatorTemplate')?.parentElement; if (tplWrap) tplWrap.style.display = 'none';

  const typeBox = document.createElement('div');
  typeBox.innerHTML = `<div id="dzEditBar" style="display:none;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;margin-bottom:10px;border:1px solid #3f7480;border-radius:10px;background:#16313c"><span class="tiny">Editing <b id="dzEditName"></b>. Every option below is saved back to this entity.</span><span class="tgroup"><button class="btn primary" id="dzSaveEdit">Save changes</button><button class="btn" id="dzStopEdit">Stop editing</button></span></div><h3>Entity type</h3><div class="dz-row">
    <div class="field"><label>Category<select id="dzCat"></select></label></div>
    <div class="field"><label>Type<select id="dzType"></select></label></div>
    <div class="field"><label>Variant<select id="dzVar"></select></label></div></div>`;
  panel.querySelector('h3').before(typeBox);
  const ctlBox = document.createElement('div'); ctlBox.id = 'dzControls';
  const tools = $('createEntity').closest('.tools'); tools.before(ctlBox);
  const scriptBtn = document.createElement('button'); scriptBtn.className = 'btn'; scriptBtn.id = 'dzToScene'; scriptBtn.textContent = 'Add to Live Scene as a script';
  $('createEntity').after(scriptBtn); $('createEntity').textContent = 'Create Library profile';
  const out = document.createElement('div'); out.className = 'tiny dz-out'; out.id = 'dzOut'; tools.after(out);

  const right = $('page-creator').querySelectorAll('.panel')[1];
  const sbox = document.createElement('div'); sbox.innerHTML = `<h3 style="margin-top:16px">Behaviour script</h3><div class="tiny" id="dzValid"></div><div class="dz-beh" id="dzBeh"></div>
    <details style="margin-top:10px"><summary class="tiny" style="cursor:pointer">Show script (JSON)</summary><pre class="dz-json" id="dzJson"></pre></details>`;
  right.appendChild(sbox);

  const state = { category: 'animal', type: 'reptile', variant: 'gecko' };
  const fill = (sel, obj, val) => { sel.innerHTML = Object.entries(obj).map(([k, o]) => `<option value="${k}">${o.label}</option>`).join(''); sel.value = val in obj ? val : Object.keys(obj)[0]; return sel.value; };
  const pct = v => Math.round(v * 100) + '%';

  function renderControls() {
    const kind = kindOf(state.category); const groups = CONTROLS[kind] || [];
    let h = '';
    if (kind === 'living') {
      h += `<div class="dz-group"><h4>Personality preset</h4><div class="dz-presets">${Object.entries(PRESETS).map(([k, p]) => `<button class="btn" data-preset="${k}">${p.label}</button>`).join('')}</div></div>`;
      h += `<div class="dz-group"><h4>Rhythm and group</h4><div class="dz-row">
        <div class="field"><label>Active<select id="dzCycle"><option value="diurnal">By day</option><option value="nocturnal">At night</option><option value="crepuscular">Dawn and dusk</option><option value="any">Any time</option></select></label></div>
        <div class="field"><label>Lives<select id="dzSocial"><option value="solitary">Alone</option><option value="pair">In a pair</option><option value="group">In a group</option><option value="swarm">In a swarm</option></select></label></div>
        <div class="field"><label>Moves<select id="dzLoco"><option value="ground">On the ground</option><option value="air">In the air</option></select></label></div></div></div>`;
    }
    for (const [title, items] of groups) h += `<div class="dz-group"><h4>${title}</h4><div class="dz-sliders">${items.map(([k, label]) => `<label class="control-range"><span>${label} <output id="dzO_${k}">${pct(state[k] ?? .5)}</output></span><input type="range" min="0" max="100" data-k="${k}" value="${Math.round((state[k] ?? .5) * 100)}"></label>`).join('')}</div></div>`;
    ctlBox.innerHTML = h;
    ctlBox.querySelectorAll('input[data-k]').forEach(i => i.oninput = () => { state[i.dataset.k] = i.value / 100; $('dzO_' + i.dataset.k).textContent = i.value + '%'; update(); });
    ctlBox.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { const p = PRESETS[b.dataset.preset]; for (const k in p) if (k !== 'label') state[k] = p[k]; ctlBox.querySelectorAll('[data-preset]').forEach(x => x.classList.toggle('selected', x === b)); renderControls(); update(); });
    for (const [id, key] of [['dzCycle', 'cycle'], ['dzSocial', 'social'], ['dzLoco', 'locomotion']]) { const el = $(id); if (el) { el.value = state[key]; el.onchange = () => { state[key] = el.value; update(); }; } }
  }
  function applyDefaults() {
    Object.assign(state, defaultsFor(state.category, state.type, state.variant));
    const v = CATALOGUE[state.category].types[state.type].variants[state.variant];
    $('creatorName').value = v.label; $('creatorColour').value = state.colour; $('creatorSize').value = state.size;
    document.querySelectorAll('#creatorFeatures input').forEach(i => i.checked = state.features.includes(i.dataset.feature));
    $('creatorTemplate').value = kindOf(state.category) === 'living' ? 'gecko' : 'smoke';
    renderControls(); syncLegacy(); refreshPreview(true);
  }
  function syncLegacy() { // keep the Library profile fields in step with the designer
    const set = (id, v) => { const el = $(id); if (el) { el.value = Math.round(v * 100); el.dispatchEvent(new Event('input')); } };
    if (kindOf(state.category) === 'living') { set('newCuriosity', state.curiosity ?? .6); set('newCaution', state.caution ?? .5); set('newComfort', state.warmth ?? .5); set('newEnergy', state.energy ?? .7); }
  }
  function current() {
    const f = [...document.querySelectorAll('#creatorFeatures input:checked')].map(i => i.dataset.feature);
    return { ...state, name: $('creatorName').value.trim() || CATALOGUE[state.category].types[state.type].variants[state.variant].label, colour: $('creatorColour').value, colourName: $('creatorColourName')?.textContent || '', size: $('creatorSize').value, features: f };
  }
  // ---- editing an existing Library entity: every option is restored and can be changed ----
  let editingId = null;
  const snapshot = () => { const d = current(); d.description = $('creatorDescription').value; d.tier = $('creatorTier').value; return d; };
  function setEditing(id) {
    editingId = id; const bar = $('dzEditBar'); if (bar) bar.style.display = id ? 'flex' : 'none';
    if (id) { const e = (window.__studioLib?.entities || []).find(x => x.id === id); $('dzEditName').textContent = e ? e.name : ''; }
    $('createEntity').textContent = id ? 'Save as new profile' : 'Create Library profile';
  }
  function loadFrom(d) {
    const cat = d.category || 'animal', type = d.type || 'reptile', variant = d.variant || 'gecko';
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, defaultsFor(cat, type, variant), JSON.parse(JSON.stringify(d)));
    state.category = fill($('dzCat'), CATALOGUE, cat); state.type = fill($('dzType'), CATALOGUE[cat].types, type); state.variant = fill($('dzVar'), CATALOGUE[cat].types[state.type].variants, variant);
    $('creatorName').value = d.name || ''; $('creatorColour').value = d.colour || '#a8c879'; $('creatorSize').value = d.size || 'small';
    document.querySelectorAll('#creatorFeatures input').forEach(i => i.checked = (d.features || []).includes(i.dataset.feature));
    $('creatorDescription').value = d.description || ''; if ($('creatorTier') && d.tier) $('creatorTier').value = d.tier;
    if ($('descState')) $('descState').textContent = 'Loaded from the saved entity. Change anything, then save.';
    renderControls(); syncLegacy(); refreshPreview(false);
  }
  window.__designerEdit = id => {
    const e = (window.__studioLib?.entities || []).find(x => x.id === id); if (!e) return;
    setEditing(id);
    if (e.designer) loadFrom(e.designer);
    else { const cat = e.template === 'smoke' ? 'element' : 'animal', type = cat === 'element' ? 'smoke' : 'reptile', variant = cat === 'element' ? 'campfire' : 'gecko'; loadFrom({ ...defaultsFor(cat, type, variant), category: cat, type, variant, name: e.name, colour: e.color || '#a8c879', size: 'small', features: [], tier: e.tier || 2 }); }
    document.querySelector('.nav button[data-page="creator"]').click();
  };
  $('dzSaveEdit').onclick = () => { if (!editingId) return; if (window.__studioLib.update(editingId, snapshot())) setEditing(null); };
  $('dzStopEdit').onclick = () => setEditing(null);
  $('createEntity').addEventListener('click', () => setTimeout(() => { if (editingId) setEditing(null); }, 0));
  const editTop = $('editEntityTop'); if (editTop) editTop.onclick = () => { const id = window.__studioLib?.activeId; if (id) window.__designerEdit(id); };
  window.__designer = Object.assign(window.__designer || {}, { snapshot });
  let lastScript = null;
  function refreshPreview(forceDesc) {
    const d = current(); const v = CATALOGUE[d.category].types[d.type].variants[d.variant];
    const desc = describe({ ...d, kind: kindOf(d.category), variantLabel: v.label });
    if (forceDesc || $('descState')?.textContent.startsWith('Generated') || !$('creatorDescription').value) { $('creatorDescription').value = desc; if ($('descState')) $('descState').textContent = 'Generated from the choices above. You can edit it.'; }
    $('previewTitle').textContent = `${CATALOGUE[d.category].label} · ${CATALOGUE[d.category].types[d.type].label} · ${v.label}`;
    $('previewDescription').textContent = $('creatorDescription').value;
    lastScript = buildScript(d); lastScript.description = $('creatorDescription').value; lastScript.appearance.description = $('creatorDescription').value;
    const val = validateScript(lastScript);
    $('dzValid').innerHTML = val.valid ? `<span class="lv-tag ok">valid</span> ${lastScript.type} · ${lastScript.id}${lastScript.setup.count ? ' · ' + lastScript.setup.count + ' individual' + (lastScript.setup.count > 1 ? 's' : '') : ''}` : `<span class="lv-tag bad">invalid</span> ${val.errors[0]}`;
    $('dzBeh').innerHTML = lastScript.behaviours ? lastScript.behaviours.map(b => `<span>${b.label.toLowerCase()}</span>`).join('') : Object.entries(lastScript.tendencies).slice(0, 6).map(([k, t]) => `<span>${k} ${t.value}</span>`).join('');
    $('dzJson').textContent = JSON.stringify(lastScript, null, 2);
  }
  window.__designerDescribe = () => { const d = current(); const v = CATALOGUE[d.category].types[d.type].variants[d.variant]; return describe({ ...d, kind: kindOf(d.category), variantLabel: v.label }); };
  let tmr = null; function update() { clearTimeout(tmr); tmr = setTimeout(() => { syncLegacy(); refreshPreview(false); }, 60); }

  $('dzCat').onchange = () => { state.category = $('dzCat').value; state.type = fill($('dzType'), CATALOGUE[state.category].types, ''); state.variant = fill($('dzVar'), CATALOGUE[state.category].types[state.type].variants, ''); applyDefaults(); };
  $('dzType').onchange = () => { state.type = $('dzType').value; state.variant = fill($('dzVar'), CATALOGUE[state.category].types[state.type].variants, ''); applyDefaults(); };
  $('dzVar').onchange = () => { state.variant = $('dzVar').value; applyDefaults(); };
  ['creatorColour', 'creatorSize', 'creatorName'].forEach(id => $(id).addEventListener('input', update)); $('creatorSize').addEventListener('change', update);
  document.querySelectorAll('#creatorFeatures input').forEach(i => i.addEventListener('change', update));
  $('creatorDescription').addEventListener('input', () => { if (lastScript) { lastScript.description = $('creatorDescription').value; } $('previewDescription').textContent = $('creatorDescription').value; });
  $('generateDescription').addEventListener('click', () => setTimeout(() => refreshPreview(true), 0));

  scriptBtn.onclick = () => {
    refreshPreview(false); const s = JSON.parse(JSON.stringify(lastScript));
    if (!window.__living || !window.__living.addScript) { $('dzOut').textContent = 'The Live Scene is not available.'; return; }
    const r = window.__living.addScript(s);
    $('dzOut').innerHTML = r.valid ? `<span class="lv-tag ok">added</span> “${s.name}” is now running in the Live Scene. <a href="#" id="dzGo">Open Live Scene</a>` : `<span class="lv-tag bad">not added</span> ${r.errors.join('; ')}`;
    const go = $('dzGo'); if (go) go.onclick = e => { e.preventDefault(); document.querySelector('.nav button[data-page="living"]').click(); };
  };

  state.category = fill($('dzCat'), CATALOGUE, 'animal'); state.type = fill($('dzType'), CATALOGUE.animal.types, 'reptile'); state.variant = fill($('dzVar'), CATALOGUE.animal.types.reptile.variants, 'gecko');
  setTimeout(applyDefaults, 0);
  window.__designer = { snapshot, get state() { return state; }, get script() { return lastScript; }, build: () => (refreshPreview(false), lastScript) };
}
