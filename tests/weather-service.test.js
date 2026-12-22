const test = require("node:test");
const assert = require("node:assert/strict");
const { extractWeatherIntent } = require("../weather-service");

test("recognizes Arabic weather request for Aqaba", () => {
  const result = extractWeatherIntent("كيف الجو بالعقبة؟");
  assert.equal(result.location, "عقبة");
  assert.equal(result.forecast, false);
});

test("recognizes English weather request for Tokyo", () => {
  const result = extractWeatherIntent("What's the weather in Tokyo now?");
  assert.equal(result.location, "Tokyo");
});

test("recognizes a forecast request for London", () => {
  const result = extractWeatherIntent("توقعات الطقس في لندن غداً");
  assert.equal(result.location, "لندن");
  assert.equal(result.forecast, true);
});

test("does not classify unrelated questions as weather", () => {
  assert.equal(extractWeatherIntent("اشرح لي الذكاء الاصطناعي"), null);
});

test("asks for a city when weather is requested without a location", () => {
  const result = extractWeatherIntent("كيف الطقس اليوم؟");
  assert.equal(result.location, "");
});
