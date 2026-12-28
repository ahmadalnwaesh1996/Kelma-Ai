# Local-only browser bridge protocol lab

This directory is outside Render's configured `runner-site/` root. It is not deployed.

## Node.js tests

Requires Node.js 22 or newer. No dependencies:

```sh
node --test runner-site/protocol-validation.test.mjs runner-lab/protocol-state.test.mjs
```

## Real browser handshake (manual)

This local lab uses two different loopback ports, which are different browser origins.
It tests only the parent/iframe READY handshake and exact source/origin/nonce checks.
It does not create a Worker, accept RUN messages, or execute user-provided code.

1. Check out branch `runner-isolated`.
2. From the repository root, run:

   ```sh
   node runner-lab/server.mjs
   ```

3. Open `http://127.0.0.1:4173` in a desktop Chromium browser.
4. The page should show PASS when READY is accepted. If no valid READY arrives within 8 seconds, it shows FAIL with a troubleshooting hint. The iframe should show that it sent READY.
5. In DevTools, inspect the two document responses and confirm their different CSP values:
   - Parent allows only its own scripts and the fixed runner frame origin.
   - Runner allows only its own scripts and only the configured parent in frame-ancestors.
   - Both set `connect-src 'none'` and `worker-src 'none'`.
6. Stop the server with Ctrl+C.

## Sandbox decision under test

The iframe uses `sandbox="allow-scripts allow-same-origin"` only for this local
experiment because the frame is served from a different origin (port 4174) than
the parent (port 4173). Do not copy this setting into production or use it when
parent and child share an origin. This experiment intentionally has no cookies,
credentials, storage bridge, Worker, network API, or user code execution.

A successful handshake proves only that this specific browser delivered the
message with the expected Window reference and origin. It does not prove code
integrity, resource isolation, or safety of a future execution runtime.

## Limits

The local browser step must be performed by a human in a real browser. CI tests
use synthetic events and are not a substitute for this step. No files here are
part of the deployed Render static site.
