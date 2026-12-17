begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
select fail('S8 deliberate pgTAP failure');
select * from finish();
rollback;
