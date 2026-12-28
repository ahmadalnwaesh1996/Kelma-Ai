// Fixed CSP attribution probes only. Never accepts or evaluates user source.
self.postMessage({ type: 'WORKER_READY' });

const violations = [];
self.addEventListener('securitypolicyviolation', (event) => {
  violations.push({
    directive: String(event.effectiveDirective || ''),
    blockedURI: String(event.blockedURI || '')
  });
});

async function settleViolationCheck(name, expectedBlockedURI, allowedDirectives, attempt) {
  const before = violations.length;
  let outcome = 'rejected';
  try {
    await attempt();
    outcome = 'resolved';
  } catch {
    outcome = 'rejected';
  }

  // Each probe uses a unique target. Match both the target and the directive so
  // a delayed CSP event from an earlier probe cannot be credited to this one.
  await new Promise((resolve) => setTimeout(resolve, 150));
  const observed = violations.slice(before).find((item) =>
    item.blockedURI === expectedBlockedURI && allowedDirectives.includes(item.directive)
  );
  let result;
  if (outcome === 'resolved') result = 'UNEXPECTEDLY_ALLOWED';
  else if (observed) result = 'CSP_BLOCKED';
  else result = 'NETWORK_OR_OTHER_FAILURE';

  return { name, result, directive: observed ? observed.directive : '' };
}

const fetchTarget = 'http://127.0.0.1:4174/__csp_probe__/fetch';
const xhrTarget = 'http://127.0.0.1:4174/__csp_probe__/xhr';
const eventSourceTarget = 'http://127.0.0.1:4174/__csp_probe__/eventsource';
const websocketTarget = 'ws://127.0.0.1:4174/__csp_probe__/websocket';
const moduleTarget = 'https://example.com/kelma-runner-probe.js';
const checks = [];

checks.push(await settleViolationCheck('fetch', fetchTarget, ['connect-src', 'default-src'], () =>
  fetch(fetchTarget, { mode: 'no-cors' })
));
checks.push(await settleViolationCheck('xhr', xhrTarget, ['connect-src', 'default-src'], () => new Promise((resolve, reject) => {
  const request = new XMLHttpRequest();
  const timer = setTimeout(() => { request.abort(); reject(new Error('XHR probe timed out')); }, 1500);
  request.onload = () => { clearTimeout(timer); resolve(); };
  request.onerror = () => { clearTimeout(timer); reject(new Error('XHR probe failed')); };
  request.onabort = () => { clearTimeout(timer); reject(new Error('XHR probe aborted')); };
  request.open('GET', xhrTarget);
  request.send();
})));
checks.push(await settleViolationCheck('websocket', websocketTarget, ['connect-src', 'default-src'], () => new Promise((resolve, reject) => {
  let socket;
  const timer = setTimeout(() => { try { socket?.close(); } catch {} reject(new Error('WebSocket probe timed out')); }, 1500);
  try {
    socket = new WebSocket(websocketTarget);
    socket.onopen = () => { clearTimeout(timer); socket.close(); resolve(); };
    socket.onerror = () => { clearTimeout(timer); reject(new Error('WebSocket probe failed')); };
  } catch (error) {
    clearTimeout(timer);
    reject(error);
  }
})));
checks.push(await settleViolationCheck('eventsource', eventSourceTarget, ['connect-src', 'default-src'], () => new Promise((resolve, reject) => {
  let source;
  const timer = setTimeout(() => { try { source?.close(); } catch {} reject(new Error('EventSource probe timed out')); }, 1500);
  try {
    source = new EventSource(eventSourceTarget);
    source.onopen = () => { clearTimeout(timer); source.close(); resolve(); };
    source.onerror = () => { clearTimeout(timer); source.close(); reject(new Error('EventSource probe failed')); };
  } catch (error) {
    clearTimeout(timer);
    reject(error);
  }
})));
checks.push(await settleViolationCheck('remote-module-import', moduleTarget, ['script-src', 'script-src-elem', 'default-src'], () =>
  import(moduleTarget)
));

self.postMessage({ type: 'POLICY_PROBE_RESULT', checks });
