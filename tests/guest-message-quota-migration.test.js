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
const rpcMigrationPath = path.join(
  __dirname,
  "..",
  "supabase",
  "migrations",
  "20261226040000_repair_guest_quota_completion_release.sql"
);
const rpcMigration = fs.readFileSync(rpcMigrationPath, "utf8");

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
  assert.ok(migration.includes("create table if not exists private.guest_proxy_nonces"));
  assert.ok(migration.includes("on conflict (nonce_hash) do nothing"));
  assert.ok(migration.includes("guest_proxy_nonces_expiry_idx"));
  assert.ok(migration.includes("limit 500"));
  assert.ok(migration.includes("public.kelma_consume_guest_proxy_nonce(text, timestamptz)"));
  assert.ok(migration.includes("grant execute on function public.kelma_consume_guest_proxy_nonce(text, timestamptz) to service_role"));
});

test("quota cleanup is restricted to service_role and does not install a scheduler", () => {
  assert.match(migration, /revoke all on function public\.kelma_cleanup_guest_message_quota\(integer\) from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\.kelma_cleanup_guest_message_quota\(integer\) to service_role/);
  assert.doesNotMatch(migration, /create extension[^;]*pg_cron|cron\.schedule/i);
});

test("guest quota reservation uses an unambiguous primary-key conflict target", () => {
  assert.match(migration, /on conflict on constraint guest_daily_usage_pkey do nothing/i);
});

test("proxy nonce storage enables RLS in the initial migration", () => {
  assert.match(migration, /alter table private\.guest_proxy_nonces enable row level security/i);
});

test("idempotent reservation returns immediately without expiring the active reservation", () => {
  const start = migration.indexOf("return query select true, v_used, v_reserved, v_date;");
  assert.notEqual(start, -1);
  assert.match(migration.slice(start), /^return query select true, v_used, v_reserved, v_date;\n\s+return;/);
});

test("completion and release RPCs are defined before privileges are granted", () => {
  const complete = rpcMigration.indexOf("create or replace function public.kelma_complete_guest_message");
  const release = rpcMigration.indexOf("create or replace function public.kelma_release_guest_message");
  const grants = rpcMigration.indexOf("grant execute on function public.kelma_complete_guest_message");
  assert.ok(complete >= 0 && release >= 0 && grants > complete && grants > release);
  assert.match(rpcMigration, /grant execute on function public\.kelma_complete_guest_message\(text, uuid\) to service_role/);
  assert.match(rpcMigration, /grant execute on function public\.kelma_release_guest_message\(text, uuid\) to service_role/);
});

test("completion consumes a reservation once and is idempotent", () => {
  const start = rpcMigration.indexOf("create or replace function public.kelma_complete_guest_message");
  const end = rpcMigration.indexOf("create or replace function public.kelma_release_guest_message");
  const fn = rpcMigration.slice(start, end);
  assert.match(fn, /if v_reservation.status = 'completed' then[\s\S]*?return query select true, v_used, v_reserved/);
  assert.match(fn, /set status = 'completed', completed_at = now\(\)/);
  assert.match(fn, /used_count = g\.used_count \+ 1/);
  assert.match(fn, /reserved_count = greatest\(0, g\.reserved_count - 1\)/);
});

test("release returns an unfinished reservation without consuming a message", () => {
  const start = rpcMigration.indexOf("create or replace function public.kelma_release_guest_message");
  const end = rpcMigration.indexOf("revoke all on function public.kelma_release_guest_message");
  const fn = rpcMigration.slice(start, end);
  assert.match(fn, /if not found or v_reservation.status <> 'reserved' then[\s\S]*?return false/);
  assert.match(fn, /set status = 'released'/);
  assert.doesNotMatch(fn, /used_count = g\.used_count \+/);
  assert.match(fn, /reserved_count = greatest\(0, g\.reserved_count - 1\)/);
});
