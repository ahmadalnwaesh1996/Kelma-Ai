const NONCE = /^[A-Za-z0-9_-]{43}$/;

const UUID_V4 = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;
const utf8Bytes = (value) => new TextEncoder().encode(value).byteLength;
const exactKeys = (value, keys) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
};

function validateEnvelope(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.type !== 'string') return false;
  switch (message.type) {
    case 'READY':
      return exactKeys(message, ['type', 'protocolVersion', 'nonce']) &&
        message.protocolVersion === 1 && typeof message.nonce === 'string' && NONCE.test(message.nonce);
    case 'RUN':
      return exactKeys(message, ['type', 'id', 'language', 'source']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id) &&
        ['javascript', 'python'].includes(message.language) &&
        typeof message.source === 'string' && utf8Bytes(message.source) <= 65536;
    case 'POLICY_PROBE_RESULT':
      return exactKeys(message, ['type', 'nonce', 'checks']) &&
        typeof message.nonce === 'string' && NONCE.test(message.nonce) &&
        Array.isArray(message.checks) && [2, 5].includes(message.checks.length) &&
        message.checks.every((check) =>
          exactKeys(check, ['name', 'result', 'directive']) &&
          ['fetch', 'xhr', 'websocket', 'eventsource', 'remote-module-import'].includes(check.name) &&
          ['CSP_BLOCKED', 'NETWORK_OR_OTHER_FAILURE', 'UNEXPECTEDLY_ALLOWED'].includes(check.result) &&
          ['', 'connect-src', 'script-src', 'default-src', 'script-src-elem'].includes(check.directive) &&
          (check.name === 'remote-module-import' ? (check.directive === '' || ['script-src', 'script-src-elem', 'default-src'].includes(check.directive)) : (check.directive === '' || ['connect-src', 'default-src'].includes(check.directive)) )
        ) &&
        new Set(message.checks.map((check) => check.name)).size === message.checks.length;
    case 'NAVIGATION_PROBE_RESULT':
      return exactKeys(message, ['type', 'protocolVersion', 'nonce', 'outcome']) &&
        message.protocolVersion === 1 && typeof message.nonce === 'string' && NONCE.test(message.nonce) &&
        ['SECURITY_ERROR', 'REQUEST_ISSUED', 'OTHER_ERROR'].includes(message.outcome);
    case 'PROBE_ERROR':
      return exactKeys(message, ['type', 'nonce', 'message']) &&
        typeof message.nonce === 'string' && NONCE.test(message.nonce) &&
        typeof message.message === 'string' && utf8Bytes(message.message) <= 512;
    case 'RESULT':
      return exactKeys(message, ['type', 'id', 'output']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id) &&
        typeof message.output === 'string' && utf8Bytes(message.output) <= 65536;
    case 'ERROR':
      return exactKeys(message, ['type', 'id', 'message']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id) &&
        typeof message.message === 'string' && utf8Bytes(message.message) <= 2048;
    case 'LIMIT':
      return exactKeys(message, ['type', 'id', 'reason']) &&
        typeof message.id === 'string' && UUID_V4.test(message.id) &&
        ['timeout', 'source-limit', 'output-limit', 'busy', 'cancelled', 'runtime-failure'].includes(message.reason);
    default:
      return false;
  }
}

function validEvent(event, state) {
  return !!event &&
    event.source === state.expectedSource &&
    event.origin === state.expectedOrigin &&
    typeof event.origin === 'string';
}

export function createBridgeState({ expectedSource, expectedOrigin, nonce }) {
  if ((typeof expectedSource !== 'object' && typeof expectedSource !== 'function') || expectedSource === null) {
    throw new TypeError('expectedSource must be a Window-like object reference');
  }
  if (typeof expectedOrigin !== 'string' || !expectedOrigin || expectedOrigin === 'null') {
    throw new TypeError('expectedOrigin must be a non-opaque origin');
  }
  if (typeof nonce !== 'string' || !NONCE.test(nonce)) {
    throw new TypeError('nonce has an invalid shape');
  }
  return {
    expectedSource,
    expectedOrigin,
    nonce,
    phase: 'waiting',
    activeRequestId: null,
    seenRequestIds: new Set(),
    policyProbeReceived: false,
    navigationProbeReceived: false
  };
}

export function acceptReady(state, event) {
  if (!state || state.phase !== 'waiting' || !validEvent(event, state)) return false;
  const message = event.data;
  if (!validateEnvelope(message) ||
      message.type !== 'READY' ||
      message.protocolVersion !== 1 ||
      message.nonce !== state.nonce) return false;
  state.phase = 'ready';
  return true;
}

export function beginRequest(state, message) {
  if (!state || state.phase !== 'ready' || !validateEnvelope(message) || message.type !== 'RUN') return false;
  if (state.seenRequestIds.has(message.id)) return false;
  state.seenRequestIds.add(message.id);
  state.activeRequestId = message.id;
  state.phase = 'running';
  return true;
}

export function acceptRunnerMessage(state, event) {
  if (!state || state.phase !== 'running' || !validEvent(event, state)) return false;
  const message = event.data;
  if (!validateEnvelope(message) ||
      !['RESULT', 'ERROR', 'LIMIT'].includes(message.type) ||
      message.id !== state.activeRequestId) return false;

  state.activeRequestId = null;
  if (message.type === 'RESULT') state.phase = 'completed';
  else if (message.type === 'ERROR') state.phase = 'failed';
  else state.phase = message.reason === 'cancelled' ? 'cancelled' : 'limited';
  return true;
}

export function acceptNavigationProbe(state, event) {
  if (!state || state.phase !== 'ready' || state.navigationProbeReceived ||
      !validEvent(event, state)) return false;
  const message = event.data;
  if (!validateEnvelope(message) || message.type !== 'NAVIGATION_PROBE_RESULT' ||
      message.protocolVersion !== 1 || message.nonce !== state.nonce) return false;
  state.navigationProbeReceived = true;
  return true;
}

export function acceptPolicyProbe(state, event) {
  if (!state || state.phase !== 'ready' || state.policyProbeReceived ||
      !validEvent(event, state)) return false;
  const message = event.data;
  if (!validateEnvelope(message) ||
      !['POLICY_PROBE_RESULT', 'PROBE_ERROR'].includes(message.type) ||
      message.nonce !== state.nonce) return false;
  state.policyProbeReceived = true;
  return true;
}
