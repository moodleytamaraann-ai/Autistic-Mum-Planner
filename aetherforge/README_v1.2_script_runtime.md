# AetherForge Entity Studio v1.2 — Behaviour Script Standard + Shared Runtime

Separate release built from v1.1. v1.0, v1.0.1 and v1.1 are untouched. On a laptop, open the single-file HTML by double-clicking it; the folder version still runs with `python -m http.server 8015`.

## Plan phases delivered
- **Phase 0 — safety net:** `tests/browser/click-through.cjs` loads the real page in headless Chromium and clicks through every page (23 checks). `LAPTOP_CHECKLIST.md` for your own check.
- **Phase 1 — standard:** `src/scripts/standard.js` (validator, plain-English errors), `docs/SCRIPT_STANDARD.md`, seven example scripts in `scripts/`. Brain migration **drafted, not applied**: `db/001_aetherforge_behaviour_scripts.sql`, `db/001_rollback.sql`, `db/check_kcs_unchanged.sql`.
- **Phase 2 — shared runtime:** `src/runtime/ScriptRuntime.js` runs any valid script; the Live Scene now runs entirely from scripts (wind, smoke, fog, mist, leaves, gecko, moths), with script on/off switches, per-script tests, import and export.

## Tests
- `node tests/test-standard.mjs` — 7 examples valid, 10 broken scripts refused with reasons.
- `node tests/test-runtime.mjs` — all 17 built-in script tests pass; the runtime contains no element-specific words; replay identical; cross-script sensing; switching off; refusal of invalid scripts; cost ≈0.7 ms per step for all seven scripts.
- Earlier suites (`test-core`, `test-studio`, `test-blueprints`, `test-knowledge-runtime`, `tests/test-v1.0`) still pass.
- Brain migration dry-run on a throwaway local Postgres 16 with Supabase-style roles: applies cleanly; kcs fingerprint identical before/after; owner-only access; versions cannot be edited or deleted; other users and anonymous access refused; rollback clean.

## Not done / limits
- Brain is not connected yet (Phase 3 waits for your approval of the migration).
- Script Lab forms (Phase 4) and the Motion Studio host (Phase 5) are not built.
- Engines are simple approximations, not fluid or biological models; every tendency carries its evidence label.
- The code block is not a security sandbox.
- Not tested on your laptop yet; not tested inside the artifact viewer (downloads/exports do not work there).
- Finding to decide: the original v0.5 gecko weight raises "seek shade" when it is **cooler** (uses 1 − temperature). Kept faithful in `creature.gecko`; probably intended the other way.
