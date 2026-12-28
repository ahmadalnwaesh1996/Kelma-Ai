"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createAskGemini } = require("../ai-provider-fallback");

const silentLogger = { log() {}, warn() {}, error() {} };
const base = overrides => ({
  getGeminiApiKey: () => true,
  hasOpenRouter: () => true,
  models: () => ["gemini-primary", "gemini-fallback"],
  systemInstruction: "system",
  requestGemini: async () => "Gemini answer",
  requestOpenRouter: async () => "OpenRouter answer",
  isTemporaryGeminiError: error => [408, 429, 500, 502, 503, 504].includes(error.status) ||
    error.name === "AbortError" || error.name === "TimeoutError",
  sleep: async () => {},
  logger: silentLogger,
  ...overrides
});

test("uses OpenRouter when Gemini is not configured", async () => {
  let called = 0;
  const ask = createAskGemini(base({
    getGeminiApiKey: () => false,
    requestOpenRouter: async (contents, signal, instruction) => {
      called++;
      assert.equal(instruction, "system");
      return "OpenRouter answer";
    },
    requestGemini: async () => assert.fail("Gemini must not be called")
  }));
  assert.equal(await ask([{ role: "user", parts: [{ text: "hello" }] }]), "OpenRouter answer");
  assert.equal(called, 1);
});

test("returns a clear configuration error when neither provider is configured", async () => {
  const ask = createAskGemini(base({
    getGeminiApiKey: () => false,
    hasOpenRouter: () => false,
    requestGemini: async () => assert.fail("Gemini must not be called"),
    requestOpenRouter: async () => assert.fail("OpenRouter must not be called")
  }));
  await assert.rejects(ask([]), error => error.status === 500 && /Gemini/.test(error.message));
});

test("uses OpenRouter after a non-temporary Gemini error", async () => {
  let openRouterCalls = 0;
  const ask = createAskGemini(base({
    requestGemini: async () => { const error = new Error("invalid Gemini key"); error.status = 401; throw error; },
    requestOpenRouter: async () => { openRouterCalls++; return "OpenRouter answer"; }
  }));
  assert.equal(await ask([]), "OpenRouter answer");
  assert.equal(openRouterCalls, 1);
});

test("switches to OpenRouter after one attempt per configured Gemini model", async () => {
  let geminiCalls = 0, openRouterCalls = 0;
  const ask = createAskGemini(base({
    requestGemini: async () => { geminiCalls++; const error = new Error("temporarily unavailable"); error.status = 503; throw error; },
    requestOpenRouter: async () => { openRouterCalls++; return "OpenRouter answer"; }
  }));
  assert.equal(await ask([]), "OpenRouter answer");
  assert.equal(geminiCalls, 2);
  assert.equal(openRouterCalls, 1);
});


test("does not wait through Gemini retry-after when OpenRouter is available", async () => {
  let geminiCalls = 0, openRouterCalls = 0, sleepCalls = 0;
  const ask = createAskGemini(base({
    models: () => ["gemini-primary"],
    requestGemini: async () => {
      geminiCalls++;
      const error = new Error("rate limited");
      error.status = 429;
      error.retryAfter = 30000;
      throw error;
    },
    requestOpenRouter: async () => { openRouterCalls++; return "OpenRouter answer"; },
    sleep: async () => { sleepCalls++; }
  }));
  assert.equal(await ask([]), "OpenRouter answer");
  assert.equal(geminiCalls, 1);
  assert.equal(openRouterCalls, 1);
  assert.equal(sleepCalls, 0);
});

test("returns a safe 503 when OpenRouter fails after a Gemini configuration error", async () => {
  const ask = createAskGemini(base({
    requestGemini: async () => { const error = new Error("invalid key"); error.status = 401; throw error; },
    requestOpenRouter: async () => { throw new Error("provider internal detail"); }
  }));
  await assert.rejects(ask([]), error =>
    error.status === 503 &&
    error.code === "AI_FALLBACK_UNAVAILABLE" &&
    /النموذج الاحتياطي/.test(error.message) &&
    error.originalError === "provider internal detail"
  );
});

