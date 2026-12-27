-- Isolated PostgreSQL contract fixture for the account-deletion migration.
-- This is intentionally a minimal RLS contract, not a copy of the full Supabase schema.
\set ON_ERROR_STOP on

do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end
$roles$;

create schema if not exists auth;
create schema if not exists storage;
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated, service_role;
grant execute on function auth.uid() to authenticated, service_role;

create table public.conversations (
  id uuid primary key,
  user_id uuid not null
);
create table public.messages (
  id uuid primary key,
  conversation_id uuid not null references public.conversations(id),
  body text not null
);
create table public.projects (
  id uuid primary key,
  user_id uuid not null,
  name text not null
);
create table public.kelma_feedback_submissions (
  id uuid primary key,
  user_id uuid not null,
  body text not null
);
create table storage.objects (
  id uuid primary key,
  bucket_id text not null,
  name text not null
);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.projects enable row level security;
alter table public.kelma_feedback_submissions enable row level security;
alter table storage.objects enable row level security;

create policy fixture_conversations_owner on public.conversations
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy fixture_messages_owner on public.messages
  for all to authenticated using (
    exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid())
  );
create policy fixture_projects_owner on public.projects
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy fixture_feedback_owner on public.kelma_feedback_submissions
  for insert to authenticated with check (user_id = auth.uid());
create policy fixture_storage_insert_owner on storage.objects
  for insert to authenticated with check (
    bucket_id <> 'kelma-attachments' or split_part(name, '/', 1) = auth.uid()::text
  );
create policy fixture_storage_select_owner on storage.objects
  for select to authenticated using (
    bucket_id <> 'kelma-attachments' or split_part(name, '/', 1) = auth.uid()::text
  );

grant usage on schema public, storage to authenticated, service_role;
grant select, insert, update, delete on
  public.conversations, public.messages, public.projects,
  public.kelma_feedback_submissions, storage.objects
  to authenticated, service_role;

\ir ../../supabase/migrations/20261227000000_account_deletion_journal.sql

-- User A can write before deletion; User B remains independent.
select set_config('request.jwt.claim.sub', '123e4567-e89b-42d3-a456-426614174000', false);
set role authenticated;
insert into public.conversations(id, user_id)
values ('323e4567-e89b-42d3-a456-426614174000', '123e4567-e89b-42d3-a456-426614174000');
insert into storage.objects(id, bucket_id, name)
values ('723e4567-e89b-42d3-a456-426614174000', 'kelma-attachments',
        '123e4567-e89b-42d3-a456-426614174000/before-delete.png');
reset role;

-- Start deletion as the privileged server role.
set role service_role;
select * from public.kelma_begin_account_deletion(
  '423e4567-e89b-42d3-a456-426614174000',
  '123e4567-e89b-42d3-a456-426614174000',
  repeat('a', 64)
);
reset role;

-- The same user is blocked; another user remains able to write.
do $assert$
declare
  v_denied boolean := false;
  v_storage_denied boolean := false;
begin
  perform set_config('request.jwt.claim.sub', '123e4567-e89b-42d3-a456-426614174000', true);
  perform set_config('role', 'authenticated', true);
  begin
    insert into public.conversations(id, user_id)
    values ('523e4567-e89b-42d3-a456-426614174000', '123e4567-e89b-42d3-a456-426614174000');
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'active deletion did not block authenticated insert'; end if;
  begin
    insert into storage.objects(id, bucket_id, name)
    values ('823e4567-e89b-42d3-a456-426614174000', 'kelma-attachments',
            '123e4567-e89b-42d3-a456-426614174000/during-delete.png');
  exception when insufficient_privilege then
    v_storage_denied := true;
  end;
  if not v_storage_denied then raise exception 'active deletion did not block attachment insert'; end if;

  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claim.sub', '223e4567-e89b-42d3-a456-426614174000', true);
  perform set_config('role', 'authenticated', true);
  insert into public.conversations(id, user_id)
  values ('623e4567-e89b-42d3-a456-426614174000', '223e4567-e89b-42d3-a456-426614174000');
  insert into storage.objects(id, bucket_id, name)
  values ('923e4567-e89b-42d3-a456-426614174000', 'kelma-attachments',
          '223e4567-e89b-42d3-a456-426614174000/other-user.png');
  perform set_config('role', 'none', true);
