"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { hasCompanyAnnouncementEvent, isOfficialCompanyDomain } = require("../company-announcement-evidence");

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
  const { getMissingCompanyCoverage } = require("../company-announcement-evidence");
  const answer = "### Google\nإعلان موثق [1].\n### OpenAI\nلم تتوفر أي مصادر [2].\n### Anthropic\nإعلان موثق [3].";
  assert.deepEqual(getMissingCompanyCoverage(answer, [
    { key: "google", label: "Google" },
    { key: "openai", label: "OpenAI" },
    { key: "anthropic", label: "Anthropic" }
  ]), ["openai"]);
});

test("detects omitted company sections", () => {
  const { getMissingCompanyCoverage } = require("../company-announcement-evidence");
  assert.deepEqual(getMissingCompanyCoverage("### Google\nUpdate [1].", [
    { key: "google", label: "Google" },
    { key: "openai", label: "OpenAI" }
  ]), ["openai"]);
});