"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { searchExa, requestOpenRouter } = require("../provider-adapters");

test("Exa results are normalized into Kelma search source shape", async () => {
  const originalKey = process.env.EXA_API_KEY;
  process.env.EXA_API_KEY = "test-key";
  try {
    const result = await searchExa("test query", 3, undefined, {}, async (url, options) => {
      assert.equal(url, "https://api.exa.ai/search");
      assert.equal(options.headers["x-api-key"], "test-key");
      return { ok: true, json: async () => ({ results: [{
        title: "Example",
        url: "https://example.com/page",
        text: "Official feature and pricing details",
        highlights: ["Pricing starts at $10"],
        publishedDate: "2026-12-01"
      }] }) };
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].title, "Example");
    assert.equal(result[0].metadata.provider, "exa");
    assert.match(result[0].markdown, /Official feature/);
  } finally {
    if (originalKey === undefined) delete process.env.EXA_API_KEY;
    else process.env.EXA_API_KEY = originalKey;
  }
});

test("Exa safely returns no results when no key is configured", async () => {
  const originalKey = process.env.EXA_API_KEY;
  delete process.env.EXA_API_KEY;
  try {
    assert.deepEqual(await searchExa("test"), []);
  } finally {
    if (originalKey !== undefined) process.env.EXA_API_KEY = originalKey;
  }
});

test("OpenRouter maps Gemini-style text and images to chat completions", async () => {
  const originalKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test-key";
  try {
    const answer = await requestOpenRouter([
      { role: "user", parts: [{ text: "Describe this" }, { inlineData: { mimeType: "image/png", data: "YWJj" } }] }
    ], undefined, "System rule", async (url, options) => {
      assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
      const body = JSON.parse(options.body);
      assert.equal(body.model, "openrouter/free");
      assert.equal(body.messages[0].role, "system");
      assert.equal(body.messages[1].content[1].image_url.url, "data:image/png;base64,YWJj");
      return { ok: true, json: async () => ({ choices: [{ message: { content: "Fallback answer" } }] }) };
    });
    assert.equal(answer, "Fallback answer");
  } finally {
    if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = originalKey;
  }
});


test("OpenRouter accepts structured content parts and alternate output_text responses", async () => {
  const originalKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test-key";
  try {
    const answers = [
      await requestOpenRouter([{ role: "user", parts: [{ text: "First" }] }], undefined, "", async () => ({
        ok: true,
        json: async () => ({ choices: [{ message: { content: [{ type: "output_text", text: "Structured answer" }] } }] })
      })),
      await requestOpenRouter([{ role: "user", parts: [{ text: "Second" }] }], undefined, "", async () => ({
        ok: true,
        json: async () => ({ output_text: "Alternate answer" })
      }))
    ];
    assert.deepEqual(answers, ["Structured answer", "Alternate answer"]);
  } finally {
    if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = originalKey;
  }
});
