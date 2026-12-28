begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select is((select public from storage.buckets where id = 'qul-private'), false, 'the QUL bucket is private');

insert into storage.objects (bucket_id, name)
values ('qul-private', '10000000-0000-4000-8000-000000000001/v1/index.bin'),
       ('qul-private', '10000000-0000-4000-8000-000000000002/v1/index.bin');

set local role anon;
select is((select count(*) from storage.objects where bucket_id = 'qul-private'), 0::bigint, 'guests cannot read the library');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select results_eq(
  $$select name from storage.objects where bucket_id = 'qul-private'$$,
  $$values ('10000000-0000-4000-8000-000000000001/v1/index.bin'::text)$$,
  'a reader sees only their own library'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('qul-private', '10000000-0000-4000-8000-000000000001/v1/extra.bin')$$,
  '42501', null, 'readers cannot upload files'
);

select * from finish();
rollback;
