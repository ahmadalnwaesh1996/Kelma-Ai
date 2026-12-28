export function createWorkerWatchdog(worker, {
  timeoutMs,
  onTimeout,
  setTimer = setTimeout,
  clearTimer = clearTimeout
}) {
  if (!worker || typeof worker.terminate !== 'function') {
    throw new TypeError('worker must provide terminate()');
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError('timeoutMs must be a positive safe integer');
  }
  if (typeof onTimeout !== 'function') {
    throw new TypeError('onTimeout must be a function');
  }

  let finished = false;
  const timerId = setTimer(() => {
    if (finished) return;
    finished = true;
    worker.terminate();
    onTimeout();
  }, timeoutMs);

  return {
    finish() {
      if (finished) return false;
      finished = true;
      clearTimer(timerId);
      return true;
    },
    get finished() {
      return finished;
    }
  };
}
