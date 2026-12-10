# Motion Studio — corrections of 2026-12-09 (updated with V8)

Files (all new; nothing in Drive or v7 was modified or overwritten):

| File | What it is |
|---|---|
| `Motion_Studio_Formula_Register_v1.0.xlsx` | New formula register + parameter provenance + crosswalk + errata + verification log. Replaces the Gemini Knowledge Pack formula sheet, Batch 19 Formula Model Matrix v0.1 and Batch 19 Equation Register Checkpoint 02. Carries the 33-item / 57-relationship glass knowledge snapshot unchanged. |
| `motion_studio_three_formula_experiment_v0_4.html` | v0.3 with the Formula 1/2/3 fixes below. |
| `motion_studio_annealed_glass_stress_harness_v0_2.html` | v0.1 with the harness fixes below. |

## Experiment v0.4 (from v0.3)
- **Formula 2** `computeQuadraticDragAccel(…, dt)`: monotone update `v_rel / (1 + c|v_rel|h)`. v0.3's explicit form reversed motion above `c|v|h > 1` and diverged to NaN above 2 (reachable with a bullet impact, blast 130 %, drag slider at max).
- **Formula 1** `mainLoop`: real-time cap = `n_max·h/s`; dropped time is counted and shown. Time-scale minimum is now 0 (true pause).
- **Formula 3**: structural/shear/bend ratios, link damping and anchor are sliders; `meshStabilityDiagnostics()` shows the Gershgorin bound on ωh (must be < 2).
- **HUD**: active-particle and max-speed readouts restored.
- **Unchanged**: rendering inside each substep; no SI aerodynamic mode; no experimental validation.

## Harness v0.2 (from v0.1)
- Rigidity placeholder 0.171 → 171.05 N·m (runtime already showed 171.048).
- “Ritz basis” labels corrected (no Ritz solve exists; clamped/compliant frequencies are still wrong — open).
- Modal response is now closed-form (matches RK4 to ≤ 2e-10 relative; v0.1’s 240-step Euler had >100 % error in several higher-mode cases).

## Verified here (headless Chromium, synthetic clock)
Refresh-rate independence (30/60/90/120/144 Hz + jitter: 0 difference, by construction), time dilation, pause, drag (v0.3 diverges, v0.4 monotone), mesh (finite, propagates, settles; stress case k = 0.45, c = 0.02, blast 130 %), 35-interaction regression, harness sweep.

## Not verified
Real-device browsers and frame pacing, visual appearance, v7, glass fracture lab v0.2, v0.2 HTML, Supabase, zip packs, Batch 17–19 full reports, any primary source. No formula is source-verified or experimentally validated.

Open items are listed in the workbook’s `Errata` sheet (E-05, E-15, E-16, E-18, E-20, E-21, E-22, E-24, E-25).

## V8 (`think_mechanics_motion_visual_fx_studio_v8.html`) — v7 plus corrections
- **Correction to my earlier statement:** v7 already had a connected structural/shear/bend mesh (I had read only its restore-force line). V8 therefore exposes and stabilises that mesh instead of porting the experiment mesh. Registered as E-26 in `Motion_Studio_Formula_Register_v1.1.xlsx`.
- **Formula 2:** monotone drag update (`computeQuadraticDragAccel(…, dt)`); v7's explicit form reversed and then diverged at high k/m·|v|.
- **Formula 1:** real-time cap = substep budget / time scale; dropped time counted and shown in the HUD; time scale reaches 0 (pause).
- **Formula 3:** structural/shear/bend ratios, link damping and anchor are sliders; `meshStabilityDiagnostics` reports ω·h and the mesh sub-cycles so each sub-step stays ≤ 1 (count shown in `#meshDiag` and the HUD).
- **Soft Body tab:** no longer throws a `drawImage` error every frame when opened before the Fracture tab (v7 defect).
- **Unchanged:** every other v7 module, material, tool and renderer; no SI aerodynamic mode; no experimental validation.
- **Verified:** at default settings V8 reproduces v7 mesh motion exactly (0 px difference over 1,200 substeps); drag, clock and stress cases as listed in the workbook’s `Verification_Log`; 720-button click-through shows 0 page errors in v7 and V8. Not visually reviewed.
- v1.0 of the register is kept unchanged; v1.1 supersedes it.

## V9 (`think_mechanics_motion_visual_fx_studio_v9.html`)
**AI removed.** MediaPipe cutout, Local GPU Neural Forge (depth/mask server and .PLY generator) and the neural overrides are gone; the classical built-in subject cutout stays. Maps are identical to V8 in every mode.

