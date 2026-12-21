"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { hasCompanyAnnouncementEvent, isCompanyMonthlyRoundup, hasCompanyDatedUpdateHistory, isCompanyUpdatesIndex, isCompanyModelCardPage, cleanCompanyAnnouncementExcerpt, buildCompanyOfficialSearchQuery, isOfficialCompanyDomain, getMissingCompanyCoverage, parseCompanyDate, extractCompanyPublicationDate } = require("../company-announcement-evidence");

test("accepts an announcement event found in the extracted page body", () => {
  assert.equal(
    hasCompanyAnnouncementEvent("OpenAI newsroom update", "The company announced a new research program in December."),
    true
  );
});

test("accepts an announcement event in the title or lead", () => {
  assert.equal(
    hasCompanyAnnouncementEvent("Anthropic announced a new partnership", "Details follow."),
    true
  );
});

test("rejects company pages with no concrete event evidence", () => {
  assert.equal(
    hasCompanyAnnouncementEvent("About Anthropic", "Our company builds reliable AI systems."),
    false
  );
});


test("recognizes official company domains without requiring the company name in page text", () => {
  assert.equal(isOfficialCompanyDomain("openai", "https://openai.com/news/product-releases/"), true);
  assert.equal(isOfficialCompanyDomain("anthropic", "https://www.anthropic.com/news"), true);
  assert.equal(isOfficialCompanyDomain("google", "https://deepmind.google/models/"), true);
});

test("does not treat unrelated or lookalike domains as official company sources", () => {
  assert.equal(isOfficialCompanyDomain("openai", "https://openai.com.attacker.example/news"), false);
  assert.equal(isOfficialCompanyDomain("anthropic", "https://reuters.com/technology/news"), false);
});

test("detects company sections that claim no sources despite having a section", () => {
  const answer = "### Google\nإعلان موثق [1].\n### OpenAI\nلم تتوفر أي مصادر [2].\n### Anthropic\nإعلان موثق [3].";
  assert.deepEqual(getMissingCompanyCoverage(answer, [
    { key: "google", label: "Google" },
    { key: "openai", label: "OpenAI" },
    { key: "anthropic", label: "Anthropic" }
  ]), ["openai"]);
});

test("detects omitted company sections", () => {
  assert.deepEqual(getMissingCompanyCoverage("### Google\nUpdate [1].", [
    { key: "google", label: "Google" },
    { key: "openai", label: "OpenAI" }
  ]), ["openai"]);
});
test("recognizes numbered Arabic company headings and detects only uncited sections", () => {
  const answer = [
    "### 1. شركة Google",
    "إعلان موثق [1].",
    "### 2. شركة OpenAI",
    "عُثر على صفحة مرتبطة بالشركة دون إحالة أو إعلان مؤرخ.",
    "### 3. شركة Anthropic",
    "إعلان موثق [3]."
  ].join("\n");
  assert.deepEqual(getMissingCompanyCoverage(answer, [
    { key: "google", label: "Google" },
    { key: "openai", label: "OpenAI" },
    { key: "anthropic", label: "Anthropic" }
  ]), ["openai"]);
});


test("accepts an official company citation in the dedicated links section", () => {
  const answer = [
    "### Google",
    "لم يمكن التحقق من إعلان مؤرخ ضمن النص المتاح.",
    "### OpenAI",
    "لم يمكن التحقق من إعلان مؤرخ ضمن النص المتاح.",
    "### روابط المصادر الرسمية حسب الشركة",
    "#### Google",
    "- [Google Newsroom](https://blog.google/) [1]",
    "#### OpenAI",
    "- [OpenAI News](https://openai.com/news/) [2]"
  ].join("\n");
  assert.deepEqual(getMissingCompanyCoverage(answer, [
    { key: "google", label: "Google" },
    { key: "openai", label: "OpenAI" }
  ]), []);
});

test("rejects Google-style monthly recaps even when the page itself is dated in the requested month", () => {
  assert.equal(isCompanyMonthlyRoundup(
    "The latest AI news we announced in November 2026",
    "Here’s a recap of some of our biggest updates from November.",
    "Here’s a look back at some of our AI announcements from November."
  ), true);
});

test("does not reject a direct dated product announcement as a monthly roundup", () => {
  assert.equal(isCompanyMonthlyRoundup(
    "Introducing a new AI model",
    "Published December 14, 2026",
    "Today we are launching the new model."
  ), false);
});


