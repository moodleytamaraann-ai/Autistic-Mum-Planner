# AetherForge intel log

One entry per script, following `DISCOVERY_AND_FINALISATION.md`. Newest first.

---

## 016 · Physical/visual separation and campfire model · 2026-12-10 · status: built and tested, values ASSUMED

Branch: `fire-physics-separation`.

- Flame-size control is render-only (runtime and Live Scene). Same fire at 100% and 250%: identical state.
- Hidden fire constants named in `FIRE_CONST`, labelled ASSUMED or ARTISTIC. Values unchanged.
- Renamed: `heatOutput` → `heatIntensity` (0–1, not kW), `flicker` → `turbulence`, `flameRate` → `flameParcelRate`, `flameHeight` tendency → `flameLaunchScale`. The `flameHeight` measurement keeps its name.
- New script `element.campfire`: 0.5 m, 5 kg dry pine, mass loss 0.003 kg/s, heat of combustion 15.6 MJ/kg (NIST crib, not campfire), 50 sim units per metre. All ASSUMED.
- Flame length from Heskestad (equation verified in NUREG-1824 §5.4 by the project owner; campfire use not validated). The visible flame tip is steered to follow it. Tip/length 0.97–1.01 through the burn for two seeds.
- Mass-model consistency: heat follows the constant mass loss; Q includes the same ASSUMED humidity damping as the heat. At default world humidity this cuts Q by about 31% (flame length 0.43 m instead of 0.58 m).
- Motion Studio V13: fire choice (test fire default, or campfire). Published.
- Tests: all node tests, campfire (7), browser click-through (50 checks; 32/32 in-browser) pass. Test fire unchanged (hash c79c2efd). Studio fire-off hash still matches V12.

Open: constant mass loss (a real fire declines; needs a measured curve, K01), the humidity damping (replace with fuel moisture, K24), flame/ember/smoke values (K08–K22), pixels per metre from the Studio camera (K25), and the tip-to-Heskestad mapping (assumed).

## 015 · Motion Studio fire test drive 001 (SAMPLE data) · 2026-12-09 · status: process check, not evidence

- Ran the same fire script inside Motion Studio V13 (bundled runtime, fire off by default). V12 and V13 with fire off share state hash 9be17165.
- Fire on: 28 parcels, fuel 0.84 at the sample point, no page errors. Cost 0.008 ms per step, peak 39 parcels.
- Hurdles fixed: studio wind was not connected to the fire (now a wind instance, assumed scale 6.3 px/s per m/s); coordinate scale now uniform and ground-aligned; source position sliders; additive blend replaced (orange, source-over); frame-rate invariance checked at 24/30/60 fps (identical state at 10 s). CSV export added. Still open: light output, sound, timeline cues.
- Full report: `docs/testdrives/motionstudio-fire-001.md`. Data is SAMPLE; no real flicker reference used.

## 014 · Fire test drive 001 (SAMPLE data) · 2026-12-09 · status: process check, not evidence

- Ran the fire script on the shared runtime for 30 s with sample flicker (5 Hz) and 14 light objects.
- Measured flicker from newly born flames: 5.0 Hz (matches the set sample).
- Flame height mean 18.9 px; fuel burns from full to out in about 25 s; up to 8 embers alive; 5 of 14 light objects burned away.
- A first measurement averaged over flame lifetime hid the flicker (read 0.75 Hz). Rule added: measure a value where it is set, unless the test says otherwise.
- Full report: docs/testdrives/fire-sample-001.md. Data is SAMPLE and must not be read as real behaviour.

---

## 013 · Fire (element) · v1.3 · 2026-12-09 · status: reviewed-pending, not approved

### 1. Survey
What the Motion Studio already has (V12):
- **Buoyant Fire Embers & Ash** (particle preset): embers that rise and fade. Visual only. They do not burn anything down, do not heat anything, and nothing reacts to them.
- **Orange Fire Sparks** (sling preset): bright sparks from a point. Visual only.
- **Hearth Fire Flicker** (lighting/particle preset): a flickering fire look. Visual only.
- **Supernova Splat Burst** and the fracture **Pressure Blast**: impact effects, not fuel-driven.

