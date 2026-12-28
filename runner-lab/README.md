# Local-only browser bridge protocol lab

This directory is outside Render's configured `runner-site/` root. It is not deployed.

## Node.js tests

Requires Node.js 22 or newer. No dependencies:

```sh
node --test runner-site/protocol-validation.test.mjs runner-lab/protocol-state.test.mjs
```

## Real browser handshake (manual)

This local lab uses two different loopback ports, which are different browser origins.
It tests the parent/iframe READY handshake and exact source/origin/nonce checks,
then starts one fixed, self-hosted module Worker that only probes its own CSP.
The probe attempts a cross-origin fetch and remote module import to confirm that
its response policy blocks them. It never accepts or evaluates user-provided code.

1. Check out branch `runner-isolated`.
2. From the repository root, run:

   ```sh
   node runner-lab/server.mjs
   ```

3. Open `http://127.0.0.1:4173` in a desktop Chromium browser.
4. The page should show PASS when READY is accepted. If no valid READY arrives within 8 seconds, it shows FAIL with a troubleshooting hint. The iframe should show that it sent READY.
5. The iframe should report `fetch: BLOCKED` and `remote-module-import: BLOCKED` after the worker probe. Any `UNEXPECTEDLY_ALLOWED` result is a security failure; stop and report it.
6. In DevTools, inspect the parent, runner, and `/worker-probe.js` responses. Confirm that the worker script response itself has `connect-src 'none'` and `script-src 'self'`:
   - Parent allows only its own scripts and the fixed runner frame origin.
   - Runner allows only its own scripts and only the configured parent in frame-ancestors.
   - Parent denies Workers. Runner allows only same-origin Worker creation. The worker response independently denies network connections and external script imports.
7. Stop the server with Ctrl+C.

## Sandbox decision under test

The iframe uses `sandbox="allow-scripts allow-same-origin"` only for this local
experiment because the frame is served from a different origin (port 4174) than
the parent (port 4173). Do not copy this setting into production or use it when
parent and child share an origin. This experiment intentionally has no cookies, credentials, storage bridge, user source input, or user code execution. The fixed Worker probe has no application capabilities and is terminated after reporting its two policy checks.

A successful handshake proves only that this specific browser delivered the
message with the expected Window reference and origin. It does not prove code
integrity, resource isolation, or safety of a future execution runtime.

## Limits

The local browser step must be performed by a human in a real browser. CI tests
use synthetic events and are not a substitute for this step. No files here are
part of the deployed Render static site.


## Parent DOM and storage boundary probe

The fixed runner frame now performs three read-only cross-origin access checks
before sending READY:

- parent document element access;
- parent `localStorage` access using only a fixed nonexistent probe key;
- parent `sessionStorage` access using only a fixed nonexistent probe key.

Expected result for each check is `ACCESS_DENIED` (a browser
`SecurityError`). `UNEXPECTEDLY_ACCESSIBLE` is a failed manual gate.
`OTHER_FAILURE` is inconclusive and must not be counted as a pass. These
checks do not read stored values, write storage, navigate, open popups, or
execute user-provided code. They are displayed inside the child frame and
require a real browser run; Node tests alone do not prove this boundary.

## CSP attribution probe

The fixed Worker probe listens for the browser `securitypolicyviolation` event and reports the observed effective directive. A rejected request without a matching event is reported as `NETWORK_OR_OTHER_FAILURE`, not as proof of CSP enforcement. A resolved request is reported as `UNEXPECTEDLY_ALLOWED`. These checks remain a browser diagnostic only and do not make this a hardened sandbox.

## Recorded manual browser results

See [BROWSER_TEST_RESULTS.md](./BROWSER_TEST_RESULTS.md) for the manual Android Chrome run recorded on 2026-12-28, including the observed boundary and Worker policy outcomes and the remaining untested security gates.
