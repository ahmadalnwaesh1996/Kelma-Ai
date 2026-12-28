import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkerWatchdog } from './worker-watchdog.mjs';

function harness() {
  let callback;
  let cleared = false;
  let terminated = 0;
  let timedOut = 0;
  const timerId = { timer: true };
  const worker = { terminate() { terminated += 1; } };
  const watchdog = createWorkerWatchdog(worker, {
    timeoutMs: 10000,
    onTimeout() { timedOut += 1; },
    setTimer(fn, delay) {
      assert.equal(delay, 10000);
      callback = fn;
      return timerId;
    },
    clearTimer(id) {
      assert.equal(id, timerId);
      cleared = true;
    }
  });
  return {
    watchdog,
    fire() { callback(); },
    counts: () => ({ cleared, terminated, timedOut })
  };
}

test('watchdog terminates the fixed Worker and reports timeout exactly once', () => {
  const h = harness();
  h.fire();
  assert.equal(h.watchdog.finished, true);
  assert.deepEqual(h.counts(), { cleared: false, terminated: 1, timedOut: 1 });
  h.fire();
  assert.deepEqual(h.counts(), { cleared: false, terminated: 1, timedOut: 1 });
});

test('successful completion clears the watchdog without terminating the Worker', () => {
  const h = harness();
  assert.equal(h.watchdog.finish(), true);
  assert.equal(h.watchdog.finished, true);
  assert.deepEqual(h.counts(), { cleared: true, terminated: 0, timedOut: 0 });
  h.fire();
  assert.deepEqual(h.counts(), { cleared: true, terminated: 0, timedOut: 0 });
});

test('late completion cannot clear or change an already-fired timeout', () => {
  const h = harness();
  h.fire();
  assert.equal(h.watchdog.finish(), false);
  assert.deepEqual(h.counts(), { cleared: false, terminated: 1, timedOut: 1 });
});

test('rejects invalid watchdog configuration', () => {
  assert.throws(() => createWorkerWatchdog({}, {
    timeoutMs: 10000, onTimeout() {}
  }), /terminate/);
  assert.throws(() => createWorkerWatchdog({ terminate() {} }, {
    timeoutMs: 0, onTimeout() {}
  }), /timeoutMs/);
  assert.throws(() => createWorkerWatchdog({ terminate() {} }, {
    timeoutMs: 10000, onTimeout: null
  }), /onTimeout/);
});
