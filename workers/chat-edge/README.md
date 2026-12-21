# Kelma AI — Cloudflare Chat Edge Prototype

This is an isolated experiment. It does not replace the existing Render backend and is not wired into the frontend yet.

## Scope
- Authenticated, text-only `POST /api/chat` requests.
- Supabase access-token verification.
- Gemini primary/fallback models and optional OpenRouter fallback.
- `GET /health` readiness probe.
- Image/file requests are deliberately rejected with `EDGE_FALLBACK_REQUIRED`; keep them on the current Render API.
- Web search and all existing file-processing routes remain on Render.

## Deploy to a separate Cloudflare Worker
1. Create a new Worker named `kelma-ai-chat-edge-prototype` in the Cloudflare dashboard.
2. Upload/deploy the files from `workers/chat-edge` (entry point: `src/index.mjs`).
3. Add these as **Worker secrets**, not plain text vars:
   - `GEMINI_API_KEYS` (comma-separated keys), or `GEMINI_API_KEY`
   - optionally `OPENROUTER_API_KEYS`, or `OPENROUTER_API_KEY`
4. Keep the existing model settings from `wrangler.toml`. Do not enable paid add-ons, AI Gateway billing, or paid Workers plans.
5. Test `GET https://<worker-subdomain>.workers.dev/health`. It should report `status: ok`; `providerConfigured` is true only after a provider secret is added.
6. Do not connect the frontend until the endpoint passes authenticated chat tests.

## Safety boundaries
- Never copy API keys into GitHub, source files, chat messages, or `wrangler.toml`.
- This Worker only allows the existing `auth-integration` test frontend origin.
- It requires a valid Supabase login; guest requests continue to use Render.
- Keep Render available as fallback. Do not change the Render service, its environment, or the production site as part of this prototype.
- Before frontend integration, add a client-side fallback to `https://kelma-ai-test.onrender.com/api/chat` for provider errors and unsupported payloads, and test session handling.
