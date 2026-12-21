"use strict";

const INTENT_TERMS = {
  comparison: ["مقارنة", "قارن", "الفرق بين", "ما الفرق", "ايهما", "مقابل", "compare", "comparison", "versus", "vs"],
  research: ["بحث علمي", "ابحاث", "دراسات", "دراسة", "ورقة بحثية", "اوراق علمية", "research", "scientific", "study", "studies", "research paper", "papers", "journal"],
  product: ["مواصفات", "مميزات", "سعر", "اسعار", "منتج", "منتجات", "مراجعة", "تقييم", "product", "products", "specifications", "specs", "features", "pricing", "price", "review"],
  company: ["شركة", "شركات", "معلومات عن الشركة", "نبذة عن الشركة", "خدمات الشركة", "company", "companies", "company profile", "business profile", "services"],
  definition: ["ما هو", "ما هي", "ما معنى", "معنى", "تعريف", "اشرح", "شرح", "ما المقصود", "what is", "what are", "define", "definition", "meaning", "explain", "overview"]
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

function classifySearchIntents(query) {
  const normalizedQuery = normalizeIntentText(query);
  if (!normalizedQuery) return ["general"];
  const paddedQuery = " " + normalizedQuery + " ";
  const matched = Object.entries(INTENT_TERMS)
    .filter(([, terms]) => terms.some(term => {
      const normalizedTerm = normalizeIntentText(term);
      return normalizedTerm && paddedQuery.includes(" " + normalizedTerm + " ");
    }))
    .map(([intent]) => intent);
  return matched.length ? matched : ["general"];
}

module.exports = { classifySearchIntents };