test("does not retry or hide a caller cancellation", async () => {
  const controller = new AbortController();
  controller.abort();
  const ask = createAskGemini(base({
    getGeminiApiKey: () => false,
    requestOpenRouter: async () => assert.fail("OpenRouter must not be called")
  }));
  await assert.rejects(ask([], controller.signal), error => error.name === "AbortError");
});

test("rejects empty provider responses and falls back safely", async () => {
  const ask = createAskGemini(base({
    requestGemini: async () => "",
    isTemporaryGeminiError: () => false,
    requestOpenRouter: async () => "OpenRouter answer"
  }));
  assert.equal(await ask([]), "OpenRouter answer");
});

test("uses a freshly resolved date-aware system instruction for Gemini and OpenRouter", async () => {
  let resolved = 0;
  const ask = createAskGemini(base({
    systemInstruction: "stale",
    getSystemInstruction: () => {
      resolved++;
      return "التاريخ الحالي المعتمد: 2026-12-21";
    },
    requestGemini: async (model, contents, signal, instruction) => {
      assert.equal(instruction, "التاريخ الحالي المعتمد: 2026-12-21");
      return "Gemini answer";
    }
  }));
  assert.equal(await ask([]), "Gemini answer");
  assert.equal(resolved, 1);

  const fallback = createAskGemini(base({
    getSystemInstruction: () => "التاريخ الحالي المعتمد: 2026-12-21",
    requestGemini: async () => { const error = new Error("invalid key"); error.status = 401; throw error; },
    requestOpenRouter: async (contents, signal, instruction) => {
      assert.equal(instruction, "التاريخ الحالي المعتمد: 2026-12-21");
      return "OpenRouter answer";
    }
  }));
  assert.equal(await fallback([]), "OpenRouter answer");
});

test("uses Groq after a non-temporary Gemini error", async () => {
  let groqCalls = 0;
  const ask = createAskGemini(base({
    hasGroq: () => true,
    hasOpenRouter: () => false,
    requestGemini: async () => { const error = new Error("Gemini unavailable"); error.status = 401; throw error; },
    requestGroq: async (contents, signal, instruction) => {
      groqCalls++;
      assert.equal(instruction, "system");
      return "Groq answer";
    },
    requestOpenRouter: async () => assert.fail("OpenRouter must not be called")
  }));
  assert.equal(await ask([{ role: "user", parts: [{ text: "hello" }] }]), "Groq answer");
  assert.equal(groqCalls, 1);
});

test("uses OpenRouter when Groq fails", async () => {
  let groqCalls = 0, openRouterCalls = 0;
  const ask = createAskGemini(base({
    hasGroq: () => true,
    requestGemini: async () => { const error = new Error("Gemini unavailable"); error.status = 401; throw error; },
    requestGroq: async () => { groqCalls++; throw new Error("Groq unavailable"); },
    requestOpenRouter: async () => { openRouterCalls++; return "OpenRouter answer"; }
  }));
  assert.equal(await ask([]), "OpenRouter answer");
  assert.equal(groqCalls, 1);
  assert.equal(openRouterCalls, 1);
});

test("does not send image contents to Groq", async () => {
  let groqCalls = 0, openRouterCalls = 0;
  const ask = createAskGemini(base({
    hasGroq: () => true,
    requestGemini: async () => { const error = new Error("Gemini unavailable"); error.status = 401; throw error; },
    requestGroq: async () => { groqCalls++; return "Groq answer"; },
    requestOpenRouter: async () => { openRouterCalls++; return "OpenRouter answer"; }
  }));
  const imageContents = [{ role: "user", parts: [
    { text: "Describe this image" },
    { inlineData: { mimeType: "image/png", data: "ZmFrZQ==" } }
  ] }];
  assert.equal(await ask(imageContents), "OpenRouter answer");
  assert.equal(groqCalls, 0);
  assert.equal(openRouterCalls, 1);
});

