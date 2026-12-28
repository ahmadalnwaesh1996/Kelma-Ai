// Fixed CSP attribution probe only. Never accepts or evaluates user source.
self.postMessage({ type: 'WORKER_READY' });

const violations = [];
self.addEventListener('securitypolicyviolation', (event) => {
  violations.push({
    directive: String(event.effectiveDirective || ''),
    blockedURI: String(event.blockedURI || '')
  });
});

async function settleViolationCheck(name, directive, attempt) {
  const before = violations.length;
  let outcome = 'rejected';
  try {
    await attempt();
    outcome = 'resolved';
  } catch {
    outcome = 'rejected';
  }

  // Allow the browser's securitypolicyviolation event to be dispatched.
  await new Promise((resolve) => setTimeout(resolve, 50));
  const observed = violations.slice(before).find((item) => item.directive === directive);
  let result;
  if (outcome === 'resolved') result = 'UNEXPECTEDLY_ALLOWED';
  else if (observed) result = 'CSP_BLOCKED';
  else result = 'NETWORK_OR_OTHER_FAILURE';

  return {
    name,
    result,
    directive: observed ? observed.directive : ''
  };
}

const checks = [];
checks.push(await settleViolationCheck('fetch', 'connect-src', () =>
  fetch('https://example.com/', { mode: 'no-cors' })
));
checks.push(await settleViolationCheck('remote-module-import', 'script-src', () =>
  import('https://example.com/kelma-runner-probe.js')
));

self.postMessage({ type: 'POLICY_PROBE_RESULT', checks });
