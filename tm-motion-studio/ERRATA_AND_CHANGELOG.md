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
