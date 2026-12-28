# Kelma AI — Capability Expansion Plan (Test Branch)

Target branch: `auth-integration`
Target preview: `https://auth-integration-kelma-ai.kelma-ai-app.workers.dev/`

## Confirmed repository inventory

| Capability | Current state in repository | Required work |
|---|---|---|
| Specialist AI agency | Foundation and dedicated screen exist; nine roles; bounded text-only task execution | Verify same-origin preview wiring, then add permissioned tools and usage metering in later stages |
| Image generation | Gemini image adapter and standalone studio added on `auth-integration`; generates PNG/JPEG/WebP output and supports prompt-based edits with one uploaded reference image | Disabled by default; requires durable account-wide spend cap and final validation |
| Image editing | Prompt-guided single-image editing foundation added through the same Gemini image endpoint; upload validation and in-memory output | Disabled by default; no persistent image storage; final validation pending |
| Video generation | No video generation integration found | Select provider, async job lifecycle, polling, output retention and cost limits |
| Video analysis | Gemini Files API upload, processing poll, analysis and best-effort remote deletion added on `auth-integration`; 15 MB clip limit | Disabled by default; authenticated access, request caps and final validation pending |
| PowerPoint export | Server-side PPTX package builder and standalone download UI added on `auth-integration` | Final validation and preview/backend wiring pending |
| Smart tutor | Standalone tutor UI and `/api/tutor/lesson` endpoint added on the test branch; supports lesson, quiz, and answer-check actions using the existing model fallback | Pending final validation; progress is intentionally session-only and is not persisted |
| Voice | Existing browser-native `SpeechRecognition` / `webkitSpeechRecognition` plus `speechSynthesis`; Arabic locale `ar-JO` | No server-side voice model integration; runtime compatibility tests deferred |
| Code execution | No sandbox execution service found | Requires isolated sandbox service, strict resource/network limits and abuse controls; do not execute code in the app server |

## Implementation order

1. **Preview wiring and safe baseline** — keep all changes on `auth-integration`; ensure the UI uses same-origin API routes and never calls the Render origin directly from browser code.
2. **Smart tutor** — foundation implemented on `auth-integration`: standalone UI, level selection, lesson generation, quiz generation, answer feedback, request limits, guest quota integration, cancellation, and no persistent learner data. End-to-end verification remains deferred.
3. **PowerPoint export** — foundation added on `auth-integration`; validate PPTX structure and Office compatibility after all feature work.
4. **Image generation and editing** — Gemini image adapter and UI added, but kept disabled pending a durable account-wide spend cap.
5. **Video analysis** — Gemini Files API upload/analyze/delete flow and UI added, but kept disabled pending a durable account-wide spend cap.
6. **Video generation** — add only after provider selection, asynchronous job handling, and explicit spend caps.
7. **Isolated code execution** — use a separate sandbox service; never run user code inside the Express process.
8. **Voice verification** — verify actual device/browser behavior and document supported fallback paths.
9. **Full validation** — unit, integration, security, and end-to-end tests after implementation is complete, as requested.

## Latest implementation note

The smart tutor is loaded as an additive frontend module (`smart-tutor-ui.js`) and calls the same-origin `/api/tutor/lesson` endpoint. The endpoint uses the existing `askGemini` provider fallback, validates input and action types, applies a dedicated rate limit plus the existing guest quota controls, aborts disconnected/expired requests, and returns text only. It does not store learner profiles, lesson history, or answers. This is implementation status, not a claim of successful end-to-end operation.

## Guardrails

- Test branch only. Do not modify `main`, production services, or production domains.
- No provider secrets in frontend code, source files, logs, or chat.
- Do not add paid providers or enable billable features without approved provider and budget limits.
- Do not claim a feature is working until it has been tested end-to-end.
- Preserve current logo, colors, screen structure, and existing controls; additions should be additive.
- No production deployment, schema migration, or permanent storage of prompts/files without a separate review.
- The final test suite remains deferred until the feature work is complete.


## PowerPoint implementation note

A test-branch-only PowerPoint foundation now includes a server-side JSON outline request using the existing AI provider, a PPTX Open XML package builder using JSZip (declared directly), a standalone sidebar entry and download flow. The endpoint limits requests, topic length, slide count and output size; it does not persist the prompt or generated file. Runtime operation and Office compatibility have not yet been tested.


## Image generation and editing foundation

An additive image studio UI and same-origin `/api/images/generate` route were added to `auth-integration`. The server uses the existing Gemini key rotation and the documented Gemini Interactions API with `gemini-3.1-flash-image`; optional source images are validated by MIME, signature and a 5 MB cap, output is validated and capped at 12 MB, and results are returned in-memory without persistent storage. The endpoint requires authentication, limits each IP to one request per day, and includes a process-local daily cap of five attempts. Crucially, `IMAGE_GENERATION_ENABLED` must be explicitly set to `true`; the feature is disabled by default and must remain off until a reliable account-wide financial spend cap and provider billing controls are reviewed. Process-local limits are not a substitute for a durable cross-instance budget. No live image API call or final test was performed.


## Video analysis foundation

