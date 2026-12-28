"use strict";

const { parseApiKeys, createApiKeyRotator } = require("./api-key-rotation");
const { createProviderUsageRecord } = require("./provider-usage-record");
const { emitProviderUsage } = require("./provider-usage-observer");
const { createSearchUsageRecord, emitSearchUsage } = require("./search-usage-record");

function reportProviderUsage(options, provider, model, usage, status, durationMs, attempt) {
  if (typeof options?.onUsage !== "function") return;
  try {
    const record = createProviderUsageRecord({
      provider,
      model,
      usage: usage && typeof usage === "object" ? usage : {},
      requestId: options.requestId,
      attempt: Number.isSafeInteger(attempt) && attempt > 0 ? attempt : 1,
      isFallback: options.isFallback === true,
      status,
      durationMs
    });
    emitProviderUsage(options.onUsage, record);
  } catch {
    // Optional metering must never affect provider requests.
  }
}

function reportSearchUsage(options, status, data, durationMs, resultCount, attempt) {
  if (typeof options?.onUsage !== "function") return;
  try {
    emitSearchUsage(options.onUsage, createSearchUsageRecord({
      provider: "exa", requestId: options.requestId, attempt, status,
      costUsd: data?.costDollars?.total, durationMs, resultCount
    }));
  } catch { /* Optional search telemetry must never affect provider requests. */ }
}

const exaKeys = createApiKeyRotator();
const openRouterKeys = createApiKeyRotator();
const groqKeys = createApiKeyRotator();

function createHttpError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function createProviderTimeoutError(provider) {
  const error = createHttpError(`${provider} request timed out.`, 504);
  error.name = "TimeoutError";
  error.code = `${String(provider).toUpperCase()}_TIMEOUT`;
  return error;
}

async function searchExa(query, limit = 5, signal, options = {}, fetchImpl = fetch) {
  const keys = parseApiKeys(process.env.EXA_API_KEYS, process.env.EXA_API_KEY);
  if (!keys.length) return [];
  let providerAttempt = 0;
  return exaKeys.run(keys, async apiKey => {
    providerAttempt += 1;
    const attemptStartedAt = Date.now();
    let response;
    let data = {};
    try {
      response = await fetchImpl("https://api.exa.ai/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
        signal,
        body: JSON.stringify({
          query,
          type: "auto",
          numResults: Math.max(1, Math.min(Number(limit) || 5, 10)),
          contents: { text: { maxCharacters: 12000 }, highlights: { numSentences: 5 } },
          ...(options.startDate ? { startPublishedDate: options.startDate } : {}),
          ...(options.endDate ? { endPublishedDate: options.endDate } : {})
        })
      });
      data = await response.json().catch(() => ({}));
      if (!response.ok) {
        reportSearchUsage(options, "failed", data, Date.now() - attemptStartedAt, null, providerAttempt);
        throw createHttpError(String(data.error?.message || data.message || "Exa search request failed").slice(0, 300), response.status);
      }
      const results = Array.isArray(data.results) ? data.results : [];
      reportSearchUsage(options, "success", data, Date.now() - attemptStartedAt, results.length, providerAttempt);
      return results.map(item => {
        const text = String(item.text || "").trim();
        const highlights = Array.isArray(item.highlights) ? item.highlights.join("\\n") : "";
        return {
          title: item.title || "",
          url: item.url || "",
          description: highlights || text,
          snippet: highlights || text,
          markdown: text || highlights,
          metadata: {
            title: item.title || "",
            sourceURL: item.url || "",
            ...(item.publishedDate ? { publishedTime: item.publishedDate } : {}),
            ...(item.author ? { author: item.author } : {}),
            provider: "exa"
          },
          provider: "exa",
          score: item.score
        };
      }).filter(item => item.url);
    } catch (error) {
      if (!response) reportSearchUsage(options, "failed", data, Date.now() - attemptStartedAt, null, providerAttempt);
      throw error;
    }
  });
}

