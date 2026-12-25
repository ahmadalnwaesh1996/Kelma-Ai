const { createHmac, timingSafeEqual } = require("node:crypto");

const MAX_PROOF_AGE_SECONDS = 30;
const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{40,50}$/;
const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{40,50}$/;

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ""));
  const rightBuffer = Buffer.from(String(right || ""));
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function createGuestProxyProof(secret, timestamp, method, requestPath, visitorId, clientIp = "") {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("A guest proxy secret of at least 32 characters is required.");
  }
  const payload = [
    "kelma-proxy-v1",
    String(timestamp),
    String(method || "").toUpperCase(),
    String(requestPath || ""),
    String(visitorId || ""),
    String(clientIp || "")
  ].join("\n");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function verifyGuestProxyProof(headers, method, requestPath, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof secret !== "string" || secret.length < 32) return null;
  const normalized = {};
  for (const [key, value] of Object.entries(headers || {})) {
    normalized[String(key).toLowerCase()] = Array.isArray(value) ? value[0] : value;
  }

  const visitorId = String(normalized["x-kelma-visitor-id"] || "");
  const timestampText = String(normalized["x-kelma-proxy-timestamp"] || "");
  const signature = String(normalized["x-kelma-proxy-proof"] || "");
  const clientIp = String(normalized["x-kelma-client-ip"] || "");

  if (!VISITOR_ID_PATTERN.test(visitorId) ||
      !/^\d{10}$/.test(timestampText) ||
      !SIGNATURE_PATTERN.test(signature) ||
      clientIp.length > 64) {
    return null;
  }

  const timestamp = Number(timestampText);
  if (!Number.isSafeInteger(timestamp) ||
      Math.abs(nowSeconds - timestamp) > MAX_PROOF_AGE_SECONDS) {
    return null;
  }

  const expected = createGuestProxyProof(
    secret,
    timestampText,
    method,
    requestPath,
    visitorId,
    clientIp
  );
  if (!safeEqual(signature, expected)) return null;

  return { visitorId, clientIp, timestamp };
}


function requireGuestProxy(secretProvider) {
  return function guestProxyGuard(req, res, next) {
    const secret = typeof secretProvider === "function" ? secretProvider() : secretProvider;
    // Keep the existing origin operational until the shared secret is provisioned
    // on both Render and Cloudflare. Once present, every API call must be signed.
    if (typeof secret !== "string" || secret.length < 32) return next();
    const verified = verifyGuestProxyProof(
      req.headers,
      req.method,
      req.originalUrl || req.url,
      secret
    );
    if (!verified) {
      return res.status(403).json({
        error: "يجب الاتصال بالخدمة عبر بوابة Kelma AI المعتمدة."
      });
    }
    req.guestVisitorId = verified.visitorId;
    req.guestClientIp = verified.clientIp || null;
    return next();
  };
}

module.exports = {
  createGuestProxyProof,
  verifyGuestProxyProof,
  requireGuestProxy,
  MAX_PROOF_AGE_SECONDS
};