A test-branch-only video analysis route and standalone UI were added. The backend accepts one MP4/WebM/QuickTime clip up to 15 MB, validates the container signature, uploads it to the Gemini Files API using resumable upload, waits for ACTIVE processing, analyzes it with the existing Gemini project key rotation, and attempts to delete the remote file in a `finally` block. Request buffers are zeroed after processing. The feature requires authentication, is disabled unless `VIDEO_ANALYSIS_ENABLED=true`, and has per-IP and process-local daily request caps. These in-memory caps are not a durable financial spend limit. No live provider request or runtime test was performed.


## Capability implementation status (28 December 2026)

- **Image studio:** UI and same-origin endpoint added. Generation and prompt-guided editing share the Gemini Interactions API image model. Source files are limited to 5 MB and checked against MIME signatures; output is capped at 12 MB and returned in memory. The endpoint requires authentication, is disabled unless `IMAGE_GENERATION_ENABLED=true`, and has one-request-per-IP-per-day plus a five-request process-local daily cap.
- **Video analysis:** UI and same-origin endpoint added. One MP4/WebM/QuickTime clip up to 15 MB is uploaded through Gemini Files API, polled until active, analyzed, then deleted remotely in a `finally` cleanup attempt. Server buffers are zeroed. The endpoint requires authentication, is disabled unless `VIDEO_ANALYSIS_ENABLED=true`, and has one-request-per-IP-per-day plus a three-request process-local daily cap.
- **Financial safety:** process-local caps are not durable account-wide budget enforcement and can reset on restarts or multiply across instances. Keep both features disabled until provider billing controls and a reliable global spend cap are reviewed. No live provider calls were made.
- **PowerPoint:** foundational PPTX generation route, module, and download UI exist; final validation is pending.
- **Voice:** source inspection confirms browser Web Speech API usage, not a dedicated server-side speech provider. Device/browser verification remains deferred.
- **Video generation and isolated code execution:** not implemented. Video generation needs provider selection and an approved spend limit; code execution needs a separately provisioned isolated sandbox and resource/network controls.

## Cloud-only free-mode safety update (28 December 2026)

- The target operating model is cloud-only: users should not need to run a local PC, GPU, or model server.
- FREE_MODE is treated as enabled unless the environment variable is explicitly set to the exact string false.
- The image-generation and video-analysis routes now fail closed whenever free mode is enabled, even if their individual feature flags are accidentally set to true. This prevents those routes from sending requests to provider APIs that may incur charges.
- To permit a later reviewed paid-mode rollout, an operator would need to explicitly set FREE_MODE=false and separately enable the relevant feature flag. Do not do this without an approved provider, billing review, and durable account-wide spend controls.
- This is a server-side safety guard only. It does not make image or video inference free, does not configure a cloud GPU provider, and does not establish that the routes are deployed or working.
- Remaining cloud-only work: verify the test service is actually tracking auth-integration; inventory each text-model provider's free-tier eligibility and quotas; add durable usage metering and account-wide caps; select a genuinely free hosted image/video inference option or leave those features unavailable; provision isolated code execution only after a no-cost hosting option and sandbox controls are verified.
- Keep production untouched. Do not add paid services, credentials, database migrations, or frontend changes as part of this safety update.

## Free-mode provider routing guard (28 December 2026)

- In free mode (the default unless FREE_MODE is exactly false), provider-adapters.js now rejects Groq and OpenRouter chat fallback requests before any outbound provider request is made.
- This prevents accidental use of a potentially billable fallback provider if the configured model or account changes. It may reduce chat availability when Gemini is unavailable; the request should fail rather than silently switch to a provider that may charge.
- Gemini remains the configured primary/fallback provider path. This code change does not verify the account's Gemini billing tier, quota, or model eligibility. The operator must confirm in the provider console that the project is on the free tier and billing is not enabled before treating Gemini usage as guaranteed free.
- This is a code-level default guard, not a deployment confirmation or an account-wide monetary guarantee. Durable quotas and usage metering remain outstanding.
- No frontend, credentials, paid services, production deployment, or database changes were made.

## Search-provider free-mode guard (28 December 2026)

- Tavily search and extract are blocked by default in free mode until a verified free quota is configured.
- Exa search is also blocked by default in free mode until a verified free quota is configured.
- This prevents the direct-search workflow from silently consuming an unverified paid search quota. Search may return unavailable while free mode is active; no replacement search provider is claimed as configured.
- Re-enable any search provider only after confirming its current account plan, quota, and billing behavior, then implement durable usage controls.


## Cloudflare Workers AI free image adapter (28 December 2026)