test("uses Groq when Gemini has no configured API key", async () => {
  let groqCalls = 0;
  const ask = createAskGemini(base({
    getGeminiApiKey: () => false,
    hasGroq: () => true,
    hasOpenRouter: () => false,
    requestGemini: async () => assert.fail("Gemini must not be called"),
    requestGroq: async () => { groqCalls++; return "Groq answer"; },
    requestOpenRouter: async () => assert.fail("OpenRouter must not be called")
  }));
  assert.equal(await ask([]), "Groq answer");
  assert.equal(groqCalls, 1);
});



test("retries Gemini on the next request after a previous request used Groq", async () => {
  let geminiCalls = 0;
  let groqCalls = 0;
  const ask = createAskGemini(base({
    hasGroq: () => true,
    hasOpenRouter: () => false,
    models: () => ["gemini-primary"],
    requestGemini: async () => {
      geminiCalls++;
      if (geminiCalls === 1) {
        const error = new Error("temporary Gemini outage");
        error.status = 503;
        throw error;
      }
      return "Recovered Gemini answer";
    },
    requestGroq: async () => {
      groqCalls++;
      return "Groq backup answer";
    },
    requestOpenRouter: async () => assert.fail("OpenRouter must not be called")
  }));

  const contents = [{ role: "user", parts: [{ text: "hello" }] }];
  assert.equal(await ask(contents), "Groq backup answer");
  assert.equal(geminiCalls, 1);
  assert.equal(groqCalls, 1);

  assert.equal(await ask(contents), "Recovered Gemini answer");
  assert.equal(geminiCalls, 2);
  assert.equal(groqCalls, 1);
});


test("continues from a Groq provider timeout to OpenRouter", async () => {
  let groqCalls = 0;
  let openRouterCalls = 0;
  const ask = createAskGemini(base({
    hasGroq: () => true,
    requestGemini: async () => {
      const error = new Error("Gemini unavailable");
      error.status = 401;
      throw error;
    },
    requestGroq: async () => {
      groqCalls++;
      const error = new Error("Groq timed out");
      error.name = "TimeoutError";
      error.status = 504;
      error.code = "GROQ_TIMEOUT";
      throw error;
    },
    requestOpenRouter: async () => {
      openRouterCalls++;
      return "OpenRouter answer";
    }
  }));

  assert.equal(await ask([{ role: "user", parts: [{ text: "hello" }] }]), "OpenRouter answer");
  assert.equal(groqCalls, 1);
  assert.equal(openRouterCalls, 1);
});

test("does not treat provider timeout as caller cancellation", async () => {
  let openRouterCalls = 0;
  const ask = createAskGemini(base({
    requestGemini: async () => {
      const error = new Error("Gemini timed out");
      error.name = "TimeoutError";
      error.status = 504;
      throw error;
    },
    requestOpenRouter: async () => {
      openRouterCalls++;
      return "OpenRouter answer";
    }
  }));

  assert.equal(await ask([]), "OpenRouter answer");
  assert.equal(openRouterCalls, 1);
});


test("passes request-scoped usage observer and identifiers to Gemini attempts and fallbacks", async () => {
  const records = [];
  const calls = [];
  const requestId = "request-scoped-metering";
  const ask = createAskGemini(base({
    hasGroq: () => true,
    hasOpenRouter: () => false,
    models: () => ["gemini-primary", "gemini-fallback"],
    requestGemini: async (model, contents, signal, instruction, options) => {
      calls.push({ model, options });
      const error = new Error("temporary Gemini outage");
      error.status = 503;
      throw error;
    },
    requestGroq: async (contents, signal, instruction, fetchImpl, timeoutMs, options) => {
      calls.push({ model: "groq", options });
      options.onUsage({ provider: "groq" });
      return "Groq answer";
    }
  }));
  const observer = record => records.push(record);
  assert.equal(await ask([], undefined, { onUsage: observer, requestId }), "Groq answer");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 3);
  assert.equal(calls[0].options.requestId, requestId);
  assert.equal(calls[0].options.attempt, 1);
  assert.equal(calls[0].options.isFallback, false);
  assert.equal(calls[1].options.attempt, 1);
  assert.equal(calls[1].options.isFallback, true);
  assert.equal(calls[2].options.requestId, requestId);
  assert.equal(calls[2].options.isFallback, true);
  assert.deepEqual(records, [{ provider: "groq" }]);
});
