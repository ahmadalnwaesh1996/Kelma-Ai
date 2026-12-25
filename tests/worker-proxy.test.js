const test = require("node:test");
const assert = require("node:assert/strict");
const { webcrypto } = require("node:crypto");
const { verifyGuestProxyProof } = require("../guest-proxy-proof");

globalThis.crypto = webcrypto;

let handleRequest;
test.before(async () => {
  ({ handleRequest } = await import("../worker.mjs"));
});

const SECRET = "test-secret-that-is-long-enough-for-hmac-256";
const ORIGINAL_FETCH = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
});

test("non-API requests are delegated unchanged to static assets", async () => {
  const request = new Request("https://kelma.example/chat");
  let delegated;
  const response = await handleRequest(request, {
    ASSETS: { fetch: async value => { delegated = value; return new Response("asset"); } }
  });
  assert.equal(delegated, request);
  assert.equal(await response.text(), "asset");
});

test("API requests are proxied with signed visitor identity and a protected cookie", async () => {
  let upstreamRequest;
  globalThis.fetch = async request => {
    upstreamRequest = request;
    return new Response("stream-like body", {
      status: 201,
      headers: { "Content-Type": "text/plain", "X-Upstream": "preserved" }
    });
  };

  const request = new Request("https://kelma.example/api/chat/stream?mode=fast", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CF-Connecting-IP": "203.0.113.10",
      "X-Kelma-Visitor-Id": "attacker-value",
      "X-Kelma-Proxy-Proof": "attacker-proof"
    },
    body: JSON.stringify({ message: "hello" })
  });
  const response = await handleRequest(request, {
    BACKEND_ORIGIN: "https://kelma-ai-test.onrender.com",
    GUEST_QUOTA_SECRET: SECRET
  });

  assert.equal(upstreamRequest.url, "https://kelma-ai-test.onrender.com/api/chat/stream?mode=fast");
  assert.equal(upstreamRequest.method, "POST");
  assert.equal(upstreamRequest.headers.get("X-Kelma-Client-IP"), "203.0.113.10");
  assert.notEqual(upstreamRequest.headers.get("X-Kelma-Visitor-Id"), "attacker-value");
  assert.notEqual(upstreamRequest.headers.get("X-Kelma-Proxy-Proof"), "attacker-proof");
  assert.match(upstreamRequest.headers.get("X-Kelma-Proxy-Nonce"), /^[A-Za-z0-9_-]{32}$/);
  assert.match(upstreamRequest.headers.get("X-Kelma-Proxy-Proof"), /^[A-Za-z0-9_-]{43}$/);
  assert.ok(verifyGuestProxyProof(
    Object.fromEntries(upstreamRequest.headers.entries()),
    upstreamRequest.method,
    new URL(upstreamRequest.url).pathname + new URL(upstreamRequest.url).search,
    SECRET
  ), "Worker proof must verify with the Render-side derived key");
  assert.equal(await upstreamRequest.text(), JSON.stringify({ message: "hello" }));
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("X-Upstream"), "preserved");
  assert.match(response.headers.get("Set-Cookie"), /^kelma_guest=[A-Za-z0-9_.-]+; Path=\/; Max-Age=7776000; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(await response.text(), "stream-like body");
});

test("a valid visitor cookie keeps the same visitor identity across requests", async () => {
  let firstId;
  globalThis.fetch = async request => {
    firstId = request.headers.get("X-Kelma-Visitor-Id");
    return new Response("ok");
  };
  const first = await handleRequest(new Request("https://kelma.example/api/health"), {
    BACKEND_ORIGIN: "https://kelma-ai-test.onrender.com",
    GUEST_QUOTA_SECRET: SECRET
  });
  const cookie = first.headers.get("Set-Cookie").split(";")[0];
  globalThis.fetch = async request => {
    assert.equal(request.headers.get("X-Kelma-Visitor-Id"), firstId);
    return new Response("ok");
  };
  await handleRequest(new Request("https://kelma.example/api/health", {
    headers: { Cookie: cookie }
  }), {
    BACKEND_ORIGIN: "https://kelma-ai-test.onrender.com",
    GUEST_QUOTA_SECRET: SECRET
  });
});

test("missing secrets or an unsafe backend origin fail closed without calling the origin", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response("unexpected"); };
  const request = new Request("https://kelma.example/api/chat", { method: "POST", body: "{}" });
  const missingSecret = await handleRequest(request, {
    BACKEND_ORIGIN: "https://kelma-ai-test.onrender.com"
  });
  assert.equal(missingSecret.status, 503);
  assert.equal(called, false);

  const unsafeOrigin = await handleRequest(request, {
    BACKEND_ORIGIN: "http://kelma-ai-test.onrender.com",
    GUEST_QUOTA_SECRET: SECRET
  });
  assert.equal(unsafeOrigin.status, 503);
  assert.equal(called, false);
});

test("OPTIONS is answered at the edge without contacting the backend", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response("unexpected"); };
  const response = await handleRequest(new Request("https://kelma.example/api/chat", {
    method: "OPTIONS"
  }), {});
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(called, false);
});
