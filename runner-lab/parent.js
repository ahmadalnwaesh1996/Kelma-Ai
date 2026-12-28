import { createBridgeState, acceptReady, acceptPolicyProbe } from './protocol-state.mjs';

const RUNNER_ORIGIN = 'http://127.0.0.1:4174';
const HANDSHAKE_TIMEOUT_MS = 8000;
const status = document.querySelector('#status');
const frame = document.querySelector('#runner');

function createNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

const nonce = createNonce();
const state = createBridgeState({
  expectedSource: frame.contentWindow,
  expectedOrigin: RUNNER_ORIGIN,
  nonce
});

let handshakeAccepted = false;
const timeoutId = window.setTimeout(() => {
  if (!handshakeAccepted) {
    status.textContent = 'FAIL: READY was not accepted within 8 seconds. Check both local servers and the browser console.';
  }
}, HANDSHAKE_TIMEOUT_MS);

window.addEventListener('message', (event) => {
  if (!handshakeAccepted) {
    const accepted = acceptReady(state, event);
    if (accepted) {
      handshakeAccepted = true;
      window.clearTimeout(timeoutId);
      status.textContent = 'PASS: READY accepted from the exact iframe window and expected origin. Worker probe starting…';
    }
    return;
  }

  if (!acceptPolicyProbe(state, event)) return;
  const message = event.data;
  if (message.type === 'PROBE_ERROR') {
    status.textContent += ` Worker probe error: ${message.message}`;
    return;
  }
  const summary = message.checks
    .map((check) => `${check.name}: ${check.result}${check.directive ? ` (${check.directive})` : ''}`)
    .join('; ');
  status.textContent += ` Worker policy probe: ${summary}.`;
});

frame.src = `${RUNNER_ORIGIN}/runner.html?nonce=${encodeURIComponent(nonce)}`;
