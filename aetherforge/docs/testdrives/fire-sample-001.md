# Fire test drive 001 (SAMPLE VALUES)

**Data status: SAMPLE. No measured reference was used. This is a runtime test drive to exercise the process, not evidence of real fire behaviour.**

## Scenario
- 30 seconds, fire at the smoke source, 14 light objects nearby.
- Wind 0.3, gust 0.2, humidity spread 8 °C, sun 0.3.

## Results
| Check | Set | Result |
|---|---|---|
| Flicker rate | 5 Hz (sample) | 5 Hz measured on newly born flames |
| Flame height | not a target | mean 18.9 px, range 0–117.7 px |
| Fuel | burns down | 0.999 to 0 over 30 s; stage at end: out |
| Embers | rises and falls | up to 8 alive at once |
| Ignition | light objects catch | 5 of 14 burned away |

## Lesson from this drive
The first measurement averaged the flames over their lifetime, so the 5 Hz flicker was hidden and read as 0.75 Hz. Measured at the moment each flame is born, the flicker is 5 Hz, as set.

**Rule added to the process:** a value must be measured where it is set (at emission), not averaged over what it produces, unless the test says so.

## What this drive does not show
- Whether 5 Hz matches real fire (no reference, sample value).
- How the flames look (the image is a placeholder; the Motion Studio renders the final image).
- Sound, camera, or light output (not built yet).

## Next step
Replace the sample flicker with a sourced value when a reference of known flame size and frame rate exists. Then repeat this drive and compare.

Machine data: `docs/testdrives/fire-sample-001.json`. Run again with `node tools/fire_testdrive.mjs`.
