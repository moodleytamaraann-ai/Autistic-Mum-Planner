// Entity Designer: a type catalogue (category → type → variant) and a generator that turns the designer's
// choices into a behaviour script (aetherforge.script v1). Pure module, no DOM. All generated values are labelled
// "assumed" with a note saying they come from the designer settings.

export const LIVING = ['animal', 'insect', 'bird', 'person'];
const L = (label, d) => ({ label, ...d });
// defaults: size, colour, features, locomotion, temperament (0..1) and sensitivities (0..1)
export const CATALOGUE = {
  animal: L('Animal', { types: {
    reptile: L('Reptile', { variants: { gecko: L('Gecko', { size: 'small', colour: '#a8c879', features: ['legs', 'tail', 'scales'], warmth: .8, light: .1 }), lizard: L('Lizard', { size: 'small', colour: '#8a9a5b', features: ['legs', 'tail', 'scales'], warmth: .85 }), tortoise: L('Tortoise', { size: 'medium', colour: '#7a6a4f', features: ['legs', 'shell'], speed: .15, warmth: .7, caution: .7 }) } }),
    mammal: L('Mammal', { variants: { cat: L('Cat', { size: 'medium', colour: '#b08a5a', features: ['legs', 'tail', 'fur'], curiosity: .7, caution: .55, territory: .6 }), dog: L('Dog', { size: 'medium', colour: '#9a6b3f', features: ['legs', 'tail', 'fur'], sociability: .8, trust: .7, playful: .7 }), mouse: L('Mouse', { size: 'tiny', colour: '#8f8a84', features: ['legs', 'tail', 'fur'], caution: .85, reactivity: .8, cycle: 'nocturnal' }), squirrel: L('Squirrel', { size: 'small', colour: '#a0522d', features: ['legs', 'tail', 'fur'], curiosity: .75, reactivity: .7 }), fox: L('Fox', { size: 'medium', colour: '#c8622a', features: ['legs', 'tail', 'fur'], caution: .7, cycle: 'crepuscular' }) } }),
    amphibian: L('Amphibian', { variants: { frog: L('Frog', { size: 'small', colour: '#4f8f4a', features: ['legs', 'spotted'], water: .8, warmth: .3 }), toad: L('Toad', { size: 'small', colour: '#7a6b4a', features: ['legs'], water: .6, cycle: 'nocturnal' }) } })
  } }),
  insect: L('Insect', { types: {
    flyer: L('Flying insect', { variants: { moth: L('Moth', { size: 'tiny', colour: '#e8e2cc', features: ['wings'], light: .85, wind: .7, cycle: 'nocturnal' }), firefly: L('Firefly', { size: 'tiny', colour: '#e8ff7a', features: ['wings', 'glowing'], light: .3, cycle: 'nocturnal', sociability: .7 }), butterfly: L('Butterfly', { size: 'tiny', colour: '#f0a030', features: ['wings', 'spotted'], warmth: .6, wind: .8 }), bee: L('Bee', { size: 'tiny', colour: '#e8b830', features: ['wings', 'striped'], sociability: .9, territory: .5 }) } }),
    crawler: L('Crawling insect', { variants: { beetle: L('Beetle', { size: 'tiny', colour: '#3a3f2a', features: ['legs', 'reflective'], caution: .6 }), ant: L('Ant', { size: 'tiny', colour: '#4a2a1a', features: ['legs'], sociability: .95 }), roach: L('Cockroach', { size: 'tiny', colour: '#5a3a20', features: ['legs'], reactivity: .9, cycle: 'nocturnal', light: 0 }) } })
  } }),
  bird: L('Bird', { types: {
    small: L('Small bird', { variants: { sparrow: L('Sparrow', { size: 'small', colour: '#8a6a4a', features: ['wings', 'feathers'], sociability: .8, reactivity: .75 }), robin: L('Robin', { size: 'small', colour: '#b0603a', features: ['wings', 'feathers'], territory: .7 }) } }),
    large: L('Large bird', { variants: { crow: L('Crow', { size: 'medium', colour: '#1f2328', features: ['wings', 'feathers'], curiosity: .85, confidence: .7 }), pigeon: L('Pigeon', { size: 'medium', colour: '#8a909a', features: ['wings', 'feathers'], sociability: .85, trust: .6 }), owl: L('Owl', { size: 'medium', colour: '#8a7050', features: ['wings', 'feathers'], cycle: 'nocturnal', caution: .6 }) } })
  } }),
  person: L('Person', { types: {
    human: L('Human', { variants: { child: L('Child', { size: 'medium', colour: '#d0a080', features: ['legs'], curiosity: .85, playful: .85, trust: .7 }), adult: L('Adult', { size: 'large', colour: '#c09070', features: ['legs'], confidence: .65 }), elder: L('Elder', { size: 'large', colour: '#b8a090', features: ['legs'], speed: .3, caution: .6 }) } })
  } }),
  element: L('Element / effect', { types: {
    smoke: L('Smoke', { variants: { campfire: L('Campfire smoke', { colour: '#8a8f96', rise: .7, persistence: .5, opacity: .35 }), chimney: L('Chimney smoke', { colour: '#9aa0a6', rise: .8, persistence: .6, opacity: .3 }), thick: L('Thick black smoke', { colour: '#2a2c30', rise: .6, persistence: .8, opacity: .7 }) } }),
    steam: L('Steam', { variants: { steam: L('Steam plume', { colour: '#e8eef2', rise: .9, persistence: .15, opacity: .25, humidity: .9 }) } }),
    dust: L('Dust and ash', { variants: { dust: L('Dust', { colour: '#b89a70', rise: .1, heaviness: .45, persistence: .5, opacity: .35, wind: .85 }), ash: L('Falling ash', { colour: '#6a6a6a', rise: 0, heaviness: .25, persistence: .8, opacity: .3 }) } }),
    precipitation: L('Precipitation', { variants: { rain: L('Rain', { colour: '#9ab8d0', rise: 0, heaviness: 1, persistence: .2, opacity: .15, wind: .4 }), snow: L('Snow', { colour: '#f2f6fa', rise: 0, heaviness: .2, persistence: .7, opacity: .2, wind: .8 }) } }),
    fire: L('Fire', { variants: { campfire: L('Campfire', { colour: '#e8843a', intensity: .85, rise: .6, persistence: .5, wind: .6, humidity: .3, opacity: .45, spread: .5, heaviness: 0 }), candle: L('Candle flame', { colour: '#ffd27a', intensity: .3, rise: .3, persistence: .9, wind: .25, humidity: .2, opacity: .1, spread: .1, heaviness: 0 }), torch: L('Torch', { colour: '#ff9a3a', intensity: .7, rise: .75, persistence: .3, wind: .5, humidity: .3, opacity: .5, spread: .6, heaviness: 0 }) } }),
    fog: L('Fog and mist', { variants: { groundfog: L('Ground fog', { volume: 'everywhere', colour: '#cdd6e4', persistence: .7, opacity: .9 }), watermist: L('Water mist', { volume: 'near', at: 'pond', colour: '#e6eef7', persistence: .4, opacity: .65 }) } })
  } }),
  force: L('Force', { types: {
    wind: L('Wind', { variants: { breeze: L('Gentle breeze', { strength: .3, gustiness: .3 }), gusty: L('Gusty wind', { strength: .6, gustiness: .8 }), storm: L('Storm wind', { strength: .9, gustiness: 1 }) } }),
    column: L('Rising or sinking air', { variants: { updraft: L('Thermal updraft', { columnSpeed: 120, at: 'warm' }), downdraft: L('Downdraft', { columnSpeed: -100, at: 'rock' }) } })
  } }),
  object: L('Object', { types: {
    light: L('Light objects', { variants: { leaves: L('Fallen leaves', { colour: '#c98a3a', weight: .25, features: ['flat'] }), paper: L('Paper scraps', { colour: '#e8e4da', weight: .2 }), petals: L('Petals', { colour: '#f0a0b8', weight: .1 }) } }),
    debris: L('Debris', { variants: { twigs: L('Twigs', { colour: '#6a4a2a', weight: .55 }), plastic: L('Plastic bags', { colour: '#d8dde2', weight: .08 }) } })
  } })
};
export const PRESETS = {
  trusting: { label: 'Trusting', curiosity: .6, caution: .25, confidence: .6, reactivity: .3, sociability: .7, trust: .85, playful: .55, territory: .2 },
  wary: { label: 'Wary', curiosity: .35, caution: .85, confidence: .3, reactivity: .75, sociability: .3, trust: .2, playful: .2, territory: .4 },
  curious: { label: 'Curious', curiosity: .9, caution: .4, confidence: .55, reactivity: .4, sociability: .5, trust: .5, playful: .6, territory: .3 },
  confident: { label: 'Confident', curiosity: .65, caution: .25, confidence: .9, reactivity: .2, sociability: .6, trust: .65, playful: .5, territory: .6 },
  skittish: { label: 'Skittish', curiosity: .4, caution: .75, confidence: .2, reactivity: .95, sociability: .4, trust: .3, playful: .3, territory: .1 },
  territorial: { label: 'Territorial', curiosity: .45, caution: .5, confidence: .8, reactivity: .55, sociability: .25, trust: .3, playful: .2, territory: .95 },
  playful: { label: 'Playful', curiosity: .8, caution: .3, confidence: .6, reactivity: .45, sociability: .8, trust: .7, playful: .95, territory: .2 }
};
// the granular controls shown for each kind of entity (key, label, default)
export const CONTROLS = {
  living: [
    ['Temperament', [['curiosity', 'Curiosity', .6], ['caution', 'Caution', .5], ['confidence', 'Confidence', .5], ['reactivity', 'Reactivity (startles easily)', .5], ['sociability', 'Sociability', .5], ['trust', 'Trust', .5], ['playful', 'Playfulness', .4], ['territory', 'Territoriality', .3]]],
    ['Sensitivities', [['threat', 'Threat sensitivity', .6], ['noise', 'Noise / disturbance aversion', .5], ['wind', 'Wind aversion', .4], ['smokeAv', 'Smoke aversion', .5], ['light', 'Attraction to light', .2], ['warmth', 'Warmth seeking', .5], ['water', 'Water seeking', .2]]],
    ['Energy and rhythm', [['energy', 'Energy level', .7], ['recovery', 'Recovery after a scare', .5], ['speed', 'Speed', .5]]]
  ],
  element: [['Behaviour', [['intensity', 'Intensity', .6], ['rise', 'Rises with heat', .6], ['heaviness', 'Heaviness (falls)', 0], ['persistence', 'Persistence (how long it lasts)', .5], ['spread', 'Spread', .5], ['wind', 'Wind sensitivity', .7], ['humidity', 'Hangs low in damp air', .5], ['opacity', 'Opacity', .4]]]],
  force: [['Behaviour', [['strength', 'Strength', .6], ['gustiness', 'Gustiness', .6], ['gustTime', 'Gust length', .4], ['shelter', 'Sheltered behind obstacles', .7], ['lift', 'Lift over obstacles', .35]]]],
  object: [['Behaviour', [['count', 'How many', .4], ['weight', 'Weight', .3], ['tumble', 'Tumble', .5], ['flutter', 'Flutter', .5], ['stickWet', 'Sticks when wet', .6], ['friction', 'Ground friction', .8]]]]
};
export const kindOf = cat => LIVING.includes(cat) ? 'living' : cat;