**TM Core drawer** (button, bottom right). Observes and records; it does not change the simulation at default settings.
- **Scenario:** seed + control settings + timed events. Record, replay, copy/download/load JSON, five recipes, and a self-check. The same scenario gives the same state at any frame rate on the same browser engine.
- **Units:** an assumed scale (stage width or "current gravity = 9.81") turns pixel values into SI readouts, each labelled with its class and register row.
- **Materials:** cards with provenance. Reference values only where a source is recorded (the glass reference pane); soft-body presets are now read from this library (same numbers).
- **Events:** impact, crack web, fragments, debris, release, reset — each with its cause and a templated "why".
- **Trust:** clock, mesh stability, drag step size, strobing risk, shatter momentum balance, calibration and seed status.

**One intended behaviour change:** silk-cloth wind and the "wave" force field used the wall clock inside the physics step; they now use simulated time. Silk-cloth motion differs from V8 by up to 0.83 px over 600 steps.

**Verified** (headless Chromium, synthetic clock): seeding is behaviour-preserving (identical hashes for glass, gel and ferrofluid); a recorded session replays to the same hash at 60/30/144/24/90 Hz, in the real loop, and in a fresh page; recipes are history-independent; 756 button clicks give 0 page errors.

**Not covered:** pointer drag, follow-cursor force, vortex pull, grab-and-pin and live video are not replayable (flagged in the recording). Visual randomness is not seeded. Hashes are per browser engine. Only the Events tab was inspected visually. Not yet done: offline build, SI drag mode, material wiring beyond soft presets, event graph that drives the sim.

Register: `Motion_Studio_Formula_Register_v1.2.xlsx` records V9 (E-29 to E-31). v1.0 and v1.1 are kept.

## V10 (`think_mechanics_motion_visual_fx_studio_v10.html`)
All new links and the photoreal switch are **off by default**; with them off V10 matches V9 (fracture and soft body identical; weather within 1.4×10⁻¹¹ px).

- **Environment** (TM Core → Environment): one shared sun (artistic, or real-world from place, date and time), camera, air (temperature, humidity, visibility), wind (Beaufort). Readouts: sun elevation and azimuth, air mass, sun colour, dew point, extinction, wind speed, dust lift threshold. Links per lab: Atmosphere key light, Sun Rays source, 3D Relight key, Virtual Stage sun, wind slider, 2.5D haze and Virtual Stage fog. Nine coherent presets. Coherence warnings in the Trust tab.
- **Routes** (TM Core → Routes): sketch roughly, get a clean editable curve (drag, add, double-click to delete), constant speed, loop, closed, ease, one-second ticks. Targets: Atmosphere key emitter, Atmosphere wind channel, Sun Rays light, Relight orbs A and B, Particles cursor force, Soft-body tool (replayable), Energy line (commit as a tidy drawn line). Tabs without a sensible target say why.
- **Photoreal weather** switch: streaks from the shutter angle, depth of field, hidden behind the subject using the depth map, distance fade, brighter when backlit, real rain fall speed (with a Units scale).
- **Dust and sand** weather, lifted only above the Bagnold threshold.
- **Fix:** Atmosphere weather was per-frame (faster at higher refresh rates); it now runs on real time and follows the time-scale slider.
- **Licences:** `THIRD_PARTY_LICENSES.md` added. No new dependencies; all graphics are ours.
- **Register:** `Motion_Studio_Formula_Register_v1.3.xlsx` (123 formulas; E-32 and E-33).
- **Limits:** weather is still drawn with Canvas 2D, so it is more convincing but not photoreal; the GPU renderer is V11. Airlight over the whole plate is not applied yet. Visuals were checked in screenshots of the route overlay and one rain frame only.

## V10.1 (`think_mechanics_motion_visual_fx_studio_v10_1.html`) — fixes from first use
- **Routes and Environment were hidden:** the TM Core tab bar was narrower than its seven tabs, so those two sat off the right edge on every screen size. The tabs now wrap onto two rows, and the button reads "TM Core ▸ Routes · Environment".
- **The four "Turbulence & Eddies" options looked the same:** measured snow motion was nearly identical for all four, and the thermal updraft did not lift snow. They are now four physically distinct flows:
  - *Steady Laminar Breeze* — uniform wind.
  - *Surging Storm Gusts* — gust fronts that travel with the wind (peaks up to about 1.8× the mean).
  - *Karman Vortex Eddies* — alternating vortices shed behind the subject (depth map) or a default obstacle; shedding frequency f = St·U/D with St = 0.21, vortex spacing from the convection speed 0.85U, row spacing 0.281× spacing (von Kármán), Lamb–Oseen vortex cores.
  - *Thermal Convection Updraft* — three rising columns with inflow at the base and outflow aloft; lifts snow, dust and embers with or without wind.
  - A hint under the selector says what each does, and warns when Gusts or Vortex need wind but the wind slider is at zero.
