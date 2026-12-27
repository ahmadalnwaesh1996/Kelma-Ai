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

const QUERY_STOP_WORDS = new Set([
  "ما","ماذا","كيف","هل","كم","متى","اين","أين","لماذا","عن","في","من","الى","إلى",
  "على","هو","هي","هذا","هذه","ذلك","تلك","لي","لدي","عندي","كان","كانت","يكون",
  "الذي","التي","مع","ثم","او","أو","و","يا","the","what","which","is","are","my","me","about"
]);

function normalizeForMatch(value) {
  return String(value || "").toLowerCase()
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function getMeaningfulTokens(value) {
  return normalizeForMatch(value).split(/\s+/)
    .filter(token => token.length >= 2 && !QUERY_STOP_WORDS.has(token));
}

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

function scoreRelevance(text, currentMessage) {
  const queryTokens = [...new Set(getMeaningfulTokens(currentMessage))];
  if (!queryTokens.length) return 0;
  const memoryTokens = new Set(getMeaningfulTokens(text));
  let matches = 0;
  for (const token of queryTokens) {
    if (memoryTokens.has(token)) matches += 1;
  }
  return matches;
}

function buildArchivedConversationMemory(messages, options = {}) {
  const maxPairs = Number.isFinite(options.maxPairs)
    ? Math.max(1, Math.min(6, Math.floor(options.maxPairs))) : 4;
  const maxChars = Number.isFinite(options.maxChars)
    ? Math.max(500, Math.min(4000, Math.floor(options.maxChars))) : 2600;
  const currentMessage = typeof options.currentMessage === "string"
    ? options.currentMessage.trim() : "";
  const pairs = [];

  for (let index = 0; index < messages.length - 1; index++) {
    const question = messages[index];
    const answer = messages[index + 1];
    if (question?.role !== "user" || answer?.role !== "model" ||
        typeof question.text !== "string" || typeof answer.text !== "string" ||
        !question.text.trim() || !answer.text.trim()) continue;
    if (SENSITIVE_CUES.test(question.text + "\n" + answer.text)) continue;
    const questionText = question.text.trim();
    const answerText = answer.text.trim();
    const relevance = scoreRelevance(questionText + " " + answerText, currentMessage);
    pairs.push({
      question: questionText,
      answer: answerText,
      score: scoreUserMessage(questionText),
      relevance,
      index
    });
  }

  const selected = pairs
    .filter(pair => pair.score > 0)
    .sort((a, b) => {
      if (currentMessage && b.relevance !== a.relevance) return b.relevance - a.relevance;
      return b.score - a.score || b.index - a.index;
    })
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
      { role: "user", parts: [{ text: "معلومة سابقة ذات صلة من سياق المحادثة: " + question }] },
      { role: "model", parts: [{ text: answer }] }
    );
    remaining -= question.length + answer.length;
  }
  return output;
}


function buildArchivedConversationMemoryFromRows(rows, options = {}) {
  const grouped = new Map();
  (Array.isArray(rows) ? rows : []).forEach((row, index) => {
    if (!row?.conversation_id || !["user", "assistant"].includes(row.role)) return;
    if (!grouped.has(row.conversation_id)) grouped.set(row.conversation_id, []);
    grouped.get(row.conversation_id).push({ row, index });
  });

  const messages = [];
  for (const entries of grouped.values()) {
    entries.sort((a, b) => {
      const left = Date.parse(a.row.created_at || "");
      const right = Date.parse(b.row.created_at || "");
      if (Number.isFinite(left) && Number.isFinite(right) && left !== right) return left - right;
      return a.index - b.index;
    });
    const ordered = entries.map(entry => entry.row);
    for (let index = 0; index < ordered.length - 1;) {
      const user = ordered[index];
      const assistant = ordered[index + 1];
      if (user.role === "user" && assistant.role === "assistant") {
        messages.push(
          { role: "user", text: String(user.content || "") },
          { role: "model", text: String(assistant.content || "") }
        );
        index += 2;
      } else {
        index += 1;
      }
    }
  }
  return buildArchivedConversationMemory(messages, options);
}

const conversationMemoryApi = { buildArchivedConversationMemory, buildArchivedConversationMemoryFromRows, scoreUserMessage, scoreRelevance };
if (typeof module === "object" && module.exports) module.exports = conversationMemoryApi;
if (typeof window !== "undefined") window.KelmaConversationMemory = conversationMemoryApi;
