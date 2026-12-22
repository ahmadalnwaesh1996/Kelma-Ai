const WEATHER_CACHE = new Map();
const WEATHER_CACHE_MAX_ENTRIES = 100;
let openMeteoCooldownUntil = 0;

function readWeatherCache(key) {
  const entry = WEATHER_CACHE.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    WEATHER_CACHE.delete(key);
    return null;
  }
  return entry.value;
}

function writeWeatherCache(key, value, ttlMs) {
  if (WEATHER_CACHE.size >= WEATHER_CACHE_MAX_ENTRIES) {
    const oldestKey = WEATHER_CACHE.keys().next().value;
    if (oldestKey) WEATHER_CACHE.delete(oldestKey);
  }
  WEATHER_CACHE.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function fetchCachedWeatherJson(url, signal, stage, ttlMs) {
  const key = String(url);
  const cached = readWeatherCache(key);
  if (cached) return cached;
  const value = await fetchWeatherJson(url, signal, stage);
  writeWeatherCache(key, value, ttlMs);
  return value;
}


const MET_NO_SYMBOLS_AR = [
  [/thunder/, "عواصف رعدية"],
  [/heavyrain|rainshowers/, "أمطار غزيرة"],
  [/lightrain|rain/, "أمطار"],
  [/heavysnow|snowshowers/, "ثلوج كثيفة"],
  [/lightsnow|snow/, "ثلوج"],
  [/sleet/, "مطر ثلجي"],
  [/fog/, "ضباب"],
  [/partlycloudy/, "غائم جزئياً"],
  [/cloudy/, "غائم"],
  [/fair/, "صحو غالباً"],
  [/clearsky/, "سماء صافية"]
];

function translateMetNoSymbol(value) {
  const symbol = String(value || "").toLowerCase().replace(/_(day|night|polartwilight)$/, "");
  for (const [pattern, translated] of MET_NO_SYMBOLS_AR) {
    if (pattern.test(symbol)) return translated;
  }
  return "حالة جوية غير محددة";
}

function getLocalWeatherDate(timestamp, timeZone = "UTC") {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return values.year + "-" + values.month + "-" + values.day;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function buildMetNoDailyRows(payload, count = 7, timeZone = "UTC") {
  const series = Array.isArray(payload?.properties?.timeseries) ? payload.properties.timeseries : [];
  const days = new Map();
  for (const item of series) {
    const date = getLocalWeatherDate(item.time, timeZone);
    const details = item.data?.instant?.details;
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !details) continue;
    if (!days.has(date)) days.set(date, []);
    const next = item.data?.next_6_hours || item.data?.next_1_hours || item.data?.next_12_hours;
    const hourlyPrecipitation = item.data?.next_1_hours?.details?.precipitation_amount;
    const precipitation = Number(hourlyPrecipitation ?? next?.details?.precipitation_amount);
    days.get(date).push({
      temperature: Number(details.air_temperature),
      symbol: item.data?.next_1_hours?.summary?.symbol_code || next?.summary?.symbol_code || "",
      precipitation: Number.isFinite(precipitation) ? precipitation : null
    });
  }
  return [...days.entries()].slice(0, count).map(([day, entries]) => {
    const temperatures = entries.map(x => x.temperature).filter(Number.isFinite);
    const representative = entries[Math.floor(entries.length / 2)];
    const precipitationValues = entries.map(x => x.precipitation).filter(Number.isFinite);
    const precipitationTotal = precipitationValues.length
      ? Math.round(precipitationValues.reduce((sum, value) => sum + value, 0) * 10) / 10
      : null;
    return {
      day,
      description: translateMetNoSymbol(representative?.symbol),
      max: temperatures.length ? Math.max(...temperatures) : "—",
      min: temperatures.length ? Math.min(...temperatures) : "—",
      rain: precipitationTotal,
      rainType: "amount"
    };
  });
}

async function fetchMetNoForecast(latitude, longitude, signal, timeZone = "UTC") {
  const url = "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=" +
    encodeURIComponent(latitude) + "&lon=" + encodeURIComponent(longitude);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("met_no_timeout")), 9000);
  const onAbort = () => controller.abort(signal.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "KelmaAI-weather/2.0 (forecast integration)" }
    });
    if (!response.ok) throw new Error("met_no_http_" + response.status);
    const payload = await response.json();
    const rows = buildMetNoDailyRows(payload, 7, timeZone);
    if (!rows.length) throw new Error("met_no_forecast_missing");
    return rows;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}

