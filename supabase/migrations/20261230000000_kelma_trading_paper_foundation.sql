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
  account_id uuid not null references private.trading_accounts(id) on delete restrict,
  entry_type text not null
    check (entry_type in ('initial_funding', 'trade_debit', 'trade_credit', 'fee', 'adjustment')),
  amount numeric(20, 8) not null check (amount <> 0),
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
  account_id uuid not null references private.trading_accounts(id) on delete restrict,
  idempotency_key text not null check (length(idempotency_key) between 8 and 128),
  symbol text not null check (length(symbol) between 1 and 32),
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
  metadata jsonb not null default '{}'::jsonb,
  unique (account_id, idempotency_key),
  check ((order_type = 'limit' and limit_price > 0) or (order_type = 'market' and limit_price is null))
);

create table if not exists private.trading_positions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.trading_accounts(id) on delete restrict,
  symbol text not null check (length(symbol) between 1 and 32),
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
grant select, insert on private.trading_ledger to service_role;
grant select, insert, update on private.trading_orders to service_role;
grant select, insert, update on private.trading_positions to service_role;
grant select, insert on private.trading_signals to service_role;

comment on schema private is
  'Private backend-only data. Kelma AI Trading paper-trading records are not exposed through the client Data API.';
comment on table private.trading_accounts is
  'Paper accounts only. Initial virtual cash is fixed at USD 10,000; no live account support.';
comment on table private.trading_ledger is
  'Append-only from application privileges: service_role receives no UPDATE or DELETE grant.';
comment on table private.trading_signals is
  'AI-generated analysis records only; signals are not executable broker orders.';
