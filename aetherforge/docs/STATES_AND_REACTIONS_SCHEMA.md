# Parts, states and reactions: schema design (v1.1-draft)

Status: **signed off 10 Dec 2026. Step 2 (validator and engine) is implemented. The tree script itself (step 3) and drawing in the Studio (step 4) are not.** The example is `docs/examples/tree.example.json`, now valid under the standard. Tests: `tests/test-structure.mjs`.
Aim: any entity can be made of parts that have materials and states, sense their surroundings, change state by rules, and give things off in each state. Fire spreading onto a tree is the first proof. The same model is meant to carry over to regions of an image later.

## 1. Why a new layer

Today a script has tendencies (numbers) and reactions (when a sense is above or below a level, scale or add to a tendency). That is enough for continuous behaviour such as wind shortening a flame. It cannot say that a leaf is *now burning* and therefore *gives off heat*, or that a trunk has been *charred*. Those are states with outputs and one-way transitions.

## 2. What is added (all optional, so existing scripts stay valid and unchanged)

| Field | Meaning |
|---|---|
| `type: "structure"` | New type: an entity made of parts. The six existing types are unchanged. |
| `materials` | Named property sets. Each value carries `value`, `unit` and `label`. |
| `parts` | The kinds of part: `id`, `kind`, `count`, `material`, `attachedTo`. |
| `setup.layout` | Parameters of the generator that places the parts (artistic). `partLimit` caps cost. |
| `states` | The states a part can be in. Each can have `writes` (heat, smoke), `spawns` (embers) and `look` (artistic hints only). |
| `initialState` | Where every part starts. |
| `transitions` | `from`, `to`, `when`, `label`. `when` can test a sense above or below a level `for` a time, test a sense against a material property (`aboveMaterial`), combine conditions (`any`, `all`), or test `elapsedInState`. |
| New measures for tests | `firstIgnited`, `partsInState:<part>:<state>`, `partsBurning`, `swayRatio:<partA>:<partB>`. |
| New senses | `flameContact`, `emberLanding`, `wetness`, alongside the existing `heat` and `wind`. |

The existing `reactions` keep working for continuous tendencies. A reaction may also target a material property (`"material": "*"`) or a part (`"part": "*"`).

## 3. How fire spreads without being scripted

1. A part in the `flaming` state writes heat into the shared heat field at its position and spawns embers.
2. Another part senses that heat (or an ember landing) at its own position.
3. Its transitions decide whether it dries, smoulders, flames, chars or turns to ash.

So spread, order (leaves first, trunk last) and distance limits come from the numbers, not from a script that names who ignites whom. The same rule works between two trees, or a tree and a fence.

## 4. Validator rules (to be implemented, with tests that reject each case)

- Every `transitions.from` and `to`, and `initialState`, must be a defined state. At most one `terminal` state needs no outgoing transition.
- Every state must be reachable from `initialState`.
- Every `when.sense` must be in `senses`. Every `aboveMaterial` must name a property that all used materials define.
- Every part's `material`, and every `attachedTo`, must exist. No cycles in `attachedTo`.
- Every value in `materials` has a `label` from the five allowed (`source-derived` needs a source, `sample` may not carry one). Same rule as today.
- Part count after layout must not exceed `partLimit` (hard maximum 200 per structure).
- `look` is advisory: it never changes the simulation or a hash.

## 5. Cost and determinism

- Parts are stepped in a fixed order with the existing seeded random numbers. The same seed gives the same result.
- Heat is read from the shared field, which already exists, so a tree with 100 parts costs a few thousand small operations per step. To be measured, not assumed.
- Leaves are clusters (18 in the example), not single leaves. Single leaves can be a later option.

## 6. What this is not

- Not a validated wildfire or wood-combustion model. Ignition heat, moisture, burn times and char rates are ASSUMED placeholders.
- Not a renderer. `look` hints are artistic and feed the Studio later.
- Not image understanding. For an image, regions would play the role of parts and a material would be assigned to each region. That is a later phase.

## 7. Generality check (before rolling out)

After the tree, the gecko gets states through the same fields. For example `calm → alert → fleeing → sheltering → recovered`, with transitions on `disturbance` and `heat`, plus a `scorched` state when heat exposure stays high. If that cannot be expressed without changing the standard, the standard is fixed before more entities are converted.

## 8. Questions for sign-off

1. **Part granularity:** leaf clusters (about 18) rather than single leaves. Agree?
2. **Heat:** parts read and write the existing shared heat field (no separate heat model). Agree?
3. **Sway:** wind bending is a render-level effect scaled by material stiffness and does not change ignition. Agree?
4. **Ash and fall:** burnt parts fade or drop as a visual change, not as new physical objects, in the first version. Agree?
5. **Time scale:** a tree burn can take minutes. Tests may run up to an hour (the standard now allows 3600 s). Agree?

## 9. What changed from the sketch (found while implementing)

- **Trunk as segments.** A one-part trunk sensed heat at its centre, 75 units up, and a ground fire never reached it. Root parts now stack as segments from the ground. In the tests, the base segment catches before the top (84 s against 95 s).
- **The "leaves ignite before the trunk near a campfire" test was removed.** The fire's heat reaches only about 2 radii (roughly 30 to 50 units) from the source, and a flame is about 40 units tall, so a ground fire scorches the trunk base first, as real ground fires do. Leaves in a canopy catch first only if something lifts heat up there (large flames or embers). That needs its own test with its own source, not an assumption.
- **What the tests now prove instead:** at equal heat, thin low-ignition-heat parts (leaves) catch while bark does not; wet parts need more heat; a hold time is required before a state changes; a flaming part sets a touching neighbour alight and not one 120 units away; a tree 300+ units from the fire is untouched; branches sway more than the trunk under the same wind (ratio about 9); flaming parts throw embers; the same seed gives the same result.
- **Order independence.** Every part's next state is decided from the current states of all parts, then applied together, so part order does not change the result. Between two separate structures there is a one-step order effect, because the shared heat field is cleared each step.
- **`==` added** as a test operator, for exact counts.
- **Step order.** The world steps force, particles, fire, structure, volume, object, creature. Structures therefore read this step's fire heat.
- **Existing behaviour is unchanged.** `tests/test-scenarios.mjs` reproduces five recorded multi-entity scenarios exactly.

