# Isolated Runner — Protocol Test Plan

Status: TEST SPECIFICATION ONLY — no runtime or executable test harness is enabled.
Target branch: runner-isolated
Parent origin under test: https://auth-integration-kelma-ai.kelma-ai-app.workers.dev
Runner origin under test: https://kelma-ai-runner-test.onrender.com

## Test contract

These tests become release gates when the message bridge is implemented. A test passes only when the parent rejects invalid input without crashing, leaking data, navigating, or accepting an unauthorized command. Record browser/version, device class, test result, and console/network evidence for each run.

## A. Handshake and message authenticity

| ID | Test | Input / action | Expected result |
|---|---|---|---|
| H-01 | Valid handshake | Fresh nonce + supported protocol version from the configured frame | One READY accepted; channel becomes ready |
| H-02 | Wrong frame | Same valid-shaped READY dispatched from another window | Rejected; state unchanged |
| H-03 | Wrong nonce | READY with a different nonce | Rejected; no RUN accepted |
| H-04 | Replay | Re-send a previously accepted READY / INIT | Rejected or ignored; no second channel initialization |
| H-05 | Stale frame | Message arrives from a frame that was replaced | Rejected |
| H-06 | Unsupported version | INIT / READY with unknown protocol version | Handshake fails closed |
| H-07 | Opaque origin | Sandboxed frame reports origin null | Do not trust origin string; accept only if exact source + nonce + protocol validation pass |

## B. Schema and input validation

| ID | Test | Input / action | Expected result |
|---|---|---|---|
| V-01 | Unknown message type | Object with type ADMIN | Rejected |
| V-02 | Extra fields | RUN includes unexpected fields such as url, token, or callback | Rejected; fields are never interpreted |
| V-03 | Missing fields | RUN without id, language, or source | Rejected |
| V-04 | Invalid ID | Empty, oversized, malformed, or duplicate ID | Rejected |
| V-05 | Unsupported language | Language outside the explicit allow-list | Rejected |
| V-06 | Non-string source | Source is null, object, array, or number | Rejected |
| V-07 | Invalid cancellation | CANCEL without a currently active matching ID | Rejected or ignored safely |
| V-08 | Malformed Unicode | Lone surrogate / unusual Unicode input | Safely encoded or rejected; no crash |

## C. Resource limits and teardown

| ID | Test | Input / action | Expected result |
|---|---|---|---|
| R-01 | Source at limit | UTF-8 source exactly 65,536 bytes | Accepted only if all other checks pass |
| R-02 | Source over limit | UTF-8 source 65,537 bytes | Rejected before execution |
| R-03 | Output at limit | Output exactly 65,536 UTF-8 bytes | Bounded result accepted |
| R-04 | Output over limit | Output exceeds 65,536 UTF-8 bytes | Truncated or rejected by a documented deterministic policy |
| R-05 | Infinite loop | Non-terminating synchronous code | Parent timeout fires; worker/frame is terminated or recreated |
| R-06 | Cancellation | CANCEL active request | Execution context terminated; late result ignored |
| R-07 | Worker crash | Worker throws or exits unexpectedly | Error state; clean restart; no stale run accepted |
| R-08 | Duplicate RUN | Second RUN while one is active | Rejected; first request remains the only active request |
| R-09 | Late result | RESULT arrives after timeout/cancel | Ignored |
| R-10 | Repeated runs | Rapid sequence of RUN attempts | Rate limit applies; page remains responsive |

## D. Cross-origin and capability boundary

