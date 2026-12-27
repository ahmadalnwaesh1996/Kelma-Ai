"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261227000000_account_deletion_journal.sql"), "utf8");

test("deletion journal stores only a capability hash and bounded lifecycle metadata", () => {
  assert.match(migration, /capability_hash text not null check \(capability_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/);
  assert.match(migration, /stage in \('requested', 'storage_cleanup', 'data_cleanup', 'auth_deletion', 'completed'\)/);
  assert.match(migration, /attempt_count integer not null default 0 check \(attempt_count >= 0\)/);
  assert.match(migration, /last_error_stage text/);
  assert.doesNotMatch(migration, /access_token|refresh_token|service_role_key|email text/i);
});

test("unfinished deletions are unique per user and remain active until completion", () => {
  assert.match(migration, /unique index if not exists account_deletion_one_active_per_user_idx[\s\S]*?where stage <> 'completed'/);
  assert.match(migration, /where d\.user_id = auth\.uid\(\)[\s\S]*?and d\.stage <> 'completed'/);
});

test("journal is private and direct table access is limited to service_role", () => {
  assert.match(migration, /alter table private\.account_deletion_operations enable row level security/);
  assert.match(migration, /revoke all on private\.account_deletion_operations from public, anon, authenticated/);
  assert.match(migration, /grant select, insert, update on private\.account_deletion_operations to service_role/);
});

test("Storage upload barrier is restrictive and does not grant upload access", () => {
  assert.match(migration, /on storage\.objects as restrictive[\s\S]*?for insert to authenticated[\s\S]*?with check \(public\.kelma_account_uploads_allowed\(\)\)/);
  assert.match(migration, /on storage\.objects as restrictive[\s\S]*?for update to authenticated[\s\S]*?using \(public\.kelma_account_uploads_allowed\(\)\)/);
  assert.doesNotMatch(migration, /create policy[^;]*as permissive/i);
});

test("upload barrier function exposes no journal data and is callable only by authenticated users and service_role", () => {
  assert.match(migration, /security definer[\s\S]*?set search_path = pg_catalog, private, auth/);
  assert.match(migration, /revoke all on function public\.kelma_account_uploads_allowed\(\) from public, anon/);
  assert.match(migration, /grant execute on function public\.kelma_account_uploads_allowed\(\) to authenticated, service_role/);
});
