"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const http = require("node:http");

let nextPort = 31000 + (process.pid % 20000);

async function launchDeveloperServer() {
  const port = nextPort++;
  const authServer = http.createServer((req, res) => {
    if (req.url === "/auth/v1/user") {
      const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      const users = {
        "admin-token": { id: "admin-user-1", email: "admin@example.test" },
        "admin-other-id-token": { id: "admin-user-2", email: "admin@example.test" },
        "non-admin-token": { id: "ordinary-user", email: "user@example.test" }
      };
      const user = users[token];
      res.writeHead(user ? 200 : 401, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(user || { message: "Invalid token" }));
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve, reject) => {
    authServer.once("error", reject);
    authServer.listen(0, "127.0.0.1", resolve);
  });

  const child = spawn(process.execPath, ["server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "test",
      SUPABASE_URL: `http://127.0.0.1:${authServer.address().port}`,
      SUPABASE_ANON_KEY: "kelma-test-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "",
      DEVELOPER_ADMIN_EMAIL: "admin@example.test",
      DEVELOPER_PANEL_PIN: "test-pin-123456",
      DEVELOPER_PANEL_TOKEN_SECRET: "test-panel-token-secret-at-least-32-characters"
    },
    stdio: ["ignore", "ignore", "pipe"]
  });

  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => { stderr += chunk; });

  const baseUrl = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null) throw new Error(`Server exited before startup: ${stderr}`);
    try {
      const response = await fetch(baseUrl + "/health", { signal: AbortSignal.timeout(500) });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch (_) {
      await new Promise(resolve => setTimeout(resolve, 150));
    }
  }

  if (!ready) {
    child.kill("SIGTERM");
    authServer.close();
    throw new Error(`Server did not become healthy: ${stderr}`);
  }

  return {
    baseUrl,
    async request(path, { token, method = "GET", body, headers: extraHeaders = {} } = {}) {
      const headers = { ...extraHeaders };
      if (token) headers.Authorization = "Bearer " + token;
      if (body !== undefined) headers["Content-Type"] = "application/json";
      return fetch(baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    },
    stop() {
      if (child.exitCode === null) child.kill("SIGTERM");
      if (authServer.listening) authServer.close();
    }
  };
}

test("developer panel endpoints enforce admin identity, PIN, owner-bound token and lock", async t => {
  const server = await launchDeveloperServer();
  t.after(() => server.stop());

  const anonymousStatus = await server.request("/api/developer/status");
  assert.equal(anonymousStatus.status, 401);

  const ordinaryStatus = await server.request("/api/developer/status", {
    token: "non-admin-token"
  });
  assert.equal(ordinaryStatus.status, 403);

  const adminStatus = await server.request("/api/developer/status", {
    token: "admin-token"
  });
  assert.equal(adminStatus.status, 200);
  assert.deepEqual(await adminStatus.json(), { authorized: true });

  const anonymousUnlock = await server.request("/api/developer/unlock", {
    method: "POST",
    body: { pin: "test-pin-123456" }
  });
  assert.equal(anonymousUnlock.status, 401);

  const ordinaryUnlock = await server.request("/api/developer/unlock", {
    token: "non-admin-token",
    method: "POST",
    body: { pin: "test-pin-123456" }
  });
  assert.equal(ordinaryUnlock.status, 403);

  const wrongPin = await server.request("/api/developer/unlock", {
    token: "admin-token",
    method: "POST",
    body: { pin: "incorrect-pin-123" }
  });
  assert.equal(wrongPin.status, 401);

  const unlocked = await server.request("/api/developer/unlock", {
    token: "admin-token",
    method: "POST",
    body: { pin: "test-pin-123456" }
  });
  assert.equal(unlocked.status, 200);
  const unlockBody = await unlocked.json();
  assert.equal(unlockBody.unlocked, true);
  assert.equal(typeof unlockBody.token, "string");
  assert.ok(unlockBody.token.length > 20);

  const missingPanelToken = await server.request("/api/developer/diagnostics", {
    token: "admin-token"
  });
  assert.equal(missingPanelToken.status, 423);

  const otherAccountToken = await server.request("/api/developer/diagnostics", {
    token: "admin-other-id-token",
    headers: { "X-Developer-Panel-Token": unlockBody.token }
  });
  assert.equal(otherAccountToken.status, 423);

  const wrongOwnerSession = await fetch(server.baseUrl + "/api/developer/diagnostics", {
    headers: {
      Authorization: "Bearer admin-other-id-token",
      "X-Developer-Panel-Token": unlockBody.token
    }
  });
  assert.equal(wrongOwnerSession.status, 423);

  const lock = await fetch(server.baseUrl + "/api/developer/lock", {
    method: "POST",
    headers: {
      Authorization: "Bearer admin-token",
      "X-Developer-Panel-Token": unlockBody.token
    }
  });
  assert.equal(lock.status, 200);
  assert.deepEqual(await lock.json(), { locked: true });

  const revokedToken = await fetch(server.baseUrl + "/api/developer/diagnostics", {
    headers: {
      Authorization: "Bearer admin-token",
      "X-Developer-Panel-Token": unlockBody.token
    }
  });
  assert.equal(revokedToken.status, 423);
});