export function defaultsFor(cat, type, variant) {
  const v = CATALOGUE[cat]?.types[type]?.variants[variant] || {}; const out = { colour: v.colour || '#a8c879', size: v.size || 'small', features: [...(v.features || [])], cycle: v.cycle || 'diurnal', social: 'solitary', locomotion: 'ground' };
  if (cat === 'insect' && type === 'flyer' || cat === 'bird') out.locomotion = 'air';
  if (cat === 'insect' && type === 'flyer' && v.sociability > .6) out.social = 'swarm'; else if (cat === 'bird' && v.sociability > .7) out.social = 'group'; else if (cat === 'insect' && v.sociability > .8) out.social = 'swarm';
  for (const [, items] of CONTROLS[kindOf(cat)] || []) for (const [k, , d] of items) out[k] = v[k] ?? d;
  if (cat === 'object') out.count = v.count ?? .4;
  Object.assign(out, Object.fromEntries(Object.entries(v).filter(([k]) => ['volume', 'at', 'columnSpeed'].includes(k))));
  return out;
}

const r2 = v => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const A = (value, note) => ({ value: r2(value), label: 'assumed', note: note || 'generated from the designer settings' });
const slug = s => String(s || 'entity').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'entity';

export function describe(d) {
  const f = d.features || [], name = d.name || d.variantLabel;
  if (d.kind === 'element') return `${name}: a ${d.colourName || ''} ${d.variantLabel.toLowerCase()} that ${d.heaviness > .5 ? 'falls' : d.rise > .4 ? 'rises with heat' : 'hangs in the air'}, drifts ${d.wind > .6 ? 'readily' : 'slowly'} with the wind and lasts ${d.persistence > .6 ? 'a long time' : d.persistence < .3 ? 'only briefly' : 'a while'}.`;
  if (d.kind === 'force') return `${name}: ${d.variantLabel.toLowerCase()}, ${d.strength > .7 ? 'strong' : d.strength < .35 ? 'light' : 'moderate'} and ${d.gustiness > .6 ? 'gusty' : 'steady'}.`;
  if (d.kind === 'object') return `${name}: ${d.colourName || ''} ${d.variantLabel.toLowerCase()}, ${d.weight < .25 ? 'very light' : d.weight > .6 ? 'heavy' : 'light'}, ${d.stickWet > .5 ? 'clinging to the ground when wet' : 'easily blown when wet'}.`;
  const trait = [d.curiosity > .65 ? 'curious' : d.curiosity < .35 ? 'incurious' : null, d.caution > .65 ? 'cautious' : d.caution < .3 ? 'bold' : null, d.reactivity > .7 ? 'easily startled' : null, d.sociability > .7 ? 'sociable' : d.sociability < .3 ? 'solitary by nature' : null, d.playful > .7 ? 'playful' : null, d.territory > .7 ? 'territorial' : null].filter(Boolean);
  const likes = [d.light > .5 ? 'light' : null, d.warmth > .6 ? 'warmth' : null, d.water > .5 ? 'water' : null].filter(Boolean), avoids = [d.wind > .6 ? 'wind' : null, d.smokeAv > .6 ? 'smoke' : null, d.noise > .6 ? 'disturbance' : null].filter(Boolean);
  const join = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  return `${name}: a ${d.size} ${d.colourName || ''} ${d.variantLabel.toLowerCase()}${f.length ? ' with ' + join(f) : ''}, ${d.cycle === 'any' ? 'active at any time' : 'active ' + ({ diurnal: 'by day', nocturnal: 'at night', crepuscular: 'at dawn and dusk' }[d.cycle])}${d.social !== 'solitary' ? ', living in a ' + d.social : ''}.${trait.length ? ' It is ' + join(trait) + '.' : ''}${likes.length ? ' Drawn to ' + join(likes) + '.' : ''}${avoids.length ? ' Avoids ' + join(avoids) + '.' : ''}`;
}

