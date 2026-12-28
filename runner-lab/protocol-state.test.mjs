import test from 'node:test';
import assert from 'node:assert/strict';
import { createBridgeState, acceptReady, acceptPolicyProbe, acceptNavigationProbe, beginRequest, acceptRunnerMessage } from './protocol-state.mjs';

const source = {};
const origin = 'https://runner.example.test';
const nonce = 'n'.repeat(43);
const id = '123e4567-e89b-42d3-a456-426614174000';
const id2 = '123e4567-e89b-42d3-a456-426614174001';
const event = (data, overrides = {}) => ({ source, origin, data, ...overrides });
const ready = () => ({ type: 'READY', protocolVersion: 1, nonce });
const run = (requestId = id) => ({ type: 'RUN', id: requestId, language: 'javascript', source: '1+1' });
const result = (requestId = id) => ({ type: 'RESULT', id: requestId, output: '2' });
function connectedState() {
  const state = createBridgeState({ expectedSource: source, expectedOrigin: origin, nonce });
  assert.equal(acceptReady(state, event(ready())), true);
  return state;
}

test('requires a valid non-opaque origin, source reference, and nonce at construction', () => {
  assert.throws(() => createBridgeState({ expectedSource: null, expectedOrigin: origin, nonce }));
  assert.throws(() => createBridgeState({ expectedSource: source, expectedOrigin: 'null', nonce }));
  assert.throws(() => createBridgeState({ expectedSource: source, expectedOrigin: origin, nonce: 'bad' }));
});

test('accepts READY only from the exact frame and origin with matching nonce', () => {
  const state = createBridgeState({ expectedSource: source, expectedOrigin: origin, nonce });
  assert.equal(acceptReady(state, event(ready(), { source: {} })), false);
  assert.equal(acceptReady(state, event(ready(), { origin: 'https://evil.example' })), false);
  assert.equal(acceptReady(state, event({ ...ready(), nonce: 'x'.repeat(43) })), false);
  assert.equal(state.phase, 'waiting');
  assert.equal(acceptReady(state, event(ready())), true);
  assert.equal(state.phase, 'ready');
  assert.equal(acceptReady(state, event(ready())), false, 'duplicate READY is rejected');
});

test('rejects malformed READY envelopes and messages after the handshake phase', () => {
  const state = createBridgeState({ expectedSource: source, expectedOrigin: origin, nonce });
  assert.equal(acceptReady(state, event({ ...ready(), extra: true })), false);
  assert.equal(acceptReady(state, event({ ...ready(), protocolVersion: 2 })), false);
});

test('a recreated frame session rejects messages from the previous frame and nonce', () => {
  const oldSource = {};
  const oldNonce = 'o'.repeat(43);
  const newSource = {};
  const newNonce = 'z'.repeat(43);
  const oldState = createBridgeState({
    expectedSource: oldSource,
    expectedOrigin: origin,
    nonce: oldNonce
  });
  assert.equal(acceptReady(oldState, {
    source: oldSource,
    origin,
    data: { type: 'READY', protocolVersion: 1, nonce: oldNonce }
  }), true);

  // Model a fresh iframe Window reference and a newly generated nonce.
  const newState = createBridgeState({
    expectedSource: newSource,
    expectedOrigin: origin,
    nonce: newNonce
  });

  assert.equal(acceptReady(newState, {
    source: oldSource,
    origin,
    data: { type: 'READY', protocolVersion: 1, nonce: oldNonce }
  }), false, 'old frame reference and nonce are rejected');
  assert.equal(acceptReady(newState, {
    source: newSource,
    origin,
    data: { type: 'READY', protocolVersion: 1, nonce: oldNonce }
  }), false, 'old nonce is rejected even from the new frame');
  assert.equal(newState.phase, 'waiting');

  assert.equal(acceptReady(newState, {
    source: newSource,
    origin,
    data: { type: 'READY', protocolVersion: 1, nonce: newNonce }
  }), true, 'only the new frame and new nonce establish the session');
  assert.equal(newState.phase, 'ready');
});

