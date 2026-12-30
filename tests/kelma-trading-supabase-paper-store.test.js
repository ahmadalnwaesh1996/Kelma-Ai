"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PaperPersistenceError,
  createSupabasePaperStore
} = require("../trading/supabase-paper-store");

const USER_ID = "2a3f4b5c-6d7e-4890-8123-456789abcdef";

test("paper persistence calls the private-account RPC through the server Data API", async () => {
  let request;
  const store = createSupabasePaperStore({
    supabaseUrl: "https://example.supabase.co/",
    secretKey: "server-only-secret",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({ accountId: "account-id", account: { cash: 10000 }, stateVersion: 0 }) };
    }
  });

  const result = await store.readPaperAccount(USER_ID);
  assert.equal(request.url, "https://example.supabase.co/rest/v1/rpc/kelma_paper_load_account");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.apikey, "server-only-secret");
  assert.equal(request.options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(request.options.body), { p_user_id: USER_ID });
  assert.equal(result.stateVersion, 0);
});

test("state commit sends optimistic version, order idempotency and ledger in one RPC", async () => {
  let payload;
  const store = createSupabasePaperStore({
    supabaseUrl: "https://example.supabase.co",
    secretKey: "secret",
    fetchImpl: async (_url, options) => {
      payload = JSON.parse(options.body);
      return { ok: true, json: async () => ({ ok: true, duplicate: false, stateVersion: 1 }) };
    }
  });

  const state = { cash: 9950, positions: [], orders: [], mode: "manual", emergencyStop: false };
  const order = { idempotencyKey: "order-key-0001", symbol: "AAPL" };
  const ledger = [{ entryType: "trade_debit", amount: -50, balanceAfter: 9950, idempotencyKey: "order-key-0001:debit" }];
  const result = await store.commitPaperState(USER_ID, 0, state, order, ledger);

  assert.equal(payload.p_expected_version, 0);
  assert.deepEqual(payload.p_state, state);
  assert.deepEqual(payload.p_order, order);
  assert.deepEqual(payload.p_ledger_entries, ledger);
  assert.equal(result.stateVersion, 1);
});

test("invalid user IDs and state versions are rejected before network access", async () => {
  let calls = 0;
  const store = createSupabasePaperStore({
    supabaseUrl: "https://example.supabase.co",
    secretKey: "secret",
    fetchImpl: async () => { calls++; return { ok: true, json: async () => ({}) }; }
  });

  await assert.rejects(store.readPaperAccount("not-a-user"), error =>
    error instanceof PaperPersistenceError && error.code === "INVALID_USER_ID"
  );
  await assert.rejects(store.commitPaperState(USER_ID, -1, {}), error =>
    error instanceof PaperPersistenceError && error.code === "INVALID_STATE_VERSION"
  );
  assert.equal(calls, 0);
});

test("missing server credentials fail closed without a memory fallback", async () => {
  const store = createSupabasePaperStore({
    supabaseUrl: "https://example.supabase.co",
    secretKey: "",
    fetchImpl: async () => { throw new Error("must not run"); }
  });

  await assert.rejects(store.readPaperAccount(USER_ID), error =>
    error instanceof PaperPersistenceError && error.code === "PERSISTENCE_NOT_CONFIGURED"
  );
});

test("database errors are sanitized and never expose response details or credentials", async () => {
  const secret = "do-not-leak-this-secret";
  const store = createSupabasePaperStore({
    supabaseUrl: "https://example.supabase.co",
    secretKey: secret,
    fetchImpl: async () => ({
      ok: false,
      status: 403,
      text: async () => secret
    })
  });

  await assert.rejects(store.readPaperAccount(USER_ID), error => {
    assert.equal(error.code, "PERSISTENCE_AUTH_FAILED");
    assert.equal(error.message.includes(secret), false);
    return true;
  });
});
