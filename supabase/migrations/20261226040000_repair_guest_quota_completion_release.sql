-- Repair guest quota completion/release RPCs.
-- These functions are invoked only by the trusted backend using service_role.

create or replace function public.kelma_complete_guest_message(
  p_visitor_hash text,
  p_reservation_id uuid
)
returns table(completed boolean, used_count integer, reserved_count integer)
language plpgsql
security invoker
set search_path = pg_catalog, private
as $fn$
declare
  v_reservation private.guest_message_reservations%rowtype;
  v_usage_date date;
  v_used integer;
  v_reserved integer;
begin
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' or p_reservation_id is null then
    raise exception 'invalid_guest_quota_arguments' using errcode = '22023';
  end if;

  select r.usage_date into v_usage_date
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id
     and r.visitor_hash = p_visitor_hash;
  if not found then
    return query select false, 0, 0;
    return;
  end if;

  perform 1 from private.guest_daily_usage g
   where g.visitor_hash = p_visitor_hash and g.usage_date = v_usage_date
   for update;

  select r.* into v_reservation
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id and r.visitor_hash = p_visitor_hash
   for update;

  select g.used_count, g.reserved_count into v_used, v_reserved
    from private.guest_daily_usage g
   where g.visitor_hash = p_visitor_hash and g.usage_date = v_usage_date;

  if not found then
    return query select false, 0, 0;
    return;
  end if;

  if v_reservation.status = 'completed' then
    return query select true, v_used, v_reserved;
    return;
  end if;
  if v_reservation.status <> 'reserved' then
    return query select false, v_used, v_reserved;
    return;
  end if;

  update private.guest_daily_usage g
     set used_count = g.used_count + 1,
         reserved_count = greatest(0, g.reserved_count - 1),
         updated_at = now()
   where g.visitor_hash = p_visitor_hash and g.usage_date = v_usage_date
   returning g.used_count, g.reserved_count into v_used, v_reserved;

  update private.guest_message_reservations r
     set status = 'completed', completed_at = now()
   where r.reservation_id = p_reservation_id
     and r.visitor_hash = p_visitor_hash
     and r.status = 'reserved';

  return query select true, v_used, v_reserved;
end;
$fn$;

create or replace function public.kelma_release_guest_message(
  p_visitor_hash text,
  p_reservation_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, private
as $fn$
declare
  v_reservation private.guest_message_reservations%rowtype;
  v_usage_date date;
begin
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' or p_reservation_id is null then
    raise exception 'invalid_guest_quota_arguments' using errcode = '22023';
  end if;

  select r.usage_date into v_usage_date
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id and r.visitor_hash = p_visitor_hash;
  if not found then
    return false;
  end if;

  perform 1 from private.guest_daily_usage g
   where g.visitor_hash = p_visitor_hash and g.usage_date = v_usage_date
   for update;

  select r.* into v_reservation
    from private.guest_message_reservations r
   where r.reservation_id = p_reservation_id and r.visitor_hash = p_visitor_hash
   for update;

  if not found or v_reservation.status <> 'reserved' then
    return false;
  end if;

  update private.guest_daily_usage g
     set reserved_count = greatest(0, g.reserved_count - 1),
         updated_at = now()
   where g.visitor_hash = p_visitor_hash and g.usage_date = v_usage_date;

  update private.guest_message_reservations r
     set status = 'released'
   where r.reservation_id = p_reservation_id and r.status = 'reserved';

  return true;
end;
$fn$;

revoke all on function public.kelma_complete_guest_message(text, uuid) from public, anon, authenticated;
revoke all on function public.kelma_release_guest_message(text, uuid) from public, anon, authenticated;
grant execute on function public.kelma_complete_guest_message(text, uuid) to service_role;
grant execute on function public.kelma_release_guest_message(text, uuid) to service_role;
