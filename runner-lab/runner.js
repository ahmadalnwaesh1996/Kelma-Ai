import { createWorkerWatchdog } from './worker-watchdog.mjs';

const PARENT_ORIGIN = 'http://127.0.0.1:4173';
const NAVIGATION_SENTINEL = 'http://127.0.0.1:4173/navigation-target.html';
const status = document.querySelector('#status');
const nonce = new URL(location.href).searchParams.get('nonce');

function checkParentBoundary(label, attempt) {
  try {
    attempt();
    return `${label}: UNEXPECTEDLY_ACCESSIBLE`;
  } catch (error) {
    if (error?.name === 'SecurityError') return `${label}: ACCESS_DENIED`;
    return `${label}: OTHER_FAILURE (${String(error?.name || 'Error')})`;
  }
}

function reportNavigationProbe(outcome) {
  window.parent.postMessage({
    type: 'NAVIGATION_PROBE_RESULT',
    protocolVersion: 1,
    nonce,
    outcome
  }, PARENT_ORIGIN);
}

function attemptTopNavigationProbe() {
  status.textContent += ' Top-navigation probe: ATTEMPTING fixed local sentinel. ';
  try {
    window.top.location.href = NAVIGATION_SENTINEL;
    status.textContent += ' Probe request issued; this is NOT a pass. The sentinel page indicates failure if reached.';
    reportNavigationProbe('REQUEST_ISSUED');
  } catch (error) {
    if (error?.name === 'SecurityError') {
      status.textContent += ' Browser rejected the top-navigation assignment with SecurityError; parent will validate this fixed probe report.';
      reportNavigationProbe('SECURITY_ERROR');
    } else {
      status.textContent += ` Probe inconclusive: ${String(error?.name || 'Error')}.`;
      reportNavigationProbe('OTHER_ERROR');
    }
  }
}

function exactLifecycleEnvelope(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const keys = Object.keys(data).sort();
  return keys.length === 3 &&
    keys[0] === 'nonce' && keys[1] === 'protocolVersion' && keys[2] === 'type' &&
    data.type === 'LIFECYCLE_CONNECT' &&
    data.protocolVersion === 1 &&
    typeof data.nonce === 'string' &&
    /^[A-Za-z0-9_-]{43}$/u.test(data.nonce) &&
    data.nonce === nonce;
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || event.origin !== PARENT_ORIGIN) return;
  if (!exactLifecycleEnvelope(event.data) || event.ports.length !== 1) return;
  const port = event.ports[0];
  if (!port || typeof port.postMessage !== 'function') return;
  const lifecycleWorker = new Worker(new URL('./lifecycle-worker.js', import.meta.url));
  lifecycleWorker.addEventListener('error', () => {
    try { port.postMessage({ type: 'LIFECYCLE_WORKER_ERROR' }); } catch {}
    lifecycleWorker.terminate();
  }, { once: true });
  lifecycleWorker.postMessage({ type: 'START' }, [port]);
});

function startFixedPolicyProbe() {
  const boundaryChecks = [
    checkParentBoundary('parent-dom', () => { void window.parent.document.documentElement; }),
    checkParentBoundary('parent-local-storage', () => {
      window.parent.localStorage.getItem('__kelma_isolation_probe_nonexistent__');
    }),
    checkParentBoundary('parent-session-storage', () => {
      window.parent.sessionStorage.getItem('__kelma_isolation_probe_nonexistent__');
    })
  ];
  status.textContent = `Fixed parent-boundary probe: ${boundaryChecks.join('; ')}. `;
  if (typeof nonce !== 'string' || !/^[A-Za-z0-9_-]{43}$/u.test(nonce)) {
    status.textContent = 'Handshake not started: nonce is missing or malformed.';
    return;
  }

  window.parent.postMessage({ type: 'READY', protocolVersion: 1, nonce }, PARENT_ORIGIN);
  status.textContent += ' READY message sent to the configured parent origin.';
  attemptTopNavigationProbe();

  const worker = new Worker(new URL('./worker-probe.js', import.meta.url), { type: 'module' });
  let workerProbeFinished = false;
  const workerWatchdog = createWorkerWatchdog(worker, {
    timeoutMs: 10000,
    onTimeout() {
      workerProbeFinished = true;
      status.textContent += ' Worker probe timed out after 10 seconds; the fixed Worker was terminated.';
      window.parent.postMessage({
        type: 'PROBE_ERROR', nonce,
        message: 'Fixed Worker policy probe timed out after 10 seconds and was terminated.'
      }, PARENT_ORIGIN);
    }
  });

  worker.addEventListener('message', (event) => {
    if (workerProbeFinished) return;
    if (event.data?.type === 'WORKER_READY') {
      status.textContent += ' Fixed Worker started; checking its own CSP restrictions…';
      return;
    }
    if (event.data?.type === 'POLICY_PROBE_RESULT' && Array.isArray(event.data.checks)) {
      workerProbeFinished = true;
      workerWatchdog.finish();
      const summary = event.data.checks.map((check) => `${check.name}: ${check.result}`).join('; ');
      status.textContent += ` Worker policy probe: ${summary}.`;
      window.parent.postMessage({ type: 'POLICY_PROBE_RESULT', nonce, checks: event.data.checks }, PARENT_ORIGIN);
      worker.terminate();
    }
  });
  worker.addEventListener('error', () => {
    if (workerProbeFinished) return;
    workerProbeFinished = true;
    workerWatchdog.finish();
    status.textContent += ' Worker failed to start or encountered an error; inspect the worker response CSP and browser console.';
    window.parent.postMessage({
      type: 'PROBE_ERROR', nonce,
      message: 'Worker failed to start or encountered an error; inspect the browser console.'
    }, PARENT_ORIGIN);
    worker.terminate();
  });
}

startFixedPolicyProbe();