- Added `cloudflare-workers-ai.js` as a server-only adapter for the Cloudflare-hosted `@cf/black-forest-labs/flux-1-schnell` text-to-image model.
- The adapter requires `FREE_MODE` not to be explicitly disabled, `CLOUDFLARE_FREE_PLAN_CONFIRMED=true`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN`. It fails closed when any condition is missing.
- The image route now calls this adapter instead of Gemini. It rejects reference-image editing because this selected text-to-image route does not implement image-to-image editing.
- The feature remains disabled unless `IMAGE_GENERATION_ENABLED=true`. No Cloudflare credentials were added, no paid provider was enabled, and no live request or deployment was performed.
- The app-side daily limiter is process-local and is only an abuse throttle, not the provider's financial quota. Cloudflare documents 10,000 Neurons/day on Workers Free; requests beyond the daily free allocation fail on Workers Free. On Workers Paid, usage above the allocation is billed. Therefore, an administrator must verify the account is actually on Workers Free before setting `CLOUDFLARE_FREE_PLAN_CONFIRMED=true`. This environment flag is an explicit human attestation, not an automated billing-plan check.
- Current status: cloud adapter and route wiring are committed; account configuration, live operation, quota behavior, image-edit support, and end-to-end validation remain pending.


## Cloudflare Workers AI — free-mode text inference

- Added a text adapter using `@cf/zai-org/glm-4.7-flash`, with the documented Cloudflare REST `ai/run` messages format.
- The shared AI engine routes requests through this adapter whenever `FREE_MODE` is enabled; it does not attempt Gemini, Groq, or OpenRouter in that mode.
- The adapter requires `CLOUDFLARE_FREE_PLAN_CONFIRMED=true`, account ID, and API token. The confirmation flag is a manual operator assertion, not automatic billing-plan verification.
- Text history and system instructions are mapped to Cloudflare chat messages. Image/multimodal parts are rejected explicitly (HTTP 415) rather than silently discarded; multimodal free-model support remains pending.
- Provider quota exhaustion is surfaced as HTTP 429; no automatic paid fallback or upgrade is attempted.
- Unit tests were added for request mapping, unconfirmed-plan refusal, image rejection, and quota handling. Tests have not yet been executed in a runtime and no live provider request or deployment has occurred.
- Cloudflare currently documents 10,000 free Neurons per day on Workers Free; usage beyond the daily allocation fails on Workers Free. A Workers Paid account can incur charges above the allocation, so the account plan must be independently verified before enabling the confirmation flag. See official docs: https://developers.cloudflare.com/workers-ai/platform/pricing/ and https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/.
- Current state: adapter and routing are committed to the test branch; runtime validation, free-plan verification, credentials configuration, and live testing remain pending.

- The separate `/api/chat/stream` route was also updated: when free mode is enabled it skips Gemini/Groq/OpenRouter streaming and uses the same Cloudflare text adapter; quota/provider failures do not trigger a paid fallback.


## Free reference-image editing update

- The image adapter now selects Cloudflare-hosted `@cf/black-forest-labs/flux-2-klein-4b` for reference-image editing, using the documented multipart REST request and `input_image_0` field.
- PNG and JPEG dimensions are parsed before sending. Inputs must be strictly smaller than 512×512 pixels; unsupported formats or larger dimensions are rejected before network access. The existing image generation path remains on FLUX.1 Schnell.
- The feature still requires the same explicit free-plan confirmation and Cloudflare credentials. No live request has been sent, and no assumption is made that an account's plan has been verified.
- Cloudflare documentation confirms the model supports reference-image editing and multipart input. The model is not listed among the models requiring Workers Paid in the current restricted-model list; however, the account plan and model availability must still be checked in the user's Cloudflare dashboard before activation.
- Unit tests cover multipart field construction, model selection, input dimensions, and unsupported formats. CI validation is pending for the latest commit.


## Cloudflare multimodal video analysis research (28 December 2026)

- Cloudflare documents `@cf/cloudflare/clef-omni` as accepting embedded MP4/WebM video and audio inputs alongside text. The documented limits are up to 2 videos per request, 60 seconds per video, 16 MiB per video, and 16 MiB combined decoded audio/video; remote URLs are not accepted.
- The model is a **decision model**, not a generative chat model. It returns typed answers/probabilities for predefined `noul`, `choice`, or `score` questions; it does not produce an open-ended natural-language video summary. Therefore it is a candidate for structured video checks, not a drop-in replacement for the current Gemini free-form analysis UI.
- The model page lists unit pricing of $0.15 per million input tokens. Cloudflare Workers AI documents a 10,000-Neuron daily free allocation on Workers Free and says requests fail after the free allocation is exceeded on that plan. Clef-omni is not named in the currently documented restricted-model list, but the exact account plan and availability must be verified before activation.
- No adapter, endpoint change, UI change, credential change, or live request was made as part of this research. Keep the existing video-analysis route disabled in free mode until a genuinely free free-form video-analysis path is confirmed, or explicitly scope a separate structured-analysis mode and test its output contract.
- References: https://developers.cloudflare.com/workers-ai/models/clef-omni/ ; https://developers.cloudflare.com/workers-ai/concepts/decision-models/ ; https://developers.cloudflare.com/workers-ai/platform/pricing/ .


## Durable free-usage quota audit (28 December 2026)

- Reviewed the current `auth-integration` server routes and quota middleware after CI passed.
- Guest daily message reservations already use Supabase RPC functions and a durable database-backed reservation flow when `GUEST_DAILY_QUOTA_ENABLED=true`. The middleware fails closed when its secret or quota RPC is unavailable.
- Image generation still has a process-local daily budget (5 reservations per process) plus an Express per-IP limiter (1 request per 24 hours per process). These are abuse throttles, not a durable global usage cap; restarts or multiple instances can reset or multiply them.
- Video analysis is currently rejected in free mode before upload/provider invocation. Its in-memory budget is only relevant if the paid-mode route is deliberately enabled; do not enable it as part of free-mode work.
- The generic Express rate limiters are also process-local unless a shared store is configured. They must not be represented as account-wide or deployment-wide caps.
- Safe next step: design and test a dedicated atomic Supabase usage-reservation RPC for image generation, with a UTC daily key, a strict feature allowlist, per-feature ceilings, reservation IDs, and idempotent settle/release operations. Keep the feature disabled if the durable reservation service is unavailable. Only apply the migration after confirming the target Supabase project is the isolated test project.
- No source runtime behavior, UI, credentials, database, or deployment was changed during this audit. This entry records the verified implementation gap; it does not claim that durable image quotas are implemented.


## Supabase environment and RPC privilege audit (28 December 2026)

- Read-only Supabase organization inspection returned one project named `kelma-ai` (project ref `dpnodnnlxbjjxqmgjwuq`); no separate development project or Supabase development branches were present. The configured/default project URL in the application resolves to this same project. Treat it as production and do not apply test migrations or experimental SQL to it.
- Read-only schema and migration inspection confirmed the durable guest-message quota tables and RPC functions are already deployed in this project. This confirms the existing guest-message quota path is database-backed; it does not provide an isolated database for image-quota development.
- The image-generation route still uses an in-process budget and local rate limiter. A durable image quota remains unimplemented and must stay disabled until a separately isolated test database is available and the RPC is implemented and tested.
- Privilege inspection found `public.kelma_consume_guest_proxy_nonce(text,timestamptz)` currently reports EXECUTE for `anon` and `authenticated`, in addition to `service_role`. Those roles do not have USAGE on the `private` schema, so this inspection does not establish that they can successfully consume nonces; nevertheless, the function's EXECUTE grant is broader than intended and should be explicitly revoked in a reviewed follow-up migration. Do not run that migration against the only available project as part of this test-branch work.
- Supabase security checks reported one warning: leaked-password protection is disabled. This is an existing Auth configuration warning, not changed during this work.
- Supabase docs emphasize that Postgres grants control object reachability separately from RLS, and function EXECUTE grants should be limited to intended roles: https://supabase.com/docs/guides/api/securing-your-api.
- This audit used read-only project, schema, migration, function privilege, and security-issue inspection. No SQL writes, migration application, project creation, credentials changes, runtime changes, UI changes, or deployment occurred.

## Source-to-documentation consistency audit (28 December 2026)

- A direct source inspection confirms that `POST /api/images/generate` calls `requestCloudflareImage` from `cloudflare-workers-ai.js`; it does not call the legacy `requestGeminiImage` helper in `image-generation.js`.
- The image route requires an authenticated user, `IMAGE_GENERATION_ENABLED=true`, `CLOUDFLARE_FREE_PLAN_CONFIRMED=true`, and Cloudflare account credentials. It refuses the request when `FREE_MODE=false`; it returns an explicit unavailable response when required configuration is missing.
- The route's additional five-request daily budget is process-local (`createImageBudgetGuard` in `image-generation.js`). It resets on process restart and is not a durable account-wide or financial spend cap. The separate per-IP limiter is also not a cross-instance global budget.
- Therefore, the Cloudflare flag is an operator assertion, not proof that the account is eligible for free inference or that no billing can occur. Keep image generation disabled until account plan and quota are independently verified and durable global usage controls exist. Never add credentials or send a live provider request as part of this audit.
- No image credentials, environment variables, provider calls, database changes, frontend changes, or deployments were made.
- CI for commit `83a105d6640fc24f14dd930950076519b293e66e`, workflow run #2425, completed successfully: automated tests/dependency audit/syntax checks, CodeQL analysis, and PostgreSQL migration/concurrency tests all passed. This validates the tested repository checks, not production deployment or end-to-end feature operation.

## Agency, tutor, and PowerPoint free-mode routing audit (28 December 2026)

- Source inspection confirms the agency planner, each agency worker, final agency synthesis, the standalone tutor endpoint, and PowerPoint content generation all call the shared `askGemini` engine.
- The shared engine is configured with `requestFreeProvider: requestCloudflareText` and `isFreeMode: () => process.env.FREE_MODE !== "false"`. Thus, in free mode these text workflows are intended to route through Cloudflare Workers AI rather than Gemini, Groq, or OpenRouter. This is source-level verification only; no live provider request was made.
- The agency currently allows up to three planned tasks, up to two concurrent workers, plus a planner call and a final synthesis call. One API request can therefore trigger multiple inference calls while guest quota middleware counts the request at the API boundary. Per-IP rate limits and provider-side free quota are separate controls; they are not a durable account-wide financial budget.
- Tutor and PowerPoint endpoints also use guest quota middleware and per-endpoint rate limiting. PowerPoint file assembly itself is local JSZip work after text generation; it does not require a paid file-generation provider.
- Keep `FREE_MODE` enabled and do not configure a paid fallback. Cloudflare free-plan eligibility, account-level quota behavior, and the active service's environment variables still require independent verification before claiming live availability.
- The current test service's Render branch was previously observed pointing at `ai-agent-agency-foundation`, not `auth-integration`; therefore commits on this branch are not proof that the test URL is running these changes.
- No runtime source, user interface, database, credentials, service configuration, or deployment was changed during this review.

## Video, voice, and code-execution capability audit (28 December 2026)

- Video analysis source exists, but `POST /api/video/analyze` explicitly returns HTTP 503 whenever `FREE_MODE` is not `false`, or `VIDEO_ANALYSIS_ENABLED` is not `true`. When enabled, it uploads the video to Gemini Files API, processes it with Gemini, and attempts remote deletion in a `finally` block. It is therefore deliberately unavailable in free mode; it is not a verified free feature.
- The video budget is process-local (default three per UTC day) and is not a durable global quota. The route requires an authenticated user, validates file type/signature and a 15 MiB maximum, and clears the in-memory upload buffer after processing.
- Browser voice input/output is implemented through Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition` and `speechSynthesis`) in `app.js`. This is browser/device-dependent and does not constitute server-side speech recognition, a hosted voice model, or a guaranteed cross-browser voice service.
- The recursive repository source tree contains no dedicated sandbox/code-execution implementation or isolated execution service. Do not advertise safe arbitrary code execution as available.
- No free-form video-generation implementation was found in the reviewed source paths; do not advertise video generation as implemented.
- These are source inspections only. No video or voice provider request was made, no code was executed in a user-facing sandbox, and no credentials or service settings were changed.

