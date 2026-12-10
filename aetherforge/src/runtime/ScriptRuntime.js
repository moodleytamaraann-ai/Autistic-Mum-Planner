// AetherForge Script Runtime v1 — runs ANY valid aetherforge.script. Pure module: no DOM, no Math.random, no clock.
// Contains NO element-specific behaviour: every force, element, object and creature comes from its script.
// The World class is the host for the Living Scene; other hosts (the Motion Studio) provide the same methods.
import { TYPES, validateScript } from '../scripts/standard.js';
import { EntityIntelligenceCore } from '../core/EntityIntelligenceCore.js';
import { UtilitySelector } from '../core/UtilitySelector.js';

export const RUNTIME_VERSION = '1.0.0';
export const W = 1000, H = 605, GROUND = 520, CELL = 20, GW = W / CELL, GH = Math.ceil(H / CELL), DT = 1 / 60;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export function mulberry32(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const strHash = s => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
// Magnus saturation vapour pressure, hPa (Alduchov & Eskridge 1996). [source-derived]
export const es = T => 6.1094 * Math.exp(17.625 * T / (T + 243.04));

// ---------- the Living Scene host ----------
export const DEFAULT_TAGS = {
  smokeSource: { x: 250, y: GROUND - 8 }, shelter: { x: 180, y: GROUND - 8, w: 100, h: 72 }, shelterTop: { x: 180, y: GROUND - 84 },
  warm: { x: 435, y: GROUND - 3, w: 110 }, rock: { x: 675, y: GROUND - 45, w: 70, h: 90, obstacle: true }, rockShade: { x: 736, y: GROUND - 8 },
  pond: { x: 865, y: GROUND, x0: 770, x1: 960 }, lantern: { x: 520, y: GROUND - 160 }
};

export class World {
  constructor({ seed = 7, tags = DEFAULT_TAGS } = {}) {
    this.seed = seed; this.t = 0; this.steps = 0; this.tags = tags;
    this.ctl = { wind: 0.154, dir: 1, gust: .4, temp: 14, spread: 6, sun: .35,   // scene conditions (the weather), set by the user
      clock: { on: false, hour: 12, dayLength: 120, swing: 6, mean: 14 } };       // day–night cycle: dayLength = real seconds per 24 h
    this.instances = []; this.channels = new Map(); this.blasts = []; this.gustBoost = 0; this.log = [];
    this.obstacles = Object.values(tags).filter(t => t.obstacle).map(t => ({ x: t.x - t.w / 2, w: t.w, h: t.h }));
  }
  addLog(who, msg) { this.log.push({ t: +this.t.toFixed(1), who, msg }); if (this.log.length > 5000) this.log.shift(); }   // session reaction record (export from the page)
  tag(name) { return this.tags[name] || null; }
  channel(name, persistent = false) { if (!this.channels.has(name)) this.channels.set(name, { grid: new Float32Array(GW * GH), obscures: 0, persistent }); return this.channels.get(name); }
  cellOf(x, y) { return [clamp(Math.floor(x / CELL), 0, GW - 1), clamp(Math.floor(y / CELL), 0, GH - 1)]; }
  density(name, x, y, reach = 0) { const ch = this.channels.get(name); if (!ch) return 0; const [i, j] = this.cellOf(x, y); if (!reach) return ch.grid[j * GW + i]; let m = 0; for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= 0; b++) { const ii = clamp(i + a, 0, GW - 1), jj = clamp(j + b, 0, GH - 1); m = Math.max(m, ch.grid[jj * GW + ii]); } return m; }
  // host physics (labelled in the docs): ground cooling when dim, a sun-warmed stone, Magnus humidity
  temperature(x, y) { const h = Math.max(0, GROUND - y), c = this.ctl, wm = this.tags.warm; let T = c.temp - 5 * (1 - c.sun) * Math.exp(-h / 90); if (wm) { const wx = (x - wm.x) / ((wm.w || 100) * .6); T += 7 * c.sun * Math.exp(-wx * wx) * Math.exp(-h / 55); } return T; }
  dewPoint(x, y, bonus = 0) { return this.ctl.temp - this.ctl.spread + bonus; }
  relHumidity(x, y, bonus = 0) { return es(this.dewPoint(x, y, bonus)) / es(this.temperature(x, y)); }
  influence(tagName, x, y, range = 160) { const t = this.tags[tagName]; if (!t) return 0; const h = Math.max(0, GROUND - y); const d = t.x0 !== undefined ? (x < t.x0 ? t.x0 - x : x > t.x1 ? x - t.x1 : 0) : Math.hypot(x - t.x, (y - t.y) * .5); return clamp(1 - d / range) * Math.exp(-h / 70); }
  wind(x, y) { let u = 0, v = 0; for (const f of this.instances) if (f.windAt) { const [a, b] = f.windAt(x, y); u += a; v += b; }
    for (const b of this.blasts) { const dx = x - b.x, dy = y - b.y, r = Math.hypot(dx, dy) || 1, age = this.t - b.t0; const a = b.amp * Math.exp(-(((r - 320 * age) / 70) ** 2)) * Math.exp(-age / 1.3); u += a * dx / r; v += a * dy / r; }
    return [u, v]; }
  disturbance(x, y) { let d = 0; for (const b of this.blasts) { const r = Math.hypot(x - b.x, y - b.y), age = this.t - b.t0; d = Math.max(d, Math.exp(-(((r - 320 * age) / 140) ** 2)) * Math.exp(-age / 2.5)); } return clamp(d + clamp(this.gustBoost) * .25); }
  visibility(x, y) { let o = 0; for (const [, ch] of this.channels) if (ch.obscures) { const [i, j] = this.cellOf(x, y); o += ch.obscures * ch.grid[j * GW + i]; } return clamp(1 - o); }
  light(x, y) { return this.ctl.sun * (.45 + .55 * this.visibility(x, y)); }
  blast(x = 500, y = GROUND - 30, amp = 260) { this.blasts.push({ x, y, t0: this.t, amp }); this.addLog('world', `blast at x=${Math.round(x)}`); }
  gust() { this.gustBoost = Math.max(this.gustBoost, 1.1); this.addLog('world', 'gust front'); }
  add(script, opts = {}) { const v = validateScript(script); if (!v.valid) throw new Error(`Script "${script && script.id}" is not valid: ${v.errors[0]}`); const inst = createInstance(script, this, opts); this.instances.push(inst); return inst; }
  remove(id) { const i = this.instances.findIndex(x => x.script.id === id); if (i >= 0) { const [inst] = this.instances.splice(i, 1); inst.dispose && inst.dispose(); } }
  get(id) { return this.instances.find(x => x.script.id === id); }
  // motion paths drawn by the author: a creature (or one individual) or a particle source follows the points.
  // Creatures still react: fleeing or landing overrides the path, then they return to it.
  pathTarget(id) { const [sid] = String(id).split('#'); const inst = this.get(sid); if (!inst) return null; if (inst.individuals) return inst.individuals.find(i => i.id === id) || inst.individuals[0]; return inst.script.type === 'particles' ? inst : null; }
  setPath(id, points, { loop = true } = {}) { const t = this.pathTarget(id); if (!t || !Array.isArray(points) || points.length < 2) return false; t.path = { points: points.map(p => [+p[0], +p[1]]), loop, i: 0, done: false }; this.addLog(t.name || t.script.name, `follows a drawn path (${points.length} points${loop ? ', looping' : ''})`); return true; }
  clearPath(id) { const t = this.pathTarget(id); if (t) { t.path = null; return true; } return false; }
  // sunlight from the hour: 0 at night, smooth twilight around 06:00 and 18:00, full at noon  [artistic curve]
  static sunAt(hour) { const e = Math.sin(Math.PI * (hour - 6) / 12); return Math.max(0, Math.min(1, (e + .08) / 1.08)) ** .8; }
  timeLabel() { const h = this.ctl.clock.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
  applyClock() { const c = this.ctl.clock; if (!c) return; this.ctl.sun = World.sunAt(c.hour); if (c.swing > 0) this.ctl.temp = c.mean + c.swing * Math.sin(2 * Math.PI * (c.hour - 9) / 24); }   // warmest mid-afternoon
  step() {
    this.t += DT; this.steps++;
    { const c = this.ctl.clock; if (c && c.on) { c.hour = (c.hour + 24 * DT / Math.max(5, c.dayLength)) % 24; this.applyClock(); } }
    this.gustBoost *= Math.exp(-DT / 2.2); this.blasts = this.blasts.filter(b => this.t - b.t0 < 6);
    for (const [, ch] of this.channels) if (!ch.persistent) ch.grid.fill(0);
    for (const order of ['force', 'particles', 'fire', 'structure', 'volume', 'object', 'creature']) for (const inst of this.instances) if (inst.script.type === order && inst.enabled) { inst.step(DT); inst.runCode && inst.runCode(DT); }
  }
  hash() { let h = 2166136261 >>> 0; const mix = n => { h ^= (Math.round(n * 1000) | 0) >>> 0; h = Math.imul(h, 16777619) >>> 0; };
    mix(this.steps); for (const [, ch] of this.channels) for (let k = 0; k < ch.grid.length; k += 7) mix(ch.grid[k]);
    for (const inst of this.instances) inst.hashInto && inst.hashInto(mix); return h.toString(16).padStart(8, '0'); }
}

// ---------- shared instance helpers ----------
function tendencyBase(script) { const out = {}; const defs = TYPES[script.type].tendencies; for (const k in defs) out[k] = script.tendencies && script.tendencies[k] ? script.tendencies[k].value : defs[k].default; return out; }
function applyReactions(script, base, name, senseOf) { let v = base[name]; for (const r of script.reactions || []) if (r.change.tendency === name) { const s = senseOf(r.when.sense); const hit = r.when.above !== undefined ? s > r.when.above : s < r.when.below; if (hit) v = r.change.times !== undefined ? v * r.change.times : v + r.change.plus; } return v; }
function pointOf(world, at) { if (Array.isArray(at)) return { x: at[0], y: at[1] }; const t = world.tag(at); return t ? { x: t.x, y: t.y } : { x: W / 2, y: GROUND - 10 }; }
// what a script can sense at a point (0..1 scaled, raw values kept)
export function senseAt(world, x, y, name) {
  switch (name) {
    case 'wind': { const [u, v] = world.wind(x, y); return clamp(Math.hypot(u, v) / WIND_CONST.senseFullScale); }
    case 'windUp': { const [, v] = world.wind(x, y); return clamp(-v / WIND_CONST.senseFullScale, -1, 1); }
    case 'temperature': return clamp((world.temperature(x, y) - 5) / 35);
    case 'humidity': return world.relHumidity(x, y);
    case 'visibility': return world.visibility(x, y);
    case 'light': return world.light(x, y);
    case 'disturbance': return world.disturbance(x, y);
    case 'ground': return y >= GROUND - 3 ? 1 : 0;
    default:
      if (name.startsWith('near:')) { const t = world.tag(name.slice(5)); return t ? clamp(1 - Math.hypot(x - t.x, y - t.y) / 320) : 0; }
      return world.density(name, x, y, 3);
  }
}
function createInstance(script, world, opts) {
  const make = { force: ForceEngine, particles: ParticleEngine, fire: FireEngine, structure: StructureEngine, volume: VolumeEngine, object: ObjectEngine, creature: CreatureEngine }[script.type];
  const inst = new make(script, world, mulberry32(strHash(world.seed + '|' + script.id + '|' + (opts.index || 0))));
  inst.enabled = opts.enabled !== false;
  inst.mix = opts.mix ?? 1;
  if (script.code && script.code.reviewed === true) attachCode(inst, world);
  return inst;
}
// optional reviewed code: runs after the engine each step with a restricted api. Not a security boundary — for your own reviewed code.
function attachCode(inst, world) {
  let fn; try { fn = new Function('api', 'self', 'dt', '"use strict";\n' + inst.script.code.source); } catch (e) { inst.codeError = 'code did not compile: ' + e.message; return; }
  const api = { sense: (x, y, n) => senseAt(world, x, y, n), emit: (ch, x, y, a) => { const g = world.channel(ch).grid; const [i, j] = world.cellOf(x, y); g[j * GW + i] = clamp(g[j * GW + i] + a); }, rand: inst.rng, log: m => world.addLog(inst.script.name, String(m).slice(0, 120)), get t() { return world.t; }, ground: GROUND, width: W };
  inst.runCode = dt => { if (inst.codeError) return; try { fn(api, inst.publicState ? inst.publicState() : inst, dt); } catch (e) { inst.codeError = 'code stopped: ' + e.message; world.addLog(inst.script.name, inst.codeError); } };
}

// ---------- force engine: shapes the wind field ----------
// Named wind constants. Every value was a literal in the code. Values are unchanged.
// Labels: ASSUMED = working value with no verified source; ARTISTIC = chosen for the look.
const WIND_CONST = {
  fullWindSpeed: 500,       // CALCULATED (10 Dec 2026, owner decision): wind control 1 = 10 m/s x 50 units/m = 500 units/s. Scene scale 50 units/m (V007), control 0..1 = 0..10 m/s (V035). Was 220 (assumed).
  senseFullScale: 220,      // ASSUMED: wind speed (units/s) a 'wind' sense reads as 1, i.e. 4.4 m/s at 50 units/m. Unchanged from the old literal so every sense threshold keeps its meaning.
  gustNoise: .45,           // ASSUMED: strength of the random gust term
  gustMin: -.7, gustMax: 1.2,   // ASSUMED: limits of the gust factor
  profileRefHeight: 150,    // ASSUMED: height (sim units) where the wind profile equals 1
  profileMin: .18, profileMax: 1.25,   // ASSUMED: limits of the height profile
  columnReach: 420,         // ARTISTIC: height (sim units) above which a rising/sinking column has no effect
  columnSpin: .2,           // ARTISTIC: sideways pull of a column relative to its vertical speed
  columnBaseHeight: 60,     // ARTISTIC: height below which the column pulls sideways
  wakeTopMargin: 40,        // ARTISTIC: how far above an obstacle the wake still acts (sim units)
  liftZoneBefore: -20, liftZoneAfter: 10, liftZoneTop: 5, liftZoneHeight: 70,   // ARTISTIC: where wind lifts over an obstacle
};
class ForceEngine {
  constructor(script, world, rng) { this.script = script; this.world = world; this.rng = rng; this.base = tendencyBase(script); this.g = 0; this.mode = script.setup.mode; }
  gauss() { const u = this.rng() || 1e-9, v = this.rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  step(dt) { const T = this.base, c = this.world.ctl; this.g += (-this.g / T.gustTime) * dt + Math.sqrt(dt) * this.gauss() * WIND_CONST.gustNoise * c.gust * T.gustAmount; this.g = clamp(this.g, WIND_CONST.gustMin, WIND_CONST.gustMax); }
  windAt(x, y) {
    if (!this.enabled) return [0, 0];
    const T = this.base, c = this.world.ctl;
    if (this.mode === 'column') { const at = this.script.setup.at ? pointOf(this.world, this.script.setup.at) : { x: this.script.setup.x }; const dx = (x - at.x) / T.columnRadius; const h = GROUND - y; if (h < 0 || h > WIND_CONST.columnReach) return [0, 0]; return [-dx * WIND_CONST.columnSpin * Math.abs(T.columnSpeed) * Math.exp(-dx * dx) * (h < WIND_CONST.columnBaseHeight ? 1 : 0), -T.columnSpeed * Math.exp(-dx * dx)]; }
    const h = Math.max(1, GROUND - y); const profile = clamp(Math.pow(h / WIND_CONST.profileRefHeight, T.shearExponent), WIND_CONST.profileMin, WIND_CONST.profileMax);
    let u = c.dir * c.wind * WIND_CONST.fullWindSpeed * profile * (1 + this.g + this.world.gustBoost), v = 0;
    for (const o of this.world.obstacles) {
      const top = GROUND - o.h, len = o.w * T.wakeLength, down = c.dir >= 0 ? x - (o.x + o.w) : o.x - x;
      if (len > 0 && down > 0 && down < len && y > top - WIND_CONST.wakeTopMargin) u *= (1 - T.wakeStrength) + T.wakeStrength * (down / len);
      const over = c.dir >= 0 ? x - o.x : o.x + o.w - x; if (over > WIND_CONST.liftZoneBefore && over < o.w + WIND_CONST.liftZoneAfter && y < top + WIND_CONST.liftZoneTop && y > top - WIND_CONST.liftZoneHeight) v -= T.liftOverObstacles * Math.abs(u);
    }
    const m = this.mix ?? 1; return [u * m, v * m];
  }
  hashInto(mix) { mix(this.g); }
  metric(name, arg) { if (name === 'windAt') { const [x, y] = arg.split(',').map(Number); return Math.hypot(...this.world.wind(x, y)); }
    if (name === 'wakeRatio') { const o = this.world.obstacles[0]; if (!o) return 1; const y = GROUND - 40, d = this.world.ctl.dir >= 0; const behind = Math.abs(this.world.wind(d ? o.x + o.w + 40 : o.x - 40, y)[0]), open = Math.abs(this.world.wind(d ? o.x - 120 : o.x + o.w + 120, y)[0]); return open ? behind / open : 1; } }
  inspect() { return { gust: +this.g.toFixed(2), mode: this.mode }; }
}

// ---------- particle engine: emitted parcels ----------
// Named particle constants. Every value was a literal in the code. Values are unchanged.
const PARTICLE_CONST = {
  emitCap: 1200, emitBacklogCap: 3,   // CONTROL: most parcels alive, and the most emissions carried over a step
  spawnSpreadX: 8,          // ARTISTIC: sideways scatter of a new parcel (sim units)
  spawnSpeedX: 20,          // ARTISTIC: sideways speed scatter of a new parcel
  spawnRise: 30, spawnRiseScatter: 30,   // ARTISTIC: starting upward speed of a new parcel
  sizeBase: .7, sizeScatter: .6,         // ARTISTIC: size scatter of a new parcel
  turbulenceX: 1.1, turbulenceY: .85,    // ASSUMED: sideways and vertical share of the turbulence term
  edgeMargin: 40,           // CONTROL: parcels are removed this far outside the scene
  groundDrag: .96,          // ASSUMED: sideways speed kept when a parcel touches the ground
  obstacleTopBand: 14, obstacleTopBounce: .3, obstacleSideBounce: .2,   // ASSUMED: parcel response to an obstacle
  pathFlowBase: 85, pathFlowTurbulence: .5, pathGuide: 1.8, pathPull: .45, pathPullAge: .15, pathRiseShare: .7,   // ARTISTIC: how a drawn path steers parcels
};
class ParticleEngine {
  constructor(script, world, rng) { this.script = script; this.world = world; this.rng = rng; this.base = tendencyBase(script); this.p = []; this.acc = 0; this.chName = script.writes.find(w => w !== 'wind' && w !== 'disturbance'); const ch = world.channel(this.chName); ch.obscures = Math.max(ch.obscures, this.base.obscures); }
  step(dt) {
    const T = this.base, w = this.world, R = this.rng, ch = w.channel(this.chName).grid;
    if (!this.src) this.src = { ...pointOf(w, this.script.setup.at) };
    // a drawn path is a flow guide: the source sits at the start and parcels are steered along the line, keeping their own turbulence
    const P = this.path; if (P && P.points.length > 1) { this.src.x = P.points[0][0]; this.src.y = P.points[0][1]; }
    const src = this.src;
    this.acc += T.emitRate * dt * (this.mix ?? 1); while (this.acc >= 1 && this.p.length < PARTICLE_CONST.emitCap) { this.acc--; this.p.push({ x: src.x + (R() - .5) * PARTICLE_CONST.spawnSpreadX, y: src.y, vx: (R() - .5) * PARTICLE_CONST.spawnSpeedX, vy: T.gravity > 0 ? 0 : -PARTICLE_CONST.spawnRise - R() * PARTICLE_CONST.spawnRiseScatter, th: T.heat, age: 0, size: T.size * (PARTICLE_CONST.sizeBase + R() * PARTICLE_CONST.sizeScatter) }); } this.acc = Math.min(this.acc, PARTICLE_CONST.emitBacklogCap);
    const sense = p => n => n === 'humidity' ? w.relHumidity(p.x, p.y) : senseAt(w, p.x, p.y, n);
    const hasR = (this.script.reactions || []).length > 0;
    for (let n = this.p.length - 1; n >= 0; n--) {
      const p = this.p[n]; p.age += dt;
      if (p.age > T.life || p.x < -PARTICLE_CONST.edgeMargin || p.x > W + PARTICLE_CONST.edgeMargin || p.y < -PARTICLE_CONST.edgeMargin) { this.p.splice(n, 1); continue; }
      const eff = k => hasR ? applyReactions(this.script, T, k, sense(p)) : T[k];
      const [wu, wv] = w.wind(p.x, p.y), fw = eff('followWind');
      p.th *= Math.exp(-dt / Math.max(.05, eff('heatDecay')));
      p.vx += (wu - p.vx) * (dt / fw) + (R() - .5) * T.turbulence * PARTICLE_CONST.turbulenceX * dt;
      p.vy += (wv - p.vy) * (dt / fw) - eff('buoyancy') * p.th * dt + T.gravity * dt + (R() - .5) * T.turbulence * PARTICLE_CONST.turbulenceY * dt;
      if (P && P.points.length > 1 && p.seg !== -1) { const pts = P.points; let best = null, bd = 1e9, bs = p.seg || 0;
        for (let k = Math.max(0, (p.seg || 0) - 1); k < Math.min(pts.length - 1, (p.seg || 0) + 3); k++) { const a0 = pts[k], b0 = pts[k + 1], ex = b0[0] - a0[0], ey = b0[1] - a0[1], L2 = ex * ex + ey * ey || 1; const u = Math.max(0, Math.min(1, ((p.x - a0[0]) * ex + (p.y - a0[1]) * ey) / L2)); const cx = a0[0] + u * ex, cy = a0[1] + u * ey, d = (p.x - cx) ** 2 + (p.y - cy) ** 2; if (d < bd) { bd = d; best = { cx, cy, ex, ey, L: Math.sqrt(L2), u }; bs = k; } }
        if (best) { p.seg = bs; if (bs === pts.length - 2 && best.u >= .999) p.seg = -1;   // past the end: free again
          else { const tx = best.ex / best.L, ty = best.ey / best.L, flow = PARTICLE_CONST.pathFlowBase + T.turbulence * PARTICLE_CONST.pathFlowTurbulence, guide = PARTICLE_CONST.pathGuide * dt, pull = PARTICLE_CONST.pathPull / (1 + p.age * PARTICLE_CONST.pathPullAge);   // weaker pull as it ages: the plume widens downstream
            p.vx += (tx * flow + (best.cx - p.x) * pull - p.vx) * guide; p.vy += (ty * flow + (best.cy - p.y) * pull - p.vy) * guide + eff('buoyancy') * p.th * dt * PARTICLE_CONST.pathRiseShare; } } }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y > GROUND - 2) { p.y = GROUND - 2; p.vy = -Math.abs(p.vy) * T.bounce; p.vx *= PARTICLE_CONST.groundDrag; }
      for (const o of w.obstacles) if (p.x > o.x && p.x < o.x + o.w && p.y > GROUND - o.h) { if (p.y - (GROUND - o.h) < PARTICLE_CONST.obstacleTopBand) { p.y = GROUND - o.h - 1; p.vy = -Math.abs(p.vy) * PARTICLE_CONST.obstacleTopBounce; } else { p.x = p.vx > 0 ? o.x - 1 : o.x + o.w + 1; p.vx *= -PARTICLE_CONST.obstacleSideBounce; } }
      const [i, j] = w.cellOf(p.x, p.y); ch[j * GW + i] = Math.min(1, ch[j * GW + i] + T.density);
    }
  }
  publicState() { return { particles: this.p, tendencies: this.base }; }
  hashInto(mix) { mix(this.p.length); for (let i = 0; i < this.p.length; i += 5) { mix(this.p[i].x); mix(this.p[i].y); } }
  metric(name) { const p = this.p.filter(q => q.age > 2); if (name === 'count') return this.p.length; if (!p.length) return 0; if (name === 'meanHeight') return p.reduce((a, q) => a + GROUND - q.y, 0) / p.length; if (name === 'meanX') return p.reduce((a, q) => a + q.x, 0) / p.length; }
  inspect() { return { parcels: this.p.length, channel: this.chName }; }
}

// ---------- volume engine: forms and fades in place ----------
// Named volume constants. Every value was a literal in the code. Values are unchanged.
const VOLUME_CONST = {
  nearInfluenceMin: .15,    // ASSUMED: below this influence a "near" volume (mist over a pond) fades away
  nearEvaporateExtra: .1,   // ASSUMED: extra evaporation rate outside the influence
  smoothing: .036,          // ARTISTIC: share of neighbour averaging per step (numerical smoothing)
};
class VolumeEngine {
  constructor(script, world, rng) { this.script = script; this.world = world; this.rng = rng; this.base = tendencyBase(script); this.chName = script.writes.find(w => w !== 'wind' && w !== 'disturbance'); const ch = world.channel(this.chName, true); ch.obscures = Math.max(ch.obscures, this.base.obscures); this.g = ch.grid; this.tmp = new Float32Array(GW * GH); this.mode = script.setup.mode; this.at = script.setup.at; }
  step(dt) {
    const T = this.base, w = this.world, sun = w.ctl.sun, G = this.g, hasR = (this.script.reactions || []).length > 0;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = (i + .5) * CELL, y = (j + .5) * CELL, k = j * GW + i; if (y > GROUND) { G[k] = 0; continue; }
      const inf = this.mode === 'near' ? w.influence(this.at, x, y) : 1; if (this.mode === 'near' && inf < VOLUME_CONST.nearInfluenceMin) { G[k] -= G[k] * (T.evaporate + VOLUME_CONST.nearEvaporateExtra) * dt; continue; }
      const RH = w.relHumidity(x, y, T.moistureBonus * (this.mode === 'near' ? inf : 0));
      const eff = n => hasR ? applyReactions(this.script, T, n, s => s === 'humidity' ? RH : senseAt(w, x, y, s)) : T[n];
      G[k] = clamp(G[k] + (eff('condense') * (this.mix ?? 1) * Math.max(0, RH - 1) - eff('evaporate') * Math.max(0, 1 - RH) * G[k] - eff('sunBurnOff') * sun * G[k] - (T.windMixing ? eff('windMixing') * Math.max(0, senseAt(w, x, y, 'wind') - eff('windMixingFrom')) * G[k] : 0)) * dt);
    }
    // drift with the wind, settle or lift, light smoothing; the ground is a zero-flux boundary
    const GR = Math.floor(GROUND / CELL) - 1, out = this.tmp, drift = T.driftScale, fall = T.settle;
    const g = (a, b) => { if (b > GR) b = GR; return (a < 0 || a >= GW || b < 0) ? 0 : G[b * GW + a]; };
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = (i + .5) * CELL, y = (j + .5) * CELL, [u, v] = w.wind(x, y);
      const sx = (x - u * drift * dt) / CELL - .5, sy = Math.min((y - (v * drift + fall) * dt) / CELL - .5, GR);
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const val = (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
      const nb = (g(i - 1, j) + g(i + 1, j) + g(i, j - 1) + g(i, j + 1)) / 4; out[j * GW + i] = val + (nb - val) * VOLUME_CONST.smoothing;
    }
    G.set(out);
  }
  publicState() { return { grid: this.g, tendencies: this.base }; }
  hashInto() { }
  metric(name, arg) { let tot = 0, low = 0, near = 0; for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const v = this.g[j * GW + i], x = (i + .5) * CELL, y = (j + .5) * CELL; tot += v; if (GROUND - y < 120) low += v; if (arg && this.world.influence(arg, x, y, 60) > .01) near += v; }
    if (name === 'total') return tot; if (name === 'lowFraction') return tot ? low / tot : 0; if (name === 'nearFraction') return tot ? near / tot : 0; }
  inspect() { let tot = 0; for (const v of this.g) tot += v; return { amount: +tot.toFixed(1), channel: this.chName }; }
}

