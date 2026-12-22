begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id) values
  ('18300000-0000-4000-8000-000000000001'),
  ('18300000-0000-4000-8000-000000000002');

set local role service_role;
do $$
begin
  perform set_config('test.learned_at', (public.prototype_quran_vocabulary__learn_word(
    '18300000-0000-4000-8000-000000000001', 'كِتَٰب', 1, '2:2:2'
  )).learned_at::text, true);
end;
$$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '18300000-0000-4000-8000-000000000001';

select results_eq(
  $$ select identity_key, identity_version, occurrence
     from public.prototype_quran_vocabulary__known_words $$,
  $$ values ('كِتَٰب'::text, 1, '2:2:2'::text) $$,
  'The owner reads the saved identity, version and original occurrence'
);

select results_eq(
  $$ select * from public.prototype_quran_vocabulary__known_keys(array['كِتَٰب', 'بَاب']) $$,
  $$ values ('كِتَٰب'::text) $$,
  'A page lookup returns the learned key from the supplied candidates'
);

set local request.jwt.claim.sub = '18300000-0000-4000-8000-000000000002';

select is_empty(
  $$ select identity_key from public.prototype_quran_vocabulary__known_words $$,
  'A second signed-in account sees no learned words from the owner'
);

reset role;
set local role service_role;
do $$
begin
  perform set_config('test.removal_id', public.prototype_quran_vocabulary__remove_word(
    '18300000-0000-4000-8000-000000000001', 'كِتَٰب'
  )::text, true);
end;
$$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '18300000-0000-4000-8000-000000000001';

select is_empty(
  $$ select identity_key from public.prototype_quran_vocabulary__known_words $$,
  'The owner stops seeing a removed word'
);

reset role;
set local role service_role;
do $$
begin
  perform public.prototype_quran_vocabulary__undo_remove_word(
    '18300000-0000-4000-8000-000000000001', 'كِتَٰب', current_setting('test.removal_id')::uuid
  );
end;
$$;

reset role;
set local role authenticated;

select results_eq(
  $$ select occurrence, learned_at from public.prototype_quran_vocabulary__known_words $$,
  $$ values ('2:2:2'::text, current_setting('test.learned_at')::timestamptz) $$,
  'Undo restores the original occurrence and learning time'
);

reset role;
set local role service_role;
do $$
begin
  perform public.prototype_quran_vocabulary__remove_word(
    '18300000-0000-4000-8000-000000000001', 'كِتَٰب'
  );
  perform public.prototype_quran_vocabulary__learn_word(
    '18300000-0000-4000-8000-000000000001', 'كِتَٰب', 1, '2:53:4'
  );
end;
$$;

reset role;
set local role authenticated;

select results_eq(
  $$ select occurrence, learned_at > current_setting('test.learned_at')::timestamptz
     from public.prototype_quran_vocabulary__known_words $$,
  $$ values ('2:53:4'::text, true) $$,
  'Relearning a removed word saves a new occurrence and learning time'
);

reset role;
set local role anon;
reset request.jwt.claim.sub;

select throws_ok(
  $$ select * from public.prototype_quran_vocabulary__known_words $$,
  '42501', null, 'Anonymous readers cannot select learned words'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '18300000-0000-4000-8000-000000000001';

select throws_ok(
  $$ insert into public.prototype_quran_vocabulary__known_words
     (user_id, identity_key, identity_version, occurrence)
     values (auth.uid(), 'بَاب', 1, '2:58:10') $$,
  '42501', null, 'The owner cannot directly insert a learned word'
);

select throws_ok(
  $$ select public.prototype_quran_vocabulary__learn_word(
     auth.uid(), 'بَاب', 1, '2:58:10') $$,
  '42501', null, 'The owner cannot call the service-only learning operation'
);

select throws_ok(
  $$ select public.prototype_quran_vocabulary__remove_word(auth.uid(), 'كِتَٰب') $$,
  '42501', null, 'The owner cannot call the service-only removal operation'
);

select throws_ok(
  $$ select public.prototype_quran_vocabulary__undo_remove_word(
     auth.uid(), 'كِتَٰب', current_setting('test.removal_id')::uuid) $$,
  '42501', null, 'The owner cannot call the service-only restoration operation'
);

reset role;
set local role service_role;
create temporary table confirmed_learning as
  select occurrence, learned_at from public.prototype_quran_vocabulary__known_words;
do $$
begin
  perform public.prototype_quran_vocabulary__learn_word(
    '18300000-0000-4000-8000-000000000001', 'كِتَٰب', 1, '2:85:25'
  );
end;
$$;

select results_eq(
  $$ select occurrence, learned_at from public.prototype_quran_vocabulary__known_words $$,
  $$ select occurrence, learned_at from confirmed_learning $$,
  'Learning an equivalent occurrence again preserves the saved origin and time'
);

do $$
begin
  perform set_config('test.new_removal_id', public.prototype_quran_vocabulary__remove_word(
    '18300000-0000-4000-8000-000000000001', 'كِتَٰب'
  )::text, true);
end;
$$;

select is(
  public.prototype_quran_vocabulary__remove_word('18300000-0000-4000-8000-000000000001', 'كِتَٰب'),
  current_setting('test.new_removal_id')::uuid,
  'Repeating a removal returns the same receipt'
);

select is(
  (public.prototype_quran_vocabulary__undo_remove_word(
    '18300000-0000-4000-8000-000000000001', 'بَاب', current_setting('test.new_removal_id')::uuid
  )).occurrence,
  null::text,
  'The current receipt cannot restore another identity'
);

select is(
  (public.prototype_quran_vocabulary__undo_remove_word(
    '18300000-0000-4000-8000-000000000002', 'كِتَٰب', current_setting('test.new_removal_id')::uuid
  )).occurrence,
  null::text,
  'The current receipt cannot restore another owner’s word'
);

select is(
  (public.prototype_quran_vocabulary__undo_remove_word(
    '18300000-0000-4000-8000-000000000001', 'كِتَٰب', current_setting('test.removal_id')::uuid
  )).occurrence,
  null::text,
  'An older receipt cannot restore a more recent removal'
);

reset role;
delete from auth.users where id = '18300000-0000-4000-8000-000000000001';

set local role service_role;

select is_empty(
  $$ select identity_key from public.prototype_quran_vocabulary__known_words
     where user_id = '18300000-0000-4000-8000-000000000001' $$,
  'Deleting the account deletes its learned words'
);

select * from finish();
rollback;