## Search and file-processing free-mode audit (28 December 2026)

- Tavily search explicitly rejects requests while `FREE_MODE` is enabled. Exa's `searchExa` adapter independently rejects free-mode requests with HTTP 503 until a verified free quota is configured. `searchWithProviders` may schedule both adapters, but both fail closed; it does not switch to a paid provider. Tavily page extraction returns `null` in free mode.
- No verified free search provider is wired into `POST /api/search`; therefore direct web search is not currently available in the all-free configuration. Do not describe it as operational in free mode.
- PDF text extraction, DOCX raw-text extraction, TXT reading, and XLS/XLSX parsing run locally in the server using installed libraries. These paths do not require a remote AI provider, subject to existing authentication, upload, parser, and size limits.
- Image OCR and scanned-PDF OCR call the shared `askGemini` engine. In free mode that engine routes to the Cloudflare text adapter, which rejects inline image/multimodal parts with HTTP 415 rather than silently dropping them. Thus image OCR and scanned-PDF OCR are not currently functional in free mode, even though the routes and UI exist.
- The local text extraction path remains usable, but any later AI analysis of extracted text is still subject to Cloudflare free-plan confirmation, account quota, and model availability. No free-plan eligibility or live provider operation was verified in this source audit.
- No code, UI, database, credentials, environment variables, or deployment were changed in this audit.

