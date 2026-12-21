"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { hasCompanyAnnouncementEvent } = require("../company-announcement-evidence");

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