// Build an aetherforge.script from the designer state d = {category,type,variant, name, colour, colourName, size, features, ...controls}
export function buildScript(d) {
  const cat = d.category, kind = kindOf(cat), v = CATALOGUE[cat].types[d.type].variants[d.variant];
  const base = { schema: 'aetherforge.script', version: '1.0', id: `${kind === 'living' ? 'creature' : cat}.${slug(d.name || v.label)}`, name: d.name || v.label, revision: 1, status: 'draft',
    description: describe({ ...d, kind, variantLabel: v.label }), author: 'Entity Designer',
    appearance: { description: describe({ ...d, kind, variantLabel: v.label }), colour: d.colour, colourName: d.colourName, size: d.size, features: [...new Set([...(d.features || []), slug(v.label), d.colourName && d.colourName.split(' ').pop()].filter(Boolean))] } };
  if (kind === 'living') return buildCreature(d, base, cat, v);
  if (kind === 'element') return d.type === 'fire' ? buildFire(d, base, v) : buildElement(d, base, v);
  if (kind === 'force') return buildForce(d, base, v);
  return buildObject(d, base, v);
}
function buildCreature(d, s, cat, v) {
  const air = d.locomotion === 'air', count = { solitary: 1, pair: 2, group: 5, swarm: 10 }[d.social] || 1, sizeK = { tiny: .45, small: .7, medium: 1, large: 1.3 }[d.size] || .8;
  const range = c => [r2(clamp(c - .1, 0, 1)), r2(clamp(c + .1, 0, 1))];
  s.type = 'creature';
  s.setup = { count, locomotion: air ? 'air' : 'ground', at: air ? 'lantern' : [320, 512], spread: air ? 220 : 160, traits: { caution: range(d.caution), reactivity: range(d.reactivity), curiosity: range(d.curiosity) } };
  s.senses = ['light', 'wind', 'disturbance', 'smoke', 'visibility', 'temperature', 'energy', 'threat', 'near:shelter', 'near:warm', 'near:lantern'];
  s.writes = [];
  s.tendencies = { speed: A(clamp(20 + d.speed * 90 * sizeK + (air ? 15 : 0), 5, 400)), windDrag: A(air ? clamp(({ tiny: .7, small: .55, medium: .3, large: .15 }[d.size] || .4) * (1 - d.confidence * .3), 0, 1) : 0, 'how much the wind carries its body'),
    threatFromDisturbance: A(clamp(.4 + d.threat * 1.2 + d.noise * .3, 0, 2)), threatFromSmoke: A(clamp(d.smokeAv * 1.2, 0, 2)), startleSensitisation: A(clamp((1 - d.recovery) * .12, 0, .3)), minimumDwell: A(.4), decideEvery: A(.2), personalSpace: A(({ tiny: 18, small: 30, medium: 50, large: 70 }[d.size] || 30) * (1.3 - d.sociability * .6), 'distance kept from other creatures; shrinks for sociable kinds') };
  const restLight = d.cycle === 'nocturnal' ? [{ input: 'light', weight: .35 }] : d.cycle === 'diurnal' ? [{ input: 'light', invert: true, weight: .3 }] : [];
  const B = [];
  B.push({ id: 'rest', label: air ? 'ROOST' : 'REST', base: .08, terms: [...restLight, { input: 'energy', invert: true, weight: .3 }, { input: 'cover', weight: .12 }, { input: 'risk', weight: -.3 }], move: { mode: 'toward', target: air ? 'shelterTop' : 'shelter' } });
  B.push({ id: 'explore', label: 'EXPLORE', base: r2(.1 + d.curiosity * .22 + d.playful * .06), terms: [{ input: 'energy', weight: r2(.2 + d.energy * .15) }, { input: 'risk', weight: -.35 }, { input: 'windLoad', weight: r2(-.15 - d.wind * .3) }], move: { mode: 'wander' } });
  if (d.light > .15) B.push({ id: 'seekLight', label: 'SEEK LIGHT', base: .04, terms: [{ input: 'light', invert: true, weight: r2(.4 * d.light) }, { input: 'near:lantern', weight: .1 }, { input: 'risk', weight: -.5 }, { input: 'windLoad', weight: -.25 }], move: { mode: 'orbit', target: 'lantern' } });
  if (d.warmth > .2) B.push({ id: 'seekWarmth', label: 'SEEK WARMTH', base: .04, terms: [{ input: 'temperature', invert: true, weight: r2(.45 * d.warmth) }, { input: 'light', weight: r2(.15 * d.warmth) }, { input: 'threat', weight: -.3 }], move: { mode: 'toward', target: 'warm' } });
  B.push({ id: 'shelter', label: 'TAKE COVER', base: .03, terms: [{ input: 'wind', weight: r2(.25 + d.wind * .45) }, { input: 'risk', weight: r2(.25 + d.caution * .25) }, { input: 'cover', weight: .1 }], move: { mode: 'toward', target: air ? 'shelterTop' : 'shelter' } });
  B.push({ id: 'freeze', label: 'FREEZE / WATCH', base: r2(.04 + d.caution * .06), terms: [{ input: 'threat', weight: r2(.15 + d.caution * .2) }, { input: 'disturbance', weight: .1 }], move: { mode: 'hold' } });
  if (d.smokeAv > .3) B.push({ id: 'avoidSmoke', label: 'LEAVE THE SMOKE', base: 0, terms: [{ input: 'smoke', weight: r2(.8 + d.smokeAv * 1.2) }], move: { mode: 'away', speed: 2 } });
  B.push({ id: 'flee', label: 'FLEE', base: .02, terms: [{ input: 'risk', weight: r2(.8 + d.threat * .5 - d.confidence * .2) }], move: { mode: 'away', speed: r2(2 + d.reactivity * 1.2) } });
  if (air && d.wind > .2) B.push({ id: 'brace', label: 'LAND & BRACE', base: .03, terms: [{ input: 'windLoad', above: r2(.75 - d.wind * .3), weight: 2.2 }], move: { mode: 'land' } });
  s.behaviours = B;
  s.reactions = [{ when: { sense: 'visibility', below: .5 }, change: { tendency: 'speed', times: r2(.5 + d.confidence * .4) }, label: 'assumed', note: 'slows when it cannot see far' }];
  s.tests = [{ name: 'flees a blast beside it', seconds: 6, setup: { wind: 0.022, gust: 0, spread: 8, sun: .5 }, events: [{ type: 'blast', at: 3, where: 'individual' }], measure: 'everChose:flee', expect: { op: '>=', value: 1 } }];
  s.look = { draw: cat === 'insect' && air ? 'moth' : v.label === 'Gecko' || cat === 'animal' && d.type === 'reptile' ? 'gecko' : 'dot', colour: d.colour };
  return s;
}
function buildElement(d, s, v) {
  const ch = ({ smoke: 'smoke', steam: 'steam', dust: d.variant === 'ash' ? 'ash' : 'dust', precipitation: d.variant, fog: d.variant === 'watermist' ? 'mist' : 'fog' })[d.type] || slug(v.label);
  if (v.volume) {
    s.type = 'volume'; s.setup = v.volume === 'near' ? { mode: 'near', at: v.at || 'pond' } : { mode: 'everywhere' };
    s.senses = ['temperature', 'humidity', 'wind', 'light']; s.writes = [ch];
    s.tendencies = { condense: A(.4 + d.intensity * .9), evaporate: A(clamp(.9 - d.persistence * .8, 0, 5)), sunBurnOff: A(clamp(.3 - d.persistence * .25, 0, 2)), settle: A(v.volume === 'near' ? -6 : 5), driftScale: A(.1 + d.wind * .3), moistureBonus: A(v.volume === 'near' ? 2.5 : 0), obscures: A(clamp(d.opacity, 0, 1)) };
    s.reactions = [];
    s.tests = [{ name: 'forms in humid, dim air', seconds: 40, setup: { spread: v.volume === 'near' ? 3.5 : 2.5, sun: .2, wind: 0.022 }, measure: 'total', expect: { op: '>', value: 1 } }];
    s.look = { draw: 'volume', colour: d.colour }; return s;
  }
  const lifts = d.rise * 160 > d.heaviness * 700 + 20;
  s.type = 'particles'; s.setup = { at: lifts ? 'smokeSource' : (d.heaviness > .5 ? [500, 40] : 'smokeSource') };
  s.senses = ['wind', 'humidity']; s.writes = [ch];
  s.tendencies = { emitRate: A(clamp(8 + d.intensity * 70, 0, 200)), life: A(clamp(3 + d.persistence * 25, .5, 40)), size: A(d.heaviness > .5 ? 2 : 4 + d.spread * 8), growth: A(d.heaviness > .5 ? 0 : d.spread * 2.5), heat: A(d.rise > .05 ? 1 : 0),
    buoyancy: A(clamp(d.rise * 160, 0, 400)), heatDecay: A(clamp(1 + d.persistence * 8, .2, 60)), gravity: A(clamp(d.heaviness * 700, 0, 1200)), followWind: A(clamp(2.5 - d.wind * 2.3, .05, 10)),
    turbulence: A(clamp(10 + d.spread * 60, 0, 200)), bounce: A(d.heaviness > .5 ? .05 : .2), density: A(clamp(.03 + d.opacity * .1, 0, .5)), obscures: A(clamp(d.opacity * .8, 0, 1)) };
  s.reactions = d.humidity > .4 && d.rise > .05 ? [{ when: { sense: 'humidity', above: .95 }, change: { tendency: 'heatDecay', times: r2(1 - d.humidity * .5) }, label: 'assumed', note: 'loses lift sooner in damp air' }] : [];
  s.tests = lifts ? [{ name: 'rises in still air', seconds: 6, setup: { wind: 0, gust: 0, spread: 8, sun: .6 }, measure: 'meanHeight', expect: { op: '>', value: 30 } }]
    : [{ name: 'is emitted and moves', seconds: 4, setup: { wind: 0.132, gust: 0, spread: 8, sun: .6 }, measure: 'count', expect: { op: '>', value: 5 } }];
  s.look = { draw: 'puff', colour: d.colour }; return s;
}
function buildForce(d, s, v) {
  s.type = 'force'; s.senses = ['disturbance']; s.writes = ['wind']; s.reactions = [];
  if (v.columnSpeed !== undefined) { s.setup = { mode: 'column', at: v.at || 'warm' }; s.tendencies = { columnSpeed: A(clamp(v.columnSpeed * (.5 + d.strength), -200, 300)), columnRadius: A(60 + d.strength * 60) };
    s.tests = [{ name: 'moves air vertically', seconds: 1, setup: { wind: 0, gust: 0 }, measure: 'windAt:' + (v.at === 'rock' ? '675,300' : '435,350'), expect: { op: '>', value: 10 } }]; }
  else { s.setup = { mode: 'ambient' }; s.tendencies = { shearExponent: A(.2), gustTime: A(.6 + d.gustTime * 6), gustAmount: A(d.gustiness * 1.6), wakeLength: A(1 + d.shelter * 4), wakeStrength: A(clamp(d.shelter, 0, 1)), liftOverObstacles: A(d.lift) };
    s.tests = [{ name: 'blows the scene wind', seconds: 1, setup: { wind: clamp(d.strength, .1, 1), gust: 0 }, measure: 'windAt:300,200', expect: { op: '>', value: 20 } }]; }
  s.look = { draw: 'none' }; return s;
}
function buildObject(d, s, v) {
  s.type = 'object'; s.setup = { count: Math.round(4 + d.count * 26), area: [60, 740] }; s.senses = ['wind', 'humidity', 'ground', 'disturbance']; s.writes = [];
  s.tendencies = { size: A(6 + d.weight * 10), drag: A(clamp(2.6 - d.weight * 2.2, .1, 10)), gravity: A(clamp(60 + d.weight * 400, 0, 1200)), liftThreshold: A(clamp(25 + d.weight * 180, 0, 400)), tumble: A(d.tumble * 12), groundFriction: A(clamp(d.friction, 0, 1)), flutter: A(d.flutter * 50), lift: A(clamp(3.5 - d.weight * 3, 0, 10)) };
  s.reactions = d.stickWet > .2 ? [{ when: { sense: 'humidity', above: 1 }, change: { tendency: 'liftThreshold', times: r2(1 + d.stickWet * 2.5) }, label: 'assumed', note: 'clings to the ground when wet' }] : [];
  s.tests = [{ name: 'strong gusty wind lifts some', seconds: 8, setup: { wind: 0.418, gust: .7, spread: 8, sun: .7 }, measure: 'airborne', expect: { op: '>=', value: 1 } }];
  s.look = { draw: d.variant === 'leaves' || d.variant === 'petals' ? 'leaf' : 'body', colour: d.colour }; return s;
}
function buildFire(d, s, v) {
  s.type = 'fire';
  s.setup = { at: 'smokeSource', fuel: 1 };
  s.senses = ['wind', 'humidity', 'disturbance'];
  s.writes = ['heat', 'smoke'];
  s.tendencies = {
    burnRate: A(clamp(.012 + (1 - d.persistence) * .07, 0, .5), 'fuel used per second; longer-lasting fires burn slower'),
    heatIntensity: A(clamp(.35 + d.intensity * .6, 0, 1), 'from the designer intensity (dimensionless, not kW)'),
    flameParcelRate: A(clamp(20 + d.intensity * 120, 0, 200)),
    flameLaunchScale: A(clamp(25 + d.rise * 150, 10, 200), 'from the designer rise (launch speed scale, not a height)'),
    buoyancy: A(clamp(60 + d.rise * 220, 0, 400)),
    windLean: A(clamp(d.wind, 0, 1), 'from the designer wind sensitivity'),
    humidityDamp: A(clamp(d.humidity, 0, 1), 'from the designer humidity sensitivity'),
    emberRate: A(clamp(d.spread * 6, 0, 30), 'from the designer spread'),
    emberLife: A(clamp(2 + d.persistence * 6, 1, 20)),
    emberHeat: A(clamp(.35 + d.intensity * .4, 0, 1)),
    smokeYield: A(clamp(d.opacity, 0, 1), 'from the designer opacity'),
    turbulence: A(clamp(20 + d.intensity * 60, 0, 120)),
    flickerHz: { value: 5.0, label: 'sample', note: 'SAMPLE ESTIMATE, NOT MEASURED. Replace with a measured value.' },
    flickerDepth: A(clamp(.1 + d.intensity * .2, 0, .5)),
    heatRadius: A(clamp(14 + d.intensity * 40, 5, 120))
  };
  s.reactions = [{ when: { sense: 'humidity', above: .85 }, change: { tendency: 'flameLaunchScale', times: .7 }, label: 'assumed', note: 'damp air shortens flames' }];
  s.tests = [{ name: 'flames rise in still air', seconds: 4, setup: { wind: 0, gust: 0, spread: 8, sun: .2 }, measure: 'flameHeight', expect: { op: '>', value: 10 } }];
  s.look = { draw: 'flame', colour: d.colour };
  return s;
}
