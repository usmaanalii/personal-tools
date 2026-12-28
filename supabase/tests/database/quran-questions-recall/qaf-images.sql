begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into auth.users (id) values ('22400000-0000-4000-8000-000000000001');
insert into public.prototype_quran_questions_recall__questions (user_id, id, question, answer, personal_note, capture_details)
values (
  '22400000-0000-4000-8000-000000000001', '22400000-0000-4000-8000-000000000002',
  'Opening?', 'Edited answer', 'My note',
  '{"summary":"Qaf · Opening","qaf_works":["Book"],"blocks":[
    {"kind":"text","text":"Original"},
    {"kind":"image","label":"Old","description":"First","attachment":"data:image/png;base64,AAAA"}
  ]}'
);

set local role authenticated;
set local request.jwt.claim.sub = '22400000-0000-4000-8000-000000000001';

create function pg_temp.check_import() returns text language plpgsql as $$
declare
  original public.prototype_quran_questions_recall__questions;
  actual public.prototype_quran_questions_recall__questions;
  first_save boolean;
  repeated boolean;
  images jsonb := '[
    {"kind":"image","label":"Renamed","description":"First","attachment":"data:image/png;base64,AAAA"},
    {"kind":"image","label":"New","description":"Second","attachment":"data:image/jpeg;base64,BBBB"},
    {"kind":"image","label":"Copy","description":"Second","attachment":"data:image/jpeg;base64,BBBB"}
  ]';
begin
  select * into strict original from public.prototype_quran_questions_recall__questions;
  first_save := public.prototype_quran_questions_recall__append_qaf_images(original.id, images);
  repeated := public.prototype_quran_questions_recall__append_qaf_images(original.id, images);
  select * into strict actual from public.prototype_quran_questions_recall__questions;

  original.capture_details := jsonb_insert(original.capture_details, '{blocks,2}', images -> 1);

  return is(row(first_save, repeated, actual), row(true, false, original),
    'Reimport adds only the missing image once and leaves the rest of the saved turn unchanged');
end $$;

select pg_temp.check_import();

set local request.jwt.claim.sub = '22400000-0000-4000-8000-000000000003';
select throws_ok(
  $$ select public.prototype_quran_questions_recall__append_qaf_images('22400000-0000-4000-8000-000000000002',
    '[{"kind":"image","label":"Other","description":"Other","attachment":"data:image/png;base64,CCCC"}]') $$,
  'P0002', null, 'A different account cannot append images to this turn'
);

select * from finish();
rollback;
