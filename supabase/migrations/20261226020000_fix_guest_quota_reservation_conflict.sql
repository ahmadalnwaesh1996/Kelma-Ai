-- Fix the output-column ambiguity in the guest quota reservation RPC.
-- RETURNS TABLE exposes usage_date as a PL/pgSQL variable, so use the named
-- primary-key constraint rather than an unqualified ON CONFLICT column list.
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
