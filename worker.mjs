const COOKIE_NAME = "kelma_guest";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90;
const PROOF_MAX_AGE_SECONDS = 30;

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value) {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function importHmacKey(secret) {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("GUEST_QUOTA_SECRET must contain at least 32 characters.");
  }
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function deriveHmacKey(masterKey, label) {
  const material = await crypto.subtle.sign("HMAC", masterKey, new TextEncoder().encode(label));
  return crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function sign(key, value) {
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return bytesToBase64Url(new Uint8Array(signature));
}

async function verify(key, value, signature) {
  try {
    return await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlToBytes(signature),
      new TextEncoder().encode(value)
    );
  } catch {
    return false;
  }
}

function getCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return "";
}

function createVisitorId() {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function resolveVisitor(request, cookieKey) {
  const cookie = getCookie(request, COOKIE_NAME);
  const separator = cookie.lastIndexOf(".");
  if (separator > 0) {
    const visitorId = cookie.slice(0, separator);
    const signature = cookie.slice(separator + 1);
    if (/^[A-Za-z0-9_-]{40,50}$/.test(visitorId) &&
        await verify(cookieKey, "guest-cookie\n" + visitorId, signature)) {
      return { visitorId, cookieValue: cookie, isNew: false };
    }
  }
  const visitorId = createVisitorId();
  const signature = await sign(cookieKey, "guest-cookie\n" + visitorId);
  return { visitorId, cookieValue: visitorId + "." + signature, isNew: true };
}

function backendUrl(origin, requestUrl) {
  let backend;
  try {
    backend = new URL(origin);
  } catch {
    throw new Error("BACKEND_ORIGIN must be a valid HTTPS origin.");
  }
  if (backend.protocol !== "https:" || backend.username || backend.password ||
      backend.pathname !== "/" || backend.search || backend.hash) {
    throw new Error("BACKEND_ORIGIN must be an HTTPS origin without credentials or path.");
  }
  const incoming = new URL(requestUrl);
  backend.pathname = incoming.pathname;
  backend.search = incoming.search;
  return backend;
}

function appendCookie(response, value) {
  const headers = new Headers(response.headers);
  headers.append(
    "Set-Cookie",
    COOKIE_NAME + "=" + value + "; Path=/; Max-Age=" + COOKIE_MAX_AGE + "; HttpOnly; Secure; SameSite=Lax"
  );
  headers.set("Cache-Control", "no-store");
  headers.delete("Access-Control-Allow-Origin");
  headers.delete("Access-Control-Allow-Credentials");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export async function handleRequest(request, env) {
  const incomingUrl = new URL(request.url);
  if (incomingUrl.pathname !== "/api" && !incomingUrl.pathname.startsWith("/api/")) {
    return env.ASSETS.fetch(request);
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Developer-Panel-Token",
      "Cache-Control": "no-store"
    }});
  }

  let stage = "configuration";
  let upstreamStatus = null;
  try {
    const masterKey = await importHmacKey(env.GUEST_QUOTA_SECRET);
    const cookieKey = await deriveHmacKey(masterKey, "kelma-cookie-signing-v1");
    const proxyKey = await deriveHmacKey(masterKey, "kelma-proxy-proof-v2");
    stage = "backend_url";
    const target = backendUrl(env.BACKEND_ORIGIN, request.url);
    stage = "visitor_cookie";
    const visitor = await resolveVisitor(request, cookieKey);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const clientIp = request.headers.get("CF-Connecting-IP") || "";
    const nonce = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(24)));
    const proofPayload = [
      "kelma-proxy-v2",
      timestamp,
      request.method.toUpperCase(),
      incomingUrl.pathname + incomingUrl.search,
      visitor.visitorId,
      clientIp,
      nonce
    ].join("\n");
    const proof = await sign(proxyKey, proofPayload);

    const headers = new Headers(request.headers);
    headers.delete("Cookie");
    headers.delete("CF-Connecting-IP");
    headers.delete("X-Kelma-Visitor-Id");
    headers.delete("X-Kelma-Proxy-Timestamp");
    headers.delete("X-Kelma-Proxy-Proof");
    headers.delete("X-Kelma-Client-IP");
    headers.delete("X-Kelma-Proxy-Nonce");
    headers.set("X-Kelma-Visitor-Id", visitor.visitorId);
    headers.set("X-Kelma-Proxy-Timestamp", timestamp);
    headers.set("X-Kelma-Proxy-Proof", proof);
    headers.set("X-Kelma-Proxy-Nonce", nonce);
    if (clientIp) headers.set("X-Kelma-Client-IP", clientIp);
    headers.set("Cache-Control", "no-store");

    const upstreamBase = new Request(target.toString(), request);
    // Build from the sanitized header set, not upstreamBase.headers: the latter
    // still contains client-supplied cookies that were intentionally removed.
    const upstreamHeaders = new Headers(headers);
    const upstreamRequest = new Request(upstreamBase, {
      headers: upstreamHeaders,
      redirect: "manual"
    });
    stage = "render_fetch";
    const upstream = await fetch(upstreamRequest);
    upstreamStatus = upstream.status;
    stage = "append_cookie";
    return appendCookie(upstream, visitor.cookieValue);
  } catch (error) {
    // Safe diagnostics: never log secrets, cookies, proof values, request bodies, or user content.
    console.error("Kelma API proxy failed:", {
      rayId: String(request.headers.get("CF-Ray") || "").slice(0, 40),
      method: String(request.method || "").slice(0, 10),
      path: String(incomingUrl.pathname || "").slice(0, 100),
      stage,
      upstreamStatus,
      errorName: String(error?.name || "Error").slice(0, 40)
    });
    return new Response(JSON.stringify({
      error: "تعذر تأمين الاتصال بالخادم حالياً."
    }), {
      status: 503,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  }
}

export default { fetch: handleRequest };