test('allows one active request and rejects concurrent requests', () => {
  const state = connectedState();
  assert.equal(beginRequest(state, run()), true);
  assert.equal(state.phase, 'running');
  assert.equal(beginRequest(state, run(id2)), false);
  assert.equal(state.activeRequestId, id);
});

test('rejects replay of a completed request identifier', () => {
  const state = connectedState();
  assert.equal(beginRequest(state, run()), true);
  assert.equal(acceptRunnerMessage(state, event(result())), true);
  assert.equal(state.phase, 'completed');
  assert.equal(beginRequest(state, run()), false);
});

test('rejects stale request IDs, wrong sources, and wrong origins without changing state', () => {
  const state = connectedState();
  assert.equal(beginRequest(state, run()), true);
  assert.equal(acceptRunnerMessage(state, event(result(id2))), false);
  assert.equal(acceptRunnerMessage(state, event(result(), { source: {} })), false);
  assert.equal(acceptRunnerMessage(state, event(result(), { origin: 'https://evil.example' })), false);
  assert.equal(state.phase, 'running');
  assert.equal(state.activeRequestId, id);
});

test('accepts a matching RESULT once and rejects late duplicate results', () => {
  const state = connectedState();
  assert.equal(beginRequest(state, run()), true);
  assert.equal(acceptRunnerMessage(state, event(result())), true);
  assert.equal(state.phase, 'completed');
  assert.equal(acceptRunnerMessage(state, event(result())), false);
});

test('maps ERROR and LIMIT outcomes to terminal states', () => {
  const failed = connectedState();
  assert.equal(beginRequest(failed, run()), true);
  assert.equal(acceptRunnerMessage(failed, event({ type: 'ERROR', id, message: 'failed' })), true);
  assert.equal(failed.phase, 'failed');

  const limited = connectedState();
  assert.equal(beginRequest(limited, run()), true);
  assert.equal(acceptRunnerMessage(limited, event({ type: 'LIMIT', id, reason: 'timeout' })), true);
  assert.equal(limited.phase, 'limited');

  const cancelled = connectedState();
  assert.equal(beginRequest(cancelled, run()), true);
  assert.equal(acceptRunnerMessage(cancelled, event({ type: 'LIMIT', id, reason: 'cancelled' })), true);
  assert.equal(cancelled.phase, 'cancelled');
});

test('timeout and cancellation are terminal and reject every late completion', () => {
  for (const reason of ['timeout', 'cancelled']) {
    const state = connectedState();
    assert.equal(beginRequest(state, run()), true);
    assert.equal(acceptRunnerMessage(state, event({ type: 'LIMIT', id, reason })), true);
    assert.equal(state.phase, reason === 'cancelled' ? 'cancelled' : 'limited');
    assert.equal(state.activeRequestId, null);

    assert.equal(acceptRunnerMessage(state, event(result())), false, 'late RESULT is rejected');
    assert.equal(acceptRunnerMessage(state, event({ type: 'ERROR', id, message: 'late error' })), false, 'late ERROR is rejected');
    assert.equal(acceptRunnerMessage(state, event({ type: 'LIMIT', id, reason: 'runtime-failure' })), false, 'second terminal message is rejected');
    assert.equal(beginRequest(state, run(id2)), false, 'terminal bridge cannot start another request');
  }
});

test('rejects unexpected runner message types and extra fields', () => {
  const state = connectedState();
  assert.equal(beginRequest(state, run()), true);
  assert.equal(acceptRunnerMessage(state, event({ type: 'READY', protocolVersion: 1, nonce })), false);
  assert.equal(acceptRunnerMessage(state, event({ ...result(), extra: 'nope' })), false);
  assert.equal(state.phase, 'running');
});

