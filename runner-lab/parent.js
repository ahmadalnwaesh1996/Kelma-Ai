import { createBridgeState, acceptReady } from './protocol-state.mjs';

const RUNNER_ORIGIN = 'http://127.0.0.1:4174';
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

window.addEventListener('message', (event) => {
  const accepted = acceptReady(state, event);
  if (accepted) {
    status.textContent = 'PASS: READY accepted from the exact iframe window and expected origin.';
  } else {
    status.textContent = 'IGNORED: message failed source, origin, nonce, schema, or state validation.';
  }
});

frame.src = `${RUNNER_ORIGIN}/runner.html?nonce=${encodeURIComponent(nonce)}`;