## Local Arabic OCR feasibility review (28 December 2026)

- The current server runtime requirement is Node.js >=18, which satisfies the documented Node.js minimum for current Tesseract.js releases.
- Tesseract.js is a WebAssembly wrapper for Tesseract and supports Node.js workers. Its own documentation explicitly says it does not support PDF input; it is therefore a candidate for image OCR only, not a complete scanned-PDF solution.
- Tesseract.js downloads language traineddata on first use unless configured with local paths. The project documentation describes language data as one of the largest downloads (commonly around 2 MB, with some models substantially larger) and recommends caching it. A hosted deployment must not rely on an unverified external CDN at request time if availability and reproducibility are required.
- Tesseract's Arabic language data is available in the official tessdata repositories. The repository states that the data is Apache-2.0 licensed; the fast models are designed for faster recognition with a likely accuracy trade-off versus best models.
- Tesseract.js creates a worker thread and runs WebAssembly. Its suitability under the existing Render Free 512 MB memory ceiling has not been benchmarked. Concurrent uploads, image dimensions, decompression, worker lifetime, and CPU time need explicit limits and tests before enabling it.
- A scanned-PDF path would additionally require safe PDF page rasterization (including page-count, pixel-count, timeout, and memory limits). Tesseract.js itself does not provide this. No PDF rasterizer or native canvas dependency should be added until compatibility with the deployment runtime and resource impact are demonstrated.
- Decision: do not add Tesseract.js or a PDF rasterizer yet. First run an isolated proof-of-concept with Arabic and mixed Arabic/English sample images, verify offline/local traineddata packaging, benchmark peak RSS and processing time on the actual target runtime, and test worker termination on success, failure, timeout, and client disconnect. Keep image/scanned-PDF OCR fail-closed in free mode until those checks pass.
- References reviewed: Tesseract.js README and performance/local-installation documentation; official Tesseract tessdata and installation documentation. This is a feasibility review, not a claim that OCR has been implemented or tested.


## Browser-local code execution feasibility review (28 December 2026)

