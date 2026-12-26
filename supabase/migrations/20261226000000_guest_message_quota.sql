-- Durable daily guest-message quota and one-time proxy nonces for Kelma AI.
-- Apply manually to the intended Supabase project after reviewing this migration.
-- All table access is private; only the backend service_role can call the RPC functions.

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.guest_daily_usage (
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  usage_date date not null,
  used_count integer not null default 0 check (used_count between 0 and 10),
  reserved_count integer not null default 0 check (reserved_count between 0 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (visitor_hash, usage_date),
  check (used_count + reserved_count <= 10)
);

create table if not exists private.guest_message_reservations (
  reservation_id uuid primary key,
  visitor_hash text not null,
  usage_date date not null,
  status text not null default 'reserved'
    check (status in ('reserved', 'completed', 'released', 'expired')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (visitor_hash, usage_date)
    references private.guest_daily_usage(visitor_hash, usage_date)
    on delete cascade
);

create index if not exists guest_message_reservations_pending_idx
  on private.guest_message_reservations (visitor_hash, usage_date, created_at)
  where status = 'reserved';

-- Retention index keeps bounded cleanup efficient as the quota history grows.
create index if not exists guest_daily_usage_retention_idx
  on private.guest_daily_usage (usage_date, visitor_hash);

alter table private.guest_daily_usage enable row level security;
alter table private.guest_message_reservations enable row level security;

revoke all on private.guest_daily_usage from public, anon, authenticated;
revoke all on private.guest_message_reservations from public, anon, authenticated;
grant select, insert, update, delete on private.guest_daily_usage to service_role;
grant select, insert, update, delete on private.guest_message_reservations to service_role;

create or replace function public.kelma_reserve_guest_message(
  p_visitor_hash text,
  p_reservation_id uuid
)
returns table (
  allowed boolean,
  used_count integer,
  reserved_count integer,
  usage_date date
)
language plpgsql
security invoker
set search_path = pg_catalog, private
as $$
declare
  v_date date := (now() at time zone 'Asia/Amman')::date;
  v_status text;
  v_existing_visitor_hash text;
  v_existing_usage_date date;
  v_existing_created_at timestamptz;
  v_expired integer := 0;
  v_used integer;
  v_reserved integer;
begin
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$'
     or p_reservation_id is null then
    raise exception 'invalid_guest_quota_arguments' using errcode = '22023';
  end if;

  insert into private.guest_daily_usage(visitor_hash, usage_date)
  values (p_visitor_hash, v_date)
  on conflict on constraint guest_daily_usage_pkey do nothing;

  select g.used_count, g.reserved_count
    into v_used, v_reserved
    from private.guest_daily_usage g
   where g.visitor_hash = p_visitor_hash and g.usage_date = v_date
   for update;

  select r.status, r.visitor_hash, r.usage_date, r.created_at
    into v_status, v_existing_visitor_hash, v_existing_usage_date, v_existing_created_at
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id;

  if v_status is not null then
    if v_existing_visitor_hash = p_visitor_hash
       and v_existing_usage_date = v_date
       and v_status = 'reserved'
       and v_existing_created_at >= now() - interval '10 minutes' then
      return query select true, v_used, v_reserved, v_date;
      return;
    end if;

    if v_existing_visitor_hash = p_visitor_hash
       and v_existing_usage_date = v_date
       and v_status = 'reserved' then
      update private.guest_message_reservations r
         set status = 'expired'
       where r.reservation_id = p_reservation_id
         and r.status = 'reserved';
      if found then
        v_reserved := greatest(0, v_reserved - 1);
        update private.guest_daily_usage g
           set reserved_count = v_reserved, updated_at = now()
         where g.visitor_hash = p_visitor_hash and g.usage_date = v_date;
      end if;
    end if;

    return query select false, v_used, v_reserved, v_date;
    return;
  end if;

  update private.guest_message_reservations r
     set status = 'expired'
   where r.visitor_hash = p_visitor_hash
     and r.usage_date = v_date
     and r.status = 'reserved'
     and r.created_at < now() - interval '10 minutes';
  get diagnostics v_expired = row_count;

  if v_expired > 0 then
    v_reserved := greatest(0, v_reserved - v_expired);
  end if;

  if v_used + v_reserved >= 10 then
    update private.guest_daily_usage g
       set reserved_count = v_reserved, updated_at = now()
     where g.visitor_hash = p_visitor_hash and g.usage_date = v_date;
    return query select false, v_used, v_reserved, v_date;
    return;
  end if;

  insert into private.guest_message_reservations(
    reservation_id, visitor_hash, usage_date, status
  ) values (p_reservation_id, p_visitor_hash, v_date, 'reserved');

  v_reserved := v_reserved + 1;
  update private.guest_daily_usage g
     set reserved_count = v_reserved, updated_at = now()
   where g.visitor_hash = p_visitor_hash and g.usage_date = v_date;

  return query select true, v_used, v_reserved, v_date;
end;
$$;


-- Complete a successful guest message exactly once. Lock the daily bucket before
-- the reservation row to keep lock ordering consistent with reservation expiry.
create or replace function public.kelma_complete_guest_message(
  p_visitor_hash text,
  p_reservation_id uuid
)
returns table (
  completed boolean,
  used_count integer,
  reserved_count integer
)
language plpgsql
security invoker
set search_path = pg_catalog, private
as $
declare
  v_usage_date date;
  v_status text;
  v_used integer;
  v_reserved integer;
begin
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}
revoke all on function public.kelma_complete_guest_message(text, uuid) from public, anon, authenticated;
revoke all on function public.kelma_release_guest_message(text, uuid) from public, anon, authenticated;
grant execute on function public.kelma_reserve_guest_message(text, uuid) to service_role;
grant execute on function public.kelma_complete_guest_message(text, uuid) to service_role;
grant execute on function public.kelma_release_guest_message(text, uuid) to service_role;

-- Delete old daily buckets in bounded batches. Reservation rows cascade from
-- the selected usage rows, so each invocation has a predictable upper bound.
-- Invoke from an explicitly configured maintenance task; no scheduler is created here.
create or replace function public.kelma_cleanup_guest_message_quota(
  p_batch_size integer default 500
)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, private
as $$
declare
  v_deleted integer := 0;
  v_batch_size integer := least(greatest(coalesce(p_batch_size, 500), 1), 1000);
  v_cutoff date := (now() at time zone 'Asia/Amman')::date - 90;
begin
  with expired_usage as (
    select g.ctid
      from private.guest_daily_usage g
     where g.usage_date < v_cutoff
     order by g.usage_date, g.visitor_hash
     limit v_batch_size
     for update skip locked
  )
  delete from private.guest_daily_usage g
   using expired_usage e
   where g.ctid = e.ctid;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.kelma_cleanup_guest_message_quota(integer) from public, anon, authenticated;
grant execute on function public.kelma_cleanup_guest_message_quota(integer) to service_role;

-- One-time proxy nonces prevent replay of a still-fresh signed Worker request.
create table if not exists private.guest_proxy_nonces (
  nonce_hash text primary key check (nonce_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table private.guest_proxy_nonces enable row level security;

create index if not exists guest_proxy_nonces_expiry_idx
  on private.guest_proxy_nonces (expires_at);

revoke all on private.guest_proxy_nonces from public, anon, authenticated;
grant select, insert, delete on private.guest_proxy_nonces to service_role;

create or replace function public.kelma_consume_guest_proxy_nonce(
  p_nonce_hash text,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, private
as $$
declare
  v_inserted integer := 0;
begin
  if p_nonce_hash is null or p_nonce_hash !~ '^[0-9a-f]{64}$'
     or p_expires_at is null
     or p_expires_at <= now()
     or p_expires_at > now() + interval '60 seconds' then
    return false;
  end if;

  -- Opportunistically prune a bounded number of expired entries.
  with expired_nonces as (
    select n.ctid
      from private.guest_proxy_nonces n
     where n.expires_at <= now()
     order by n.expires_at
     limit 500
     for update skip locked
  )
  delete from private.guest_proxy_nonces n
   using expired_nonces e
   where n.ctid = e.ctid;

  insert into private.guest_proxy_nonces(nonce_hash, expires_at)
  values (p_nonce_hash, p_expires_at)
  on conflict (nonce_hash) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted = 1;
end;
$$;

revoke all on function public.kelma_consume_guest_proxy_nonce(text, timestamptz) from public, anon, authenticated;
grant execute on function public.kelma_consume_guest_proxy_nonce(text, timestamptz) to service_role;

     or p_reservation_id is null then
    raise exception 'invalid_guest_quota_arguments' using errcode = '22023';
  end if;

  select r.usage_date into v_usage_date
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id
     and r.visitor_hash = p_visitor_hash;

  if v_usage_date is null then
    return query select false, 0, 0;
    return;
  end if;

  select g.used_count, g.reserved_count
    into v_used, v_reserved
    from private.guest_daily_usage g
   where g.visitor_hash = p_visitor_hash
     and g.usage_date = v_usage_date
   for update;

  select r.status into v_status
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id
     and r.visitor_hash = p_visitor_hash
     and r.usage_date = v_usage_date
   for update;

  if v_status = 'completed' then
    return query select true, v_used, v_reserved;
    return;
  end if;

  if v_status is distinct from 'reserved' then
    return query select false, v_used, v_reserved;
    return;
  end if;

  update private.guest_message_reservations r
     set status = 'completed', completed_at = now()
   where r.reservation_id = p_reservation_id
     and r.visitor_hash = p_visitor_hash
     and r.usage_date = v_usage_date
     and r.status = 'reserved';

  if not found then
    return query select false, v_used, v_reserved;
    return;
  end if;

  update private.guest_daily_usage g
     set used_count = g.used_count + 1,
         reserved_count = greatest(0, g.reserved_count - 1),
         updated_at = now()
   where g.visitor_hash = p_visitor_hash
     and g.usage_date = v_usage_date
  returning g.used_count, g.reserved_count into v_used, v_reserved;

  return query select true, v_used, v_reserved;
end;
$;

-- Release an unfinished reservation without consuming a daily message.
create or replace function public.kelma_release_guest_message(
  p_visitor_hash text,
  p_reservation_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, private
as $
declare
  v_usage_date date;
  v_status text;
begin
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}
revoke all on function public.kelma_complete_guest_message(text, uuid) from public, anon, authenticated;
revoke all on function public.kelma_release_guest_message(text, uuid) from public, anon, authenticated;
grant execute on function public.kelma_reserve_guest_message(text, uuid) to service_role;
grant execute on function public.kelma_complete_guest_message(text, uuid) to service_role;
grant execute on function public.kelma_release_guest_message(text, uuid) to service_role;

-- Delete old daily buckets in bounded batches. Reservation rows cascade from
-- the selected usage rows, so each invocation has a predictable upper bound.
-- Invoke from an explicitly configured maintenance task; no scheduler is created here.
create or replace function public.kelma_cleanup_guest_message_quota(
  p_batch_size integer default 500
)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, private
as $$
declare
  v_deleted integer := 0;
  v_batch_size integer := least(greatest(coalesce(p_batch_size, 500), 1), 1000);
  v_cutoff date := (now() at time zone 'Asia/Amman')::date - 90;
begin
  with expired_usage as (
    select g.ctid
      from private.guest_daily_usage g
     where g.usage_date < v_cutoff
     order by g.usage_date, g.visitor_hash
     limit v_batch_size
     for update skip locked
  )
  delete from private.guest_daily_usage g
   using expired_usage e
   where g.ctid = e.ctid;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.kelma_cleanup_guest_message_quota(integer) from public, anon, authenticated;
grant execute on function public.kelma_cleanup_guest_message_quota(integer) to service_role;

-- One-time proxy nonces prevent replay of a still-fresh signed Worker request.
create table if not exists private.guest_proxy_nonces (
  nonce_hash text primary key check (nonce_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table private.guest_proxy_nonces enable row level security;

create index if not exists guest_proxy_nonces_expiry_idx
  on private.guest_proxy_nonces (expires_at);

revoke all on private.guest_proxy_nonces from public, anon, authenticated;
grant select, insert, delete on private.guest_proxy_nonces to service_role;

create or replace function public.kelma_consume_guest_proxy_nonce(
  p_nonce_hash text,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, private
as $$
declare
  v_inserted integer := 0;
begin
  if p_nonce_hash is null or p_nonce_hash !~ '^[0-9a-f]{64}$'
     or p_expires_at is null
     or p_expires_at <= now()
     or p_expires_at > now() + interval '60 seconds' then
    return false;
  end if;

  -- Opportunistically prune a bounded number of expired entries.
  with expired_nonces as (
    select n.ctid
      from private.guest_proxy_nonces n
     where n.expires_at <= now()
     order by n.expires_at
     limit 500
     for update skip locked
  )
  delete from private.guest_proxy_nonces n
   using expired_nonces e
   where n.ctid = e.ctid;

  insert into private.guest_proxy_nonces(nonce_hash, expires_at)
  values (p_nonce_hash, p_expires_at)
  on conflict (nonce_hash) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted = 1;
end;
$$;

revoke all on function public.kelma_consume_guest_proxy_nonce(text, timestamptz) from public, anon, authenticated;
grant execute on function public.kelma_consume_guest_proxy_nonce(text, timestamptz) to service_role;

     or p_reservation_id is null then
    raise exception 'invalid_guest_quota_arguments' using errcode = '22023';
  end if;

  select r.usage_date into v_usage_date
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id
     and r.visitor_hash = p_visitor_hash;

  if v_usage_date is null then
    return false;
  end if;

  perform 1
    from private.guest_daily_usage g
   where g.visitor_hash = p_visitor_hash
     and g.usage_date = v_usage_date
   for update;

  select r.status into v_status
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id
     and r.visitor_hash = p_visitor_hash
     and r.usage_date = v_usage_date
   for update;

  if v_status = 'released' then
    return true;
  end if;

  if v_status is distinct from 'reserved' then
    return false;
  end if;

  update private.guest_message_reservations r
     set status = 'released'
   where r.reservation_id = p_reservation_id
     and r.visitor_hash = p_visitor_hash
     and r.usage_date = v_usage_date
     and r.status = 'reserved';

  if not found then
    return false;
  end if;

  update private.guest_daily_usage g
     set reserved_count = greatest(0, g.reserved_count - 1),
         updated_at = now()
   where g.visitor_hash = p_visitor_hash
     and g.usage_date = v_usage_date;

  return true;
end;
$;

revoke all on function public.kelma_reserve_guest_message(text, uuid) from public, anon, authenticated;
revoke all on function public.kelma_complete_guest_message(text, uuid) from public, anon, authenticated;
revoke all on function public.kelma_release_guest_message(text, uuid) from public, anon, authenticated;
grant execute on function public.kelma_reserve_guest_message(text, uuid) to service_role;
grant execute on function public.kelma_complete_guest_message(text, uuid) to service_role;
grant execute on function public.kelma_release_guest_message(text, uuid) to service_role;

-- Delete old daily buckets in bounded batches. Reservation rows cascade from
-- the selected usage rows, so each invocation has a predictable upper bound.
-- Invoke from an explicitly configured maintenance task; no scheduler is created here.
create or replace function public.kelma_cleanup_guest_message_quota(
  p_batch_size integer default 500
)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, private
as $$
declare
  v_deleted integer := 0;
  v_batch_size integer := least(greatest(coalesce(p_batch_size, 500), 1), 1000);
  v_cutoff date := (now() at time zone 'Asia/Amman')::date - 90;
begin
  with expired_usage as (
    select g.ctid
      from private.guest_daily_usage g
     where g.usage_date < v_cutoff
     order by g.usage_date, g.visitor_hash
     limit v_batch_size
     for update skip locked
  )
  delete from private.guest_daily_usage g
   using expired_usage e
   where g.ctid = e.ctid;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.kelma_cleanup_guest_message_quota(integer) from public, anon, authenticated;
grant execute on function public.kelma_cleanup_guest_message_quota(integer) to service_role;

-- One-time proxy nonces prevent replay of a still-fresh signed Worker request.
create table if not exists private.guest_proxy_nonces (
  nonce_hash text primary key check (nonce_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table private.guest_proxy_nonces enable row level security;

create index if not exists guest_proxy_nonces_expiry_idx
  on private.guest_proxy_nonces (expires_at);

revoke all on private.guest_proxy_nonces from public, anon, authenticated;
grant select, insert, delete on private.guest_proxy_nonces to service_role;

create or replace function public.kelma_consume_guest_proxy_nonce(
  p_nonce_hash text,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, private
as $$
declare
  v_inserted integer := 0;
begin
  if p_nonce_hash is null or p_nonce_hash !~ '^[0-9a-f]{64}$'
     or p_expires_at is null
     or p_expires_at <= now()
     or p_expires_at > now() + interval '60 seconds' then
    return false;
  end if;

  -- Opportunistically prune a bounded number of expired entries.
  with expired_nonces as (
    select n.ctid
      from private.guest_proxy_nonces n
     where n.expires_at <= now()
     order by n.expires_at
     limit 500
     for update skip locked
  )
  delete from private.guest_proxy_nonces n
   using expired_nonces e
   where n.ctid = e.ctid;

  insert into private.guest_proxy_nonces(nonce_hash, expires_at)
  values (p_nonce_hash, p_expires_at)
  on conflict (nonce_hash) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted = 1;
end;
$$;

revoke all on function public.kelma_consume_guest_proxy_nonce(text, timestamptz) from public, anon, authenticated;
grant execute on function public.kelma_consume_guest_proxy_nonce(text, timestamptz) to service_role;
