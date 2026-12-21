"use strict";

function createAskGemini({
  getGeminiApiKey,
  hasOpenRouter,
  models,
  systemInstruction,
  requestGemini,
  requestOpenRouter,
  isTemporaryGeminiError,
  sleep,
  logger = console
}) {
  return async function askGemini(contents, signal) {
    if (!getGeminiApiKey()) {
      if (hasOpenRouter()) {
        logger.warn("Gemini API key is not configured; using configured OpenRouter fallback.");
        try {
          return await requestOpenRouter(contents, signal, systemInstruction);
        } catch (fallbackError) {
          if (signal?.aborted || fallbackError.name === "AbortError") throw fallbackError;
          logger.error("OpenRouter fallback failed while Gemini is unconfigured:", fallbackError.message);
          const error = new Error("تعذر الاتصال بالنموذج الأساسي أو الاحتياطي حالياً. يرجى المحاولة مرة أخرى.");
          error.status = 503;
          error.originalError = fallbackError.message;
          throw error;
        }
      }
      const error = new Error("مفتاح Gemini غير مضبوط على الخادم.");
      error.status = 500;
      throw error;
    }

    const selectedModels = models().filter((model, index, array) => model && array.indexOf(model) === index);
    let lastError = null;

    for (let modelIndex = 0; modelIndex < selectedModels.length; modelIndex++) {
      if (signal?.aborted) throw new DOMException("تم إيقاف الطلب", "AbortError");
      const model = selectedModels[modelIndex];

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          if (signal?.aborted) throw new DOMException("تم إيقاف الطلب", "AbortError");
          logger.log(`Gemini request: ${model}, attempt ${attempt + 1}/3`);
          const answer = await requestGemini(model, contents, signal);
          logger.log(`Gemini response received from ${model}`);
          return answer;
        } catch (error) {
          if (signal?.aborted || error.name === "AbortError") throw error;
          lastError = error;
          logger.error(`Gemini error (${model}, attempt ${attempt + 1}):`, error.message);
          if (!isTemporaryGeminiError(error)) {
            if (hasOpenRouter()) {
              logger.warn("Gemini failed; switching to configured OpenRouter fallback.");
              return await requestOpenRouter(contents, signal, systemInstruction);
            }
            throw error;
          }
          if (attempt < 2) {
            const waitTime = error.retryAfter || 1500 * Math.pow(2, attempt);
            logger.log(`Retrying after ${waitTime}ms`);
            await sleep(waitTime, signal);
          }
        }
      }
      if (modelIndex < selectedModels.length - 1) {
        logger.log(`Switching to fallback model: ${selectedModels[modelIndex + 1]}`);
      }
    }

    if (hasOpenRouter()) {
      try {
        logger.warn("Gemini models exhausted; trying configured OpenRouter fallback.");
        return await requestOpenRouter(contents, signal, systemInstruction);
      } catch (fallbackError) {
        if (signal?.aborted || fallbackError.name === "AbortError") throw fallbackError;
        logger.error("OpenRouter fallback failed:", fallbackError.message);
        lastError = fallbackError;
      }
    }

    const finalError = new Error("الخدمة مزدحمة حالياً. تعذّر الحصول على إجابة بعد عدة محاولات، يرجى المحاولة مرة أخرى.");
    finalError.status = 503;
    finalError.originalError = lastError?.message;
    throw finalError;
  };
}

module.exports = { createAskGemini };
