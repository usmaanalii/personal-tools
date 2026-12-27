set local search_path = pg_catalog;
with application as (
  select oid, nspname from pg_namespace
  where nspname !~ '^pg_'
    and nspname not in (
      'information_schema', 'auth', 'storage', 'realtime', '_realtime',
      'supabase_functions', 'supabase_migrations', 'graphql', 'graphql_public',
      'extensions', 'vault', 'pgbouncer', 'cron'
    )
), objects as (
  select case when relkind in ('v','m') then 'views' else 'tables' end as kind,
    format('%I.%I', nspname, relname) as name, c.oid, 'pg_class'::regclass as classid
  from pg_class c join application n on n.oid = c.relnamespace
  where relkind in ('r','p','v','m','f')
  union all
  select 'routines', format('%I.%I(%s)', nspname, proname, oidvectortypes(proargtypes)),
    p.oid, 'pg_proc'::regclass
  from pg_proc p join application n on n.oid = p.pronamespace
), inventory as (
  select kind, json_agg(name order by name) as names
  from objects o
  where not exists (
    select from pg_depend d
    where d.classid = o.classid and d.objid = o.oid and d.deptype = 'e'
  )
  group by kind
)
select coalesce(json_object_agg(kind, names), '{}'::json) from inventory;
