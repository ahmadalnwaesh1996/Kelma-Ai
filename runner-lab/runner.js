const PARENT_ORIGIN = 'http://127.0.0.1:4173';
const status = document.querySelector('#status');
const nonce = new URL(location.href).searchParams.get('nonce');

if (typeof nonce === 'string' && /^[A-Za-z0-9_-]{43}$/u.test(nonce)) {
  window.parent.postMessage({
    type: 'READY',
    protocolVersion: 1,
    nonce
  }, PARENT_ORIGIN);
  status.textContent = 'READY message sent to the configured parent origin.';

  const worker = new Worker(new URL('./worker-probe.js', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (event) => {
    if (event.data?.type === 'WORKER_READY') {
      status.textContent += ' Fixed Worker started; checking its own CSP restrictions…';
      return;
    }
    if (event.data?.type === 'POLICY_PROBE_RESULT' && Array.isArray(event.data.checks)) {
      const summary = event.data.checks
        .map((check) => `${check.name}: ${check.result}`)
        .join('; ');
      status.textContent += ` Worker policy probe: ${summary}.`;
      window.parent.postMessage({
        type: 'POLICY_PROBE_RESULT',
        nonce,
        checks: event.data.checks
      }, PARENT_ORIGIN);
      worker.terminate();
    }
  });
  worker.addEventListener('error', () => {
    status.textContent += ' Worker failed to start; inspect the worker response CSP and browser console.';
    window.parent.postMessage({
      type: 'PROBE_ERROR',
      nonce,
      message: 'Worker failed to start; inspect the browser console.'
    }, PARENT_ORIGIN);
    worker.terminate();
  });
} else {
  status.textContent = 'Handshake not started: nonce is missing or malformed.';
}
