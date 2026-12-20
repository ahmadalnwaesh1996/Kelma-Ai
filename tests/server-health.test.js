"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

let nextPort = 24000 + (process.pid % 20000);

async function launchServer(withApiKey) {
  const port = nextPort++;
  const secret = "kelma-ci-placeholder-not-a-real-key";
  const child = spawn(process.execPath, ["server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      GEMINI_API_KEY: withApiKey ? secret : "",
      NODE_ENV: "test"
    },
    stdio: ["ignore", "ignore", "pipe"]
  });

  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => { stderr += chunk; });

  const baseUrl = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited before startup: ${stderr}`);
    }
    try {
      const response = await fetch(baseUrl + "/health", {
        signal: AbortSignal.timeout(500)
      });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch (_) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }

  if (!ready) {
    child.kill("SIGTERM");
    throw new Error(`Server did not become healthy: ${stderr}`);
  }

  return {
    child,
    baseUrl,
    stop() {
      if (child.exitCode === null) child.kill("SIGTERM");
    }
  };
}

test("Kelma AI 2.0 HTTP health, readiness and CORS contracts", async t => {
  const configured = await launchServer(true);
  t.after(() => configured.stop());

  const root = await fetch(configured.baseUrl + "/");
  assert.equal(root.status, 200);
  assert.equal((await root.json()).version, "2.0.0");

  const healthResponse = await fetch(configured.baseUrl + "/health");
  assert.equal(healthResponse.status, 200);
  assert.equal(healthResponse.headers.get("cache-control"), "no-store");
  const health = await healthResponse.json();
  assert.equal(health.status, "ok");
  assert.equal(health.version, "2.0.0");
  assert.equal(health.aiConfigured, true);
  assert.equal(health.limits.guestMessagesPerDay, 10);
  assert.equal(health.limits.filesPerRequest, 5);
  assert.equal(health.limits.maxFileSizeMB, 15);
  assert.ok(Number.isFinite(health.uptimeSeconds));
  assert.ok(!JSON.stringify(health).includes("kelma-ci-placeholder"));

  const ready = await fetch(configured.baseUrl + "/ready");
  assert.equal(ready.status, 200);
  assert.equal((await ready.json()).status, "ready");

  const allowedOrigin = "https://auth-integration-kelma-ai.kelma-ai-app.workers.dev";
  const allowed = await fetch(configured.baseUrl + "/health", {
    headers: { Origin: allowedOrigin }
  });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get("access-control-allow-origin"), allowedOrigin);

  const preflight = await fetch(configured.baseUrl + "/health", {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "POST"
    }
  });
  assert.equal(preflight.status, 204);

  const denied = await fetch(configured.baseUrl + "/health", {
    headers: { Origin: "https://not-allowed.example" }
  });
  assert.equal(denied.status, 403);

  configured.stop();
  const unconfigured = await launchServer(false);
  t.after(() => unconfigured.stop());

  const notReady = await fetch(unconfigured.baseUrl + "/ready");
  assert.equal(notReady.status, 503);
  assert.equal((await notReady.json()).status, "not_ready");
});
