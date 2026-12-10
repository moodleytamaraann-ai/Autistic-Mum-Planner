-- AetherForge Behaviour Scripts — migration 001  (approved by the owner and APPLIED 10 Dec 2026 as Supabase migration "aetherforge_001_behaviour_scripts"; updated for script standard 1.1 before applying)
-- Target: Brain organisation → project "Knowledge Circulation System" (ywjxlpfmtgwrnvicdjkm)
-- Touches ONLY schemas aetherforge and aetherforge_internal. Does not create, alter, grant on or reference-constrain anything in kcs.
-- Links to kcs knowledge are stored as plain UUIDs (no foreign key), keeping the two systems isolated as the schema comments require.
-- Security: Row Level Security on every table; only the signed-in owner can read or write their rows; anonymous access gets nothing.
-- Revisions are append-only (no update/delete policy), so every version of a script is kept with its fingerprint.

begin;

-- ---------- helper (private schema, not exposed to the API) ----------
create or replace function aetherforge_internal.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

-- ---------- scripts: one row per script (the "card") ----------
create table aetherforge.scripts (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  script_key        text not null check (script_key ~ '^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$'),   -- e.g. creature.moth
  name              text not null check (length(name) between 1 and 120),
  type              text not null check (type in ('force','particles','volume','object','creature','fire','structure')),
  status            text not null default 'draft' check (status in ('draft','reviewed','approved')),
  current_revision  integer not null default 1 check (current_revision >= 1),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (owner_id, script_key)
);
comment on table aetherforge.scripts is 'AetherForge behaviour scripts (aetherforge.script 1.0 and 1.1). One row per script; versions live in script_revisions.';
create trigger scripts_touch before update on aetherforge.scripts for each row execute function aetherforge_internal.touch_updated_at();

-- ---------- script_revisions: immutable JSON documents ----------
create table aetherforge.script_revisions (
  id            uuid primary key default gen_random_uuid(),
  script_id     uuid not null references aetherforge.scripts(id) on delete cascade,
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  revision      integer not null check (revision >= 1),
  document      jsonb not null check (document->>'schema' = 'aetherforge.script' and document ? 'id' and document ? 'type'),
  content_hash  text not null check (content_hash ~ '^[0-9a-f]{64}$'),   -- SHA-256 of the canonical JSON, computed by the app
  validation    jsonb not null default '{}'::jsonb,                        -- validator errors / warnings at save time
  note          text,
  created_at    timestamptz not null default now(),
  unique (script_id, revision)
);
comment on table aetherforge.script_revisions is 'Append-only versions of each script. The document is the full aetherforge.script JSON.';

-- ---------- evidence_links: where each tendency value comes from ----------
create table aetherforge.evidence_links (
  id            uuid primary key default gen_random_uuid(),
  revision_id   uuid not null references aetherforge.script_revisions(id) on delete cascade,
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tendency      text not null,
  label         text not null check (label in ('source-derived','calculated','assumed','artistic','sample')),
  citation      text,
  kcs_item_id   uuid,              -- optional pointer to kcs.knowledge_items(id); deliberately NOT a foreign key
  note          text,
  created_at    timestamptz not null default now(),
  check (label <> 'source-derived' or citation is not null or kcs_item_id is not null),
  check (label <> 'sample' or (citation is null and kcs_item_id is null))   -- a sample is never real data and carries no source
);
comment on column aetherforge.evidence_links.kcs_item_id is 'Plain reference to a kcs knowledge item. No FK so kcs is never altered or locked by AetherForge.';

-- ---------- test_runs: results of a script's built-in tests ----------
create table aetherforge.test_runs (
  id               uuid primary key default gen_random_uuid(),
  revision_id      uuid not null references aetherforge.script_revisions(id) on delete cascade,
  owner_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  host             text not null check (host in ('living-scene','motion-studio','node')),
  runtime_version  text not null,
  passed           integer not null default 0,
  failed           integer not null default 0,
  results          jsonb not null default '[]'::jsonb,
  replay_hash      text,
  created_at       timestamptz not null default now()
);

create index on aetherforge.script_revisions (script_id, revision desc);
create index on aetherforge.evidence_links (revision_id);
create index on aetherforge.evidence_links (kcs_item_id) where kcs_item_id is not null;
create index on aetherforge.test_runs (revision_id, created_at desc);

-- ---------- Row Level Security ----------
alter table aetherforge.scripts          enable row level security;
alter table aetherforge.script_revisions enable row level security;
alter table aetherforge.evidence_links   enable row level security;
alter table aetherforge.test_runs        enable row level security;

create policy "own scripts: read"    on aetherforge.scripts for select to authenticated using (owner_id = (select auth.uid()));
create policy "own scripts: create"  on aetherforge.scripts for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "own scripts: update"  on aetherforge.scripts for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own scripts: delete"  on aetherforge.scripts for delete to authenticated using (owner_id = (select auth.uid()));

create policy "own revisions: read"   on aetherforge.script_revisions for select to authenticated using (owner_id = (select auth.uid()));
create policy "own revisions: add"    on aetherforge.script_revisions for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from aetherforge.scripts s where s.id = script_id and s.owner_id = (select auth.uid())));

create policy "own evidence: read"    on aetherforge.evidence_links for select to authenticated using (owner_id = (select auth.uid()));
create policy "own evidence: add"     on aetherforge.evidence_links for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from aetherforge.script_revisions r where r.id = revision_id and r.owner_id = (select auth.uid())));

create policy "own test runs: read"   on aetherforge.test_runs for select to authenticated using (owner_id = (select auth.uid()));
create policy "own test runs: add"    on aetherforge.test_runs for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from aetherforge.script_revisions r where r.id = revision_id and r.owner_id = (select auth.uid())));

-- ---------- grants: signed-in users only; anonymous gets nothing ----------
grant usage on schema aetherforge to authenticated;
grant select, insert, update, delete on aetherforge.scripts to authenticated;
grant select, insert on aetherforge.script_revisions, aetherforge.evidence_links, aetherforge.test_runs to authenticated;
revoke all on all tables in schema aetherforge from anon;

commit;

-- AFTER this runs, one dashboard step is needed (not SQL): Project Settings → Data API → Exposed schemas → add "aetherforge".
-- aetherforge_internal stays unexposed.
