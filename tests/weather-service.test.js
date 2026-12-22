const test = require("node:test");
const assert = require("node:assert/strict");
const { extractWeatherIntent, translateBackupCondition } = require("../weather-service");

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

test("extracts city separately from Arabic upcoming-days wording", () => {
  const result = extractWeatherIntent("كيف الطقس في العقبة خلال الأيام القادمة؟");
  assert.equal(result.location, "العقبة");
  assert.equal(result.forecast, true);
});

test("recognizes upcoming-days wording without the definite article", () => {
  const result = extractWeatherIntent("حالة الجو بالعقبة خلال الايام القادمة");
  assert.equal(result.location, "عقبة");
  assert.equal(result.forecast, true);
});


test("does not classify unrelated questions as weather", () => {
  assert.equal(extractWeatherIntent("اشرح لي الذكاء الاصطناعي"), null);
});

test("asks for a city when weather is requested without a location", () => {
  const result = extractWeatherIntent("كيف الطقس اليوم؟");
  assert.equal(result.location, "");
});


test("translates English conditions returned by backup forecast", () => {
  assert.equal(translateBackupCondition("Partly cloudy"), "غائم جزئياً");
  assert.equal(translateBackupCondition("Moderate rain"), "أمطار متوسطة");
  assert.equal(translateBackupCondition("Thunderstorm"), "عواصف رعدية");
});

test("keeps an unknown backup condition readable instead of inventing a translation", () => {
  assert.equal(translateBackupCondition("Dust storm"), "Dust storm");
});
