const test = require("node:test");
const assert = require("node:assert/strict");
const { extractWeatherIntent, translateBackupCondition, translateMetNoSymbol, buildMetNoDailyRows } = require("../weather-service");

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

test("translates MET Norway forecast symbols into Arabic", () => {
  assert.equal(translateMetNoSymbol("partlycloudy_day"), "غائم جزئياً");
  assert.equal(translateMetNoSymbol("heavyrain"), "أمطار غزيرة");
  assert.equal(translateMetNoSymbol("clearsky_night"), "سماء صافية");
});

test("builds daily high and low temperatures from MET Norway time series", () => {
  const payload = { properties: { timeseries: [
    { time: "2026-12-22T06:00:00Z", data: { instant: { details: { air_temperature: 14 } }, next_6_hours: { summary: { symbol_code: "partlycloudy_day" }, details: { precipitation_amount: 0 } } } },
    { time: "2026-12-22T12:00:00Z", data: { instant: { details: { air_temperature: 22 } }, next_6_hours: { summary: { symbol_code: "cloudy_day" }, details: { precipitation_amount: 0 } } } },
    { time: "2026-12-23T06:00:00Z", data: { instant: { details: { air_temperature: 16 } }, next_6_hours: { summary: { symbol_code: "lightrain_day" }, details: { precipitation_amount: 1 } } } }
  ] } };
  const rows = buildMetNoDailyRows(payload);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].day, "2026-12-22");
  assert.equal(rows[0].max, 22);
  assert.equal(rows[0].min, 14);
  assert.equal(rows[1].description, "أمطار");
  assert.equal(rows[0].rain, 0);
  assert.equal(rows[0].rainType, "amount");
  assert.equal(rows[1].rain, 1);
});

