// Procedural soundscape for the Live Scene (Web Audio, no audio files).
// Every layer is driven by the simulated world, so you hear the scene react: wind, hot or falling particles, leaves,
// creatures, blasts and gusts, day/night ambience, and fog muffling. Presentation only: it never changes the simulation.
import { GROUND, W } from '../runtime/ScriptRuntime.js';

export const LAYERS = [['wind', 'Wind'], ['fire', 'Smoke, fire and rain'], ['leaves', 'Leaves and objects'], ['creatures', 'Creatures'], ['events', 'Blasts and gusts'], ['ambience', 'Day and night ambience']];

export function createSoundscape() {
  let ac = null, master, muffle, buses = {}, noiseBuf, windSrc, windBP, windGain, windPan, hissSrc, hissGain, hissBP, rustleSrc, rustleGain, rustleBP, flutterGain, flutterLFO, flutterSrc;
  const vol = { master: .7, wind: .8, fire: .7, leaves: .7, creatures: .8, events: .9, ambience: .6 };
  let lastBlastT = -1, logIndex = 0, timers = { crackle: 0, patter: 0, cricket: 0, bird: 0, rain: 0 };

  function makeNoise(seconds = 2) { const b = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = w * .6 + last * 3; } return b; }
  function loopNoise() { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; }
  function bus(name) { const g = ac.createGain(); g.gain.value = vol[name]; g.connect(muffle); buses[name] = g; return g; }

  function start() {
    if (ac) { ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = vol.master; master.connect(ac.destination);
    muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 16000; muffle.connect(master);
    LAYERS.forEach(([k]) => bus(k)); noiseBuf = makeNoise(3);
    // wind: band-passed noise, level and pitch follow wind speed, panned by direction
    windSrc = loopNoise(); windBP = ac.createBiquadFilter(); windBP.type = 'bandpass'; windBP.Q.value = .8; windGain = ac.createGain(); windGain.gain.value = 0; windPan = ac.createStereoPanner();
    windSrc.connect(windBP).connect(windGain).connect(windPan).connect(buses.wind);
    // hiss for hot or falling particles
    hissSrc = loopNoise(); hissBP = ac.createBiquadFilter(); hissBP.type = 'highpass'; hissBP.frequency.value = 2500; hissGain = ac.createGain(); hissGain.gain.value = 0; hissSrc.connect(hissBP).connect(hissGain).connect(buses.fire);
    // rustle for airborne objects
    rustleSrc = loopNoise(); rustleBP = ac.createBiquadFilter(); rustleBP.type = 'bandpass'; rustleBP.frequency.value = 3200; rustleBP.Q.value = 1.4; rustleGain = ac.createGain(); rustleGain.gain.value = 0; rustleSrc.connect(rustleBP).connect(rustleGain).connect(buses.leaves);
    // wing flutter: noise amplitude-modulated at wingbeat rate
    flutterSrc = loopNoise(); const fBP = ac.createBiquadFilter(); fBP.type = 'bandpass'; fBP.frequency.value = 700; fBP.Q.value = 1.2; flutterGain = ac.createGain(); flutterGain.gain.value = 0;
    const am = ac.createGain(); am.gain.value = .5; flutterLFO = ac.createOscillator(); flutterLFO.frequency.value = 28; const lfoDepth = ac.createGain(); lfoDepth.gain.value = .5; flutterLFO.connect(lfoDepth).connect(am.gain); flutterLFO.start();
    flutterSrc.connect(fBP).connect(am).connect(flutterGain).connect(buses.creatures);
  }
  const now = () => ac.currentTime;
  const ramp = (p, v, t = .25) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), t); };
  const panOf = x => Math.max(-1, Math.min(1, (x - W / 2) / (W / 2)));

  function burst({ x = W / 2, dur = .06, f = 3000, q = 2, gain = .3, busName = 'fire', type = 'bandpass', decay }) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; const bp = ac.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q; const g = ac.createGain(); const p = ac.createStereoPanner(); p.pan.value = panOf(x);
    g.gain.setValueAtTime(gain, now()); g.gain.exponentialRampToValueAtTime(.0001, now() + (decay || dur)); s.connect(bp).connect(g).connect(p).connect(buses[busName]); s.start(now(), Math.random() * 2, (decay || dur) + .05);
  }
  function tone({ x = W / 2, f0, f1, dur, gain, busName, type = 'sine' }) { const o = ac.createOscillator(); o.type = type; const g = ac.createGain(); const p = ac.createStereoPanner(); p.pan.value = panOf(x);
    o.frequency.setValueAtTime(f0, now()); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now() + dur); g.gain.setValueAtTime(.0001, now()); g.gain.exponentialRampToValueAtTime(gain, now() + .01); g.gain.exponentialRampToValueAtTime(.0001, now() + dur);
    o.connect(g).connect(p).connect(buses[busName]); o.start(); o.stop(now() + dur + .05); }
  function boom(x, strength = 1) { tone({ x, f0: 110, f1: 32, dur: 1.4, gain: .9 * strength, busName: 'events' }); burst({ x, f: 400, q: .7, gain: .7 * strength, busName: 'events', type: 'lowpass', decay: 1.1 }); }
  function whoosh() { burst({ x: W / 2, f: 900, q: .6, gain: .5, busName: 'events', decay: 1.6 }); }
  function chirp(x) { for (let k = 0; k < 3; k++) setTimeout(() => ac && tone({ x, f0: 2600, f1: 1900, dur: .07, gain: .18, busName: 'creatures', type: 'triangle' }), k * 90); }
  function cricket() { const x = Math.random() * W; for (let k = 0; k < 3; k++) setTimeout(() => ac && tone({ x, f0: 4600, f1: 4500, dur: .035, gain: .06, busName: 'ambience', type: 'sine' }), k * 55); }
  function bird() { const x = Math.random() * W, base = 2200 + Math.random() * 1600; for (let k = 0; k < 2 + (Math.random() * 3 | 0); k++) setTimeout(() => ac && tone({ x, f0: base * (1 + Math.random() * .3), f1: base * (.7 + Math.random() * .2), dur: .09 + Math.random() * .06, gain: .07, busName: 'ambience', type: 'sine' }), k * 120); }

  // called ~10 times a second with the live world
  function update(world, dt = .1) {
    if (!ac || ac.state !== 'running') return;
    // wind: average speed over a few points
    let sp = 0, ux = 0; for (const [x, y] of [[150, 200], [500, 150], [850, 220], [300, 450], [700, 470]]) { const [u, v] = world.wind(x, y); sp += Math.hypot(u, v); ux += u; } sp /= 5;
    const wn = Math.min(1.4, sp / 200); ramp(windGain.gain, .05 + wn * .55, .3); ramp(windBP.frequency, 250 + wn * 900, .3); ramp(windPan.pan, Math.max(-.6, Math.min(.6, ux / 1500)), .5);
    // fog / visibility muffles everything
    let vis = 0; for (const [x, y] of [[200, 480], [500, 470], [800, 480]]) vis += world.visibility(x, y); vis /= 3; ramp(muffle.frequency, 1200 + Math.pow(vis, 2) * 15000, .6);
    // particles: hot ones crackle and hiss, heavy ones patter like rain
    let hot = 0, heavy = 0, hotX = W / 2; for (const inst of world.instances) if (inst.enabled && inst.script.type === 'particles') { const n = inst.p.length; if (inst.base.gravity > 200) heavy += n; else if (inst.base.heat > 0) { hot += Math.min(1, n / 400) * inst.base.heat; hotX = inst.src ? inst.src.x : hotX; } }
    ramp(hissGain.gain, Math.min(.12, hot * .06 + heavy / 6000), .4);
    timers.crackle -= dt; if (hot > .05 && timers.crackle <= 0) { burst({ x: hotX + (Math.random() - .5) * 40, f: 1800 + Math.random() * 3000, q: 4, gain: .12 + Math.random() * .2, decay: .03 + Math.random() * .05 }); timers.crackle = .05 + Math.random() * (.5 / (hot + .1)); }
    timers.rain -= dt; if (heavy > 20 && timers.rain <= 0) { for (let k = 0; k < Math.min(6, heavy / 60); k++) burst({ x: Math.random() * W, f: 5000 + Math.random() * 3000, q: 3, gain: .05, decay: .02 }); timers.rain = .04; }
    // objects: rustle grows with airborne bodies
    let air = 0, tot = 0; for (const inst of world.instances) if (inst.enabled && inst.bodies) { tot += inst.bodies.length; air += inst.bodies.filter(o => !o.ground).length; } ramp(rustleGain.gain, tot ? Math.min(.35, air / tot * .5 + (sp > 60 ? .02 : 0)) : 0, .2);
    // creatures: wing flutter for flyers, patter for walkers
    let flying = 0, walking = 0, wx = W / 2; for (const inst of world.instances) if (inst.enabled && inst.individuals) for (const i of inst.individuals) { if (inst.script.setup.locomotion === 'air') { if (i.behaviourId !== 'brace' && i.behaviourId !== 'rest' && i.behaviourId !== 'roost') flying++; } else if (Math.abs(i.vx) > 5) { walking++; wx = i.x; } }
    ramp(flutterGain.gain, Math.min(.25, flying * .035), .2); flutterLFO.frequency.setTargetAtTime(24 + Math.random() * 10, now(), .3);
    timers.patter -= dt; if (walking && timers.patter <= 0) { burst({ x: wx, f: 900, q: 2, gain: .1, busName: 'creatures', decay: .025 }); timers.patter = .12 + Math.random() * .08; }
    // events from the world log: blasts, gusts, startles
    for (const b of world.blasts) if (b.t0 > lastBlastT) { lastBlastT = b.t0; boom(b.x, Math.min(1.3, b.amp / 260)); }
    for (; logIndex < world.log.length; logIndex++) { const l = world.log[logIndex]; if (/gust/.test(l.msg)) whoosh(); else if (/startled/.test(l.msg)) chirp(W / 2); }
    // ambience: crickets at night, birds by day
    const sun = world.ctl.sun; timers.cricket -= dt; if (sun < .25 && timers.cricket <= 0) { cricket(); timers.cricket = .25 + Math.random() * .9 * (1 + sun * 8); }
    timers.bird -= dt; if (sun > .35 && timers.bird <= 0) { bird(); timers.bird = 1.2 + Math.random() * 4 / sun; }
  }
  function reset(world) { lastBlastT = world ? world.t : -1; logIndex = world ? world.log.length : 0; }
  function setVolume(k, v) { vol[k] = v; if (!ac) return; if (k === 'master') ramp(master.gain, v, .05); else if (buses[k]) ramp(buses[k].gain, v, .05); }
  function stop() { if (ac) ac.suspend(); }
  return { start, stop, update, reset, setVolume, get running() { return !!ac && ac.state === 'running'; }, vol };
}
