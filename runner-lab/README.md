# Local-only browser bridge protocol lab

This directory is outside Render's configured `runner-site/` root. It is not deployed.

## Node.js tests

Requires Node.js 22 or newer. No dependencies. The watchdog lifecycle test uses an injected deterministic timer; it verifies timeout termination, one-shot behavior, and cleanup on successful completion without waiting 10 seconds:

```sh
node --test runner-site/*.test.mjs runner-lab/*.test.mjs
```

## Real browser handshake and navigation probes (manual)

This local lab uses two different loopback ports, which are different browser origins.
It tests the parent/iframe READY handshake and exact source/origin/nonce checks,
then starts one fixed, self-hosted module Worker that probes its own CSP.
It also makes one fixed top-navigation attempt to a harmless local sentinel page.
It never accepts or evaluates user-provided code.

1. Check out branch `runner-lifecycle-rebuild`.
2. From the repository root, run:

   ```sh
   node runner-lab/server.mjs
   ```

3. Open `http://127.0.0.1:4173` in Android Chrome or desktop Chromium.
4. The parent page should show PASS when READY is accepted. If no valid READY arrives within 8 seconds, it shows FAIL.
5. In the iframe, confirm the parent DOM/storage checks show `ACCESS_DENIED`.
6. Observe the top-navigation probe. It targets only `http://127.0.0.1:4173/navigation-target.html`.
   - If the sentinel page becomes the top-level page, record FAIL.
   - For the fixed probe, a parent-validated `SECURITY_ERROR` result, no top-navigation sandbox token, and human confirmation that the parent remained visible and the sentinel was not displayed constitute a LIMITED PASS for that tested browser session.
   - A missing or invalid result, unexpected error, or unclear browser outcome is INCONCLUSIVE.
7. The parent page should report the Worker policy probe results. Any `UNEXPECTEDLY_ALLOWED` result is a security failure; a network failure without a matching CSP violation is not proof of CSP enforcement.
8. Press **Recreate isolated frame session**. The parent removes the old iframe, disposes its session, creates a new iframe with a fresh nonce and Window reference, and waits for a new READY from that exact frame. Repeat once or twice; each new session should show a fresh READY PASS. Messages from an old frame are ignored by the active session's source check. This manual step verifies actual iframe replacement in that browser session; the unit tests separately cover stale-source and stale-nonce rejection.
9. Stop the server with Ctrl+C.

## Sandbox decision under test

The iframe uses `sandbox="allow-scripts allow-same-origin"` only for this local
experiment because the frame is served from a different origin (port 4174) than
the parent (port 4173). Do not copy this setting into production or use it when
parent and child share an origin. No top-navigation or popup permission is
added. This experiment has no cookies, credentials, storage bridge, user source
input, or user code execution.

A successful handshake proves only that this specific browser delivered the
message with the expected Window reference and origin. It does not prove code
integrity, resource isolation, or safety of a future execution runtime.

## Limits

The local browser step must be performed by a human in a real browser. CI tests
use synthetic events and are not a substitute for this step. The fixed navigation
report is child-reported and parent-validated; it is not an independent browser
console trace. No files here are part of the deployed Render static site.

## Parent DOM and storage boundary probe

The fixed runner frame performs three read-only cross-origin access checks:
parent document element, parent localStorage, and parent sessionStorage.
Expected result is `ACCESS_DENIED` (a browser `SecurityError`).
`UNEXPECTEDLY_ACCESSIBLE` is a failed manual gate; `OTHER_FAILURE` is
inconclusive. The checks use a fixed nonexistent storage key and do not read
stored values or write storage.

## CSP attribution probe

The fixed Worker probe listens for `securitypolicyviolation` and reports the
observed effective directive. A rejected request without a matching event is
`NETWORK_OR_OTHER_FAILURE`, not proof of CSP enforcement. A resolved request
is `UNEXPECTEDLY_ALLOWED`. This remains a browser diagnostic only.

## Navigation isolation details

See [NAVIGATION_ISOLATION_TEST.md](./NAVIGATION_ISOLATION_TEST.md). The parent
server allowlists exactly one static sentinel page. The runner has one fixed
hard-coded navigation target; no URL comes from user input or message data.
The latest recorded outcome is a LIMITED PASS for that fixed probe only; it
does not establish that every browser navigation or escape path is blocked.


## Fixed Worker watchdog test

The browser runner imports a small watchdog lifecycle module. Its unit tests
inject a deterministic timer and fake Worker so they can assert that timeout
terminates the Worker exactly once, reports timeout exactly once, and that a
successful completion clears the timer. These tests do not wait in real time
and do not replace a real-browser integration test. The watchdog applies only
to the fixed CSP diagnostic Worker; it does not execute or time user code.


## Real iframe session lifecycle probe

The parent page includes a local-only control to replace the iframe. Replacing it
disposes the old session, clears its handshake timer, removes the old iframe
element, creates a new iframe, captures its new Window reference, and generates
a fresh nonce. The message listener accepts traffic only from the current
session's captured Window reference. This is a browser lifecycle probe, not a
user-code cancellation feature; no submitted code is loaded or run.


## Fixed Worker lifecycle observation after iframe removal

The parent page offers an optional **Start Worker lifecycle observation** control.
It asks the current runner frame to start one fixed self-hosted Worker and transfers
a MessagePort to that Worker. The Worker emits a ready signal and a heartbeat
every 500 ms. Pressing **Recreate isolated frame session** removes the iframe,
disposes its bridge session, creates a new iframe, and observes the old port for
2.5 seconds.

Interpretation is deliberately narrow:

- Heartbeats received after removal show that the old channel remained active
  during that observation window.
- No heartbeat after removal means only that no message arrived during the
  observation window. It does **not** prove that the Worker terminated.
- This probe does not call terminate() on the lifecycle Worker, does not run
  user code, and does not establish a general browser resource-cleanup guarantee.
- The lifecycle connect message is accepted only from the exact parent Window,
  expected parent origin, current nonce, exact three-field envelope, and one
  transferred MessagePort. Unit tests cover those checks.
- A real browser run is still required to observe actual iframe/Worker lifecycle
  behavior. CI protocol tests do not substitute for that manual browser gate.
