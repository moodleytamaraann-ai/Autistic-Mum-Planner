# AetherForge Entity Studio v1.0.1 — Interaction Repair

**Release type:** focused defect repair. The v1.0 source and archive remain unchanged.

## User-reported defects
- Add entity did not add an entity to the scene; it reset the active actor or emitted smoke.
- World Builder object placement was unreliable on mobile and constrained placements to the lower portion of the canvas.

## Changes
1. **Add entity** now creates an additional visible scene instance based on the currently active entity's template and colour, positioned separately from the primary actor.
2. Additional scene entities are rendered across the three world/inspector canvases and included in scenario export/import.
3. **World Builder placement** now uses Pointer Events, covering touch, stylus and mouse input.
4. Object placement is allowed across the usable canvas rather than being clamped to a narrow lower band.
5. Select mode supports dragging a placed object to reposition it; Remove mode removes the object nearest the tap.
6. Only the World Builder canvas receives authoring input. Previously, the same handler was attached to all three canvases.
7. On-screen placement guidance updates with the selected tool.

## Scope and limitations
- Additional scene entities are visible placed instances; they are not yet independent intelligence runtimes and do not have separate cognition, memory or movement controllers. The active library entity remains the primary simulated actor.
- World objects continue to influence the existing simplified 2D context model.
- Scenario files created before this release remain importable; the new `worldEntities` field is optional on import.
- No external services, paid keys, Supabase or GitHub changes.

## Validation
- JavaScript syntax check passed.
- Existing core, blueprint, studio, knowledge-runtime and v1.0 test suites passed.
- ZIP integrity checked at packaging.
- Chromium headless launch timed out in this environment; browser/mobile interaction remains unverified. User testing on Android is required.

## Android run
Extract the ZIP, enter the `AetherForge_Entity_Studio_v1.0` folder, then run:

```bash
python -m http.server 8015
```

Open `http://127.0.0.1:8015` in the browser.