const WEATHER_CODES_AR = {
  0: "سماء صافية", 1: "صحو غالباً", 2: "غائم جزئياً", 3: "غائم",
  45: "ضباب", 48: "ضباب متجمد",
  51: "رذاذ خفيف", 53: "رذاذ متوسط", 55: "رذاذ كثيف",
  56: "رذاذ متجمد خفيف", 57: "رذاذ متجمد كثيف",
  61: "أمطار خفيفة", 63: "أمطار متوسطة", 65: "أمطار غزيرة",
  66: "مطر متجمد خفيف", 67: "مطر متجمد غزير",
  71: "ثلوج خفيفة", 73: "ثلوج متوسطة", 75: "ثلوج كثيفة", 77: "حبيبات ثلجية",
  80: "زخات مطر خفيفة", 81: "زخات مطر متوسطة", 82: "زخات مطر قوية",
  85: "زخات ثلج خفيفة", 86: "زخات ثلج كثيفة",
  95: "عواصف رعدية", 96: "عواصف رعدية مع بَرَد خفيف", 99: "عواصف رعدية مع بَرَد كثيف"
};

function translateBackupCondition(value) {
  const text = String(value || "").trim();
  const key = text.toLowerCase();
  const translations = [
    [/^(clear|sunny|clear sky)$/, "صافٍ"],
    [/partly cloudy/, "غائم جزئياً"],
    [/mostly cloudy/, "غائم غالباً"],
    [/overcast|cloudy/, "غائم"],
    [/mist|fog|haze/, "ضباب أو شبورة"],
    [/patchy rain|light rain|drizzle/, "أمطار خفيفة"],
    [/moderate rain/, "أمطار متوسطة"],
    [/heavy rain|torrential/, "أمطار غزيرة"],
    [/thunder/, "عواصف رعدية"],
    [/snow/, "ثلوج"],
    [/sleet|freezing/, "مطر متجمد"]
  ];
  for (const [pattern, translated] of translations) {
    if (pattern.test(key)) return translated;
  }
  return text || "حالة جوية غير محددة";
}

