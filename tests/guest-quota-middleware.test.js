const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const {
  createGuestQuotaMiddleware,
  QUOTA_LIMIT_MESSAGE
} = require("../guest-quota-middleware");

const SECRET = "guest-quota-test-secret-long-enough-123456";
const ENV = {
  GUEST_DAILY_QUOTA_ENABLED: "true",
  GUEST_QUOTA_SECRET: SECRET,
  SUPABASE_SERVICE_ROLE_KEY: "service-role-test-key",
  SUPABASE_URL: "https://project.supabase.co"
};

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

function makeRequest(overrides = {}) {
  return {
    authenticatedUser: null,
    guestVisitorId: "visitor-" + "x".repeat(32),
    requestId: "test-request",
    ...overrides
  };
}

function makeResponse() {
  const emitter = new EventEmitter();
  emitter.writableFinished = false;
  emitter.statusCode = 200;
  emitter.headers = {};
  emitter.headersSent = false;
  emitter.setHeader = function (name, value) { this.headers[name.toLowerCase()] = String(value); };
  emitter.status = function (code) { this.statusCode = code; return this; };
  emitter.json = function (body) { this.body = body; return this; };
  return emitter;
}

test("feature flag off and authenticated sessions bypass durable guest quota", async () => {
  let calls = 0;
  const middleware = createGuestQuotaMiddleware({
    getEnv: () => ({ ...ENV, GUEST_DAILY_QUOTA_ENABLED: "false" }),
    fetchImpl: async () => { calls++; return response(200, []); }
  });
  let nextCalls = 0;
  await middleware(makeRequest(), makeResponse(), () => { nextCalls++; });
  await middleware(makeRequest({ authenticatedUser: { id: "user-1" } }), makeResponse(), () => { nextCalls++; });
  assert.equal(nextCalls, 2);
  assert.equal(calls, 0);
});

test("missing proxy identity or secrets fail closed when durable quota is enabled", async () => {
  let calls = 0;
  const middleware = createGuestQuotaMiddleware({
    getEnv: () => ({ ...ENV, GUEST_QUOTA_SECRET: "" }),
    fetchImpl: async () => { calls++; return response(200, []); }
  });
  const res = makeResponse();
  let nextCalls = 0;
  await middleware(makeRequest(), res, () => { nextCalls++; });
  assert.equal(res.statusCode, 503);
  assert.equal(nextCalls, 0);
  assert.equal(calls, 0);
});

test("a denied reservation returns the daily limit without entering the route", async () => {
  const middleware = createGuestQuotaMiddleware({
    getEnv: () => ENV,
    fetchImpl: async () => response(200, [{ allowed: false, used_count: 10, reserved_count: 0 }])
  });
  const res = makeResponse();
  let nextCalls = 0;
  await middleware(makeRequest(), res, () => { nextCalls++; });
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.error, QUOTA_LIMIT_MESSAGE);
  assert.equal(res.body.quota.remaining, 0);
  assert.equal(res.headers["x-kelma-guest-quota-remaining"], "0");
  assert.equal(nextCalls, 0);
});

test("a successful reservation is completed explicitly before returning a successful response", async () => {
  const calls = [];
  const middleware = createGuestQuotaMiddleware({
    getEnv: () => ENV,
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body), authorization: init.headers.Authorization });
      if (url.endsWith("kelma_reserve_guest_message")) {
        return response(200, [{ allowed: true, used_count: 2, reserved_count: 1, usage_date: "2026-12-26" }]);
      }
      if (url.endsWith("kelma_complete_guest_message")) {
        return response(200, [{ completed: true, used_count: 3, reserved_count: 0 }]);
      }
      throw new Error("Unexpected RPC");
    }
  });
  const req = makeRequest();
  const res = makeResponse();
  let nextCalls = 0;
  await middleware(req, res, () => { nextCalls++; });
  assert.equal(nextCalls, 1);
  assert.equal(req.guestQuotaStatus.usedCount, 2);
  assert.equal(res.headers["x-kelma-guest-quota-limit"], "10");
  assert.equal(res.headers["x-kelma-guest-quota-remaining"], "7");
  assert.equal(await req.completeGuestQuota(), true);
  assert.equal(req.guestQuotaStatus.usedCount, 3);
  assert.equal(res.headers["x-kelma-guest-quota-remaining"], "7");
  res.emit("finish");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url.endsWith("kelma_reserve_guest_message"), true);
  assert.equal(calls[1].url.endsWith("kelma_complete_guest_message"), true);
  assert.match(calls[0].body.p_visitor_hash, /^[0-9a-f]{64}$/);
  assert.equal(calls[0].body.p_visitor_hash, calls[1].body.p_visitor_hash);
  assert.equal(calls[0].authorization, "Bearer " + ENV.SUPABASE_SERVICE_ROLE_KEY);
});

test("an unfinished request releases its reservation when the response finishes", async () => {
  const calls = [];
  const middleware = createGuestQuotaMiddleware({
    getEnv: () => ENV,
    fetchImpl: async (url, init) => {
      calls.push(url);
      if (url.endsWith("kelma_reserve_guest_message")) {
        return response(200, [{ allowed: true, used_count: 0, reserved_count: 1 }]);
      }
      if (url.endsWith("kelma_release_guest_message")) return response(200, true);
      throw new Error("Unexpected RPC");
    }
  });
  const req = makeRequest();
  const res = makeResponse();
  await middleware(req, res, () => {});
  res.emit("finish");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 2);
  assert.equal(calls[1].endsWith("kelma_release_guest_message"), true);
});

test("quota completion does not attempt to mutate headers after SSE headers were sent", async () => {
  const middleware = createGuestQuotaMiddleware({
    getEnv: () => ENV,
    fetchImpl: async (url) => {
      if (url.endsWith("kelma_reserve_guest_message")) {
        return response(200, [{ allowed: true, used_count: 0, reserved_count: 1, usage_date: "2026-12-26" }]);
      }
      if (url.endsWith("kelma_complete_guest_message")) {
        return response(200, [{ completed: true, used_count: 1, reserved_count: 0 }]);
      }
      throw new Error("Unexpected RPC");
    }
  });
  const req = makeRequest();
  const res = makeResponse();
  await middleware(req, res, () => {});
  res.headersSent = true;
  assert.equal(await req.completeGuestQuota(), true);
  assert.equal(req.guestQuotaStatus.usedCount, 1);
});
