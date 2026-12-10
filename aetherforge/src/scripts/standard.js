// AetherForge Behaviour Script Standard v1 — the contract shared by the Script Lab, the runtime and Brain.
// One JSON document describes ANY force, element, object or creature: what it senses, its tendencies (each with evidence),
// how it reacts, what it writes back into the world, and the tests that prove it behaves as intended.

export const SCHEMA = 'aetherforge.script';
export const SCHEMA_VERSION = '1.0';
export const SCHEMA_VERSIONS = ['1.0', '1.1'];   // 1.1 adds the optional parts / states / reactions layer (type "structure"); every 1.0 script stays valid
export const LABELS = ['source-derived', 'calculated', 'assumed', 'artistic', 'sample'];   // 'sample' = a placeholder estimate, never real data; it cannot be promoted without a citation
export const STATUSES = ['draft', 'reviewed', 'approved'];

// Shared senses every host must provide (0..1 unless stated). Any density channel written by a script can also be sensed by name.
export const SENSES = {
  wind: 'wind speed, 0 calm … 1 very strong',
  windUp: 'vertical air movement, −1 down … +1 up',
  temperature: 'air temperature, 0 = 5 °C … 1 = 40 °C',
  humidity: 'relative humidity (1 = saturated, can exceed 1 when supersaturated)',
  visibility: 'how far one can see, 0 none … 1 clear',
  light: 'light level reaching the spot (sun × visibility)',
  disturbance: 'blasts, impacts, sudden gusts nearby',
  threat: 'per-creature danger estimate built from its threat weights',
  heat: 'heat from fire and warm surfaces, 0 none to 1 very hot',
  flameContact: 'flames touching the part, 0 none to 1 fully engulfed (structures)',
  emberLanding: 'glowing embers landing on the part, 0 none to 1 many (structures)',
  wetness: 'how wet the part is, 0 dry to 1 soaked (a channel written by rain or sprinklers; 0 when none)',
  ground: '1 when touching the ground, else 0',
  energy: 'creature energy store'
};
export const DERIVED = { risk: 'threat × individual reactivity', windLoad: 'wind × individual caution', cover: 'closeness to the shelter tag' };
export const TRAITS = ['caution', 'reactivity', 'curiosity'];
export const BUILTIN_CHANNELS = ['smoke', 'fog', 'mist'];
export const MOVES = ['toward', 'away', 'wander', 'hold', 'land', 'orbit'];
export const LOCOMOTION = ['ground', 'air'];

