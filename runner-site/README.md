# Isolated runner static origin

This folder is intended to be published as the root of a separate Render Static Site.

## Deployment target
- Repository: `ahmadalnwaesh1996/Kelma-Ai`
- Branch: `runner-isolated`
- Root directory: `runner-site`
- Publish directory: `.`
- Build command: empty / no build
- Service type: Static Site only (never Web Service)
- No secrets, environment variables, APIs, Functions, or database bindings.

## Security status
The current `index.html` is a non-executable placeholder. Do not add a JavaScript runtime, worker, iframe bridge, editor, package loader, or code execution until all of the following are complete:
1. Create the separate static origin.
2. Configure response headers in Render Dashboard (the create-static-site integration does not configure custom headers).
3. Verify HTTPS, CSP, MIME types, caching, and absence of cookies/API endpoints.
4. Confirm cross-origin isolation from the Kelma AI app.
5. Threat-model and test the parent/iframe message protocol, timeout, output caps, and cancellation.

Do not deploy this folder under the Kelma AI Cloudflare Worker origin. Do not attach a custom domain or add a paid service.
