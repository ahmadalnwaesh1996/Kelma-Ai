"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { requestCloudflareText, requestCloudflareImage, DEFAULT_TEXT_MODEL, DEFAULT_IMAGE_EDIT_MODEL } = require("../cloudflare-workers-ai");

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
  assert.ok(request.url.endsWith("/ai/run/%40cf/zai-org/glm-4.7-flash"));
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


function tinyPng(width = 64, height = 64) {
  const buffer = Buffer.alloc(24);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(buffer, 0);
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

test("Cloudflare image adapter uses FLUX.2 Klein multipart for supported reference-image edits", async () => {
  let request;
  const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
  const answer = await requestCloudflareImage({
    prompt: "اجعل الخلفية زرقاء",
    sourceImage: { mimeType: "image/png", buffer: tinyPng() },
    env,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true, status: 200,
        json: async () => ({ success: true, result: { image: png.toString("base64") } })
      };
    }
  });
  assert.ok(request.url.endsWith("/ai/run/%40cf/black-forest-labs/flux-2-klein-4b"));
  assert.equal(request.options.headers.Authorization, "Bearer token-test");
  assert.equal(request.options.headers["Content-Type"], undefined);
  assert.ok(request.options.body instanceof FormData);
  assert.equal(request.options.body.get("prompt"), "اجعل الخلفية زرقاء");
  assert.equal(request.options.body.get("width"), "1024");
  assert.equal(request.options.body.get("height"), "768");
  assert.equal(request.options.body.get("input_image_0").type, "image/png");
  assert.equal(answer.mimeType, "image/png");
});

test("Cloudflare image editing refuses references that do not meet the model's under-512px input limit", async () => {
  await assert.rejects(
    requestCloudflareImage({
      prompt: "edit",
      sourceImage: { mimeType: "image/png", buffer: tinyPng(512, 300) },
      env,
      fetchImpl: async () => assert.fail("No network request should be made")
    }),
    error => error.status === 413 && error.message === "CLOUDFLARE_IMAGE_EDIT_DIMENSIONS_UNSUPPORTED"
  );
});

test("Cloudflare image editing refuses formats without safely parsed dimensions", async () => {
  await assert.rejects(
    requestCloudflareImage({
      prompt: "edit",
      sourceImage: { mimeType: "image/webp", buffer: Buffer.from("RIFF0000WEBP") },
      env,
      fetchImpl: async () => assert.fail("No network request should be made")
    }),
    error => error.status === 415 && error.message === "CLOUDFLARE_IMAGE_EDIT_FORMAT_UNSUPPORTED"
  );
});
