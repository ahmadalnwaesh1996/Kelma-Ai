# Kelma AI Agent Agency — Foundation

## Purpose
Create a coordinated agency of specialist AI assistants under a central orchestration layer. This foundation is backend-only and intentionally does not alter the existing chat UI, buttons, routes, database, or production deployment.

## Initial specialist roster
- General coordinator / project manager
- Researcher
- Business and data analyst
- Software developer
- Creative designer
- Writer and translator
- Financial analyst
- Teacher / learning coach
- Security and privacy reviewer

The current code introduces a controlled specialist catalog, a model-backed planner, a dependency-aware task executor, and a server endpoint at POST /api/agency/execute. The endpoint accepts a goal, creates a plan of up to three tasks, runs at most two agents concurrently, and asks the coordinator to synthesize the available results. A dedicated user-facing agency screen is not wired yet. The request path is protected by the Cloudflare guest-proxy proof middleware; frontend integration must use the existing signed proxy flow and must never call the Render origin directly.

## Execution contract
- A plan is a bounded list of tasks with unique IDs, approved agent IDs, instructions, and explicit dependencies.
- The executor validates the plan and rejects unknown agents, missing dependencies, duplicate IDs, and dependency cycles.
- Independent tasks can run concurrently with a strict concurrency ceiling.
- A task receives only the outputs of its declared dependencies.
- One failed task blocks only tasks that depend on it; independent work can continue.
- Each agent returns text only. Tool execution, external actions, memory writes, and file/database mutations are not granted by this foundation.
- The initial endpoint is limited to two requests per 15 minutes per client IP, a maximum of three tasks per run, two concurrent agents, and a 150-second total deadline. A fully completed run makes at most five model calls (one planning call, up to three specialist calls, and one synthesis call); provider fallback behavior may add upstream attempts.
- Cancellation is propagated through an optional AbortSignal.
- Results remain in process memory; no prompts, outputs, or user content are persisted by this module.

## Next implementation stages
1. Connect specialist execution and final synthesis to request-scoped usage/cost observation before increasing limits.
2. Add explicit per-agent capability and tool permissions; require user confirmation for external or irreversible actions.
3. Add bounded shared project context, privacy rules, and optional user-controlled memory.
4. Build a dedicated agency UI without changing existing screens or controls.
5. Add durable task state only after access controls, retention, and deletion behavior are approved.
6. Run unit, integration, security, and end-to-end tests in the test environment before any release.

## Safety and rollout boundaries
- Do not merge into auth-integration or production.
- Do not deploy or run migrations as part of this foundation.
- Do not modify existing screens, controls, branding, or chat behavior.
- Do not grant agents unrestricted tools or access to secrets.
- Full tests are deferred as requested; this foundation must not be represented as production-ready until those tests pass.