function extractWeatherIntent(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.length > 500) return null;
  const normalized = raw.toLowerCase();
  const intent = /(?:الطقس|الجو|درجة\s*الحرارة|درجات\s*الحرارة|تمطر|أمطار|امطار|ثلوج|رياح|الرطوبة|weather|forecast|temperature|rain(?:ing)?|snow(?:ing)?|wind|humidity)/i.test(normalized);
  if (!intent) return null;

  let location = "";
  const patterns = [
    /(?:الطقس|الجو|درجة\s*الحرارة|درجات\s*الحرارة)\s*(?:في|بمدينة|بمنطقة|بـ)?\s+(.+?)(?=\s+(?:الآن|حاليا|حاليًا|اليوم|غدا|غداً|بكرة|غدًا|هذا الأسبوع|هذا الاسبوع|خلال الأيام القادمة|خلال الايام القادمة|الأيام القادمة|الايام القادمة|الأيام المقبلة|الأسبوع القادم|الاسبوع القادم|now|today|tomorrow|this week)\b|[؟?!.،,]|$)/i,
    /(?:weather|forecast|temperature|rain|snow)\s+(?:in|for|at)\s+(.+?)(?=\s+(?:now|today|tomorrow|this week)\b|[؟?!.،,]|$)/i,
    /(?:في|بمدينة|بمنطقة)\s+(.+?)(?=\s+(?:الآن|حاليا|حاليًا|اليوم|غدا|غداً|بكرة|غدًا|هذا الأسبوع|هذا الاسبوع)\b|[؟?!.،,]|$)/i,
    /\b(?:in|for|at)\s+([a-z][a-z .'-]{1,70}?)(?=\s+(?:now|today|tomorrow|this week)\b|[؟?!.،,]|$)/i
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    if (match?.[1]) { location = match[1].trim(); break; }
  }
  if (!location) {
    const compact = raw.replace(/[؟?!.،,]/g, " ").replace(/\s+/g, " ").trim();
    const stripped = compact
      .replace(/^(?:ما|كيف|كم|هل|اعطني|أعطني|اريد|أريد)\s+/i, "")
      .replace(/^(?:حالة\s+)?(?:الطقس|الجو|درجة\s*الحرارة|weather|forecast|temperature)\s*/i, "")
      .replace(/^(?:في|بمدينة|بمنطقة|in|for|at)\s*/i, "").trim();
    if (stripped && stripped.length <= 80 && !/^(?:الآن|اليوم|غدا|غداً|now|today|tomorrow)$/i.test(stripped)) location = stripped;
  }
  location = location.replace(/^(?:بال|ب|المدينة\s+)?/i, "").trim();
  location = location.replace(/\s+(?:الآن|حاليا|حاليًا|اليوم|غدا|غداً|بكرة|غدًا|now|today|tomorrow|this week)$/i, "").trim();
  // Keep forecast-period wording out of the extracted city name.
  location = location.replace(/\s+(?:(?:خلال|في)\s+)?(?:الأيام|الايام)\s+(?:القادمة|المقبلة)|\s+(?:الأسبوع|الاسبوع)\s+(?:القادم|المقبل)|\s+هذا\s+الأسبوع$/i, "").trim();
  if (!location || location.length > 80 || /^(?:الآن|اليوم|غدا|غداً|now|today|tomorrow)$/i.test(location)) return { location: "", forecast: /غدا|غداً|بكرة|غدًا|tomorrow|هذا الأسبوع|this week/i.test(raw) };
  return {
    location,
    forecast: /غدا|غداً|بكرة|غدًا|توقعات|الأسبوع|الاسبوع|الأيام القادمة|الايام القادمة|الأيام المقبلة|خلال الأيام|خلال الايام|الأسبوع القادم|الاسبوع القادم|tomorrow|forecast|this week|next week/i.test(raw)
  };
}

async function fetchWeatherJson(url, signal, stage) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  const onAbort = () => controller.abort(signal.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch(url, { signal: controller.signal });
      if (response.ok) return await response.json();
      const status = response.status;
      if (attempt === 0 && (status === 429 || status >= 500)) {
        const retryAfter = Number(response.headers?.get?.("retry-after"));
        const retryDelay = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 3000)
          : status === 429 ? 2000 : 750;
        await new Promise(resolve => setTimeout(resolve, retryDelay));
        continue;
      }
      throw new Error(stage + "_http_" + status);
    }
    throw new Error(stage + "_unavailable");
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}

