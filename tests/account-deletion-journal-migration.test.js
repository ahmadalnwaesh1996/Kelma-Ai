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
  assert.match(migration, /where d\.user_id = v_user_id[\s\S]*?and d\.stage <> 'completed'/);
});

test("journal is private and direct table access is limited to service_role", () => {
  assert.match(migration, /alter table private\.account_deletion_operations enable row level security/);
  assert.match(migration, /revoke all on private\.account_deletion_operations from public, anon, authenticated/);
  assert.match(migration, /grant select, insert, update on private\.account_deletion_operations to service_role/);
});

test("Storage write barrier is restrictive and does not grant upload access", () => {
  assert.match(migration, /on storage\.objects as restrictive[\s\S]*?for insert to authenticated[\s\S]*?with check \([\s\S]*?bucket_id <> 'kelma-attachments'[\s\S]*?or public\.kelma_account_writes_allowed\(\)/);
  assert.match(migration, /on storage\.objects as restrictive[\s\S]*?for update to authenticated[\s\S]*?using \([\s\S]*?bucket_id <> 'kelma-attachments'[\s\S]*?or public\.kelma_account_writes_allowed\(\)/);
  assert.match(migration, /for insert to authenticated[\s\S]*?bucket_id <> 'kelma-attachments'[\s\S]*?or public\.kelma_account_writes_allowed\(\)/);
  assert.match(migration, /for update to authenticated[\s\S]*?with check \([\s\S]*?bucket_id <> 'kelma-attachments'[\s\S]*?or public\.kelma_account_writes_allowed\(\)/);
  assert.doesNotMatch(migration, /create policy[^;]*as permissive/i);
});

test("write barrier function serializes writes with deletion and is callable only by authenticated users and service_role", () => {
  assert.match(migration, /language plpgsql\s+volatile[\s\S]*?security definer[\s\S]*?set search_path = pg_catalog, private, auth/);
  assert.match(migration, /pg_catalog\.pg_advisory_xact_lock\([\s\S]*?pg_catalog\.hashtextextended\(v_user_id::text, 0\)/);
  assert.match(migration, /revoke all on function public\.kelma_account_writes_allowed\(\) from public, anon/);
  assert.match(migration, /grant execute on function public\.kelma_account_writes_allowed\(\) to authenticated, service_role/);
});

test("deletion start shares the per-user transaction lock with RLS writes", () => {
  const beginStart = migration.indexOf("create or replace function public.kelma_begin_account_deletion(");
  const beginEnd = migration.indexOf("create or replace function public.kelma_advance_account_deletion(", beginStart);
  const beginFn = migration.slice(beginStart, beginEnd);
  const lockAt = beginFn.indexOf("pg_catalog.pg_advisory_xact_lock");
  const lookupAt = beginFn.indexOf("select * into v_row");
  assert.ok(lockAt >= 0, "begin RPC must acquire the per-user transaction lock");
  assert.ok(lookupAt > lockAt, "deletion state must be changed only after acquiring the lock");
  assert.match(beginFn, /hashtextextended\(p_user_id::text, 0\)/);
});

test("pending deletion blocks new authenticated conversation, message, project, and feedback writes", () => {
  const policies = [
    ["conversations", "insert", "kelma_block_conversation_insert_during_account_deletion"],
    ["conversations", "update", "kelma_block_conversation_update_during_account_deletion"],
    ["messages", "insert", "kelma_block_message_insert_during_account_deletion"],
    ["messages", "update", "kelma_block_message_update_during_account_deletion"],
    ["projects", "insert", "kelma_block_project_insert_during_account_deletion"],
    ["projects", "update", "kelma_block_project_update_during_account_deletion"],
    ["kelma_feedback_submissions", "insert", "kelma_block_feedback_insert_during_account_deletion"]
  ];
  for (const [table, command, policy] of policies) {
    const expression = command === "insert"
      ? "with check \\(public\\.kelma_account_writes_allowed\\(\\)\\)"
      : "using \\(public\\.kelma_account_writes_allowed\\(\\)\\)\\s+with check \\(public\\.kelma_account_writes_allowed\\(\\)\\)";
    assert.match(migration, new RegExp("create policy " + policy + "\\s+on public\\." + table +
      "\\s+as restrictive\\s+for " + command + "\\s+to authenticated\\s+" + expression, "i"));
  }
  const helperStart = migration.indexOf("create or replace function public.kelma_account_writes_allowed()");
  const helperEnd = migration.indexOf("-- Stop new account data writes", helperStart);
  const helper = migration.slice(helperStart, helperEnd);
  assert.match(helper, /v_user_id := auth\.uid\(\)/);
  assert.match(helper, /if v_user_id is null then[\s\S]*?return false/);
  assert.match(helper, /where d\.user_id = v_user_id[\s\S]*?and d\.stage <> 'completed'/);
});

test("deletion journal exposes only service-role RPCs for lifecycle mutations and status", () => {
  for (const fn of [
    "kelma_begin_account_deletion(uuid, uuid, text)",
    "kelma_advance_account_deletion(uuid, text, text, text)",
    "kelma_get_account_deletion(uuid, text)",
    "kelma_record_account_deletion_failure(uuid, text, text, text)",
    "kelma_get_account_deletion_worker(uuid, text)"
  ]) {
    const escaped = fn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(migration, new RegExp("revoke all on function public\\." + escaped + " from public, anon, authenticated"));
    assert.match(migration, new RegExp("grant execute on function public\\." + escaped + " to service_role"));
  }
});

test("deletion stage transitions are strictly ordered and capability-bound", () => {
  assert.match(migration, /p_expected_stage = 'requested' and p_next_stage = 'storage_cleanup'/);
  assert.match(migration, /p_expected_stage = 'storage_cleanup' and p_next_stage = 'data_cleanup'/);
  assert.match(migration, /p_expected_stage = 'data_cleanup' and p_next_stage = 'auth_deletion'/);
  assert.match(migration, /p_expected_stage = 'auth_deletion' and p_next_stage = 'completed'/);
  assert.match(migration, /d\.capability_hash = p_capability_hash[\s\S]*?d\.stage = p_expected_stage/);
});

test("failure recording is guarded by the expected active stage and has a valid SQL terminator", () => {
  const start = migration.indexOf("create or replace function public.kelma_record_account_deletion_failure(");
  const end = migration.indexOf("\nrevoke all on function public.kelma_begin_account_deletion", start);
  const fn = migration.slice(start, end);
  assert.match(fn, /d\.stage = p_expected_stage/);
  assert.match(fn, /d\.stage <> 'completed'/);
  assert.match(fn, /end;\s*\$\$;\s*$/);
});
test("starting a retry reuses the active operation while rotating its capability hash", () => {
  assert.match(migration, /where d\.user_id = p_user_id and d\.stage <> 'completed'[\s\S]*?for update/);
  assert.match(migration, /set capability_hash = p_capability_hash[\s\S]*?attempt_count = d\.attempt_count \+ 1/);
});

test("deletion status exposes no user id or capability hash", () => {
  const start = migration.indexOf("create or replace function public.kelma_get_account_deletion(");
  const end = migration.indexOf("create or replace function public.kelma_get_account_deletion_worker(");
  const fn = migration.slice(start, end);
  const compact = fn.replace(/\s+/g, " ");
  assert.match(compact, /returns table\( operation_id uuid, stage text, attempt_count integer,/);
  assert.doesNotMatch(compact, /returns table\([^)]*user_id|returns table\([^)]*capability_hash/i);
});

test("worker-only lookup returns the account owner only through a capability-bound service-role RPC", () => {
  const start = migration.indexOf("create or replace function public.kelma_get_account_deletion_worker");
  const end = migration.indexOf("create or replace function public.kelma_record_account_deletion_failure");
  const fn = migration.slice(start, end);
  assert.match(fn, /returns table\(operation_id uuid, user_id uuid, stage text, attempt_count integer\)/);
  assert.match(fn, /d\.capability_hash = p_capability_hash/);
  assert.match(migration, /revoke all on function public\.kelma_get_account_deletion_worker\(uuid, text\) from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\.kelma_get_account_deletion_worker\(uuid, text\) to service_role/);
});

test("begin RPC rejects a null capability hash explicitly", () => {
  const compact = migration.replace(/\s+/g, " ");
  assert.match(compact, /p_operation_id is null or p_user_id is null or p_capability_hash is null/);
});

test("migration contains one complete definition for each journal RPC and no escaped newline artifacts", () => {
  for (const name of [
    "kelma_begin_account_deletion",
    "kelma_advance_account_deletion",
    "kelma_get_account_deletion",
    "kelma_get_account_deletion_worker",
    "kelma_record_account_deletion_failure"
  ]) {
    const matches = migration.match(new RegExp("create or replace function public\\." + name + "\\s*\\(", "g")) || [];
    assert.equal(matches.length, 1, name + " must be defined exactly once");
  }
  assert.doesNotMatch(migration, /\\n/);
  assert.ok(migration.includes("or p_capability_hash !~ '^[0-9a-f]{64}$' then"));
});
