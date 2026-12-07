create table public.quran_mushaf_page_one (
  singleton boolean primary key default true check (singleton),
  revision integer not null default 0,
  retained jsonb,
  last_synced_at timestamptz
);

alter table public.quran_mushaf_page_one enable row level security;
revoke all on public.quran_mushaf_page_one from public, anon, authenticated, service_role;
grant select on public.quran_mushaf_page_one to service_role;
grant update (revision, retained) on public.quran_mushaf_page_one to service_role;

create function public.stamp_quran_mushaf_page_one_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.last_synced_at := now();
  return new;
end;
$$;

revoke all on function public.stamp_quran_mushaf_page_one_sync() from public, anon, authenticated, service_role;

create trigger stamp_quran_mushaf_page_one_sync
before update on public.quran_mushaf_page_one
for each row execute function public.stamp_quran_mushaf_page_one_sync();

insert into public.quran_mushaf_page_one default values;
