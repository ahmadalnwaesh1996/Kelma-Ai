"use strict";

function createAskGemini({
  getGeminiApiKey,
  hasGroq,
  hasOpenRouter,
  models,
  systemInstruction,
  getSystemInstruction,
  requestGemini,
  requestGroq,
  requestOpenRouter,
  onProviderUsage,
  requestId,
  isTemporaryGeminiError,
  sleep,
  logger = console
}) {
  return async function askGemini(contents, signal, usageOptions = {}) {
    const currentSystemInstruction = typeof getSystemInstruction === "function"
      ? getSystemInstruction()
      : systemInstruction;

    const useOpenRouter = async context => {
      if (signal?.aborted) throw new DOMException("تم إيقاف الطلب", "AbortError");
      try {
        logger.warn(context);
        const answer = await requestOpenRouter(contents, signal, currentSystemInstruction, undefined, undefined, { onUsage: usageOptions.onUsage || onProviderUsage, requestId: usageOptions.requestId || requestId, isFallback: true });
        if (typeof answer !== "string" || !answer.trim()) throw new Error("OpenRouter returned an empty response.");
        return answer;
      } catch (fallbackError) {
        if (signal?.aborted || fallbackError.name === "AbortError") throw fallbackError;
        logger.error("OpenRouter fallback failed:", fallbackError.message);
        const error = new Error("تعذر الاتصال بالنموذج الاحتياطي حالياً. يرجى المحاولة مرة أخرى.");
        error.status = 503;
        error.code = "AI_FALLBACK_UNAVAILABLE";
        error.originalError = fallbackError.message;
        throw error;
      }
    };

    const useGroq = async context => {
      if (signal?.aborted) throw new DOMException("تم إيقاف الطلب", "AbortError");
      try {
        logger.warn(context);
        const answer = await requestGroq(contents, signal, currentSystemInstruction, undefined, undefined, { onUsage: usageOptions.onUsage || onProviderUsage, requestId: usageOptions.requestId || requestId, isFallback: true });
        if (typeof answer !== "string" || !answer.trim()) throw new Error("Groq returned an empty response.");
        logger.log("Groq backup response received.");
        return answer;
      } catch (groqError) {
        if (signal?.aborted || groqError.name === "AbortError") throw groqError;
        logger.error("Groq fallback failed:", groqError.message);
        if (hasOpenRouter()) return useOpenRouter("Groq failed; switching to configured OpenRouter fallback.");
        const error = new Error("تعذر الاتصال بمزوّد Groq الاحتياطي حالياً. يرجى المحاولة مرة أخرى.");
        error.status = 503;
        error.code = "AI_GROQ_FALLBACK_UNAVAILABLE";
        error.originalError = groqError.message;
        throw error;
      }
    };

    // Groq adapter currently accepts text only; preserve image requests for providers that support media.
    const containsImages = (Array.isArray(contents) ? contents : []).some(entry =>
      Array.isArray(entry?.parts) && entry.parts.some(part => Boolean(part?.inlineData?.data))
    );
    const groqAvailable = !containsImages && typeof hasGroq === "function" && hasGroq();
    const openRouterAvailable = hasOpenRouter();
    const hasBackup = groqAvailable || openRouterAvailable;

    if (!getGeminiApiKey()) {
      if (groqAvailable) return useGroq("Gemini API key is not configured; using configured Groq backup.");
      if (openRouterAvailable) return useOpenRouter("Gemini API key is not configured; using configured OpenRouter fallback.");
      const error = new Error("مفتاح Gemini غير مضبوط على الخادم.");
      error.status = 500;
      throw error;
    }

    const selectedModels = models().filter((model, index, array) => model && array.indexOf(model) === index);
    let lastError = null;
    const attemptsPerModel = hasBackup ? 1 : 2;

    for (let modelIndex = 0; modelIndex < selectedModels.length; modelIndex++) {
      if (signal?.aborted) throw new DOMException("تم إيقاف الطلب", "AbortError");
      const model = selectedModels[modelIndex];

      for (let attempt = 0; attempt < attemptsPerModel; attempt++) {
        try {
          if (signal?.aborted) throw new DOMException("تم إيقاف الطلب", "AbortError");
          logger.log(`Gemini request: ${model}, attempt ${attempt + 1}/${attemptsPerModel}`);
          const answer = await requestGemini(model, contents, signal, currentSystemInstruction, { onUsage: usageOptions.onUsage || onProviderUsage, requestId: usageOptions.requestId || requestId, attempt: attempt + 1, isFallback: modelIndex > 0 || attempt > 0 });
          if (typeof answer !== "string" || !answer.trim()) throw new Error("Gemini returned an empty response.");
          logger.log(`Gemini response received from ${model}`);
          return answer;
        } catch (error) {
          if (signal?.aborted || error.name === "AbortError") throw error;
          lastError = error;
          logger.error(`Gemini error (${model}, attempt ${attempt + 1}):`, error.message);
          if (!isTemporaryGeminiError(error)) {
            if (groqAvailable) return useGroq("Gemini failed; switching to configured Groq backup.");
            if (openRouterAvailable) return useOpenRouter("Gemini failed; switching to configured OpenRouter fallback.");
            throw error;
          }
          if (attempt < attemptsPerModel - 1) {
            const requestedWait = Number(error.retryAfter);
            const waitTime = Number.isFinite(requestedWait) && requestedWait > 0
              ? Math.min(requestedWait, 30000)
              : 1000;
            await sleep(waitTime, signal);
          }
        }
      }
      if (modelIndex < selectedModels.length - 1) {
        logger.log(`Switching to fallback model: ${selectedModels[modelIndex + 1]}`);
      }
    }

    if (groqAvailable) return useGroq("Gemini models exhausted; trying configured Groq backup.");
    if (openRouterAvailable) return useOpenRouter("Gemini models exhausted; trying configured OpenRouter fallback.");

    const finalError = new Error("الخدمة مزدحمة حالياً. تعذّر الحصول على إجابة بعد عدة محاولات، يرجى المحاولة مرة أخرى.");
    finalError.status = 503;
    finalError.originalError = lastError?.message;
    throw finalError;
  };
}

module.exports = { createAskGemini };
