"use strict";

const { createAccount, snapshot, placeOrder } = require("./paper-portfolio");

const accounts = new Map();
const MAX_ACCOUNTS = 5000;
const MAX_IDEMPOTENCY_KEYS = 500;

function getAccount(userId) {
  const key = String(userId || "").trim();
  if (!key) throw new Error("تعذر تحديد حساب المستخدم.");
  if (!accounts.has(key)) {
    if (accounts.size >= MAX_ACCOUNTS) {
      const oldest = accounts.keys().next().value;
      accounts.delete(oldest);
    }
    accounts.set(key, { account: createAccount(), idempotency: new Map() });
  }
  return accounts.get(key);
}

function readPaperAccount(userId) {
  const entry = getAccount(userId);
  return { account: entry.account, summary: snapshot(entry.account), execution: "paper", persistence: "memory_only" };
}

function setPaperMode(userId, mode) {
  if (!["manual", "auto_paper"].includes(mode)) {
    const error = new Error("وضع التشغيل غير صالح.");
    error.code = "INVALID_MODE";
    throw error;
  }
  const entry = getAccount(userId);
  entry.account.mode = mode;
  return readPaperAccount(userId);
}

function executePaperOrder(userId, input, idempotencyKey) {
  const entry = getAccount(userId);
  const key = String(idempotencyKey || "").trim();
  if (!key || key.length > 128) {
    const error = new Error("يلزم مفتاح فريد للأمر لمنع التكرار.");
    error.code = "IDEMPOTENCY_KEY_REQUIRED";
    throw error;
  }
  if (entry.idempotency.has(key)) {
    return { ...entry.idempotency.get(key), duplicate: true };
  }
  const result = placeOrder(entry.account, input);
  const response = {
    account: result.account,
    order: result.order,
    summary: result.summary,
    execution: "paper",
    persistence: "memory_only",
    duplicate: false
  };
  entry.idempotency.set(key, response);
  while (entry.idempotency.size > MAX_IDEMPOTENCY_KEYS) {
    entry.idempotency.delete(entry.idempotency.keys().next().value);
  }
  return response;
}

function setEmergencyStop(userId, enabled) {
  if (typeof enabled !== "boolean") {
    const error = new Error("قيمة إيقاف الطوارئ غير صالحة.");
    error.code = "INVALID_EMERGENCY_STOP";
    throw error;
  }
  const entry = getAccount(userId);
  entry.account.emergencyStop = enabled;
  return readPaperAccount(userId);
}

function resetPaperAccount(userId) {
  const key = String(userId || "").trim();
  if (!key) throw new Error("تعذر تحديد حساب المستخدم.");
  accounts.set(key, { account: createAccount(), idempotency: new Map() });
  return readPaperAccount(key);
}

function clearAllForTests() {
  accounts.clear();
}

module.exports = {
  readPaperAccount,
  setPaperMode,
  executePaperOrder,
  setEmergencyStop,
  resetPaperAccount,
  clearAllForTests
};
