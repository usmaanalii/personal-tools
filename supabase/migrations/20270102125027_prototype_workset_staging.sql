create table public.prototype_workset__staging (
  singleton boolean primary key default true check (singleton),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  validator_digest bytea not null check (octet_length(validator_digest) = 32),
  site_digest bytea not null check (octet_length(site_digest) = 32 and site_digest <> validator_digest)
);
alter table public.prototype_workset__staging enable row level security;
revoke all on public.prototype_workset__staging from public, anon, authenticated;

create table public.prototype_workset__events (
  owner_id uuid not null references public.prototype_workset__staging(owner_id) on delete cascade,
  cursor_id bigint primary key,
  operation jsonb not null,
  operation_id text generated always as (operation->>'id') stored not null unique
);
alter table public.prototype_workset__events enable row level security;
revoke all on public.prototype_workset__events from public, anon, authenticated;

create function public.prototype_workset__stage(since bigint, request jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  account uuid;
  head bigint;
  receipt bigint;
  prior jsonb;
begin
  select owner_id into account from public.prototype_workset__staging
    where validator_digest = sha256(convert_to(nullif(headers->>'x-workset-validator',''),'UTF8'))
      and ((current_setting('role') = 'authenticated' and owner_id = auth.uid())
        or (current_setting('role') = 'anon'
          and site_digest = sha256(convert_to(nullif(headers->>'x-workset-key',''),'UTF8'))))
    for update;
  if not found then raise insufficient_privilege; end if;

  select coalesce(max(cursor_id), 0) into head from public.prototype_workset__events;
  select cursor_id, operation into receipt, prior from public.prototype_workset__events
    where operation_id = request->>'id';
  if found and prior <> request then
    raise sqlstate 'PT409' using message = 'Changed retry';
  end if;
  if request is not null and receipt is null then
    if jsonb_typeof(request->'changes') is distinct from 'array'
       or coalesce(request->>'id', '') = '' then
      raise sqlstate 'PT400' using message = 'Invalid operation';
    end if;

    if jsonb_array_length(request->'changes') = 0 or
       jsonb_array_length(request->'changes') <> (
         select count(distinct item->>'key') from jsonb_array_elements(request->'changes') item
         where item ?& array['key','base','value']
       ) then
      raise sqlstate 'PT400' using message = 'Invalid changes';
    end if;

    if since is distinct from head then
      raise sqlstate 'PT409' using message = 'Journal changed';
    end if;

    if exists (
      select from jsonb_array_elements(request->'changes') item
      where item->>'base' is distinct from (
        select operation_id from public.prototype_workset__events
        where operation->'changes' @> jsonb_build_array(jsonb_build_object('key', item->>'key'))
        order by cursor_id desc limit 1
      )
    ) then
      raise sqlstate 'PT409' using message = 'Record changed';
    end if;

    head := head + 1;
    insert into public.prototype_workset__events(owner_id, cursor_id, operation)
      values (account, head, request) returning cursor_id into receipt;
  end if;

  return jsonb_build_object('receipt', receipt, 'head', head, 'events',
    (select coalesce(jsonb_agg(operation order by cursor_id), '[]')
      from (select cursor_id, operation from public.prototype_workset__events
        where cursor_id > since order by cursor_id limit 50) page));
end $$;
revoke all on function public.prototype_workset__stage(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.prototype_workset__stage(bigint,jsonb) to anon, authenticated;
