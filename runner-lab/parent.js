import { acceptReady, acceptPolicyProbe, acceptNavigationProbe } from './protocol-state.mjs';
import { createFrameSession } from './frame-session.mjs';

const RUNNER_ORIGIN = 'http://127.0.0.1:4174';
const HANDSHAKE_TIMEOUT_MS = 8000;
const LIFECYCLE_OBSERVE_MS = 2500;
const status = document.querySelector('#status');
const recreateButton = document.querySelector('#recreate-frame');
const lifecycleButton = document.querySelector('#start-lifecycle-probe');
let frame = document.querySelector('#runner');
let activeSession = null;
let handshakeAccepted = false;
let timeoutId = null;
let lifecycleProbe = null;

function createNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

function mountFrame() {
  const nonce = createNonce();
  activeSession = createFrameSession({ frame, expectedOrigin: RUNNER_ORIGIN, nonce });
  const session = activeSession;
  handshakeAccepted = false;
  status.textContent = 'Preparing a fresh isolated frame session…';
  timeoutId = window.setTimeout(() => {
    if (activeSession !== session || !session.isActive() || handshakeAccepted) return;
    status.textContent = 'FAIL: READY was not accepted within 8 seconds. Check both local servers and the browser console.';
  }, HANDSHAKE_TIMEOUT_MS);
  frame.src = `${RUNNER_ORIGIN}/runner.html?nonce=${encodeURIComponent(nonce)}`;
}

function startLifecycleProbe() {
  const session = activeSession;
  if (!session || !session.isActive() || !handshakeAccepted || lifecycleProbe) return;
  if (typeof MessageChannel !== 'function') {
    status.textContent += ' Lifecycle probe unavailable: MessageChannel is not supported.';
    return;
  }
  const channel = new MessageChannel();
  const probe = { port: channel.port1, ready: false, heartbeats: 0, removed: false, timer: null };
  lifecycleProbe = probe;
  channel.port1.onmessage = (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'LIFECYCLE_WORKER_READY') {
      probe.ready = true;
      status.textContent += ' Lifecycle Worker connected; now press Recreate isolated frame session to observe its old channel.';
    } else if (data.type === 'HEARTBEAT' && Number.isSafeInteger(data.sequence) && data.sequence > 0) {
      probe.heartbeats += 1;
    } else if (data.type === 'LIFECYCLE_WORKER_ERROR') {
      status.textContent += ' Lifecycle Worker reported an error.';
    }
  };
  channel.port1.start();
  session.source.postMessage({
    type: 'LIFECYCLE_CONNECT',
    protocolVersion: 1,
    nonce: session.state.nonce
  }, RUNNER_ORIGIN, [channel.port2]);
  lifecycleButton.disabled = true;
  status.textContent += ' Lifecycle observation requested from the current frame.';
}

function recreateFrame() {
  if (timeoutId !== null) {
    window.clearTimeout(timeoutId);
    timeoutId = null;
  }
  const oldProbe = lifecycleProbe;
  if (activeSession) activeSession.dispose();

  const nextFrame = document.createElement('iframe');
  nextFrame.id = 'runner';
  nextFrame.title = 'Isolated runner handshake frame';
  nextFrame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.replaceWith(nextFrame);
  frame = nextFrame;
  mountFrame();

  if (oldProbe && oldProbe.ready && !oldProbe.removed) {
    oldProbe.removed = true;
    const initialCount = oldProbe.heartbeats;
    recreateButton.disabled = true;
    status.textContent += ' Old iframe removed. Observing its previously transferred MessagePort for 2.5 seconds…';
    oldProbe.timer = window.setTimeout(() => {
      const afterRemoval = oldProbe.heartbeats - initialCount;
      oldProbe.port.close();
      if (lifecycleProbe === oldProbe) lifecycleProbe = null;
      lifecycleButton.disabled = false;
      recreateButton.disabled = false;
      status.textContent += afterRemoval > 0
        ? ` LIFECYCLE OBSERVATION: received ${afterRemoval} heartbeat(s) after iframe removal. This shows the channel remained active during this observation window; it does not prove all browser cleanup behavior.`
        : ' LIFECYCLE OBSERVATION: no heartbeat received after iframe removal during the 2.5-second window. This is channel silence only, not proof that the Worker terminated.';
    }, LIFECYCLE_OBSERVE_MS);
  } else if (oldProbe) {
    oldProbe.port.close();
    lifecycleProbe = null;
    lifecycleButton.disabled = false;
    status.textContent += ' Previous lifecycle probe was not ready; its channel was closed without a result.';
  }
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
    const sandboxTokens = (frame.getAttribute('sandbox') || '').split(/\s+/u).filter(Boolean);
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
lifecycleButton.addEventListener('click', startLifecycleProbe);
mountFrame();
