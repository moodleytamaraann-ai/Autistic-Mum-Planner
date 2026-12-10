# Units and scale (decided 10 Dec 2026)

**Scene scale:** 50 simulation units = 1 m (Register V007). The runtime world is 1000 × 605 units, so 20 m × 12.1 m. The 0.5 m campfire is 25 units across.

**Wind (Register V035, owner decision):**
- Real speed: 1 m/s of wind = 50 units/s.
- The wind control runs 0 to 1, meaning 0 to 10 m/s (calm to fresh breeze, Beaufort 0 to 5), linear. `WIND_CONST.fullWindSpeed` = 10 × 50 = 500 units/s (calculated).
- In the Motion Studio, the fire's wind and the gusty-wind scene both use this mapping: slider × 10 m/s × 50 units/m. Before this, they used two different formulas, which disagreed by 2× at slider 0.25.
- The Live scene's wind slider shows m/s.

**What was kept and why:**
- The wind *sense* that creatures and fires read keeps its old reference: a sense of 1 means 220 units/s (4.4 m/s), `WIND_CONST.senseFullScale`, assumed. Every sense threshold in the scripts was set against that reference, so they keep their meaning.
- Every test's wind setting was converted by 220/500 = 0.44, so each test runs at exactly the same wind speed as before. All recorded scenarios still reproduce exactly. The change relabels the setting; the simulation behaves the same.

**What this shows (and what to check next):** the old "strong wind" tests now read as about 4 m/s, and leaves lift at about 1.4 m/s near the ground (liftThreshold 70 units/s). Both are assumed values that look low for real leaf litter. The Beaufort scale's descriptions (Beaufort 4, 5.5 to 7.9 m/s: "raises dust and loose paper") are a convention to calibrate against, not a measurement.

**Flicker:** the campfire's flicker is 2.13 Hz, calculated from f = 0.48 √(g/D) with D = 0.5 m (Register V013). The test fire keeps its 5 Hz sample value.
