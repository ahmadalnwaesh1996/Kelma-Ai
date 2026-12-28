# Local browser test results

Date: 2026-12-28
Branch: `runner-isolated`
Environment: local Termux Node.js server and Android Chrome on a phone
Scope: fixed handshake, cross-origin boundary, Worker CSP, and one fixed top-navigation probe only; no submitted code was provided or executed.

## Latest automated checks

- `node --check runner-lab/parent.js`, `node --check runner-lab/runner.js`, and `node --check runner-lab/protocol-state.mjs`: completed without syntax errors (the combined command continued to the test step).
- `node --test runner-site/protocol-validation.test.mjs runner-lab/protocol-state.test.mjs runner-lab/worker-watchdog.test.mjs runner-lab/frame-session.test.mjs`: 45 passed, 0 failed, 0 cancelled, 0 skipped.
- The latest reported test duration was approximately 607 ms.

## Results observed in Android Chrome

### Parent / iframe handshake

The parent page reported:

```text
PASS: READY accepted from the exact iframe window and expected origin.
```

### Parent DOM and storage boundary

The previously observed child-frame results were:

```text
parent-dom: ACCESS_DENIED
parent-local-storage: ACCESS_DENIED
parent-session-storage: ACCESS_DENIED
```

These are the expected cross-origin denial outcomes for the three fixed, read-only access attempts. The storage checks use a fixed nonexistent key; they do not read stored values or write storage.

### Fixed Worker CSP probes

The latest parent page reported:

```text
fetch: CSP_BLOCKED (connect-src)
xhr: CSP_BLOCKED (connect-src)
websocket: CSP_BLOCKED (connect-src)
eventsource: CSP_BLOCKED (connect-src)
remote-module-import: CSP_BLOCKED (script-src-elem)
```

### Fixed top-navigation probe

The latest parent page reported:

```text
PASS: browser rejected the fixed top-navigation assignment with SecurityError; exact frame, origin, and nonce verified; parent remained active; no top-navigation sandbox token is granted. Confirm the sentinel is not displayed.
```

The tester then confirmed that the parent page remained visible. The sentinel did not replace the parent page.

**Recorded outcome: PASS for this narrow, fixed navigation probe in this Android Chrome session.** The child reports the caught `SecurityError`; the parent validates the report's exact iframe source, origin, nonce, one-shot state, and absence of top-navigation sandbox tokens. The human tester confirmed that the parent remained visible. This is not an independent browser-console trace and does not establish that every navigation or browser escape path is blocked.

## Interpretation

The observed results support these limited conclusions for the tested Android Chrome session:

- the fixed READY handshake passed its exact iframe-window and expected-origin checks;
- the three previously tested cross-origin parent DOM/storage accesses were denied;
- all five fixed Worker policy probes were reported as blocked by CSP with the listed directives;
- the updated automated protocol test suite passed all 38 protocol tests, including synthetic state-machine checks that timeout and cancellation are terminal and reject late RESULT, ERROR, and LIMIT messages;
- the fixed top-navigation probe produced a parent-validated `SECURITY_ERROR` report, the parent remained visible, and no top-navigation sandbox token was present.

These results are not a certification or proof that a future arbitrary-code execution service is safe. They do not establish CPU or memory isolation, resistance to resource exhaustion, execution time limits, reliable cancellation, popup/download restrictions, data-exfiltration resistance, or behavior across other browsers and devices.

## Explicitly not tested or not established

- execution of user-provided code (intentionally absent);
- CPU, memory, process, or filesystem isolation and exhaustion;
- actual runtime timeout enforcement and cancellation under load (only synthetic protocol state transitions are tested);
- popups, downloads, form submission, self-navigation, redirects, or other browser escape surfaces;
- hostile-code attempts against a future runtime;
- cross-browser compatibility or production deployment behavior;
- independent browser-console attribution of the navigation block.

## Safety boundary

This remains a local-only protocol and browser-policy lab. Do not treat these results as authorization to accept or execute user code, and do not copy the experimental iframe sandbox configuration into production. No production files, deployed site, Render service, secrets, or databases were changed by this test record.


## Frame lifecycle review

The earlier harness created one iframe once and did not implement frame teardown or recreation. The update below adds a local-only recreation control. No user-code execution or live execution-cancellation path is implemented.


## Fixed Worker watchdog update

The fixed browser-policy Worker now has a 10-second parent-frame watchdog. If
the five-probe sequence does not return in time, the frame terminates that
Worker and reports a fixed PROBE_ERROR. The watchdog is cleared on a complete
probe result or Worker error. This limits the lifetime of this diagnostic
Worker only; it is not a user-code execution timeout and does not implement
iframe teardown or runtime cancellation.


## Deterministic watchdog unit tests added

A separate `runner-lab/worker-watchdog.test.mjs` suite now tests the actual
watchdog lifecycle module used by `runner-lab/runner.js`, with an injected
deterministic timer and fake Worker. It covers timeout termination and reporting
exactly once, successful completion clearing the timer, late completion after
timeout, and invalid configuration. These tests are not a real-time browser
hang test; the 10-second timeout path still requires a controlled browser
integration test before it can be described as browser-verified.


## Frame lifecycle harness update

The local parent harness now exposes a **Recreate isolated frame session**
control. Pressing it disposes the current session, clears its handshake timer,
removes the old iframe element, creates a new iframe, captures its new
Window reference, and generates a fresh nonce. The parent message listener
ignores messages unless their source is the active session's captured Window.
The local server allowlist now serves the frame-session module and fixed Worker
watchdog module required by the harness.

New deterministic tests in `runner-lab/frame-session.test.mjs` cover a new
Window reference and nonce, disposal of an old session, and rejection of old
frame/nonce READY messages. These tests are synthetic; they do not substitute for pressing the recreation control in Android Chrome. Removing the iframe is expected to discard
its browsing context and associated page-owned Worker, but this lab does not
claim an independent observation of Worker termination during iframe removal.


## Android Chrome frame recreation observation (2026-12-28)

The user restarted the local servers after identifying that the old server process was still holding port 4173. The runner origin then returned HTTP 200 for `runner.html` and `runner.js`; the watchdog module initially returned 404 from the stale server process. After stopping the old process and starting the current server, the child frame displayed its fixed boundary checks, sent READY, caught the fixed top-navigation assignment as `SecurityError`, and reported all five Worker probes as `CSP_BLOCKED`.

The user pressed **Recreate isolated frame session** repeatedly. After each observed recreation, the parent page reported `PASS: READY accepted from the exact current iframe window and expected origin`, and then reported the validated fixed top-navigation result and all five Worker CSP blocks. This is browser evidence that a newly created frame session can complete the current READY and fixed-probe flow repeatedly in this Android Chrome session.

**Limitation:** the browser UI does not independently inject a delayed message from the removed iframe. Rejection of old-frame/old-nonce READY messages remains covered by deterministic `frame-session.test.mjs` tests, not by a direct stale-message browser test. No arbitrary user code was executed.