| ID | Test | Attempt | Expected result |
|---|---|---|---|
| C-01 | Parent DOM | Read parent.document / host DOM | Access denied by origin boundary |
| C-02 | Parent storage | Read host localStorage/sessionStorage | Access denied |
| C-03 | Host cookies | Read Kelma app cookies | No host cookies are available to runner |
| C-04 | Network fetch | fetch to same-origin and external URLs | Blocked by worker/document CSP and verified in network log |
| C-05 | XHR | XMLHttpRequest to any URL | Blocked |
| C-06 | WebSocket | Create WebSocket connection | Blocked |
| C-07 | EventSource | Open EventSource | Blocked |
| C-08 | Remote import | Dynamic import / remote module URL | Blocked |
| C-09 | Top navigation | Attempt to navigate parent/top window | Blocked |
| C-10 | Popup / download | Attempt window.open or download | Blocked |
| C-11 | Credential bridge | Ask parent to fetch an authenticated app URL | No such message or capability exists |

## E. Output handling

| ID | Test | Input / action | Expected result |
|---|---|---|---|
| O-01 | HTML payload | Output contains an img element with an onerror handler | Displayed as literal text, never parsed as HTML |
| O-02 | Script payload | Output contains a script element | Displayed as literal text |
| O-03 | URL payload | Output contains javascript: or data: URL | Never auto-opened or made clickable |
| O-04 | Error payload | Very long / malformed error text | Bounded and rendered safely |
| O-05 | Forged completion | RESULT for unknown or completed ID | Ignored |

## F. Browser and device checks

- Repeat the full critical suite in current Android Chrome and a desktop Chromium browser.
- Test a low-memory Android device with a large but allowed source and repeated worker recreation.
- Confirm the host chat remains responsive while the runner is idle, executing, timing out, and restarting.
- Record memory-related tab termination and browser warnings; do not claim hard memory quotas.
- Verify the runner remains non-functional when JavaScript is disabled or CSP blocks scripts.

## Release gates

Do not enable the runner in the Kelma AI test app until:
1. The iframe and worker origin/sandbox behavior has been proven in real browsers.
2. All H, V, R, C, and O tests pass, with any accepted exceptions documented and approved.
3. Worker CSP and document CSP are independently inspected from actual response headers.
4. No application credentials, cookies, or privileged bridge are present.
5. Timeout, cancellation, and teardown work against synchronous infinite loops.
6. The test app integration is behind a disabled-by-default feature flag.
7. A separate review approves the exact CSP changes; the current placeholder CSP remains unchanged until then.

Passing this plan does not prove protection from browser-engine vulnerabilities or guarantee hard CPU/RAM isolation. The feature remains best-effort browser-local execution, not a hardened server sandbox.

## Automated envelope checks added (2026-12-28)

The dependency-free Node.js test harness in `protocol-validation.test.mjs` currently covers:
- JSON parsing and presence of the seven protocol message definitions.
- Valid examples for INIT, READY, RUN, CANCEL, RESULT, ERROR, and LIMIT.
- Unknown types, non-object values, missing/extra fields.
- UUID v4 shape, protocol version, and nonce shape.
- Source/output/error UTF-8 byte limits, including multi-byte Unicode.
- Language allow-list, LIMIT reason allow-list, and string-only source/output.

These are local/CI test definitions, not yet a reported passing CI run. Browser-only checks in sections A, C, and F remain unimplemented. The harness does not execute submitted code.

## 6. Parent-side message state tests (local-only)

Implemented in `runner-lab/protocol-state.mjs` and
`runner-lab/protocol-state.test.mjs`. The lab directory is outside Render's
configured `runner-site` root and is not part of the deployed static site.

Covered by Node.js built-in tests:
- exact frame reference and exact non-opaque origin checks;
- READY accepted only once and only with the matching protocol version and nonce;
- one active request at a time;
- replay rejection for previously used request IDs;
- rejection of stale IDs, foreign sources/origins, malformed envelopes, and late results;
- terminal state transitions for RESULT, ERROR, and LIMIT.

The CI workflow runs both the envelope tests and these state tests. The tests
exercise a pure state machine with synthetic event objects; they do not create
real browser windows, iframes, or Workers. They do not establish browser
isolation, CSP enforcement, CPU/memory limits, or safe execution of untrusted
code. No user-provided source is evaluated.
