"use strict";

const INTENT_TERMS = {
  comparison: ["مقارنة", "قارن", "تقارن", "الفرق بين", "ما الفرق", "ايهما", "مقابل", "مفاضله", "ايهما افضل", "compare", "compare with", "comparison", "versus", "vs", "which is better"],
  research: ["بحث علمي", "ابحاث", "دراسات", "دراسة", "ورقة بحثية", "اوراق علمية", "research", "scientific", "study", "studies", "research paper", "papers", "journal", "مراجع علميه", "مصادر علميه", "meta analysis", "systematic review"],
  product: ["مواصفات", "مميزات", "سعر", "اسعار", "منتج", "منتجات", "مراجعة", "تقييم", "تكلفه", "تكاليف", "اشتراك", "اشتراكات", "بدائل", "product", "products", "specifications", "specs", "features", "pricing", "price", "review", "alternatives"],
  company: ["شركة", "شركات", "معلومات عن الشركة", "نبذة عن الشركة", "خدمات الشركة", "مؤسسه", "مؤسسات", "من نحن", "عن الشركة", "company", "companies", "company profile", "business profile", "services"],
  definition: ["ما هو", "ما هي", "ما معنى", "معنى", "تعريف", "اشرح", "شرح", "ما المقصود", "كيف يعمل", "كيف تعمل", "what is", "what are", "how does", "how do", "how it works", "define", "definition", "meaning", "explain", "overview"]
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

module.exports = { classifySearchIntents };