async function requestOpenRouter(contents, signal, systemInstruction = "", fetchImpl = fetch, timeoutMs = 60000, usageOptions = {}) {
  const keys = parseApiKeys(process.env.OPENROUTER_API_KEYS, process.env.OPENROUTER_API_KEY);
  if (!keys.length) throw createHttpError("OpenRouter is not configured.", 503);

  const messages = [];
  if (systemInstruction) messages.push({ role: "system", content: systemInstruction });
  for (const entry of Array.isArray(contents) ? contents : []) {
    const role = entry.role === "model" ? "assistant" : "user";
    const parts = Array.isArray(entry.parts) ? entry.parts : [];
    const textParts = parts.filter(part => typeof part.text === "string").map(part => part.text);
    const mediaParts = parts.filter(part => part.inlineData?.data && part.inlineData?.mimeType)
      .map(part => ({
        type: "image_url",
        image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` }
      }));
    const content = mediaParts.length
      ? [...(textParts.length ? [{ type: "text", text: textParts.join("\n") }] : []), ...mediaParts]
      : textParts.join("\n");
    if (content && (typeof content !== "string" || content.trim())) messages.push({ role, content });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", abortFromCaller, { once: true });
  try {
    return await openRouterKeys.run(keys, async apiKey => {
    let providerAttempt = 0;
    const sendRequest = async maxTokens => {
      providerAttempt++;
      const attemptStartedAt = Date.now();
      let response;
      let data = {};
      try {
        response = await fetchImpl("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": "https://kelma-ai.pages.dev",
          "X-Title": "Kelma AI"
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: process.env.OPENROUTER_MODEL || "openrouter/free",
          messages,
          max_tokens: maxTokens,
          temperature: 0.7
        })
      });
        data = await response.json().catch(() => ({}));
        if (!response.ok) {
          reportProviderUsage(usageOptions, "openrouter", data.model || process.env.OPENROUTER_MODEL || "openrouter/free", data.usage || {}, "failed", Date.now() - attemptStartedAt, providerAttempt);
          throw createHttpError(String(data.error?.message || "OpenRouter request failed").slice(0, 300), response.status);
        }
        reportProviderUsage(usageOptions, "openrouter", data.model || process.env.OPENROUTER_MODEL || "openrouter/free", data.usage || {}, "success", Date.now() - attemptStartedAt, providerAttempt);
        return data;
      } catch (error) {
        if (!response) reportProviderUsage(usageOptions, "openrouter", process.env.OPENROUTER_MODEL || "openrouter/free", {}, "failed", Date.now() - attemptStartedAt, providerAttempt);
        throw error;
      }
    };

    let data = await sendRequest(2048);
    let choice = Array.isArray(data.choices) ? data.choices[0] : null;
    let message = choice?.message || {};
    let rawContent = message.content ?? choice?.text ?? data.output_text ?? "";
    let answer = Array.isArray(rawContent)
      ? rawContent.map(part => typeof part === "string" ? part : (part?.text || "")).join("\n").trim()
      : String(rawContent || "").trim();

    // Some free reasoning models can exhaust the initial token budget before
    // producing visible content. Retry this rare case once with a larger budget.
    if (!answer && choice?.finish_reason === "length") {
      console.warn("OpenRouter exhausted its initial output budget; retrying once.", {
        responseId: data.id || null,
        model: data.model || process.env.OPENROUTER_MODEL || "openrouter/free"
      });
      data = await sendRequest(4096);
      choice = Array.isArray(data.choices) ? data.choices[0] : null;
      message = choice?.message || {};
      rawContent = message.content ?? choice?.text ?? data.output_text ?? "";
      answer = Array.isArray(rawContent)
        ? rawContent.map(part => typeof part === "string" ? part : (part?.text || "")).join("\n").trim()
        : String(rawContent || "").trim();
    }

    if (!answer) {
      // Keep diagnostics useful without logging prompts, responses, or credentials.
      console.warn("OpenRouter returned no text:", {
        responseId: data.id || null,
        model: data.model || process.env.OPENROUTER_MODEL || "openrouter/free",
        choiceCount: Array.isArray(data.choices) ? data.choices.length : 0,
        finishReason: choice?.finish_reason || null,
        messageKeys: Object.keys(message).slice(0, 12),
        hasRefusal: Boolean(message.refusal),
        hasOutputText: Boolean(data.output_text)
      });
      if (typeof message.refusal === "string" && message.refusal.trim()) return message.refusal.trim();
      throw createHttpError("OpenRouter returned an empty response.", 502);
    }
    return answer;
    });
  } catch (error) {
    if (timedOut && !signal?.aborted) throw createProviderTimeoutError("OpenRouter");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}


async function requestGroq(contents, signal, systemInstruction = "", fetchImpl = fetch, timeoutMs = 15000, usageOptions = {}) {
  const keys = parseApiKeys(process.env.GROQ_API_KEYS, process.env.GROQ_API_KEY);
  if (!keys.length) throw createHttpError("Groq is not configured.", 503);

  const messages = [];
  if (systemInstruction) messages.push({ role: "system", content: systemInstruction });
  for (const entry of Array.isArray(contents) ? contents : []) {
    const role = entry.role === "model" ? "assistant" : "user";
    const parts = Array.isArray(entry.parts) ? entry.parts : [];
    const text = parts.filter(part => typeof part.text === "string").map(part => part.text).join("\n").trim();
    if (text) messages.push({ role, content: text });
  }
  if (!messages.length) throw createHttpError("Groq received no text to process.", 400);

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", abortFromCaller, { once: true });

  try {
    return await groqKeys.run(keys, async apiKey => {
      const attemptStartedAt = Date.now();
      let response;
      let data = {};
      try {
        response = await fetchImpl("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + apiKey
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
          messages,
          max_completion_tokens: 2048,
          reasoning_effort: "low",
          temperature: 0.7,
          stream: false
        })
        });
        data = await response.json().catch(() => ({}));
        if (!response.ok) {
          reportProviderUsage(usageOptions, "groq", data.model || process.env.GROQ_MODEL || "openai/gpt-oss-20b", data.usage || {}, "failed", Date.now() - attemptStartedAt, 1);
          throw createHttpError(String(data.error?.message || "Groq request failed").slice(0, 300), response.status);
        }
        reportProviderUsage(usageOptions, "groq", data.model || process.env.GROQ_MODEL || "openai/gpt-oss-20b", data.usage || {}, "success", Date.now() - attemptStartedAt, 1);
        const answer = String(data.choices?.[0]?.message?.content || "").trim();
        if (!answer) throw createHttpError("Groq returned an empty response.", 502);
        return answer;
      } catch (error) {
        if (!response) reportProviderUsage(usageOptions, "groq", process.env.GROQ_MODEL || "openai/gpt-oss-20b", {}, "failed", Date.now() - attemptStartedAt, 1);
        throw error;
      }
    });
  } catch (error) {
    if (timedOut && !signal?.aborted) throw createProviderTimeoutError("Groq");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

module.exports = { searchExa, requestOpenRouter, requestGroq };
