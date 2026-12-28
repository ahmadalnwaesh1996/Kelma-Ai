// Fixed security-policy probe only. Never accepts or evaluates user source.
self.postMessage({ type: 'WORKER_READY' });

const checks = [];

try {
  await fetch('https://example.com/', { mode: 'no-cors' });
  checks.push({ name: 'fetch', result: 'UNEXPECTEDLY_ALLOWED' });
} catch {
  checks.push({ name: 'fetch', result: 'BLOCKED' });
}

try {
  await import('https://example.com/kelma-runner-probe.js');
  checks.push({ name: 'remote-module-import', result: 'UNEXPECTEDLY_ALLOWED' });
} catch {
  checks.push({ name: 'remote-module-import', result: 'BLOCKED' });
}

self.postMessage({ type: 'POLICY_PROBE_RESULT', checks });