test("falls back to MET Norway forecast when Open-Meteo is unavailable", async () => {
  const originalFetch = global.fetch;
  const requested = [];
  global.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    requested.push(url.toString());
    if (url.hostname === "geocoding-api.open-meteo.com") {
      return new Response(JSON.stringify({ results: [{ name: "Fallback Test City", country: "Test", latitude: 31.0, longitude: 35.0, timezone: "Asia/Amman" }] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.hostname === "api.open-meteo.com" && url.pathname === "/v1/forecast") {
      return new Response("temporarily unavailable", { status: 503 });
    }
    if (url.hostname === "wttr.in" && url.pathname.length > 1) {
      return new Response(JSON.stringify({
        current_condition: [{
          lang_ar: [{ value: "سماء صافية" }],
          temp_C: "16", FeelsLikeC: "14", humidity: "45",
          windspeedKmph: "8", precipMM: "0", localObsDateTime: "2026-12-22 09:30 AM"
        }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.hostname === "api.met.no" && url.pathname.startsWith("/weatherapi/locationforecast")) {
      return new Response(JSON.stringify({ properties: { timeseries: [
        { time: "2026-12-22T20:00:00Z", data: { instant: { details: { air_temperature: 14 } }, next_6_hours: { summary: { symbol_code: "partlycloudy_day" }, details: { precipitation_amount: 0 } } } },
        { time: "2026-12-22T22:30:00Z", data: { instant: { details: { air_temperature: 22 } }, next_1_hours: { summary: { symbol_code: "cloudy_day" }, details: { precipitation_amount: 0.5 } } } },
        { time: "2026-12-23T03:00:00Z", data: { instant: { details: { air_temperature: 16 } }, next_1_hours: { summary: { symbol_code: "lightrain_day" }, details: { precipitation_amount: 1.2 } } } }
      ] } }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected weather request: " + url);
  };
  try {
    const { getWeatherAnswer } = require("../weather-service");
    const result = await getWeatherAnswer("توقعات الطقس في Fallback Test City خلال الأيام القادمة");
    assert.equal(result.handled, true);
    assert.match(result.answer, /wttr\.in للحالة الحالية وMET Norway للتوقعات/);
    assert.match(result.answer, /2026-12-22/);
    assert.match(result.answer, /22°C/);
    assert.ok(requested.some(value => { const url = new URL(value); return url.hostname === "api.met.no" && url.pathname.startsWith("/weatherapi/locationforecast"); }));
  } finally {
    global.fetch = originalFetch;
  }
});

test("keeps wttr.in daily forecasts when MET Norway is unavailable", async () => {
  const originalFetch = global.fetch;
  const requested = [];
  global.fetch = async (input) => {
    const url = new URL(String(input));
    requested.push(url.toString());
    if (url.hostname === "geocoding-api.open-meteo.com") {
      return new Response(JSON.stringify({ results: [{ name: "Wttr Backup Only City", country: "Test", latitude: 31.0, longitude: 35.0, timezone: "Asia/Amman" }] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.hostname === "api.open-meteo.com" && url.pathname === "/v1/forecast") {
      return new Response("temporarily unavailable", { status: 503 });
    }
    if (url.hostname === "wttr.in" && url.pathname.length > 1) {
      return new Response(JSON.stringify({
        current_condition: [{ lang_ar: [{ value: "سماء صافية" }], temp_C: "16", FeelsLikeC: "14", humidity: "45", windspeedKmph: "8", precipMM: "0", localObsDateTime: "2026-12-22 09:30 AM" }],
        weather: [
          { date: "2026-12-22", maxtempC: "22", mintempC: "14", hourly: [{ chanceofrain: "10" }, { chanceofrain: "30" }] },
          { date: "2026-12-23", maxtempC: "21", mintempC: "13", hourly: [{ chanceofrain: "20" }] },
          { date: "2026-12-24", maxtempC: "20", mintempC: "12", hourly: [{ chanceofrain: "5" }] }
        ]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.hostname === "api.met.no" && url.pathname.startsWith("/weatherapi/locationforecast")) {
      return new Response("temporarily unavailable", { status: 503 });
    }
    throw new Error("Unexpected weather request: " + url);
  };
  try {
    const { getWeatherAnswer } = require("../weather-service");
    const result = await getWeatherAnswer("توقعات الطقس في Wttr Backup Only City خلال الأيام القادمة");
    assert.equal(result.handled, true);
    assert.match(result.answer, /المصدر:\*\* wttr\.in/);
    assert.match(result.answer, /توقعات الأيام القادمة \(3 أيام متاحة\)/);
    assert.match(result.answer, /احتمال الهطول/);
    assert.match(result.answer, /30%/);
    assert.ok(requested.some(value => { const url = new URL(value); return url.hostname === "api.met.no" && url.pathname.startsWith("/weatherapi/locationforecast"); }));
  } finally {
    global.fetch = originalFetch;
  }
});

test("groups MET Norway timestamps by the requested city's local calendar date", () => {
  const { getLocalWeatherDate } = require("../weather-service");
  assert.equal(getLocalWeatherDate("2026-12-22T22:30:00Z", "Asia/Amman"), "2026-12-23");
  assert.equal(getLocalWeatherDate("2026-12-22T22:30:00Z", "America/Los_Angeles"), "2026-12-22");
  assert.equal(getLocalWeatherDate("invalid-date", "Asia/Amman"), "");
});

test("builds MET Norway daily rows using the city's local timezone", () => {
  const payload = { properties: { timeseries: [
    { time: "2026-12-22T20:00:00Z", data: { instant: { details: { air_temperature: 18 } }, next_6_hours: { summary: { symbol_code: "clearsky_day" }, details: { precipitation_amount: 0 } } } },
    { time: "2026-12-22T22:30:00Z", data: { instant: { details: { air_temperature: 16 } }, next_6_hours: { summary: { symbol_code: "partlycloudy_night" }, details: { precipitation_amount: 0 } } } },
    { time: "2026-12-23T03:00:00Z", data: { instant: { details: { air_temperature: 15 } }, next_6_hours: { summary: { symbol_code: "cloudy_day" }, details: { precipitation_amount: 1 } } } }
  ] } };
  const rows = buildMetNoDailyRows(payload, 7, "Asia/Amman");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].day, "2026-12-22");
  assert.equal(rows[0].max, 18);
  assert.equal(rows[1].day, "2026-12-23");
  assert.equal(rows[1].min, 15);
});
