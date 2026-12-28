import { acceptReady, acceptPolicyProbe, acceptNavigationProbe } from './protocol-state.mjs';
import { createFrameSession } from './frame-session.mjs';

const RUNNER_ORIGIN = 'http://127.0.0.1:4174';
const HANDSHAKE_TIMEOUT_MS = 8000;
const status = document.querySelector('#status');
const recreateButton = document.querySelector('#recreate-frame');
let frame = document.querySelector('#runner');
let activeSession = null;
let handshakeAccepted = false;
let timeoutId = null;

function createNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

function mountFrame() {
  const nonce = createNonce();
  activeSession = createFrameSession({
    frame,
    expectedOrigin: RUNNER_ORIGIN,
    nonce
  });
  const session = activeSession;
  handshakeAccepted = false;
  status.textContent = 'Preparing a fresh isolated frame session…';
  timeoutId = window.setTimeout(() => {
    if (activeSession !== session || !session.isActive() || handshakeAccepted) return;
    status.textContent = 'FAIL: READY was not accepted within 8 seconds. Check both local servers and the browser console.';
  }, HANDSHAKE_TIMEOUT_MS);
  frame.src = `${RUNNER_ORIGIN}/runner.html?nonce=${encodeURIComponent(nonce)}`;
}

function recreateFrame() {
  if (timeoutId !== null) {
    window.clearTimeout(timeoutId);
    timeoutId = null;
  }
  if (activeSession) activeSession.dispose();

  const nextFrame = document.createElement('iframe');
  nextFrame.id = 'runner';
  nextFrame.title = 'Isolated runner handshake frame';
  nextFrame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.replaceWith(nextFrame);
  frame = nextFrame;
  mountFrame();
}

window.addEventListener('message', (event) => {
  const session = activeSession;
  if (!session || !session.acceptsSource(event.source)) return;

  if (!handshakeAccepted) {
    if (!acceptReady(session.state, event)) return;
    handshakeAccepted = true;
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
      timeoutId = null;
    }
    status.textContent = 'PASS: READY accepted from the exact current iframe window and expected origin. Worker probe starting…';
    return;
  }

  if (acceptNavigationProbe(session.state, event)) {
    const message = event.data;
    const sandboxTokens = (frame.getAttribute('sandbox') || '').split(/\\s+/u).filter(Boolean);
    const topNavigationAllowed = sandboxTokens.includes('allow-top-navigation') ||
      sandboxTokens.includes('allow-top-navigation-by-user-activation');
    if (message.outcome === 'SECURITY_ERROR' && !topNavigationAllowed) {
      status.textContent += ' PASS: browser rejected the fixed top-navigation assignment with SecurityError; exact current frame, origin, and nonce verified; parent remained active; no top-navigation sandbox token is granted. Confirm the sentinel is not displayed.';
    } else if (message.outcome === 'REQUEST_ISSUED') {
      status.textContent += ' FAIL: browser accepted the top-navigation assignment; check whether the sentinel page replaced the parent.';
    } else {
      status.textContent += ' INCONCLUSIVE: navigation probe did not produce the expected SecurityError, or sandbox tokens allow top navigation.';
    }
    return;
  }
  if (!acceptPolicyProbe(session.state, event)) return;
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

recreateButton.addEventListener('click', recreateFrame);
mountFrame();
