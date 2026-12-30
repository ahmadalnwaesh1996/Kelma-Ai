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
