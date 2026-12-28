"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { searchExa, requestOpenRouter, requestGroq } = require("../provider-adapters");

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


test("OpenRouter reports usage for each HTTP attempt, including its output-budget retry", async () => {
  const originalKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test-openrouter-metering-key";
  const records = [];
  let calls = 0;
  try {
    const answer = await requestOpenRouter(
      [{ role: "user", parts: [{ text: "hello" }] }],
      undefined,
      "",
      async () => {
        calls++;
        if (calls === 1) {
          return {
            ok: true,
            json: async () => ({
              id: "first-attempt",
              model: "openrouter/test-model",
              usage: { prompt_tokens: 12, completion_tokens: 2048, total_tokens: 2060, cost: 0.0012 },
              choices: [{ finish_reason: "length", message: { content: "" } }]
            })
          };
        }
        return {
          ok: true,
          json: async () => ({
            id: "second-attempt",
            model: "openrouter/test-model",
            usage: { prompt_tokens: 12, completion_tokens: 20, total_tokens: 32, cost: 0.0002 },
            choices: [{ message: { content: "Completed answer" } }]
          })
        };
      },
      60000,
      { onUsage: record => records.push(record), requestId: "req-meter-1", isFallback: true }
    );
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(answer, "Completed answer");
    assert.equal(calls, 2);
    assert.deepEqual(records.map(record => record.attempt), [1, 2]);
    assert.deepEqual(records.map(record => record.outputTokens), [2048, 20]);
    assert.deepEqual(records.map(record => record.costUsd), [0.0012, 0.0002]);
    assert.ok(records.every(record => record.provider === "openrouter" && record.isFallback));
    assert.ok(records.every(Object.isFrozen));
    assert.ok(records.every(record => !("prompt" in record) && !("completion" in record)));
  } finally {
    if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = originalKey;
  }
});

test("Groq reports sanitized usage and observer failures do not affect the answer", async () => {
  const originalKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-groq-metering-key";
  const records = [];
  try {
    const answer = await requestGroq(
      [{ role: "user", parts: [{ text: "hello" }] }],
      undefined,
      "",
      async () => ({
        ok: true,
        json: async () => ({
          model: "openai/gpt-oss-20b",
          usage: { prompt_tokens: 7, completion_tokens: 9, total_tokens: 16 },
          choices: [{ message: { content: "Groq answer" } }]
        })
      }),
      15000,
      { onUsage: record => records.push(record), requestId: "req-meter-2", isFallback: true }
    );
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(answer, "Groq answer");
    assert.equal(records.length, 1);
    assert.equal(records[0].provider, "groq");
    assert.equal(records[0].inputTokens, 7);
    assert.equal(records[0].outputTokens, 9);
    assert.equal(records[0].totalTokens, 16);
    assert.equal(records[0].requestId, "req-meter-2");

    const unaffected = await requestGroq(
      [{ role: "user", parts: [{ text: "hello" }] }],
      undefined,
      "",
      async () => ({
        ok: true,
        json: async () => ({
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
          choices: [{ message: { content: "Still works" } }]
        })
      }),
      15000,
      { onUsage: () => { throw new Error("observer failure"); } }
    );
    assert.equal(unaffected, "Still works");
  } finally {
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
  }
});

test("Exa reports provider cost in a sanitized search usage record", async () => {
  const originalKey = process.env.EXA_API_KEY;
  process.env.EXA_API_KEY = "test-exa-metering-key";
  const records = [];
  try {
    const results = await searchExa("private search phrase", 2, undefined, {
      requestId: "7a9d2c11-3f4e-4a5b-9c1d-123456789abc",
      onUsage: record => records.push(record)
    }, async () => ({
      ok: true,
      json: async () => ({
        costDollars: { total: 0.007 },
        results: [{ title: "Private title", url: "https://private.example/path", text: "Private page content" }]
      })
    }));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(results.length, 1);
    assert.equal(records.length, 1);
    assert.equal(records[0].provider, "exa");
    assert.equal(records[0].costUsd, 0.007);
    assert.equal(records[0].resultCount, 1);
    assert.ok(!JSON.stringify(records).includes("private search phrase"));
    assert.ok(!JSON.stringify(records).includes("Private page content"));
    assert.ok(!JSON.stringify(records).includes("private.example"));
  } finally {
    if (originalKey === undefined) delete process.env.EXA_API_KEY;
    else process.env.EXA_API_KEY = originalKey;
  }
});

test("Exa records failed attempts with unknown cost rather than zero", async () => {
  const originalKey = process.env.EXA_API_KEY;
  process.env.EXA_API_KEY = "test-exa-failure-key";
  const records = [];
  try {
    await assert.rejects(searchExa("query", 2, undefined, {
      requestId: "7a9d2c11-3f4e-4a5b-9c1d-123456789abd",
      onUsage: record => records.push(record)
    }, async () => ({ ok: false, status: 503, json: async () => ({ message: "unavailable" }) })));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(records.length, 1);
    assert.equal(records[0].status, "failed");
    assert.equal(records[0].costUsd, null);
  } finally {
    if (originalKey === undefined) delete process.env.EXA_API_KEY;
    else process.env.EXA_API_KEY = originalKey;
  }
});
