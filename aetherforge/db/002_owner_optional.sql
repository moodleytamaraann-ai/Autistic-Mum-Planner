-- AetherForge migration 002 — APPLIED 10 Dec 2026 as Supabase migration "aetherforge_002_owner_optional" (owner decision).
-- Published pages cannot reach the database (fetch to other hosts is blocked) and the project has no sign-in users,
-- so versions are recorded from the backend (tools/brain-sync.mjs). The owner is therefore optional.
-- Touches only the four aetherforge tables; nothing in kcs. Row level security stays on and the policies stay, so no
-- signed-in or anonymous user can read or write these rows through the API.
alter table aetherforge.scripts          drop constraint scripts_owner_id_fkey,          alter column owner_id drop not null;
alter table aetherforge.script_revisions drop constraint script_revisions_owner_id_fkey, alter column owner_id drop not null;
alter table aetherforge.evidence_links   drop constraint evidence_links_owner_id_fkey,   alter column owner_id drop not null;
alter table aetherforge.test_runs        drop constraint test_runs_owner_id_fkey,        alter column owner_id drop not null;
alter table aetherforge.scripts drop constraint scripts_owner_id_script_key_key;
alter table aetherforge.scripts add constraint scripts_script_key_key unique (script_key);
-- the dashboard step "Exposed schemas" is not needed: nothing reads these tables through the API
