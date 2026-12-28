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
