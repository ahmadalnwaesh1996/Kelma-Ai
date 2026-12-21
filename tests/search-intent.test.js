"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { classifySearchIntents, isBusinessAiToolsQuery, isAiContentWritingToolsQuery } = require("../search-intent");

test("classifies one clear search intent", () => {
  assert.deepEqual(classifySearchIntents("ما هي مواصفات الهاتف وسعره"), ["product", "definition"]);
  assert.deepEqual(classifySearchIntents("أحدث الدراسات العلمية عن الطاقة"), ["research"]);
  assert.deepEqual(classifySearchIntents("أريد مراجعة منهجية للأدلة العلمية"), ["research"]);
  assert.deepEqual(classifySearchIntents("أريد مراجعة هاتف قبل الشراء"), ["product"]);
  assert.deepEqual(classifySearchIntents("قارن بين المنتجين"), ["comparison"]);
});

test("preserves multiple intents in compound Arabic and English questions", () => {
  assert.deepEqual(
    classifySearchIntents("قارن أحدث نماذج الذكاء الاصطناعي من حيث الأداء والأسعار"),
    ["comparison", "product"]
  );
  assert.deepEqual(
    classifySearchIntents("Compare the latest AI products and explain their pricing"),
    ["comparison", "product", "definition"]
  );
  assert.deepEqual(
    classifySearchIntents("دراسة علمية تقارن مواصفات المنتجات"),
    ["comparison", "research", "product"]
  );
});

test("recognizes expanded Arabic vocabulary and common question forms", () => {
  assert.deepEqual(classifySearchIntents("ما تكلفة الاشتراك وما بدائله"), ["product"]);
  assert.deepEqual(classifySearchIntents("مصادر علمية عن المؤسسات الناشئة"), ["research", "company"]);
  assert.deepEqual(classifySearchIntents("كيف تعمل هذه التقنية"), ["definition"]);
  assert.deepEqual(classifySearchIntents("ايهما افضل بين الخيارين"), ["comparison"]);
});

test("does not classify ordinary queries from partial-word matches", () => {
  assert.deepEqual(classifySearchIntents("معلومات عامة عن السيارات"), ["general"]);
  assert.deepEqual(classifySearchIntents(""), ["general"]);
});

test("recognizes buying, evaluation, evidence, and company-history wording", () => {
  assert.deepEqual(classifySearchIntents("هل يستحق هذا الهاتف الشراء؟"), ["product"]);
  assert.deepEqual(classifySearchIntents("Best AI tools with pros and cons"), ["comparison"]);
  assert.deepEqual(classifySearchIntents("أريد أدلة علمية ومراجعة منهجية للموضوع"), ["research"]);
  assert.deepEqual(classifySearchIntents("متى تأسست الشركة ومن هو المؤسس؟"), ["company"]);
  assert.deepEqual(classifySearchIntents("How does this technology work?"), ["definition"]);
});

test("detects broad enterprise AI tool questions without narrowing to presentations", () => {
  assert.equal(isBusinessAiToolsQuery("ما أفضل أدوات الذكاء الاصطناعي للشركات؟ قارن بينها من حيث السعر والمميزات."), true);
  assert.equal(isBusinessAiToolsQuery("أفضل أدوات الذكاء الاصطناعي للعروض التقديمية"), false);
  assert.equal(isBusinessAiToolsQuery("Best AI tools for enterprise teams"), true);
});

test("recognizes AI content-writing tool comparisons as a distinct research category", () => {
  assert.equal(isAiContentWritingToolsQuery("ما أفضل أدوات الذكاء الاصطناعي لكتابة المحتوى؟"), true);
  assert.equal(isAiContentWritingToolsQuery("قارن منصات AI content writing من حيث السعر والمميزات"), true);
  assert.equal(isAiContentWritingToolsQuery("أفضل أدوات الذكاء الاصطناعي للشركات"), false);
  assert.equal(isAiContentWritingToolsQuery("أفضل أدوات كتابة المحتوى"), false);
});