test("rejects aggregate release-notes pages as individually dated company announcements", () => {
  assert.equal(isCompanyUpdatesIndex(
    "ChatGPT release notes | OpenAI Help Center",
    "https://help.openai.com/en/articles/6825453-chatgpt-release-notes"
  ), true);
});

test("rejects model-card pages as announcement evidence when their page date may be an update date", () => {
  assert.equal(isCompanyModelCardPage(
    "Gemini Helium - Model Card — Google DeepMind",
    "https://deepmind.google/models/model-cards/gemini-helium/"
  ), true);
  assert.equal(isCompanyModelCardPage(
    "Introducing a new AI model",
    "https://deepmind.google/models/introducing-a-new-model/"
  ), false);
});

test("does not reject a direct dated company announcement page", () => {
  assert.equal(isCompanyUpdatesIndex(
    "Introducing a new ChatGPT feature",
    "https://openai.com/index/introducing-a-new-chatgpt-feature/"
  ), false);
});


test("rejects rolling announcement pages with explicit dated update history", () => {
  assert.equal(hasCompanyDatedUpdateHistory([
    "Update on December 11, 2026: Learn about the latest model.",
    "Update on November 17, 2026: Learn about another model.",
    "Update on September 29, 2026: Learn about an earlier model."
  ].join("\\n")), true);
});

test("does not reject a direct announcement without dated update history", () => {
  assert.equal(hasCompanyDatedUpdateHistory(
    "Today we are introducing a new model, available starting now."
  ), false);
});

test("cleans related-story navigation and dated teasers from company announcement excerpts", () => {
  const excerpt = cleanCompanyAnnouncementExcerpt([
    "# Anthropic Economic Index data release: December 2026",
    "Nov 5, 2026 AI for scientific discovery: How researchers use Claude",
    "View more",
    "We launched the Anthropic Economic Index in February 2025 to understand how AI is changing the economy."
  ].join("\n"), "Anthropic Economic Index data release: December 2026");
  assert.equal(excerpt, "We launched the Anthropic Economic Index in February 2025 to understand how AI is changing the economy.");
});


test("builds an official-company search query across every Google AI newsroom domain", () => {
  const query = buildCompanyOfficialSearchQuery({
    label: "Google",
    searchTerms: "Gemini Google AI product model research",
    officialDomains: ["blog.google", "deepmind.google", "ai.google"]
  }, "2026-12-01 to 2026-12-21");
  assert.match(query, /site:blog\.google/);
  assert.match(query, /site:deepmind\.google/);
  assert.match(query, /site:ai\.google/);
  assert.match(query, /Gemini Google AI product model research/);
  assert.doesNotMatch(query, /\"Google\"/);
  assert.match(query, /2026-12-01 to 2026-12-21/);
});

test("removes extracted numeric citation markers from announcement excerpts", () => {
  assert.equal(cleanCompanyAnnouncementExcerpt(
    "A new voice model supports full-duplex video. Live [2]",
    "Introducing GPT-Live-1.2"
  ), "A new voice model supports full-duplex video. Live");
});


test("rejects recap pages even when their title does not say monthly recap", () => {
  assert.equal(isCompanyMonthlyRoundup("DevDay 2026 Recap", "", "More than 20 announcements."), true);
});

test("parses publication dates from the page prelude and prefers them over search metadata", () => {
  assert.equal(parseCompanyDate("September 29, 2026"), "2026-09-29");
  assert.equal(parseCompanyDate("10 December 2026"), "2026-12-10");
  assert.equal(extractCompanyPublicationDate({
    metadata: { publishedTime: "2026-12-11" }
  }, "# DevDay 2026 Recap\nSeptember 29, 2026\nAt DevDay, we announced new tools."), "2026-09-29");
});

test("falls back to an explicit search publication date when the page prelude has none", () => {
  assert.equal(extractCompanyPublicationDate({
    metadata: { publishedTime: "2026-12-15T10:00:00Z" }
  }, "# Research update\nWe are sharing our findings today."), "2026-12-15");
});


test("truncates long announcement excerpts at a sentence boundary", () => {
  const first = "The company introduced a new agent and explained its capabilities. ";
  const second = "It will roll out gradually to more regions over the coming weeks. ";
  const third = "Additional details describe privacy controls and supported integrations. ";
  const excerpt = cleanCompanyAnnouncementExcerpt(first + second + third.repeat(8), "Announcement");
  assert.ok(excerpt.length <= 420);
  assert.match(excerpt, /[.!؟…]$/);
  assert.doesNotMatch(excerpt, /capabilitie$/);
});
