create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid
$$;
grant usage on schema auth to authenticated;
