# Kelma AI — Capability Expansion Plan (Test Branch)

Target branch: `auth-integration`
Target preview: `https://auth-integration-kelma-ai.kelma-ai-app.workers.dev/`

## Confirmed repository inventory

| Capability | Current state in repository | Required work |
|---|---|---|
| Specialist AI agency | Foundation and dedicated screen exist; nine roles; bounded text-only task execution | Verify same-origin preview wiring, then add permissioned tools and usage metering in later stages |
| Image generation | No generation API or provider adapter found | Select provider/model, define spend limits, add server-side adapter and UI |
| Image editing | No editing API or adapter found | Add image input validation, provider adapter, output storage and UI |
| Video generation | No video generation integration found | Select provider, async job lifecycle, polling, output retention and cost limits |
| Video analysis | No dedicated video-analysis endpoint found | Add safe upload/size limits, extraction strategy and model adapter |
| PowerPoint export | Existing chat suggestions mention presentation outlines, but no PPTX generator found | Add PPTX generation library, templates, file download and cleanup |
| Smart tutor | Teacher specialist exists in agency; no standalone tutor workflow or endpoint found | Add learner profile controls, lesson flow, quizzes, feedback and progress persistence only with explicit retention rules |
| Voice | Browser-dependent speech-related code exists | Verify supported browsers/devices and graceful fallback |
| Code execution | No sandbox execution service found | Requires isolated sandbox service, strict resource/network limits and abuse controls; do not execute code in the app server |

## Implementation order

1. **Preview wiring and safe baseline** — keep all changes on `auth-integration`; ensure the UI uses same-origin API routes and never calls the Render origin directly from browser code.
2. **Smart tutor** — implement a focused learning workflow using the existing model provider first, with no extra paid provider requirement.
3. **PowerPoint export** — generate downloadable PPTX files from user-approved content; use bounded file sizes and cleanup.
4. **Image generation and editing** — choose a provider only after pricing, data handling, and API availability are confirmed; keys remain server-side.
5. **Video analysis** — support bounded uploads and asynchronous processing.
6. **Video generation** — add only after provider selection, asynchronous job handling, and explicit spend caps.
7. **Isolated code execution** — use a separate sandbox service; never run user code inside the Express process.
8. **Voice verification** — verify actual device/browser behavior and document supported fallback paths.
9. **Full validation** — unit, integration, security, and end-to-end tests after implementation is complete, as requested.

## Guardrails

- Test branch only. Do not modify `main`, production services, or production domains.
- No provider secrets in frontend code, source files, logs, or chat.
- Do not add paid providers or enable billable features without approved provider and budget limits.
- Do not claim a feature is working until it has been tested end-to-end.
- Preserve current logo, colors, screen structure, and existing controls; additions should be additive.
- No production deployment, schema migration, or permanent storage of prompts/files without a separate review.
- The final test suite remains deferred until the feature work is complete.
