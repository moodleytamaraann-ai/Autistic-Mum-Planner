-- Read-only fingerprint of kcs: run before and after migration 001; the two results must be identical.
select
  (select count(*) from information_schema.tables where table_schema = 'kcs')                                   as kcs_tables,
  (select md5(string_agg(table_name||'.'||column_name||':'||data_type||':'||is_nullable, ',' order by table_name, ordinal_position))
     from information_schema.columns where table_schema = 'kcs')                                                   as kcs_columns_md5,
  (select md5(coalesce(string_agg(polname||':'||polrelid::regclass::text, ',' order by polrelid::regclass::text, polname),''))
     from pg_policy p join pg_class c on c.oid = p.polrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'kcs') as kcs_policies_md5,
  (select md5(coalesce(string_agg(grantee||':'||table_name||':'||privilege_type, ',' order by grantee, table_name, privilege_type),''))
     from information_schema.role_table_grants where table_schema = 'kcs')                                         as kcs_grants_md5,
  (select count(*) from kcs.knowledge_items)          as knowledge_items,
  (select count(*) from kcs.knowledge_relationships)  as relationships,
  (select count(*) from kcs.knowledge_sources)        as sources;

-- Result before and after migration 001 (10 Dec 2026), identical:
-- kcs_tables 24 · columns f65733ea4036bf23ae9ada742b1d07a9 · policies 2d86bdabbc06ffea4f9314336640522a
-- grants 4c5096e2a602fe26e3a04e8c844f5ff2 · knowledge_items 33 · relationships 57 · sources 77