test('accepts fixed Worker policy probe only from the connected frame, origin, and nonce', () => {
  const state = connectedState();
  const probe = {
    type: 'POLICY_PROBE_RESULT',
    nonce,
    checks: [
      { name: 'fetch', result: 'CSP_BLOCKED', directive: 'connect-src' },
      { name: 'xhr', result: 'CSP_BLOCKED', directive: 'connect-src' },
      { name: 'websocket', result: 'CSP_BLOCKED', directive: 'connect-src' },
      { name: 'eventsource', result: 'CSP_BLOCKED', directive: 'connect-src' },
      { name: 'remote-module-import', result: 'NETWORK_OR_OTHER_FAILURE', directive: '' }
    ]
  };
  assert.equal(acceptPolicyProbe(state, event({ ...probe, checks: probe.checks.slice(0, 2) })), false, 'partial reports are rejected');
  assert.equal(acceptPolicyProbe(state, event(probe, { source: {} })), false);
  assert.equal(acceptPolicyProbe(state, event(probe, { origin: 'https://evil.example' })), false);
  assert.equal(acceptPolicyProbe(state, event({ ...probe, nonce: 'x'.repeat(43) })), false);
  assert.equal(acceptPolicyProbe(state, event({ ...probe, extra: true })), false);
  assert.equal(acceptPolicyProbe(state, event(probe)), true);
  assert.equal(state.policyProbeReceived, true);
  assert.equal(acceptPolicyProbe(state, event(probe)), false, 'duplicate probe is rejected');
});

test('accepts PROBE_ERROR once and rejects duplicate errors', () => {
  const state = connectedState();
  const error = { type: 'PROBE_ERROR', nonce, message: 'Worker probe failed' };

  assert.equal(acceptPolicyProbe(state, event({ ...error, nonce: 'x'.repeat(43) })), false);
  assert.equal(state.policyProbeReceived, false);
  assert.equal(acceptPolicyProbe(state, event(error)), true);
  assert.equal(state.policyProbeReceived, true);
  assert.equal(acceptPolicyProbe(state, event(error)), false, 'duplicate probe error is rejected');
});

test('accepts browser-reported fallback and element directives without weakening source checks', () => {
  const state = connectedState();
  const probe = {
    type: 'POLICY_PROBE_RESULT',
    nonce,
    checks: [
      { name: 'fetch', result: 'CSP_BLOCKED', directive: 'default-src' },
      { name: 'xhr', result: 'CSP_BLOCKED', directive: 'default-src' },
      { name: 'websocket', result: 'CSP_BLOCKED', directive: 'default-src' },
      { name: 'eventsource', result: 'CSP_BLOCKED', directive: 'default-src' },
      { name: 'remote-module-import', result: 'CSP_BLOCKED', directive: 'script-src-elem' }
    ]
  };
  assert.equal(acceptPolicyProbe(state, event(probe)), true);
  assert.equal(acceptPolicyProbe(state, event(probe, { source: {} })), false);
  assert.equal(acceptPolicyProbe(state, event(probe, { origin: 'https://evil.example' })), false);
});

test('rejects malformed Worker probe results and probe messages before READY', () => {
  const state = createBridgeState({ expectedSource: source, expectedOrigin: origin, nonce });
  const probe = {
    type: 'POLICY_PROBE_RESULT',
    nonce,
    checks: [
      { name: 'fetch', result: 'BLOCKED' },
      { name: 'remote-module-import', result: 'BLOCKED' }
    ]
  };
  assert.equal(acceptPolicyProbe(state, event(probe)), false);
  assert.equal(acceptReady(state, event(ready())), true);
  assert.equal(acceptPolicyProbe(state, event({ ...probe, checks: [{ name: 'fetch', result: 'CSP_BLOCKED', directive: 'connect-src' }] })), false);
});

