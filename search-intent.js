"use strict";

const INTENT_TERMS = {
  comparison: ["مقارنة", "قارن", "تقارن", "الفرق بين", "ما الفرق", "ايهما", "مقابل", "مفاضله", "ايهما افضل", "افضل من", "الافضل", "pros and cons", "difference between", "compare", "compare with", "comparison", "versus", "vs", "which is better", "best"],
  research: ["بحث علمي", "ابحاث", "دراسات", "دراسة", "ورقة بحثية", "اوراق علمية", "مراجع علميه", "مصادر علميه", "احصائيات", "ادله علميه", "نتائج الدراسات", "مراجعة منهجية", "meta analysis", "systematic review", "literature review", "peer reviewed", "research", "scientific", "study", "studies", "research paper", "papers", "journal", "evidence"],
  product: ["مواصفات", "مميزات", "سعر", "اسعار", "كم سعر", "بكم", "منتج", "منتجات", "مراجعة هاتف", "مراجعة المنتج", "مراجعات الهواتف", "مراجعات الهاتف", "تقييم", "تجارب المستخدمين", "مراجعات المستخدمين", "هل يستحق", "يستاهل", "شراء", "تكلفه", "تكاليف", "اشتراك", "اشتراكات", "بدائل", "product", "products", "specifications", "specs", "features", "pricing", "price", "phone review", "product review", "product reviews", "user reviews", "worth it", "buying", "alternatives"],
  company: ["شركة", "شركات", "معلومات عن الشركة", "نبذة عن الشركة", "خدمات الشركة", "مؤسسه", "مؤسسات", "من نحن", "عن الشركة", "تاريخ الشركة", "متى تأسست", "المؤسس", "الرئيس التنفيذي", "مقر الشركة", "company", "companies", "company profile", "business profile", "services", "founded", "founder", "headquarters", "ceo"],
  definition: ["ما هو", "ما هي", "ما معنى", "معنى", "تعريف", "اشرح", "شرح", "ما المقصود", "كيف يعمل", "كيف تعمل", "ما المقصود ب", "ما آلية", "ما الية", "what is", "what are", "how does", "how do", "how it works", "define", "definition", "meaning", "explain", "overview"]
};

function normalizeIntentText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\u0621-\u064A0-9a-z]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeArabicAffixes(value) {
  return normalizeIntentText(value).split(" ").map(token => {
    let normalized = token;
    if (/^[وف]/.test(normalized) && normalized.length > 3) normalized = normalized.slice(1);
    if (/^ال/.test(normalized) && normalized.length > 4) normalized = normalized.slice(2);
    if (normalized.length > 5 && /ات$/.test(normalized)) normalized = normalized.slice(0, -2);
    return normalized;
  }).join(" ");
}

function classifySearchIntents(query) {
  const normalizedQuery = normalizeArabicAffixes(query);
  if (!normalizedQuery) return ["general"];
  const paddedQuery = " " + normalizedQuery + " ";
  const matched = Object.entries(INTENT_TERMS)
    .filter(([, terms]) => terms.some(term => {
      const normalizedTerm = normalizeArabicAffixes(term);
      return normalizedTerm && paddedQuery.includes(" " + normalizedTerm + " ");
    }))
    .map(([intent]) => intent);
  return matched.length ? matched : ["general"];
}

function isBusinessAiToolsQuery(query) {
  const normalized = normalizeIntentText(query);
  const mentionsAi = /(?:ذكاء|الذكاء)\s*(?:اصطناعي|الاصطناعي)|artificial\s+intelligence|\bai\b/.test(normalized);
  const mentionsBusiness = /شرك|مؤسس|اعمال|business|enterprise|organization|company/.test(normalized);
  const mentionsTools = /ادوات|منصات|حلول|برامج|tools|platforms|solutions|software/.test(normalized);
  return mentionsAi && mentionsBusiness && mentionsTools;
}


function isAiContentWritingToolsQuery(query) {
  const normalized = normalizeIntentText(query);
  const mentionsAi = /(?:ذكاء|الذكاء)\s*(?:اصطناعي|الاصطناعي)|artificial\s+intelligence|\bai\b/.test(normalized);
  const mentionsWriting = /كتابه\s*(?:المحتوي|محتوي)|انشاء\s*(?:المحتوي|محتوي)|توليد\s*(?:المحتوي|محتوي)|تحرير\s*(?:المحتوي|محتوي)|صياغه\s*(?:النصوص|المحتوي)|content\s+writing|writing\s+assistant|copywriting|ai\s+writer|content\s+creation/.test(normalized);
  const mentionsTools = /ادوات|منصات|حلول|برامج|tools|platforms|solutions|software|assistant/.test(normalized);
  return mentionsAi && mentionsWriting && mentionsTools;
}

module.exports = { classifySearchIntents, isBusinessAiToolsQuery, isAiContentWritingToolsQuery };
