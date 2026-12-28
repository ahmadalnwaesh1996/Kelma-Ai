"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { requestCloudflareText, DEFAULT_TEXT_MODEL } = require("../cloudflare-workers-ai");

const env = {
  FREE_MODE: "true",
  CLOUDFLARE_FREE_PLAN_CONFIRMED: "true",
  CLOUDFLARE_ACCOUNT_ID: "account-test",
  CLOUDFLARE_API_TOKEN: "token-test"
};

test("Cloudflare text adapter sends system and conversation messages to the configured free model", async () => {
  let request;
  const answer = await requestCloudflareText({
    contents: [
      { role: "user", parts: [{ text: "مرحبا" }] },
      { role: "model", parts: [{ text: "أهلاً" }] },
      { role: "user", parts: [{ text: "كيف حالك؟" }] }
    ],
    systemInstruction: "أجب بالعربية",
    env,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, json: async () => ({ success: true, result: { response: "بخير، شكراً." } }) };
    }
  });
  assert.equal(answer, "بخير، شكراً.");
  assert.match(request.url, new RegExp(DEFAULT_TEXT_MODEL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.Authorization, "Bearer token-test");
  const body = JSON.parse(request.options.body);
  assert.deepEqual(body.messages.map(item => item.role), ["system", "user", "assistant", "user"]);
  assert.equal(body.messages[0].content, "أجب بالعربية");
  assert.equal(body.max_tokens, 2048);
});

test("Cloudflare text adapter refuses requests until the free plan is explicitly confirmed", async () => {
  await assert.rejects(
    requestCloudflareText({
      contents: [{ role: "user", parts: [{ text: "hello" }] }],
      env: { ...env, CLOUDFLARE_FREE_PLAN_CONFIRMED: "false" },
      fetchImpl: async () => assert.fail("No network request should be made")
    }),
    error => error.status === 503 && error.message === "CLOUDFLARE_FREE_PLAN_NOT_CONFIRMED"
  );
});

test("Cloudflare text adapter refuses image payloads instead of silently dropping them", async () => {
  await assert.rejects(
    requestCloudflareText({
      contents: [{ role: "user", parts: [{ text: "describe" }, { inlineData: { mimeType: "image/png", data: "AA==" } }] }],
      env,
      fetchImpl: async () => assert.fail("No network request should be made")
    }),
    error => error.status === 415 && error.message === "CLOUDFLARE_TEXT_ONLY_MODEL_UNSUPPORTED_CONTENT"
  );
});

test("Cloudflare text adapter preserves provider quota errors as HTTP 429", async () => {
  await assert.rejects(
    requestCloudflareText({
      contents: [{ role: "user", parts: [{ text: "hello" }] }],
      env,
      fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({ success: false }) })
    }),
    error => error.status === 429 && error.message === "CLOUDFLARE_TEXT_REQUEST_FAILED"
  );
});
