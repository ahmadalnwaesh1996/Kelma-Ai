"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { shouldAttemptRoseColourRecovery } = require("../search-empty-result-recovery");

test("recognizes Arabic rose-colour questions so focused recovery can run after empty general search", () => {
  assert.equal(shouldAttemptRoseColourRecovery("معاني ألوان الورود ودلالات كل لون"), true);
  assert.equal(shouldAttemptRoseColourRecovery("معاني ألوان الورود"), true);
  assert.equal(shouldAttemptRoseColourRecovery("ما دلالة الورد الأحمر؟"), true);
  assert.equal(shouldAttemptRoseColourRecovery("معنى لون الوردة البيضاء"), true);
});

test("does not defer empty-result handling for unrelated searches", () => {
  assert.equal(shouldAttemptRoseColourRecovery("أحدث أخبار الذكاء الاصطناعي"), false);
  assert.equal(shouldAttemptRoseColourRecovery("أفضل أنواع السيارات"), false);
  assert.equal(shouldAttemptRoseColourRecovery("معاني ألوان الطيف"), false);
});
