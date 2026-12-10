# Motion Studio test drive 001: fire behaviour (SAMPLE data)

**Data status: SAMPLE. Flicker (5 Hz) and all fire values are sample values, not measured.**

## Build
- File: `tm-motion-studio/think_mechanics_motion_visual_fx_studio_v13.html` (untracked, not committed). V12 is unchanged.
- The AetherForge runtime is bundled inline. The fire is off by default.
- Panel (bottom right): run toggle, studio-wind toggle, flame size, source position across and height, export CSV.

## Hurdles and fixes
| # | Hurdle (from test drive) | Fix | Evidence |
|---|---|---|---|
| 1 | Studio wind did not reach the fire at all. The runtime reads wind only from force instances, and the host set a value nothing read. | The host adds one wind instance with `windAt`, fed from the studio wind. Mapping: studio formula `0.836·(12|w|)^1.5` m/s (studio's own, artistic), times `PX_PER_MS = 6.3` px/s per m/s (**assumed**: full studio wind 34.8 m/s → 220 px/s, the runtime's full-wind value). | Flame lean (mean x offset, px): wind 0 → 1.15; wind +0.55 (89 px/s) → 16.4; wind −0.6 (−102 px/s) → −18.7. Fuel burns faster in wind (0.76 → 0.73). |
| 2 | Coordinate scale: canvas was mapped with separate x and y factors (1000×605 onto 1280×720), which distorted flames. | One uniform scale `k = min(W/1000, H/605)`, bottom-aligned to ground (y=520). | Code in host block. Flames keep their proportions at any canvas size. |
| 3 | Fire position fixed to the smoke source. | Source across (0–1000) and height above ground (0–200) sliders, written to the fire's source each frame. | Source moved to x 600, height 40 → emitter at (600, 480). Flames lean, as expected. |
| 4 | Additive blend saturated to white. | `source-over` with an orange ramp and lower alpha. | With fire on, 0.99% of drawn pixels are near-white (all channels > 235). No pre-fix baseline was measured, so there is no before/after number. |
| 5 | Frame rate not tested. The first frame's clock of 0 lost one frame, and float rounding lost one step at 60 fps. | Clock sentinel fixed; step tolerance 1e-9; stall cap 250 ms; max 30 steps per frame. | 10 s of sim time at 24, 30 and 60 fps: 600 steps each, identical state (fuel 0.6, 20 parcels, sumX 4970.238). |
| 6 | No light output, sound, timeline cues. | **Not built. Need decisions (see end).** CSV export of the fire log is built (`t_s, fuel, parcels, flames, flameHeight, leanX`). | Export is manual: press to record, press again to download. |

## Other checks
- V13 with fire off: state hash `9be17165`, same as V12.
- No page errors except the studio's own `tailwind` reference (the test blocks the CDN, so this is expected).
- Cost: fire alone about 0.008 ms per step (earlier run).

## Not claimed
- The wind mapping is not calibrated to any measured wind. The 6.3 px/s-per-m/s scale is an assumption.
- Flicker, flame height and embers have no measured reference (see `docs/data/flicker_rate.json`).
- Nothing here is validated against real footage.
