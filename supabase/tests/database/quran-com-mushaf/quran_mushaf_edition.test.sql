-- The API connection role preloads safeupdate before switching to service_role.
\connect - authenticator

begin;
set local role service_role;
set local search_path = public, extensions;
select plan(6);

create temporary table safeupdate_probe (id integer);

select throws_ok(
  'update safeupdate_probe set id = 1',
  '21000',
  'UPDATE requires a WHERE clause',
  'The API connection rejects an update without a WHERE clause'
);

select public.quran_mushaf_publish_edition(
  0,
  'edition-checkpoint',
  (
    select jsonb_agg(jsonb_build_object('number', page, 'lines', '[]'::jsonb))
    from generate_series(1, 604) as page
  ),
  '[]'::jsonb
);

select is(
  public.quran_mushaf_read_page(604)->'page'->>'number',
  '604',
  'A committed edition serves its last page by number'
);

select public.quran_mushaf_publish_edition(1, 'fresh-checkpoint', null, '[]'::jsonb);

select results_eq(
  'select revision, checkpoint, public.quran_mushaf_read_page(604)->''page''->>''number'' from public.quran_mushaf_edition',
  'values (2, ''fresh-checkpoint'', ''604'')',
  'An unchanged refresh records its checkpoint and continues serving the edition'
);

select results_eq(
  'select retained->>''checkpoint'', retained->''page'' from public.quran_mushaf_page_one',
  $$values ('fresh-checkpoint', '{"lines":[]}'::jsonb)$$,
  'The deployed page-one reader receives the edition page in its existing format'
);

select throws_ok(
  $$select public.quran_mushaf_publish_edition(1, 'stale-checkpoint', null, '["mushafs/1"]')$$,
  '40001',
  'The Mushaf edition revision changed',
  'An older worker cannot overwrite or withdraw the committed edition'
);

select public.quran_mushaf_publish_edition(2, 'withdrawn-checkpoint', null, '["mushafs/1"]');

select is(
  public.quran_mushaf_read_page(604),
  null::jsonb,
  'Withdrawing a required resource removes its edition from the read path'
);

select * from finish();
rollback;
