begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select is((select public from storage.buckets where id = 'qul-resource-browser-private'), false, 'the QUL bucket is private');

insert into storage.objects (bucket_id, name)
values ('qul-resource-browser-private', '10000000-0000-4000-8000-000000000001/v1/index.bin'),
       ('qul-resource-browser-private', '10000000-0000-4000-8000-000000000002/v1/index.bin');

insert into storage.objects (bucket_id, name)
select id, '10000000-0000-4000-8000-000000000001/v1/index.bin'
from storage.buckets where id = 'qul-private';

set local role anon;
select is((select count(*) from storage.objects where bucket_id = 'qul-resource-browser-private'), 0::bigint, 'guests cannot read the library');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select is((select count(*) from storage.objects where bucket_id = 'qul-private'), 0::bigint, 'readers cannot use the retired library URL');

select results_eq(
  $$select name from storage.objects where bucket_id = 'qul-resource-browser-private'$$,
  $$values ('10000000-0000-4000-8000-000000000001/v1/index.bin'::text)$$,
  'a reader sees only their own library'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('qul-resource-browser-private', '10000000-0000-4000-8000-000000000001/v1/extra.bin')$$,
  '42501', null, 'readers cannot upload files'
);

select * from finish();
rollback;
