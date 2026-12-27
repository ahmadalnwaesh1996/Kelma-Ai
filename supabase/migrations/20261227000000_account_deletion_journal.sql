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