// ---------- object engine: bodies pushed by forces ----------
// Named object constants for bodies with states. Labels: ASSUMED; ARTISTIC.
const OBJECT_CONST = {
  heatReach: 2.5,           // ASSUMED: a burning body's heat reaches this many body sizes
  smokePaint: .03,          // ARTISTIC: converts a state's smoke output to a paint value
};
class ObjectEngine {
  constructor(script, world, rng) { this.script = script; this.world = world; this.rng = rng; this.base = tendencyBase(script); const s = script.setup, [a, b] = s.area || [60, 940];
    this.bodies = Array.from({ length: s.count }, (_, n) => ({ id: n, x: a + rng() * (b - a), y: GROUND - 2, vx: 0, vy: 0, ang: rng() * 6.28, spin: 0, ground: true, ph: rng() * 6.28 }));
    // optional states (standard 1.1), one per body; without states the original burn logic is used
    if (script.states) for (const o of this.bodies) o.fsm = { state: script.initialState, tIn: 0, holds: [] }; }
  step(dt) {
    const T = this.base, w = this.world, R = this.rng, S = this.script.states;
    if (S) {   // 1. every body decides its next state from the CURRENT states of all bodies, then all apply together
      const burning = this.bodies.filter(o => S[o.fsm.state].writes && S[o.fsm.state].writes.heat);
      const next = this.bodies.map(o => {
        const sense = n => { if (n !== 'heat') return senseAt(w, o.x, o.y, n); let h = senseAt(w, o.x, o.y, 'heat'); for (const q of burning) { if (q === o) continue; const Rr = Math.max(CELL, T.size * OBJECT_CONST.heatReach), d2 = (o.x - q.x) ** 2 + (o.y - q.y) ** 2; h = Math.max(h, S[q.fsm.state].writes.heat * Math.exp(-d2 / (Rr * Rr))); } return clamp(h); };
        return stateNext(o.fsm, this.script.transitions || [], dt, { sense, prop: k => applyReactions(this.script, T, k, sense) });
      });
      this.bodies.forEach((o, i) => { if (stateApply(o.fsm, next[i]) && S[o.fsm.state].terminal) o.burnt = true; });
      for (const o of this.bodies) { const wr = S[o.fsm.state].writes; if (!wr) continue; if (wr.heat) paint(w, 'heat', o.x, o.y, wr.heat, Math.max(CELL, T.size * OBJECT_CONST.heatReach)); if (wr.smoke) paint(w, 'smoke', o.x, o.y, OBJECT_CONST.smokePaint * wr.smoke, T.size, true); }
    }
    for (const o of this.bodies) {
      if (S ? S[o.fsm.state].immobile : o.burnt) continue;
      const sense = n => senseAt(w, o.x, o.y, n), eff = k => applyReactions(this.script, T, k, sense);
      if (!S) { const hot = senseAt(w, o.x, o.y, 'heat'); o.burn = hot > eff('ignitionHeat') ? (o.burn || 0) + dt : Math.max(0, (o.burn || 0) - dt * .5); if (o.burn >= eff('burnTime')) { o.burnt = true; w.addLog(this.script.name, 'a body burned away'); continue; } }
      const [u, v] = w.wind(o.x, o.y - T.size * .5), rel = Math.hypot(u - o.vx, v - o.vy);
      if (o.ground) {
        if (rel > eff('liftThreshold')) { o.ground = false; o.vy = -(rel - eff('liftThreshold')) * .6 - 20 * R(); o.vx += u * .3; }
        else { o.vx *= Math.pow(1 - T.groundFriction, dt * 4); o.x += o.vx * dt; o.spin *= .9; }
      } else {
        const d = T.drag; o.vx += (u - o.vx) * d * dt; o.vy += (v - o.vy) * d * dt + T.gravity * dt - T.lift * Math.max(0, rel - eff('liftThreshold') * .6) * dt;
        o.ph += dt * 5; o.vx += Math.sin(o.ph) * T.flutter * dt * 4;
        o.spin += (rel / 220) * T.tumble * (R() - .4) * dt * 4; o.spin *= .98; o.ang += o.spin * dt;
        o.x += o.vx * dt; o.y += o.vy * dt;
        if (o.y >= GROUND - 2) { o.y = GROUND - 2; o.vy = 0; o.ground = true; }
      }
      for (const ob of w.obstacles) if (o.x > ob.x && o.x < ob.x + ob.w && o.y > GROUND - ob.h) { o.x = o.vx > 0 ? ob.x - 1 : ob.x + ob.w + 1; o.vx *= -.3; }
    }
    const air = this.bodies.filter(o => !o.ground && o.y < GROUND - 6).length; this.peakAir = Math.max(this.peakAir || 0, air);
    for (const o of this.bodies) {
      if (o.x < -20) o.x = W + 20; if (o.x > W + 20) o.x = -20;   // the scene is a window onto a wider world: bodies leaving one side come back on the other if (o.y < 10) { o.y = 10; o.vy = Math.abs(o.vy); }
    }
  }
  publicState() { return { bodies: this.bodies, tendencies: this.base }; }
  hashInto(mix) { for (const o of this.bodies) { mix(o.x); mix(o.y); } }
  metric(name, arg) { const b = this.bodies; if (name === 'inState') return b.filter(o => o.fsm && o.fsm.state === arg).length; if (name === 'airborne') return this.peakAir || 0; if (name === 'burnt') return b.filter(o => o.burnt).length; if (name === 'meanHeight') return b.reduce((a, o) => a + GROUND - o.y, 0) / b.length; if (name === 'meanX') return b.reduce((a, o) => a + o.x, 0) / b.length; }
  inspect() { return { bodies: this.bodies.length, airborne: this.metric('airborne') }; }
}

