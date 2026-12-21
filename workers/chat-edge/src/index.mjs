const DEFAULT_MODEL = "gemini-3.8-flash";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";
const ALLOWED_ORIGIN = "https://auth-integration-kelma-ai.kelma-ai-app.workers.dev";
const SUPABASE_URL = "https://dpnodnnlxbjjxqmgjwuq.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_xn8oQxMTBv-KaYA61MlNYg_DfivBfrw";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}

function corsHeaders(origin) {
  return origin === ALLOWED_ORIGIN ? {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  } : { "Vary": "Origin" };
}

function parseKeys(list, single) {
  return [...new Set(String(list || single || "").split(",").map(x => x.trim()).filter(Boolean))];
}

function buildContents(message, history) {
  const previous = Array.isArray(history)
    ? history.filter(item => item && ["user", "model"].includes(item.role) &&
        typeof item.text === "string" && item.text.trim()).slice(-12)
    : [];
  const selected = [];
  let remaining = 32000;
  for (const item of [...previous].reverse()) {
    if (remaining <= 0) break;
    const text = item.text.trim().slice(0, Math.min(6000, remaining));
    if (text) selected.unshift({ role: item.role, parts: [{ text }] });
    remaining -= text.length;
  }
  selected.push({ role: "user", parts: [{ text: message.slice(0, 10000) }] });
  return selected;
}

function currentSystemInstruction() {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Amman", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
  return `أنت Kelma AI، مساعد ذكي عربي ودود ومحترف.
أجب مباشرة وبوضوح، واستخدم العربية ما لم يطلب المستخدم لغة أخرى. لا تبدأ بترحيب زائد ولا تعرّف بنفسك في كل إجابة. لا تختلق مصادر أو روابط أو معلومات حديثة. استخدم الجداول عند الحاجة فقط، وأكمل صفوفها. التاريخ الحالي المعتمد: ${date} (بتوقيت Asia/Amman). عند حساب العمر اطرح سنة واحدة فقط إذا لم يأتِ عيد الميلاد بعد في السنة الحالية؛ وإذا عُرفت سنة الميلاد فقط فاذكر نطاقاً من عمرين.`;
}

async function verifySession(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const response = await fetch((env.SUPABASE_URL || SUPABASE_URL) + "/auth/v1/user", {
    headers: {
      apikey: env.SUPABASE_ANON_KEY || SUPABASE_ANON_KEY,
      Authorization: "Bearer " + match[1]
    },
    signal: AbortSignal.timeout(7000)
  });
  return response.ok;
}

async function requestGemini(model, contents, key, signal, env) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: currentSystemInstruction() }] },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
      }),
      signal
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error?.message || "Gemini request failed");
    error.status = response.status;
    throw error;
  }
  const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
  if (!answer) throw new Error("Gemini returned an empty response");
  return answer;
}

async function requestOpenRouter(contents, key, signal, env) {
  const messages = [{ role: "system", content: currentSystemInstruction() }];
  for (const item of contents) {
    const text = (item.parts || []).map(part => part.text || "").join("\n");
    if (text.trim()) messages.push({ role: item.role === "model" ? "assistant" : "user", content: text });
  }
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
      "HTTP-Referer": "https://kelma-ai.pages.dev",
      "X-Title": "Kelma AI"
    },
    body: JSON.stringify({
      model: env.OPENROUTER_MODEL || "openrouter/free",
      messages,
      max_tokens: 2048,
      temperature: 0.7
    }),
    signal
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "OpenRouter request failed");
  const content = data.choices?.[0]?.message?.content;
  const answer = Array.isArray(content) ? content.map(x => x.text || "").join("\n").trim() : String(content || "").trim();
  if (!answer) throw new Error("OpenRouter returned an empty response");
  return answer;
}

async function answerChat(body, env, signal) {
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return { error: "اكتب رسالة أولاً." , status: 400 };
  // This edge prototype intentionally handles text-only authenticated chats.
  // Attachments, images, and web search continue to use the existing Render backend.
  if ((Array.isArray(body.images) && body.images.length) ||
      (typeof body.attachmentsText === "string" && body.attachmentsText.trim())) {
    return { error: "EDGE_FALLBACK_REQUIRED", code: "EDGE_FALLBACK_REQUIRED", status: 501 };
  }

  const contents = buildContents(message, body.history);
  const geminiKeys = parseKeys(env.GEMINI_API_KEYS, env.GEMINI_API_KEY);
  const openRouterKeys = parseKeys(env.OPENROUTER_API_KEYS, env.OPENROUTER_API_KEY);
  let lastError;
  if (geminiKeys.length) {
    for (const model of [env.GEMINI_MODEL || DEFAULT_MODEL, env.GEMINI_FALLBACK_MODEL || FALLBACK_MODEL]) {
      for (const key of geminiKeys) {
        try {
          return { answer: await requestGemini(model, contents, key, signal, env) };
        } catch (error) {
          lastError = error;
          if (![408, 429, 500, 502, 503, 504].includes(error.status)) break;
        }
      }
    }
  }
  if (openRouterKeys.length) {
    for (const key of openRouterKeys) {
      try { return { answer: await requestOpenRouter(contents, key, signal, env) }; }
      catch (error) { lastError = error; }
    }
  }
  return {
    error: "تعذر الحصول على رد من مزودي الذكاء الاصطناعي. سيُعاد توجيه الطلب إلى الخادم الاحتياطي.",
    code: "EDGE_PROVIDER_UNAVAILABLE",
    status: 503,
    detail: lastError?.message || "No provider keys configured"
  };
}

export async function handleRequest(request, env) {
  const origin = request.headers.get("Origin") || "";
  const cors = corsHeaders(origin);
  if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "هذا النطاق غير مسموح له بالاتصال." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/health") {
    return json({ status: "ok", service: "kelma-ai-chat-edge-prototype", providerConfigured: Boolean(env.GEMINI_API_KEYS || env.GEMINI_API_KEY || env.OPENROUTER_API_KEYS || env.OPENROUTER_API_KEY) }, 200, cors);
  }
  if (request.method !== "POST" || url.pathname !== "/api/chat") return json({ error: "Not found" }, 404, cors);

  if (!request.headers.get("Authorization")) {
    return json({ error: "تسجيل الدخول مطلوب لاستخدام نسخة الاختبار السريعة." }, 401, cors);
  }
  try {
    const authenticated = await verifySession(request, env);
    if (!authenticated) return json({ error: "انتهت جلسة تسجيل الدخول. يرجى تسجيل الدخول مجدداً." }, 401, cors);
  } catch {
    return json({ error: "تعذر التحقق من جلسة المستخدم حالياً." }, 503, cors);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 60000) return json({ error: "حجم الطلب يتجاوز حد نسخة الاختبار." }, 413, cors);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "بيانات الطلب غير صالحة." }, 400, cors);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55000);
  try {
    const result = await answerChat(body, env, controller.signal);
    const status = result.status || 200;
    const payload = { ...result };
    delete payload.status;
    delete payload.detail;
    return json(payload, status, cors);
  } catch {
    return json({ error: "تعذر إكمال الطلب عبر الخادم السريع." , code: "EDGE_PROVIDER_UNAVAILABLE" }, 503, cors);
  } finally {
    clearTimeout(timeout);
  }
}

export default { fetch: handleRequest };
