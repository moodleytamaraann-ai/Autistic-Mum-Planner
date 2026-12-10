# AetherForge Behaviour Script Standard v1 (`aetherforge.script` 1.0)

One JSON document gives behaviour to **any** force, element, object or creature. The same document is authored in the AetherForge Script Lab, stored and versioned in Brain, and run by the shared Script Runtime in the AetherForge Live Scene and (from V13) the Think Mechanics Motion Studio.

## The seven parts of a script

| Part | Field | What it says |
|---|---|---|
| Identity | `schema`, `version`, `id` (e.g. `creature.moth`), `name`, `revision`, `status` (`draft` → `reviewed` → `approved`), `description` | What it is and how far it has been checked |
| Type | `type` | Which engine runs it (below) |
| Senses | `senses` | What it reads from the shared world |
| Tendencies | `tendencies` | Its numbers — each with `value`, an evidence `label`, and optional `note` / `source` |
| Reactions | `reactions` (and `behaviours` for creatures) | How it changes when conditions change; for creatures, what it chooses |
| Writes | `writes` | What it changes in the world (`wind`, or a density channel such as `smoke`) |
| Tests | `tests` | Built-in checks that prove it behaves as intended |

Optional: `setup` (where and how many), `look` (how to draw it — never affects behaviour), `code` (a reviewed code block).

## Types (one engine each)

| Type | For | Tendencies the engine reads |
|---|---|---|
| `force` | wind behaviour, rising/sinking columns | shearExponent, gustTime, gustAmount, wakeLength, wakeStrength, liftOverObstacles, columnSpeed, columnRadius |
| `particles` | smoke, steam, dust, sparks, rain, spray | emitRate, life, size, growth, heat, buoyancy, heatDecay, gravity, followWind, turbulence, bounce, density, obscures |
| `volume` | fog, mist, haze, steam layers | condense, evaporate, sunBurnOff, settle, driftScale, moistureBonus, obscures |
| `object` | leaves, paper, debris, petals, ash | size, drag, gravity, liftThreshold, tumble, groundFriction, flutter, lift |
| `fire` | a burning source: fuel, flames, embers, heat and smoke; ignites nearby material | burnRate, heatOutput, flameRate, flameHeight, buoyancy, windLean, humidityDamp, emberRate, emberLife, emberHeat, smokeYield, flicker, heatRadius |
| `creature` | anything living | speed, windDrag, threatFromDisturbance, threatFromSmoke, startleSensitisation, minimumDwell, decideEvery |

Every tendency has a safe range; the validator refuses values outside it. Unset tendencies use the engine default (the validator lists them as a warning).

## Senses (every host provides these)

`wind`, `windUp`, `temperature`, `humidity` (1 = saturated), `visibility`, `light`, `disturbance`, `threat`, `ground`, `energy`, any density channel by name (`smoke`, `fog`, `mist`, or one your scripts write), and `near:<tag>` (closeness to a named place).
Creatures also get derived inputs: `risk` (threat × individual reactivity), `windLoad` (wind × individual caution), `cover` (closeness to the shelter), and their traits `caution`, `reactivity`, `curiosity`.

## Evidence labels (required on every tendency and reaction)

- `source-derived` — from published work. **Must** carry `source.citation` or `source.kcsItem` (a Brain knowledge item id).
- `calculated` — derived from other values by a stated calculation.
- `assumed` — an authored judgement; plausible, not proven.
- `artistic` — chosen for the look, not claimed as physics.

## Reactions

`{"when": {"sense": "humidity", "above": 0.95}, "change": {"tendency": "heatDecay", "times": 0.6}, "label": "assumed", "note": "…"}`
When the condition holds where the element is, the tendency is multiplied (`times`) or shifted (`plus`). Works for every type.

## Creature behaviours

`{"id": "brace", "label": "LAND & BRACE", "base": 0.03, "terms": [{"input": "windLoad", "above": 0.55, "weight": 2.2}], "move": {"mode": "land"}}`
Score = base + Σ terms. A term multiplies its `inputs`, can be inverted (`1 − x`) and can count only the part `above` a threshold. The shared intelligence core picks the highest score with hysteresis; `minimumDwell` stops flicker. Moves: `toward`/`orbit` a tag, `away` from the threat, `wander`, `hold`, `land`.

## Tests

`{"name": "…", "seconds": 12, "setup": {"wind": 0.95}, "events": [{"type": "blast", "at": 3, "where": "lantern"}], "measure": "everChose:brace", "expect": {"op": ">=", "value": 2}}`
Or compare two runs: give `"compare": {"setup": {…}}` and `expect.op` only. Tests run on the standard bench: the scene, its tags, the library's force scripts, and the script under test. A test can add companions it needs with `"with": ["element.smoke"]`.
Measures — particles: meanHeight, meanX, count · volume: total, lowFraction, nearFraction:<tag> · object: airborne (most in the air at once), meanHeight, meanX · creature: everChose:<id>, chosenNow:<id>, finalDistanceTo:<tag> · force: windAt:x,y, wakeRatio.

## Code block (optional, advanced)

`"code": {"source": "…", "reviewed": false}` — runs after the engine each step with `api.sense(x, y, name)`, `api.emit(channel, x, y, amount)`, `api.rand()`, `api.log(msg)`, `api.t`. It does not run until `reviewed` is true. Scripts may not use window, document, fetch, eval, Math.random, Date, storage or timers. **This is not a security sandbox** — only run code you have reviewed.

## Determinism

Fixed step (1/60 s), one seeded random stream per script, no clock. The same scripts, seed, conditions and events always give the same world (state fingerprint).

## Host tags in the AetherForge Live Scene

smokeSource, shelter, shelterTop, warm, rock (obstacle), rockShade, pond, lantern. Other hosts publish their own tags (the Motion Studio will add subject, horizon, light and similar).