// ---------- shared state machine (version 1.1): used by structures (per part) and creatures (per individual) ----------
// A carrier is anything with { state, tIn, holds }. ctx gives sense(name) and prop(key) for that carrier.
function stateCond(c, ctx, carrier) {
  if (c.any) return c.any.some(x => stateCond(x, ctx, carrier));
  if (c.all) return c.all.every(x => stateCond(x, ctx, carrier));
  if (c.elapsedInState) { const e = c.elapsedInState; return carrier.tIn >= (Object.prototype.hasOwnProperty.call(e, 'atLeast') ? e.atLeast : ctx.prop(e.atLeastMaterial ?? e.atLeastProperty)); }
  const x = ctx.sense(c.sense), has = k => Object.prototype.hasOwnProperty.call(c, k);
  if (has('above')) return x > c.above; if (has('below')) return x < c.below;
  if (has('aboveMaterial')) return x > ctx.prop(c.aboveMaterial); if (has('belowMaterial')) return x < ctx.prop(c.belowMaterial);
  if (has('aboveProperty')) return x > ctx.prop(c.aboveProperty); return x < ctx.prop(c.belowProperty);
}
// Advances time in state, updates the hold timers and returns the state to move to (or null). Does not apply it.
function stateNext(carrier, transitions, dt, ctx) {
  carrier.tIn += dt;
  for (let i = 0; i < transitions.length; i++) {
    const t = transitions[i]; if (t.from !== carrier.state) continue;
    const on = stateCond(t.when, ctx, carrier); carrier.holds[i] = on ? (carrier.holds[i] || 0) + dt : 0;
    if (on && carrier.holds[i] >= (t.when.for || 0)) return t.to;
  }
  return null;
}
function stateApply(carrier, to) { if (to && to !== carrier.state) { carrier.state = to; carrier.tIn = 0; carrier.holds = []; return true; } return false; }

