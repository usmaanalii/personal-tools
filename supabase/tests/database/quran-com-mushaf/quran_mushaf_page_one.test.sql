begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

set local role service_role;
select results_eq(
  'select revision, retained from public.quran_mushaf_page_one',
  'values (0, null::jsonb)',
  'The refresh worker starts with one empty publication'
);
update public.quran_mushaf_page_one
set revision = 1, retained = '{"checkpoint":"new","page":null,"unpublished":["mushafs/1"]}'
where revision = 0;

update public.quran_mushaf_page_one
set revision = 1, retained = '{"checkpoint":"stale","page":null,"unpublished":["mushafs/1"]}'
where revision = 0;

select results_eq(
  'select revision, retained->>''checkpoint'', last_synced_at from public.quran_mushaf_page_one',
  'values (1, ''new'', now())',
  'The store keeps the winning refresh and records its completion time'
);
reset role;

set local role anon;
select throws_ok(
  'select retained from public.quran_mushaf_page_one',
  '42501', 'permission denied for table quran_mushaf_page_one',
  'Anonymous clients cannot read the page or its checkpoint'
);
reset role;

set local role authenticated;
select throws_ok(
  'update public.quran_mushaf_page_one set retained = null',
  '42501', 'permission denied for table quran_mushaf_page_one',
  'Signed-in clients cannot modify the published page'
);
reset role;

select * from finish();
rollback;