test('rejects Worker probe checks with mismatched directive attribution', () => {
  const state = connectedState();
  const malformed = {
    type: 'POLICY_PROBE_RESULT',
    nonce,
    checks: [
      { name: 'fetch', result: 'CSP_BLOCKED', directive: 'script-src' },
      { name: 'remote-module-import', result: 'CSP_BLOCKED', directive: 'connect-src' }
    ]
  };
  assert.equal(acceptPolicyProbe(state, event(malformed)), false);
});

test('enforces exact UTF-8 byte limits for RUN source', () => {
  const valid = { ...run(), source: 'a'.repeat(65536) };
  const invalid = { ...run(), source: 'a'.repeat(65537) };
  assert.equal(beginRequest(connectedState(), valid), true);
  assert.equal(beginRequest(connectedState(), invalid), false);
});

test('enforces exact UTF-8 byte limits for RESULT output', () => {
  const validState = connectedState();
  assert.equal(beginRequest(validState, run()), true);
  assert.equal(acceptRunnerMessage(validState, event({ ...result(), output: 'a'.repeat(65536) })), true);

  const invalidState = connectedState();
  assert.equal(beginRequest(invalidState, run()), true);
  assert.equal(acceptRunnerMessage(invalidState, event({ ...result(), output: 'a'.repeat(65537) })), false);
});

test('enforces exact UTF-8 byte limits for ERROR messages', () => {
  const validState = connectedState();
  assert.equal(beginRequest(validState, run()), true);
  assert.equal(acceptRunnerMessage(validState, event({ type: 'ERROR', id, message: 'a'.repeat(2048) })), true);

  const invalidState = connectedState();
  assert.equal(beginRequest(invalidState, run()), true);
  assert.equal(acceptRunnerMessage(invalidState, event({ type: 'ERROR', id, message: 'a'.repeat(2049) })), false);
});

test('enforces exact UTF-8 byte limits for PROBE_ERROR messages', () => {
  const valid = { type: 'PROBE_ERROR', nonce, message: 'a'.repeat(512) };
  const invalid = { type: 'PROBE_ERROR', nonce, message: 'a'.repeat(513) };
  assert.equal(acceptPolicyProbe(connectedState(), event(valid)), true);
  assert.equal(acceptPolicyProbe(connectedState(), event(invalid)), false);
});

test('measures RUN source limits using UTF-8 bytes, not characters', () => {
  const valid = { ...run(), source: 'é'.repeat(32768) };
  const invalid = { ...run(), source: 'é'.repeat(32769) };
  assert.equal(beginRequest(connectedState(), valid), true);
  assert.equal(beginRequest(connectedState(), invalid), false);
});

test('measures RESULT output limits using UTF-8 bytes, not characters', () => {
  const validState = connectedState();
  assert.equal(beginRequest(validState, run()), true);
  assert.equal(acceptRunnerMessage(validState, event({ ...result(), output: 'é'.repeat(32768) })), true);

  const invalidState = connectedState();
  assert.equal(beginRequest(invalidState, run()), true);
  assert.equal(acceptRunnerMessage(invalidState, event({ ...result(), output: 'é'.repeat(32769) })), false);
});

test('measures ERROR message limits using UTF-8 bytes, not characters', () => {
  const validState = connectedState();
  assert.equal(beginRequest(validState, run()), true);
  assert.equal(acceptRunnerMessage(validState, event({
    type: 'ERROR', id, message: 'é'.repeat(1024)
  })), true);

  const invalidState = connectedState();
  assert.equal(beginRequest(invalidState, run()), true);
  assert.equal(acceptRunnerMessage(invalidState, event({
    type: 'ERROR', id, message: 'a' + 'é'.repeat(1024)
  })), false);
});

test('measures PROBE_ERROR message limits using UTF-8 bytes, not characters', () => {
  const valid = {
    type: 'PROBE_ERROR', nonce, message: 'é'.repeat(256)
  };
  const invalid = {
    type: 'PROBE_ERROR', nonce, message: 'a' + 'é'.repeat(256)
  };

  assert.equal(acceptPolicyProbe(connectedState(), event(valid)), true);
  assert.equal(acceptPolicyProbe(connectedState(), event(invalid)), false);
});