const T = (unit, min, max, def, meaning) => ({ unit, min, max, default: def, meaning });
// Each type has one engine; these are the only tendencies that engine reads. Ranges are the safe authoring range.
export const TYPES = {
  force: {
    meaning: 'shapes the wind field (ambient wind behaviour or a rising/sinking column)',
    setupModes: ['ambient', 'column'],
    tendencies: {
      shearExponent: T('', .05, .45, .2, 'how much faster wind is higher up (power-law profile)'),
      gustTime: T('s', .3, 10, 2.5, 'how long a gust lasts (correlation time)'),
      gustAmount: T('×', 0, 2, 1, 'multiplies the scene gustiness'),
      wakeLength: T('obstacle widths', 0, 8, 3, 'length of the sheltered patch behind obstacles'),
      wakeStrength: T('', 0, 1, .75, 'how much wind is removed in the sheltered patch'),
      liftOverObstacles: T('', 0, 1, .35, 'upward deflection as air passes over an obstacle'),
      columnSpeed: T('px/s', -200, 300, 90, 'column mode: vertical speed (negative sinks)'),
      columnRadius: T('px', 20, 300, 70, 'column mode: half-width of the column')
    }
  },
  particles: {
    meaning: 'many small parcels emitted from a source: smoke, steam, dust, sparks, rain, spray',
    tendencies: {
      emitRate: T('/s', 0, 200, 38, 'parcels emitted per second'),
      life: T('s', .5, 40, 16, 'how long a parcel lasts'),
      size: T('px', 1, 40, 8, 'starting size'),
      growth: T('px/s', 0, 10, 1.4, 'how fast a parcel spreads'),
      heat: T('', 0, 1, 1, 'starting heat (drives buoyancy)'),
      buoyancy: T('px/s² per unit heat', 0, 400, 110, 'how strongly heat lifts it'),
      heatDecay: T('s', .2, 60, 5, 'how fast it cools'),
      gravity: T('px/s²', 0, 1200, 0, 'downward pull (rain, sparks, debris)'),
      followWind: T('s', .05, 10, .9, 'time to catch up with the local wind'),
      turbulence: T('px/s', 0, 200, 35, 'random jitter'),
      bounce: T('', 0, 1, .2, 'bounce on the ground'),
      density: T('per parcel', 0, .5, .07, 'how much each parcel adds to its channel'),
      obscures: T('', 0, 1, .3, 'how much its channel blocks visibility')
    }
  },
  volume: {
    meaning: 'a field that forms and fades in place: fog, mist, haze, steam layers',
    setupModes: ['everywhere', 'near'],
    tendencies: {
      condense: T('1/s', 0, 5, .9, 'growth rate per unit supersaturation'),
      evaporate: T('1/s', 0, 5, .35, 'fade rate when the air is not saturated'),
      sunBurnOff: T('1/s', 0, 2, .16, 'fade rate per unit sunlight'),
      windMixing: T('1/s', 0, 20, 0, 'fade rate per unit of wind sense above windMixingFrom (wind mixes fog away)'),
      windMixingFrom: T('', 0, 1, 0, 'wind sense below which the wind does not mix it away'),
      settle: T('px/s', -40, 40, 5, 'sinks (positive) or lifts (negative)'),
      driftScale: T('', 0, 1, .25, 'how much the wind moves it'),
      moistureBonus: T('°C', 0, 8, 0, 'extra dew point near the source tag (water)'),
      obscures: T('', 0, 1, .9, 'how much it blocks visibility')
    }
  },
  object: {
    meaning: 'separate bodies pushed by forces: leaves, paper, debris, petals, ash flakes',
    tendencies: {
      size: T('px', 2, 60, 10, 'body size'),
      drag: T('1/s', 0, 10, 1.6, 'how quickly it takes up the wind'),
      gravity: T('px/s²', 0, 1200, 260, 'downward pull'),
      liftThreshold: T('px/s', 0, 400, 70, 'wind needed to lift it off the ground'),
      tumble: T('rad/s', 0, 30, 6, 'spin in moving air'),
      groundFriction: T('', 0, 1, .85, 'how quickly it stops sliding'),
      flutter: T('px/s', 0, 120, 24, 'side-to-side wobble while falling'),
      lift: T('1/s', 0, 10, 2.5, 'upward push from turbulent wind above the lift threshold, keeps light bodies aloft in gusts'),
      ignitionHeat: T('', 0, 1, .45, 'heat level at which a body starts to scorch'),
      burnTime: T('s', .2, 10, 1.2, 'how long a body must stay hot before it burns away')
    }
  },
  fire: {
    meaning: 'a burning source: uses its fuel, throws flames and embers, gives off heat and smoke, and can set light material alight',
    tendencies: {
      burnRate: T('1/s', 0, .5, .04, 'fraction of the fuel used per second'),
      massLossRate: T('kg/s', 0, .05, .003, 'mass of fuel burned per second (used when setup.fuelMass is given)'),
      flickerHz: T('Hz', .5, 20, 5, 'flicker rate of the flames (sample estimate until measured)'),
      flickerDepth: T('', 0, .5, .2, 'how much the flame height swings with the flicker'),
      heatIntensity: T('', 0, 1, .9, 'dimensionless 0 to 1 heat intensity at full strength (not kW)'),
      flameParcelRate: T('/s', 0, 200, 60, 'flame parcels emitted per second at full heat'),
      flameLaunchScale: T('px', 10, 200, 70, 'launch speed scale of flame parcels (not a height; the measured height is the flameHeight measurement)'),
      buoyancy: T('px/s2', 0, 400, 160, 'upward acceleration of the hot gas'),
      windLean: T('', 0, 1, .6, 'how far the wind bends the flames'),
      humidityDamp: T('', 0, 1, .7, 'how much damp air reduces the heat and the flame size'),
      emberRate: T('/s', 0, 30, 2.5, 'embers thrown per second at full heat'),
      emberLife: T('s', 1, 20, 5, 'how long an ember keeps glowing'),
      emberHeat: T('', 0, 1, .6, 'heat a fresh ember gives to what it touches'),
      smokeYield: T('', 0, 1, .35, 'how much smoke the fire gives off'),
      turbulence: T('px/s', 0, 120, 40, 'random sideways flicker of the flames'),
      heatRadius: T('px', 5, 120, 26, 'how far the fire heat reaches')
    }
  },
  creature: {
    meaning: 'a living thing that senses, decides with scored behaviours, and moves',
    tendencies: {
      speed: T('px/s', 5, 400, 55, 'normal travel speed'),
      windDrag: T('', 0, 1, 0, 'how much the wind carries its body regardless of decisions'),
      threatFromDisturbance: T('', 0, 2, 1, 'weight of blasts/impacts in its threat'),
      threatFromSmoke: T('', 0, 2, .5, 'weight of smoke density in its threat'),
      startleSensitisation: T('', 0, .3, .05, 'extra reactivity after each startle (decays)'),
      minimumDwell: T('s', 0, 3, .4, 'keeps a behaviour at least this long unless threat jumps'),
      decideEvery: T('s', .05, 2, .2, 'time between decisions'),
      personalSpace: T('px', 0, 200, 24, 'distance it keeps from every other creature (no overlapping or merging)')
    }
  }
  ,
  structure: { tendencies: {}, meaning: 'an entity made of parts with materials and states (fire spreads between parts)' }
};
// object 'airborne' = the most bodies in the air at the same time during the run
// Structure measures take arguments: partsInState:<part>:<state>, partsIgnited (parts that have ever smouldered or flamed), ignitedBefore:<partA>:<partB>, baseBeforeTop:<part> (1 if the lowest part of that kind ignited before the highest), baseIgnited:<part> (1 if the lowest part of that kind has ignited), swayRatio:<partA>:<partB>.
export const STRUCTURE_STATE_KEYS = ['writes', 'spawns', 'look', 'terminal', 'immobile'];   // immobile: objects only, the body no longer moves
export const STRUCTURE_PROPS = ['moistureContent', 'ignitionHeat', 'burnTime', 'ashTime', 'charRate', 'stiffness'];   // ashTime: seconds a charred part stays charred before it turns to ash (very large = it stays charred)
export const STRUCTURE_LIMIT = 200;
// A fire's own quantities, usable in its state conditions as self:<name>: heat release / peak, fraction of fuel burned, 1 once past the burn-curve peak, 1 inside the Heskestad range, fuel left.
export const FIRE_SELF = ['heatRatio', 'burnedFraction', 'pastPeak', 'inFlameRange', 'fuel'];
export const METRICS = {
  structure: ['partsInState', 'partsBurning', 'partsIgnited', 'ignitedBefore', 'baseBeforeTop', 'baseIgnited', 'swayRatio'],
  particles: ['meanHeight', 'meanX', 'count'], volume: ['total', 'lowFraction', 'nearFraction'], object: ['airborne', 'meanHeight', 'meanX', 'burnt', 'inState'],
  fire: ['fuel', 'flameHeight', 'embers', 'leanX', 'flameLengthM', 'flameRenderPx', 'flameTipPx', 'flameTipRatio', 'heatReleaseKW', 'massLossRateNow', 'heskestadValid', 'everInState', 'allStagesInOrder'],
  creature: ['everChose', 'chosenNow', 'finalDistanceTo', 'inState', 'everInState'], force: ['windAt', 'wakeRatio']
};
export const FORBIDDEN_IN_CODE = ['window', 'document', 'fetch', 'eval', 'Function', 'Math.random', 'Date', 'import', 'globalThis', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'indexedDB', 'WebSocket', 'require', 'process', 'setTimeout', 'setInterval'];