- Tested: tab bar shows all seven tabs; snow inside thermal columns now rises on average; regression sweep 0 errors.

## V11 (`think_mechanics_motion_visual_fx_studio_v11.html`)
With every new switch off, V11 matches V10.1 exactly (state and Atmosphere pixels identical).
- **Match plate** (header button) and **TM Core → Plate**: reads the uploaded image or video frame with classical maths (no AI) — light direction (Pentland 1982), light colour and colour temperature (grey-world + McCamy 1992), grain (MAD estimator), haze (dark channel prior, He et al. 2009), horizon, levels — each with confidence and method. Matching places the shared sun towards the light, colours the lights from the plate, adds the plate's grain and contrast to the weather, sets horizon and visibility (never below 2 km), and turns photoreal weather on.
- **Weather affects the plate** (Environment): wet ground darkens with a light reflection streak and dries over time; snow and dust build up on the ground and the top edges of the subject, snow melts above 0 °C, rain washes build-up away. Presets switch this on.
- **One sun for every lab** (Environment): one switch links Atmosphere, Sun Rays, Relight, Virtual Stage and the key azimuth slider. Lights can take their colour from the sun (physics) or the plate.
- **UX:** plain headings with the technical name underneath; explanations under controls that can do nothing silently; TM Core button and Match plate in the header (no longer covering controls); header wraps on phones (no sideways scroll at 390 px); developer readouts hidden by default.
- **Tested:** estimators on synthetic images with known answers (light within 1–5°, CCT ordering correct, grain within 2%, horizon within 1.3%); plate effects; one sun; Match plate end to end; layout at 390/768/1440 px; full click-through with 0 errors.
- **Limits:** real photos are harder than the synthetic tests; light height is not measurable from one image; grey-world fails on single-colour scenes; the dark channel misreads grey and white surfaces; build-up masks come from the depth map and horizon, not true geometry.
- Register `v1.4` (137 formulas; E-34 to E-38). Licence register updated (Tailwind MIT confirmed).

## V12 (`think_mechanics_motion_visual_fx_studio_v12.html`)
With every new switch off, V12 matches V11 exactly (same state hash after a seeded run; all 13 tabs open with 0 page errors). Everything below is off by default.
- **Rainbow and 22° halo** (Environment → Sky and light physics): placed by geometry from the sun position — primary bow ≈42°, secondary ≈51°, colour order from a water Cauchy fit; halo from a 60° ice prism (≈21.8°). Brightness is artistic; angles are physics.
- **Sun path overlay and time-of-day** (slider and time-lapse): NOAA solar position; golden hour 0–6°, civil/nautical twilight bands.
- **Planck-law embers and fire:** colour from blackbody temperature via the Wyman–Sloan–Shirley 2013 CIE fit; faint red glow starts near the Draper point (~798 K).
- **Shot-noise grain** (Plate tab): Poisson–Gaussian model fitted from the plate (Match plate), applied per brightness. **Correction (E-39):** in gamma-encoded output, shadow noise looks stronger mainly because of read noise and the gamma slope, not shot noise alone.
- **Quantum Lab (new tab):** 2D Schrödinger solver (split-step Fourier, ħ = m = 1), measure on click (Born rule + collapse), tunnelling, double slit built one particle at a time, harmonic well. A teaching model, not a simulation of a real device.
- **UI:** the studio tab bar now wraps (the new tab was clipped); Quantum Lab restarts itself when the packet leaves the stage.
- **Tested:** FFT round-trip 1e-15; free packet width error 0.04%, energy drift 2e-13; harmonic well matches theory; sub-barrier tunnelling matches analytic order of magnitude; double-slit fringe spacing within 2%; Born χ²/dof 0.91.
- **Limits:** above-barrier packet transmission (0.53) is below plane-wave theory (0.67) — energy spread and incomplete exit, E-40; noise fit parameter errors up to ~13% / −33% on synthetic data; Wyman fit is an approximation of the CIE tables; rainbow ignores diffraction; real camera files and device browsers not tested; Canvas 2D (GPU renderer is V13).
- Register `v1.5` (148 formulas; E-39, E-40).

- **Colour (V12):** the interface is now graphite with a cyan accent (the earlier gold was inherited from v7, not chosen). Gold stays only where it is content: the sun, embers, the emblem scene, and lighting-grade names. Reason: a neutral interface does not bias colour judgement, and gold no longer competes with the physics colours.