async function getWeatherAnswer(userText, signal) {
  const intent = extractWeatherIntent(userText);
  if (!intent) return null;
  if (!intent.location) {
    return { handled: true, answer: "ما المدينة أو المنطقة التي تريد معرفة الطقس فيها؟ اكتب اسم أي مدينة حول العالم." };
  }
  try {
    // Try the original spelling first, then common Arabic spelling variants and
    // a small set of well-known international aliases (e.g. Aqaba).
    const locationCandidates = [...new Set([
      intent.location,
      intent.location.replace(/ه$/, "ة"),
      intent.location.replace(/^ال/, ""),
      intent.location === "العقبة" || intent.location === "عقبة" || intent.location === "عقبه" ? "Aqaba" : ""
    ].filter(Boolean))];
    let places = [];
    for (const candidate of locationCandidates) {
      const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
      geoUrl.search = new URLSearchParams({
        name: candidate, count: "5", language: "ar", format: "json"
      }).toString();
      const geo = await fetchCachedWeatherJson(geoUrl, signal, "geocoding", 24 * 60 * 60 * 1000);
      places = Array.isArray(geo.results) ? geo.results : [];
      if (places.length) break;
    }
    if (!places.length) {
      return { handled: true, answer: "لم أتمكن من العثور على موقع باسم «" + intent.location + "». جرّب كتابة اسم المدينة مع الدولة." };
    }
    const place = places[0];
    const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
    forecastUrl.search = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      forecast_days: "7",
      timezone: "auto"
    }).toString();
    let weather;
    let current;
    let description;
    let temp;
    let feels;
    let humidity;
    let wind;
    let precipitation;
    let updatedAt;
    let dailyRows = [];
    let temperatureUnit = "°C";
    let windUnit = "كم/س";
    let precipitationUnit = "مم";
    let weatherSource = "Open-Meteo";
    try {
      if (Date.now() < openMeteoCooldownUntil) {
        throw new Error("forecast_rate_limited_cooldown");
      }
      weather = await fetchCachedWeatherJson(forecastUrl, signal, "forecast", 5 * 60 * 1000);
      current = weather.current;
      if (!current) throw new Error("weather_missing");
      description = WEATHER_CODES_AR[current.weather_code] || "حالة جوية غير محددة";
      temp = Math.round(Number(current.temperature_2m) * 10) / 10;
      feels = Math.round(Number(current.apparent_temperature) * 10) / 10;
      humidity = Math.round(Number(current.relative_humidity_2m));
      wind = Math.round(Number(current.wind_speed_10m) * 10) / 10;
      precipitation = current.precipitation;
      updatedAt = String(current.time || "").replace("T", " ");
      temperatureUnit = weather.current_units?.temperature_2m || temperatureUnit;
      windUnit = weather.current_units?.wind_speed_10m || windUnit;
      precipitationUnit = weather.current_units?.precipitation || precipitationUnit;
      if (intent.forecast && weather.daily?.time?.length) {
        dailyRows = weather.daily.time.slice(0, 7).map((day, i) => ({
          day,
          description: WEATHER_CODES_AR[weather.daily.weather_code?.[i]] || "غير محدد",
          max: weather.daily.temperature_2m_max?.[i],
          min: weather.daily.temperature_2m_min?.[i],
          rain: weather.daily.precipitation_probability_max?.[i] ?? "—"
        }));
      }
    } catch (primaryError) {
      // A 429 usually applies to the shared hosting IP; pause primary forecast
      // requests briefly instead of immediately repeating a request that will fail.
      if (primaryError?.message === "forecast_http_429") {
        openMeteoCooldownUntil = Date.now() + 60 * 1000;
      }
      // Keep the primary-provider failure visible in server logs for diagnosis.
      console.warn("Primary weather provider failed; switching to wttr.in:", {
        message: primaryError?.message || String(primaryError),
        name: primaryError?.name || "Error"
      });
      // Open-Meteo may temporarily rate-limit shared hosting IPs; use wttr.in as a keyless backup.
      const backupUrl = "https://wttr.in/" + encodeURIComponent([place.name, place.country].filter(Boolean).join(",")) + "?format=j1";
      const backup = await fetchCachedWeatherJson(backupUrl, signal, "weather_backup", 5 * 60 * 1000);
      weatherSource = "wttr.in";
      const condition = backup.current_condition?.[0];
      if (!condition) throw primaryError;
      current = condition;
      description = translateBackupCondition(condition.lang_ar?.[0]?.value || condition.weatherDesc?.[0]?.value);
      temp = Number(condition.temp_C);
      feels = Number(condition.FeelsLikeC);
      humidity = Number(condition.humidity);
      wind = Number(condition.windspeedKmph);
      precipitation = Number(condition.precipMM || 0);
      updatedAt = String(condition.localObsDateTime || backup.time_zone?.[0]?.localtime || "غير متاح");
      if (intent.forecast) {
        try {
          dailyRows = await fetchMetNoForecast(place.latitude, place.longitude, signal, place.timezone || weather?.timezone || "UTC");
          if (dailyRows.length) weatherSource = "wttr.in للحالة الحالية وMET Norway للتوقعات";
        } catch (metError) {
          console.warn("MET Norway forecast unavailable; keeping wttr.in forecast:", {
            message: metError?.message || String(metError),
            name: metError?.name || "Error"
          });
          if (Array.isArray(backup.weather)) {
            dailyRows = backup.weather.slice(0, 7).map(day => ({
              day: day.date,
              description: translateBackupCondition(day.hourly?.[4]?.lang_ar?.[0]?.value || day.hourly?.[4]?.weatherDesc?.[0]?.value),
              max: day.maxtempC,
              min: day.mintempC,
              rain: day.hourly?.reduce((max, hour) => Math.max(max, Number(hour.chanceofrain || 0)), 0) ?? "—"
            }));
          }
        }
      }
    }
    const placeName = [place.name, place.admin1, place.country].filter(Boolean).join("، ");
    let answer = "### الطقس الآن في " + placeName + "\n\n" +
      "**الحالة:** " + description + "\n" +
      "**درجة الحرارة:** " + temp + temperatureUnit + "\n" +
      "**المحسوسة:** " + feels + temperatureUnit + "\n" +
      "**الرطوبة:** " + humidity + "%\n" +
      "**سرعة الرياح:** " + wind + " " + windUnit + "\n" +
      "**الهطول الحالي:** " + precipitation + " " + precipitationUnit + "\n" +
      "**آخر تحديث:** " + updatedAt + " (التوقيت المحلي للمدينة)";
    if (intent.forecast && dailyRows.length) {
      const availableDaysLabel = dailyRows.length === 1 ? "يوم واحد" : dailyRows.length === 2 ? "يومان" : dailyRows.length + " أيام";
      const usesPrecipitationAmount = dailyRows.some(day => day.rainType === "amount");
      const precipitationHeading = usesPrecipitationAmount ? "الهطول المتوقع (مم)" : "احتمال الهطول";
      answer += "\n\n### توقعات الأيام القادمة (" + availableDaysLabel + " متاحة)\n\n| اليوم | الحالة | العظمى | الصغرى | " + precipitationHeading + " |\n|---|---|---:|---:|---:|";
      for (const day of dailyRows) {
        const rainValue = day.rain == null || day.rain === "غير متاح"
          ? "غير متاح"
          : day.rain + (day.rainType === "amount" ? " مم" : "%");
        answer += "\n| " + day.day + " | " + day.description +
          " | " + day.max + "°C | " + day.min + "°C | " + rainValue + " |";
      }
    }
    answer += "\n\n**جودة الهواء:** غير متاحة ضمن بيانات الطقس الحالية.\n\n**المصدر:** " + weatherSource + ". قد تختلف الظروف الفعلية محلياً.";
    return { handled: true, answer };
  } catch (error) {
    if (error.name === "AbortError") throw error;
    console.warn("Weather lookup unavailable:", { message: error.message, name: error.name });
    return { handled: true, answer: "تعذر جلب بيانات الطقس المباشرة لـ«" + intent.location + "» حالياً. حاول مرة أخرى بعد قليل." };
  }
}

module.exports = { extractWeatherIntent, getWeatherAnswer, translateBackupCondition, translateMetNoSymbol, buildMetNoDailyRows, getLocalWeatherDate };
