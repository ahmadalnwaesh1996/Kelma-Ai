\set ON_ERROR_STOP on

insert into auth.users (id) values
  ('2a3f4b5c-6d7e-4890-8123-456789abcdef'),
  ('3b4c5d6e-7f80-4912-8234-56789abcdef0');

set role service_role;

do $$
declare
  v_result jsonb;
  v_state jsonb;
  v_duplicate jsonb;
  v_conflict jsonb;
  v_reset jsonb;
begin
  v_result := public.kelma_paper_load_account('2a3f4b5c-6d7e-4890-8123-456789abcdef');
  if v_result->'account'->>'cash' <> '10000' then
    raise exception 'new paper account did not start at USD 10,000';
  end if;
  if v_result->>'persistence' <> 'supabase' then
    raise exception 'paper account load did not report persistent storage';
  end if;

  v_state := '{
    "version": 1,
    "initialCash": 10000,
    "cash": 9800.9,
    "positions": [
      {"symbol":"AAPL","name":"Apple","assetClass":"equity","quantity":1,"averagePrice":199}
    ],
    "orders": [
      {"id":"P-test-order","idempotencyKey":"paper-order-key-0001","symbol":"AAPL"}
    ],
    "mode": "manual",
    "emergencyStop": false
  }'::jsonb;

  v_result := public.kelma_paper_commit_state(
    '2a3f4b5c-6d7e-4890-8123-456789abcdef',
    0,
    v_state,
    '{
      "id":"P-test-order",
      "idempotencyKey":"paper-order-key-0001",
      "symbol":"AAPL",
      "name":"Apple",
      "assetClass":"equity",
      "side":"buy",
      "orderType":"market",
      "quantity":1,
      "status":"filled",
      "mode":"manual",
      "price":199,
      "notional":199,
      "fee":0.1,
      "realizedPnl":0
    }'::jsonb,
    '[
      {"entryType":"trade_debit","amount":-199,"balanceAfter":9801,"idempotencyKey":"paper-order-key-0001:trade"},
      {"entryType":"fee","amount":-0.1,"balanceAfter":9800.9,"idempotencyKey":"paper-order-key-0001:fee"}
    ]'::jsonb
  );

  if v_result->>'ok' <> 'true' or v_result->>'duplicate' <> 'false' then
    raise exception 'first paper order commit failed: %', v_result;
  end if;

  v_duplicate := public.kelma_paper_commit_state(
    '2a3f4b5c-6d7e-4890-8123-456789abcdef',
    0,
    v_state,
    '{
      "id":"P-test-order",
      "idempotencyKey":"paper-order-key-0001",
      "symbol":"AAPL",
      "assetClass":"equity",
      "side":"buy",
      "orderType":"market",
      "quantity":1,
      "status":"filled",
      "mode":"manual",
      "price":199,
      "notional":199,
      "fee":0.1
    }'::jsonb,
    '[]'::jsonb
  );
  if v_duplicate->>'duplicate' <> 'true' then
    raise exception 'duplicate order key was not rejected idempotently';
  end if;

  v_conflict := public.kelma_paper_commit_state(
    '2a3f4b5c-6d7e-4890-8123-456789abcdef',
    0,
    v_state,
    null,
    '[]'::jsonb
  );
  if v_conflict->>'conflict' <> 'true' then
    raise exception 'stale state version did not return a conflict';
  end if;

  v_result := public.kelma_paper_load_account('2a3f4b5c-6d7e-4890-8123-456789abcdef');
  if jsonb_array_length(v_result->'account'->'positions') <> 1 then
    raise exception 'normalized position was not rehydrated';
  end if;
  if jsonb_array_length(v_result->'account'->'orders') <> 1 then
    raise exception 'normalized order history was not rehydrated';
  end if;
  if v_result->'account'->'orders'->0->>'idempotencyKey' <> 'paper-order-key-0001' then
    raise exception 'order idempotency key was not retained in order metadata';
  end if;

  v_reset := public.kelma_paper_commit_state(
    '2a3f4b5c-6d7e-4890-8123-456789abcdef',
    1,
    '{
      "version":1,"initialCash":10000,"cash":10000,
      "positions":[],"orders":[],"mode":"manual","emergencyStop":false
    }'::jsonb,
    null,
    '[{"entryType":"reset","amount":199.1,"balanceAfter":10000,"idempotencyKey":"paper-reset-key-0001"}]'::jsonb
  );
  if v_reset->>'ok' <> 'true' then
    raise exception 'paper account reset commit failed: %', v_reset;
  end if;

  v_result := public.kelma_paper_load_account('2a3f4b5c-6d7e-4890-8123-456789abcdef');
  if v_result->'account'->>'cash' <> '10000' then
    raise exception 'reset did not restore USD 10,000 cash';
  end if;
  if jsonb_array_length(v_result->'account'->'positions') <> 0 then
    raise exception 'reset did not clear open positions';
  end if;
  if jsonb_array_length(v_result->'account'->'orders') <> 1 then
    raise exception 'reset unexpectedly erased order history';
  end if;

  v_result := public.kelma_paper_load_account('3b4c5d6e-7f80-4912-8234-56789abcdef0');
  if v_result->'account'->>'cash' <> '10000' then
    raise exception 'second user account was not isolated';
  end if;
end
$$;

do $$
begin
  if has_schema_privilege('anon', 'private', 'USAGE')
     or has_schema_privilege('authenticated', 'private', 'USAGE') then
    raise exception 'private schema is exposed to browser roles';
  end if;
  if has_table_privilege('anon', 'private.trading_accounts', 'SELECT')
     or has_table_privilege('authenticated', 'private.trading_accounts', 'SELECT') then
    raise exception 'browser roles can read private trading accounts';
  end if;
  if has_function_privilege('anon', 'public.kelma_paper_load_account(uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.kelma_paper_load_account(uuid)', 'EXECUTE') then
    raise exception 'browser roles can execute paper RPC';
  end if;
  if not has_function_privilege('service_role', 'public.kelma_paper_load_account(uuid)', 'EXECUTE') then
    raise exception 'service_role cannot execute paper RPC';
  end if;
  if has_table_privilege('service_role', 'private.trading_ledger', 'UPDATE')
     or has_table_privilege('service_role', 'private.trading_ledger', 'DELETE') then
    raise exception 'ledger is not append-only';
  end if;
  if (select count(*) from private.trading_accounts) <> 2 then
    raise exception 'expected two isolated paper accounts';
  end if;
  if (select count(*) from private.trading_orders) <> 1 then
    raise exception 'duplicate idempotency key created more than one order';
  end if;
  if (select count(*) from private.trading_ledger) <> 5 then
    raise exception 'expected funding, trade, fee, reset, and second-user funding ledger rows';
  end if;
end
$$;

reset role;


-- Account erasure must cascade through every trading record.
reset role;
delete from auth.users where id = '3b4c5d6e-7f80-4912-8234-56789abcdef0';

do $$
begin
  if exists (
    select 1 from private.trading_accounts
    where user_id = '3b4c5d6e-7f80-4912-8234-56789abcdef0'
  ) then
    raise exception 'deleted auth user still has a paper account';
  end if;
  if (select count(*) from private.trading_accounts) <> 1 then
    raise exception 'paper account deletion did not cascade';
  end if;
  if (select count(*) from private.trading_ledger) <> 4 then
    raise exception 'paper ledger deletion did not cascade';
  end if;
end
$$;