end
$assert$;

-- Privileged cleanup remains possible, and completion re-opens writes.
set role service_role;
delete from public.conversations where user_id = '123e4567-e89b-42d3-a456-426614174000';
select public.kelma_advance_account_deletion(
  '423e4567-e89b-42d3-a456-426614174000', repeat('a', 64), 'requested', 'storage_cleanup'
);
select public.kelma_advance_account_deletion(
  '423e4567-e89b-42d3-a456-426614174000', repeat('a', 64), 'storage_cleanup', 'data_cleanup'
);
select public.kelma_advance_account_deletion(
  '423e4567-e89b-42d3-a456-426614174000', repeat('a', 64), 'data_cleanup', 'auth_deletion'
);
select public.kelma_advance_account_deletion(
  '423e4567-e89b-42d3-a456-426614174000', repeat('a', 64), 'auth_deletion', 'completed'
);
reset role;

set role service_role;
do $anonymized$
begin
  if exists (
    select 1 from private.account_deletion_operations
     where operation_id = '423e4567-e89b-42d3-a456-426614174000'
       and user_id is not null
  ) then
    raise exception 'completed deletion journal retained the deleted user id';
  end if;
end
$anonymized$;
reset role;

do $complete$
declare
  v_allowed boolean;
begin
  perform set_config('request.jwt.claim.sub', '123e4567-e89b-42d3-a456-426614174000', true);
  perform set_config('role', 'authenticated', true);
  v_allowed := public.kelma_account_writes_allowed();
  if not v_allowed then raise exception 'completed deletion still blocks authenticated writes'; end if;
  perform set_config('role', 'none', true);
end
$complete$;

-- Verify the RPC boundary and SECURITY DEFINER search_path hardening.
do $security$
declare
  fn regprocedure;
  fn_name text;
  expected_search_path text;
begin
  foreach fn_name in array array[
    'public.kelma_begin_account_deletion(uuid,uuid,text)',
    'public.kelma_advance_account_deletion(uuid,text,text,text)',
    'public.kelma_get_account_deletion(uuid,text)',
    'public.kelma_get_account_deletion_worker(uuid,text)',
    'public.kelma_record_account_deletion_failure(uuid,text,text,text)'
  ] loop
    fn := fn_name::regprocedure;
    if not has_function_privilege('service_role', fn, 'EXECUTE') then
      raise exception 'service_role cannot execute %', fn_name;
    end if;
    if has_function_privilege('anon', fn, 'EXECUTE')
       or has_function_privilege('authenticated', fn, 'EXECUTE') then
      raise exception 'untrusted role can execute privileged RPC %', fn_name;
    end if;
    if not exists (
      select 1 from pg_proc p
       where p.oid = fn
         and p.prosecdef
         and p.proconfig @> array['search_path=pg_catalog, private']
    ) then
      raise exception 'privileged RPC lacks SECURITY DEFINER or pinned search_path: %', fn_name;
    end if;
  end loop;

  fn := 'public.kelma_account_writes_allowed()'::regprocedure;
  if not has_function_privilege('authenticated', fn, 'EXECUTE')
     or has_function_privilege('anon', fn, 'EXECUTE') then
    raise exception 'write-barrier helper grants are incorrect';
  end if;
  if not exists (
    select 1 from pg_proc p
     where p.oid = fn
       and p.prosecdef
       and p.proconfig @> array['search_path=pg_catalog, private, auth']
  ) then
    raise exception 'write-barrier helper lacks SECURITY DEFINER or pinned search_path';
  end if;
end
$security$;

select 'account deletion migration contract checks passed' as result;
