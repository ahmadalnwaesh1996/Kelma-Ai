# Isolated Runner — Security Design and Message Contract

Status: DESIGN ONLY — no executable runtime is enabled.
Updated: 2026-12-28
Target: test branch `runner-isolated` and Render static origin only.

## 1. Security objectives

The runner is an untrusted-code environment. The design must assume submitted code is malicious, intentionally resource-intensive, or malformed.

The runner must not receive:
- Kelma AI cookies, access/refresh tokens, Supabase clients, user profile data, API keys, or privileged application objects.
- Authenticated application API access or a credential-bearing network bridge.
- A capability to navigate the top-level Kelma AI page, open popups, submit forms, download files, or access the parent DOM.

The runner must not be described as a hardened server sandbox. The first target is a constrained browser-local coding tool. Browser and device resource limits remain best-effort.

## 2. Origin and embedding boundary

- Keep the runner on the dedicated origin `https://kelma-ai-runner-test.onrender.com`.
- Keep the host app on the test origin `https://auth-integration-kelma-ai.kelma-ai-app.workers.dev`.
- Never place runnable assets under the Kelma app's origin or the Express API service.
- Do not add cookies, authentication, API routes, database bindings, secrets, or service bindings to the runner site.
- The parent page may embed only the reviewed runner URL. The iframe must use a restrictive sandbox. Do not combine `allow-scripts` and `allow-same-origin`.
- Keep the existing response CSP unchanged while the page is a placeholder. It intentionally blocks scripts. Any future runtime policy is a separate reviewed change and must not be deployed until its exact directives are tested.
- Do not add CORP/COOP or CORS headers by guesswork. Test their effects against the actual cross-origin iframe design first.

## 3. Minimal message protocol

The protocol is a proposal. It is not implemented.

Parent to runner:
- `INIT`: one-time handshake containing a fresh cryptographically random nonce and protocol version. It contains no credentials or user identity.
- `RUN`: request ID, allow-listed language identifier, and source text.
- `CANCEL`: request ID only.

Runner to parent:
- `READY`: protocol version and handshake acknowledgement.
- `RESULT`: request ID and bounded plain-text output.
- `ERROR`: request ID and a short, bounded plain-text error.
- `LIMIT`: request ID and a fixed reason code such as timeout, output-limit, or source-limit.

Validation requirements:
1. Accept messages only from the exact iframe `contentWindow`; reject all other `event.source` values.
2. Use a one-time nonce for the handshake, rotate it on every iframe recreation, and reject stale/replayed IDs.
3. Validate exact object shape, message type, protocol version, request ID format, language allow-list, and source/output byte lengths.
4. Never use `origin === "null"` as authentication. A sandboxed opaque origin may legitimately report a null origin; bind the channel to the exact frame window and nonce.
5. Never interpret a runner message as a parent command, URL, HTML fragment, callback name, or executable source.
6. Treat all output as text. Do not inject it into HTML or render it as trusted markup.
7. Do not use wildcard `targetOrigin` for privileged data. The runner receives no privileged data at all; choose and verify the exact origin behavior for the final sandbox configuration before implementation.

## 4. Resource and abuse controls

Initial conservative design limits (to be calibrated on low-memory Android devices before release):
- One active execution per runner frame.
- Maximum source: 64 KiB UTF-8.
- Maximum output: 64 KiB UTF-8 per run.
- Parent-enforced wall-clock timeout: 5 seconds for the first prototype.
- Maximum one outstanding run ID; reject concurrent RUN messages.
- On timeout or cancellation, terminate the worker or destroy and recreate the runner frame; do not rely on cooperative cancellation inside hostile code.
- Recreate the worker/frame after each run until state cleanup has been tested.
- Rate-limit repeated runs in the UI and provide a clear stop action.
- No persistent filesystem, IndexedDB, localStorage, Cache API, package installation, file uploads, or downloads in the first prototype.
- No network access, remote imports, package CDN, WebSocket, EventSource, or network proxy. Enforce this with CSP and tests; application-level checks alone are insufficient.
- These are best-effort browser limits, not hard CPU/RAM quotas. The browser may still become unresponsive or terminate a tab.

## 5. Runtime decision gates

### JavaScript
Arbitrary JavaScript requires an execution mechanism such as dynamic evaluation. That normally requires a CSP decision that may permit `unsafe-eval` in the isolated origin. Do not add this permission until the exact worker/iframe boundary is implemented, reviewed, and tested. A Worker by itself is not a complete security sandbox.

### Python
Pyodide must use a pinned, reviewed release and a module Worker; do not use legacy classic-worker `importScripts()` examples. Keep runtime assets self-hosted on the isolated origin where practical. Do not expose the JavaScript `js` module or browser capabilities to submitted Python code without a separate review. Verify that CSP blocks network APIs from the worker context.