// ---------- structure engine: an entity made of parts with materials and states (version 1.1) ----------
// Named structure constants. Labels: ASSUMED = working value with no verified source; ARTISTIC = chosen for the look; CONTROL = numerical.
const STRUCT_CONST = {
  heatReach: 2.5,           // ASSUMED: a burning part's heat reaches this many part radii
  contactRange: 6,          // ASSUMED: sim units beyond touching at which a flaming neighbour counts as flame contact
  smokePaint: .03,          // ARTISTIC: converts a state's smoke output (0 to 1) to a paint value
  emberCap: 200,            // CONTROL: most embers alive per structure
  emberRiseMin: 40, emberRiseRange: 60, emberDrift: .35, emberFall: 25, emberCool: 2.5, emberHeat: .6, emberPaintRadius: 14,   // ASSUMED: same ember motion as the fire engine
  layoutBranchSide: .8, layoutBranchLift: .4,   // ARTISTIC: how branches sit on the trunk
};
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
class StructureEngine {
  constructor(script, world, rng) {
    this.script = script; this.world = world; this.rng = rng; this.base = {};
    const s = script.setup, mats = script.materials, R = rng, parts = [];
    const [ax, ay] = s.at, H = s.layout && s.layout.trunkHeight || 150;
    const byKind = {}; const order = script.parts;
    for (const kind of order) {
      byKind[kind.id] = [];
      for (let k = 0; k < kind.count; k++) {
        const parent = kind.attachedTo ? byKind[kind.attachedTo][k % byKind[kind.attachedTo].length] : null;
        let x, y, r;
        if (!parent) { const segH = H / kind.count; x = ax; y = ay - segH * (k + .5); r = clamp(segH * .5, 10, 22); }   // roots stack as segments so the base can scorch first
        else if (parent.kind === 'trunk' || parent.root) { const frac = .35 + .6 * (k + .5) / kind.count, side = k % 2 ? 1 : -1, L = 40 + R() * 30; x = ax + side * L * STRUCT_CONST.layoutBranchSide; y = ay - H * frac - L * STRUCT_CONST.layoutBranchLift; r = 12; }
        else { const side = (k % 2 ? 1 : -1) * (6 + R() * 14); x = parent.x + side; y = parent.y - 6 - R() * 10; r = parent.kind === 'branch' ? 9 : 12; }
        const p = { id: kind.id, kind: kind.kind, material: kind.material, idx: k, x, y, r, parent: parent ? parent.n : -1, root: !parent, state: script.initialState, tIn: 0, holds: [], ignitedAt: null, sway: 0, n: parts.length };
        parts.push(p); byKind[kind.id].push(p);
      }
    }
    this.parts = parts; this.t = 0; this.embers = []; this.emberAcc = 0; this.stateNames = Object.keys(script.states);
    this.mats = mats; this.trs = script.transitions || [];
  }
  // effective material property: base value, with every reaction whose condition holds at the part applied
  prop(p, key) {
    let v = this.mats[p.material][key].value;
    for (const r of this.script.reactions || []) {
      if (r.change.tendency !== key || !(r.change.material === '*' || r.change.material === undefined || r.change.material === p.material)) continue;
      const x = this.sense(p, r.when.sense), on = hasOwn(r.when, 'above') ? x > r.when.above : x < r.when.below;
      if (on) v = hasOwn(r.change, 'times') ? v * r.change.times : v + r.change.plus;
    }
    return v;
  }
  sense(p, name) {
    const w = this.world;
    if (name === 'heat') {
      let h = senseAt(w, p.x, p.y, 'heat');
      for (const q of this.parts) { if (q === p) continue; const wr = this.script.states[q.state].writes; if (!wr || !wr.heat) continue; const R = Math.max(CELL, q.r * STRUCT_CONST.heatReach), d2 = (p.x - q.x) ** 2 + (p.y - q.y) ** 2; h = Math.max(h, wr.heat * Math.exp(-d2 / (R * R))); }
      return clamp(h);
    }
    if (name === 'flameContact') {
      let c = 0;
      for (const inst of w.instances) { if (inst.script.type !== 'fire') continue; for (const q of inst.p) if (q.kind === 'flame' && (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (p.r + 4) ** 2) c += q.th; }
      for (const q of this.parts) if (q !== p && q.state === 'flaming' && (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (p.r + q.r + STRUCT_CONST.contactRange) ** 2) c += 1;
      return clamp(c);
    }
    if (name === 'emberLanding') {
      let c = 0;
      for (const inst of w.instances) { const list = inst.script.type === 'fire' ? inst.p : inst.embers; if (!list) continue; for (const q of list) if ((q.kind === undefined || q.kind === 'ember') && (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (p.r + 3) ** 2) c += q.th; }
      return clamp(c);
    }
    return senseAt(w, p.x, p.y, name);
  }
  ctxOf(p) { return { sense: n => this.sense(p, n), prop: k => this.prop(p, k) }; }
  step(dt) {
    const w = this.world, R = this.rng, S = this.script.states; this.t += dt;
    // 1. decide every part's next state from the CURRENT states of all parts (order does not matter)
    const next = [];
    for (const p of this.parts) {
      next.push(stateNext(p, this.trs, dt, this.ctxOf(p)));
      p.sway = clamp(senseAt(w, p.x, p.y, 'wind') * (1 - (this.mats[p.material].stiffness ? this.mats[p.material].stiffness.value : 0)));
    }
    this.parts.forEach((p, i) => { if (stateApply(p, next[i]) && p.ignitedAt === null && (p.state === 'smouldering' || p.state === 'flaming')) p.ignitedAt = this.t; });
    // 2. give off what the new state gives off: heat and smoke into the shared fields, embers as parcels
    for (const p of this.parts) {
      const d = S[p.state], wr = d.writes; if (!wr) continue;
      if (wr.heat) paint(w, 'heat', p.x, p.y, wr.heat, Math.max(CELL, p.r * STRUCT_CONST.heatReach));
      if (wr.smoke) paint(w, 'smoke', p.x, p.y, STRUCT_CONST.smokePaint * wr.smoke, p.r, true);
      if (d.spawns && d.spawns.embers) { p.emberAcc = (p.emberAcc || 0) + d.spawns.embers.rate * dt; while (p.emberAcc >= 1 && this.embers.length < STRUCT_CONST.emberCap) { p.emberAcc--; const [wu] = w.wind(p.x, p.y); this.embers.push({ kind: 'ember', x: p.x + (R() - .5) * 10, y: p.y, vx: (R() - .5) * 30 + wu * STRUCT_CONST.emberDrift, vy: -(STRUCT_CONST.emberRiseMin + R() * STRUCT_CONST.emberRiseRange), th: 1, age: 0, life: 5 * (.6 + R() * .8) }); } p.emberAcc = Math.min(p.emberAcc, 3); }
    }
    // 3. move and cool this structure's embers
    for (let n = this.embers.length - 1; n >= 0; n--) {
      const q = this.embers[n]; q.age += dt; if (q.age > q.life || q.x < -40 || q.x > W + 40) { this.embers.splice(n, 1); continue; }
      const [fu, fv] = w.wind(q.x, q.y); q.vx += (fu * .6 - q.vx) * dt / 1.6; q.vy += (fv * .4 - q.vy) * dt / 1.6 + STRUCT_CONST.emberFall * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      q.th *= Math.exp(-dt / (q.y >= GROUND - 4 ? q.life * STRUCT_CONST.emberCool : q.life * .8)); if (q.y > GROUND - 3) { q.y = GROUND - 3; q.vy = 0; q.vx *= Math.exp(-dt * 4); }
      if (q.th > .12) paint(w, 'heat', q.x, q.y, STRUCT_CONST.emberHeat * q.th, STRUCT_CONST.emberPaintRadius, true);
    }
  }
  publicState() { return { parts: this.parts, embers: this.embers }; }
  hashInto(mix) { for (const p of this.parts) { mix(this.stateNames.indexOf(p.state)); mix(Math.round(p.tIn * 10)); } mix(this.embers.length); }
  metric(name, arg) {
    const a = String(arg || '').split(':');
    if (name === 'partsInState') return this.parts.filter(p => p.id === a[0] && p.state === a[1]).length;
    if (name === 'partsBurning') return this.parts.filter(p => p.state === 'flaming' || p.state === 'smouldering').length;
    if (name === 'partsIgnited') return this.parts.filter(p => p.ignitedAt !== null).length;
    if (name === 'baseIgnited') { const l = this.parts.filter(p => p.id === a[0]); if (!l.length) return 0; return l.reduce((u, p) => p.y > u.y ? p : u).ignitedAt !== null ? 1 : 0; }
    if (name === 'baseBeforeTop') { const l = this.parts.filter(p => p.id === a[0]); if (l.length < 2) return 0; const lo = l.reduce((u, p) => p.y > u.y ? p : u), hi = l.reduce((u, p) => p.y < u.y ? p : u); return lo.ignitedAt !== null && (hi.ignitedAt === null || lo.ignitedAt < hi.ignitedAt) ? 1 : 0; }
    if (name === 'ignitedBefore') { const first = id => { const t = this.parts.filter(p => p.id === id && p.ignitedAt !== null).map(p => p.ignitedAt); return t.length ? Math.min(...t) : Infinity; }; const x = first(a[0]), y = first(a[1]); return x < y ? 1 : 0; }
    if (name === 'swayRatio') { const m = id => { const l = this.parts.filter(p => p.id === id); return l.length ? l.reduce((u, p) => u + p.sway, 0) / l.length : 0; }; const d = m(a[1]); return d > 0 ? m(a[0]) / d : 0; }
  }
  inspect() { const c = {}; for (const p of this.parts) c[p.state] = (c[p.state] || 0) + 1; return { parts: this.parts.length, states: c, embers: this.embers.length }; }
}

// ---------- fire engine: fuel, flames, embers, heat and smoke. Reacts to wind, humidity and what it touches ----------
// Writes two shared fields: 'heat' (warms what is near, lets light bodies scorch) and 'smoke' (joins the smoke channel).
function paint(w, name, x, y, amt, radius, add = false) {
  const G = w.channel(name).grid, r = Math.max(CELL, radius), Rc = Math.ceil(r / CELL), [ci, cj] = w.cellOf(x, y);
  for (let a = -Rc; a <= Rc; a++) for (let b = -Rc; b <= Rc; b++) {
    const i = ci + a, j = cj + b; if (i < 0 || j < 0 || i >= GW || j >= GH) continue;
    const v = amt * Math.exp(-((a * CELL) ** 2 + (b * CELL) ** 2) / (r * r)), k = j * GW + i;
    G[k] = add ? Math.min(1, G[k] + v) : Math.max(G[k], v);
  }
}
// Named fire constants. Every value here was a literal in the step code. Values are unchanged.
// Labels: ASSUMED = working value with no verified source; ARTISTIC = chosen for the look.
const FIRE_CONST = {
  humidityThreshold: .55,   // ASSUMED: ambient RH where damping starts
  humiditySpan: .6,         // ASSUMED: RH range over which damping rises to full
  windBurnFactor: .3,       // ASSUMED: extra burn per unit of normalised wind
  smoulderFuel: .25,        // ASSUMED: fuel fraction below which the fire smoulders
  outFuel: .02,             // ASSUMED: fuel fraction below which the fire is out
  smoulderLive: .35,        // ASSUMED: share of heat still given off while smouldering
  smokePerYield: .03,       // ASSUMED: converts smokeYield to a paint value (unit undefined; see Register P21)
  buoyancyScale: .35,       // ASSUMED: share of buoyancy applied to flame parcels (see Register P10)
  emberCoolGround: 2.5,     // ASSUMED: ember cooling time on the ground, as a multiple of emberLife
  emberCoolAir: .8,         // ASSUMED: ember cooling time in air, as a multiple of emberLife
  emberSizeMin: 1.6,        // ARTISTIC: smallest ember drawn (px)
  emberSizeRange: 2,        // ARTISTIC: extra random ember size (px)
  emberPaintRadius: 14,     // ARTISTIC: radius of the heat an ember gives (sim px)
};
// Burn curve helpers: curve = [[fraction burned, HRR / peak HRR], ...] in increasing fraction order.
const curveAt = (c, f) => { if (f <= c[0][0]) return c[0][1]; for (let i = 1; i < c.length; i++) if (f <= c[i][0]) { const [f0, s0] = c[i - 1], [f1, s1] = c[i]; return s0 + (s1 - s0) * (f - f0) / (f1 - f0); } return c[c.length - 1][1]; };
// Time factor H = integral of 1 / shape over burned fraction a..b. Burn time from a to b = fuel mass / peak mass loss × H.
const curveTimeFactor = (c, a, b) => { const n = 2000; let h = 0; for (let i = 0; i < n; i++) { const f = a + (b - a) * (i + .5) / n; h += (b - a) / n / Math.max(curveAt(c, f), 1e-3); } return h; };
class FireEngine {
  constructor(script, world, rng) {
    this.script = script; this.world = world; this.rng = rng; this.base = tendencyBase(script); this.mix = 1;
    const s = script.setup || {};
    this.src = { ...pointOf(world, s.at || 'smokeSource') };
    this.fuel = clamp(s.fuel ?? 1, 0, 1); this.stage = this.fuel > .02 ? 'flame' : 'out';
    this.diameter = s.diameter ?? null;              // m. Effective fire diameter (Heskestad). Needed for the flame length.
    this.heatOfCombustion = s.heatOfCombustion ?? null; // kJ/kg. Effective heat of combustion. Needed to turn mass loss into kW.
    this.pxPerMetre = s.pxPerMetre ?? null;          // render setting: pixels per metre (ASSUMED until set from the Studio camera)
    this.flameLengthM = 0; this.flameRenderPx = 0;   // physical flame length (m) and the height it implies in simulation units
    this.launchGain = null; this.tipEma = null;      // mass-model fires only: launch speed is steered so the visible tip follows the physical length
    this.fuelMass = s.fuelMass ?? null;   // kg. If given, fuel is burned by mass (massLossRate, kg/s); otherwise by the fraction burnRate.
    // Measured burn shape (optional): mass loss follows HRR/peak against fraction burned. massLossRate is then the AVERAGE rate.
    this.burnCurve = Array.isArray(s.burnCurve) && s.burnCurve.length > 1 ? s.burnCurve : null;
    this.ignitionFraction = s.ignitionFraction ?? .005;   // ASSUMED: share of fuel already involved at ignition (the curve is near zero at 0)
    this.curveH = this.burnCurve ? curveTimeFactor(this.burnCurve, this.ignitionFraction, 1 - FIRE_CONST.outFuel) : null;
    this.massLossNow = 0; this.Qkw = 0; this.Qpeak = 0; this.heskestadValid = false;
    // optional life-cycle states (standard 1.1): stages driven by the fire's own quantities (self:...) instead of fixed fuel thresholds
    if (script.states) { this.fsm = { state: script.initialState, tIn: 0, holds: [] }; this.visited = [script.initialState]; }
    this.peakFraction = this.burnCurve ? this.burnCurve.reduce((m, p) => p[1] > m[1] ? p : m)[0] : 0;   // burned fraction where the measured curve peaks
    this.heatNow = 0; this.damp = 0; this.p = []; this.acc = 0; this.emberAcc = 0;
    this.flameScale = 1;   // RENDER ONLY: set from the element mixer. Scales how the flame is drawn, never the physics.
    this.clock = 0;        // seconds, for the flicker
    const sm = world.channel('smoke'); sm.obscures = Math.max(sm.obscures, .2);
  }
  step(dt) {
    const T = this.base, w = this.world, R = this.rng, src = this.src, mix = this.mix ?? 1, hasR = (this.script.reactions || []).length > 0;
    const [wu, wv] = w.wind(src.x, src.y - 8), wind = clamp(Math.hypot(wu, wv) / WIND_CONST.senseFullScale), RH = w.relHumidity(src.x, src.y);
    this.damp = clamp((RH - FIRE_CONST.humidityThreshold) / FIRE_CONST.humiditySpan) * T.humidityDamp;
    const sense = n => n === 'humidity' ? RH : n === 'wind' ? wind : senseAt(w, src.x, src.y, n);
    const eff = k => hasR ? applyReactions(this.script, T, k, sense) : T[k];
    // 1. burn: fuel is used up faster in wind, and only when it has any left
    if (this.fuel > 0) {
      const windUse = 1 + wind * FIRE_CONST.windBurnFactor;
      if (this.fuelMass && this.burnCurve) {
        // measured shape: mass loss = peak × shape(fraction burned). Peak is set so the AVERAGE rate equals massLossRate.
        const peak = T.massLossRate * this.curveH, burned = Math.max(1 - this.fuel, this.ignitionFraction);
        this.massLossNow = peak * curveAt(this.burnCurve, burned) * mix * windUse * (1 - this.damp);   // kg/s; wind and damping factors are ASSUMED
        this.fuel = Math.max(0, this.fuel - this.massLossNow * dt / this.fuelMass);
        this.Qpeak = peak * (this.heatOfCombustion || 0);
      } else this.fuel = this.fuelMass ? Math.max(0, this.fuel - T.massLossRate * mix * windUse * dt / this.fuelMass)   // mass model: kg/s over the fuel mass
                                       : Math.max(0, this.fuel - T.burnRate * mix * windUse * dt);                       // fraction model (unchanged)
    }
    if (!this.fsm) this.stage = this.fuel <= FIRE_CONST.outFuel ? 'out' : this.fuel < FIRE_CONST.smoulderFuel ? 'smoulder' : 'flame';
    else this.stage = this.fsm.state;
    const live = this.fsm ? (this.fsm.state === 'out' ? 0 : 1) : this.stage === 'flame' ? 1 : this.stage === 'smoulder' ? FIRE_CONST.smoulderLive : 0;
    // Physical flame length (Heskestad, source-derived equation; inputs are assumed for the campfire).
    // Q (kW) = live × mass loss rate (kg/s) × heat of combustion (kJ/kg). L (m) = 0.235·Q^(2/5) − 1.02·D.
    if (this.fuelMass && this.diameter && this.heatOfCombustion) {
      const Qkw = this.burnCurve ? (this.fuel > 0 ? this.massLossNow * this.heatOfCombustion : 0)
                                 : live * mix * (1 - this.damp) * T.massLossRate * this.heatOfCombustion;   // (1 − damp): ASSUMED humidity damping (Register P22)
      this.Qkw = Qkw;
      // Heskestad stated range: 0.12 < Q* < 1.2e4, Q* = Q / (rho cp T sqrt(g) D^(5/2)) with ambient air 1.204 kg/m3, 1.005 kJ/kg K, 293 K.
      const Qstar = Qkw / (1.204 * 1.005 * 293 * Math.sqrt(9.81) * Math.pow(this.diameter, 2.5));
      this.heskestadValid = Qstar > .12 && Qstar < 1.2e4;
      this.flameLengthM = this.heskestadValid ? Math.max(0, 0.235 * Math.pow(Qkw, 0.4) - 1.02 * this.diameter) : 0;
      this.flameRenderPx = this.pxPerMetre ? this.flameLengthM * this.pxPerMetre : 0;
    }
    // Mass-model fires: heat follows the same constant mass loss as Q (no fuel-fraction factor), so heat and flame length agree.
    // Fraction-model fires (test fire): heat falls with the fuel fraction, as before.
    const heat = this.burnCurve && this.Qpeak > 0 ? clamp(this.Qkw / this.Qpeak, 0, 1)   // curve fires: heat = Q / Q-peak, a ratio of real heat release
               : clamp(live * (this.fuelMass ? 1 : this.fuel) * eff('heatIntensity') * (1 - this.damp) * mix, 0, 1);
    this.heatNow = heat;
    if (this.fsm) {   // life-cycle stage from the fire's own state; applied for the next step
      const self = { heatRatio: this.Qpeak > 0 ? this.Qkw / this.Qpeak : 0, burnedFraction: 1 - this.fuel, pastPeak: 1 - this.fuel >= this.peakFraction ? 1 : 0, inFlameRange: this.heskestadValid ? 1 : 0, fuel: this.fuel };
      const to = stateNext(this.fsm, this.script.transitions || [], dt, { sense: n => n.startsWith('self:') ? self[n.slice(5)] : senseAt(w, src.x, src.y, n), prop: () => 0 });
      if (stateApply(this.fsm, to)) { this.visited.push(to); w.addLog(this.script.name, 'stage: ' + to); }
    }
    // 2. heat and smoke go into the shared fields
    this.clock += dt;
    const fs = 1 + eff('flickerDepth') * Math.sin(2 * Math.PI * eff('flickerHz') * this.clock);   // flicker: deterministic pulse of the flame height. The visual flame-size control (this.flameScale) is render-only and does not enter the physics.
    if (heat > .01) paint(w, 'heat', src.x, src.y - 4, heat, eff('heatRadius') * fs);
    if (live > 0) paint(w, 'smoke', src.x, src.y - 12, FIRE_CONST.smokePerYield * eff('smokeYield') * live * mix, eff('heatRadius') * .8, true);
    // 3. flames: hot parcels that rise, lean with the wind and die young
    this.acc += heat * eff('flameParcelRate') * dt;
    while (this.acc >= 1 && this.p.length < 900) {
      if (this.flameRenderPx > 0 && this.launchGain === null) this.launchGain = this.flameRenderPx;   // start near where the steering settles (gain ≈ target height), then steer
      const launch = this.launchGain !== null ? this.launchGain : eff('flameLaunchScale');   // once steering has started, keep its value outside the Heskestad range
      this.acc--; const H = launch * (.3 + .7 * heat) * fs, sp = H * (1.1 + R() * .7);
      this.p.push({ kind: 'flame', x: src.x + (R() - .5) * 16, y: src.y - 2, vx: (R() - .5) * 14, vy: -sp, th: clamp(heat * (.75 + R() * .25)), age: 0, life: .35 + H / 120 * (.7 + R() * .5), size: 5 + H * .11 * (.6 + R() * .6) });
    }
    if (this.acc > 3) this.acc = 3;
    // 4. embers: thrown up on the wind, they fall, settle and keep glowing
    this.emberAcc += heat * eff('emberRate') * dt;
    while (this.emberAcc >= 1) {
      this.emberAcc--;
      this.p.push({ kind: 'ember', x: src.x + (R() - .5) * 24, y: src.y - 18, vx: (R() - .5) * 30 + wu * .35, vy: -(40 + R() * 60), th: 1, age: 0, life: eff('emberLife') * (.6 + R() * .8), size: FIRE_CONST.emberSizeMin + R() * FIRE_CONST.emberSizeRange });
    }
    if (this.emberAcc > 3) this.emberAcc = 3;
    // 5. move and cool every parcel
    for (let n = this.p.length - 1; n >= 0; n--) {
      const q = this.p[n]; q.age += dt;
      if (q.age > q.life || q.y < -40 || q.x < -60 || q.x > W + 60) { this.p.splice(n, 1); continue; }
      const [fu, fv] = w.wind(q.x, q.y), flame = q.kind === 'flame', onGround = q.y >= GROUND - 4;
      if (flame) { q.vx += (fu * eff('windLean') * 1.1 - q.vx) * dt / .12 + (R() - .5) * eff('turbulence') * dt; q.vy -= eff('buoyancy') * dt * FIRE_CONST.buoyancyScale; }
      else { q.vx += (fu * .6 - q.vx) * dt / 1.6; q.vy += (fv * .4 - q.vy) * dt / 1.6 + 25 * dt; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      const tau = flame ? .3 : onGround ? eff('emberLife') * FIRE_CONST.emberCoolGround : eff('emberLife') * FIRE_CONST.emberCoolAir;
      q.th *= Math.exp(-dt / tau);
      if (q.y > GROUND - 3) { q.y = GROUND - 3; q.vy = 0; q.vx *= Math.exp(-dt * 4); }
      if (!flame && q.th > .12) paint(w, 'heat', q.x, q.y, eff('emberHeat') * q.th, FIRE_CONST.emberPaintRadius, true);
    }
    // Visible flame tip: 95th-percentile height of live flame parcels, averaged over about 1 s.
    // ASSUMED mapping: this tip height is treated as the Heskestad mean flame height (50% intermittency).
    if (this.flameRenderPx > 0) {
      const hs = []; for (const q of this.p) if (q.kind === 'flame') hs.push(src.y - q.y);
      hs.sort((a, b) => a - b);
      const tip = hs.length >= 5 ? hs[Math.min(hs.length - 1, Math.floor(hs.length * .95))] : (hs.length ? hs[hs.length - 1] : 0);
      this.tipEma = this.tipEma === null ? tip : this.tipEma + (tip - this.tipEma) * Math.min(1, dt / 1.0);
      // steer the launch speed so the visible tip follows the physical length (slow, bounded); only with enough flames to measure
      if (hs.length >= 5 && this.launchGain !== null) this.launchGain = clamp(this.launchGain * Math.exp(.8 * dt * (this.flameRenderPx - this.tipEma) / this.flameRenderPx), 5, 400);
    }
    if (this.p.length > 900) this.p.splice(0, this.p.length - 900);
  }
  publicState() { return { parcels: this.p, fuel: this.fuel, stage: this.stage, tendencies: this.base }; }
  hashInto(mix) { mix(this.fuel); mix(this.p.length); for (let i = 0; i < this.p.length; i += 4) { mix(this.p[i].x); mix(this.p[i].y); } }
  metric(name, arg) {
    const fl = this.p.filter(q => q.kind === 'flame' && q.age > .05);
    if (name === 'fuel') return this.fuel;
    if (name === 'everInState') return this.visited && this.visited.includes(arg) ? 1 : 0;
    if (name === 'allStagesInOrder') { if (!this.visited) return 0; const trs = this.script.transitions || [], n = Object.keys(this.script.states).length, v = this.visited;   // every state visited once, each step along a defined transition
      return v.length === n && new Set(v).size === n && v.every((s, i) => i === 0 || trs.some(t => t.from === v[i - 1] && t.to === s)) ? 1 : 0; }
    if (name === 'flameLengthM') return this.flameLengthM;
    if (name === 'flameRenderPx') return this.flameRenderPx;
    if (name === 'flameTipPx') return this.tipEma ?? 0;
    if (name === 'heatReleaseKW') return this.Qkw;
    if (name === 'massLossRateNow') return this.massLossNow;
    if (name === 'heskestadValid') return this.heskestadValid ? 1 : 0;
    if (name === 'flameTipRatio') return this.flameRenderPx > 0 && this.tipEma !== null ? this.tipEma / this.flameRenderPx : 0;
    if (name === 'flameHeight') return fl.length ? fl.reduce((a, q) => a + (this.src.y - q.y), 0) / fl.length : 0;
    if (name === 'embers') return this.p.filter(q => q.kind === 'ember').length;
    if (name === 'leanX') return fl.length ? fl.reduce((a, q) => a + (q.x - this.src.x), 0) / fl.length : 0;
  }
  inspect() { return { stage: this.stage, fuel: +this.fuel.toFixed(2), parcels: this.p.length, heat: +this.heatNow.toFixed(2) }; }
}

// ---------- creature engine: senses, scores behaviours with the shared core, moves ----------
const selector = new UtilitySelector({ switchMargin: .055 });
class CreatureEngine {
  constructor(script, world, rng) {
    this.script = script; this.world = world; this.rng = rng; this.base = tendencyBase(script); const s = script.setup;
    const tr = s.traits || {}, pick = k => { const r = tr[k] || [.5, .5]; return +(r[0] + rng() * (r[1] - r[0])).toFixed(2); };
    const at = pointOf(world, s.at || [W / 2, GROUND - 8]), air = s.locomotion === 'air';
    this.profile = this.buildProfile();
    this.individuals = Array.from({ length: s.count }, (_, n) => ({
      id: `${script.id}#${n + 1}`, name: s.count > 1 ? `${script.name.replace(/s$/, '')} ${n + 1}` : script.name,
      x: at.x + (rng() - .5) * (s.spread || 0), y: air ? clamp(at.y + (rng() - .5) * (s.spread || 0) * .6, 40, GROUND - 20) : GROUND - 8,
      traits: { caution: pick('caution'), reactivity: pick('reactivity'), curiosity: pick('curiosity') },
      state: { energy: .72, ticks: 0, lastBehaviour: null }, sens: 0, startled: false, history: [], last: null, behaviourId: null, switchStep: 0, prevId: null, waypoint: null, threatAt: null, phase: n * 1.7, vx: 0,
      core: new EntityIntelligenceCore({ profile: this.profile, decisionStrategy: selector, entityName: script.name })
    }));
    for (const ind of this.individuals) ind.x = clamp(ind.x, 20, W - 20);
    // optional states (standard 1.1): each individual carries its own state; behaviours can read it as state:<name>
    this.stateNames = script.states ? Object.keys(script.states) : [];
    if (script.states) for (const ind of this.individuals) ind.fsm = { state: script.initialState, tIn: 0, holds: [], enteredAt: {} };
  }
  buildProfile() {
    const s = this.script, termVal = (t, i) => { let v = (t.inputs || [t.input]).reduce((a, k) => a * (i[k] ?? 0), 1); if (t.invert) v = 1 - v; if (t.above !== undefined) v = Math.max(0, v - t.above); return v * t.weight; };
    return {
      id: s.id, name: s.name, autonomyTier: 3,
      perception: [w => ({ key: 'all', value: w })],
      interpret(ps) { return { ...ps[0].value }; },
      behaviours: s.behaviours.map(b => ({ id: b.id, label: b.label, intent: b.id })),
      scoreBehaviour(b, i) { const d = s.behaviours.find(x => x.id === b.id); return d.base + (d.terms || []).reduce((a, t) => a + termVal(t, i), 0); },
      updateState(st, b) { const mv = (s.behaviours.find(x => x.id === b.id).move || {}).mode; return { ...st, ticks: st.ticks + 1, lastBehaviour: b.id, energy: clamp(st.energy + (mv === 'hold' || mv === 'land' || mv === 'toward' ? .004 : -.002), .1, 1) }; }
    };
  }
  senses(ind) {
    const w = this.world, s = this.script, T = this.base, o = {};
    for (const n of s.senses) o[n] = senseAt(w, ind.x, ind.y, n);
    const dist = w.disturbance(ind.x, ind.y); const smoke = (s.senses.includes('smoke') ? w.density('smoke', ind.x, ind.y, 3) : 0);
    o.disturbance = dist; o.threat = clamp(Math.max(dist * T.threatFromDisturbance, smoke * T.threatFromSmoke));
    const react = clamp(ind.traits.reactivity + ind.sens);
    o.risk = clamp(o.threat * (.6 + react * .9)); o.windLoad = clamp((o.wind ?? senseAt(w, ind.x, ind.y, 'wind')) * (.7 + ind.traits.caution * .6));
    o.cover = senseAt(w, ind.x, ind.y, 'near:shelter'); o.energy = ind.state.energy; Object.assign(o, ind.traits);
    return o;
  }
  threatOrigin(ind) { let best = null, bd = 1e9; for (const b of this.world.blasts) { const d = Math.abs(b.x - ind.x); if (d < bd) { bd = d; best = b.x; } } if (best !== null) return best;
    const ch = this.world.channels.get('smoke'); if (!ch) return null; let sx = 0, n = 0; for (let i = 0; i < GW; i++) for (let j = 0; j < GH; j++) { const v = ch.grid[j * GW + i]; if (v > .2 && Math.abs((i + .5) * CELL - ind.x) < 200) { sx += (i + .5) * CELL * v; n += v; } } return n ? sx / n : null; }
  step(dt) {
    const w = this.world, T = this.base, s = this.script, every = Math.max(1, Math.round(T.decideEvery / DT)), dwell = Math.round(T.minimumDwell / DT), air = s.setup.locomotion === 'air';
    for (const ind of this.individuals) {
      ind.sens = Math.max(0, ind.sens - .003 * dt);
      const sn = this.senses(ind);
      if (ind.fsm) {   // states move first, from what the individual senses now; then they feed its decision as state:<name>
        const to = stateNext(ind.fsm, s.transitions || [], dt, { sense: n => sn[n] ?? senseAt(w, ind.x, ind.y, n), prop: () => 0 });
        if (stateApply(ind.fsm, to)) { ind.fsm.enteredAt[to] = w.t; w.addLog(ind.name, `state: ${to}`); }
        for (const n of this.stateNames) sn['state:' + n] = ind.fsm.state === n ? 1 : 0;
      }
      if (sn.disturbance > .35 && !ind.startled) { ind.startled = true; ind.sens = Math.min(.4, ind.sens + T.startleSensitisation); w.addLog(ind.name, `startled; reactivity +${T.startleSensitisation}`); }
      if (sn.disturbance < .08) ind.startled = false;
      const canDecide = !ind.last || (w.steps % every === 0 && (w.steps - ind.switchStep >= dwell || sn.threat > (ind.last.snapshot.threat || 0) + .25));
      if (canDecide) {
        const tick = ind.core.tick(sn, ind.state); ind.state = tick.execution.nextState; ind.last = { ...tick, snapshot: sn };
        const b = tick.execution.behaviour; ind.behaviourId = b.id; if (b.id !== ind.prevId) { ind.switchStep = w.steps; ind.prevId = b.id; }
        if (!ind.history.length || ind.history.at(-1).behaviour !== b.id) { ind.history.push({ t: +w.t.toFixed(1), behaviour: b.id, label: b.label, why: `threat ${sn.threat.toFixed(2)}, wind ${(sn.wind ?? 0).toFixed(2)}` }); if (ind.history.length > 40) ind.history.shift(); w.addLog(ind.name, b.label.toLowerCase()); }
        const mv = (s.behaviours.find(x => x.id === b.id).move) || {};
        if (mv.mode === 'away') ind.threatAt = this.threatOrigin(ind);
        if (mv.mode === 'wander' && (!ind.waypoint || Math.hypot(ind.waypoint[0] - ind.x, ind.waypoint[1] - ind.y) < 10)) ind.waypoint = air ? [clamp(ind.x + (this.rng() - .5) * 260, 40, W - 40), GROUND - 60 - this.rng() * 240] : [60 + this.rng() * (W - 120), GROUND - 8];
      }
      const mv = (s.behaviours.find(x => x.id === ind.behaviourId) || {}).move || { mode: 'hold' };
      const speed = applyReactions(s, T, 'speed', n => sn[n] ?? senseAt(w, ind.x, ind.y, n)) * (mv.speed || 1);
      if (T.windDrag > 0 && mv.mode !== 'land') { const [u, v] = w.wind(ind.x, ind.y); ind.x += u * T.windDrag * dt; if (air) ind.y += v * T.windDrag * dt; }
      else if (T.windDrag > 0) { const [u] = w.wind(ind.x, ind.y); ind.x += u * T.windDrag * .08 * dt; }
      ind.phase += dt * 11;
      let tx = ind.x, ty = ind.y;
      const P = ind.path, followPath = P && !P.done && mv.mode !== 'away' && mv.mode !== 'land';
      if (followPath) { const pt = P.points[P.i]; tx = pt[0]; ty = air ? pt[1] : GROUND - 8; if (Math.hypot(tx - ind.x, air ? ty - ind.y : 0) < 10) { P.i++; if (P.i >= P.points.length) { if (P.loop) P.i = 0; else { P.i = P.points.length - 1; P.done = true; } } } }
      else if (mv.mode === 'toward') { const t = w.tag(mv.target) || { x: ind.x, y: ind.y }, n = this.individuals.length, k = this.individuals.indexOf(ind), gap = Math.max(14, (T.personalSpace || 20) * 1.3);   // each takes its own spot around the target
        tx = t.x + (k - (n - 1) / 2) * gap; ty = air ? t.y - (k % 2) * gap * .5 : GROUND - 8; }
      else if (mv.mode === 'orbit') { const t = w.tag(mv.target) || { x: ind.x, y: ind.y }; tx = t.x + Math.cos(ind.phase * .4) * 36; ty = air ? t.y + Math.sin(ind.phase * .4) * 20 : GROUND - 8; }
      else if (mv.mode === 'away') { const ox = ind.threatAt ?? ind.x - 1; tx = clamp(ox > ind.x ? ind.x - 220 : ind.x + 220, 30, W - 30); ty = air ? 90 : GROUND - 8; }
      else if (mv.mode === 'wander' && ind.waypoint) { [tx, ty] = ind.waypoint; }
      else if (mv.mode === 'land') { ty = GROUND - 5; }
      const dx = tx - ind.x, dy = ty - ind.y, d = Math.hypot(dx, dy);
      if (d > 2) { const st = Math.min(speed * dt, d); ind.x += dx / d * st; ind.y += dy / d * st; ind.vx = dx / d * speed; } else ind.vx = 0;
      ind.x = clamp(ind.x, 10, W - 10); ind.y = air ? clamp(ind.y, 20, GROUND - 3) : GROUND - 8;
    }
    this.separate(dt);
  }
  // personal space: every individual keeps its distance from all other creatures (any script). Ground creatures separate sideways.
  separate(dt) { const w = this.world, air = this.script.setup.locomotion === 'air', r0 = this.base.personalSpace; if (!(r0 > 0)) return;
    const others = []; for (const inst of w.instances) if (inst.individuals && inst.enabled) for (const o of inst.individuals) others.push([o, inst.base.personalSpace || 0, inst.script.setup.locomotion === 'air']);
    for (const ind of this.individuals) { let px = 0, py = 0;
      for (const [o, r1, oAir] of others) { if (o === ind || oAir !== air) continue; const r = (r0 + r1) / 2, dx = ind.x - o.x, dy = air ? ind.y - o.y : 0, d = Math.hypot(dx, dy);
        if (d < r) { const k = (r - d) / r, nx = d > .01 ? dx / d : (ind.id < o.id ? -1 : 1), ny = d > .01 ? dy / d : 0; px += nx * k; py += ny * k; } }
      if (px || py) { ind.x = clamp(ind.x + px * 90 * dt, 10, W - 10); if (air) ind.y = clamp(ind.y + py * 90 * dt, 20, GROUND - 3); } } }
  publicState() { return { individuals: this.individuals, tendencies: this.base }; }
  hashInto(mix) { for (const i of this.individuals) { mix(i.x); mix(i.y); mix(i.state.ticks); } }
  metric(name, arg) { const I = this.individuals;
    if (name === 'inState') return I.filter(i => i.fsm && i.fsm.state === arg).length;
    if (name === 'everInState') return I.filter(i => i.fsm && i.fsm.enteredAt[arg] !== undefined).length;
    if (name === 'everChose') return I.filter(i => i.history.some(h => h.behaviour === arg)).length;
    if (name === 'chosenNow') return I.filter(i => i.behaviourId === arg).length;
    if (name === 'finalDistanceTo') { const t = this.world.tag(arg); return t ? I.reduce((a, i) => a + Math.abs(i.x - t.x), 0) / I.length : Infinity; } }
  inspect() { return { individuals: this.individuals.length }; }
}

// ---------- test runner: runs a script's built-in tests on the standard bench ----------
// Bench = the Living Scene host + the library's force scripts (the wind) + the script under test.
export function runScriptTests(script, { library = [], seed = 7 } = {}) {
  const v = validateScript(script); if (!v.valid) return { valid: false, errors: v.errors, results: [] };
  const forces = script.type === 'force' ? [] : library.filter(s => s.type === 'force' && s.id !== script.id);
  const runOnce = (test, setup) => {
    const w = new World({ seed }); Object.assign(w.ctl, setup || {}); forces.forEach(f => w.add(f));
    for (const id of test.with || []) { const c = library.find(x => x.id === id); if (c && c.id !== script.id && c.type !== 'force') w.add(c); }   // companions the test asks for
    const inst = w.add(test.structureAt && script.type === 'structure' ? { ...script, setup: { ...script.setup, at: test.structureAt } } : script);
    const events = (test.events || []).map(e => ({ ...e, step: Math.round(e.at / DT), done: false }));
    const steps = Math.round(test.seconds / DT);
    for (let k = 0; k < steps; k++) {
      for (const e of events) if (!e.done && k === e.step) { e.done = true; if (e.type === 'gust') w.gust(); else { let p = { x: W / 2, y: GROUND - 30 };
        if (e.where === 'individual' && inst.individuals) p = { x: inst.individuals[0].x + 90, y: GROUND - 20 }; else if (Array.isArray(e.where)) p = { x: e.where[0], y: e.where[1] }; else if (e.where && w.tag(e.where)) p = w.tag(e.where); w.blast(p.x, p.y, 330); } }
      w.step();
    }
    const [m, arg] = String(test.measure).split(/:(.*)/s); return { value: inst.metric(m, arg), hash: w.hash() };
  };
  const results = (script.tests || []).map(t => {
    const a = runOnce(t, t.setup); let ref = t.expect.value, cmp = null;
    if (t.compare) { cmp = runOnce(t, t.compare.setup).value; ref = cmp; }
    const op = t.expect.op, val = a.value, pass = op === '>' ? val > ref : op === '<' ? val < ref : op === '>=' ? val >= ref : op === '==' ? val === ref : val <= ref;
    return { name: t.name, pass, value: +(+val).toFixed(3), against: +(+ref).toFixed(3), op, compared: cmp !== null, hash: a.hash };
  });
  return { valid: true, errors: [], warnings: v.warnings, results, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, runtime: RUNTIME_VERSION };
}
