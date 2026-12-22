"use strict";

const FACT_CUES = [
  /(?:اسمي|اسم(?:ي|ه|ها)?|لقبي|رقمي|رقم\s+(?:المشروع|السيارة|الطلب|الحساب))/i,
  /(?:سيارتي|مشروعي|عملي|وظيفتي|دراستي|مدينتي|بلدي|شركتي|متجري)/i,
  /(?:أفضل|افضل|أفضّل|لا\s+أفضل|أحب|اكره|أكره|أفضّل عادة)/i,
  /(?:تذكر|تذكّر|احفظ|احتفظ|لا\s+تنس|من\s+الآن|دائماً|دائمًا|عادةً)/i,
  /(?:هدفي|خطتي|ميزانيتي|موعدي|لوني|عنواني|مشروع|سيارة)/i,
  /(?:my name|my project|my car|my preference|remember that|keep in mind)/i
];

const SENSITIVE_CUES = /(?:كلمة\s*المرور|password|passcode|رمز\s*التحقق|رمز\s*الوصول|رمز\s*الجلسة|otp|api[_ -]?key|مفتاح\s*api|access[_ -]?token|refresh[_ -]?token|auth[_ -]?token|session[_ -]?token|client[_ -]?secret|private[_ -]?key|مفتاح\s*(?:سري|خاص)|secret|بطاقة\s*الائتمان|رقم\s*البطاقة|\bbearer\s+[a-z0-9._~+\/-]{12,}|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[a-z0-9_]{20,}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i;

function scoreUserMessage(text) {
  if (SENSITIVE_CUES.test(text)) return -100;
  let score = 1;
  for (const pattern of FACT_CUES) {
    if (pattern.test(text)) score += 3;
  }
  if (/(?:احفظ|تذكر|تذكّر|احتفظ|من\s+الآن)/i.test(text)) score += 4;
  if (text.length >= 20 && text.length <= 900) score += 1;
  return score;
}

function buildArchivedConversationMemory(messages, options = {}) {
  const maxPairs = Number.isFinite(options.maxPairs)
    ? Math.max(1, Math.min(6, Math.floor(options.maxPairs))) : 4;
  const maxChars = Number.isFinite(options.maxChars)
    ? Math.max(500, Math.min(4000, Math.floor(options.maxChars))) : 2600;
  const pairs = [];

  for (let index = 0; index < messages.length - 1; index++) {
    const question = messages[index];
    const answer = messages[index + 1];
    if (question?.role !== "user" || answer?.role !== "model" ||
        typeof question.text !== "string" || typeof answer.text !== "string" ||
        !question.text.trim() || !answer.text.trim()) continue;
    if (SENSITIVE_CUES.test(question.text + "\n" + answer.text)) continue;
    pairs.push({
      question: question.text.trim(),
      answer: answer.text.trim(),
      score: scoreUserMessage(question.text.trim()),
      index
    });
  }

  const selected = pairs
    .filter(pair => pair.score > 0)
    .sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, maxPairs)
    .sort((a, b) => a.index - b.index);

  const output = [];
  let remaining = maxChars;
  for (const pair of selected) {
    if (remaining < 180) break;
    const question = pair.question.slice(0, Math.min(560, Math.floor(remaining * 0.48)));
    const answer = pair.answer.slice(0, Math.min(640, remaining - question.length));
    if (!question || !answer) continue;
    output.push(
      { role: "user", parts: [{ text: "مقتطف مهم من سياق أقدم للمحادثة: " + question }] },
      { role: "model", parts: [{ text: answer }] }
    );
    remaining -= question.length + answer.length;
  }
  return output;
}

module.exports = { buildArchivedConversationMemory, scoreUserMessage };
