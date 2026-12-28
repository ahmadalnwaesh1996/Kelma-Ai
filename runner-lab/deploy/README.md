# Separate Cloudflare Pages preview for the fixed runner lab

This package is separate from Kelma AI production. It publishes only the fixed-message browser lab, not a user-code execution runtime.

## Architecture

Create two separate Cloudflare Pages projects from this repository and branch **runner-cloudflare-preview**:
- Parent project serves the parent page.
- Runner project serves the isolated frame and fixed diagnostic Workers.

The projects must have different HTTPS origins. Do not use the same hostname or custom domain for both.

## Build configuration

For both projects, leave the repository root directory blank.

Parent project:
- Production branch: runner-cloudflare-preview
- Build command: node runner-lab/deploy/build.mjs parent
- Build output directory: runner-lab/deploy/dist-parent

Runner project:
- Production branch: runner-cloudflare-preview
- Build command: node runner-lab/deploy/build.mjs runner
- Build output directory: runner-lab/deploy/dist-runner

Set these environment variables on both projects:
- PARENT_ORIGIN: exact parent Pages origin, e.g. https://parent-project.pages.dev
- RUNNER_ORIGIN: exact runner Pages origin, e.g. https://runner-project.pages.dev

The examples are placeholders. Create the projects to obtain their actual hostnames, then configure the variables. The build fails if an origin is missing, non-HTTPS, contains a path, points to localhost, or matches the other origin.

## Android browser test

After both projects are separately deployed:
1. Open the parent project's HTTPS URL in Android Chrome.
2. Confirm READY is accepted and the fixed policy/navigation probes report.
3. Confirm the sentinel page is not displayed and the parent remains open.
4. Start the Worker lifecycle observation, then recreate the isolated frame.
5. Record the exact result. No heartbeat means channel silence during the 2.5-second window; it does not prove Worker termination.

Stop on FAIL, unexpected access, unexpected CSP allowance, or an inconclusive browser result. Do not test user-submitted code.

## Safety boundaries

- This is a separate test branch and two separately configured Pages projects.
- Do not connect either project to the production Kelma AI Pages project.
- Do not add production secrets or API bindings; this lab needs none.
- A successful test is not approval to merge, enable a runner, or deploy to production.
- Review deployed response headers before interpreting a browser PASS.