What the Live Scene had before this entry: no fire at all.

Limits found: none of the existing fire presets has fuel, stages, heat, or any effect on the things around it. A fire cannot burn out, and nothing can catch fire.

### 2. Questions (each answered by a test)
1. Do flames rise in still air?
2. Are flames shorter in damp air than in dry air?
3. Do flames lean downwind in wind?
4. Does the fire throw embers?
5. Does the fire burn down and go out when its fuel is spent?
6. Do embers that settle set light material alight?

### 3. Hypothesis and evidence (tendency values)
All values are unverified against footage. None is `source-derived` yet.

| Tendency | Value | Label | Note |
|---|---|---|---|
| burnRate | 0.04 /s | assumed | about 25 s for a full load |
| heatOutput | 0.9 | assumed | full-strength flame heat |
| flameRate | 60 /s | artistic | parcels per second at full heat |
| flameHeight | 70 px | artistic | tune against footage |
| buoyancy | 160 px/s² | assumed | rise of hot gas |
| windLean | 0.6 | assumed | how far wind bends flames |
| humidityDamp | 0.7 | assumed | damp air reduces heat and size |
| emberRate | 2.5 /s | assumed | embers per second at full heat |
| emberLife | 5 s | assumed | ember glow time |
| emberHeat | 0.6 | assumed | heat a fresh ember gives |
| smokeYield | 0.35 | assumed | smoke given off |
| flicker | 40 px/s | artistic | sideways flicker |
| heatRadius | 26 px | assumed | reach of the fire's heat |
| ignitionHeat (leaves) | 0.45 | assumed | heat at which a leaf scorches |
| burnTime (leaves) | 1.2 s | assumed | time hot before a leaf burns away |

Candidate source to check before any value is promoted: flame-height correlations for fires (for example Heskestad's correlation). **Not yet checked or cited here.** Until it is, these values stay `assumed`.

### 4. Build
- Script: `scripts/element.fire.json` (type `fire`), engine: `FireEngine` in `src/runtime/ScriptRuntime.js`.
- Fire writes two shared fields: `heat` and `smoke`. Other elements sense them. Leaves sense `heat` and burn.
- Mix and mute: the Element mixer in the Live Scene fades and mutes each element. Presets (Dry, Damp, Windy, Calm) set the weather.
- Designer: Fire is an element type with three variants (Campfire, Candle flame, Torch), with their own defaults.

### 5. Tests and results
Fire tests (run on the standard bench):
- flames rise in still air: 19.9 px (threshold 12)
- flames are shorter in damp air: 23.8 vs 9.6 px (direction holds)
- flames lean downwind: 13.2 px (threshold 6)
- throws embers: 7 (threshold 3)
- burns down when the fuel is spent: 0 (threshold below 0.05)
- Leaves: burned by embers from a nearby fire: 4 burned (threshold 1)

All 48 browser checks pass. The Node suites all pass, and the designer's 48 variants pass their own tests.

### 6. Review
Not yet signed off. Reviewed by the build tests only. A person's review in the studio is the next step.

### 7. Known limits
- Flames are small and faint in damp air by design. Whether they look right is a judgement that needs a person.
- The fire is not yet hosted in the Motion Studio. That is the next step for fire, and needs its own integration.
- Smoke from the fire joins the smoke channel. The Live Scene does not draw that channel separately, so it is not visible on its own.
- Leaves burn by a shared heat field. Ignition is a simple threshold and does not model moisture or the material.
- Embers ignite only what sits within about 14 px of them. This is a tuned value.

### 8. Open questions for sign-off
1. Do the flames look like fire to you in the Live Scene? Which of Campfire, Candle or Torch should be the default look?
2. Should fire be on by default in the Live Scene? (Currently off.)
3. Which reference footage should we compare against? (Needed to move values from `assumed` to `observed`.)
4. Is the burning of leaves the right first behaviour for "fire sets things alight", or should it be a more visible reaction?

---

## Earlier entries
Entries 001–012 are the build history from v1.0 to v1.2. They are summarised in the release notes (`README_v1.2_script_runtime.md`) and the engineering logs supplied with each release.
