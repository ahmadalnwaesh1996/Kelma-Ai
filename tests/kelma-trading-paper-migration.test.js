const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationPath = path.join(
  __dirname,
  "..",
  "supabase",
  "migrations",
  "20261230000000_kelma_trading_paper_foundation.sql"
);
const sql = fs.readFileSync(migrationPath, "utf8");

test("trading schema is private and service-role only", () => {
  assert.match(sql, /create schema if not exists private/i);
  assert.match(sql, /revoke all on schema private from public, anon, authenticated/i);
  for (const table of [
    "trading_accounts", "trading_settings", "trading_ledger",
    "trading_orders", "trading_positions", "trading_signals"
  ]) {
    assert.match(sql, new RegExp("alter table private\\." + table + " enable row level security", "i"));
    assert.match(sql, new RegExp("revoke all on private\\." + table + " from public, anon, authenticated", "i"));
  }
});

test("paper account starts with exactly USD 10,000 and no live account type", () => {
  assert.match(sql, /account_type text not null default 'paper' check \(account_type = 'paper'\)/i);
  assert.match(sql, /currency text not null default 'USD' check \(currency = 'USD'\)/i);
  assert.match(sql, /initial_cash numeric\(20, 8\) not null default 10000 check \(initial_cash = 10000\)/i);
  assert.match(sql, /cash_balance numeric\(20, 8\) not null default 10000/i);
});

test("operating modes support manual approval and automatic paper trading only", () => {
  assert.match(sql, /operating_mode text not null default 'manual'[\s\S]*?'manual', 'auto_paper'/i);
  assert.doesNotMatch(sql, /live_trading|live_broker|broker_api_key/i);
});

test("orders have idempotency keys and constrained paper order states", () => {
  assert.match(sql, /unique \(account_id, idempotency_key\)/i);
  assert.match(sql, /status in \('pending', 'accepted', 'rejected', 'filled', 'cancelled', 'failed'\)/i);
  assert.match(sql, /quantity numeric\(24, 10\) not null check \(quantity > 0\)/i);
});

test("ledger is append-only for service_role grants", () => {
  assert.match(sql, /grant select, insert on private\.trading_ledger to service_role/i);
  assert.doesNotMatch(sql, /grant[^;]*update[^;]*trading_ledger|grant[^;]*delete[^;]*trading_ledger/i);
});

test("AI signals are stored separately from executable orders", () => {
  assert.match(sql, /create table if not exists private\.trading_signals/i);
  assert.match(sql, /comment on table private\.trading_signals is[\s\S]*signals are not executable broker orders/i);
});


test("private paper state is committed through backend-only atomic RPC functions", () => {
  assert.match(sql, /create or replace function public\.kelma_paper_load_account\(p_user_id uuid\)/i);
  assert.match(sql, /create or replace function public\.kelma_paper_commit_state\([\s\S]*?p_expected_version bigint[\s\S]*?p_state jsonb/i);
  assert.match(sql, /security invoker[\s\S]*?set search_path = ''/i);
  assert.match(sql, /for update/i);
  assert.match(sql, /state_version = state_version \+ 1/i);
  assert.match(sql, /delete from private\.trading_positions/i);
  assert.match(sql, /insert into private\.trading_orders/i);
  assert.match(sql, /insert into private\.trading_ledger/i);
});

test("paper RPC execution is explicitly denied to public client roles", () => {
  assert.match(sql, /revoke all on function public\.kelma_paper_load_account\(uuid\) from public, anon, authenticated/i);
  assert.match(sql, /revoke all on function public\.kelma_paper_commit_state\(uuid, bigint, jsonb, jsonb, jsonb\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.kelma_paper_load_account\(uuid\) to service_role/i);
  assert.match(sql, /grant execute on function public\.kelma_paper_commit_state\(uuid, bigint, jsonb, jsonb, jsonb\) to service_role/i);
});

test("atomic state commits use optimistic concurrency and persist duplicate protection", () => {
  assert.match(sql, /if v_version <> p_expected_version then/i);
  assert.match(sql, /where account_id = v_account_id and idempotency_key = v_order_key/i);
  assert.match(sql, /unique \(account_id, idempotency_key\)/i);
  assert.match(sql, /grant select, insert, update, delete on private\.trading_positions to service_role/i);
});


test("paper account reads rehydrate persistent order history and positions", () => {
  assert.match(sql, /from private\.trading_orders[\s\S]*?limit 100/i);
  assert.match(sql, /from private\.trading_positions as position_row/i);
  assert.match(sql, /'averagePrice', position_row\.average_entry_price/i);
  assert.match(sql, /'realizedPnl', order_row\.realized_pnl/i);
  assert.match(sql, /'\{orders\}', v_orders, true/i);
  assert.match(sql, /'\{positions\}', v_positions, true/i);
});

test("atomic commits reconcile ledger deltas with cash and require complete order entries", () => {
  assert.match(sql, /paper_ledger_cash_delta_mismatch/i);
  assert.match(sql, /paper_ledger_final_balance_mismatch/i);
  assert.match(sql, /paper_order_ledger_incomplete/i);
  assert.match(sql, /'idempotencyKey', order_row\.idempotency_key/i);
});


test("persistent RPC columns exist on the normalized tables they read and write", () => {
  assert.match(sql, /account_state jsonb not null default/i);
  assert.match(sql, /state_version bigint not null default 0/i);
  for (const column of ["name", "fill_price", "notional", "fee", "realized_pnl", "quote_timestamp", "execution"]) {
    assert.match(sql, new RegExp("\\b" + column + "\\b", "i"));
  }
  assert.match(sql, /name text,[\s\S]*?average_entry_price numeric/i);
});

test("reset ledger entries are allowed by both the type and amount constraints", () => {
  assert.match(sql, /entry_type in \([^)]*'reset'[^)]*\)/i);
  assert.match(sql, /amount <> 0 or entry_type = 'reset'/i);
});


test("paper schema includes versioned account state and normalized execution accounting", () => {
  assert.match(sql, /account_state jsonb not null default '[^']*initialCash[^']*'::jsonb check \(jsonb_typeof\(account_state\) = 'object'\)/i);
  assert.match(sql, /state_version bigint not null default 0/i);
  assert.match(sql, /fill_price numeric\(20, 8\) check \(fill_price is null or fill_price > 0\)/i);
  assert.match(sql, /notional numeric\(24, 8\) check \(notional is null or notional >= 0\)/i);
});

test("all child trading records cascade when the authenticated user is deleted", () => {
  const childReferences = sql.match(/references private\.trading_accounts\(id\) on delete cascade/gi) || [];
  assert.equal(childReferences.length, 5);
  assert.match(sql, /user_id uuid not null references auth\.users\(id\) on delete cascade/i);
});
