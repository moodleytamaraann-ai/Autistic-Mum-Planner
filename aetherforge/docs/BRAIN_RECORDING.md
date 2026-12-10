# How scripts are recorded in the Brain

**What the Brain holds** (Supabase project Knowledge Circulation System, schema `aetherforge`, never `kcs`): for every script, each version as a full document with its SHA-256 fingerprint, its evidence labels (assumed, artistic, calculated, source-derived, sample), the validator's result and a run of its built-in tests. Versions are append-only: a change adds a new revision; nothing is overwritten.

**Why the backend does the recording, not the page.** A published page cannot make network calls to other sites, and the project has no sign-in users. So the page never connects to the Brain. Everything the app needs is inside the page, and the Brain is the record behind it.

**How a change is recorded** (done by the assistant after any change to `aetherforge/scripts/*.json`):
1. `node tools/build-library.mjs` (rebuilds the bundled library).
2. Read what the Brain holds: `select script_key, current_revision, content_hash from aetherforge.scripts;` and save it as JSON.
3. `node tools/brain-sync.mjs --state state.json --sql out.sql --note "why" --date YYYY-MM-DD`. Only scripts whose fingerprint differs get a new revision. It also rewrites `src/scripts/brainRecord.js`.
4. Apply `out.sql` (it touches only the four aetherforge tables).
5. Check: `node tools/brain-verify.mjs` prints an md5 per script; the same md5 comes from `select s.script_key, md5(r.document::text) from aetherforge.script_revisions r join aetherforge.scripts s on s.id = r.script_id where r.revision = s.current_revision order by 1;`. They must be identical. Also run `db/check_kcs_unchanged.sql` before and after.
6. Rebuild the Studio bundle (`tools/studio-entry.js`) so the page carries the new record.

**What the Studio shows:** on the Behaviour tab, "Brain record: 10 of 10 scripts match their recorded versions". The page computes each script's fingerprint in the browser and compares it with the record it carries. If a script changed and has not been recorded yet, the line turns amber and names it.

**First recording:** 10 Dec 2026, revision 1 of all 10 scripts: 152 evidence labels, 10 test runs (all tests passing). The stored copies matched the repository files by md5. The kcs fingerprint was identical before and after.

**What this is not:** the Brain does not run anything, and recording a value does not verify it. Labels travel with the values: almost all are assumed or artistic, and one is a sample (the test fire's flicker).
