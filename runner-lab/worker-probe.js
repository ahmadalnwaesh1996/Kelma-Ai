// Fixed CSP attribution probes only. Never accepts or evaluates user source.
self.postMessage({ type: 'WORKER_READY' });

const violations = [];
self.addEventListener('securitypolicyviolation', (event) => {
  violations.push({
    directive: String(event.effectiveDirective || ''),
    blockedURI: String(event.blockedURI || '')
  });
});

async function settleViolationCheck(name, attempt) {
  const before = violations.length;
  let outcome = 'rejected';
  try {
    await attempt();
    outcome = 'resolved';
  } catch {
    outcome = 'rejected';
  }

  await new Promise((resolve) => setTimeout(resolve, 100));
  const observed = violations.slice(before).find((item) => item.directive);
  let result;
  if (outcome === 'resolved') result = 'UNEXPECTEDLY_ALLOWED';
  else if (observed) result = 'CSP_BLOCKED';
  else result = 'NETWORK_OR_OTHER_FAILURE';

  return { name, result, directive: observed ? observed.directive : '' };
}

const localHttp = 'http://127.0.0.1:4174/__csp_probe__';
const localWs = 'ws://127.0.0.1:4174/__csp_probe_ws__';

const checks = [];
checks.push(await settleViolationCheck('fetch', () =>
  fetch(localHttp, { mode: 'no-cors' })
));
checks.push(await settleViolationCheck('xhr', () => new Promise((resolve, reject) => {
  const request = new XMLHttpRequest();
  const timer = setTimeout(() => { request.abort(); reject(new Error('XHR probe timed out')); }, 1500);
  request.onload = () => { clearTimeout(timer); resolve(); };
  request.onerror = () => { clearTimeout(timer); reject(new Error('XHR probe failed')); };
  request.onabort = () => { clearTimeout(timer); reject(new Error('XHR probe aborted')); };
  request.open('GET', localHttp);
  request.send();
})));
checks.push(await settleViolationCheck('websocket', () => new Promise((resolve, reject) => {
  let socket;
  const timer = setTimeout(() => { try { socket?.close(); } catch {} reject(new Error('WebSocket probe timed out')); }, 1500);
  try {
    socket = new WebSocket(localWs);
    socket.onopen = () => { clearTimeout(timer); socket.close(); resolve(); };
    socket.onerror = () => { clearTimeout(timer); reject(new Error('WebSocket probe failed')); };
  } catch (error) {
    clearTimeout(timer);
    reject(error);
  }
})));
checks.push(await settleViolationCheck('eventsource', () => new Promise((resolve, reject) => {
  let source;
  const timer = setTimeout(() => { try { source?.close(); } catch {} reject(new Error('EventSource probe timed out')); }, 1500);
  try {
    source = new EventSource(localHttp);
    source.onopen = () => { clearTimeout(timer); source.close(); resolve(); };
    source.onerror = () => { clearTimeout(timer); source.close(); reject(new Error('EventSource probe failed')); };
  } catch (error) {
    clearTimeout(timer);
    reject(error);
  }
})));
checks.push(await settleViolationCheck('remote-module-import', () =>
  import('https://example.com/kelma-runner-probe.js')
));

self.postMessage({ type: 'POLICY_PROBE_RESULT', checks });