// ---------------- validator: plain-English errors ----------------
// States and transitions (standard 1.1), shared by structures (per part, with materials) and creatures (per individual, no materials).
function validateStateMachine(s, E, Wn, mats) {
  const states = s.states || {}, trs = Array.isArray(s.transitions) ? s.transitions : [], isStruct = s.type === 'structure';
  const stateNames = Object.keys(states);
  if (!stateNames.length) E(isStruct ? 'A structure needs "states".' : '"states" is empty.');
  stateNames.forEach(n => { const d = states[n] || {};
    for (const k of Object.keys(d)) if (!STRUCTURE_STATE_KEYS.includes(k)) E(`State "${n}": unknown field "${k}". Use: ${STRUCTURE_STATE_KEYS.join(', ')}.`);
    if ((s.type === 'creature' || s.type === 'fire') && (d.writes || d.spawns)) E(`State "${n}": ${s.type} states cannot write or spawn yet. Only "look" and "terminal".`);
    if (d.immobile !== undefined && s.type !== 'object') E(`State "${n}": "immobile" is only for objects.`);
    if (s.type === 'object' && d.spawns) E(`State "${n}": object states cannot spawn yet.`);
    for (const k of Object.keys(d.writes || {})) { if (!ident(k)) E(`State "${n}": writes "${k}" is not a valid channel name.`); else if (!(s.writes || []).includes(k)) E(`State "${n}" writes "${k}" but it is not in the script's "writes" list.`); if (!isNum(d.writes[k]) || d.writes[k] < 0 || d.writes[k] > 1) E(`State "${n}": writes "${k}" must be a number from 0 to 1.`); }
    if (d.spawns && d.spawns.embers) { const e = d.spawns.embers; if (!isNum(e.rate) || e.rate < 0 || e.rate > 20) E(`State "${n}": embers rate must be from 0 to 20 per second.`); if (!LABELS.includes(e.label)) E(`State "${n}": embers need an evidence "label".`); } });
  if (!(s.initialState in states)) E('"initialState" must name a defined state.');
  const sensesList = s.senses || [], condErrs = [];
  const senseAllowed = n => sensesList.includes(n) || (!isStruct && (n in DERIVED || n === 'threat' || n === 'disturbance')) || (s.type === 'fire' && /^self:/.test(n) && FIRE_SELF.includes(n.slice(5)));
  const checkCond = (c, where) => {
    if (!c || typeof c !== 'object') { condErrs.push(`${where}: a condition must be an object.`); return; }
    if (c.any || c.all) { const arr = c.any || c.all; if (!Array.isArray(arr) || !arr.length) condErrs.push(`${where}: "any"/"all" needs a list.`); else arr.forEach(x => checkCond(x, where)); return; }
    const objProp = k => s.type === 'object' && k in TYPES.object.tendencies;
    if (c.elapsedInState) { const e = c.elapsedInState; if ([isNum(e.atLeast), typeof e.atLeastMaterial === 'string', typeof e.atLeastProperty === 'string'].filter(Boolean).length !== 1) condErrs.push(`${where}: elapsedInState needs exactly one of "atLeast" (seconds), "atLeastMaterial" or "atLeastProperty".`);
      if (typeof e.atLeastProperty === 'string' && !objProp(e.atLeastProperty)) condErrs.push(`${where}: "atLeastProperty" must name one of the object's tendencies (objects only).`);
      if (typeof e.atLeastMaterial === 'string') { if (!mats) condErrs.push(`${where}: "atLeastMaterial" needs materials, which only structures have.`); else if (!STRUCTURE_PROPS.includes(e.atLeastMaterial)) condErrs.push(`${where}: "${e.atLeastMaterial}" is not a material property.`); else for (const [mn, m] of Object.entries(mats)) if (!(e.atLeastMaterial in (m || {}))) condErrs.push(`${where}: material "${mn}" does not define "${e.atLeastMaterial}".`); }
      return; }
    if (!c.sense || !senseAllowed(c.sense)) { condErrs.push(`${where}: "${c.sense}" is not in the script's senses list.`); return; }
    const lim = [isNum(c.above), isNum(c.below), typeof c.aboveMaterial === 'string', typeof c.belowMaterial === 'string', typeof c.aboveProperty === 'string', typeof c.belowProperty === 'string'].filter(Boolean).length;
    if (lim !== 1) condErrs.push(`${where}: give exactly one of above, below, aboveMaterial, belowMaterial, aboveProperty or belowProperty.`);
    for (const k of ['aboveProperty', 'belowProperty']) if (typeof c[k] === 'string' && !objProp(c[k])) condErrs.push(`${where}: "${k}" must name one of the object's tendencies (objects only).`);
    for (const k of ['aboveMaterial', 'belowMaterial']) if (typeof c[k] === 'string') { if (!mats) { condErrs.push(`${where}: "${k}" needs materials, which only structures have.`); continue; } if (!STRUCTURE_PROPS.includes(c[k])) condErrs.push(`${where}: "${c[k]}" is not a material property. Use: ${STRUCTURE_PROPS.join(', ')}.`); for (const [mn, m] of Object.entries(mats)) if (!(c[k] in (m || {}))) condErrs.push(`${where}: material "${mn}" does not define "${c[k]}".`); }
  };
  trs.forEach((t, i) => {
    const w = `Transition ${i + 1}`;
    if (!(t.from in states)) E(`${w}: "from" ${t.from} is not a defined state.`); if (!(t.to in states)) E(`${w}: "to" ${t.to} is not a defined state.`);
    if (!LABELS.includes(t.label)) E(`${w} needs an evidence "label".`);
    if (t.when && t.when.for !== undefined && !(isNum(t.when.for) && t.when.for >= 0)) E(`${w}: "when.for" must be seconds, 0 or more.`);
    checkCond(t.when, w);
  });
  condErrs.forEach(m => E(m));
  const seen = new Set([s.initialState]); let grew = true; while (grew) { grew = false; for (const t of trs) if (seen.has(t.from) && !seen.has(t.to) && t.to in states) { seen.add(t.to); grew = true; } }
  stateNames.forEach(n => { if (!seen.has(n)) E(`State "${n}" can never be reached from "${s.initialState}".`); });
  stateNames.forEach(n => { if (!states[n].terminal && !trs.some(t => t.from === n)) Wn(`State "${n}" has no way out and is not marked "terminal".`); });
}

