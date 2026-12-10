# AetherForge Entity Studio v1.0.1
## Operational Knowledge + Episode Memory

A separate release built from v0.8. The v0.8 archive remains unchanged.

### New in v0.9
- **Operational Knowledge Bridge:** the live Gecko cognition pipeline can retrieve exact entity–stimulus records from the v0.8 local Knowledge Layer index (`af-knowledge-index-v08`).
- **Knowledge-influenced decisions:** matched threat, familiarity, vulnerability, interest, response and confidence are evaluated as part of interpretation. The current deterministic gecko profile adjusts candidate utility scores for retreat, shelter, observation and exploration.
- **Stimulus selector:** select Dog, Mouse or Roach in the Live Intelligence Inspector to test a relationship. The selector supplies a contextual stimulus label; it is not yet a rendered or physically sensed animal.
- **Episode memory:** decisions associated with a known stimulus are recorded locally under `af-episode-memory-v09`, including entity, stimulus, selected behaviour, source knowledge ID and timestamp.
- **Decision provenance:** the engine trace reports the knowledge match, risk estimate, authored response, confidence and number of prior episodes.
- **Generic core extension:** `EntityIntelligenceCore` accepts an optional knowledge engine. Smoke and other profiles remain operational without it.

### Use
1. Extract the ZIP and enter the inner `AetherForge_Entity_Studio_v0.9` folder.
2. Run `python -m http.server 8014` in Termux.
3. Open `http://127.0.0.1:8014`.
4. In Knowledge Layer, add records for **Gecko → Dog**, **Gecko → Mouse**, or **Gecko → Roach**. Keep confidence labels honest; test fixtures and illustrative assumptions should remain `hypothesis`.
5. Open Live Intelligence Inspector, choose the matching stimulus and press Re-evaluate. Inspect the decision trace.
6. Export the Knowledge Layer index as before. Episode memory remains device-local in browser localStorage; this release does not yet provide a dedicated episode-memory export UI.

### Data and safety boundaries
- No Supabase tables, grants, API exposure or GitHub repository changes were made.
- No AI model training or fine-tuning occurs.
- Knowledge is only applied to an exact entity + stimulus match. Unknown stimuli do not inherit unrelated records.
- Familiarity moderates risk; it does not erase threat.
- Confidence is carried through unchanged. A hypothesis is not promoted to observed or supported.
- The risk equation and score adjustments are provisional authored heuristics, not biological constants or validated animal behaviour.
- Episode memory records decisions, not proof that the decision was correct. No automatic learning/update of knowledge occurs.
- The stimulus selector is an experimental input, not automatic perception of another entity.
- Knowledge integration currently affects the Gecko profile only. Smoke continues through its specialist profile/adapter and is not given animal threat semantics.
- localStorage is browser/device-local and can be cleared by the browser. Export knowledge records for portability.

### Verification
- Existing v0.8 tests retained and run.
- New deterministic knowledge-runtime tests cover exact-match retrieval, decision influence, confidence preservation, episode recording and unknown-stimulus isolation.
- JavaScript syntax checks and ZIP integrity checks are included in the engineering log.
- Headless Chromium was attempted for visual/browser validation but did not complete in this environment. Full browser interaction and Android device rendering are therefore **not certified**; user device verification remains outstanding.

## v1.0 — Entity Specification + Social and Embodied Awareness

A focused evolution of v0.9. The v0.9 archive remains unchanged.

### What changed
- **Reusable baseline catalogue:** Human child, human adult, general dog and general cat. These are authoring templates, not breed-level biological models.
- **Composable personality tendencies:** trust, caution, sociability, curiosity, reactivity and approach tendency. Presets are starting points; sliders override them independently.
- **Layered entity specification:** baseline/classification, capabilities, physical limits, personality and individual notes are separate. Export produces a portable JSON specification.
- **Social cue pipeline:** visibility/detectability → gaze/head/body cue detection → context/personality interpretation → ranked response. Cues remain uncertain and do not assert hidden intent.
- **Reciprocal interaction experiment:** adjust distance, familiarity, gaze, head orientation, body orientation and visibility; inspect the deterministic decision trace; record an encounter without automatic personality changes.
- **Prior encounter count:** recorded outcomes can be surfaced as history context, but do not silently train or alter the entity.

### Scope deliberately not added
No breed catalogue, detailed anatomy system, automatic camera/vision recognition, facial-expression classifier, LLM reasoning, cloud sync, Supabase integration, or general-purpose learning loop. Those would add complexity before the baseline interaction model is validated.

### Important limitations
- Baseline numeric values and personality presets are illustrative authoring defaults (`hypothesis`), not empirical species measurements.
- Human child/adult profiles are distinct developmental templates, not developmental science models.
- The social test is an abstract 2D cue experiment, not a realistic animated human/dog/cat simulation.
- The current interaction engine uses authored deterministic heuristics. It is intended to test architecture and inspectability, not claim biological validity.
- The observer currently evaluates one target at a time. Automatic multi-entity vision and world-space tracking remain future work.
- Local browser data remains device-local; exported JSON is the portability mechanism.

### Run
Extract the ZIP, enter the inner folder, run `python -m http.server 8015`, then open `http://127.0.0.1:8015`. Choose **Social awareness** in the left navigation.
