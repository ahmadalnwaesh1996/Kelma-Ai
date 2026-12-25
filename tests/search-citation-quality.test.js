"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildNewsCitationCoverageNotice } = require("../search-citation-quality");

test("does not warn when fewer than two independent publishers are available", () => {
  assert.equal(buildNewsCitationCoverageNotice({ availableDomains: 1, citedDomains: 1 }), "");
  assert.equal(buildNewsCitationCoverageNotice({ availableDomains: 0, citedDomains: 0 }), "");
});

test("does not warn when the answer cites the required independent publishers", () => {
  assert.equal(buildNewsCitationCoverageNotice({ availableDomains: 3, citedDomains: 3 }), "");
  assert.equal(buildNewsCitationCoverageNotice({ availableDomains: 2, citedDomains: 2 }), "");
});

test("warns when a current-news answer cites fewer publishers than the verified pool supports", () => {
  const notice = buildNewsCitationCoverageNotice({ availableDomains: 4, citedDomains: 1 });
  assert.match(notice, /1 من نطاقات نشر مختلفة/);
  assert.match(notice, /4 نطاقات نشر/);
  assert.match(notice, /لا تعتبر الأخبار المذكورة مؤكدة من مصادر متعددة/);
});

test("normalizes invalid and negative publisher counts safely", () => {
  assert.equal(buildNewsCitationCoverageNotice({ availableDomains: -1, citedDomains: 0 }), "");
  assert.equal(buildNewsCitationCoverageNotice({ availableDomains: 3, citedDomains: Number.NaN }).includes("0 من نطاقات نشر"), true);
});
