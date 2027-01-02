create table public.prototype_hifz__workers (
  user_id uuid primary key references auth.users on delete cascade,
  expires timestamptz not null
);
alter table public.prototype_hifz__workers enable row level security;
revoke all on public.prototype_hifz__workers from public, anon, authenticated;
grant select on public.prototype_hifz__workers to authenticated, service_role;
create policy "Check own connection" on public.prototype_hifz__workers
  for select to authenticated using (user_id = (select auth.uid()) and expires > now());

create table public.prototype_hifz__research (
  user_id uuid not null default auth.uid() references public.prototype_hifz__workers on delete cascade,
  edition text not null,
  page integer not null,
  first_aayah integer[] not null,
  last_aayah integer[] not null,
  start_date date not null,
  scheduled_date date not null,
  ref text not null check (ref ~ '^[0-9]{1,3}:[0-9]{1,3}:[0-9]{1,3}$'),
  word text not null check (length(word) between 1 and 100 and word ~ '^[؀-ۿࢠ-ࣿ]+$'),
  job uuid primary key default gen_random_uuid(),
  deadline timestamptz not null default now() + interval '2 hours',
  suggestion jsonb,
  unique (user_id,edition,page,first_aayah,last_aayah,start_date,scheduled_date,ref),
  foreign key (user_id,edition,page,first_aayah,last_aayah,start_date,scheduled_date)
    references public.prototype_hifz_completions on delete cascade
);

alter table public.prototype_hifz__research enable row level security;
revoke all on public.prototype_hifz__research from public, anon, authenticated, service_role;
grant select, delete, insert (edition,page,first_aayah,last_aayah,start_date,scheduled_date,ref,word)
  on public.prototype_hifz__research to authenticated;
grant select, update(suggestion) on public.prototype_hifz__research to service_role;

create policy "Read own research" on public.prototype_hifz__research
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Cancel own research" on public.prototype_hifz__research
  for delete to authenticated using (user_id = (select auth.uid()));
create policy "Request only untouched marked words" on public.prototype_hifz__research
  for insert to authenticated with check (user_id = (select auth.uid())
    and exists (select from public.prototype_hifz__workers where user_id = (select auth.uid()))
    and exists (
    select 1 from public.prototype_hifz_completions c
      left join public.prototype_hifz__drafts d using
        (user_id,edition,page,first_aayah,last_aayah,start_date,scheduled_date)
    where (c.user_id,c.edition,c.page,c.first_aayah,c.last_aayah,c.start_date,c.scheduled_date)
      = (prototype_hifz__research.user_id,prototype_hifz__research.edition,prototype_hifz__research.page,
        prototype_hifz__research.first_aayah,prototype_hifz__research.last_aayah,
        prototype_hifz__research.start_date,prototype_hifz__research.scheduled_date)
      and c.marks @> jsonb_build_array(jsonb_build_object('ref', prototype_hifz__research.ref))
    group by c.user_id
    having not bool_or(coalesce(d.ref = prototype_hifz__research.ref, false))
  ));

create function public.prototype_hifz__invalidate_research() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.prototype_hifz__research
  where (user_id,edition,page,first_aayah,last_aayah,start_date,scheduled_date)
    = (new.user_id,new.edition,new.page,new.first_aayah,new.last_aayah,new.start_date,new.scheduled_date)
    and (tg_table_name = 'prototype_hifz_completions' or ref = to_jsonb(new)->>'ref');
  return new;
end;
$$;
revoke all on function public.prototype_hifz__invalidate_research() from public,anon,authenticated;
create trigger invalidate_word after insert or update on public.prototype_hifz__drafts
  for each row execute function public.prototype_hifz__invalidate_research();
create trigger invalidate_reading after update on public.prototype_hifz_completions
  for each row when (old.marks is distinct from new.marks)
  execute function public.prototype_hifz__invalidate_research();

create function public.prototype_hifz__guard_delivery() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.suggestion is not null or old.deadline <= clock_timestamp()
    or not exists (select from public.prototype_hifz__workers
      where user_id = old.user_id and expires > clock_timestamp()) then
    raise exception 'Revision closed' using errcode = '40001';
  end if;
  return new;
end;
$$;
revoke all on function public.prototype_hifz__guard_delivery() from public, anon, authenticated;
create trigger guard_delivery before update of suggestion on public.prototype_hifz__research
  for each row execute function public.prototype_hifz__guard_delivery();

select cron.schedule('expire-hifz-research','*/5 * * * *', $purge$
  delete from public.prototype_hifz__research where deadline <= now() - interval '22 hours';
  delete from public.prototype_hifz__workers where expires <= now();
$purge$);
