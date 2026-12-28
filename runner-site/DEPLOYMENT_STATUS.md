# Isolated runner deployment status

Updated: 2026-12-28

## Test-only hosting

- Render Static Site: `kelma-ai-runner-test`
- Service ID: `srv-dcp8jcsipgvc739vdhng`
- URL: https://kelma-ai-runner-test.onrender.com
- Repository: `ahmadalnwaesh1996/Kelma-Ai`
- Branch: `runner-isolated`
- Root directory: `runner-site`
- Publish directory: `.`
- Latest confirmed deployment: `dep-dcp8jcsipgvc739vdi70`
- Deployed commit: `4fd1a934975798d067fa09028591d4465e66e688`
- Render reports the service as `not_suspended` and the deployment as `live`.
- Auto-deploy is disabled. Do not assume later Git commits are published automatically.

## Response headers configured in Render Dashboard

The operator reported a successful save of these entries:

1. Path `/static/*`, `Cache-Control: public, max-age=604800`
2. Path `/*`, `Content-Security-Policy: default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'none'; connect-src 'none'; img-src 'none'; style-src 'none'; frame-ancestors https://auth-integration-kelma-ai.kelma-ai-app.workers.dev`
3. Path `/*`, `X-Content-Type-Options: nosniff`
4. Path `/*`, `Referrer-Policy: no-referrer`
5. Path `/*`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`

Important: dashboard save confirmation is not independent verification of the actual HTTP response headers. Verify the response headers over HTTPS before adding executable assets or embedding this origin. The current CSP intentionally blocks all scripts and is suitable only for the non-executable placeholder.

## Current security state

- The published page is a static, non-executable placeholder.
- It accepts no user source code and executes nothing.
- No runtime, worker, iframe bridge, editor, package loader, API endpoint, database binding, environment secret, or authentication integration has been added.
- No production domain or production service is involved.

## Remaining release gates

1. Independently inspect actual HTTPS response headers, including the CSP and all four security headers.
2. Verify MIME types, TLS, cache behavior, no cookies, and no API endpoints.
3. Review the exact iframe sandbox and cross-origin message protocol before any parent integration.
4. Threat-model and test forged messages, source/output caps, timeout, cancellation, worker crashes, navigation attempts, and mobile resource pressure.
5. Only after review, design a minimal runtime. Do not loosen the current placeholder CSP prematurely.

The runner remains disabled until all gates are reviewed and tested.


## Independent HTTP header scan (28 December 2026)

The operator supplied a HeaderScan.dev report for `https://kelma-ai-runner-test.onrender.com/`:

- Header score: 100/100, status Passed.
- Final HTTP status: 200; zero redirects.
- HTTPS, HSTS, CSP, X-Content-Type-Options, Referrer-Policy, and framing protection passed.
- Permissions-Policy was present (the scanner redacted its values).
- No `Set-Cookie` header was present in the final response.
- Cache-Control and a revalidation header were detected.
- No Access-Control-* headers were received.
- Cross-Origin-Opener-Policy and Cross-Origin-Resource-Policy were reported missing as informational items.

Interpretation and limits:
- This is strong independent evidence that the deployed placeholder response has the expected baseline security protections.
- The report does not expose the exact CSP or Permissions-Policy values, so it does not independently confirm every directive/value against the intended configuration.
- The missing COOP/CORP items are informational, not failed checks. Do not add `Cross-Origin-Resource-Policy: same-origin` without testing the intended cross-origin iframe embedding, because it may block that use.
- The scanner report is evidence for the current non-executable placeholder only. It does not validate a future JavaScript/Pyodide runtime, worker policy, iframe message protocol, or code-execution security.

Next gates:
1. Capture/inspect the scanner's unredacted raw response headers (or another trusted raw-header view) and compare exact CSP and Permissions-Policy values.
2. Keep the current restrictive CSP and placeholder unchanged until a separately reviewed runtime policy is ready.
3. Then threat-model and test the iframe/worker architecture before implementation or app integration.
