"use strict";

function createLinkedAbortController(parentSignal, timeoutMs = 0) {
  const controller = new AbortController();
  const abortFromParent = () => controller.abort(parentSignal?.reason);

  if (parentSignal?.aborted) controller.abort(parentSignal.reason);
  else parentSignal?.addEventListener("abort", abortFromParent, { once: true });

  const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  let cleaned = false;
  return {
    controller,
    cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (timeout) clearTimeout(timeout);
      parentSignal?.removeEventListener("abort", abortFromParent);
    }
  };
}

module.exports = { createLinkedAbortController };
