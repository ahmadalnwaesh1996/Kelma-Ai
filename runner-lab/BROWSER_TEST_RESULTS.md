# Local browser test results

Date: 2026-12-28
Branch: `runner-isolated`
Environment: local Termux Node.js server and Android Chrome
Scope: fixed handshake and policy probes only; no submitted code was provided or executed.

## Results observed

### Parent / iframe handshake

- Parent reported: `PASS: READY accepted from the exact iframe window and expected origin.`
- Child reported that the READY message was sent to the configured parent origin.

### Parent DOM and storage boundary

The child frame reported:

```text
parent-dom: ACCESS_DENIED
parent-local-storage: ACCESS_DENIED
parent-session-storage: ACCESS_DENIED
```

These are the expected cross-origin denial outcomes for the three fixed, read-only access attempts. The storage checks use a fixed nonexistent key; they do not read stored values or write storage.

### Fixed Worker CSP probes

The child frame reported:

```text
fetch: CSP_BLOCKED
xhr: CSP_BLOCKED
websocket: CSP_BLOCKED
eventsource: CSP_BLOCKED
remote-module-import: CSP_BLOCKED
```

An earlier parent-page output attributed the first four network probes to `connect-src` and the remote module import to `script-src-elem`. The child-frame summary displayed the result names without directive attribution.

### Local automated checks

- `node --check runner-lab/runner.js`: completed without a syntax error.
- `git diff --check`: completed without whitespace errors.
- `node --test runner-lab/protocol-state.test.mjs`: 24 passed, 0 failed.

## Interpretation

The observed run supports these limited conclusions for the tested Android Chrome session:

- the fixed READY handshake passed its exact iframe-window and expected-origin checks;
- the three tested cross-origin parent DOM/storage accesses were denied;
- the five fixed Worker policy probes were reported as blocked by CSP;
- the protocol-state test file passed all 24 tests.

These results are not a certification or proof that a future arbitrary-code execution service is safe. They do not establish CPU or memory isolation, resistance to resource exhaustion, execution time limits, reliable cancellation, navigation/popup/download restrictions, data-exfiltration resistance, or behavior across other browsers and devices.

## Explicitly not tested

- execution of user-provided code (intentionally absent);
- CPU, memory, process, or filesystem isolation and exhaustion;
- timeout enforcement and cancellation under load;
- navigation, popups, downloads, or other browser escape surfaces;
- hostile-code attempts against a future runtime;
- cross-browser compatibility or production deployment behavior.

## Safety boundary

This remains a local-only protocol and browser-policy lab. Do not treat these results as authorization to accept or execute user code, and do not copy the experimental iframe sandbox configuration into production. No production files, deployed site, Render service, secrets, or databases were changed by this test record.
