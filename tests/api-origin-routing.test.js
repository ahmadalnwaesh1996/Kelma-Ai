const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

test("browser API requests use the same-origin Worker proxy", () => {
  const appSource = readFileSync(join(__dirname, "..", "app.js"), "utf8");
  assert.match(
    appSource,
    /const API_URL\s*=\s*window\.location\.origin\s*;/
  );
  assert.doesNotMatch(
    appSource,
    /const API_URL\s*=\s*['"]https:\/\/kelma-ai-test\.onrender\.com['"]/
  );
});
