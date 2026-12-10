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

**Wind slider:** the Studio's Lateral Wind Velocity readout shows m/s with a direction arrow, from the same reading.

**One wind reading in the Studio:** `ENV.currentWindMs()` is the only wind speed in m/s. It is the Beaufort setting (WMO, at 10 m) when the environment's wind link is on; otherwise it is the wind slider read as 0 to 10 m/s. The dust lift, the Environment panel and the behaviour scene all use it. The behaviour scene caps it at 10 m/s and says so in its status line.

**Reference height:** the wind control is the speed at 3 m (150 units, where the height profile equals 1). Beaufort speeds are at 10 m. They are converted with the log wind law, z0 = 0.03 m (open grass, assumed): the 10 m speed is 1.26 times the 3 m speed.

**Calibrated to the Beaufort descriptions (a convention, not a measurement):**

| Effect | Before | After | Beaufort description used |
|---|---|---|---|
| Leaves lift (liftThreshold) | 70 units/s: first leaves lift at 3.8 m/s, all by 5 m/s | 110 units/s: none at 3.8 m/s, some from 5 m/s, all by 7.6 m/s | Force 4 (5.5–7.9 m/s): raises dust and loose paper |
| Fog cleared by wind (new: windMixing 8, from wind sense 0.35) | none: fog only drifted; 75% stayed at force 4 | 96% stays at 1.3 m/s, 73% at 2.5 m/s, 12% at force 4 | Fog holds in light winds and disperses from force 4 (the convention the Studio's own warning uses) |
| Moths brace | from about 3.8 m/s | unchanged | No Beaufort description applies; stays assumed |
| Smoke lean (checked, not changed) | 0° calm; 9° at 0.3 m/s; 14–38° at 0.5–1.5 m/s; 52° at 2.5 m/s | unchanged | Force 0: smoke rises vertically; force 1 (0.5–1.5 m/s): smoke drift shows the wind direction. Already consistent |

Test names that said "strong wind" now give the real speed (several were Beaufort 2 or 3). The leaf tests now run at Beaufort 2 (stay resting) and Beaufort 5 (lift). Only the two recorded scenarios with leaves changed: fewer leaves lift (5 instead of 10), so fewer blow off the edge.

**Flicker:** the campfire's flicker is 2.13 Hz, calculated from f = 0.48 √(g/D) with D = 0.5 m (Register V013). The test fire keeps its 5 Hz sample value.