- The current recursive source tree contains no dedicated isolated code-execution implementation. This review evaluates a browser-local alternative; it does not add or enable a code runner.
- Pyodide is CPython compiled to WebAssembly and is documented to run in browsers. It supports many pure-Python packages and selected packages with compiled extensions. Its project is licensed under MPL-2.0, which permits commercial use subject to the license's file-level source-disclosure and notice conditions.
- Pyodide can run in a module Web Worker. The official documentation recommends this for long-running Python work so execution does not block the page UI. This is a client-side runtime, not a hosted Linux container, and it does not provide general Linux processes, arbitrary native extensions, or a dependable multi-language environment.
- Web Workers have a separate global context and no direct DOM access, but they are not a complete security boundary against all resource exhaustion or browser vulnerabilities. User code must never receive application access tokens, Supabase credentials, privileged postMessage capabilities, or authenticated application objects.
- MDN notes that worker scripts have their own CSP context and that accepting untrusted worker script URLs is risky. MDN also warns that combining iframe sandbox allow-scripts with allow-same-origin for same-origin content can defeat the sandbox. A future design must use fixed, reviewed worker assets and, if rendering user-generated HTML, a separately-originated sandboxed preview with a narrowly scoped message protocol; do not run arbitrary user HTML in the main Kelma origin.
- Proposed limited MVP, subject to separate implementation review: Python through a pinned Pyodide release in a dedicated module worker, and JavaScript through a separate restricted execution context. Keep the runner local to the user's browser, with explicit execution timeout, output-size cap, source-size cap, worker termination/recreation, no implicit network access or credential bridge, and a clear notice that browser resource limits vary by device.
- Do not describe this as secure arbitrary-code hosting or a full IDE. Browser-local execution consumes the user's device resources and requires downloading runtime assets; package installation may require network access and can be slow. A browser worker alone does not guarantee hard CPU/memory quotas.
- Decision: this is the most promising no-server-compute path for a constrained free coding playground, but no code has been added, no dependencies changed, no deployment made, and no user code executed. Before implementation, design the worker/message boundary and tests for timeouts, infinite loops, oversized output, worker crashes, malicious HTML preview, and mobile-device memory pressure.
- References: Pyodide browser usage and Web Worker documentation; Pyodide repository/license; MDN Web Workers, Worker constructor security considerations, CSP worker behavior, and iframe sandbox guidance.


## Code-runner integration blockers found in the current branch (28 December 2026)

- `server.js` configures Helmet with its default Content Security Policy and only overrides `crossOriginResourcePolicy`. Helmet's default CSP uses a same-origin policy for scripts and workers unless explicitly changed. Therefore, the current branch has no verified allowance for loading a Pyodide module worker/runtime from a third-party CDN.
- Current Pyodide stable documentation requires a module-type worker; the old classic-worker `importScripts()` integration is not supported. A future implementation must not copy older classic-worker examples.
- Loading Pyodide's runtime from jsDelivr would require an explicit CSP decision for module imports and the runtime's supporting assets. Prefer pinning an exact release and self-hosting its static runtime assets where practical; do not weaken the site's global CSP broadly just to make the prototype load.
- A same-origin worker is not a security sandbox for arbitrary JavaScript: it can potentially make same-origin requests. A browser-local runner must not be described as safe for hostile code until a separate-origin isolation design, narrow message protocol, resource termination strategy, and CSP are in place.
- No changes were made to Helmet/CSP, `index.html`, runtime assets, dependencies, or worker files during this review. No user code was executed.
- References: Pyodide stable Web Worker documentation (module worker requirement); MDN `worker-src` and `Worker()` documentation (CSP and worker loading); Helmet default CSP documentation/source should be checked against the exact installed version before any policy edit.


## Proposed isolated runner architecture (design gate, not implementation) (28 December 2026)

### Boundary
- Host application: `kelma-ai.pages.dev` and its authenticated API remain completely outside the execution path. The runner receives only source text and a generated request ID; never forward cookies, bearer tokens, Supabase client objects, user profile data, API keys, or app capabilities.
- Runner origin: a separately deployed static origin dedicated to code execution, with no authentication cookies, no API routes, no service bindings, and no shared storage with Kelma AI. This origin is a prerequisite, not yet provisioned. Do not host arbitrary code in the existing Kelma app origin or the API server.
- Preview: if HTML/CSS preview is later supported, render it only in a sandboxed iframe. Do not inject user HTML into the Kelma document. Do not combine `allow-scripts` and `allow-same-origin` on a same-origin frame. Keep forms, popups, downloads, and top navigation disabled.

### Message contract
- Parent-to-runner messages: `{type: 'RUN', id, language, source}` and `{type: 'CANCEL', id}` only. Validate exact message shape, language allow-list, ID format, and source length before dispatch.
- Runner-to-parent messages: `{type: 'READY'}`, `{type: 'RESULT', id, output}`, `{type: 'ERROR', id, message}`, `{type: 'LIMIT', id, reason}`. Never accept executable code, URLs, HTML, or callback names from the runner as parent commands.
- Use a cryptographically random per-frame nonce for handshake, verify `event.source` is exactly the iframe window, reject stale IDs and unexpected message types, and cap serialized message sizes. Because an opaque-origin sandbox may report origin `null`, do not treat `origin === 'null'` as authentication; bind the channel to the exact iframe `contentWindow` and one-time nonce. Do not send privileged information to the frame.

