"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { searchExa, requestOpenRouter, requestGroq } = require("../provider-adapters");

// These tests intentionally exercise paid-provider adapters; production free-mode guards stay enabled by default.
process.env.FREE_MODE = "false";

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


test("Groq timeout is reported as a provider timeout, not caller cancellation", async () => {
  const originalKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-groq-timeout-key";
  try {
    await assert.rejects(
      requestGroq([{ role: "user", parts: [{ text: "hello" }] }], undefined, "", (_url, options) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () => {
            const error = new Error("aborted fetch");
            error.name = "AbortError";
            reject(error);
          }, { once: true });
        }), 5),
      error => error.name === "TimeoutError" && error.status === 504 && error.code === "GROQ_TIMEOUT"
    );
  } finally {
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
  }
});

test("OpenRouter timeout is reported as a provider timeout, not caller cancellation", async () => {
  const originalKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test-openrouter-timeout-key";
  try {
    await assert.rejects(
      requestOpenRouter([{ role: "user", parts: [{ text: "hello" }] }], undefined, "", (_url, options) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () => {
            const error = new Error("aborted fetch");
            error.name = "AbortError";
            reject(error);
          }, { once: true });
        }), 5),
      error => error.name === "TimeoutError" && error.status === 504 && error.code === "OPENROUTER_TIMEOUT"
    );
  } finally {
    if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = originalKey;
  }
});

test("caller cancellation remains an AbortError for Groq", async () => {
  const originalKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-groq-cancel-key";
  const controller = new AbortController();
  controller.abort();
  try {
    await assert.rejects(
      requestGroq([{ role: "user", parts: [{ text: "hello" }] }], controller.signal, "", async () => {
        const error = new Error("caller cancelled");
        error.name = "AbortError";
        throw error;
      }, 5),
      error => error.name === "AbortError"
    );
  } finally {
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
  }
});

test("free mode blocks Exa before any provider request", async () => {
  const previousMode = process.env.FREE_MODE;
  process.env.FREE_MODE = "true";
  let called = false;
  try {
    await assert.rejects(
      searchExa("free query", 3, undefined, {}, async () => { called = true; }),
      error => error.status === 503 && /disabled in free mode/.test(error.message)
    );
    assert.equal(called, false);
  } finally {
    if (previousMode === undefined) delete process.env.FREE_MODE;
    else process.env.FREE_MODE = previousMode;
  }
});

test("free mode blocks OpenRouter before any provider request", async () => {
  const previousMode = process.env.FREE_MODE;
  process.env.FREE_MODE = "true";
  let called = false;
  try {
    await assert.rejects(
      requestOpenRouter([{ role: "user", parts: [{ text: "hello" }] }], undefined, "", async () => { called = true; }),
      error => error.status === 503 && /disabled in free mode/.test(error.message)
    );
    assert.equal(called, false);
  } finally {
    if (previousMode === undefined) delete process.env.FREE_MODE;
    else process.env.FREE_MODE = previousMode;
  }
});

test("free mode blocks Groq before any provider request", async () => {
  const previousMode = process.env.FREE_MODE;
  process.env.FREE_MODE = "true";
  let called = false;
  try {
    await assert.rejects(
      requestGroq([{ role: "user", parts: [{ text: "hello" }] }], undefined, "", async () => { called = true; }),
      error => error.status === 503 && /disabled in free mode/.test(error.message)
    );
    assert.equal(called, false);
  } finally {
    if (previousMode === undefined) delete process.env.FREE_MODE;
    else process.env.FREE_MODE = previousMode;
  }
});

