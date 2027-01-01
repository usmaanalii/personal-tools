begin;
create extension if not exists pgtap with schema extensions;
select plan(15);
insert into auth.users(id) values
 ('23100000-0000-4000-8000-000000000001'),
 ('23100000-0000-4000-8000-000000000002');
insert into public.prototype_hifz_pages
select id, 'qul-1405h', 2, array[2,1], array[2,5], date '2026-01-01'
from auth.users where id in ('23100000-0000-4000-8000-000000000001','23100000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '23100000-0000-4000-8000-000000000001';
insert into public.prototype_hifz__repeats
select *,null::date,date '2026-01-01',array[2,2],array[2,4]
from public.prototype_hifz_pages;
select is((select count(*) from public.prototype_hifz__repeats where scheduled_date is null),1::bigint,'Practice is saved before the first scheduled reading');
delete from public.prototype_hifz__repeats where scheduled_date is null;
reset role;

insert into public.prototype_hifz_completions
select *, date '2026-01-02', date '2026-01-02', 4 from public.prototype_hifz_pages
where user_id in ('23100000-0000-4000-8000-000000000001','23100000-0000-4000-8000-000000000002');
select is((select full_page from public.prototype_hifz_completions where user_id='23100000-0000-4000-8000-000000000001'),true,'An exact edition match is a full page');
insert into public.prototype_hifz_pages values ('23100000-0000-4000-8000-000000000002','qul-1405h',3,array[2,7],array[2,8],date '2026-01-01');
insert into public.prototype_hifz_completions
select *,date '2026-01-02',date '2026-01-02',0 from public.prototype_hifz_pages where user_id='23100000-0000-4000-8000-000000000002' and page=3;
select is((select full_page from public.prototype_hifz_completions where user_id='23100000-0000-4000-8000-000000000002' and page=3),false,'A partial passage is excluded');
set local role authenticated;
set local request.jwt.claim.sub = '23100000-0000-4000-8000-000000000001';
update public.prototype_hifz_completions set mistakes=0, recited_at='2026-01-01 23:45Z',
 recited_timezone='Asia/Karachi', time_source='manual', image_added_at='2026-01-03 08:00Z';
select is((select mistakes from public.prototype_hifz_completions),0,'Owner can correct their own count');
select throws_ok($$update public.prototype_hifz_completions set recited_period='Morning'$$,'23514',null,'Cannot mix exact and approximate time');
select throws_ok($$update public.prototype_hifz_completions set recited_timezone='UTC'$$,'23514',null,'Recital date is local');
select is((select image_added_at from public.prototype_hifz_completions),timestamptz '2026-01-03 08:00Z','Image time can differ from recitation time');
select throws_ok($$insert into public.prototype_hifz__repeats select *,date '2026-01-02',date '2026-01-01',first_aayah,last_aayah from public.prototype_hifz_pages$$,'42501',null,'A repeat cannot precede its source reading');
insert into public.prototype_hifz__salah select *,date '2026-01-02',date '2026-01-06',first_aayah,last_aayah from public.prototype_hifz_pages;
insert into public.prototype_hifz__repeats select *,date '2026-01-02',date '2026-01-06',first_aayah,last_aayah from public.prototype_hifz_pages;
select is((select count(*) from public.prototype_hifz__repeats),1::bigint,'Both types can be logged several days later');
insert into public.prototype_hifz__repeats
  (user_id,edition,page,first_aayah,last_aayah,start_date,scheduled_date,recited_date,from_aayah,to_aayah,attempt_id,marks)
select *,date '2026-01-02',date '2026-01-06',first_aayah,last_aayah,
       '00000000-0000-4000-8000-000000000368','[{"ref":"2:2:1","kind":"Mistake"}]'
from public.prototype_hifz_pages;
select is((select count(*) from public.prototype_hifz__repeats),2::bigint,'Two attempts on the same day and range count separately');
delete from public.prototype_hifz__repeats where attempt_id='00000000-0000-4000-8000-000000000368';
set local request.jwt.claim.sub = '23100000-0000-4000-8000-000000000002';
select is_empty($$select * from public.prototype_hifz__repeats$$,'No cross-account practice');
select is((select mistakes from public.prototype_hifz_completions where page=2),4,'No cross-account correction');
delete from public.prototype_hifz__repeats;
reset role;
delete from auth.users where id='23100000-0000-4000-8000-000000000002';
select is((select count(*) from public.prototype_hifz__repeats where user_id='23100000-0000-4000-8000-000000000001'),1::bigint,'Other learner retained');
delete from auth.users where id='23100000-0000-4000-8000-000000000001';
select is_empty($$select * from public.prototype_hifz__repeats where user_id='23100000-0000-4000-8000-000000000001'$$,'Account deletion cascades');
set local role anon;
select throws_ok($$select * from public.prototype_hifz__repeats$$,'42501',null,'Private practice');
select * from finish();
rollback;
