import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "./index.mjs";

test("health endpoint does not expose provider secrets", async () => {
  const response = await handleRequest(new Request("https://example.workers.dev/health"), {});
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, "ok");
  assert.equal(JSON.stringify(body).includes("API_KEY"), false);
});

test("rejects requests from unapproved origins", async () => {
  const response = await handleRequest(new Request("https://example.workers.dev/api/chat", {
    method: "POST",
    headers: { Origin: "https://example.com", "Content-Type": "application/json" },
    body: JSON.stringify({ message: "مرحبا" })
  }), {});
  assert.equal(response.status, 403);
});

test("requires a logged-in session", async () => {
  const response = await handleRequest(new Request("https://example.workers.dev/api/chat", {
    method: "POST",
    headers: { Origin: "https://auth-integration-kelma-ai.kelma-ai-app.workers.dev", "Content-Type": "application/json" },
    body: JSON.stringify({ message: "مرحبا" })
  }), {});
  assert.equal(response.status, 401);
});
