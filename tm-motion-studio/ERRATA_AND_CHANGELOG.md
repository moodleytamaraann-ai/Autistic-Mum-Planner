# Motion Studio — corrections of 2026-12-09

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