## 10. Step 3: the tree (`scripts/structure.tree.json`)

55 parts: 4 trunk segments (bark), 9 branches (limb), 24 twigs, 18 leaf clusters. Every value is ASSUMED or ARTISTIC. Added `ashTime` per material, so a charred trunk stays charred while leaves turn to ash.

**Built-in tests** (hold on every seed tried: 3, 5, 7, 11, 13, 21):
- beside the fire, the base of the trunk has caught within 200 s
- beside the fire, nearly every part catches (50 or more of 55)
- a burnt trunk is charred and stays charred
- a tree 345 units from the fire is untouched within 10 minutes, even in strong wind
- 100 units away, downwind embers and wind light the tree; upwind they do not
- wind bends branches more than the trunk

**Statistical behaviour** (`tests/test-tree-statistics.mjs`, 12 seeds), observed 10 Dec 2026:
- the trunk base catches before the top in 11 of 12 runs (a strong tendency, not a rule)
- 200 units downwind in strong wind, the tree catches in 6 of 12 runs, all or nothing (52 to 53 parts, or none): ember ignition at that distance is a chance event
- whenever it does catch there, the leaves go before the trunk (6 of 6): embers reach the canopy while the trunk base is out of heat reach
- 100 units away, downwind burns more than upwind in 12 of 12 runs

Single-seed tests of the two order claims were removed because they failed on some seeds. A claim that holds only in most runs is a frequency, not a rule.

**Live scene:** the tree appears in the element mixer (on/off, no amount slider), the inspector shows its materials, parts and states, and it is drawn by state with wind sway as a render offset.

## 11. Generality check: the gecko (result)

**Result: the schema as first built was structure-only, so the standard needed a change. It was made before rolling out further.**

- The state machine (conditions, hold times, time in state, transitions) moved into shared runtime functions (`stateCond`, `stateNext`, `stateApply`) used by both structures (per part) and creatures (per individual). The structure tests are unchanged.
- The validator's state checks moved into one shared function, `validateStateMachine`, so structures and creatures follow the same rules. Creatures have no materials, so material conditions are rejected for them. Creature states cannot write or spawn yet. Other types cannot carry states yet.
- **States feed intelligence:** a creature's behaviour terms can read `state:<name>` (1 in that state, 0 otherwise).
- New creature measures: `inState:<state>`, `everInState:<state>`.

**The gecko (version 1.1):** states calm, alert and scorched. A disturbance above 0.3 makes it alert; 8 s of quiet calms it; 1.5 s of strong heat (above 0.35) scorches it; it recovers after 30 s away from heat. An alert gecko retreats more readily (+0.25), a scorched gecko seeks cover (+0.5) and does not bask (−0.3). All ASSUMED.

**Tests** (`tests/test-creature-states.mjs` and the gecko's built-in tests): 7 validator rejections; a creature without states is still valid on 1.0; a blast at 2 s makes it alert at once and it calms after 8 s; 1 s of heat does not scorch it, 5 s does, for the 30 s recovery; a scorched gecko chose cover for 16 s and never basked, an unheated one never chose cover; the same seed gives the same states; all 4 gecko built-in tests pass (its 2 original tests unchanged).

## 12. Batch 2 (10 Dec 2026): leaves, the fire's life cycle, the moth

**Standard 1.1 now covers four types:** structures (per part), creatures (per individual), objects (per body) and fires (per fire). Forces, particles and volumes do not carry states.

- **Objects** may write heat and smoke (not spawn), use `immobile`, and refer to their own tendencies with `aboveProperty`, `belowProperty` and `elapsedInState.atLeastProperty`. Objects without states keep the original burn logic.
- **Fires** may read their own quantities as `self:<name>` (`heatRatio`, `burnedFraction`, `pastPeak`, `inFlameRange`, `fuel`). Fires without states (the test fire) keep the fuel thresholds.

**Leaves:** dry, wet, smouldering, flaming, ash. Wet leaves do not catch; smouldering goes out if the heat goes away; a flaming leaf lights one 6 units away, not one 220 away; ash stays put in a gale. The combined scenario was re-recorded on purpose (flaming leaves give off heat, which loosens nearby leaves).

**Campfire life cycle:** growth, developed (4.5 min), decline (14.4 min), smouldering (23.0 min), out (28.5 min). Thresholds are labelled values in the script, not code constants.

**Moth:** resting, drawn (dusk with the lantern near, no smoke), fleeing (after a blast, settles after 6 s of quiet), singed (1 s of strong heat; then it roosts and avoids the light). An unhurt moth sought the light for 22 s; a singed one never did and roosted instead.

**A test that changed, and why:** two existing tests checked that moths leave smoke drifting over their roost at dusk (sun 0.05). With states, dusk is when moths are drawn to the lantern, about 300 units from that smoke, so they never met it. That is a change in where moths are at dusk, not a loss of smoke avoidance. With the owner's approval both tests now run at sun 0.3, where moths are not drawn. The moth's own test passes on seeds 3, 5, 7, 11, 13 and 21; the runtime test shows exposure 0.000 against 0.281 without the behaviour.
