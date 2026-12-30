"use strict";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class PaperPersistenceError extends Error {
  constructor(code, message, status = 503) {
    super(message);
    this.name = "PaperPersistenceError";
    this.code = code;
    this.status = status;
  }
}

function createSupabasePaperStore(options = {}) {
  const baseUrl = String(options.supabaseUrl || process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const secret = String(options.secretKey || process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  async function rpc(functionName, body) {
    if (!baseUrl || !/^https:\/\//i.test(baseUrl) || !secret) {
      throw new PaperPersistenceError(
        "PERSISTENCE_NOT_CONFIGURED",
        "التخزين الدائم لمحفظة التداول غير مضبوط على الخادم."
      );
    }
    if (typeof fetchImpl !== "function") {
      throw new PaperPersistenceError("FETCH_UNAVAILABLE", "تعذر الاتصال بخدمة التخزين الدائم.");
    }

    let response;
    try {
      response = await fetchImpl(baseUrl + "/rest/v1/rpc/" + functionName, {
        method: "POST",
        headers: {
          apikey: secret,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000)
      });
    } catch {
      throw new PaperPersistenceError("PERSISTENCE_UNAVAILABLE", "تعذر الاتصال بقاعدة بيانات التداول.");
    }

    if (!response.ok) {
      const status = response.status;
      throw new PaperPersistenceError(
        status === 401 || status === 403 ? "PERSISTENCE_AUTH_FAILED" : "PERSISTENCE_REQUEST_FAILED",
        status === 401 || status === 403
          ? "تعذر التحقق من صلاحية خادم التداول للوصول إلى التخزين."
          : "رفضت قاعدة البيانات طلب حفظ محفظة التداول.",
        status >= 500 ? 503 : 422
      );
    }

    try {
      return await response.json();
    } catch {
      throw new PaperPersistenceError("PERSISTENCE_INVALID_RESPONSE", "استجابة قاعدة بيانات التداول غير صالحة.");
    }
  }

  function assertUserId(userId) {
    const value = String(userId || "").trim();
    if (!UUID_RE.test(value)) {
      throw new PaperPersistenceError("INVALID_USER_ID", "معرّف حساب المستخدم غير صالح.", 401);
    }
    return value;
  }

  return Object.freeze({
    async readPaperAccount(userId) {
      return rpc("kelma_paper_load_account", { p_user_id: assertUserId(userId) });
    },

    async commitPaperState(userId, expectedVersion, state, order = null, ledgerEntries = []) {
      const accountId = assertUserId(userId);
      if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
        throw new PaperPersistenceError("INVALID_STATE_VERSION", "إصدار محفظة التداول غير صالح.", 400);
      }
      if (!state || typeof state !== "object" || Array.isArray(state)) {
        throw new PaperPersistenceError("INVALID_PAPER_STATE", "بيانات محفظة التداول غير صالحة.", 400);
      }
      if (!Array.isArray(ledgerEntries)) {
        throw new PaperPersistenceError("INVALID_LEDGER", "سجل حركات المحفظة غير صالح.", 400);
      }
      return rpc("kelma_paper_commit_state", {
        p_user_id: accountId,
        p_expected_version: expectedVersion,
        p_state: state,
        p_order: order,
        p_ledger_entries: ledgerEntries
      });
    }
  });
}

module.exports = { PaperPersistenceError, createSupabasePaperStore };