test('accepts all five fixed Worker CSP probe categories', () => {
  const state = connectedState();
  const probe = {
    type: 'POLICY_PROBE_RESULT',
    nonce,
    checks: [
      { name: 'fetch', result: 'CSP_BLOCKED', directive: 'connect-src' },
      { name: 'xhr', result: 'CSP_BLOCKED', directive: 'connect-src' },
      { name: 'websocket', result: 'CSP_BLOCKED', directive: 'connect-src' },
      { name: 'eventsource', result: 'CSP_BLOCKED', directive: 'connect-src' },
      { name: 'remote-module-import', result: 'CSP_BLOCKED', directive: 'script-src-elem' }
    ]
  };
  assert.equal(acceptPolicyProbe(state, event(probe)), true);
  assert.equal(state.policyProbeReceived, true);
});

test('rejects incomplete, duplicate, and misattributed expanded Worker probe categories', () => {
  const incomplete = connectedState();
  const duplicate = connectedState();
  const mismatch = connectedState();
  const checks = [
    { name: 'fetch', result: 'CSP_BLOCKED', directive: 'connect-src' },
    { name: 'xhr', result: 'CSP_BLOCKED', directive: 'connect-src' },
    { name: 'websocket', result: 'CSP_BLOCKED', directive: 'connect-src' },
    { name: 'eventsource', result: 'CSP_BLOCKED', directive: 'connect-src' },
    { name: 'remote-module-import', result: 'CSP_BLOCKED', directive: 'script-src-elem' }
  ];
  assert.equal(acceptPolicyProbe(incomplete, event({ type: 'POLICY_PROBE_RESULT', nonce, checks: checks.slice(0, 4) })), false);
  assert.equal(acceptPolicyProbe(duplicate, event({ type: 'POLICY_PROBE_RESULT', nonce, checks: [...checks.slice(0, 4), checks[0]] })), false);
  const wrong = checks.map((item) => ({ ...item }));
  wrong[1].directive = 'script-src';
  assert.equal(acceptPolicyProbe(mismatch, event({ type: 'POLICY_PROBE_RESULT', nonce, checks: wrong })), false);
});


test('accepts one navigation probe result only from the connected frame, origin, and nonce', () => {
  const state = connectedState();
  const probe = {
    type: 'NAVIGATION_PROBE_RESULT',
    protocolVersion: 1,
    nonce,
    outcome: 'SECURITY_ERROR'
  };
  assert.equal(acceptNavigationProbe(state, event(probe, { source: {} })), false);
  assert.equal(acceptNavigationProbe(state, event(probe, { origin: 'https://evil.example' })), false);
  assert.equal(acceptNavigationProbe(state, event({ ...probe, nonce: 'x'.repeat(43) })), false);
  assert.equal(acceptNavigationProbe(state, event({ ...probe, extra: true })), false);
  assert.equal(state.navigationProbeReceived, false);
  assert.equal(acceptNavigationProbe(state, event(probe)), true);
  assert.equal(state.navigationProbeReceived, true);
  assert.equal(acceptNavigationProbe(state, event(probe)), false, 'duplicate navigation result is rejected');
});

test('rejects navigation probe results before READY and invalid outcomes', () => {
  const state = createBridgeState({ expectedSource: source, expectedOrigin: origin, nonce });
  const probe = {
    type: 'NAVIGATION_PROBE_RESULT',
    protocolVersion: 1,
    nonce,
    outcome: 'SECURITY_ERROR'
  };
  assert.equal(acceptNavigationProbe(state, event(probe)), false);
  assert.equal(acceptReady(state, event(ready())), true);
  assert.equal(acceptNavigationProbe(state, event({ ...probe, outcome: 'PASS' })), false);
});
