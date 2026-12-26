"use strict";

function shouldAttemptRoseColourRecovery(query) {
  const tokens = String(query || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .split(/[^\u0621-\u064A0-9a-z]+/i)
    .filter(Boolean)
    .map(token => token.replace(/^(ال|وال|بال|كال|فال)/, ""));
  const normalized = tokens.map(token => ({
    ورود: "ورد", ورده: "ورد", الورد: "ورد", الورود: "ورد",
    الوان: "لون", وان: "لون", الون: "لون", دلالات: "دلال", دلالة: "دلال", دلاله: "دلال"
  }[token] || token));
  return normalized.includes("ورد") &&
    (normalized.includes("لون") || normalized.includes("دلال"));
}

module.exports = { shouldAttemptRoseColourRecovery };