### First implementation order
1. Build protocol tests and a non-executable message-handshake demo.
2. Validate iframe sandbox flags, origin behavior, nonce, source checks, message limits, and teardown.
3. Implement one language at a time in a fixed worker asset.
4. Test timeout, infinite loops, oversized input/output, forged messages, replay, worker crash, cancellation, navigation attempts, and mobile memory pressure.
5. Only then add an opt-in entry point to the test app behind a disabled-by-default flag.

## 6. Required tests before release

- Cross-origin attempt to read parent DOM and app storage.
- Attempts to send messages from an unexpected window or with a forged nonce.
- Replayed and stale request IDs.
- Invalid message shapes, language names, and malformed Unicode.
- Source and output over configured byte limits.
- Infinite loops and synchronous CPU exhaustion.
- Worker crash, frame reload, cancellation, and timeout cleanup.
- Attempts to use fetch, XMLHttpRequest, WebSocket, EventSource, dynamic imports, remote scripts, and navigation.
- HTML/script injection through result and error output.
- Multiple tabs and repeated execution.
- Low-memory mobile browser behavior, especially Android.

## 7. Current state and non-goals

- The live Render site remains a non-executable placeholder.
- The current restrictive CSP must remain unchanged until a separate reviewed runtime policy is ready.
- No JavaScript or Python runtime, worker, iframe bridge, editor, parent integration, API route, credential, or database has been added.
- No production resource or production branch is part of this work.
- No claim is made that browser-local arbitrary code execution is completely secure or has hard resource isolation.
- The final feature remains disabled until the above tests and review gates pass.

## 8. Machine-readable protocol schema

- `protocol.schema.json` defines the allowed envelope shapes for INIT, READY, RUN, CANCEL, RESULT, ERROR, and LIMIT.
- The schema is a design artifact only. The current placeholder does not load it and still executes no code.
- Runtime validation must enforce UTF-8 byte limits (not only JSON Schema character counts): source <= 65,536 bytes, output <= 65,536 bytes, and error text <= 2,048 bytes.
- Runtime validation must compare READY.nonce to the exact one-time nonce issued in INIT, bind messages to the expected frame window, and enforce request state/replay rules. JSON Schema alone cannot establish those contextual facts.
- Use a validator that supports JSON Schema Draft 2020-12. Treat format validation as enabled, and retain the explicit UUID pattern as a second check.
- Do not consider the schema validated merely because the JSON parses. Add executable schema-validation tests only after the runtime/test environment and its dependencies have been reviewed.

## 9. Dependency-free envelope test harness

- `protocol-validation.test.mjs` uses Node.js built-ins (`node:test`, `assert`, and `TextEncoder`) only; it adds no runtime dependency and does not execute submitted source.
- It checks the JSON file parses, all seven message definitions are present, exact message keys, supported types/languages/reason codes, UUID v4 shape, nonce shape, protocol version, and UTF-8 byte caps.
- The harness is a focused envelope validator, not a complete JSON Schema 2020-12 implementation. It does not prove every schema keyword is enforced.
- It does not test browser frame identity, nonce equality against a live handshake, replay state, CSP/network enforcement, worker termination, or iframe sandbox behavior. Those remain separate integration gates.
- GitHub Actions workflow `.github/workflows/runner-protocol-tests.yml` runs the test file on relevant pushes and pull requests to `runner-isolated`. A workflow result must be observed before calling the suite passed.

## 10. Browser sandbox and worker policy decision (research review)

Research references reviewed on 2026-12-28:
- MDN iframe sandbox: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe
- MDN Worker() constructor: https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker
- MDN CSP worker guidance: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy
- HTML Standard iframe sandbox rules: https://html.spec.whatwg.org/multipage/iframe-embed-object.html

Decision for the next prototype:
1. Do not use `sandbox="allow-scripts"` as the final iframe configuration until Module Worker creation and same-origin asset loading are proven in supported browsers. Without `allow-same-origin`, the framed document receives an opaque origin; its origin serializes as `null`, and origin-bound APIs/resources can behave differently.
2. Do not add `allow-same-origin` casually. It restores the runner document's own origin and some origin-bound APIs. It is only potentially acceptable because the runner is on a dedicated origin separate from the Kelma app; it must never share the app's origin, cookies, credentials, or privileged storage. The HTML Standard warning about combining `allow-scripts` and `allow-same-origin` is especially critical when the child is same-origin with its parent.
3. The current runner and parent are different origins. A later prototype may test a separate-origin iframe with the minimum sandbox tokens needed for the fixed runner shell, while relying on origin separation plus a restrictive document CSP. No final token list is approved by this document.
4. Worker policy must be configured on the worker script response itself. MDN notes that workers generally are not governed by the creator document's CSP; the worker script response needs its own Content-Security-Policy. Therefore a document-level `connect-src 'none'` alone is not evidence that worker networking is blocked.
5. Keep worker scripts fixed and self-hosted. Never create a worker from user-provided URLs or import user-selected modules. Verify worker response CSP and actual network behavior in browser DevTools before enabling any runtime.
6. Keep the current deployed placeholder CSP unchanged. The present `script-src 'none'` and `connect-src 'none'` policy remains appropriate for a page with no scripts.