### Runtime controls and known limits
- JavaScript and Python runtimes must be pinned and self-hosted on the dedicated runner origin where possible. Pyodide must use a module worker; do not use legacy classic-worker `importScripts()` examples.
- Apply wall-clock timeout in the parent and terminate/recreate the worker or frame on timeout. Cap source bytes, output bytes, message frequency, and concurrent runs. These are best-effort browser controls, not hard memory/CPU quotas; the browser/device can still terminate a tab or consume resources.
- Start with no package installation, no filesystem persistence, no network bridge, no file upload, no external process, and no shared memory. Add libraries only through an explicit pinned allow-list after review.
- Python and JavaScript are the only proposed MVP languages. No claim of Linux shell, native packages, multi-language IDE, server-side execution, or protection against browser-engine vulnerabilities.

### Release gates
1. Provision and verify a dedicated no-cookie runner origin and its response headers before writing the parent integration.
2. Threat-model the origin, iframe sandbox flags, CSP, worker loading, navigation, and message channel; review with automated tests.
3. Test cross-origin storage/cookie isolation, attempted access to parent DOM and app endpoints, forged messages, oversized source/output, stale run IDs, infinite loops, worker crashes, cancellation, and mobile memory pressure.
4. Only after these pass, add a user-invoked entry point to the existing tools/attachment area without changing existing controls or default chat behavior.
5. Keep the feature hidden/disabled until the isolated test deployment is verified. Never deploy to production as part of this work.

### Current decision
- This architecture is a design proposal only. The dedicated runner origin does not yet exist and cannot be provisioned from the currently available GitHub/Render actions without separate hosting setup. No runtime/UI/CSP/dependency changes were made, and no code execution occurred.
- Relevant platform guidance: Pyodide module-worker requirement; MDN iframe sandbox and `postMessage` validation guidance; MDN Worker CSP loading rules.


## Free isolated-runner hosting decision (28 December 2026)

### Preferred hosting target: a separate Cloudflare Pages project
- Use a dedicated static Pages project (proposed project name: `kelma-ai-runner-test`) with a distinct `*.pages.dev` origin. Keep it separate from the existing `kelma-ai` Worker project and from the Render API service.
- The runner must be built and deployed from a dedicated repository or an isolated deployment source that is not included in the existing Worker's static-assets directory. The current `wrangler.json` serves the repository root (`assets.directory: "."`); therefore, do not add a runnable `runner-site/index.html` to this repository and assume it is isolated. It could be served under the main Kelma origin when the existing Worker is deployed.
- Prefer Cloudflare Pages static assets only: no Pages Functions, Worker bindings, database, KV, secrets, API routes, or authentication. Pages supports a `_headers` file for static response headers, including a narrowly scoped Content-Security-Policy. Verify actual deployed response headers with an HTTP inspection before embedding the runner.
- Start with a test-only parent allow-list for `https://auth-integration-kelma-ai.kelma-ai-app.workers.dev`. Do not allow the production domain until the test runner is reviewed and the user explicitly requests production integration.
- Pages documents a 100-project account limit; the account's remaining capacity and ability to create a new project have not been checked. No project has been created, and no deployment or billing change has occurred.

### Why GitHub Pages is not the preferred host
- GitHub Pages is available on GitHub Free for public repositories, but GitHub's official usage policy says Pages is not intended or allowed as free web hosting for a site primarily facilitating commercial transactions or providing commercial SaaS. Since Kelma AI is intended to become a SaaS product, do not rely on GitHub Pages for this runner.

### Runner response-header baseline to validate
- `Content-Security-Policy: default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'none'; img-src data:; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors https://auth-integration-kelma-ai.kelma-ai-app.workers.dev`
- This is a starting policy for a static, JS-only prototype, not a final approved policy. It deliberately permits dynamic JS execution only on the isolated runner origin; no arbitrary network connections are permitted. If/when Pyodide is added, re-evaluate WASM, module-worker, package-loading, and MIME requirements without enabling general network access.
- Do not use `X-Frame-Options: DENY` on the runner if it must be embedded; rely on the explicit CSP `frame-ancestors` allow-list and verify browser behavior. Do not add `Access-Control-Allow-Origin: *`.

### Next implementation gate
1. Obtain a dedicated Cloudflare Pages project on the free plan, using a separate deployment source; this requires an explicit hosting setup action and has not been performed.
2. Deploy a non-executable placeholder first and inspect HTTPS, MIME types, cache headers, CSP, frame embedding, and absence of cookies/API endpoints.
3. Only after those checks, add a minimal JavaScript worker runtime and protocol tests; integrate it into the test app behind a disabled-by-default feature flag.
4. Keep Python/Pyodide, HTML preview, file upload, package installation, and all network access out of the first prototype until separately threat-modeled and tested.

### Official documentation reviewed
- Cloudflare Pages custom headers: https://developers.cloudflare.com/pages/configuration/headers/
- Cloudflare Pages project limits: https://developers.cloudflare.com/pages/platform/limits/
- GitHub Pages limits and SaaS restriction: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- GitHub Pages availability for public repositories on GitHub Free: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

Decision: Cloudflare Pages is the preferred no-compute-cost candidate for a separate static runner origin. This is not a guarantee of unlimited usage or permanent free terms. No hosting project, DNS, code runtime, app integration, or production resource was changed.


## Hosting preflight result (28 December 2026)