const isNum = v => typeof v === 'number' && Number.isFinite(v);
const ident = s => typeof s === 'string' && /^[a-z][a-z0-9_-]*$/i.test(s);
export function validateScript(s, { channels = [] } = {}) {
  const errors = [], warnings = [];
  const E = m => errors.push(m), Wn = m => warnings.push(m);
  if (!s || typeof s !== 'object' || Array.isArray(s)) return { valid: false, errors: ['The script is not a JSON object.'], warnings };
  if (s.schema !== SCHEMA) E(`"schema" must be "${SCHEMA}".`);
  if (!SCHEMA_VERSIONS.includes(s.version)) E(`"version" must be one of: ${SCHEMA_VERSIONS.join(', ')} (this validator understands v${SCHEMA_VERSIONS.join(' and v')}).`);
  if (s.type === 'structure' && s.version !== '1.1') E('A structure needs "version": "1.1".');
  if (typeof s.id !== 'string' || !/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(s.id)) E('"id" must look like "group.name" in lower case, for example "creature.moth".');
  if (!s.name || typeof s.name !== 'string') E('Give the script a "name".');
  if (!Number.isInteger(s.revision) || s.revision < 1) E('"revision" must be a whole number starting at 1.');
  if (!STATUSES.includes(s.status)) E(`"status" must be one of: ${STATUSES.join(', ')}.`);
  const type = TYPES[s.type];
  if (!type) { E(`"type" must be one of: ${Object.keys(TYPES).join(', ')}.`); return { valid: false, errors, warnings }; }
  const knownChannels = new Set([...BUILTIN_CHANNELS, ...channels, ...(s.writes || []).filter(w => w !== 'wind' && w !== 'disturbance')]);
  const senseOk = n => n in SENSES || n in DERIVED || TRAITS.includes(n) || knownChannels.has(n) || /^near:[a-z][a-z0-9_-]*$/i.test(n);

  // senses / writes
  if (!Array.isArray(s.senses) || !s.senses.length) E('List at least one thing it senses in "senses".');
  else s.senses.forEach(n => { if (!senseOk(n)) E(`It senses "${n}", which no host provides. Use one of: ${Object.keys(SENSES).join(', ')}, a channel name, or near:<tag>.`); });
  if (!Array.isArray(s.writes)) E('"writes" must be a list (it can be empty).');
  else s.writes.forEach(w => { if (!(w === 'wind' || w === 'disturbance' || ident(w))) E(`It writes "${w}", which is not a valid channel name (letters, numbers, - or _).`); });
  if (s.type === 'force' && !(s.writes || []).includes('wind')) E('A force must write "wind".');
  if ((s.type === 'particles' || s.type === 'volume') && !(s.writes || []).some(w => w !== 'wind' && w !== 'disturbance')) E(`A ${s.type} script must write a density channel, for example "smoke" or "fog".`);

  // setup
  const st = s.setup || {};
  if (type.setupModes && !type.setupModes.includes(st.mode)) E(`"setup.mode" must be one of: ${type.setupModes.join(', ')}.`);
  if (s.type === 'volume' && st.mode === 'near' && !ident(st.at)) E('A volume with mode "near" needs "setup.at" naming a tag, for example "pond".');
  if (s.type === 'force' && st.mode === 'column' && !(ident(st.at) || isNum(st.x))) E('A column force needs "setup.at" (a tag) or "setup.x".');
  if ((s.type === 'particles' || s.type === 'fire') && !(ident(st.at) || (Array.isArray(st.at) && st.at.length === 2 && st.at.every(isNum)))) E('Particles and fires need "setup.at": a tag name or [x, y].');
  if (s.type === 'fire') { if (!(s.writes || []).includes('heat')) E('A fire must write "heat" so that things nearby can sense it.'); if (st.fuel !== undefined && !(isNum(st.fuel) && st.fuel >= 0 && st.fuel <= 1)) E('"setup.fuel" must be a number from 0 to 1.'); }
  if (s.type === 'object' || s.type === 'creature') { if (!Number.isInteger(st.count) || st.count < 1 || st.count > 200) E('"setup.count" must be a whole number from 1 to 200.'); }
  if (s.type === 'creature') {
    if (!LOCOMOTION.includes(st.locomotion)) E(`"setup.locomotion" must be "ground" or "air".`);
    const tr = st.traits || {}; for (const k of Object.keys(tr)) { if (!TRAITS.includes(k)) E(`Trait "${k}" is not known. Use: ${TRAITS.join(', ')}.`); const r = tr[k]; if (!Array.isArray(r) || r.length !== 2 || !r.every(isNum) || r[0] > r[1] || r[0] < 0 || r[1] > 1) E(`Trait "${k}" needs a range [low, high] between 0 and 1.`); }
  }

  // structure: materials, parts, states, transitions (version 1.1)
  if (s.type === 'structure') {
    const mats = s.materials || {}, parts = Array.isArray(s.parts) ? s.parts : [], states = s.states || {}, trs = Array.isArray(s.transitions) ? s.transitions : [];
    if (!(Array.isArray(st.at) && st.at.length === 2 && st.at.every(isNum))) E('A structure needs "setup.at": [x, y] where it stands.');
    if (st.partLimit !== undefined && !(Number.isInteger(st.partLimit) && st.partLimit >= 1 && st.partLimit <= STRUCTURE_LIMIT)) E(`"setup.partLimit" must be a whole number from 1 to ${STRUCTURE_LIMIT}.`);
    if (!Object.keys(mats).length) E('A structure needs "materials" (named property sets).');
    for (const [mn, m] of Object.entries(mats)) {
      if (!ident(mn)) E(`Material name "${mn}" must be letters, numbers, - or _.`);
      for (const [k, p] of Object.entries(m || {})) {
        if (!p || !isNum(p.value)) { E(`Material "${mn}" property "${k}" needs a numeric "value".`); continue; }
        if (!LABELS.includes(p.label)) E(`Material "${mn}" property "${k}" needs an evidence "label": ${LABELS.join(', ')}.`);
        if (p.label === 'sample' && p.source) E(`Material "${mn}" property "${k}" is a sample and must not carry a source.`);
        if (p.label === 'source-derived' && !(p.source && (p.source.citation || p.source.kcsItem))) E(`Material "${mn}" property "${k}" is labelled source-derived but has no source.`);
      }
    }
    if (!parts.length) E('A structure needs "parts".');
    const partIds = new Set(); let total = 0;
    parts.forEach((p, i) => {
      const n = `Part ${p && p.id ? '"' + p.id + '"' : i + 1}`;
      if (!ident(p.id)) E(`${n}: needs an "id" (letters, numbers, - or _).`); else if (partIds.has(p.id)) E(`${n}: the id is used twice.`); partIds.add(p.id);
      if (!Number.isInteger(p.count) || p.count < 1) E(`${n}: "count" must be a whole number of 1 or more.`); else total += p.count;
      if (!(p.material in mats)) E(`${n}: material "${p.material}" is not defined in "materials".`);
    });
    parts.forEach((p, i) => { if (p.attachedTo !== undefined && !partIds.has(p.attachedTo)) E(`Part "${p.id}": attachedTo "${p.attachedTo}" is not a part.`); });
    parts.forEach(p => { const seen = new Set(); let c = p; while (c && c.attachedTo !== undefined) { if (seen.has(c.id)) { E(`Part "${p.id}": attachedTo forms a loop.`); break; } seen.add(c.id); c = parts.find(x => x.id === c.attachedTo); } });
    if (total > (st.partLimit ?? STRUCTURE_LIMIT)) E(`The parts add up to ${total}, more than the limit of ${st.partLimit ?? STRUCTURE_LIMIT}.`);
    validateStateMachine(s, E, Wn, mats);
    if (Object.keys(s.tendencies || {}).length) E('A structure has no tendencies. Put its numbers in "materials".');
    if (s.behaviours) E('A structure has no "behaviours". Use "states" and "transitions".');
  }

  // states on other types: creatures may carry them (per individual); the other types not yet
  if (s.type !== 'structure' && (s.states || s.transitions || s.initialState)) {
    if (!['creature', 'object', 'fire'].includes(s.type)) E('States are supported on structures, creatures, objects and fires so far.');
    else { if (s.version !== '1.1') E(`A${s.type === 'object' ? 'n object' : ' ' + s.type} with states needs "version": "1.1".`); validateStateMachine(s, E, Wn, null); }
  }
  // tendencies with evidence
  const td = s.tendencies || {};
  if (typeof td !== 'object' || Array.isArray(td)) E('"tendencies" must be an object.');
  for (const [k, t] of Object.entries(td)) {
    const def = type.tendencies[k];
    if (!def) { E(`The ${s.type} engine does not use a tendency called "${k}". It understands: ${Object.keys(type.tendencies).join(', ')}.`); continue; }
    if (!t || !isNum(t.value)) { E(`Tendency "${k}" needs a numeric "value".`); continue; }
    if (t.value < def.min || t.value > def.max) E(`Tendency "${k}" = ${t.value} is outside the safe range ${def.min} to ${def.max}${def.unit ? ' ' + def.unit : ''}.`);
    if (!LABELS.includes(t.label)) E(`Tendency "${k}" needs an evidence "label": ${LABELS.join(', ')}.`);
    if (t.label === 'sample' && t.source) E(`Tendency "${k}" is a sample and must not carry a source. Remove the source or relabel it.`);
    if (t.label === 'source-derived' && !(t.source && (t.source.citation || t.source.kcsItem))) E(`Tendency "${k}" is labelled source-derived but has no source. Add "source": {"citation": …} or {"kcsItem": …}, or relabel it.`);
  }
  const missing = Object.keys(type.tendencies).filter(k => !(k in td)); if (missing.length) Wn(`Not set, engine defaults will be used: ${missing.join(', ')}.`);

  // reactions
  (s.reactions || []).forEach((r, i) => {
    const n = `Reaction ${i + 1}`;
    if (!r.when || !senseOk(r.when.sense)) E(`${n}: "when.sense" must be something it can sense.`);
    else if (!(s.senses || []).includes(r.when.sense) && !(r.when.sense in DERIVED)) E(`${n} reacts to "${r.when.sense}" but "${r.when.sense}" is not in its senses list.`);
    if (r.when && !(isNum(r.when.above) ^ isNum(r.when.below))) E(`${n}: give exactly one of "when.above" or "when.below".`);
    if (s.type === 'structure') { if (!r.change || !STRUCTURE_PROPS.includes(r.change.tendency)) E(`${n}: "change.tendency" must be a material property: ${STRUCTURE_PROPS.join(', ')}.`); if (r.change && r.change.material !== undefined && r.change.material !== '*' && !(r.change.material in (s.materials || {}))) E(`${n}: material "${r.change.material}" is not defined.`); }
    else if (!r.change || !type.tendencies[r.change.tendency]) E(`${n}: "change.tendency" must be one of this engine's tendencies.`);
    if (r.change && !(isNum(r.change.times) ^ isNum(r.change.plus))) E(`${n}: give exactly one of "change.times" or "change.plus".`);
    if (!LABELS.includes(r.label)) E(`${n} needs an evidence "label".`);
  });

  // creature behaviours
  if (s.type === 'creature') {
    const bs = s.behaviours;
    if (!Array.isArray(bs) || bs.length < 2) E('A creature needs at least two "behaviours" to choose between.');
    else {
      const ids = new Set();
      bs.forEach((b, i) => {
        const n = `Behaviour ${b && b.id ? '"' + b.id + '"' : i + 1}`;
        if (!ident(b.id)) E(`${n}: needs an "id" (letters, numbers, - or _).`); else if (ids.has(b.id)) E(`${n}: the id is used twice.`); ids.add(b.id);
        if (!b.label) E(`${n}: needs a "label".`);
        if (!isNum(b.base)) E(`${n}: needs a numeric "base" score.`);
        (b.terms || []).forEach((t, j) => {
          const ins = t.inputs || (t.input ? [t.input] : []);
          if (!ins.length) E(`${n}, term ${j + 1}: needs "input" or "inputs".`);
          ins.forEach(x => { if (/^state:/.test(x)) { if (!(s.states && x.slice(6) in s.states)) E(`${n}, term ${j + 1}: "${x}" names a state the script does not define.`); return; } if (!senseOk(x)) E(`${n}, term ${j + 1}: "${x}" is not something it can sense or a trait.`); else if (!(x in DERIVED) && !TRAITS.includes(x) && !(s.senses || []).includes(x)) E(`${n}, term ${j + 1} uses "${x}" but it is not in the senses list.`); });
          if (!isNum(t.weight)) E(`${n}, term ${j + 1}: needs a numeric "weight".`);
        });
        const m = b.move || {};
        if (!MOVES.includes(m.mode)) E(`${n}: "move.mode" must be one of: ${MOVES.join(', ')}.`);
        if ((m.mode === 'toward' || m.mode === 'orbit') && !ident(m.target)) E(`${n}: moving "${m.mode}" needs "move.target", a tag name.`);
        if (m.mode === 'land' && st.locomotion === 'ground') Wn(`${n}: "land" has no effect for a ground creature.`);
      });
    }
  } else if (s.behaviours) E('Only creatures have "behaviours". Use "reactions" for other types.');

  // tests
  if (!Array.isArray(s.tests) || !s.tests.length) Wn('No tests yet. Add at least one so the Script Lab can prove the behaviour.');
  (s.tests || []).forEach((t, i) => {
    const n = `Test ${i + 1}${t && t.name ? ' "' + t.name + '"' : ''}`;
    if (!t.name) E(`${n}: needs a "name".`);
    if (!isNum(t.seconds) || t.seconds <= 0 || t.seconds > 3600) E(`${n}: "seconds" must be between 0 and 3600 (one hour; physical fires need minutes).`);
    const [metric] = String(t.measure || '').split(':');
    if (!METRICS[s.type].includes(metric)) E(`${n}: "measure" must be one of: ${METRICS[s.type].join(', ')} (some take ":argument").`);
    const ex = t.expect || {}; if (!['>', '<', '>=', '<=', '=='].includes(ex.op)) E(`${n}: "expect.op" must be >, <, >=, <= or ==.`);
    if (t.structureAt !== undefined && !(s.type === 'structure' && Array.isArray(t.structureAt) && t.structureAt.length === 2 && t.structureAt.every(isNum))) E(`${n}: "structureAt" is [x, y] and only for a structure.`);
    if (s.type === 'structure') { const a = String(t.measure || '').split(':'); const need = { partsInState: 3, partsBurning: 1, partsIgnited: 1, ignitedBefore: 3, baseBeforeTop: 2, baseIgnited: 2, swayRatio: 3 }[a[0]]; if (need && a.length !== need) E(`${n}: measure "${a[0]}" needs ${need - 1} argument${need - 1 === 1 ? '' : 's'} like ${a[0]}${':x'.repeat(need - 1)}.`); }
    if (!isNum(ex.value) && !t.compare) E(`${n}: give "expect.value", or a "compare" setup to compare against.`);
    if (t.with !== undefined && (!Array.isArray(t.with) || !t.with.every(x => typeof x === 'string'))) E(`${n}: "with" must be a list of script ids to include in the test.`);
    (t.events || []).forEach(ev => { if (!['blast', 'gust'].includes(ev.type) || !isNum(ev.at)) E(`${n}: events need "type" blast or gust and a time "at" in seconds.`); });
  });

  // optional code
  if (s.code) {
    if (typeof s.code.source !== 'string' || !s.code.source.trim()) E('"code.source" is empty.');
    else { for (const f of FORBIDDEN_IN_CODE) if (new RegExp('\\b' + f.replace('.', '\\.') + '\\b').test(s.code.source)) E(`The code block uses "${f}", which scripts may not use. Use the api passed to the script instead (api.rand for randomness).`); }
    if (s.code.reviewed !== true) Wn('The code block will not run until it is marked reviewed.');
    if (s.code.reviewed === true && s.status === 'draft') Wn('Code is marked reviewed while the script is still a draft.');
  }
  return { valid: errors.length === 0, errors, warnings };
}
