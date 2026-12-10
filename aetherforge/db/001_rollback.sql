-- Undo migration 001. Removes only what 001 created; the two schemas themselves stay (they existed before).
begin;
drop table if exists aetherforge.test_runs;
drop table if exists aetherforge.evidence_links;
drop table if exists aetherforge.script_revisions;
drop table if exists aetherforge.scripts;
drop function if exists aetherforge_internal.touch_updated_at();
revoke usage on schema aetherforge from authenticated;
commit;
