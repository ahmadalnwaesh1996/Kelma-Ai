const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationPath = path.join(
  __dirname,
  "..",
  "supabase",
  "migrations",
  "20261226000000_guest_message_quota.sql"
);
const migration = fs.readFileSync(migrationPath, "utf8");

test("guest quota uses the canonical Amman calendar date", () => {
  assert.match(migration, /now\(\) at time zone 'Asia\/Amman'\)\s*::date/);
});

test("stale idempotent reservations are expired rather than revived", () => {
  assert.match(migration, /v_existing_created_at >= now\(\) - interval '10 minutes'/);
  assert.match(migration, /set status = 'expired'[\s\S]*?where r\.reservation_id = p_reservation_id/);
});

test("guest quota retention is indexed and bounded to at most 1000 usage rows", () => {
  assert.match(migration, /guest_daily_usage_retention_idx/);
  assert.match(migration, /least\(greatest\(coalesce\(p_batch_size, 500\), 1\), 1000\)/);
  assert.match(migration, /usage_date < v_cutoff/);
  assert.match(migration, /for update skip locked/);
  assert.match(migration, /on delete cascade/);
});

test("proxy nonces are one-time, indexed, bounded-cleaned, and service_role-only", () => {
  assert.match(migration, /create table if not exists private\\.guest_proxy_nonces/);
  assert.match(migration, /on conflict \\(nonce_hash\\) do nothing/);
  assert.match(migration, /guest_proxy_nonces_expiry_idx/);
  assert.match(migration, /limit 500[\\s\\S]*?for update skip locked/);
  assert.match(migration, /grant execute on function public\\.kelma_consume_guest_proxy_nonce\\(text, timestamptz\\) to service_role/);
});

test("quota cleanup is restricted to service_role and does not install a scheduler", () => {
  assert.match(migration, /revoke all on function public\.kelma_cleanup_guest_message_quota\(integer\) from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\.kelma_cleanup_guest_message_quota\(integer\) to service_role/);
  assert.doesNotMatch(migration, /create extension[^;]*pg_cron|cron\.schedule/i);
});
