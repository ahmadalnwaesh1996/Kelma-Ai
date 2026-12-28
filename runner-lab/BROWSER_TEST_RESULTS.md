# Local browser test results

Date: 2026-12-28
Branch: `runner-isolated`
Environment: local Termux Node.js server and Android Chrome on a phone
Scope: fixed handshake, cross-origin boundary, Worker CSP, and one fixed top-navigation probe only; no submitted code was provided or executed.

## Latest automated checks

- `node --check runner-lab/runner.js`: completed without a syntax error; the follow-up shell status was `0`.
- `node --check runner-lab/server.mjs`: completed without a syntax error; the combined command returned shell status `0`.
- `node --test runner-site/protocol-validation.test.mjs runner-lab/protocol-state.test.mjs`: 34 passed, 0 failed, 0 cancelled, 0 skipped.
- The test run reported a duration of approximately 542 ms.

## Results observed in Android Chrome

### Parent / iframe handshake

The parent page reported:

```text
PASS: READY accepted from the exact iframe window and expected origin.
```

### Parent DOM and storage boundary

The child frame reported:

```text
parent-dom: ACCESS_DENIED
parent-local-storage: ACCESS_DENIED
parent-session-storage: ACCESS_DENIED
```

These are the expected cross-origin denial outcomes for the three fixed, read-only access attempts. The storage checks use a fixed nonexistent key; they do not read stored values or write storage.

### Fixed Worker CSP probes

The parent page attributed the probes as follows:

```text
fetch: CSP_BLOCKED (connect-src)
xhr: CSP_BLOCKED (connect-src)
websocket: CSP_BLOCKED (connect-src)
eventsource: CSP_BLOCKED (connect-src)
remote-module-import: CSP_BLOCKED (script-src-elem)
```

The child-frame summary also reported all five probe names as `CSP_BLOCKED`.

### Fixed top-navigation probe

The child frame reported:

```text
Top-navigation probe: ATTEMPTING fixed local sentinel; inspect the parent URL and browser console.
Probe raised SecurityError; verify the parent stayed here and inspect the browser console before recording PASS.
```

The tester confirmed that the top-level Chrome address remained `http://127.0.0.1:4173/` and the parent page remained visible. The tester uses Chrome on a phone only and could not provide browser-console evidence.

**Recorded outcome: INCONCLUSIVE (not PASS).** The caught `SecurityError` and unchanged parent URL are useful observations, but without browser-console evidence they do not satisfy the navigation test's PASS criteria. The sentinel was not reported as the top-level page.

## Interpretation

The observed run supports these limited conclusions for this tested Android Chrome session:

- the fixed READY handshake passed its exact iframe-window and expected-origin checks;
- the three tested cross-origin parent DOM/storage accesses were denied;
- the five fixed Worker policy probes were reported as blocked by CSP, with the parent output attributing the relevant directives;
- the latest combined automated test command passed all 34 tests;
- the fixed top-navigation attempt raised `SecurityError`, and the parent URL remained unchanged, but the navigation gate remains INCONCLUSIVE because no browser-console evidence was available.

These results are not a certification or proof that a future arbitrary-code execution service is safe. They do not establish CPU or memory isolation, resistance to resource exhaustion, execution time limits, reliable cancellation, navigation/popup/download restrictions, data-exfiltration resistance, or behavior across other browsers and devices.

## Explicitly not tested or not established

- execution of user-provided code (intentionally absent);
- CPU, memory, process, or filesystem isolation and exhaustion;
- timeout enforcement and cancellation under load;
- conclusive sandbox enforcement for top-level navigation;
- popups, downloads, form submission, self-navigation, redirects, or other browser escape surfaces;
- hostile-code attempts against a future runtime;
- cross-browser compatibility or production deployment behavior.

## Safety boundary

This remains a local-only protocol and browser-policy lab. Do not treat these results as authorization to accept or execute user code, and do not copy the experimental iframe sandbox configuration into production. No production files, deployed site, Render service, secrets, or databases were changed by this test record.