- The connected GitHub account currently exposes only the existing `ahmadalnwaesh1996/Kelma-Ai` repository; no separate runner repository is available yet.
- The connected Render workspace currently has no static-site services. The existing test API service is not a suitable execution origin and must not be repurposed.
- The available GitHub integration supports file/branch/commit operations in an existing repository but does not expose repository creation. The available Cloudflare integration does not expose Pages project creation. Therefore, do not place executable runner files in this repository: its root is also the Cloudflare Worker static-assets directory (`wrangler.json` uses `assets.directory: "."`), and those files could be served from the Kelma AI origin, defeating the origin-isolation requirement.
- No hosting service or repository was created. No code, app UI, CSP, secrets, DNS, or production settings were changed.

### Required one-time setup before implementation can continue
- Create a new, empty public repository named `kelma-ai-runner` under the same GitHub account (public visibility is suitable because the runner source contains no secrets), or provide an already existing dedicated repository.
- Then connect that repository to a new Cloudflare Pages project using the free static-site plan, with no Functions, bindings, secrets, or custom domain. A `pages.dev` hostname is sufficient for the test phase.
- Once the separate repository exists and is accessible, continue by adding the static runner, strict response headers, protocol tests, and test-only embedding. Keep production excluded.

This is a genuine isolation prerequisite, not a feature limitation that can safely be bypassed by placing the runner under a subdirectory of the current repository.


## Alternative isolated static origin using Render (28 December 2026)

A new GitHub repository is not strictly required if using Render Static Sites:
- Render Static Sites support a Git repository, a selected branch, and a `rootDir` subdirectory. A future dedicated branch (for example `runner-isolated`) can contain the source tree and a dedicated `runner-site/` folder; a Render Static Site can publish only that folder using `rootDir: "runner-site"` and `publishPath: "."`. This gives the runner its own `*.onrender.com` origin, distinct from the Kelma AI Cloudflare origin.
- Static sites have no compute-instance charge and do not spin down. On the Hobby workspace, the current published allowance is 5 GB outbound bandwidth and 500 standard build minutes/month shared across the workspace. If no payment method is attached, exhausting free workspace allowances suspends free services / pauses new builds rather than silently upgrading to paid. Traffic/builds still count against shared allowances; do not describe the service as unlimited.
- Render Static Sites support custom response headers configured in the Render Dashboard. The currently available Render create-static-site action does not expose custom response-header configuration, so a human Dashboard step is required to set and verify CSP before any executable code is hosted.
- Proposed initial header policy should be configured only after reviewing the final parent origin and frame behavior. At minimum: strict `Content-Security-Policy` with `default-src 'none'`, self-only script/worker sources, `connect-src 'none'`, and a narrowly scoped `frame-ancestors` for the test app; `X-Content-Type-Options: nosniff`; `Referrer-Policy: no-referrer`; and `Permissions-Policy` disabling camera, microphone, geolocation, and payment. Validate browser compatibility and the exact iframe sandbox before finalizing values.
- This approach avoids the need to create a second GitHub repository, but it still requires a dedicated branch/folder, a new Render Static Site, and manual header verification. Do not create/deploy that service until explicitly authorized; no service has been created.

Official references reviewed:
- Render static site deployment and root directory: https://render.com/docs/static-sites
- Render custom response headers: https://render.com/docs/static-site-headers
- Render free static hosting allowances and no compute charge: https://render.com/hosting/static-sites
- Render free service and bandwidth/build allowance behavior: https://render.com/docs/free

Decision update: Prefer a separate Render Static Site on a dedicated branch and subdirectory as the simpler path to a separate test origin. The separate-repository requirement is optional, not mandatory. This is static hosting only; it does not provide a server-side sandbox and is not yet safe to execute arbitrary code until the headers, origin isolation, iframe sandbox, and runtime protocol are tested.


## Render isolated runner static site created (28 December 2026)

- Created Render Static Site `kelma-ai-runner-test`, service ID `srv-dcp8jcsipgvc739vdhng`.
- URL: `https://kelma-ai-runner-test.onrender.com`.
- Repository: this repository; branch `runner-isolated`; rootDir `runner-site`; publishPath `.`; empty build command; autoDeploy disabled.
- Initial deploy `dep-dcp8jcsipgvc739vdi70` reached Render status `live` at 2026-12-28T16:09:32Z.
- The deployed content is only a static placeholder. It does not include JavaScript execution, Pyodide, an iframe bridge, or a code editor.
- URL could not be independently fetched from the current verification environment, so HTTP response/body and security headers are not claimed as verified.
- Before adding executable code, manually configure and verify Render Dashboard > service > Headers. Initial placeholder policy should include: `Content-Security-Policy: default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'none'; connect-src 'none'; img-src 'none'; style-src 'none'; frame-ancestors https://auth-integration-kelma-ai.kelma-ai-app.workers.dev`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: no-referrer`; `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`. Do not add `X-Frame-Options: DENY` because the planned test embedding is cross-origin and is instead restricted using CSP `frame-ancestors`.
- This CSP is only for the current no-script placeholder; it must be deliberately revised and retested when a self-hosted module worker/runtime is introduced. Do not loosen it pre-emptively.
- No custom domain, paid add-on, API key, database binding, or production change was made.
