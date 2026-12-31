-- Kelma AI Trading: per-account watchlist and price-alert preferences.
-- Depends on 20261230000000_kelma_trading_paper_foundation.sql.
-- Prepared on auth-integration only; do not apply to production.
-- No client-side access: the authenticated backend uses service_role after
-- resolving the user's paper account. Alerts are informational only and never
-- submit, approve, or execute orders.

create table if not exists private.trading_watchlist (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.trading_accounts(id) on delete cascade,
  symbol text not null check (symbol = upper(symbol) and length(symbol) between 1 and 32),
  asset_class text not null
    check (asset_class in ('equity', 'forex', 'crypto', 'commodity', 'index', 'future', 'option')),
  display_name text,
  created_at timestamptz not null default now(),
  unique (account_id, symbol, asset_class)
);

create table if not exists private.trading_price_alerts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.trading_accounts(id) on delete cascade,
  symbol text not null check (symbol = upper(symbol) and length(symbol) between 1 and 32),
  asset_class text not null
    check (asset_class in ('equity', 'forex', 'crypto', 'commodity', 'index', 'future', 'option')),
  direction text not null check (direction in ('above', 'below')),
  target_price numeric(24, 10) not null check (target_price > 0),
  is_active boolean not null default true,
  triggered_at timestamptz,
  last_observed_price numeric(24, 10) check (last_observed_price is null or last_observed_price > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (triggered_at is null or is_active = false)
);

create index if not exists trading_watchlist_account_created_idx
  on private.trading_watchlist (account_id, created_at desc);
create index if not exists trading_price_alerts_account_active_idx
  on private.trading_price_alerts (account_id, is_active, created_at desc);

alter table private.trading_watchlist enable row level security;
alter table private.trading_price_alerts enable row level security;

revoke all on private.trading_watchlist from public, anon, authenticated;
revoke all on private.trading_price_alerts from public, anon, authenticated;
grant select, insert, delete on private.trading_watchlist to service_role;
grant select, insert, update on private.trading_price_alerts to service_role;

comment on table private.trading_watchlist is
  'Per-paper-account saved symbols. Backend-only; never exposed to anon/authenticated clients.';
comment on table private.trading_price_alerts is
  'Per-paper-account informational price alerts. Triggering an alert never creates or executes an order.';
