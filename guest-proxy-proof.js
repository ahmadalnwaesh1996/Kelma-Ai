const { createHmac, createHash, timingSafeEqual } = require("node:crypto");

const MAX_PROOF_AGE_SECONDS = 30;
const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{40,50}$/;
const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{40,50}$/;
const NONCE_PATTERN = /^[A-Za-z0-9_-]{32,50}$/;

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ""));
  const rightBuffer = Buffer.from(String(right || ""));
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function deriveProxyProofKey(secret) {
  return createHmac("sha256", secret).update("kelma-proxy-proof-v2").digest();
}

function createGuestProxyProof(secret, timestamp, method, requestPath, visitorId, clientIp = "", nonce = "") {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("A guest proxy secret of at least 32 characters is required.");
  }
  const payload = [
    "kelma-proxy-v2",
    String(timestamp),
    String(method || "").toUpperCase(),
    String(requestPath || ""),
    String(visitorId || ""),
    String(clientIp || ""),
    String(nonce || "")
  ].join("\n");
  return createHmac("sha256", deriveProxyProofKey(secret)).update(payload).digest("base64url");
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
  const nonce = String(normalized["x-kelma-proxy-nonce"] || "");

  if (!VISITOR_ID_PATTERN.test(visitorId) ||
      !/^\d{10}$/.test(timestampText) ||
      !SIGNATURE_PATTERN.test(signature) ||
      !NONCE_PATTERN.test(nonce) ||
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
    clientIp,
    nonce
  );
  if (!safeEqual(signature, expected)) return null;

  return { visitorId, clientIp, timestamp, nonce };
}


function requireGuestProxy(secretProvider, options = {}) {
  const fetchImpl = options.fetchImpl || ((...args) => fetch(...args));
  const getEnv = options.getEnv || (() => process.env);
  return async function guestProxyGuard(req, res, next) {
    const env = getEnv();
    const secret = typeof secretProvider === "function" ? secretProvider() : secretProvider;
    const strictRequired = env.GUEST_PROXY_REQUIRED === "true";
    if (typeof secret !== "string" || secret.length < 32) {
      if (!strictRequired) return next();
      return res.status(503).json({ error: "بوابة الاتصال الآمن غير مهيأة على الخادم." });
    }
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

    const supabaseUrl = String(env.SUPABASE_URL || "").trim();
    const serviceKey = String(env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    let endpoint;
    try {
      const parsed = new URL(supabaseUrl);
      if (parsed.protocol !== "https:" || !serviceKey) throw new Error("Invalid nonce store configuration.");
      endpoint = parsed.origin + "/rest/v1/rpc/kelma_consume_guest_proxy_nonce";
    } catch {
      return res.status(503).json({ error: "تعذر التحقق من سلامة طلب الاتصال." });
    }

    let nonceStage = "supabase_request";
    let supabaseStatus = null;
    try {
      const nonceHash = createHash("sha256").update(verified.nonce).digest("hex");
      const consumed = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: "Bearer " + serviceKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          p_nonce_hash: nonceHash,
          p_expires_at: new Date((verified.timestamp + MAX_PROOF_AGE_SECONDS) * 1000).toISOString()
        }),
        signal: AbortSignal.timeout(5000)
      });
      supabaseStatus = consumed.status;
      if (!consumed.ok) {
        nonceStage = "supabase_http_response";
        throw new Error("Supabase nonce RPC returned a non-success status.");
      }
      nonceStage = "supabase_response_json";
      const result = await consumed.json();
      const accepted = Array.isArray(result) ? result[0] : result;
      if (accepted !== true) {
        return res.status(403).json({ error: "تم رفض طلب مكرر أو منتهي الصلاحية." });
      }
    } catch (error) {
      // Safe diagnostics only: never log keys, nonce values, request bodies, or response bodies.
      console.error("Guest proxy nonce validation failed:", {
        requestId: String(req.requestId || "").slice(0, 36),
        method: String(req.method || "").slice(0, 10),
        path: String(req.path || "").slice(0, 100),
        stage: nonceStage,
        supabaseStatus,
        errorName: String(error?.name || "Error").slice(0, 40)
      });
      return res.status(503).json({ error: "تعذر التحقق من سلامة طلب الاتصال حالياً." });
    }

    req.guestVisitorId = verified.visitorId;
    req.guestClientIp = verified.clientIp || null;
    req.guestProxyNonce = verified.nonce;
    return next();
  };
}


module.exports = {
  createGuestProxyProof,
  verifyGuestProxyProof,
  requireGuestProxy,
  MAX_PROOF_AGE_SECONDS
};
