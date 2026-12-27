"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  hashCapability,
  capabilityMatches,
  createAccountDeletionJournal
} = require("../account-deletion-journal");

const userId = "123e4567-e89b-42d3-a456-426614174000";
const operationId = "223e4567-e89b-42d3-a456-426614174000";
function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test("capability hashes are SHA-256 and compared without accepting malformed values", () => {
  const token = "A".repeat(43);
  const hash = hashCapability(token);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(capabilityMatches(hash, token), true);
  assert.equal(capabilityMatches(hash, "B".repeat(43)), false);
  assert.equal(capabilityMatches("invalid", token), false);
  assert.throws(() => hashCapability("short"), error => error.status === 401);
});

test("begin creates a high-entropy capability and sends only its hash to Supabase", async () => {
  let request;
  const journal = createAccountDeletionJournal({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only",
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return response(200, [{ operation_id: operationId, stage: "requested", attempt_count: 1 }]);
    }
  });
  const result = await journal.begin(userId);
  assert.equal(result.operationId, operationId);
  assert.equal(result.stage, "requested");
  assert.equal(result.capability.length, 43);
  assert.match(request.body.p_capability_hash, /^[0-9a-f]{64}$/);
  assert.equal(request.body.p_capability_hash, hashCapability(result.capability));
  assert.equal(JSON.stringify(request.body).includes(result.capability), false);
  assert.match(request.url, /rpc\/kelma_begin_account_deletion$/);
});

test("worker lookup uses its separate capability-bound RPC and validates its private owner id", async () => {
  const token = "G".repeat(43);
  let request;
  const journal = createAccountDeletionJournal({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only",
    fetchImpl: async (url, options) => {
      request = { url, body: JSON.parse(options.body) };
      return response(200, [{
        operation_id: operationId,
        user_id: userId,
        stage: "auth_deletion",
        attempt_count: 2
      }]);
    }
  });
  const worker = await journal.getWorker(operationId, token);
  assert.equal(worker.user_id, userId);
  assert.match(request.url, /rpc\/kelma_get_account_deletion_worker$/);
  assert.equal(request.body.p_capability_hash, hashCapability(token));
});

test("completed worker lookup accepts an anonymized journal without a user id", async () => {
  const journal = createAccountDeletionJournal({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only",
    fetchImpl: async () => response(200, [{
      operation_id: operationId,
      user_id: null,
      stage: "completed",
      attempt_count: 3
    }])
  });
  const worker = await journal.getWorker(operationId, "H".repeat(43));
  assert.equal(worker.stage, "completed");
  assert.equal(worker.user_id, null);
});

test("status and stage changes are bound to the operation capability", async () => {
  const token = "C".repeat(43);
  const calls = [];
  const journal = createAccountDeletionJournal({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only",
    fetchImpl: async (url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ url, body });
      if (url.endsWith("kelma_get_account_deletion")) {
        return response(200, [{ operation_id: operationId, stage: "storage_cleanup", attempt_count: 1 }]);
      }
      return response(200, true);
    }
  });
  const status = await journal.get(operationId, token);
  assert.equal(status.stage, "storage_cleanup");
  await journal.advance(operationId, token, "storage_cleanup", "data_cleanup");
  await journal.recordFailure(operationId, token, "storage_cleanup", "STORAGE_DELETE");
  assert.equal(calls.length, 3);
  for (const call of calls) assert.equal(call.body.p_capability_hash, hashCapability(token));
  assert.equal(calls[1].body.p_expected_stage, "storage_cleanup");
  assert.equal(calls[1].body.p_next_stage, "data_cleanup");
  assert.equal(calls[2].body.p_expected_stage, "storage_cleanup");
  assert.equal(calls[2].body.p_error_stage, "STORAGE_DELETE");
});

test("journal rejects malformed operation ids and invalid stage names before network calls", async () => {
  let calls = 0;
  const journal = createAccountDeletionJournal({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only",
    fetchImpl: async () => { calls++; return response(200, true); }
  });
  await assert.rejects(journal.get("not-an-id", "D".repeat(43)), error => error.status === 400);
  await assert.rejects(journal.advance(operationId, "D".repeat(43), "requested", "completed"), error => error.status === 400);
  assert.equal(calls, 0);
});

test("journal does not treat rejected or malformed RPC results as success", async () => {
  const journal = createAccountDeletionJournal({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only",
    fetchImpl: async () => response(200, false)
  });
  await assert.rejects(journal.advance(operationId, "E".repeat(43), "requested", "storage_cleanup"), error => error.status === 409);
  await assert.rejects(journal.get(operationId, "E".repeat(43)), error => error.status === 404);
});
