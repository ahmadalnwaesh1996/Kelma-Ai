import { validateEnvelope } from '../runner-site/protocol-validation.test.mjs';

const NONCE = /^[A-Za-z0-9_-]{43}$/;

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
    seenRequestIds: new Set()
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
