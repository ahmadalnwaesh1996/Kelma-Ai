const test = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
function createHmacForTest(secret, value) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}
const {
  createGuestProxyProof,
  verifyGuestProxyProof,
  requireGuestProxy,
  MAX_PROOF_AGE_SECONDS
} = require("../guest-proxy-proof");

const SECRET = "test-secret-that-is-long-enough-for-hmac-256";
const NOW = 1798300000;
const VISITOR = "A".repeat(43);
const NONCE = "N".repeat(32);

function makeHeaders(overrides = {}, timestampValue = NOW) {
  const timestamp = String(timestampValue);
  const method = "POST";
  const requestPath = "/api/chat/stream?mode=fast";
  const clientIp = "203.0.113.10";
  return {
    "x-kelma-visitor-id": VISITOR,
    "x-kelma-proxy-timestamp": timestamp,
    "x-kelma-client-ip": clientIp,
    "x-kelma-proxy-nonce": NONCE,
    "x-kelma-proxy-proof": createGuestProxyProof(
      SECRET, timestamp, method, requestPath, VISITOR, clientIp, NONCE
    ),
    ...overrides
  };
}

test("accepts a valid signed proxy identity for the exact request", () => {
  const verified = verifyGuestProxyProof(
    makeHeaders(), "POST", "/api/chat/stream?mode=fast", SECRET, NOW
  );
  assert.deepEqual(verified, {
    visitorId: VISITOR,
    clientIp: "203.0.113.10",
    timestamp: NOW,
    nonce: NONCE
  });
});

test("uses a domain-separated key for proxy proofs", () => {
  const proof = createGuestProxyProof(SECRET, NOW, "POST", "/api/chat", VISITOR, "", NONCE);
  const cookieSignature = createHmacForTest(SECRET, "guest-cookie\\n" + VISITOR);
  assert.notEqual(proof, cookieSignature);
});

test("rejects missing or weak shared secrets", () => {
  assert.equal(verifyGuestProxyProof(makeHeaders(), "POST", "/api/chat/stream?mode=fast", "", NOW), null);
  assert.throws(() => createGuestProxyProof("short", NOW, "POST", "/api/chat", VISITOR));
  assert.equal(verifyGuestProxyProof({ ...makeHeaders(), "x-kelma-proxy-nonce": "" }, "POST", "/api/chat/stream?mode=fast", SECRET, NOW), null);
});

test("rejects altered request method, path, query, or signature", () => {
  const headers = makeHeaders();
  assert.equal(verifyGuestProxyProof(headers, "GET", "/api/chat/stream?mode=fast", SECRET, NOW), null);
  assert.equal(verifyGuestProxyProof(headers, "POST", "/api/chat/stream", SECRET, NOW), null);
  assert.equal(verifyGuestProxyProof({ ...headers, "x-kelma-proxy-proof": "A".repeat(43) }, "POST", "/api/chat/stream?mode=fast", SECRET, NOW), null);
});

test("rejects expired, future, malformed, and incomplete proofs", () => {
  const headers = makeHeaders();
  assert.equal(verifyGuestProxyProof(headers, "POST", "/api/chat/stream?mode=fast", SECRET, NOW + MAX_PROOF_AGE_SECONDS + 1), null);
  assert.equal(verifyGuestProxyProof(headers, "POST", "/api/chat/stream?mode=fast", SECRET, NOW - MAX_PROOF_AGE_SECONDS - 1), null);
  assert.equal(verifyGuestProxyProof({ ...headers, "x-kelma-proxy-timestamp": "not-a-time" }, "POST", "/api/chat/stream?mode=fast", SECRET, NOW), null);
  assert.equal(verifyGuestProxyProof({ ...headers, "x-kelma-visitor-id": "short" }, "POST", "/api/chat/stream?mode=fast", SECRET, NOW), null);
  assert.equal(verifyGuestProxyProof({ ...headers, "x-kelma-client-ip": "x".repeat(65) }, "POST", "/api/chat/stream?mode=fast", SECRET, NOW), null);
});

test("proxy middleware rejects direct access and atomically consumes a signed nonce once", async () => {
  let consumeCalls = 0;
  const middleware = requireGuestProxy(() => SECRET, {
    getEnv: () => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-test-key"
    }),
    fetchImpl: async (_url, init) => {
      consumeCalls++;
      assert.match(JSON.parse(init.body).p_nonce_hash, /^[a-f0-9]{64}$/);
      return { ok: true, json: async () => consumeCalls === 1 };
    }
  });
  const directReq = { headers: {}, method: "POST", originalUrl: "/api/chat" };
  let directStatus;
  let directBody;
  const directRes = {
    status(code) { directStatus = code; return this; },
    json(body) { directBody = body; return this; }
  };
  let directNext = false;
  await middleware(directReq, directRes, () => { directNext = true; });
  assert.equal(directStatus, 403);
  assert.match(directBody.error, /بوابة Kelma AI/);
  assert.equal(directNext, false);

  const verifiedReq = {
    headers: makeHeaders({}, Math.floor(Date.now() / 1000)),
    method: "POST",
    originalUrl: "/api/chat/stream?mode=fast"
  };
  let verifiedNext = false;
  await middleware(verifiedReq, {}, () => { verifiedNext = true; });
  assert.equal(verifiedNext, true);
  assert.equal(verifiedReq.guestVisitorId, VISITOR);
  assert.equal(verifiedReq.guestClientIp, "203.0.113.10");

  let replayStatus;
  const replayRes = {
    status(code) { replayStatus = code; return this; },
    json() { return this; }
  };
  let replayNext = false;
  await middleware({ ...verifiedReq, guestVisitorId: undefined }, replayRes, () => { replayNext = true; });
  assert.equal(replayStatus, 403);
  assert.equal(replayNext, false);
  assert.equal(consumeCalls, 2);
});

test("strict proxy mode fails closed when the shared secret is missing", async () => {
  const middleware = requireGuestProxy(() => "", {
    getEnv: () => ({ GUEST_PROXY_REQUIRED: "true" })
  });
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  let nextCalled = false;
  await middleware({ headers: {}, method: "POST", originalUrl: "/api/chat" }, res, () => {
    nextCalled = true;
  });
  assert.equal(res.statusCode, 503);
  assert.equal(nextCalled, false);
});

test("proxy guard remains in compatibility mode until the shared secret is provisioned", async () => {
  const middleware = requireGuestProxy(() => "");
  const req = { headers: {}, method: "POST", originalUrl: "/api/chat" };
  let nextCalled = false;
  await middleware(req, {}, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(req.guestVisitorId, undefined);
});
