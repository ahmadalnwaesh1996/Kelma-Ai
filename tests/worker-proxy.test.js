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


test("proxy preserves Supabase bearer auth and developer-panel token across API methods", async () => {
  const seen = [];
  globalThis.fetch = async request => {
    seen.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.get("Authorization"),
      developerToken: request.headers.get("X-Developer-Panel-Token"),
      body: request.method === "GET" ? null : await request.text()
    });
    return new Response("ok", { status: 202 });
  };

  const cases = [
    { method: "GET", path: "/api/developer/status?detail=1", body: undefined },
    { method: "PATCH", path: "/api/developer/alerts?id=alert-7", body: JSON.stringify({ status: "read" }) },
    { method: "DELETE", path: "/api/developer/alerts?id=alert-7", body: undefined }
  ];

  for (const item of cases) {
    const request = new Request("https://kelma.example" + item.path, {
      method: item.method,
      headers: {
        Authorization: "Bearer supabase-access-token",
        "X-Developer-Panel-Token": "developer-panel-token"
      },
      body: item.body
    });
    const response = await handleRequest(request, {
      BACKEND_ORIGIN: "https://kelma-ai-test.onrender.com",
      GUEST_QUOTA_SECRET: SECRET
    });
    assert.equal(response.status, 202);
  }

  assert.deepEqual(seen.map(item => item.method), ["GET", "PATCH", "DELETE"]);
  assert.equal(seen[0].url, "https://kelma-ai-test.onrender.com/api/developer/status?detail=1");
  assert.equal(seen[1].url, "https://kelma-ai-test.onrender.com/api/developer/alerts?id=alert-7");
  for (const item of seen) {
    assert.equal(item.authorization, "Bearer supabase-access-token");
    assert.equal(item.developerToken, "developer-panel-token");
  }
  assert.equal(seen[1].body, JSON.stringify({ status: "read" }));
});

test("multipart file uploads preserve their boundary, fields, and binary file bytes", async () => {
  let forwarded;
  globalThis.fetch = async request => {
    forwarded = request;
    return new Response("uploaded", { status: 200 });
  };

  const form = new FormData();
  form.append("purpose", "extract");
  form.append("files", new Blob(["Kelma upload payload"], { type: "text/plain" }), "sample.txt");
  const request = new Request("https://kelma.example/api/files/extract?source=chat", {
    method: "POST",
    headers: { Authorization: "Bearer user-session-token" },
    body: form
  });

  const response = await handleRequest(request, {
    BACKEND_ORIGIN: "https://kelma-ai-test.onrender.com",
    GUEST_QUOTA_SECRET: SECRET
  });

  assert.equal(response.status, 200);
  assert.match(forwarded.headers.get("Content-Type"), /^multipart\/form-data; boundary=/);
  assert.equal(forwarded.headers.get("Authorization"), "Bearer user-session-token");
  assert.equal(new URL(forwarded.url).search, "?source=chat");
  const forwardedForm = await forwarded.formData();
  assert.equal(forwardedForm.get("purpose"), "extract");
  const file = forwardedForm.get("files");
  assert.equal(file.name, "sample.txt");
  assert.equal(await file.text(), "Kelma upload payload");
});

test("SSE response headers and streamed chunks pass through without buffering", async () => {
  let controller;
  globalThis.fetch = async () => new Response(new ReadableStream({
    start(value) {
      controller = value;
      value.enqueue(new TextEncoder().encode("data: first\n\n"));
    }
  }), {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Accel-Buffering": "no"
    }
  });

  const response = await handleRequest(new Request("https://kelma.example/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "stream" })
  }), {
    BACKEND_ORIGIN: "https://kelma-ai-test.onrender.com",
    GUEST_QUOTA_SECRET: SECRET
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "text/event-stream; charset=utf-8");
  assert.equal(response.headers.get("X-Accel-Buffering"), "no");
  const reader = response.body.getReader();
  const first = await reader.read();
  assert.equal(new TextDecoder().decode(first.value), "data: first\n\n");
  controller.enqueue(new TextEncoder().encode("data: done\n\n"));
  controller.close();
  const second = await reader.read();
  assert.equal(new TextDecoder().decode(second.value), "data: done\n\n");
  assert.equal((await reader.read()).done, true);
});

test("incoming browser cookies are not forwarded as backend authentication", async () => {
  let forwarded;
  globalThis.fetch = async request => {
    forwarded = request;
    return new Response("ok");
  };
  const response = await handleRequest(new Request("https://kelma.example/api/health", {
    headers: { Cookie: "kelma_guest=forged; sb-access-token=browser-cookie-token" }
  }), {
    BACKEND_ORIGIN: "https://kelma-ai-test.onrender.com",
    GUEST_QUOTA_SECRET: SECRET
  });
  assert.equal(response.status, 200);
  assert.equal(forwarded.headers.get("Cookie"), null);
});
