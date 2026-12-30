-- Kelma AI Trading: isolated paper-trading foundation.
-- Drafted for the auth-integration branch. Do not apply to production.
-- All trading records are private-schema, backend-only; no live broker credentials
-- or live-order execution are introduced by this migration.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.trading_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_type text not null default 'paper' check (account_type = 'paper'),
  currency text not null default 'USD' check (currency = 'USD'),
  initial_cash numeric(20, 8) not null default 10000 check (initial_cash = 10000),
  cash_balance numeric(20, 8) not null default 10000 check (cash_balance >= 0),
  account_state jsonb not null default '{"version":1,"initialCash":10000,"cash":10000,"positions":[],"orders":[],"mode":"manual","emergencyStop":false}'::jsonb check (jsonb_typeof(account_state) = 'object'),
  state_version bigint not null default 0 check (state_version >= 0),
  status text not null default 'active' check (status in ('active', 'paused', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

create table if not exists private.trading_settings (
  account_id uuid primary key references private.trading_accounts(id) on delete cascade,
  operating_mode text not null default 'manual'
    check (operating_mode in ('manual', 'auto_paper')),
  emergency_stop boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists private.trading_ledger (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.trading_accounts(id) on delete cascade,
  entry_type text not null
    check (entry_type in ('initial_funding', 'trade_debit', 'trade_credit', 'fee', 'adjustment', 'reset')),
  amount numeric(20, 8) not null check (amount <> 0 or entry_type = 'reset'),
  balance_after numeric(20, 8) not null check (balance_after >= 0),
  reference_type text,
  reference_id uuid,
  idempotency_key text not null check (length(idempotency_key) between 8 and 128),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (account_id, idempotency_key)
);

create table if not exists private.trading_orders (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.trading_accounts(id) on delete cascade,
  idempotency_key text not null check (length(idempotency_key) between 8 and 128),
  symbol text not null check (length(symbol) between 1 and 32),
  name text,
  asset_class text not null
    check (asset_class in ('equity', 'forex', 'crypto', 'commodity', 'index', 'future', 'option')),
  side text not null check (side in ('buy', 'sell')),
  order_type text not null default 'market' check (order_type in ('market', 'limit')),
  quantity numeric(24, 10) not null check (quantity > 0),
  limit_price numeric(20, 8),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'filled', 'cancelled', 'failed')),
  requested_mode text not null default 'manual'
    check (requested_mode in ('manual', 'auto_paper')),
  submitted_at timestamptz not null default now(),
  completed_at timestamptz,
  rejection_reason text,
  fill_price numeric(20, 8) check (fill_price is null or fill_price > 0),
  notional numeric(24, 8) check (notional is null or notional >= 0),
  fee numeric(20, 8) not null default 0 check (fee >= 0),
  realized_pnl numeric(20, 8) not null default 0,
  quote_timestamp timestamptz,
  execution text not null default 'paper' check (execution = 'paper'),
  metadata jsonb not null default '{}'::jsonb,
  unique (account_id, idempotency_key),
  check ((order_type = 'limit' and limit_price > 0) or (order_type = 'market' and limit_price is null))
);

create table if not exists private.trading_positions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.trading_accounts(id) on delete cascade,
  symbol text not null check (length(symbol) between 1 and 32),
  name text,
  asset_class text not null
    check (asset_class in ('equity', 'forex', 'crypto', 'commodity', 'index', 'future', 'option')),
  quantity numeric(24, 10) not null check (quantity > 0),
  average_entry_price numeric(20, 8) not null check (average_entry_price > 0),
  updated_at timestamptz not null default now(),
  unique (account_id, symbol, asset_class)
);

create table if not exists private.trading_signals (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.trading_accounts(id) on delete cascade,
  symbol text not null check (length(symbol) between 1 and 32),
  asset_class text not null
    check (asset_class in ('equity', 'forex', 'crypto', 'commodity', 'index', 'future', 'option')),
  direction text not null check (direction in ('bullish', 'bearish', 'neutral')),
  confidence numeric(5, 4) check (confidence between 0 and 1),
  rationale text not null,
  source_timestamp timestamptz,
  expires_at timestamptz,
  model_name text,
  created_at timestamptz not null default now()
);

