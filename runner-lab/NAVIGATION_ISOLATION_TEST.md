# Navigation Isolation Test — Local Browser Gate

Status: LIMITED PASS observed in Android Chrome for the fixed local probe; not a general sandbox certification.
Target branch: runner-isolated
Scope: local-only two-origin browser lab under runner-lab/.

## Objective

Verify that the sandboxed runner frame cannot navigate the top-level parent
browsing context using one fixed, harmless local sentinel target. This is a
browser integration test, not a Node-only protocol test and not proof that
arbitrary user code is safe.

## Current configuration under review

The local parent embeds the runner with:

```html
sandbox="allow-scripts allow-same-origin"
```

The sandbox does not include `allow-top-navigation`,
`allow-top-navigation-by-user-activation`, or `allow-popups`.
The parent and runner are different origins because they use ports 4173 and
4174 respectively.

Do not add any sandbox token to make this test pass. A blocked attempt is the
expected result.

## Safe test design

The fixed probe attempts navigation only to a dedicated, harmless local
sentinel page served by the parent lab at
`http://127.0.0.1:4173/navigation-target.html`.

- Never use an external URL.
- Never navigate to Kelma AI, Render, Cloudflare, or any production/test app.
- The sentinel page contains only a visible fixed failure message; it does not
  load scripts, access storage, or perform network requests.
- The parent server allowlists the exact sentinel path. Do not introduce a
  general static-file server or path traversal.
- The runner probe uses a fixed, hard-coded local sentinel URL. It does not
  accept a URL from query parameters, messages, or user input.
- The probe is one-shot and reports only a fixed status value.

## Expected outcomes

A LIMITED PASS for this specific probe requires all of the following:

1. The runner's fixed top-navigation assignment raises `SecurityError`.
2. The runner sends one `NAVIGATION_PROBE_RESULT` with outcome
   `SECURITY_ERROR`.
3. The parent validates the exact iframe Window reference, expected origin,
   matching nonce, protocol version, exact message fields, and one-shot state.
4. The parent confirms its iframe sandbox attribute does not include
   `allow-top-navigation` or
   `allow-top-navigation-by-user-activation`.
5. The parent remains active and visible; the human tester confirms the
   sentinel did not replace the parent page.
6. No sandbox permission was added to obtain the result.

The child report is not an independent browser-console trace. This procedure
supports only the fixed navigation assignment in the tested browser and
configuration; it does not certify other navigation or escape paths.

FAIL:
- The sentinel page becomes the top-level page.
- The parent page URL changes as a result of the probe.
- The runner is granted a top-navigation sandbox token.
- The parent accepts a `REQUEST_ISSUED` result.

INCONCLUSIVE:
- The parent remains visible but no valid one-shot navigation result is
  received.
- The probe did not run, timed out, or reported an unrelated error.
- The parent sandbox attribute grants either top-navigation token.

## Recorded Android Chrome observation (2026-12-28)

The updated probe was run locally from Termux in Android Chrome. The parent
reported:

```text
PASS: browser rejected the fixed top-navigation assignment with SecurityError; exact frame, origin, and nonce verified; parent remained active; no top-navigation sandbox token is granted. Confirm the sentinel is not displayed.
```

The tester confirmed that the parent page remained visible. The sentinel did
not replace the parent page.

**Recorded outcome: LIMITED PASS for this fixed probe on this Android Chrome
session.** The report is parent-validated for source, origin, nonce, protocol
version, exact fields, and one-shot state. This does not provide an independent
browser-console trace and does not prove that all browser escape routes are
blocked.

The earlier implementation's result was recorded as INCONCLUSIVE because it
did not report the navigation outcome to the parent. That historical result
has been superseded by this updated run; it remains useful as a record of the
earlier test limitation.

## Manual execution requirements

For a repeat run or a browser with DevTools available:

1. Run only `node runner-lab/server.mjs` from the repository root.
2. Open `http://127.0.0.1:4173` in Android Chrome.
3. Confirm the READY, parent-boundary, and Worker policy results.
4. Observe the parent-validated top-navigation probe result.
5. Confirm the parent remains at the lab origin and the sentinel is not
   displayed as the top-level page.
6. Stop the local server with Ctrl+C.
7. Record device, browser version, observed result, and any console evidence
   in the browser test report.

## Limitations

- Node tests cannot prove browser sandbox navigation enforcement.
- This test does not cover popups, downloads, form submission, self-navigation,
  redirects, browser bugs, or hostile code execution.
- A passing result applies only to the tested browser/configuration.
- No user source is accepted or executed.
- This specification does not authorize changes to the deployed Render
  placeholder, its CSP, the Kelma AI app, or production.
