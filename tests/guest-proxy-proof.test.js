const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createGuestProxyProof,
  verifyGuestProxyProof,
  requireGuestProxy,
  MAX_PROOF_AGE_SECONDS
} = require("../guest-proxy-proof");

const SECRET = "test-secret-that-is-long-enough-for-hmac-256";
const NOW = 1798300000;
const VISITOR = "A".repeat(43);

function makeHeaders(overrides = {}, timestampValue = NOW) {
  const timestamp = String(timestampValue);
  const method = "POST";
  const requestPath = "/api/chat/stream?mode=fast";
  const clientIp = "203.0.113.10";
  return {
    "x-kelma-visitor-id": VISITOR,
    "x-kelma-proxy-timestamp": timestamp,
    "x-kelma-client-ip": clientIp,
    "x-kelma-proxy-proof": createGuestProxyProof(
      SECRET, timestamp, method, requestPath, VISITOR, clientIp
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
    timestamp: NOW
  });
});

test("rejects missing or weak shared secrets", () => {
  assert.equal(verifyGuestProxyProof(makeHeaders(), "POST", "/api/chat/stream?mode=fast", "", NOW), null);
  assert.throws(() => createGuestProxyProof("short", NOW, "POST", "/api/chat", VISITOR));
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

test("proxy middleware rejects direct origin access and accepts verified Worker requests", () => {
  const middleware = requireGuestProxy(() => SECRET);
  const directReq = {
    headers: {},
    method: "POST",
    originalUrl: "/api/chat"
  };
  let directStatus;
  let directBody;
  const directRes = {
    status(code) { directStatus = code; return this; },
    json(body) { directBody = body; return this; }
  };
  let directNext = false;
  middleware(directReq, directRes, () => { directNext = true; });
  assert.equal(directStatus, 403);
  assert.match(directBody.error, /بوابة Kelma AI/);
  assert.equal(directNext, false);

  const verifiedReq = {
    headers: makeHeaders({}, Math.floor(Date.now() / 1000)),
    method: "POST",
    originalUrl: "/api/chat/stream?mode=fast"
  };
  let verifiedNext = false;
  middleware(verifiedReq, {}, () => { verifiedNext = true; });
  assert.equal(verifiedNext, true);
  assert.equal(verifiedReq.guestVisitorId, VISITOR);
  assert.equal(verifiedReq.guestClientIp, "203.0.113.10");
});

test("proxy guard remains in compatibility mode until the shared secret is provisioned", () => {
  const middleware = requireGuestProxy(() => "");
  const req = { headers: {}, method: "POST", originalUrl: "/api/chat" };
  let nextCalled = false;
  middleware(req, {}, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(req.guestVisitorId, undefined);
});