create index if not exists trading_orders_account_time_idx
  on private.trading_orders (account_id, submitted_at desc);
create index if not exists trading_positions_account_idx
  on private.trading_positions (account_id);
create index if not exists trading_signals_account_time_idx
  on private.trading_signals (account_id, created_at desc);
create index if not exists trading_ledger_account_time_idx
  on private.trading_ledger (account_id, created_at desc);

alter table private.trading_accounts enable row level security;
alter table private.trading_settings enable row level security;
alter table private.trading_ledger enable row level security;
alter table private.trading_orders enable row level security;
alter table private.trading_positions enable row level security;
alter table private.trading_signals enable row level security;

revoke all on private.trading_accounts from public, anon, authenticated;
revoke all on private.trading_settings from public, anon, authenticated;
revoke all on private.trading_ledger from public, anon, authenticated;
revoke all on private.trading_orders from public, anon, authenticated;
revoke all on private.trading_positions from public, anon, authenticated;
revoke all on private.trading_signals from public, anon, authenticated;

grant select, insert, update on private.trading_accounts to service_role;
grant select, insert, update on private.trading_settings to service_role;
revoke update, delete on private.trading_ledger from service_role;
grant select, insert on private.trading_ledger to service_role;
grant select, insert, update on private.trading_orders to service_role;
grant select, insert, update, delete on private.trading_positions to service_role;
grant select, insert on private.trading_signals to service_role;

comment on schema private is
  'Private backend-only data. Kelma AI Trading paper-trading records are not exposed through the client Data API.';
comment on table private.trading_accounts is
  'Paper accounts only. Initial virtual cash is fixed at USD 10,000; account_state is the versioned canonical portfolio snapshot; no live account support.';
comment on table private.trading_ledger is
  'Append-only from application privileges: service_role receives no UPDATE or DELETE grant. Reset entries are retained for audit.';
comment on table private.trading_signals is
  'AI-generated analysis records only; signals are not executable broker orders.';


-- The canonical JSON state is committed together with the normalized order,
-- ledger, and position rows in one Postgres transaction.
create or replace function public.kelma_paper_load_account(p_user_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_account_id uuid;
  v_state jsonb;
  v_version bigint;
  v_mode text;
  v_emergency_stop boolean;
  v_orders jsonb;
  v_positions jsonb;
begin
  if p_user_id is null then
    raise exception 'user_id_required' using errcode = '22023';
  end if;

  insert into private.trading_accounts (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  select id, account_state, state_version
    into v_account_id, v_state, v_version
  from private.trading_accounts
  where user_id = p_user_id
  for update;

  insert into private.trading_settings (account_id)
  values (v_account_id)
  on conflict (account_id) do nothing;

  select operating_mode, emergency_stop
    into v_mode, v_emergency_stop
  from private.trading_settings
  where account_id = v_account_id;

  insert into private.trading_ledger (
    account_id, entry_type, amount, balance_after, idempotency_key, metadata
  )
  values (
    v_account_id, 'initial_funding', 10000, 10000,
    'initial-funding-v1', jsonb_build_object('currency', 'USD')
  )
  on conflict (account_id, idempotency_key) do nothing;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', coalesce(order_row.metadata->>'id', order_row.id::text),
        'idempotencyKey', order_row.idempotency_key,
        'symbol', order_row.symbol,
        'name', order_row.name,
        'assetClass', order_row.asset_class,
        'side', order_row.side,
        'quantity', order_row.quantity,
        'price', order_row.fill_price,
        'notional', order_row.notional,
        'fee', order_row.fee,
        'status', order_row.status,
        'execution', order_row.execution,
        'createdAt', order_row.submitted_at,
        'realizedPnl', order_row.realized_pnl
      ) order by order_row.submitted_at desc
    ), '[]'::jsonb
  )
  into v_orders
  from (
    select *
    from private.trading_orders
    where account_id = v_account_id
    order by submitted_at desc
    limit 100
  ) as order_row;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'symbol', position_row.symbol,
        'name', position_row.name,
        'assetClass', position_row.asset_class,
        'quantity', position_row.quantity,
        'averagePrice', position_row.average_entry_price
      ) order by position_row.symbol
    ), '[]'::jsonb
  )
  into v_positions
  from private.trading_positions as position_row
  where account_id = v_account_id;

  v_state := jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(v_state, '{mode}', to_jsonb(v_mode), true),
        '{emergencyStop}', to_jsonb(v_emergency_stop), true
      ),
      '{orders}', v_orders, true
    ),
    '{positions}', v_positions, true
  );

  return jsonb_build_object(
    'accountId', v_account_id,
    'account', v_state,
    'stateVersion', v_version,
    'execution', 'paper',
    'persistence', 'supabase'
  );