Unresolved browser validation gates:
- Does the selected iframe sandbox configuration permit a same-origin module Worker to load the pinned local worker file?
- Which origin does the worker observe under each tested iframe configuration?
- Does the worker response's own CSP block fetch, XHR, WebSocket, EventSource, and remote module imports in current Android Chrome and desktop Chromium?
- Can the parent authenticate messages using exact `event.source`, a one-time nonce, and explicit request state without trusting `event.origin === "null"`?
- Can the frame be destroyed and recreated reliably after timeout/cancel?

No browser prototype, runtime code, CSP relaxation, or deployment is authorized by this research note. The answers must be recorded from real browser tests, not inferred from documentation alone.

## 11. Local two-origin browser handshake harness

A manual browser harness now exists under `runner-lab/`, outside the Render
static site's configured `runner-site/` root.

- `server.mjs` serves the parent on `127.0.0.1:4173` and the fixed frame on
  `127.0.0.1:4174`. Different ports create different origins.
- The parent accepts READY only when the event source is the exact iframe
  WindowProxy, the origin exactly matches the runner origin, the envelope is
  exact, the protocol version is supported, and the one-time nonce matches.
- The frame sends only a fixed READY message, then starts a fixed self-hosted
  module Worker that probes its own CSP by attempting a cross-origin fetch and
  remote module import. It never accepts user source or evaluates user code.
- Parent, frame, and Worker script responses have separate CSP policies. The
  parent denies Workers; the frame allows only same-origin Worker creation;
  the Worker response independently denies network connections and external
  script imports. Actual enforcement still requires manual browser inspection.
- The iframe uses `sandbox="allow-scripts allow-same-origin"` only because
  this lab deliberately serves the child from a different origin. Do not
  copy this attribute into production or use it with a same-origin child.

CI passing proves the Node test files parse and their assertions pass. The
real browser handshake and response-header inspection remain a manual gate;
they have not been run by CI or verified on Android Chrome. A successful
handshake is not proof of code integrity or a secure execution sandbox.


## 12. Fixed Worker CSP probe (manual browser gate)

A local-only fixed module Worker probe was added under `runner-lab/worker-probe.js`.
It is served only by the loopback lab server, not by Render. The iframe starts
it only after receiving a correctly shaped 43-character nonce and sending the
fixed READY message. The Worker does not receive source text, credentials, or
application data. It performs five fixed policy probes:

- cross-origin `fetch()`;
- `XMLHttpRequest`;
- `WebSocket`;
- `EventSource`;
- cross-origin dynamic module import.

The first four are expected to be blocked by the Worker script response's
`connect-src 'none'`; the remote module import is expected to be blocked by
the Worker script response's `script-src 'self'`. XHR, WebSocket, and EventSource probes include a 1.5-second
local timeout/cleanup path. The iframe also enforces a 10-second overall
watchdog for the fixed Worker: it terminates the Worker and reports a bounded
PROBE_ERROR if the full probe sequence does not finish in time. The watchdog
is cleared on a complete result or Worker error. A rejected operation without a matching CSP
violation is reported as `NETWORK_OR_OTHER_FAILURE`, not proof of CSP
enforcement. A resolved operation is `UNEXPECTEDLY_ALLOWED`.

The iframe document's CSP permits Worker creation only from its own origin.
The Worker script response carries its own CSP; do not infer Worker network
restrictions from the parent or iframe document policies. The Worker is
terminated after the five results. A result of `UNEXPECTEDLY_ALLOWED`, a
Worker startup error, or missing results is a failed manual gate.

This fixed probe does not test CPU exhaustion, memory limits, timeout or
cancellation of hostile code, or the security of arbitrary JavaScript
execution. The protocol unit tests cover only synthetic terminal-state
transitions for timeout/cancellation; they do not terminate a running
execution context. It is not an execution runtime and does not authorize
adding RUN messages, user source input, Pyodide, dynamic evaluation, or
deployment.


## 13. Frame lifecycle review (2026-12-28)

The current local parent harness creates one iframe once, captures its exact
WindowProxy and one fresh nonce in one bridge state, and does not implement
iframe teardown, recreation, or a live execution cancellation path. The bridge
state is terminal after a RUN result/ERROR/LIMIT and cannot begin another
request. Do not describe this as a reusable execution session.

A synthetic protocol test now models a replacement frame with a different
WindowProxy reference and nonce. It verifies that READY messages from the old
frame and messages carrying the old nonce are rejected, while READY from the
new frame with the new nonce is accepted. This does not implement or prove real
browser iframe recreation, teardown, worker termination, or protection against
all delayed browser events. Those remain integration gates before any runtime
is added.
