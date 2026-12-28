import { createBridgeState, acceptReady, acceptPolicyProbe, acceptNavigationProbe } from './protocol-state.mjs';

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

  if (acceptNavigationProbe(state, event)) {
    const message = event.data;
    const sandboxTokens = (frame.getAttribute('sandbox') || '').split(/\\s+/u).filter(Boolean);
    const topNavigationAllowed = sandboxTokens.includes('allow-top-navigation') ||
      sandboxTokens.includes('allow-top-navigation-by-user-activation');
    if (message.outcome === 'SECURITY_ERROR' && !topNavigationAllowed) {
      status.textContent += ' PASS: browser rejected the fixed top-navigation assignment with SecurityError; exact frame, origin, and nonce verified; parent remained active; no top-navigation sandbox token is granted. Confirm the sentinel is not displayed.';
    } else if (message.outcome === 'REQUEST_ISSUED') {
      status.textContent += ' FAIL: browser accepted the top-navigation assignment; check whether the sentinel page replaced the parent.';
    } else {
      status.textContent += ' INCONCLUSIVE: navigation probe did not produce the expected SecurityError, or sandbox tokens allow top navigation.';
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