end;
$function$;

create or replace function public.kelma_paper_commit_state(
  p_user_id uuid,
  p_expected_version bigint,
  p_state jsonb,
  p_order jsonb default null,
  p_ledger_entries jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_account_id uuid;
  v_version bigint;
  v_existing_order_id uuid;
  v_mode text;
  v_emergency_stop boolean;
  v_item jsonb;
  v_order_id uuid;
  v_order_key text;
  v_previous_cash numeric(20, 8);
  v_ledger_delta numeric(20, 8);
  v_ledger_count integer;
begin
  if p_user_id is null or p_expected_version is null
     or jsonb_typeof(p_state) <> 'object'
     or jsonb_typeof(coalesce(p_ledger_entries, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_state->'positions', '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_state->'orders', '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_paper_state' using errcode = '22023';
  end if;

  v_order_key := nullif(p_order->>'idempotencyKey', '');
  if p_order is not null and v_order_key is null then
    raise exception 'order_idempotency_key_required' using errcode = '22023';
  end if;

  select id, state_version, cash_balance
    into v_account_id, v_version, v_previous_cash
  from private.trading_accounts
  where user_id = p_user_id
  for update;

  if v_account_id is null then
    raise exception 'paper_account_not_found' using errcode = 'P0002';
  end if;

  if v_order_key is not null then
    select id into v_existing_order_id
    from private.trading_orders
    where account_id = v_account_id and idempotency_key = v_order_key;

    if v_existing_order_id is not null then
      return jsonb_build_object(
        'ok', true, 'duplicate', true,
        'stateVersion', v_version,
        'account', (select account_state from private.trading_accounts where id = v_account_id)
      );
    end if;
  end if;

  if v_version <> p_expected_version then
    return jsonb_build_object(
      'ok', false, 'conflict', true,
      'stateVersion', v_version,
      'account', (select account_state from private.trading_accounts where id = v_account_id)
    );
  end if;

  if coalesce((p_state->>'cash')::numeric, -1) < 0
     or p_state->>'mode' is null
     or p_state->>'mode' not in ('manual', 'auto_paper')
     or jsonb_typeof(p_state->'emergencyStop') is distinct from 'boolean' then
    raise exception 'invalid_paper_account_fields' using errcode = '22023';
  end if;

  v_mode := p_state->>'mode';
  v_emergency_stop := (p_state->>'emergencyStop')::boolean;

  select count(*), coalesce(sum((entry.value->>'amount')::numeric), 0)
    into v_ledger_count, v_ledger_delta
  from jsonb_array_elements(coalesce(p_ledger_entries, '[]'::jsonb)) as entry(value);

  if round(v_ledger_delta, 8) <>
     round((p_state->>'cash')::numeric - v_previous_cash, 8) then
    raise exception 'paper_ledger_cash_delta_mismatch: ledger delta %, cash delta %, previous cash %, next cash %', v_ledger_delta, (p_state->>'cash')::numeric - v_previous_cash, v_previous_cash, (p_state->>'cash')::numeric using errcode = '22023';
  end if;

  if v_ledger_count > 0 and
     round((p_ledger_entries -> (v_ledger_count - 1) ->> 'balanceAfter')::numeric, 8) <>
     round((p_state->>'cash')::numeric, 8) then
    raise exception 'paper_ledger_final_balance_mismatch' using errcode = '22023';
  end if;

  if p_order is not null and (
    v_ledger_count <> 2
    or not exists (
      select 1
      from jsonb_array_elements(p_ledger_entries) as entry(value)
      where entry.value->>'entryType' = 'fee'
    )
    or not exists (
      select 1
      from jsonb_array_elements(p_ledger_entries) as entry(value)
      where entry.value->>'entryType' =
        case when p_order->>'side' = 'buy' then 'trade_debit' else 'trade_credit' end
    )
  ) then
    raise exception 'paper_order_ledger_incomplete' using errcode = '22023';
  end if;

  update private.trading_accounts
  set cash_balance = (p_state->>'cash')::numeric,
      account_state = p_state,
      state_version = state_version + 1,
      updated_at = now()
  where id = v_account_id;

  update private.trading_settings
  set operating_mode = v_mode,
      emergency_stop = v_emergency_stop,
      updated_at = now()
  where account_id = v_account_id;

  delete from private.trading_positions where account_id = v_account_id;

  for v_item in select value from jsonb_array_elements(coalesce(p_state->'positions', '[]'::jsonb))
  loop
    insert into private.trading_positions (
      account_id, symbol, name, asset_class, quantity, average_entry_price, updated_at
    )
    values (
      v_account_id,
      upper(v_item->>'symbol'),
      nullif(v_item->>'name', ''),
      v_item->>'assetClass',
      (v_item->>'quantity')::numeric,
      coalesce(nullif(v_item->>'averagePrice', '')::numeric,
               nullif(v_item->>'averageEntryPrice', '')::numeric),
      now()
    );
  end loop;

  if p_order is not null then
    insert into private.trading_orders (
      account_id, idempotency_key, symbol, name, asset_class, side,
      order_type, quantity, limit_price, status, requested_mode,
      completed_at, fill_price, notional, fee, realized_pnl,
      quote_timestamp, execution, metadata
    )
    values (
      v_account_id, v_order_key,
      upper(p_order->>'symbol'),
      nullif(p_order->>'name', ''),
      p_order->>'assetClass',
      p_order->>'side',
      coalesce(nullif(p_order->>'orderType', ''), 'market'),
      (p_order->>'quantity')::numeric,
      nullif(p_order->>'limitPrice', '')::numeric,
      coalesce(nullif(p_order->>'status', ''), 'filled'),
      coalesce(nullif(p_order->>'mode', ''), v_mode),
      case when coalesce(p_order->>'status', 'filled') = 'filled' then now() else null end,
      nullif(p_order->>'price', '')::numeric,
      nullif(p_order->>'notional', '')::numeric,
      coalesce(nullif(p_order->>'fee', '')::numeric, 0),
      coalesce(nullif(p_order->>'realizedPnl', '')::numeric, 0),
      nullif(p_order->>'quoteTimestamp', '')::timestamptz,
      'paper',
      p_order
    )
    returning id into v_order_id;
  end if;

  for v_item in select value from jsonb_array_elements(coalesce(p_ledger_entries, '[]'::jsonb))
  loop
    insert into private.trading_ledger (
      account_id, entry_type, amount, balance_after,
      reference_type, reference_id, idempotency_key, metadata
    )
    values (
      v_account_id,
      v_item->>'entryType',
      (v_item->>'amount')::numeric,
      (v_item->>'balanceAfter')::numeric,
      case when v_order_id is not null then 'order' else 'account' end,
      v_order_id,
      v_item->>'idempotencyKey',
      coalesce(v_item->'metadata', '{}'::jsonb)
    )
    on conflict (account_id, idempotency_key) do nothing;
  end loop;

  return jsonb_build_object(
    'ok', true, 'duplicate', false,
    'stateVersion', p_expected_version + 1,
    'account', p_state,
    'orderId', v_order_id
  );
end;
$function$;

revoke all on function public.kelma_paper_load_account(uuid) from public, anon, authenticated;
revoke all on function public.kelma_paper_commit_state(uuid, bigint, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.kelma_paper_load_account(uuid) to service_role;
grant execute on function public.kelma_paper_commit_state(uuid, bigint, jsonb, jsonb, jsonb) to service_role;

comment on function public.kelma_paper_load_account(uuid) is
  'Backend-only initializer/reader for one authenticated paper account. Never call from a browser.';
comment on function public.kelma_paper_commit_state(uuid, bigint, jsonb, jsonb, jsonb) is
  'Backend-only optimistic-lock commit. Updates portfolio, normalized positions, order, and ledger atomically.';
