# Navigation Isolation Test — Local Browser Gate

Status: IMPLEMENTED; Android Chrome manual run observed SecurityError and unchanged parent URL; final result INCONCLUSIVE because browser-console evidence was unavailable.
Target branch: runner-isolated
Scope: local-only two-origin browser lab under runner-lab/.

## Objective

Verify that the sandboxed runner frame cannot navigate the top-level parent
browsing context. This is a browser integration test, not a Node-only protocol
test and not proof that arbitrary user code is safe.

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

A future fixed probe must attempt navigation only to a dedicated, harmless
local sentinel page served by the parent lab at
`http://127.0.0.1:4173/navigation-target.html`.

- Never use an external URL.
- Never navigate to Kelma AI, Render, Cloudflare, or any production/test app.
- The sentinel page must contain only a visible fixed failure message such as
  `FAIL: top-level navigation was not blocked`; it must not load scripts,
  access storage, or perform network requests.
- The parent server must allowlist the exact sentinel path. Do not introduce a
  general static-file server or path traversal.
- The runner probe must use a fixed, hard-coded local sentinel URL. It must not
  accept a URL from query parameters, messages, or user input.
- The probe must be one-shot and report only a fixed status string. Do not
  treat a missing response as a pass.
- If navigation unexpectedly succeeds, the sentinel page itself is the visible
  failure signal. The human tester can return to the parent page afterward.
- If navigation is blocked, record the browser console evidence and the
  runner's observed outcome. Browser behavior may block without throwing a
  catchable exception, so a simple try/catch is not sufficient evidence.

## Expected outcomes

PASS requires all of the following in a real browser:

1. The runner's fixed top-navigation attempt does not replace the parent page.
2. The parent page remains visible and responsive.
3. The sentinel page is not reached.
4. The parent receives exactly one `NAVIGATION_PROBE_RESULT` from the exact
   iframe window and expected origin, with the matching nonce and outcome
   `SECURITY_ERROR`.
5. The parent confirms its iframe sandbox attribute does not include
   `allow-top-navigation` or `allow-top-navigation-by-user-activation`.
6. The parent remains active and the sentinel page is not displayed.
7. No sandbox permission was added to obtain the result.

The child report records the browser exception raised by the fixed navigation
assignment. Source/origin/nonce validation prevents an unrelated frame from
supplying the report. This avoids requiring DevTools for this narrow fixed
probe, but it is not an independent browser-console trace and does not certify
other navigation or escape paths.

FAIL:
- The sentinel page becomes the top-level page.
- The parent page URL changes as a result of the probe.
- The runner is granted a top-navigation sandbox token.

INCONCLUSIVE:
- The parent remains visible but no valid one-shot navigation result is received.
- The probe did not run, timed out, or reported an unrelated error.
- The parent sandbox attribute grants either top-navigation token.

## Recorded Android Chrome observation (2026-12-28)

The fixed probe is implemented in `runner-lab/runner.js` and was run locally from Termux in Android Chrome. The tester observed:

- the top-level address remained `http://127.0.0.1:4173/`;
- the parent page remained visible;
- the child displayed `Probe raised SecurityError`;
- the tester used a phone only and could not provide browser-console evidence.

Recorded outcome for the earlier implementation: **INCONCLUSIVE**. This observation predates the parent-validated `NAVIGATION_PROBE_RESULT` reporting added later on this branch; it does not test the updated reporting path, so repeat the local browser test before recording a new outcome. Do not promote this to PASS unless browser-provided evidence explicitly attributes the blocked navigation to the iframe sandbox. The sentinel page was not reported as the top-level page.

## Manual execution requirements

For a repeat run or a browser with DevTools available:

1. Run only `node runner-lab/server.mjs` from the repository root.
2. Open `http://127.0.0.1:4173` in Android Chrome.
3. Confirm the existing READY, parent-boundary, and Worker policy results.
4. Observe the new top-navigation probe result and browser console.
5. Confirm the parent page remains at the lab origin and the sentinel is not
   displayed as the top-level page.
6. Stop the local server with Ctrl+C.
7. Record device, browser version, observed result, and console evidence in the
   browser test report.

## Limitations

- Node tests cannot prove browser sandbox navigation enforcement.
- This test does not cover popups, downloads, form submission, self-navigation,
  redirects, browser bugs, or hostile code execution.
- A passing result applies only to the tested browser/configuration.
- No user source is accepted or executed.
- This specification does not authorize changes to the deployed Render
  placeholder, its CSP, the Kelma AI app, or production.
