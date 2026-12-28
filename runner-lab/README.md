# Local-only browser bridge protocol lab

This directory is deliberately outside `runner-site/`. Render's static site uses
`rootDir: runner-site`, so these files are not part of the deployed placeholder.

## Purpose

The pure Node.js state-machine tests verify the parent-side message acceptance rules:
- exact frame-window reference and exact non-opaque origin;
- one-time READY handshake with matching nonce;
- one active request at a time;
- request-ID replay prevention;
- rejection of stale, malformed, late, or foreign messages;
- terminal RESULT, ERROR, and LIMIT transitions.

## Run locally

Requires Node.js 22 or newer. No package installation is required:

```sh
node --test runner-lab/protocol-state.test.mjs
```

## Safety boundary

- These tests do not create an iframe, Worker, browser server, or runtime.
- They never evaluate or execute the source string carried by a RUN message.
- The state machine is a testable policy module, not a complete security sandbox.
- A matching source reference, origin, and nonce identify a frame session; they do not prove that code inside that frame is trustworthy.
- Never send credentials, API keys, cookies, or privileged capabilities to the runner.
- Do not deploy this directory or connect it to Kelma AI until real browser tests, worker-response CSP tests, resource limits, teardown, and security review are complete.
