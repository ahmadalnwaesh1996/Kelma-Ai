-- Durable account-deletion journal and Storage upload barrier.
-- Review and apply manually only after the matching server-side journal workflow is deployed.
-- This migration is intentionally NOT applied to the live Supabase project.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.account_deletion_operations (
  operation_id uuid primary key,
  user_id uuid not null,
  capability_hash text not null check (capability_hash ~ '^[0-9a-f]{64}$'),
  stage text not null default 'requested'
    check (stage in ('requested', 'storage_cleanup', 'data_cleanup', 'auth_deletion', 'completed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error_stage text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  check (
    (stage = 'completed' and completed_at is not null)
    or (stage <> 'completed' and completed_at is null)
  )
);

-- Only one unfinished deletion may exist for an account. Failed/interrupted
-- operations remain active and continue to block uploads until safely resumed.
create unique index if not exists account_deletion_one_active_per_user_idx
  on private.account_deletion_operations (user_id)
  where stage <> 'completed';

create index if not exists account_deletion_operations_updated_idx
  on private.account_deletion_operations (updated_at)
  where stage <> 'completed';

alter table private.account_deletion_operations enable row level security;
revoke all on private.account_deletion_operations from public, anon, authenticated;
grant select, insert, update on private.account_deletion_operations to service_role;

-- Called by Storage RLS as the authenticated caller. SECURITY DEFINER is
-- required because the journal itself is deliberately private to service_role.
create or replace function public.kelma_account_uploads_allowed()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, private, auth
as $$
  select auth.uid() is not null
     and not exists (
       select 1
         from private.account_deletion_operations d
        where d.user_id = auth.uid()
          and d.stage <> 'completed'
     );
$$;

revoke all on function public.kelma_account_uploads_allowed() from public, anon;
grant execute on function public.kelma_account_uploads_allowed() to authenticated, service_role;

-- Restrictive policies combine with existing bucket-specific permissive
-- policies: they do not grant uploads, they only deny them during deletion.
drop policy if exists kelma_block_attachment_insert_during_account_deletion on storage.objects;
create policy kelma_block_attachment_insert_during_account_deletion
  on storage.objects as restrictive
  for insert to authenticated
  with check (public.kelma_account_uploads_allowed());

drop policy if exists kelma_block_attachment_update_during_account_deletion on storage.objects;
create policy kelma_block_attachment_update_during_account_deletion
  on storage.objects as restrictive
  for update to authenticated
  using (public.kelma_account_uploads_allowed())
  with check (public.kelma_account_uploads_allowed());

-- Atomic service-role RPCs for starting, advancing, and inspecting a deletion.
-- The caller must authenticate the account before invoking begin; capability
-- hashes are generated and retained by the application server only.
create or replace function public.kelma_begin_account_deletion(
  p_operation_id uuid,
  p_user_id uuid,
  p_capability_hash text
)
returns table(operation_id uuid, stage text, attempt_count integer)
language plpgsql
security definer
set search_path = pg_catalog, private
as $$
declare
  v_row private.account_deletion_operations%rowtype;
begin
  if p_operation_id is null or p_user_id is null or p_capability_hash is null
     or p_capability_hash !~ '^[0-9a-f]{64}
    raise exception 'invalid deletion operation parameters';
  end if;

  select * into v_row
    from private.account_deletion_operations d
   where d.user_id = p_user_id and d.stage <> 'completed'
   for update;

  if found then
    update private.account_deletion_operations d
       set capability_hash = p_capability_hash,
           attempt_count = d.attempt_count + 1,
           updated_at = now(),
           last_error_stage = null
     where d.operation_id = v_row.operation_id
     returning d.* into v_row;
  else
    begin
      insert into private.account_deletion_operations
        (operation_id, user_id, capability_hash, stage, attempt_count)
      values (p_operation_id, p_user_id, p_capability_hash, 'requested', 1)
      returning * into v_row;
    exception when unique_violation then
      select * into v_row
        from private.account_deletion_operations d
       where d.user_id = p_user_id and d.stage <> 'completed'
       for update;
      if not found then raise; end if;
      update private.account_deletion_operations d
         set capability_hash = p_capability_hash,
             attempt_count = d.attempt_count + 1,
             updated_at = now(),
             last_error_stage = null
       where d.operation_id = v_row.operation_id
       returning d.* into v_row;
    end;
  end if;

  return query select v_row.operation_id, v_row.stage, v_row.attempt_count;
end;
$$;

create or replace function public.kelma_advance_account_deletion(
  p_operation_id uuid,
  p_capability_hash text,
  p_expected_stage text,
  p_next_stage text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private
as $$
declare
  v_allowed boolean;
begin
  v_allowed := (p_expected_stage = 'requested' and p_next_stage = 'storage_cleanup')
    or (p_expected_stage = 'storage_cleanup' and p_next_stage = 'data_cleanup')
    or (p_expected_stage = 'data_cleanup' and p_next_stage = 'auth_deletion')
    or (p_expected_stage = 'auth_deletion' and p_next_stage = 'completed');
  if not v_allowed then return false; end if;

  update private.account_deletion_operations d
     set stage = p_next_stage,
         updated_at = now(),
         completed_at = case when p_next_stage = 'completed' then now() else null end,
         last_error_stage = null
   where d.operation_id = p_operation_id
     and d.capability_hash = p_capability_hash
     and d.stage = p_expected_stage;
  return found;
end;
$$;

create or replace function public.kelma_get_account_deletion(
  p_operation_id uuid,
  p_capability_hash text
)
returns table(operation_id uuid, stage text, attempt_count integer, created_at timestamptz, updated_at timestamptz, completed_at timestamptz, last_error_stage text)
language sql
security definer
set search_path = pg_catalog, private
as $$
  select d.operation_id, d.stage, d.attempt_count, d.created_at,
         d.updated_at, d.completed_at, d.last_error_stage
    from private.account_deletion_operations d
   where d.operation_id = p_operation_id
     and d.capability_hash = p_capability_hash;
$$;

-- Internal worker lookup: returns the owner id only to service_role so a
-- capability-authorized resume can continue cleanup after the Auth session ends.
create or replace function public.kelma_get_account_deletion_worker(
  p_operation_id uuid,
  p_capability_hash text
)
returns table(operation_id uuid, user_id uuid, stage text, attempt_count integer)
language sql
security definer
set search_path = pg_catalog, private
as $function$
  select d.operation_id, d.user_id, d.stage, d.attempt_count
    from private.account_deletion_operations d
   where d.operation_id = p_operation_id
     and d.capability_hash = p_capability_hash;
$function$;

create or replace function public.kelma_record_account_deletion_failure(
  p_operation_id uuid,
  p_capability_hash text,
  p_error_stage text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private
as $$
begin
  update private.account_deletion_operations d
     set attempt_count = d.attempt_count + 1,
         last_error_stage = left(coalesce(p_error_stage, 'UNKNOWN'), 40),
         updated_at = now()
   where d.operation_id = p_operation_id
     and d.capability_hash = p_capability_hash
     and d.stage <> 'completed';
  return found;
end;
$$;

revoke all on function public.kelma_begin_account_deletion(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.kelma_advance_account_deletion(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.kelma_get_account_deletion(uuid, text) from public, anon, authenticated;
revoke all on function public.kelma_get_account_deletion_worker(uuid, text) from public, anon, authenticated;\nrevoke all on function public.kelma_record_account_deletion_failure(uuid, text, text) from public, anon, authenticated;
grant execute on function public.kelma_begin_account_deletion(uuid, uuid, text) to service_role;
grant execute on function public.kelma_advance_account_deletion(uuid, text, text, text) to service_role;
grant execute on function public.kelma_get_account_deletion(uuid, text) to service_role;
grant execute on function public.kelma_get_account_deletion_worker(uuid, text) to service_role;\ngrant execute on function public.kelma_record_account_deletion_failure(uuid, text, text) to service_role;
 then
    raise exception 'invalid deletion operation parameters';
  end if;

  select * into v_row
    from private.account_deletion_operations d
   where d.user_id = p_user_id and d.stage <> 'completed'
   for update;

  if found then
    update private.account_deletion_operations d
       set capability_hash = p_capability_hash,
           attempt_count = d.attempt_count + 1,
           updated_at = now(),
           last_error_stage = null
     where d.operation_id = v_row.operation_id
     returning d.* into v_row;
  else
    begin
      insert into private.account_deletion_operations
        (operation_id, user_id, capability_hash, stage, attempt_count)
      values (p_operation_id, p_user_id, p_capability_hash, 'requested', 1)
      returning * into v_row;
    exception when unique_violation then
      select * into v_row
        from private.account_deletion_operations d
       where d.user_id = p_user_id and d.stage <> 'completed'
       for update;
      if not found then raise; end if;
      update private.account_deletion_operations d
         set capability_hash = p_capability_hash,
             attempt_count = d.attempt_count + 1,
             updated_at = now(),
             last_error_stage = null
       where d.operation_id = v_row.operation_id
       returning d.* into v_row;
    end;
  end if;

  return query select v_row.operation_id, v_row.stage, v_row.attempt_count;
end;
$$;

create or replace function public.kelma_advance_account_deletion(
  p_operation_id uuid,
  p_capability_hash text,
  p_expected_stage text,
  p_next_stage text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private
as $$
declare
  v_allowed boolean;
begin
  v_allowed := (p_expected_stage = 'requested' and p_next_stage = 'storage_cleanup')
    or (p_expected_stage = 'storage_cleanup' and p_next_stage = 'data_cleanup')
    or (p_expected_stage = 'data_cleanup' and p_next_stage = 'auth_deletion')
    or (p_expected_stage = 'auth_deletion' and p_next_stage = 'completed');
  if not v_allowed then return false; end if;

  update private.account_deletion_operations d
     set stage = p_next_stage,
         updated_at = now(),
         completed_at = case when p_next_stage = 'completed' then now() else null end,
         last_error_stage = null
   where d.operation_id = p_operation_id
     and d.capability_hash = p_capability_hash
     and d.stage = p_expected_stage;
  return found;
end;
$$;

create or replace function public.kelma_get_account_deletion(
  p_operation_id uuid,
  p_capability_hash text
)
returns table(operation_id uuid, stage text, attempt_count integer, created_at timestamptz, updated_at timestamptz, completed_at timestamptz, last_error_stage text)
language sql
security definer
set search_path = pg_catalog, private
as $$
  select d.operation_id, d.stage, d.attempt_count, d.created_at,
         d.updated_at, d.completed_at, d.last_error_stage
    from private.account_deletion_operations d
   where d.operation_id = p_operation_id
     and d.capability_hash = p_capability_hash;
$$;

create or replace function public.kelma_record_account_deletion_failure(
  p_operation_id uuid,
  p_capability_hash text,
  p_error_stage text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private
as $$
begin
  update private.account_deletion_operations d
     set attempt_count = d.attempt_count + 1,
         last_error_stage = left(coalesce(p_error_stage, 'UNKNOWN'), 40),
         updated_at = now()
   where d.operation_id = p_operation_id
     and d.capability_hash = p_capability_hash
     and d.stage <> 'completed';
  return found;
end;
$$;

revoke all on function public.kelma_begin_account_deletion(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.kelma_advance_account_deletion(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.kelma_get_account_deletion(uuid, text) from public, anon, authenticated;
revoke all on function public.kelma_record_account_deletion_failure(uuid, text, text) from public, anon, authenticated;
grant execute on function public.kelma_begin_account_deletion(uuid, uuid, text) to service_role;
grant execute on function public.kelma_advance_account_deletion(uuid, text, text, text) to service_role;
grant execute on function public.kelma_get_account_deletion(uuid, text) to service_role;
grant execute on function public.kelma_record_account_deletion_failure(uuid, text, text) to service_role;
