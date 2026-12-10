# Next batch: states for more entities (proposal for sign-off)

Status: **approved 10 Dec 2026 and built (see STATES_AND_REACTIONS_SCHEMA.md, section 12).** Follows the agreed rule: roll out the parts/states/reactions layer in batches, tests and register updated each time.

## Order and why

1. **Leaves (object.leaves)**: they already burn (a single `burnt` flag). Fire is our proven case, and leaves are what a fire meets first on the ground.
2. **The fire's own life cycle (element.campfire)**: replace the hard-coded stage thresholds (`FIRE_CONST.smoulderFuel`, `outFuel`) with states: ignition, growth, developed, decline, smouldering, out. The measured burn curve already gives these phases.
3. **Moth (creature.moth)**: a second creature, to show the gecko result was not a one-off.

Smoke, fog and wind keep their current form for now: they are fields, not things with states.

## Done criteria

**Leaves**
- Objects can carry states per body (the standard allows structures and creatures today; objects are added the same way, behind the same validator).
- States: dry, wet, smouldering, flaming, ash. Wet comes from the `wetness` field.
- All 4 existing leaf tests still pass.
- New tests: wet leaves do not catch at a heat that dry ones do; a flaming leaf sets a touching dry leaf alight; ash leaves no longer lift in the wind.
- Scenario regression updated only where behaviour is meant to change, with the reason in the commit.

**Fire life cycle**
- Stages come from the burn curve: growth until the peak, developed while heat release stays above a set share of peak, decline after, smouldering below the Heskestad range, out at the extinction rule.
- The stage thresholds become labelled values in the script (assumed), not constants in the code.
- All 8 campfire tests still pass; new tests: each stage is reached in order, and none is skipped or repeated.
- The test fire keeps its fraction model and its tests.

**Moth**
- States: resting, drawn to light, singed, fleeing. Singed after held heat; drawn to light at dusk.
- Its 4 existing tests still pass; new tests for each transition and one where a state changes its choice of behaviour.

## Not in this batch

Sourced values (validation phase), images, sound, and the Studio's original effects in the other labs.

## Decision needed

Approve this order (leaves, fire life cycle, moth) and these done criteria?
