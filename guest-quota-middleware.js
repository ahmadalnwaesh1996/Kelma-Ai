const { createHmac, randomUUID } = require("node:crypto");

const QUOTA_LIMIT_MESSAGE = "وصلت إلى حد رسائل الزائر اليومي. سجّل الدخول للمتابعة.";

function setQuotaHeaders(res, usedCount, reservedCount, usageDate) {
  if (res.headersSent || typeof res.setHeader !== "function") return;
  const used = Math.max(0, Number(usedCount) || 0);
  const reserved = Math.max(0, Number(reservedCount) || 0);
  res.setHeader("X-Kelma-Guest-Quota-Limit", "10");
  res.setHeader("X-Kelma-Guest-Quota-Used", String(used));
  res.setHeader("X-Kelma-Guest-Quota-Remaining", String(Math.max(0, 10 - used - reserved)));
  if (usageDate) res.setHeader("X-Kelma-Guest-Quota-Date", String(usageDate));
}

function firstRow(value) {
  return Array.isArray(value) ? value[0] : value;
}

function createGuestQuotaMiddleware(options = {}) {
  const getEnv = options.getEnv || (() => process.env);
  const fetchImpl = options.fetchImpl || ((...args) => fetch(...args));
  const logger = options.logger || console;

  async function callRpc(env, functionName, payload) {
    const baseUrl = String(env.SUPABASE_URL || "https://dpnodnnlxbjjxqmgjwuq.supabase.co").replace(/\/$/, "");
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
    const url = new URL(baseUrl);
    if (url.protocol !== "https:" || !serviceKey) {
      throw new Error("Guest quota service configuration is incomplete.");
    }
    const response = await fetchImpl(url.origin + "/rest/v1/rpc/" + functionName, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) {
      throw new Error("Guest quota RPC failed with HTTP " + response.status + ".");
    }
    return response.json();
  }

  return async function guestQuotaMiddleware(req, res, next) {
    const env = getEnv();
    if (req.authenticatedUser) return next();
    if (env.GUEST_DAILY_QUOTA_ENABLED !== "true") return next();

    const secret = env.GUEST_QUOTA_SECRET;
    if (typeof secret !== "string" || secret.length < 32 ||
        typeof req.guestVisitorId !== "string" || !req.guestVisitorId) {
      return res.status(503).json({
        error: "تعذر تفعيل نظام حصة الزائر بأمان. يرجى المحاولة لاحقاً."
      });
    }

    const visitorHash = createHmac("sha256", secret)
      .update(req.guestVisitorId)
      .digest("hex");
    const reservationId = randomUUID();

    let reservation;
    try {
      reservation = firstRow(await callRpc(env, "kelma_reserve_guest_message", {
        p_visitor_hash: visitorHash,
        p_reservation_id: reservationId
      }));
    } catch (error) {
      logger.error("Guest quota reservation failed:", {
        requestId: req.requestId,
        message: String(error.message || "RPC failure").slice(0, 160)
      });
      return res.status(503).json({
        error: "تعذر التحقق من حصة الزائر حالياً. لم تُرسل رسالتك؛ حاول مجدداً."
      });
    }

    if (!reservation || reservation.allowed !== true) {
      const deniedUsed = Number(reservation?.used_count) || 0;
      const deniedReserved = Number(reservation?.reserved_count) || 0;
      setQuotaHeaders(res, deniedUsed, deniedReserved, reservation?.usage_date);
      return res.status(429).json({
        error: QUOTA_LIMIT_MESSAGE,
        quota: {
          limit: 10,
          used: deniedUsed,
          remaining: Math.max(0, 10 - deniedUsed - deniedReserved),
          date: reservation?.usage_date || null
        }
      });
    }

    req.guestQuotaStatus = {
      usedCount: Number(reservation.used_count) || 0,
      reservedCount: Number(reservation.reserved_count) || 0,
      usageDate: reservation.usage_date || null
    };
    setQuotaHeaders(res, req.guestQuotaStatus.usedCount, req.guestQuotaStatus.reservedCount, req.guestQuotaStatus.usageDate);

    let settled = false;
    let settlePromise = null;

    req.completeGuestQuota = async function completeGuestQuota() {
      if (settled) return true;
      if (settlePromise) return settlePromise;
      settlePromise = (async () => {
        const result = firstRow(await callRpc(env, "kelma_complete_guest_message", {
          p_visitor_hash: visitorHash,
          p_reservation_id: reservationId
        }));
        if (!result || result.completed !== true) {
          throw new Error("Guest quota reservation could not be completed.");
        }
        req.guestQuotaStatus = {
          usedCount: Number(result.used_count) || 0,
          reservedCount: Number(result.reserved_count) || 0,
          usageDate: req.guestQuotaStatus.usageDate
        };
        setQuotaHeaders(res, req.guestQuotaStatus.usedCount, req.guestQuotaStatus.reservedCount, req.guestQuotaStatus.usageDate);
        settled = true;
        return true;
      })();
      try {
        return await settlePromise;
      } catch (error) {
        settlePromise = null;
        throw error;
      }
    };

    req.releaseGuestQuota = async function releaseGuestQuota() {
      if (settled) return true;
      if (settlePromise) {
        try { await settlePromise; } catch {}
        if (settled) return true;
      }
      if (settled) return true;
      settled = true;
      try {
        await callRpc(env, "kelma_release_guest_message", {
          p_visitor_hash: visitorHash,
          p_reservation_id: reservationId
        });
        return true;
      } catch (error) {
        logger.error("Guest quota release failed:", {
          requestId: req.requestId,
          message: String(error.message || "RPC failure").slice(0, 160)
        });
        return false;
      }
    };

    res.once("finish", () => {
      if (!settled) void req.releaseGuestQuota();
    });
    res.once("close", () => {
      if (!res.writableFinished && !settled) void req.releaseGuestQuota();
    });

    return next();
  };
}

async function completeGuestQuota(req) {
  if (typeof req.completeGuestQuota === "function") {
    try {
      await req.completeGuestQuota();
    } catch (error) {
      error.status = 503;
      error.code = "GUEST_QUOTA_COMPLETION_FAILED";
      throw error;
    }
  }
}

module.exports = {
  createGuestQuotaMiddleware,
  completeGuestQuota,
  QUOTA_LIMIT_MESSAGE
};
