/* ==========================================
   كلمة AI — APP.JS
   النسخة المحسّنة والمنظمة
========================================== */

'use strict';

/* ==========================================
   1. العناصر الأساسية والخدمات
========================================== */

const view = document.getElementById('view');
const picker = document.getElementById('filePicker');

const SUPABASE_URL =
  'https://dpnodnnlxbjjxqmgjwuq.supabase.co';

const SUPABASE_KEY =
  'sb_publishable_xn8oQxMTBv-KaYA61MlNYg_DfivBfrw';

const API_URL = 'https://kelma-ai-test.onrender.com';

async function getApiAuthHeaders(extraHeaders = {}) {
  const headers = { ...extraHeaders };
  const nowSeconds = Math.floor(Date.now() / 1000);
  const cachedToken = currentSession?.access_token;
  const cachedExpiry = Number(currentSession?.expires_at || 0);

  // Reuse the in-memory token while it is safely valid. The auth listener
  // updates currentSession when Supabase renews the session.
  if (cachedToken && cachedExpiry > nowSeconds + 60) {
    headers.Authorization = 'Bearer ' + cachedToken;
    return headers;
  }

  if (!sb) {
    if (currentSession) throw new Error('تعذر تأكيد جلسة حسابك. أعد تسجيل الدخول قبل المتابعة.');
    return headers;
  }

  // A confirmed guest does not need a Supabase session lookup for each chat.
  if (authInitializationComplete && !currentSession) return headers;

  try {
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    const refreshedSession = data?.session || null;
    if (refreshedSession) currentSession = refreshedSession;
    const token = refreshedSession?.access_token || currentSession?.access_token;
    if (token) {
      headers.Authorization = 'Bearer ' + token;
    } else if (currentSession) {
      throw new Error('انتهت جلسة حسابك. سجّل الدخول مجدداً قبل إرسال الطلب.');
    }
  } catch (error) {
    if (currentSession) {
      throw new Error('تعذر التحقق من جلسة حسابك حالياً. لم يُرسل الطلب كضيف؛ تحقق من الاتصال ثم أعد المحاولة.');
    }
    console.warn('تعذر إرفاق رمز جلسة المستخدم:', error);
  }
  return headers;
}

async function refreshDeveloperAccess(options = {}) {
  const renderWhenDone = options.renderWhenDone !== false;
  const checkedUserId = currentSession?.user?.id || null;
  isDeveloperAdmin = false;
  if (!checkedUserId || !sb) return false;
  try {
    const headers = await getApiAuthHeaders();
    const response = await fetch(API_URL + '/api/developer/status', {
      method: 'GET', headers, cache: 'no-store'
    });
    if (!response.ok) return false;
    const result = await response.json();
    isDeveloperAdmin = result?.authorized === true &&
      currentSession?.user?.id === checkedUserId;
    return isDeveloperAdmin;
  } catch (error) {
    console.warn('Developer access check failed:', error);
    return false;
  } finally {
    if (renderWhenDone && currentSession?.user?.id === checkedUserId) render();
  }
}

async function loadDeveloperDiagnostics() {
  if (!isDeveloperAdmin || developerDiagnosticsLoading) return;
  developerDiagnosticsLoading = true;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken || '' });
    const response = await fetch(API_URL + '/api/developer/diagnostics', {
      method: 'GET', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر جلب بيانات التشخيص.');
    developerDiagnostics = { ok: true, data: result };
  } catch (error) {
    developerDiagnostics = { ok: false, error: error.message || 'تعذر الاتصال بالخادم.' };
  } finally {
    developerDiagnosticsLoading = false;
    render();
  }
}

async function runDeveloperGroqTest() {
  if (developerGroqTestLoading || !isDeveloperAdmin || !developerPanelToken) return;
  developerGroqTestLoading = true;
  developerGroqTestResult = null;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/test-groq', {
      method: 'POST', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      developerGroqTestResult = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر اختبار اتصال Groq.');
    developerGroqTestResult = {
      success: true, provider: result.provider, model: result.model,
      responseTimeMs: result.responseTimeMs, testedAt: result.testedAt
    };
    await loadDeveloperDiagnostics();
    return;
  } catch (error) {
    developerGroqTestResult = { success: false, error: error.message || 'تعذر إجراء اختبار Groq.' };
  } finally {
    developerGroqTestLoading = false;
    if (page === 'developer') render();
  }
}


async function runDeveloperGroqFallbackTest() {
  if (developerGroqFallbackTestLoading || !isDeveloperAdmin || !developerPanelToken) return;
  developerGroqFallbackTestLoading = true;
  developerGroqFallbackTestResult = null;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/test-groq-fallback', {
      method: 'POST', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      developerGroqFallbackTestResult = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'فشل اختبار مسار Groq الاحتياطي.');
    developerGroqFallbackTestResult = {
      success: true, model: result.model, responseTimeMs: result.responseTimeMs,
      testedAt: result.testedAt, note: result.note, fallbackChain: result.fallbackChain
    };
    await loadDeveloperDiagnostics();
  } catch (error) {
    developerGroqFallbackTestResult = { success: false, error: error.message || 'تعذر اختبار المسار الاحتياطي.' };
  } finally {
    developerGroqFallbackTestLoading = false;
    if (page === 'developer') render();
  }
}

async function runDeveloperAiTest() {
  if (developerAiTestLoading || !isDeveloperAdmin || !developerPanelToken) return;
  developerAiTestLoading = true;
  developerAiTestResult = null;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/test-ai', {
      method: 'POST', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      developerAiTestResult = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر اختبار مزود الذكاء الاصطناعي.');
    developerAiTestResult = { success: true, responseTimeMs: result.responseTimeMs, testedAt: result.testedAt };
    await loadDeveloperDiagnostics();
    return;
  } catch (error) {
    developerAiTestResult = { success: false, error: error.message || 'تعذر إجراء الاختبار.' };
  } finally {
    developerAiTestLoading = false;
    render();
  }
}

const GUEST_MESSAGE_LIMIT = 10;
const GUEST_USAGE_KEY = 'kelma_guest_daily_usage';
const GUEST_INVITE_SHOWN_KEY = 'kelma_guest_signup_invite_date';
const GUEST_PENDING_IMPORT_KEY = 'kelma_guest_pending_conversation';
const GUEST_ATTACHMENT_LOGIN_KEY = 'kelma_guest_attachment_login';
const MAX_FILES = 5;
const MAX_FILE_SIZE = 15 * 1024 * 1024;

const ATTACHMENTS_BUCKET = 'kelma-attachments';
const SIGNED_URL_TTL = 60 * 60; // ساعة واحدة
// روابط مؤقتة داخل الذاكرة فقط، وتنتهي صلاحيتها قبل الرابط الفعلي بدقيقة.
const attachmentUrlCache = new Map();
const attachmentUrlInflight = new Map();
// لا نوقف تشغيل الواجهة إذا تعذر تحميل ملف الحماية المساعد للمرفقات.
const attachmentUrlGuard = window.KelmaAttachmentUrlGuard?.create?.() || (() => {
  console.warn('Attachment URL guard unavailable; using the built-in safe fallback.');
  let generation = 0;
  return {
    generation: () => generation,
    advance: () => ++generation,
    isCurrent: token => token === generation,
    expiresAt: (ttlSeconds, marginMs = 0) => {
      const ttlMs = Number(ttlSeconds) * 1000;
      const safeMargin = Math.max(0, Number(marginMs) || 0);
      if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
        throw new TypeError('Attachment URL TTL must be a positive number.');
      }
      return Date.now() + Math.max(1000, ttlMs - safeMargin);
    }
  };
})();
const ATTACHMENT_URL_CACHE_MARGIN = 60 * 1000;

function clearAttachmentUrlCaches() {
  attachmentUrlGuard.advance();
  attachmentUrlCache.clear();
  attachmentUrlInflight.clear();

  messages.forEach(message => {
    if (!Array.isArray(message.attachments)) return;
    message.attachments.forEach(attachment => {
      if (attachment) attachment.url = null;
    });
  });

  libraryItems.forEach(item => {
    if (item) item.url = null;
  });
}

const APP_VERSION = '2.0.4';
const CHAT_REQUEST_TIMEOUT_MS = 120000;

const DEFAULT_ATTACHMENT_PROMPT =
  'يرجى مراجعة الملفات المرفقة والإجابة عنها.';

/* مجموعات اقتراحات متنوعة للشاشة الرئيسية.
   تُختار مجموعة واحدة عند تحميل التطبيق حتى تبقى الأزرار متطابقة
   مع useSuggestion ولا تتغير أثناء إعادة رسم الواجهة. */
const SUGGESTION_PROMPT_SETS = [
  [
    { label: 'اشرح لي ببساطة', prompt: 'اشرح لي ببساطة: ' },
    { label: 'لخّص نصاً', prompt: 'لخّص لي النص التالي:\n' },
    { label: 'اكتب رسالة رسمية', prompt: 'ساعدني في كتابة رسالة رسمية عن: ' },
    { label: 'أفكار ومقترحات', prompt: 'اقترح عليّ أفكاراً حول: ' }
  ],
  [
    { label: 'خطّط لي أسبوعي', prompt: 'ساعدني في وضع خطة أسبوعية لـ: ' },
    { label: 'قارن بين خيارين', prompt: 'قارن بين الخيارين التاليين ووضّح الأفضل: ' },
    { label: 'حسّن كتابتي', prompt: 'حسّن النص التالي واجعله أوضح وأكثر احترافية:\n' },
    { label: 'تعلّم مهارة جديدة', prompt: 'ضع لي خطة عملية لتعلّم: ' }
  ],
  [
    { label: 'حلّل فكرة', prompt: 'حلّل الفكرة التالية واذكر نقاط القوة والتحديات: ' },
    { label: 'اكتب محتوى إبداعياً', prompt: 'اكتب محتوى إبداعياً حول: ' },
    { label: 'رتّب مهامي', prompt: 'ساعدني في ترتيب هذه المهام حسب الأولوية: ' },
    { label: 'بسّط موضوعاً معقداً', prompt: 'بسّط الموضوع التالي مع أمثلة واضحة: ' }
  ],
  [
    { label: 'اقترح حلولاً', prompt: 'اقترح حلولاً عملية للمشكلة التالية: ' },
    { label: 'جهّز عرضاً تقديمياً', prompt: 'ساعدني في إعداد مخطط عرض تقديمي عن: ' },
    { label: 'اكتب بريداً احترافياً', prompt: 'اكتب بريداً إلكترونياً احترافياً بخصوص: ' },
    { label: 'استخرج أهم النقاط', prompt: 'استخرج أهم النقاط والنتائج من النص التالي:\n' }
  ],
  [
    { label: 'ابدأ مشروعاً', prompt: 'ساعدني في تحويل هذه الفكرة إلى خطة مشروع: ' },
    { label: 'تدرّب على مقابلة', prompt: 'تدرّب معي على مقابلة حول وظيفة: ' },
    { label: 'اصنع جدولاً منظماً', prompt: 'أنشئ جدولاً منظماً للمعلومات التالية: ' },
    { label: 'اكتشف أفكاراً جديدة', prompt: 'اقترح أفكاراً جديدة وغير تقليدية حول: ' }
  ],
  [
    { label: 'افهم الأرقام', prompt: 'حلّل هذه الأرقام واشرح ما تعنيه: ' },
    { label: 'اكتب وصفاً جذاباً', prompt: 'اكتب وصفاً جذاباً ومقنعاً لـ: ' },
    { label: 'حوّلها إلى خطوات', prompt: 'حوّل الموضوع التالي إلى خطوات تنفيذية واضحة: ' },
    { label: 'راجع خطتي', prompt: 'راجع الخطة التالية وحدد ما يمكن تحسينه: ' }
  ]
];
let SUGGESTION_PROMPTS = SUGGESTION_PROMPT_SETS[
  Math.floor(Math.random() * SUGGESTION_PROMPT_SETS.length)
];

/* اختيار الاقتراحات اعتماداً على عناوين أحدث المحادثات المحفوظة فقط.
   لا تُرسل العناوين إلى أي خدمة ولا نقرأ محتوى الرسائل لهذا الغرض. */
function refreshContextualSuggestions() {
  const recentTitles = (Array.isArray(savedConversations) ? savedConversations : [])
    .slice(0, 12)
    .map(item => String(item?.title || '').toLowerCase())
    .join(' ');

  if (!recentTitles.trim()) return;

  const topicRules = [
    { index: 0, words: ['تعلم','شرح','دراسة','درس','لغة','كتاب','بحث','معلومة','تعليم','شرح'] },
    { index: 1, words: ['خطة','تنظيم','جدول','مهام','وقت','أسبوع','إدارة','ترتيب','تخطيط'] },
    { index: 2, words: ['فكرة','إبداع','تصميم','محتوى','اسم','شعار','اقتراح','ابتكار'] },
    { index: 3, words: ['رسالة','بريد','كتابة','صياغة','سيرة','تسويق','منشور','وصف'] },
    { index: 4, words: ['مشروع','عمل','وظيفة','مقابلة','شركة','تجارة','متجر','موقع','تطبيق','مبيعات'] },
    { index: 5, words: ['تحليل','أرقام','بيانات','إحصاء','مقارنة','تكلفة','سعر','ميزانية','حساب'] }
  ];

  const scores = topicRules.map(rule => ({
    index: rule.index,
    score: rule.words.reduce((total, word) => total + (recentTitles.includes(word) ? 1 : 0), 0)
  })).sort((a, b) => b.score - a.score);

  if (scores[0]?.score > 0) {
    SUGGESTION_PROMPTS = SUGGESTION_PROMPT_SETS[scores[0].index];
  }
}

/* ==========================================
   2. الاتصال بقاعدة البيانات
========================================== */

let sb = null;

try {
  sb = window.supabase
    ? window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      )
    : null;
} catch (error) {
  console.error('Supabase init error:', error);
  sb = null;
}

/* ==========================================
   3. الحالة العامة
========================================== */

let currentSession = null;
let isDeveloperAdmin = false;
let developerDiagnostics = null;
let developerDiagnosticsLoading = false;
let developerPanelToken = null;
let developerUnlockLoading = false;
let developerUnlockError = '';
let developerAiTestLoading = false;
let developerAiTestResult = null;
let developerGroqTestLoading = false;
let developerGroqTestResult = null;
let developerGroqFallbackTestLoading = false;
let developerGroqFallbackTestResult = null;

let page = 'chat';
let pageHistory = [];
let settingsSection = 'main';
let sidebarAppearanceReturn = null;
const LAST_PAGE_KEY = 'kelma_last_page';
const LAST_CONVERSATION_KEY = 'kelma_last_conversation';

let messages = [];
let conversationHistory = [];
let savedConversations = [];

let currentConversationId = null;
let isTemporaryChat = false;

let isSending = false;
let requestController = null;
let searchProgress = null;
let searchProgressTimer = null;

let selectedFiles = [];
let replacingAttachmentIndex = null;
let isPreparingAttachments = false;
const attachmentPreviewUrls = new WeakMap();

let sidebarOpen = false;
let conversationSearch = '';
let sidebarSearchOpen = false;
let sidebarShowAll = false;
let conversationSearchMatchIds = null;
let conversationSearchExcerpts = new Map();
let conversationSearchScores = new Map();
let conversationSearchLoading = false;
let conversationSearchMessageCount = 0;
let conversationSearchError = false;
let conversationSearchRequest = 0;
let conversationSearchDebounceTimer = null;
let conversationSearchComposing = false;
let pendingConversationSearchJump = null;
let activeConversationSearch = null;
let openConversationRequest = 0;
// v2 stores document page offsets; v1 stored section-local offsets.
const CHAT_SCROLL_POSITIONS_KEY = 'kelma_chat_scroll_positions_v2';
let chatScrollPositions = (() => {
  try {
    const saved = JSON.parse(safeGetSessionItem(CHAT_SCROLL_POSITIONS_KEY) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
})();
let pendingConversationScrollRestore = null;
let savedConversationsRequest = 0;
let libraryItems = [];
let libraryItemsRequest = 0;
let libraryItemsLoading = false;
let libraryFilter = 'all';
let librarySearch = '';
let chatMenuOpen = false;

// مسودة الرسالة: تبقى محفوظة عند إعادة رسم الواجهة
const COMPOSER_DRAFT_KEY = 'kelma_composer_draft_v1';
let composerDraft = safeGetSessionItem(COMPOSER_DRAFT_KEY) || '';

let authListenerRegistered = false;
let authInitializationComplete = false;
// Ignore auth events emitted during the initial getSession() bootstrap.
// The initial session is rendered once by initAuth() below.

/* الذاكرة المحلية الاختيارية */
let webSearchEnabled = false; // يُحدَّد تلقائياً لكل رسالة حسب حاجتها إلى معلومات حديثة.
let voiceRepliesEnabled = safeGetItem('kelma_voice_replies') === 'true';
const KELMA_MEMORY_KEY = 'kelma_smart_memory';
const KELMA_MEMORY_CONSENT_KEY = 'kelma_smart_memory_consent';
function shouldUseAutomaticSearch(message) {
  const value = String(message || '').toLowerCase();
  // Weather is served by the dedicated live weather endpoint, not the generic web-search pipeline.
  if (/(?:الطقس|الجو|درجة\s*الحرارة|درجات\s*الحرارة|weather|forecast|temperature|rain(?:ing)?|snow(?:ing)?|wind|humidity)/i.test(value)) return false;
  return /(ابحث|بحث|مصادر|مراجع|روابط|تحقق من|تأكد من|آخر\s+الأخبار|آخر\s+أخبار|اخر\s+الاخبار|اخر\s+اخبار|اخبار|أخبار|أحدث|حالياً|اليوم|هذا الأسبوع|هذا الشهر|سعر اليوم|الطقس|نتائج اليوم|تطورات|مستجدات|قارن بين|وفقاً للدراسات|الثقاف|ثقافات|تاريخ|دلالات|ألوان.{0,30}(الورود|الورد)|معاني.{0,30}(ألوان|الورود|الورد)|قانون|طب|دواء|علمي|إحصائ|انتخابات|مباراة|ترتيب|إصدار|نسخة جديدة)/i.test(value) ||
    /\b(latest|today|current|recent|sources|references|research|studies|compare|cultural meaning|history of|price today|weather|news)\b/i.test(value);
}

// Treat a greeting-only message as a fresh conversational turn: keep the
// visible transcript, but do not feed an unrelated previous topic to the model.
function isStandaloneGreeting(message) {
  const value = String(message || '').trim()
    .replace(/[،,.!?؟؛:…]+$/g, '')
    .replace(/\s+/g, ' ');
  return /^(?:مرحبا|مرحباً|مرحبًا|اهلا|أهلا|أهلًا|هلا|السلام عليكم(?: ورحمة الله وبركاته)?|صباح الخير|مساء الخير|هاي|هالو|hello|hi|hey|good morning|good evening)$/i.test(value);
}
function buildAssistantPrompt(message, includePersonalMemory = true) {
  const consent = includePersonalMemory && safeGetItem(KELMA_MEMORY_CONSENT_KEY) === 'true';
  const memory = consent ? (safeGetItem(KELMA_MEMORY_KEY) || '').trim().slice(0, 3000) : '';
  return [
    'أجب كمساعد ذكي عام، واختر تلقائياً أسلوب الشرح المناسب لطبيعة السؤال.',
    'نسّق الإجابات الموضوعية بعنوان واضح ومقدمة قصيرة وعناوين فرعية. استخدم القوائم المرقمة للتصنيفات والخطوات، والجداول للمقارنات المفيدة، وفقرات قصيرة سهلة القراءة على الهاتف.',
    'إذا كان السؤال عن مجموعة عناصر مثل ألوان أو أنواع، فغطِّ العناصر الرئيسية ولا تختصر الإجابة إلى عنصر واحد. وضّح اختلاف المعاني باختلاف الثقافة والسياق عند الحاجة.',
    'لا تنشئ مصادر أو روابط أو صوراً غير موجودة، ولا تدّعِ أنك بحثت أو تحققت إذا لم يحدث ذلك.',
    memory ? 'ملاحظات اختار المستخدم حفظها طوعاً:\n' + memory : '',
    'طلب المستخدم:\n' + message
  ].filter(Boolean).join('\n\n');
}
function saveSmartMemory() {
  const consent = document.getElementById('kelmaMemoryConsent')?.checked === true;
  const note = (document.getElementById('kelmaMemoryText')?.value || '').trim();
  if (!consent) {
    safeSetItem(KELMA_MEMORY_CONSENT_KEY, 'false');
    safeSetItem(KELMA_MEMORY_KEY, '');
    showNotice('تم إيقاف الذاكرة ومسح الملاحظات المحلية.');
  } else {
    safeSetItem(KELMA_MEMORY_CONSENT_KEY, 'true');
    safeSetItem(KELMA_MEMORY_KEY, note.slice(0, 3000));
    showNotice('تم حفظ الملاحظات محلياً على هذا الجهاز.');
  }
  render();
}
function clearSmartMemory() {
  safeSetItem(KELMA_MEMORY_KEY, '');
  safeSetItem(KELMA_MEMORY_CONSENT_KEY, 'false');
  showNotice('تم مسح الذاكرة وإيقافها.');
  render();
}
function toggleVoiceReplies() {
  voiceRepliesEnabled = !voiceRepliesEnabled;
  safeSetItem('kelma_voice_replies', String(voiceRepliesEnabled));
  if (!voiceRepliesEnabled) stopVoiceChat();
  render();
  showNotice(voiceRepliesEnabled ? 'تم تفعيل قراءة الردود صوتياً.' : 'تم إيقاف قراءة الردود صوتياً.');
}
function getArabicSpeechVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices?.() || [];
  return voices.find(voice => /^ar-JO$/i.test(voice.lang)) ||
    voices.find(voice => /^ar(-|$)/i.test(voice.lang)) || null;
}

function speakTextAloud(text, maxLength = 12000, forceRestart = false) {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    showNotice('قراءة النص صوتياً غير مدعومة في هذا المتصفح.');
    return false;
  }
  const cleanText = String(text || '').trim().slice(0, maxLength);
  if (!cleanText) return false;
  try {
    const synth = window.speechSynthesis;
    if (!forceRestart && (synth.speaking || synth.pending)) {
      synth.cancel();
      showNotice('تم إيقاف القراءة الصوتية.');
      return false;
    }
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'ar-JO';
    utterance.rate = 1;
    const arabicVoice = getArabicSpeechVoice();
    if (arabicVoice) utterance.voice = arabicVoice;
    utterance.onstart = () => showNotice('تتم قراءة النص صوتياً.');
    utterance.onerror = event => {
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        showNotice('تعذرت قراءة النص صوتياً. تحقق من إعدادات الصوت في الجهاز.');
      }
    };
    synth.speak(utterance);
    return true;
  } catch (error) {
    console.warn('Speech playback error:', error);
    showNotice('تعذرت قراءة النص صوتياً.');
    return false;
  }
}

function speakAssistantReply(text) {
  if (!voiceRepliesEnabled || !text) return;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  speakTextAloud(text, 5000, true);
}


/* تخزين آمن: بعض المتصفحات تمنع localStorage (وضع الخصوصية) */
function safeGetItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key, value) {
  try { localStorage.setItem(key, value); } catch { /* تجاهل */ }
}

function safeRemoveItem(key) {
  try { localStorage.removeItem(key); } catch { /* تجاهل */ }
}

// Keep unfinished prompts for this tab only: survive refreshes without
// persisting private drafts across browser sessions or devices.
function safeGetSessionItem(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function safeSetSessionItem(key, value) {
  try { sessionStorage.setItem(key, value); } catch { /* تجاهل */ }
}
function safeRemoveSessionItem(key) {
  try { sessionStorage.removeItem(key); } catch { /* تجاهل */ }
}

function persistNavigationState() {
  if (['chat','history','archived','account','settings','developer'].includes(page)) {
    safeSetItem(LAST_PAGE_KEY, page);
    safeSetItem(LAST_CONVERSATION_KEY, page === 'chat' ? (currentConversationId || '') : (safeGetItem(LAST_CONVERSATION_KEY) || ''));
  }
}

async function restoreNavigationState() {
  if (safeGetItem('kelma_restore_last_page') === 'false') return false;
  const remembered = safeGetItem(LAST_PAGE_KEY);
  if (!['chat','history','archived','account','settings','developer'].includes(remembered)) return false;
  if ((remembered === 'history' || remembered === 'archived') && !currentSession) { page = 'chat'; return false; }
  page = remembered;
  if (remembered === 'chat') {
    const id = safeGetItem(LAST_CONVERSATION_KEY);
    if (currentSession && id && savedConversations.some(item => item.id === id)) {
      // openSavedConversation performs its own final render after loading.
      await openSavedConversation(id);
      return true;
    }
    currentConversationId = null; messages = []; conversationHistory = [];
  }
  // initAuth performs one final render after navigation state is restored.
  return false;
}

function getLocalDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function readGuestDailyUsage() {
  try {
    const saved = JSON.parse(safeGetItem(GUEST_USAGE_KEY) || 'null');
    if (saved?.date === getLocalDateKey() && Number.isFinite(saved.count)) {
      return Math.max(0, saved.count);
    }
  } catch { /* إعادة تعيين الاستخدام غير الصالح */ }
  return 0;
}

let guestMessages = readGuestDailyUsage();

function saveGuestDailyUsage() {
  guestMessages = Math.max(0, Number(guestMessages) || 0);
  safeSetItem(GUEST_USAGE_KEY, JSON.stringify({
    date: getLocalDateKey(),
    count: guestMessages
  }));
  // إبقاء المفتاح القديم متوافقاً مع أي واجهة سابقة.
  safeSetItem('kelma_guest_messages', String(guestMessages));
}

function renderGuestUsagePanel() {
  if (currentSession) return '';
  const used = Math.min(GUEST_MESSAGE_LIMIT, Math.max(0, Number(guestMessages) || 0));
  const remaining = Math.max(0, GUEST_MESSAGE_LIMIT - used);
  const today = getLocalDateKey();
  const inviteDismissed = safeGetItem(GUEST_INVITE_SHOWN_KEY) === today;
  const showInvite = used >= GUEST_MESSAGE_LIMIT || (used >= 7 && !inviteDismissed);

  // يبقى عداد الاستخدام ظاهراً حتى بعد إغلاق دعوة التسجيل.
  const counter = `
    <aside class="guest-usage-panel guest-usage-counter-only" aria-label="عداد رسائل الزائر">
      <div class="guest-signup-progress-heading">
        <span>استخدامك للمحادثة كزائر</span>
        <strong>${used}<small> / ${GUEST_MESSAGE_LIMIT}</small></strong>
      </div>
      <div class="guest-usage-track" role="progressbar" aria-label="الرسائل المستخدمة" aria-valuemin="0" aria-valuemax="${GUEST_MESSAGE_LIMIT}" aria-valuenow="${used}">
        <span style="width:${(used / GUEST_MESSAGE_LIMIT) * 100}%"></span>
      </div>
      <p>${used === 0 ? 'لديك ' + GUEST_MESSAGE_LIMIT + ' رسائل متاحة كزائر.' : remaining > 0 ? 'متبقي لك ' + remaining + ' رسائل كزائر.' : 'وصلت إلى الحد المخصص للزائر.'}</p>
    </aside>
  `;
  if (!showInvite) return counter;

  const limitReached = used >= GUEST_MESSAGE_LIMIT;
  return `
    <aside class="guest-usage-panel guest-signup-card" aria-label="دعوة إنشاء حساب مجاني">
      <div class="guest-signup-brand"><span class="guest-signup-brand-spark" aria-hidden="true">✦</span><strong>كــلــمــة AI</strong></div>
      <div class="guest-signup-intro">
        <h2>${limitReached ? 'أكمل رحلتك مع كلمة AI ✨' : 'استمتع بتجربة كــلــمــة AI ✨'}</h2>
        <p>${limitReached ? 'وصلت إلى الحد المخصص للرسائل كزائر. أنشئ حساباً مجانياً لمتابعة محادثتك.' : 'وصلت إلى 7 رسائل في محادثتك، ويسعدنا استمرارك معنا! أنشئ حساباً مجانياً لتحافظ على محادثاتك وتستمتع بمزايا إضافية.'}</p>
      </div>
      <div class="guest-signup-progress">
        <div class="guest-signup-progress-heading">
          <span>استخدامك للمحادثة</span>
          <strong>${used}<small> / ${GUEST_MESSAGE_LIMIT}</small></strong>
        </div>
        <div class="guest-usage-track" role="progressbar" aria-label="الرسائل المستخدمة" aria-valuemin="0" aria-valuemax="${GUEST_MESSAGE_LIMIT}" aria-valuenow="${used}">
          <span style="width:${(used / GUEST_MESSAGE_LIMIT) * 100}%"></span>
        </div>
        <p>${limitReached ? 'أنشئ حساباً مجانياً لمواصلة المحادثة.' : 'متبقي لك ' + remaining + ' رسائل كزائر.'}</p>
      </div>
      <div class="guest-signup-benefits">
        <div class="guest-signup-benefit"><span aria-hidden="true">▤</span><strong>متابعة المحادثات وحفظها</strong></div>
        <div class="guest-signup-benefit"><span aria-hidden="true">＋</span><strong>إرفاق الملفات والصور</strong></div>
        <div class="guest-signup-benefit"><span aria-hidden="true">∞</span><strong>محادثات دون حد رسائل للعضو المسجل</strong></div>
      </div>
      <div class="guest-signup-actions">
        <button type="button" class="guest-signup-primary" onclick="beginGuestAccountFlow('register')">إنشاء حساب مجاني</button>
        <button type="button" class="guest-signup-secondary" onclick="beginGuestAccountFlow('login')">تسجيل الدخول</button>
        ${limitReached ? '' : '<button type="button" class="guest-signup-dismiss" onclick="dismissGuestSignupInvite()">أو تابع المحادثة كزائر</button>'}
      </div>
    </aside>
  `;
}
function dismissGuestSignupInvite() {
  safeSetItem(GUEST_INVITE_SHOWN_KEY, getLocalDateKey());
  render();
}

function beginGuestAccountFlow(target = 'register') {
  if (!currentSession) {
    const transcript = messages
      .filter(item => ['user', 'assistant'].includes(item.role) && String(item.content || '').trim())
      .map(item => ({ role: item.role, content: String(item.content || '').slice(0, 50000) }));
    if (transcript.length) {
      safeSetItem(GUEST_PENDING_IMPORT_KEY, JSON.stringify({
        createdAt: Date.now(),
        messages: transcript
      }));
    }
  }
  go(target === 'login' ? 'login' : 'register');
}

async function importPendingGuestConversation() {
  if (!currentSession || !sb) return false;
  let pending;
  try {
    pending = JSON.parse(safeGetItem(GUEST_PENDING_IMPORT_KEY) || 'null');
  } catch { pending = null; }
  const transcript = Array.isArray(pending?.messages)
    ? pending.messages.filter(item => ['user', 'assistant'].includes(item?.role) && String(item.content || '').trim())
    : [];
  if (!transcript.length) return false;

  let conversationId = null;
  try {
    const firstPrompt = transcript.find(item => item.role === 'user')?.content || 'محادثة زائر';
    const { data, error } = await sb.from('conversations')
      .insert({ user_id: getCurrentUserId(), title: makeConversationTitle(firstPrompt, []) || 'محادثة سابقة' })
      .select('id').single();
    if (error) throw error;
    conversationId = data.id;

    for (const item of transcript) {
      await insertMessageRow({
        conversation_id: conversationId,
        role: item.role,
        content: String(item.content || ''),
        attachments: []
      });
    }

    currentConversationId = conversationId;
    messages = transcript.map(item => ({ role: item.role, content: String(item.content || ''), attachments: [] }));
    conversationHistory = transcript.map(item => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      text: String(item.content || '')
    }));
    safeRemoveItem(GUEST_PENDING_IMPORT_KEY);
    await loadSavedConversations(false);
    showNotice('تم حفظ محادثتك السابقة في حسابك بنجاح.');
    return true;
  } catch (error) {
    console.error('Guest conversation import error:', error);
    if (conversationId) {
      try {
        await sb.from('conversations').delete().eq('id', conversationId).eq('user_id', getCurrentUserId());
      } catch { /* اترك النسخة المحلية للمحاولة لاحقاً */ }
    }
    showNotice('تم تسجيل الدخول، لكن تعذر حفظ محادثة الزائر حالياً. يمكنك إعادة المحاولة لاحقاً.');
    return false;
  }
}

function requireSignedInForAttachments() {
  if (currentSession) return true;
  safeSetItem(GUEST_ATTACHMENT_LOGIN_KEY, '1');
  beginGuestAccountFlow('login');
  return false;
}

/* ==========================================
   4. الكاميرا
========================================== */

const cameraPicker = document.createElement('input');

cameraPicker.type = 'file';
cameraPicker.accept = 'image/jpeg,image/png,image/webp';
cameraPicker.setAttribute('capture', 'environment');
cameraPicker.hidden = true;

document.body.appendChild(cameraPicker);

/* ==========================================
   5. إعداد الملفات
========================================== */

if (picker) {
  picker.accept =
    'application/pdf,.docx,.txt,.xlsx,.xls';

  picker.multiple = true;
}

// اختيار الصور من معرض الهاتف بشكل منفصل عن المستندات.
const galleryPicker = document.createElement('input');
galleryPicker.type = 'file';
galleryPicker.accept = 'image/*';
galleryPicker.multiple = true;
galleryPicker.hidden = true;
document.body.appendChild(galleryPicker);

/* ==========================================
   6. الأدوات العامة
========================================== */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function unescapeHtml(value) {
  return String(value ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function safeInlineValue(value) {
  return encodeURIComponent(String(value ?? ''))
    .replace(/'/g, '%27');
}

function showNotice(message) {
  document.getElementById('kelma-notice')?.remove();

  const notice = document.createElement('div');

  notice.id = 'kelma-notice';
  notice.textContent = String(message || '');

  notice.style.cssText = `
    position:fixed;
    bottom:95px;
    left:50%;
    transform:translateX(-50%);
    z-index:999999;
    background:#202a3c;
    color:white;
    padding:12px 18px;
    border-radius:12px;
    border:1px solid #3b4960;
    max-width:90%;
    text-align:center;
    font-size:13px;
  `;

  document.body.appendChild(notice);

  setTimeout(() => {
    notice.remove();
  }, 3500);
}

function copyText(text) {
  const value = String(text || '');

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(value)
      .then(() => showNotice('تم النسخ بنجاح'))
      .catch(() => fallbackCopy(value));
  } else {
    fallbackCopy(value);
  }
}

function fallbackCopy(text) {
  const area = document.createElement('textarea');

  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';

  document.body.appendChild(area);

  area.select();

  try {
    const success = document.execCommand('copy');

    showNotice(success ? 'تم النسخ' : 'تعذر النسخ');
  } catch {
    showNotice('تعذر النسخ');
  }

  area.remove();
}

let liveVoiceChatActive = false;
let liveVoiceRecognition = null;
let liveVoiceRestartTimer = null;
let liveVoicePreviousReplySetting = null;

function stopVoiceChat() {
  liveVoiceChatActive = false;
  if (liveVoiceRestartTimer) clearTimeout(liveVoiceRestartTimer);
  liveVoiceRestartTimer = null;
  if (liveVoiceRecognition) {
    const recognition = liveVoiceRecognition; liveVoiceRecognition = null;
    try { recognition.onend = null; recognition.stop(); } catch { try { recognition.abort(); } catch {} }
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (liveVoicePreviousReplySetting !== null) { voiceRepliesEnabled = liveVoicePreviousReplySetting; liveVoicePreviousReplySetting = null; }
  const button = document.getElementById('liveVoiceButton');
  if (button) { button.classList.remove('is-active'); button.setAttribute('aria-pressed', 'false'); button.title = 'محادثة صوتية مباشرة'; }
}

function startLiveVoiceChat() {
  if (liveVoiceChatActive) { stopVoiceChat(); showNotice('تم إيقاف المحادثة الصوتية المباشرة.'); return; }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition || !('speechSynthesis' in window)) { showNotice('المحادثة الصوتية المباشرة غير مدعومة في هذا المتصفح.'); return; }
  liveVoicePreviousReplySetting = voiceRepliesEnabled; voiceRepliesEnabled = true;
  liveVoiceChatActive = true;
  const button = document.getElementById('liveVoiceButton');
  if (button) { button.classList.add('is-active'); button.setAttribute('aria-pressed', 'true'); button.title = 'إيقاف المحادثة الصوتية'; }
  showNotice('المحادثة الصوتية جاهزة. تحدث بالعربية.'); startLiveVoiceRecognition();
}

function scheduleLiveVoiceRecognition() {
  if (!liveVoiceChatActive || liveVoiceRestartTimer) return;
  liveVoiceRestartTimer = setTimeout(() => { liveVoiceRestartTimer = null; if (!liveVoiceChatActive) return; if (isSending || window.speechSynthesis?.speaking) { scheduleLiveVoiceRecognition(); return; } startLiveVoiceRecognition(); }, 450);
}

function startLiveVoiceRecognition() {
  if (!liveVoiceChatActive || isSending || liveVoiceRecognition || activeVoiceRecognition) return;
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { stopVoiceChat(); showNotice('التعرف على الصوت غير متاح حالياً.'); return; }
  const recognition = new SpeechRecognition(); liveVoiceRecognition = recognition;
  recognition.lang = 'ar-JO'; recognition.continuous = false; recognition.interimResults = true; recognition.maxAlternatives = 1;
  let transcript = '';
  recognition.onresult = event => {
    for (let i = event.resultIndex; i < event.results.length; i++) if (event.results[i].isFinal) transcript += (event.results[i][0]?.transcript || '') + ' ';
    if (transcript.trim()) { const spokenText = transcript.trim(); try { recognition.stop(); } catch {} if (liveVoiceRecognition === recognition) liveVoiceRecognition = null; sendPrompt(spokenText).finally(() => scheduleLiveVoiceRecognition()); }
  };
  recognition.onerror = event => { if (liveVoiceRecognition === recognition) liveVoiceRecognition = null; if (event.error === 'not-allowed' || event.error === 'service-not-allowed') { stopVoiceChat(); showNotice('يرجى السماح باستخدام الميكروفون لتشغيل المحادثة الصوتية.'); } else if (liveVoiceChatActive && event.error !== 'aborted') scheduleLiveVoiceRecognition(); };
  recognition.onend = () => { if (liveVoiceRecognition === recognition) liveVoiceRecognition = null; if (liveVoiceChatActive && !isSending) scheduleLiveVoiceRecognition(); };
  try { recognition.start(); } catch { liveVoiceRecognition = null; scheduleLiveVoiceRecognition(); }
}

function getCurrentUserId() {
  return currentSession?.user?.id || null;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function makeUniqueId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* مسودة الرسالة */
function setComposerDraft(value) {
  composerDraft = String(value ?? '').slice(0, 20000);
  if (composerDraft) safeSetSessionItem(COMPOSER_DRAFT_KEY, composerDraft);
  else safeRemoveSessionItem(COMPOSER_DRAFT_KEY);
}

function clearComposer() {
  composerDraft = '';
  safeRemoveSessionItem(COMPOSER_DRAFT_KEY);

  const input = document.getElementById('messageInput');

  if (input) {
    input.value = '';
    autoGrowComposer(input);
  }
}

/* حقل الكتابة يكبر مع النص حتى حد أقصى ثم يظهر له تمرير */
function autoGrowComposer(element) {
  if (!element) return;

  element.style.height = 'auto';

  element.style.height =
    Math.min(element.scrollHeight, 160) + 'px';
}

function useSuggestion(index) {
  const item = SUGGESTION_PROMPTS[index];
  const input = document.getElementById('messageInput');

  if (!item || !input) return;

  input.value = item.prompt;

  setComposerDraft(input.value);
  autoGrowComposer(input);

  input.focus();

  try {
    input.setSelectionRange(
      input.value.length,
      input.value.length
    );
  } catch {
    /* تجاهل */
  }
}

/* ==========================================
   7. التنقل بين الصفحات
========================================== */

function revokeDeveloperPanelAccess() {
  const token = developerPanelToken;
  if (!token) return;
  developerPanelToken = null;
  developerDiagnostics = null;
  getApiAuthHeaders({ 'X-Developer-Panel-Token': token }).then(headers =>
    fetch(API_URL + '/api/developer/lock', {
      method: 'POST', headers, keepalive: true, cache: 'no-store'
    }).catch(error => console.warn('Developer panel lock request failed:', error))
  ).catch(error => console.warn('Developer panel lock request failed:', error));
}

function go(target) {
  if (page === 'developer' && target !== 'developer') revokeDeveloperPanelAccess();
  if (target === 'developer' && !isDeveloperAdmin) {
    showNotice('هذه الصفحة مخصصة لمسؤول التطبيق.');
    target = 'settings';
  } else if (target === 'developer' && !developerPanelToken) {
    target = 'developer-lock';
  }
  const publicPages = [
    'welcome',
    'login',
    'register',
    'reset-password',
    'settings',
    'developer',
    'developer-lock',
    'chat',
    'share',
    'account',
    'library',
    'images',
    'customize'
  ];

  if (
    !currentSession &&
    !publicPages.includes(target) &&
    target !== 'history' &&
    target !== 'archived'
  ) {
    showNotice('سجّل الدخول للوصول إلى هذه الصفحة.');
    target = 'login';
  }

  if ((target === 'history' || target === 'archived') && !currentSession) {
    showNotice('سجّل الدخول لعرض محادثاتك السابقة.');
    target = 'login';
  }

  stopVoiceChat();

  // عند فتح الإعدادات من أي شاشة، ابدأ دائماً من صفحة الإعدادات الرئيسية.
  if (target === 'settings') settingsSection = 'main';

  if (isTemporaryChat && target !== 'chat') {
    isTemporaryChat = false;
    messages = [];
    conversationHistory = [];
    currentConversationId = null;
    clearSelectedFiles();
    clearComposer();
  }
  if (target !== page) pageHistory.push(page);
  sidebarOpen = false;
  chatMenuOpen = false;
  page = target;
  persistNavigationState();

  render();

  // انقل قارئ الشاشة ولوحة المفاتيح إلى محتوى الصفحة الجديدة بعد التنقل.
  requestAnimationFrame(() => {
    const main = document.querySelector('#view main');
    if (!main) return;
    main.setAttribute('tabindex', '-1');
    main.focus({ preventScroll: true });
  });

  if (
    (target === 'history' || target === 'archived') &&
    currentSession
  ) {
    loadSavedConversations();
  }
}

function startNewChat(temporary = false) {
  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي أولاً.');
    return;
  }
  openConversationRequest++;

  messages = [];
  conversationHistory = [];
  chatMenuOpen = false;

  currentConversationId = null;
  isTemporaryChat = Boolean(temporary);
  if (!isTemporaryChat) refreshContextualSuggestions();
  clearSelectedFiles();

  clearComposer();

  if (page !== 'chat') pageHistory.push(page);
  page = 'chat';
  sidebarOpen = false;
  if (isTemporaryChat) {
    // Refreshing a temporary chat opens a fresh empty chat, never restores its transcript.
    safeSetItem(LAST_PAGE_KEY, 'chat');
    safeRemoveItem(LAST_CONVERSATION_KEY);
  } else {
    persistNavigationState();
  }

  render();
  requestAnimationFrame(() => {
    document.getElementById('messageInput')?.focus({ preventScroll: true });
  });
}

function toggleTemporaryChat() {
  if (page !== 'chat' || currentConversationId) return;
  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي قبل تغيير وضع المحادثة.');
    return;
  }

  if (!isTemporaryChat) {
    if (messages.length) {
      showNotice('يمكن تفعيل الدردشة المؤقتة قبل إرسال أول رسالة فقط.');
      return;
    }
    isTemporaryChat = true;
    safeSetItem(LAST_PAGE_KEY, 'chat');
    safeRemoveItem(LAST_CONVERSATION_KEY);
    chatMenuOpen = false;
    render();
    return;
  }

  // الضغط مرة أخرى ينهي الدردشة المؤقتة ويعيد المستخدم إلى شاشة محادثة جديدة.
  endTemporaryChat();
}
function endTemporaryChat() {
  if (!isTemporaryChat) return;
  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي قبل إنهاء الدردشة المؤقتة.');
    return;
  }
  openConversationRequest++;
  isTemporaryChat = false;
  messages = [];
  conversationHistory = [];
  currentConversationId = null;
  chatMenuOpen = false;
  clearSelectedFiles();
  clearComposer();
  page = 'chat';
  sidebarOpen = false;
  persistNavigationState();
  render();
}

function toggleSidebar() {
  const opening = !sidebarOpen;
  sidebarOpen = opening;
  sidebarSearchOpen = false;
  render();
  requestAnimationFrame(() => {
    const target = opening
      ? document.querySelector('#kelmaSidebar .sidebar-close')
      : document.querySelector('.menu-toggle');
    target?.focus();
  });
}

function closeSidebar() {
  if (!sidebarOpen) return;
  sidebarOpen = false;
  sidebarSearchOpen = false;
  render();
  requestAnimationFrame(() => document.querySelector('.menu-toggle')?.focus());
}

function toggleSidebarSearch() {
  sidebarSearchOpen = !sidebarSearchOpen;
  if (!sidebarSearchOpen) conversationSearch = '';
  render();
  if (sidebarSearchOpen) {
    requestAnimationFrame(() => document.getElementById('conversationSearch')?.focus());
  }
}

function toggleSidebarShowAll() {
  const list = document.querySelector('.sidebar-conversations');
  const previousScrollTop = list?.scrollTop || 0;
  sidebarShowAll = !sidebarShowAll;
  render();
  requestAnimationFrame(() => {
    const nextList = document.querySelector('.sidebar-conversations');
    if (nextList) nextList.scrollTop = Math.min(previousScrollTop, Math.max(0, nextList.scrollHeight - nextList.clientHeight));
    document.querySelector('.sidebar-more-button')?.focus({ preventScroll: true });
  });
}

async function loadLibraryItems() {
  const userId = getCurrentUserId();
  const requestId = ++libraryItemsRequest;
  if (!userId || !sb) {
    libraryItems = [];
    return;
  }
  try {
    const ids = savedConversations.map(item => item.id);
    if (!ids.length) {
      if (requestId === libraryItemsRequest && getCurrentUserId() === userId) libraryItems = [];
      return;
    }
    const { data, error } = await sb.from('messages')
      .select('id,conversation_id,role,content,attachments,created_at')
      .in('conversation_id', ids)
      .eq('role', 'user')
      .order('created_at', { ascending: false });
    if (error) throw error;
    if (requestId !== libraryItemsRequest || getCurrentUserId() !== userId) return;
    const items = (data || []).flatMap(row =>
      normalizeAttachments(row.attachments).map(file => ({
        ...file,
        conversationId: row.conversation_id,
        createdAt: row.created_at,
        // نص رسالة المستخدم المحفوظة هو سياق المرفق، وليس بديلاً عن محتوى الملف نفسه.
        messageContent: String(row.content || '')
      }))
    );
    const urlMap = await createSignedAttachmentUrls(
      items.map(item => item.path).filter(Boolean)
    );
    // لا تسمح لروابط موقعة من طلب حساب سابق بالظهور بعد تبديل الحساب.
    if (requestId !== libraryItemsRequest || getCurrentUserId() !== userId) return;
    libraryItems = items.map(item => ({
      ...item,
      url: item.path ? (urlMap[item.path] || null) : null
    }));
  } catch (error) {
    if (requestId !== libraryItemsRequest || getCurrentUserId() !== userId) return;
    console.error('Library load error:', error);
    showNotice('تعذر تحميل عناصر المكتبة.');
  }
}

async function openLibraryPage(kind = 'library') {
  const userId = getCurrentUserId();
  if (!userId) {
    showNotice('سجّل الدخول لعرض مكتبتك.');
    go('login');
    return;
  }

  // اعرض الصفحة فوراً، ثم حمّل العناصر في الخلفية بدلاً من إبقاء المستخدم
  // على الشاشة السابقة حتى انتهاء طلب قاعدة البيانات وروابط الصور.
  librarySearch = '';
  libraryFilter = 'all';
  libraryItemsLoading = true;
  go(kind);

  await loadLibraryItems();
  if (getCurrentUserId() !== userId) return;
  libraryItemsLoading = false;
  if (page === kind) render();
}

function openLibraryConversation(id) {
  openSavedConversation(id);
}

function toggleChatMenu() {
  chatMenuOpen = !chatMenuOpen;
  render();
  requestAnimationFrame(() => {
    const target = chatMenuOpen
      ? document.querySelector('.chat-more-menu button')
      : document.querySelector('.chat-more-button');
    target?.focus({ preventScroll: true });
  });
}

function isConversationPinned(id) {
  return Boolean(savedConversations.find(item => item.id === id)?.is_pinned);
}
function isConversationArchived(id) {
  return Boolean(savedConversations.find(item => item.id === id)?.is_archived);
}
const conversationFlagRequests = new Set();

async function updateConversationFlag(id, field, enabled) {
  if (!currentSession || !sb || !id || !['is_pinned', 'is_archived'].includes(field)) {
    showNotice('تعذر تنفيذ العملية: تحقق من تسجيل الدخول ثم حاول مجدداً.');
    return false;
  }
  const requestKey = `${id}:${field}`;
  if (conversationFlagRequests.has(requestKey)) return false;
  conversationFlagRequests.add(requestKey);

  const userId = getCurrentUserId();
  const previous = savedConversations.find(item => item.id === id);
  const previousSnapshot = previous ? { ...previous } : null;
  const optimisticUpdatedAt = new Date().toISOString();

  // اعرض النتيجة فوراً، مع منع تكرار الطلب لنفس المحادثة حتى ينتهي الحفظ.
  if (previousSnapshot) {
    savedConversations = savedConversations.map(item => item.id === id
      ? { ...item, [field]: enabled, updated_at: optimisticUpdatedAt }
      : item);
    render();
  }

  try {
    // احفظ كل محادثة فوراً وبشكل مستقل؛ القفل المحلي يمنع تكرار
    // العملية على المحادثة نفسها دون تعطيل أرشفة محادثات أخرى.
    const { data, error } = await sb.from('conversations')
      .update({ [field]: enabled, updated_at: optimisticUpdatedAt })
      .eq('id', id).eq('user_id', userId)
      .select(`id,${field}`)
      .maybeSingle();
    if (error) throw error;
    if (!data || data[field] !== enabled) {
      throw new Error('لم يؤكد الخادم حفظ التغيير. حدّث القائمة وحاول مرة أخرى.');
    }
    if (getCurrentUserId() !== userId) return false;

    savedConversations = savedConversations.map(item => item.id === id
      ? { ...item, [field]: enabled, updated_at: optimisticUpdatedAt }
      : item);
    return true;
  } catch (error) {
    console.error('Update conversation flag:', error);
    if (getCurrentUserId() === userId && previousSnapshot) {
      savedConversations = savedConversations.map(item => item.id === id ? previousSnapshot : item);
      render();
    }
    showNotice('تعذر تحديث المحادثة: ' + (error.message || 'خطأ غير معروف'));
    return false;
  } finally {
    conversationFlagRequests.delete(requestKey);
  }
}
async function togglePinnedConversation(id) {
  if (!id) return;
  const enabled = !isConversationPinned(id);
  chatMenuOpen = false;
  if (!await updateConversationFlag(id, 'is_pinned', enabled)) return;
  render();
  showNotice(enabled ? 'تم تثبيت المحادثة في أعلى القائمة.' : 'تم إلغاء تثبيت المحادثة.');
}
async function archiveCurrentConversation(id, enabled = true) {
  if (!id) return;
  // الأرشفة والاستعادة عمليتان صريحتان، لا تعتمدان على حالة محلية قديمة.
  enabled = Boolean(enabled);
  chatMenuOpen = false;
  if (!await updateConversationFlag(id, 'is_archived', enabled)) return;
  if (enabled && currentConversationId === id) {
    currentConversationId = null;
    messages = [];
    conversationHistory = [];
    activeConversationSearch = null;
    pendingConversationSearchJump = null;
    composerDraft = '';
    safeRemoveSessionItem(COMPOSER_DRAFT_KEY);
    page = 'chat';
  }
  render();
  showNotice(enabled ? 'تمت أرشفة المحادثة ونقلها إلى المحادثات المؤرشفة.' : 'تمت استعادة المحادثة إلى السجل.');
}
async function restoreArchivedConversation(id) {
  if (!id || !await updateConversationFlag(id, 'is_archived', false)) return;
  render();
  showNotice('تمت استعادة المحادثة إلى سجل المحادثات.');
}
async function openArchivedConversations() {
  if (!currentSession) { showNotice('سجّل الدخول لعرض المحادثات المؤرشفة.'); go('login'); return; }

  // لا تدع بحث الشريط الجانبي يخفي محادثات الأرشيف.
  conversationSearch = '';
  conversationSearchMatchIds = null;
  conversationSearchExcerpts = new Map();
  conversationSearchScores = new Map();
  conversationSearchMessageCount = 0;
  conversationSearchLoading = false;
  conversationSearchError = false;
  if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);
  conversationSearchDebounceTimer = null;
  conversationSearchRequest++;

  go('archived');
  // حمّل أحدث حالة من قاعدة البيانات بعد الانتقال، ثم اعرضها دفعة واحدة.
  await loadSavedConversations(false);
  if (page === 'archived' && getCurrentUserId()) render();
}
function searchInCurrentConversation() {
  const query = (prompt('اكتب كلمة أو عبارة للبحث في هذه المحادثة:') || '').trim();
  if (!query) return;
  const matches = messages.map((item, index) => ({ item, index }))
    .filter(({ item }) => String(item.content || '').toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  if (!matches.length) {
    showNotice('لم يتم العثور على نتائج مطابقة في هذه المحادثة.');
    return;
  }
  const first = matches[0];
  const target = document.querySelector(`.message-row[data-message-index="${first.index}"]`);
  target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target?.classList.add('conversation-search-result');
  window.setTimeout(() => target?.classList.remove('conversation-search-result'), 2200);
  showNotice(`تم العثور على ${matches.length} نتيجة. انتقلت إلى أول نتيجة.`);
}

function showCurrentConversationAttachments() {
  const files = messages.flatMap((message, messageIndex) =>
    normalizeAttachments(message.attachments).map(file => ({ ...file, messageIndex }))
  );
  if (!files.length) {
    showNotice('لا توجد ملفات أو مرفقات في هذه المحادثة.');
    return;
  }
  const listing = files.map((file, index) =>
    `${index + 1}. ${file.name || 'ملف مرفق'}${file.size ? ' — ' + formatAttachmentSize(file.size) : ''}`
  ).join('\\n');
  const choice = prompt('ملفات ومرفقات هذه المحادثة:\\n\\n' + listing + '\\n\\nاكتب رقم الملف لتنزيله، أو اضغط إلغاء للرجوع:');
  if (choice === null || !choice.trim()) return;
  const selected = files[Number(choice) - 1];
  if (!selected) {
    showNotice('رقم الملف غير صحيح.');
    return;
  }
  if (!selected.path) {
    showNotice('رابط تنزيل هذا الملف غير متاح.');
    return;
  }
  downloadStoredAttachment(selected.path, selected.name || 'attachment');
}

function shareCurrentConversation() {
  const title = savedConversations.find(item => item.id === currentConversationId)?.title || 'محادثة كلمة AI';
  const content = messages.map(item => (item.role === 'user' ? 'أنت: ' : 'كلمة AI: ') + (item.content || '')).join('\n\n');
  const text = title + '\n\n' + content;
  if (navigator.share) navigator.share({ title, text }).catch(() => {});
  else copyText(text);
}

function openSettingsSection(section) {
  sidebarAppearanceReturn = null;
  settingsSection = section || 'main';
  if (page !== 'settings') pageHistory.push(page);
  page = 'settings';
  sidebarOpen = false;
  persistNavigationState();
  render();
}

function openSidebarAppearance() {
  // احتفظ بالوجهة التي جاء منها المستخدم حتى يعود إليها مباشرة،
  // بدلاً من المرور بقائمة الإعدادات الرئيسية.
  sidebarAppearanceReturn = { page, settingsSection };
  if (page !== 'settings') pageHistory.push(page);
  page = 'settings';
  settingsSection = 'appearance';
  sidebarOpen = false;
  chatMenuOpen = false;
  persistNavigationState();
  render();
}

function goBack() {
  // إلغاء صلاحية اللوحة على الخادم فور مغادرتها.
  if (page === 'developer') {
    revokeDeveloperPanelAccess();
    developerUnlockError = '';
  }
  stopVoiceChat();

  // داخل الإعدادات: ارجع من القسم الفرعي إلى قائمة الإعدادات أولاً.
  // ومن قائمة الإعدادات الرئيسية: ارجع إلى الشاشة التي سبقت فتح الإعدادات.
  if (page === 'settings' && settingsSection !== 'main') {
    if (sidebarAppearanceReturn) {
      const origin = sidebarAppearanceReturn;
      sidebarAppearanceReturn = null;
      page = origin.page && origin.page !== 'home' ? origin.page : 'chat';
      settingsSection = origin.page === 'settings' ? (origin.settingsSection || 'main') : 'main';
    } else {
      settingsSection = 'main';
    }
    sidebarOpen = false;
    chatMenuOpen = false;
    persistNavigationState();
    render();
    return;
  }

  const previous = pageHistory.pop();
  page = previous && previous !== page && previous !== 'home' ? previous : 'chat';
  if (page !== 'settings') settingsSection = 'main';
  sidebarOpen = false;
  chatMenuOpen = false;
  persistNavigationState();
  render();
}
function selectAppLanguage(language) { if (language !== 'ar') { showNotice('الواجهة الإنجليزية ستتوفر في تحديث لاحق.'); return; } safeSetItem('kelma_language','ar'); document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl'; showNotice('تم اعتماد اللغة العربية.'); }
function applyChatAppearance(mode) {
  if (!['comfortable', 'compact'].includes(mode)) return;
  safeSetItem('kelma_chat_appearance', mode);
  document.documentElement.dataset.chatAppearance = mode;
  render();
  showNotice(mode === 'compact' ? 'تم تفعيل العرض المدمج.' : 'تم تفعيل العرض المريح.');
}
function applyAppTheme(theme) { if (!['dark','light'].includes(theme)) return; safeSetItem('kelma_app_theme', theme); document.documentElement.dataset.appTheme = theme; render(); showNotice(theme === 'light' ? 'تم تفعيل المظهر الفاتح.' : 'تم تفعيل المظهر الداكن.'); }

/* ==========================================
   8. تسجيل الدخول
========================================== */


async function initAuth() {
  if (!sb) {
    showNotice('تعذر تحميل خدمة تسجيل الدخول.');
    render();
    return;
  }

  try {
    // تسجيل مستمع المصادقة أولاً قبل فحص الجلسة
    if (!authListenerRegistered) {
      authListenerRegistered = true;

      sb.auth.onAuthStateChange((event, session) => {
        // Initial auth state is handled once by getSession() below. Supabase may
        // emit additional startup events before that promise resolves; processing
        // them here would render the same signed-in screen repeatedly.
        if (event === 'INITIAL_SESSION') return;
        if (!authInitializationComplete && event !== 'PASSWORD_RECOVERY') return;

        const previousUserId = currentSession?.user?.id || null;

        if (event === 'PASSWORD_RECOVERY') {
          currentSession = session || currentSession;
          page = 'reset-password';
          sidebarOpen = false;
          render();
          return;
        }

        // نفس المستخدم (تجديد توكن أو إعادة تركيز التبويب):
        // نحدّث الجلسة فقط دون إعادة رسم الواجهة وفقدان الحالة
        if (
          session &&
          previousUserId &&
          previousUserId === session.user.id
        ) {
          currentSession = session;
          return;
        }

        const nextUserId = session?.user?.id || null;

        // عند تبديل الحساب أو تسجيل الخروج، امسح بيانات الحساب السابق
        // وألغِ أي تحميل أو بحث ما زال قيد التنفيذ.
        savedConversationsRequest++;
        openConversationRequest++;
        conversationSearchRequest++;
        libraryItemsRequest++;

        if (previousUserId !== nextUserId) {
          clearAttachmentUrlCaches();
          savedConversations = [];
          messages = [];
          conversationHistory = [];
          currentConversationId = null;
          libraryItems = [];
          conversationSearch = '';
          conversationSearchMatchIds = null;
          sidebarSearchOpen = false;
          sidebarOpen = false;
          sidebarShowAll = false;
          chatMenuOpen = false;
        }

        currentSession = session || null;
        refreshDeveloperAccess();

        if (currentSession) {
          guestMessages = 0;
          saveGuestDailyUsage();

          if (
            page === 'login' ||
            page === 'register'
          ) {
            page = 'chat';
          }

          const userId = currentSession.user.id;
          const hasPendingGuestConversation = Boolean(safeGetItem(GUEST_PENDING_IMPORT_KEY));

          render();

          // تحميل المحادثات خارج مستمع Supabase
          setTimeout(async () => {
            try {
              if (
                currentSession?.user?.id === userId
              ) {
                await loadSavedConversations(false);
                if (hasPendingGuestConversation && currentSession?.user?.id === userId) {
                  await importPendingGuestConversation();
                }

                if (
                  currentSession?.user?.id === userId
                ) {
                  render();
                }
              }
            } catch (error) {
              console.error('Post-auth load error:', error);
            }
          }, 0);

        } else {
          // لا جلسة سابقة ولا حالية: لا يوجد ما يُصفَّر
          if (!previousUserId) return;

          savedConversations = [];
          messages = [];
          conversationHistory = [];
          currentConversationId = null;

          render();
        }
      });
    }

    // فحص الجلسة بعد تسجيل المستمع. لا ننتظر تحميل المحادثات أو
    // فحص صلاحيات المطوّر قبل إظهار الواجهة الأساسية.
    const { data, error } = await sb.auth.getSession();

    if (error) throw error;

    // From this point onward, auth events represent changes after bootstrap.
    authInitializationComplete = true;
    currentSession = data.session || currentSession || null;

    if (currentSession && (page === 'login' || page === 'register')) {
      page = 'chat';
    }

    // استعد آخر شاشة محلياً واعرضها فور معرفة حالة الجلسة.
    const rememberedPage = safeGetItem(LAST_PAGE_KEY);
    if (
      ['chat','history','archived','account','settings','developer'].includes(rememberedPage) &&
      (currentSession || !['history','archived','developer'].includes(rememberedPage))
    ) {
      page = rememberedPage;
    } else if (!currentSession && ['history','archived','developer'].includes(page)) {
      page = 'chat';
    }

    // أول رسم مرئي: لا يعتمد على طلبات الشبكة الثانوية.
    render();
    document.body.classList.remove('app-booting');

    if (!currentSession) return;

    const startupUserId = currentSession.user.id;

    // هذه البيانات لا تمنع ظهور الصفحة؛ تُحمّل في الخلفية بعد الرسم الأول.
    refreshDeveloperAccess({ renderWhenDone: false }).then(isAdmin => {
      // لا نُعد بناء واجهة الدردشة لمجرد اكتمال فحص صلاحية المطوّر؛
      // إعادة بناء view.innerHTML بعد ظهور الصفحة هي سبب وميض محتمل.
      // نحدّث الشاشات الإدارية فقط عند الحاجة.
      if (
        isAdmin &&
        currentSession?.user?.id === startupUserId &&
        page !== 'chat'
      ) render();
    });

    await loadSavedConversations(false);
    if (currentSession?.user?.id !== startupUserId) return;

    // الصفحة الحالية رُسمت بالفعل قبل تحميل المحادثات.
    // لا نكرر الرسم إذا لم توجد محادثة سابقة تحتاج إلى فتح.
    await restoreNavigationState();

  } catch (error) {
    console.error('Auth error:', error);

    showNotice(
      'تعذر التحقق من الحساب: ' + error.message
    );
  }
}

async function signInWithEmail() {
  if (!sb) {
    showNotice('خدمة تسجيل الدخول غير متاحة.');
    return;
  }

  const email =
    document.getElementById('loginEmail')?.value.trim();

  const password =
    document.getElementById('loginPassword')?.value;

  if (!email || !password) {
    showNotice('أدخل البريد الإلكتروني وكلمة المرور.');
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showNotice('أدخل بريداً إلكترونياً صحيحاً.');
    return;
  }

  try {
    const { data, error } =
      await sb.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    currentSession = data.session;

    page = 'chat';

    await loadSavedConversations(false);

    render();

    showNotice('تم تسجيل الدخول بنجاح.');

  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'login'));
  }
}

async function signUpWithEmail() {
  if (!sb) {
    showNotice('خدمة التسجيل غير متاحة.');
    return;
  }

  const email =
    document.getElementById('registerEmail')?.value.trim();

  const password =
    document.getElementById('registerPassword')?.value;

  const confirmation =
    document.getElementById('registerConfirmPassword')?.value;

  if (!email || !password) {
    showNotice('أدخل البريد وكلمة المرور.');
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showNotice('أدخل بريداً إلكترونياً صحيحاً.');
    return;
  }

  if (password.length < 8) {
    showNotice('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    return;
  }

  if (password !== confirmation) {
    showNotice('كلمتا المرور غير متطابقتين.');
    return;
  }

  try {
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin
      }
    });

    if (error) throw error;

    if (data.session) {
      currentSession = data.session;

      page = 'chat';

      await loadSavedConversations(false);

      render();
    } else {
      page = 'login';

      render();

      showNotice(
        'تم إنشاء الحساب. تحقق من بريدك الإلكتروني.'
      );
    }

  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'register'));
  }
}

async function sendPasswordReset() {
  if (!sb) {
    showNotice('خدمة استعادة كلمة المرور غير متاحة.');
    return;
  }

  const email = document.getElementById('loginEmail')?.value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showNotice('أدخل بريداً إلكترونياً صحيحاً أولاً.');
    document.getElementById('loginEmail')?.focus();
    return;
  }

  try {
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });
    if (error) throw error;
    showNotice('إذا كان البريد مسجلاً، فستصلك رسالة تتضمن رابط استعادة كلمة المرور.');
  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'reset'));
  }
}

async function updateRecoveredPassword() {
  if (!sb || !currentSession) {
    showNotice('افتح رابط الاستعادة الذي وصلك عبر البريد أولاً.');
    return;
  }

  const password = document.getElementById('newPassword')?.value || '';
  const confirmation = document.getElementById('confirmNewPassword')?.value || '';

  if (password.length < 8) {
    showNotice('استخدم كلمة مرور من 8 أحرف على الأقل.');
    return;
  }
  if (password !== confirmation) {
    showNotice('كلمتا المرور غير متطابقتين.');
    return;
  }

  try {
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw error;
    page = 'chat';
    pageHistory = [];
    await loadSavedConversations(false);
    render();
    showNotice('تم تحديث كلمة المرور بنجاح.');
  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'update-password'));
  }
}

function renderResetPasswordPage() {
  return `
    <main class="auth-page">
      <div class="auth-card">
        <div class="auth-brand-kicker"><span class="auth-brand-dot"></span> كلمة AI · حماية حسابك</div>
        <div class="home-logo brain-logo" aria-label="كلمة AI"><img src="brain.svg" alt="" aria-hidden="true"></div>
        <h1>إنشاء كلمة مرور جديدة</h1>
        <p>اختر كلمة مرور جديدة لحسابك.</p>
        <label for="newPassword">كلمة المرور الجديدة</label>
        <div class="auth-password-wrap">
          <input id="newPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="8 أحرف على الأقل">
          <button class="auth-password-toggle" type="button" onclick="toggleAuthPassword('newPassword',this)" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
        </div>
        <label for="confirmNewPassword">تأكيد كلمة المرور</label>
        <div class="auth-password-wrap">
          <input id="confirmNewPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="أعد كتابة كلمة المرور">
          <button class="auth-password-toggle" type="button" onclick="toggleAuthPassword('confirmNewPassword',this)" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
        </div>
        <button class="primary-button auth-submit" type="button" onclick="updateRecoveredPassword()">حفظ كلمة المرور الجديدة</button>
        <p class="auth-switch"><button type="button" onclick="signOut()">إلغاء والعودة لتسجيل الدخول</button></p>
        <div class="auth-security-note"><span aria-hidden="true">◇</span><span>لا تشارك رابط الاستعادة أو كلمة المرور مع أي شخص.</span></div>
      </div>
    </main>
  `;
}

async function signInWithGoogle() {
  if (!sb) {
    showNotice('خدمة تسجيل الدخول غير متاحة.');
    return;
  }

  try {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin
      }
    });

    if (error) throw error;

  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'google'));
  }
}

async function signOut() {
  if (!sb) return;

  if (isSending) {
    showNotice('أوقف الطلب الحالي أولاً.');
    return;
  }

  try {
    const { error } = await sb.auth.signOut();

    if (error) throw error;

    clearAttachmentUrlCaches();
    currentSession = null;

    savedConversationsRequest++;
    openConversationRequest++;
    conversationSearchRequest++;
    libraryItemsRequest++;

    savedConversations = [];
    messages = [];
    conversationHistory = [];
    currentConversationId = null;
    libraryItems = [];
    conversationSearch = '';
    conversationSearchMatchIds = null;
    sidebarSearchOpen = false;
    sidebarOpen = false;
    sidebarShowAll = false;
    chatMenuOpen = false;

    clearSelectedFiles();

    clearComposer();

    page = 'chat';

    render();

    showNotice('تم تسجيل الخروج.');

  } catch (error) {
    showNotice(
      'تعذر تسجيل الخروج: ' + error.message
    );
  }
}

/* ==========================================
   9. إدارة المحادثات المحفوظة
========================================== */

async function loadSavedConversations(shouldRender = true) {
  if (!currentSession || !sb) return;

  const userId = getCurrentUserId();
  const requestId = ++savedConversationsRequest;

  try {
    const { data, error } = await sb
      .from('conversations')
      .select('id,title,created_at,updated_at,is_pinned,is_archived')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    // لا تسمح لطلب قديم أو تابع لحساب سابق باستبدال القائمة الحالية.
    if (
      requestId !== savedConversationsRequest ||
      getCurrentUserId() !== userId
    ) return;

    savedConversations = data || [];

    if (page === 'chat' && !messages.length && !isTemporaryChat) {
      refreshContextualSuggestions();
    }

    if (
      shouldRender &&
      (page === 'history' || page === 'archived' || page === 'chat')
    ) {
      render();
    }

  } catch (error) {
    if (
      requestId !== savedConversationsRequest ||
      getCurrentUserId() !== userId
    ) return;

    console.error('Load conversations:', error);
    showNotice('تعذر تحميل المحادثات.');
  }
}

/* إدراج رسالة مع بديل احتياطي إذا كان عمود attachments نصياً */
async function insertMessageRow(row) {
  const { data, error } = await sb.from('messages').insert(row).select('id').single();
  if (!error) return data;
  if (Array.isArray(row.attachments) && row.attachments.length) {
    const retry = await sb.from('messages').insert({ ...row, attachments: JSON.stringify(row.attachments) }).select('id').single();
    if (!retry.error) return retry.data;
  }
  throw error;
}

async function removeStoragePaths(paths) {
  const list = (paths || []).filter(Boolean);

  if (!list.length || !sb) return;

  try {
    const { error } = await sb.storage
      .from(ATTACHMENTS_BUCKET)
      .remove(list);

    if (error) throw error;
  } catch (error) {
    console.warn('Storage cleanup error:', error);
  }
}

/* عنوان المحادثة: نظيف وقصير، وللمرفقات فقط يُسمّى بنوع المرفق */
function makeConversationTitle(userText, files = []) {
  const text = String(userText || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[`*#>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const list = Array.isArray(files) ? files : [];
  const hasFiles = list.length > 0;
  const hasImage = list.some(file => isImageFile(file));
  const fileLabel = hasImage ? 'صورة مرفقة' : 'ملف مرفق';

  if (!text || text === DEFAULT_ATTACHMENT_PROMPT) {
    if (!hasFiles) return 'محادثة جديدة';

    if (list.length > 1) return `${list.length} مرفقات`;

    if (hasImage) return 'صورة مرفقة';

    const name = String(list[0].name || '')
      .replace(/\.[^.]+$/, '')
      .trim();

    return (name || fileLabel).slice(0, 45);
  }

  // سؤال قصير جداً مع مرفق (مثل «ما هذه؟»): نضيف نوع المرفق
  if (hasFiles && text.length <= 14) {
    return `${text} — ${fileLabel}`;
  }

  if (text.length <= 45) return text;

  const cut = text.slice(0, 45);
  const lastSpace = cut.lastIndexOf(' ');

  return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut) + '…';
}

async function persistPendingUserMessage(userText, files = [], userMessage = null) {
  if (!currentSession || !sb || isTemporaryChat || !userMessage || userMessage.id) return userMessage?.id || null;

  let createdConversationId = null;
  let uploadedPaths = [];
  let userMessageSaved = false;

  try {
    let conversationId = currentConversationId;
    if (!conversationId) {
      const { data, error } = await sb
        .from('conversations')
        .insert({
          user_id: getCurrentUserId(),
          title: makeConversationTitle(userText, files) || 'محادثة جديدة'
        })
        .select('id')
        .single();
      if (error) throw error;
      conversationId = data.id;
      createdConversationId = data.id;
      currentConversationId = data.id;
      persistNavigationState();
    }

    const attachmentMetadata = files.length
      ? await uploadAttachments(files, conversationId)
      : [];
    uploadedPaths = attachmentMetadata.map(item => item.path).filter(Boolean);

    const failedUploads = attachmentMetadata.filter(item => item.uploadError);
    if (failedUploads.length) {
      showNotice('تعذر رفع أحد المرفقات إلى التخزين: ' + (failedUploads[0].uploadError || 'خطأ غير معروف'));
    }

    const dbAttachments = attachmentMetadata.map(item => ({
      name: item.name,
      type: item.type,
      size: item.size,
      icon: item.icon,
      ...(item.path ? { path: item.path } : {})
    }));

    const savedUserRow = await insertMessageRow({
      conversation_id: conversationId,
      role: 'user',
      content: userText,
      attachments: dbAttachments,
      metadata: userMessage.metadata || {}
    });
    if (!savedUserRow?.id) throw new Error('لم يتم تأكيد حفظ رسالة المستخدم.');
    userMessage.id = savedUserRow.id;
    userMessage._uploadedAttachmentMetadata = attachmentMetadata;
    userMessage._persistedAttachments = dbAttachments;
    userMessageSaved = true;
    uploadedPaths = [];

    const { error: updateError } = await sb
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('user_id', getCurrentUserId());
    if (updateError) throw updateError;

    await loadSavedConversations(false);
    return savedUserRow.id;
  } catch (error) {
    console.error('Pending user message save error:', error);
    await removeStoragePaths(uploadedPaths);

    if (createdConversationId && !userMessageSaved) {
      try {
        const { error: cleanupError } = await sb
          .from('conversations')
          .delete()
          .eq('id', createdConversationId)
          .eq('user_id', getCurrentUserId());
        if (cleanupError) throw cleanupError;
        if (currentConversationId === createdConversationId) {
          currentConversationId = null;
          persistNavigationState();
        }
      } catch (cleanupError) {
        console.warn('Empty conversation cleanup error:', cleanupError);
      }
    }
    throw new Error('تعذر حفظ سؤالك قبل الإرسال: ' + (error.message || 'خطأ غير معروف'));
  }
}

async function updatePersistedUserAttachments(userMessage) {
  if (!currentSession || !sb || !userMessage?.id) return;
  const metadata = Array.isArray(userMessage._uploadedAttachmentMetadata)
    ? userMessage._uploadedAttachmentMetadata : [];
  const dbAttachments = metadata.map((item, index) => {
    const extractedText = String(userMessage.attachments?.[index]?.extractedText || '').slice(0, 50000);
    return {
      name: item.name,
      type: item.type,
      size: item.size,
      icon: item.icon,
      ...(item.path ? { path: item.path } : {}),
      ...(extractedText ? { extractedText } : {})
    };
  });
  const { error } = await sb.from('messages')
    .update({ attachments: dbAttachments })
    .eq('id', userMessage.id)
    .eq('conversation_id', currentConversationId);
  if (error) throw error;
  userMessage._persistedAttachments = dbAttachments;
}

async function saveConversation(
  userText,
  answer,
  files = [],
  userMessage = null,
  assistantMessage = null
) {
  if (!currentSession || !sb || isTemporaryChat) return false;

  try {
    if (!userMessage?.id) {
      await persistPendingUserMessage(userText, files, userMessage);
    } else if (files.length) {
      await updatePersistedUserAttachments(userMessage);
    }

    if (!userMessage?.id) throw new Error('لم يتم حفظ رسالة المستخدم بشكل مؤكد.');

    const savedAssistantRow = await insertMessageRow({
      conversation_id: currentConversationId,
      role: 'assistant',
      content: answer,
      attachments: [],
      metadata: assistantMessage?.metadata || {}
    });
    if (assistantMessage && savedAssistantRow?.id) assistantMessage.id = savedAssistantRow.id;

    if (userMessage && Array.isArray(userMessage._uploadedAttachmentMetadata)) {
      const attachmentMetadata = userMessage._uploadedAttachmentMetadata;
      const urlMap = await createSignedAttachmentUrls(
        attachmentMetadata.map(item => item.path)
      );
      userMessage.attachments = attachmentMetadata.map((item, index) => ({
        ...item,
        url: item.path ? (urlMap[item.path] || null) : null,
        previewUrl: item.previewUrl ||
          userMessage.attachments?.find(old => old.name === item.name && old.size === item.size)?.previewUrl || null,
        extractedText: userMessage.attachments?.[index]?.extractedText || ''
      }));
    }

    const { error: updateError } = await sb
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', currentConversationId)
      .eq('user_id', getCurrentUserId());
    if (updateError) throw updateError;

    await loadSavedConversations(false);
    return true;
  } catch (error) {
    console.error('Save assistant response error:', error);
    showNotice('تم حفظ سؤالك ومرفقاته، لكن تعذر حفظ إجابة المساعد: ' + (error.message || 'خطأ غير معروف'));
    return false;
  }
}

function showConversationLoading(message = 'جارٍ فتح المحادثة...') {
  document.getElementById('conversation-loading-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'conversation-loading-overlay';
  overlay.className = 'conversation-loading-overlay';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.innerHTML = `
    <div class="conversation-loading-panel">
      <span class="conversation-loading-mark" aria-hidden="true"><i></i><i></i><i></i></span>
      <strong class="conversation-loading-title"></strong>
      <span class="conversation-loading-caption">نجهّز رسائلك ونرتّب تسلسل المحادثة</span>
    </div>`;
  overlay.querySelector('.conversation-loading-title').textContent = message;
  document.body.appendChild(overlay);
}

function updateConversationLoading(message) {
  const title = document.querySelector('#conversation-loading-overlay .conversation-loading-title');
  if (title) title.textContent = message;
}

function hideConversationLoading() {
  document.getElementById('conversation-loading-overlay')?.remove();
}

function rememberCurrentConversationScroll(area = document.getElementById('chatMessages'), conversationId = currentConversationId) {
  if (!conversationId || !area) return;
  // The transcript currently scrolls with the document, not inside the section.
  chatScrollPositions[conversationId] = Math.max(0, Math.round(window.scrollY || window.pageYOffset || 0));
  const ids = Object.keys(chatScrollPositions);
  if (ids.length > 80) {
    ids.slice(0, ids.length - 80).forEach(id => delete chatScrollPositions[id]);
  }
  safeSetSessionItem(CHAT_SCROLL_POSITIONS_KEY, JSON.stringify(chatScrollPositions));
}

async function openSavedConversation(id) {
  if (!currentSession || !sb || !id) return;

  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي أولاً.');
    return;
  }

  const requestId = ++openConversationRequest;
  const userId = getCurrentUserId();
  const searchJumpQuery = getConversationSearchExcerpt(id) ? conversationSearch.trim() : '';

  showConversationLoading('جارٍ فتح المحادثة...');

  try {
    // تحقق من ملكية المحادثة قبل تحميل الرسائل أو إنشاء روابط المرفقات.
    const { data: ownedConversation, error: ownerError } = await sb
      .from('conversations')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (ownerError) throw ownerError;
    if (!ownedConversation) {
      if (requestId === openConversationRequest) {
        hideConversationLoading();
        showNotice('المحادثة غير موجودة أو لا تملك صلاحية الوصول إليها.');
      }
      return;
    }

    updateConversationLoading('جارٍ تحميل الرسائل...');

    // تحميل الرسائل على صفحات متتابعة لتجنب استجابة ضخمة للمحادثات الطويلة.
    // يبقى ترتيب الرسائل والسياق الكامل محفوظين كما هما.
    const pageSize = 200;
    const loadedRows = [];
    const seenMessageIds = new Set();
    let offset = 0;

    while (true) {
      const { data, error } = await sb
        .from('messages')
        .select('id,role,content,attachments,metadata,created_at')
        .eq('conversation_id', id)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error) throw error;
      if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;

      const batch = data || [];
      for (const item of batch) {
        // حماية إضافية من التكرار عند حدود الصفحات.
        if (!seenMessageIds.has(item.id)) {
          seenMessageIds.add(item.id);
          loadedRows.push(item);
        }
      }

      if (batch.length === pageSize) {
        updateConversationLoading(`تم تحميل ${loadedRows.length} رسالة، نتابع...`);
      }
      if (batch.length < pageSize) break;
      offset += batch.length;
    }

    if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;

    // لا تفتح سجلاً فارغاً كمحادثة جديدة؛ اترك الشاشة الحالية كما هي.
    // قد تبقى سجلات فارغة إذا تعذّر حفظ أول رسالة أو تعذّر تنظيف السجل.
    if (!loadedRows.length) {
      hideConversationLoading();
      showNotice('هذه المحادثة لا تحتوي على رسائل محفوظة بعد. لم نغيّر المحادثة الحالية أو نحذف أي بيانات.');
      return;
    }

    updateConversationLoading(`اكتمل تحميل ${loadedRows.length} رسالة، جارٍ تجهيز المحادثة...`);

    const rows = loadedRows.map(item => ({
      ...item,
      attachments: normalizeAttachments(item.attachments)
    }));

    // إنشاء الروابط الموقعة للمرفقات المحفوظة على دفعات صغيرة.
    const attachmentPaths = rows.flatMap(row =>
      row.attachments.map(attachment => attachment.path).filter(Boolean)
    );
    if (attachmentPaths.length) {
      updateConversationLoading('جارٍ تجهيز المرفقات المحفوظة...');
    }
    const urlMap = await createSignedAttachmentUrls(attachmentPaths);

    // تجاهل نتيجة تحميل قديمة إذا اختار المستخدم محادثة أخرى أو تبدّل الحساب أثناء الانتظار.
    if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;

    rememberCurrentConversationScroll();
    currentConversationId = id;
    pendingConversationScrollRestore = Object.prototype.hasOwnProperty.call(chatScrollPositions, id)
      ? Math.max(0, Number(chatScrollPositions[id]) || 0)
      : null;
    pendingConversationSearchJump = searchJumpQuery
      ? { conversationId: id, query: searchJumpQuery }
      : null;
    activeConversationSearch = searchJumpQuery
      ? { conversationId: id, query: searchJumpQuery, matches: [], index: 0 }
      : null;
    chatMenuOpen = false;

    messages = rows.map(item => ({
      id: item.id,
      role: item.role,
      content: item.content || '',
      metadata: item.metadata || {},
      attachments: item.attachments.map(attachment => ({
        ...attachment,
        url: attachment.path
          ? (urlMap[attachment.path] || null)
          : null
      }))
    }));

    conversationHistory = messages.map(item => ({
      role: item.role === 'assistant'
        ? 'model'
        : 'user',
      // أعد تمرير تعليمات المرفقات داخلياً عند استكمال محادثة محفوظة،
      // دون إظهارها كنص أسفل الصورة للمستخدم.
      text: item.content ||
        (item.role === 'user' && item.attachments?.length
          ? DEFAULT_ATTACHMENT_PROMPT
          : '')
    }));

    clearSelectedFiles();
    hideConversationLoading();

    if (page !== 'chat') pageHistory.push(page);
    page = 'chat';
    sidebarOpen = false;
    persistNavigationState();

    render();

  } catch (error) {
    if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;
    hideConversationLoading();
    console.error(error);

    showNotice(
      'تعذر فتح المحادثة: ' + error.message
    );
  }
}

/* حذف ملفات المحادثة من Storage (بعد حذفها من قاعدة البيانات) */
async function removeConversationFiles(conversationId) {
  const userId = getCurrentUserId();

  if (!sb || !userId || !conversationId) return;

  try {
    const folder = `${userId}/${conversationId}`;
    const paths = [];
    const pageSize = 1000;
    let offset = 0;

    // Storage يعيد النتائج على صفحات؛ تابع حتى الوصول إلى آخر صفحة.
    while (true) {
      const { data, error } = await sb.storage
        .from(ATTACHMENTS_BUCKET)
        .list(folder, { limit: pageSize, offset });

      if (error) throw error;

      const page = (data || [])
        .filter(item => item?.name && item.id)
        .map(item => `${folder}/${item.name}`);

      paths.push(...page);

      if (!data || data.length < pageSize) break;
      offset += data.length;
    }

    // تقسيم الحذف إلى دفعات صغيرة لتجنب حدود طلب التخزين.
    for (let index = 0; index < paths.length; index += 100) {
      await removeStoragePaths(paths.slice(index, index + 100));
    }

  } catch (error) {
    console.warn('Conversation files cleanup error:', error);
  }
}

async function deleteSavedConversation(id) {
  if (!currentSession || !sb || !id) return;

  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي قبل حذف المحادثة.');
    return;
  }

  const conversation = savedConversations.find(item => item.id === id);
  if (!conversation) {
    showNotice('تعذر العثور على المحادثة. حدّث القائمة وحاول مجدداً.');
    return;
  }

  if (!confirm('هل تريد حذف هذه المحادثة نهائياً؟ لا يمكن التراجع عن الحذف.')) {
    return;
  }

  // ألغِ أي تحميل جارٍ للمحادثة بعد تأكيد الحذف فقط.
  if (currentConversationId === id) openConversationRequest++;

  try {
    const { error } = await sb
      .from('conversations')
      .delete()
      .eq('id', id)
      .eq('user_id', getCurrentUserId());

    if (error) throw error;

    // تنظيف الملفات دون تعطيل الواجهة إذا فشل
    await removeConversationFiles(id);

    if (currentConversationId === id) {
      currentConversationId = null;

      messages = [];
      conversationHistory = [];
    }

    await loadSavedConversations(false);

    render();

    showNotice('تم حذف المحادثة.');

  } catch (error) {
    showNotice(
      'تعذر حذف المحادثة: ' + error.message
    );
  }
}

async function renameConversation(id) {
  if (!currentSession || !sb || !id) return;

  const conversation = savedConversations.find(item => item.id === id);
  if (!conversation) {
    showNotice('تعذر العثور على المحادثة. حدّث القائمة وحاول مجدداً.');
    return;
  }

  const value = prompt('اكتب الاسم الجديد (حتى 80 حرفاً):', conversation.title || '');
  if (value === null) return;

  const title = value.trim().slice(0, 80);
  if (!title) {
    showNotice('اكتب اسماً صحيحاً.');
    return;
  }
  if (title === String(conversation.title || '').trim()) return;

  const userId = getCurrentUserId();
  try {
    const { data, error } = await sb
      .from('conversations')
      .update({
        title,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select('id,title,created_at,updated_at,is_pinned,is_archived')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('لم يتم العثور على المحادثة أو لا تملك صلاحية تعديلها.');

    if (getCurrentUserId() !== userId) return;
    savedConversations = savedConversations.map(item => item.id === id ? data : item);
    render();
    showNotice('تم تغيير اسم المحادثة.');
  } catch (error) {
    console.error('Rename conversation:', error);
    showNotice('تعذرت إعادة التسمية: ' + (error.message || 'خطأ غير معروف'));
  }
}

async function deleteAllConversations() {
  if (!currentSession || !sb) return;
  openConversationRequest++;

  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي أولاً.');
    return;
  }

  if (!savedConversations.length) {
    showNotice('لا توجد محادثات لحذفها.');
    return;
  }

  if (!confirm(
    'سيتم حذف جميع محادثاتك ومرفقاتها نهائياً. هل أنت متأكد؟'
  )) {
    return;
  }

  try {
    const ids = savedConversations.map(item => item.id);

    const { error } = await sb
      .from('conversations')
      .delete()
      .eq('user_id', getCurrentUserId());

    if (error) throw error;

    // تنظيف ملفات كل محادثة دون تعطيل الواجهة إذا فشل بعضها
    for (const id of ids) {
      await removeConversationFiles(id);
    }

    currentConversationId = null;

    messages = [];
    conversationHistory = [];

    await loadSavedConversations(false);

    render();

    showNotice('تم حذف المحادثات المحفوظة.');

  } catch (error) {
    showNotice(
      'تعذر حذف المحادثات: ' + error.message
    );
  }
}

/* ==========================================
   10. البحث في المحادثات
========================================== */

function getFilteredConversations(includeArchived = false) {
  const terms = getConversationSearchTerms(conversationSearch);
  const conversations = savedConversations.filter(item => {
    if (Boolean(item.is_archived) !== Boolean(includeArchived)) return false;
    if (!terms.length) return true;
    const title = normalizeArabicSearchText(item.title || '');
    const titleMatches = terms.every(term => title.includes(term));
    return titleMatches || Boolean(conversationSearchMatchIds && conversationSearchMatchIds.has(item.id));
  });
  if (terms.length) {
    return conversations.map((item, index) => {
      const title = normalizeArabicSearchText(item.title || '');
      const titleCoverage = terms.filter(term => title.includes(term)).length;
      const contentScore = conversationSearchScores?.get(item.id) || 0;
      const updatedAt = item.updated_at ? Date.parse(item.updated_at) : 0;
      return { item, index, score: titleCoverage * 4 + contentScore, updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0 };
    }).sort((a,b) => (b.score-a.score)||(b.updatedAt-a.updatedAt)||(a.index-b.index)).map(entry=>entry.item);
  }
  return conversations.sort((a,b) =>
    Number(Boolean(b.is_pinned))-Number(Boolean(a.is_pinned)) ||
    (Date.parse(b.updated_at || 0)-Date.parse(a.updated_at || 0))
  );
}
function formatConversationActivityDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ar-JO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

function getConversationSearchExcerpt(conversationId) {
  if (!conversationSearch.trim()) return '';
  const excerpt = conversationSearchExcerpts.get(conversationId);
  return excerpt ? String(excerpt).slice(0, 190) : '';
}

function normalizeArabicSearchText(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئىيی]/g, 'ي')
    .replace(/[ک]/g, 'ك')
    .toLocaleLowerCase();
}

function getConversationSearchTerms(value) {
  return [...new Set(normalizeArabicSearchText(value).trim().split(/\s+/).filter(Boolean))].slice(0, 8);
}

function buildArabicSearchPattern(query) {
  const normalized = [...normalizeArabicSearchText(query).trim()];
  if (!normalized.length) return '';
  const parts = normalized.map(character => {
    if (/[اويك]/.test(character)) return '_';
    if (/[\\%_]/.test(character)) return '\\' + character;
    return character;
  });
  return '%' + parts.join('%') + '%';
}

function findArabicSearchMatch(source, query) {
  const original = String(source || '');
  const normalizedQuery = normalizeArabicSearchText(query).trim();
  if (!original || !normalizedQuery) return null;
  let normalizedSource = '';
  const offsets = [];
  let originalOffset = 0;
  for (const character of original) {
    const nextOffset = originalOffset + character.length;
    const normalizedCharacter = normalizeArabicSearchText(character);
    for (let index = 0; index < normalizedCharacter.length; index++) {
      normalizedSource += normalizedCharacter[index];
      offsets.push({ start: originalOffset, end: nextOffset });
    }
    originalOffset = nextOffset;
  }
  const foundAt = normalizedSource.indexOf(normalizedQuery);
  if (foundAt < 0) return null;
  const first = offsets[foundAt];
  const last = offsets[foundAt + normalizedQuery.length - 1];
  return first && last ? { start: first.start, end: last.end } : null;
}

function findAllArabicSearchMatches(source, terms) {
  const original = String(source || '');
  const normalizedSource = [];
  const offsets = [];
  let originalOffset = 0;
  for (const character of original) {
    const nextOffset = originalOffset + character.length;
    const normalizedCharacter = normalizeArabicSearchText(character);
    for (let index = 0; index < normalizedCharacter.length; index++) {
      normalizedSource.push(normalizedCharacter[index]);
      offsets.push({ start: originalOffset, end: nextOffset });
    }
    originalOffset = nextOffset;
  }
  const normalized = normalizedSource.join('');
  const ranges = [];
  for (const term of terms || []) {
    const query = normalizeArabicSearchText(term).trim();
    if (!query) continue;
    let from = 0;
    while (from <= normalized.length - query.length) {
      const at = normalized.indexOf(query, from);
      if (at < 0) break;
      const first = offsets[at];
      const last = offsets[at + query.length - 1];
      if (first && last) ranges.push({ start: first.start, end: last.end, term });
      from = at + Math.max(1, query.length);
    }
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  return ranges.filter((range, index) =>
    !ranges.slice(0, index).some(previous => range.start < previous.end && range.end > previous.start)
  );
}

function findArabicSearchMatches(source, terms) {
  const matches = [];
  for (const term of terms || []) {
    const range = findArabicSearchMatch(source, term);
    if (range) matches.push(range);
  }
  return matches.sort((a, b) => a.start - b.start);
}

function renderHighlightedConversationTitle(value) {
  const title = String(value || 'محادثة');
  const terms = getConversationSearchTerms(conversationSearch);
  if (!terms.length) return escapeHtml(title);
  const ranges = findAllArabicSearchMatches(title, terms);
  if (!ranges.length) return escapeHtml(title);
  let output = '';
  let cursor = 0;
  ranges.forEach(range => {
    if (range.start < cursor) return;
    output += escapeHtml(title.slice(cursor, range.start));
    output += '<mark class="search-match-highlight">' + escapeHtml(title.slice(range.start, range.end)) + '</mark>';
    cursor = range.end;
  });
  output += escapeHtml(title.slice(cursor));
  return output;
}

function renderConversationSearchExcerpt(conversationId, className) {
  const excerpt = getConversationSearchExcerpt(conversationId);
  const terms = getConversationSearchTerms(conversationSearch);
  if (!excerpt || !terms.length) return '';
  const ranges = findAllArabicSearchMatches(excerpt, terms);
  if (!ranges.length) return '<span class="' + className + '">' + escapeHtml(excerpt) + '</span>';
  let output = '';
  let cursor = 0;
  ranges.forEach(range => {
    if (range.start < cursor) return;
    output += escapeHtml(excerpt.slice(cursor, range.start));
    output += '<mark class="search-match-highlight">' + escapeHtml(excerpt.slice(range.start, range.end)) + '</mark>';
    cursor = range.end;
  });
  output += escapeHtml(excerpt.slice(cursor));
  return '<span class="' + className + '">' + output + '</span>';
}

function buildConversationSearchExcerpt(content, terms) {
  const source = String(content || '').replace(/\s+/g, ' ').trim();
  if (!source || !terms?.length) return '';
  const occurrences = terms.map(term => findAllArabicSearchMatches(source, [term]));
  if (occurrences.some(matches => !matches.length)) return '';

  // اختر أقرب مجموعة مواضع تضم كل كلمات البحث بدلاً من أول ظهور لكل كلمة.
  const events = occurrences.flatMap((matches, termIndex) =>
    matches.map(range => ({ ...range, termIndex }))
  ).sort((a, b) => a.start - b.start || a.end - b.end);
  const counts = new Array(terms.length).fill(0);
  let covered = 0;
  let left = 0;
  let best = null;
  for (let right = 0; right < events.length; right++) {
    const event = events[right];
    if (counts[event.termIndex]++ === 0) covered++;
    while (covered === terms.length && left <= right) {
      const first = events[left];
      const last = events[right];
      const span = last.end - first.start;
      if (!best || span < best.span) best = { start: first.start, end: last.end, span };
      if (--counts[first.termIndex] === 0) covered--;
      left++;
    }
  }
  if (!best) return '';
  const start = Math.max(0, best.start - 72);
  const end = Math.min(source.length, best.end + 110);
  return (start > 0 ? '…' : '') + source.slice(start, end).trim() + (end < source.length ? '…' : '');
}

function renderHistoryItems() {
  const conversations = getFilteredConversations();

  if (conversationSearchLoading) {
    return `
      <div class="history-empty-state history-search-status" role="status" aria-live="polite">
        <span class="history-search-spinner" aria-hidden="true"></span>
        <strong>جارٍ البحث في محادثاتك...</strong>
        <p>نبحث في عناوين المحادثات ومحتوى الرسائل المحفوظة.</p>
      </div>
    `;
  }

  if (conversationSearchError && conversationSearch.trim()) {
    return `
      <div class="history-empty-state history-search-status" role="alert">
        <span class="history-empty-icon" aria-hidden="true">!</span>
        <strong>تعذر إكمال البحث</strong>
        <p>تحقق من الاتصال ثم حاول مرة أخرى. لم نعتبر تعذر البحث نتيجة فارغة.</p>
        <button type="button" class="history-empty-action" onclick="setConversationSearch(document.querySelector('.history-search input')?.value || '')">إعادة المحاولة</button>
      </div>
    `;
  }

  const searchSummary = conversationSearch.trim() ? `
    <div class="history-search-summary" role="status" aria-live="polite">
      <strong>${conversations.length} محادثة مطابقة</strong>
      <span>${conversationSearchMessageCount} رسالة تطابق جميع كلمات البحث</span>
    </div>` : '';

  if (!conversations.length) {
    return `
      <div class="history-empty-state">
        <span class="history-empty-icon" aria-hidden="true">◌</span>
        <strong>${conversationSearch.trim() ? 'لا توجد نتائج مطابقة' : 'ابدأ أول محادثة لك'}</strong>
        <p>${conversationSearch.trim() ? 'جرّب البحث بكلمات مختلفة.' : 'ستظهر محادثاتك المحفوظة هنا لتتمكن من الرجوع إليها.'}</p>
        ${conversationSearch.trim() ? '<button type="button" class="history-empty-action" onclick="setConversationSearch(\'\')">مسح البحث</button>' : '<button type="button" class="history-empty-action" onclick="startNewChat()">ابدأ محادثة جديدة</button>'}
      </div>
    `;
  }

  return searchSummary + conversations.map(item => `
    <div class="history-card">
      <button class="history-card-main" onclick="openSavedConversation('${escapeHtml(item.id)}')">
        <span class="history-icon">▤</span>
        <span>
          <strong>${renderHighlightedConversationTitle(item.title || 'محادثة جديدة')}</strong>
          <small class="history-card-date">${conversationSearch.trim() ? 'آخر نشاط · ' : ''}${escapeHtml(formatConversationActivityDate(item.updated_at))}</small>
        ${getConversationSearchExcerpt(item.id) ? renderConversationSearchExcerpt(item.id, 'history-search-excerpt') : ''}
        </span>
      </button>
      <details class="history-card-menu">
        <summary aria-label="خيارات المحادثة" title="خيارات المحادثة">⋯</summary>
        <div class="history-card-menu-popover">
          <button type="button" onclick="renameConversation('${escapeHtml(item.id)}')">إعادة تسمية</button>
          <button type="button" class="item-delete" onclick="deleteSavedConversation('${escapeHtml(item.id)}')">حذف</button>
        </div>
      </details>
    </div>
  `).join('');
}

function renderSidebarSearchResults() {
  const all = getFilteredConversations();
  const query = conversationSearch.trim();
  if (conversationSearchLoading) {
    return '<div class="sidebar-empty sidebar-search-status" role="status"><span class="sidebar-search-status-icon" aria-hidden="true"></span><span>جارٍ البحث في الرسائل...</span></div>';
  }
  if (conversationSearchError && query) {
    return '<div class="sidebar-empty sidebar-search-status sidebar-search-feedback" role="alert"><span>تعذر إكمال البحث.</span><button type="button" onclick="retryConversationSearch()">إعادة المحاولة</button></div>';
  }
  const visible = sidebarShowAll ? all : all.slice(0, 8);
  const summary = query ? `<div class="sidebar-search-summary" role="status" aria-live="polite"><strong>${all.length} محادثة</strong><span>${conversationSearchMessageCount} رسالة مطابقة</span></div>` : '';
  if (visible.length) return summary + visible.map(item => `
    <div class="sidebar-item${item.is_pinned ? ' sidebar-item-pinned' : ''}${item.id === currentConversationId ? ' sidebar-item-active' : ''}" data-conversation-id="${escapeHtml(item.id)}">
      <button class="sidebar-item-open" aria-current="${item.id === currentConversationId ? 'page' : 'false'}" aria-label="فتح المحادثة: ${escapeHtml(item.title || 'محادثة')}" title="${escapeHtml(item.title || 'محادثة')}" onclick="openSavedConversation('${escapeHtml(item.id)}')">
        <span class="sidebar-conversation-glyph kelma-icon kelma-icon-chat" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="icon-line" d="M6 7.5h20v14H15l-6 5v-5H6z"/><path class="icon-line icon-detail" d="M11 13h10M11 17h7"/><path class="icon-spark" d="m23 4 1.2 2.8L27 8l-2.8 1.2L23 12l-1.2-2.8L19 8l2.8-1.2z"/></svg></span>
        <span class="sidebar-item-copy">
          <span class="sidebar-item-title">${renderHighlightedConversationTitle(item.title || 'محادثة')}${item.is_pinned ? ' <span class="conversation-pin-mark" aria-label="محادثة مثبتة" title="محادثة مثبتة">📌</span>' : ''}</span>
          ${query ? '<small class="sidebar-item-date">آخر نشاط · ' + escapeHtml(formatConversationActivityDate(item.updated_at) || 'غير محدد') + '</small>' : ''}
          ${getConversationSearchExcerpt(item.id) ? renderConversationSearchExcerpt(item.id, 'sidebar-search-excerpt') : ''}
        </span>
      </button>
      <details class="sidebar-item-menu">
        <summary aria-label="خيارات المحادثة" title="خيارات المحادثة">⋯</summary>
        <div class="sidebar-item-menu-popover">
          <button type="button" onclick="renameConversation('${escapeHtml(item.id)}')">إعادة تسمية</button>
          <button type="button" class="item-delete" onclick="deleteSavedConversation('${escapeHtml(item.id)}')">حذف</button>
        </div>
      </details>
    </div>`).join('');
  if (query) {
    return summary + '<div class="sidebar-empty sidebar-search-status sidebar-search-feedback" role="status"><span class="sidebar-search-empty-icon" aria-hidden="true">⌕</span><strong>لم نعثر على محادثات مطابقة</strong><span class="sidebar-search-empty-hint">جرّب كلمات مختلفة أو اختصر عبارة البحث.</span><button type="button" onclick="clearConversationSearch()">مسح البحث والعودة للمحادثات</button></div>';
  }
  return '<div class="sidebar-empty sidebar-search-status">لا توجد محادثات محفوظة بعد.</div>';
}

function clearConversationSearch() {
  conversationSearchComposing = false;
  if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);
  conversationSearchDebounceTimer = null;
  document.querySelectorAll('.history-search input, .sidebar-search-active input').forEach(input => {
    input.value = '';
  });
  setConversationSearch('');
}

function retryConversationSearch() {
  const input = document.querySelector('.sidebar-search-active input, .history-search input');
  setConversationSearch(input ? input.value : conversationSearch);
}

function beginConversationSearchComposition() {
  conversationSearchComposing = true;
  if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);
  conversationSearchDebounceTimer = null;
  conversationSearchRequest++;
}

function endConversationSearchComposition(value) {
  conversationSearchComposing = false;
  scheduleConversationSearch(value);
}

function scheduleConversationSearch(value) {
  if (conversationSearchComposing) return;
  conversationSearch = value || '';
  if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);

  // أوقف أي استجابة أقدم فور تغيّر النص، حتى لا تستبدل النتائج الجديدة بنتائج متأخرة.
  conversationSearchRequest++;
  const hasQuery = Boolean(getConversationSearchTerms(conversationSearch).length);
  const pending = hasQuery && Boolean(currentSession && sb && savedConversations.length);
  document.querySelectorAll('.history-search, .sidebar-search-active').forEach(container => {
    container.classList.toggle('search-pending', pending);
    container.setAttribute('aria-busy', String(pending));
  });

  // لا نعيد رسم حقل الكتابة؛ نحدّث النتائج فقط بعد توقف الكتابة لفترة قصيرة.
  conversationSearchDebounceTimer = setTimeout(() => {
    conversationSearchDebounceTimer = null;
    setConversationSearch(conversationSearch);
  }, 280);
}

function handleConversationSearchKeydown(event) {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  clearConversationSearch();
}

function captureSidebarScrollAnchor(container) {
  if (!container) return null;
  const containerTop = container.getBoundingClientRect().top;
  const items = [...container.querySelectorAll('.sidebar-item[data-conversation-id]')];
  const anchor = items.find(item => item.getBoundingClientRect().bottom > containerTop);
  return {
    scrollTop: container.scrollTop,
    id: anchor?.dataset.conversationId || '',
    offset: anchor ? anchor.getBoundingClientRect().top - containerTop : 0
  };
}

function restoreSidebarScrollAnchor(container, anchor) {
  if (!container || !anchor) return;
  const item = anchor.id
    ? [...container.querySelectorAll('.sidebar-item[data-conversation-id]')]
        .find(candidate => candidate.dataset.conversationId === anchor.id)
    : null;
  if (item) {
    const currentOffset = item.getBoundingClientRect().top - container.getBoundingClientRect().top;
    container.scrollTop += currentOffset - anchor.offset;
    return;
  }
  container.scrollTop = Math.min(anchor.scrollTop, Math.max(0, container.scrollHeight - container.clientHeight));
}

async function setConversationSearch(value) {
  conversationSearch = value || '';
  const query = conversationSearch.trim();
  const terms = getConversationSearchTerms(query);
  const requestId = ++conversationSearchRequest;
  conversationSearchMatchIds = null;
  conversationSearchExcerpts = new Map();
  conversationSearchScores = new Map();
  conversationSearchMessageCount = 0;
  conversationSearchLoading = Boolean(terms.length && currentSession && sb && savedConversations.length);
  conversationSearchError = false;

  const updateVisibleSearch = () => {
    document.querySelectorAll('.history-search, .sidebar-search-active').forEach(container => {
      container.classList.toggle('search-pending', conversationSearchLoading);
      container.setAttribute('aria-busy', String(conversationSearchLoading));
    });
    const sidebar = document.querySelector('.sidebar-conversations');
    if (sidebar) {
      sidebar.setAttribute('aria-busy', String(conversationSearchLoading));
      const sidebarAnchor = captureSidebarScrollAnchor(sidebar);
      sidebar.innerHTML = renderSidebarSearchResults();
      requestAnimationFrame(() => restoreSidebarScrollAnchor(sidebar, sidebarAnchor));
      const more = document.querySelector('.sidebar-more-button');
      const count = getFilteredConversations().length;
      if (more) {
        more.hidden = conversationSearchLoading || conversationSearchError || count <= 8;
        more.innerHTML = (sidebarShowAll ? 'عرض أقل' : 'عرض المزيد') + ' <span aria-hidden="true">⌄</span>';
        more.setAttribute('aria-expanded', String(sidebarShowAll));
      }
    }
    const historyList = document.querySelector('.history-list');
    if (historyList) {
      historyList.setAttribute('aria-busy', String(conversationSearchLoading));
      const historyScrollTop = historyList.scrollTop;
      historyList.innerHTML = renderHistoryItems();
      historyList.scrollTop = historyScrollTop;
    }
  };

  updateVisibleSearch();

  if (terms.length && currentSession && sb) {
    const ids = savedConversations.map(item => item.id);
    if (ids.length) {
      try {
        const matches = new Set();
        const scores = new Map();
        let matchedMessages = 0;
        const pageSize = 100;
        let offset = 0;
        const patterns = terms.map(term => buildArabicSearchPattern(term));

        while (true) {
          let request = sb.from('messages')
            .select('conversation_id,content')
            .in('conversation_id', ids)
            .order('id', { ascending: true });
          patterns.forEach(pattern => { request = request.ilike('content', pattern); });
          const { data, error } = await request.range(offset, offset + pageSize - 1);

          if (error) throw error;
          if (requestId !== conversationSearchRequest) return;
          (data || []).forEach(row => {
            if (!row.conversation_id) return;
            const matchedTerms = terms.filter(term => findArabicSearchMatch(row.content, term));
            if (matchedTerms.length !== terms.length) return;
            matchedMessages++;
            matches.add(row.conversation_id);
            scores.set(row.conversation_id, (scores.get(row.conversation_id) || 0) + matchedTerms.length * 2);
            if (!conversationSearchExcerpts.has(row.conversation_id)) {
              const excerpt = buildConversationSearchExcerpt(row.content, terms);
              if (excerpt) conversationSearchExcerpts.set(row.conversation_id, excerpt);
            }
          });
          if (!data || data.length < pageSize) break;
          offset += data.length;
        }

        if (requestId !== conversationSearchRequest) return;
        conversationSearchMatchIds = matches;
        conversationSearchScores = scores;
        conversationSearchMessageCount = matchedMessages;
      } catch (error) {
        console.warn('Conversation content search error:', error);
        if (requestId === conversationSearchRequest) conversationSearchError = true;
      }
    }
  }

  if (requestId !== conversationSearchRequest) return;
  conversationSearchLoading = false;
  updateVisibleSearch();
}
/* ==========================================
   11. الملفات والمرفقات
========================================== */

const MIME_BY_EXTENSION = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  docx:
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain'
};

function getFileExtension(name) {
  const parts = String(name || '').split('.');

  if (parts.length < 2) return '';

  return parts.pop().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/* نوع الملف الحقيقي: بعض الأجهزة ترجع type فارغاً */
function getFileMime(file) {
  if (file?.type) return file.type;

  return (
    MIME_BY_EXTENSION[getFileExtension(file?.name)] ||
    'application/octet-stream'
  );
}

function isImageFile(file) {
  return getFileMime(file).startsWith('image/');
}

/* يعمل مع ملف أو مع بيانات مرفق محفوظة */
function isImageAttachment(item) {
  if (item?.type?.startsWith('image/')) return true;

  return /\.(jpg|jpeg|png|webp)$/i.test(
    String(item?.name || '')
  );
}

/* تحويل عمود attachments إلى مصفوفة بأمان (jsonb أو نص JSON) */
function normalizeAttachments(value) {
  let result = value;

  for (let i = 0; i < 2; i++) {
    if (typeof result === 'string') {
      try {
        result = JSON.parse(result);
      } catch {
        return [];
      }
    }
  }

  if (!Array.isArray(result)) return [];

  return result.filter(
    item => item && typeof item === 'object'
  );
}

function createAttachmentPreview(file) {
  if (!isImageFile(file)) return null;
  try {
    return URL.createObjectURL(file);
  } catch (error) {
    console.warn('Preview URL error:', error);
    return null;
  }
}

/* رفع مباشر عبر REST بطلب بسيط (بديل إذا فشل رفع المكتبة) */
async function uploadViaRest(file, path, mime) {
  try {
    const { data } = await sb.auth.getSession();

    const token =
      data?.session?.access_token ||
      currentSession?.access_token ||
      SUPABASE_KEY;

    const response = await fetch(
      `${SUPABASE_URL}/storage/v1/object/${ATTACHMENTS_BUCKET}/${encodeURI(path)}`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          'Content-Type': mime,
          'x-upsert': 'false'
        },
        body: file
      }
    );

    if (response.ok) return null;

    const detail = await response.json().catch(() => ({}));

    return new Error(
      (detail.message || detail.error || 'فشل الرفع') +
      ` (${response.status})`
    );

  } catch (error) {
    return new Error(
      (error.message || 'Failed to fetch') +
      ' [REST]' +
      (navigator.onLine === false ? ' — لا يوجد اتصال بالإنترنت' : '')
    );
  }
}

async function uploadSingleAttachment(file, path, mime) {
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    let error = null;

    try {
      const result = await sb.storage
        .from(ATTACHMENTS_BUCKET)
        .upload(path, file, {
          contentType: mime,
          upsert: false
        });

      error = result.error;
    } catch (thrown) {
      error = thrown;
    }

    if (!error) return null;

    // الرفع نجح سابقاً لكن الرد ضاع
    if (/already exists|duplicate/i.test(error.message || '')) {
      return null;
    }

    // فشل شبكة من المكتبة: نجرّب الرفع المباشر
    if (/fetch|network|load failed/i.test(error.message || '')) {
      const restError = await uploadViaRest(file, path, mime);

      if (!restError) return null;

      if (/already exists|duplicate/i.test(restError.message || '')) {
        return null;
      }

      error = restError;
    }

    lastError = error;

    if (attempt === 0) await sleep(700);
  }

  return lastError;
}

/* رفع الصور والمستندات إلى Supabase Storage وإرجاع بياناتها */
async function uploadAttachments(files, conversationId) {
  const uploaded = [];
  const userId = getCurrentUserId();

  for (const file of files) {
    const mime = getFileMime(file);
    const isImage = mime.startsWith('image/');

    const extension =
      getFileExtension(file.name) ||
      (isImage ? 'jpg' : 'bin');

    const path =
      `${userId}/${conversationId}/${makeUniqueId()}.${extension}`;

    const baseInfo = {
      name: file.name,
      type: mime,
      size: file.size,
      icon: getAttachmentIcon(file)
    };

    let uploadFailure = null;

    try {
      uploadFailure = await uploadSingleAttachment(
        file,
        path,
        mime
      );
    } catch (error) {
      uploadFailure = error;
    }

    if (uploadFailure) {
      console.error('Attachment upload error:', uploadFailure);

      uploaded.push({
        ...baseInfo,
        previewUrl: isImage
          ? (attachmentPreviewUrls.get(file) ||
             createAttachmentPreview(file))
          : null,
        uploadError:
          uploadFailure.message || 'خطأ غير معروف'
      });

      continue;
    }

    uploaded.push({
      ...baseInfo,
      path
    });
  }

  return uploaded;
}

function cacheAttachmentUrl(path, url) {
  if (!path || !url) return;

  messages.forEach(message => {
    if (!Array.isArray(message.attachments)) return;

    message.attachments.forEach(attachment => {
      if (attachment.path === path) attachment.url = url;
    });
  });
}

async function requestSignedAttachmentUrl(path) {
  if (!path || !sb) return null;

  try {
    const { data, error } = await sb.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL);

    if (error) {
      console.error('Signed URL error:', error);
      return null;
    }

    return data?.signedUrl || null;
  } catch (error) {
    console.error('Signed URL exception:', error);
    return null;
  }
}

function getCachedAttachmentUrl(path) {
  if (!path) return null;
  const entry = attachmentUrlCache.get(path);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    attachmentUrlCache.delete(path);
    return null;
  }

  return entry.url || null;
}

function rememberAttachmentUrl(path, url) {
  if (!path || !url) return;
  attachmentUrlCache.set(path, {
    url,
    expiresAt: attachmentUrlGuard.expiresAt(SIGNED_URL_TTL, ATTACHMENT_URL_CACHE_MARGIN)
  });
  // حدّ أعلى بسيط يمنع نمو الكاش بلا حدود في الجلسات الطويلة.
  while (attachmentUrlCache.size > 500) {
    const oldestPath = attachmentUrlCache.keys().next().value;
    attachmentUrlCache.delete(oldestPath);
  }
  cacheAttachmentUrl(path, url);
}

async function createSignedAttachmentUrl(path) {
  if (!path || !sb) return null;

  const cached = getCachedAttachmentUrl(path);
  if (cached) return cached;

  const pending = attachmentUrlInflight.get(path);
  if (pending) return pending;

  const generation = attachmentUrlGuard.generation();
  const request = requestSignedAttachmentUrl(path)
    .then(url => {
      if (!attachmentUrlGuard.isCurrent(generation)) return null;
      if (url) rememberAttachmentUrl(path, url);
      return url;
    })
    .finally(() => {
      if (attachmentUrlInflight.get(path) === request) {
        attachmentUrlInflight.delete(path);
      }
    });

  attachmentUrlInflight.set(path, request);
  return request;
}

/* توليد عدة روابط دفعة واحدة مع كاش مؤقت ومنع الطلبات المكررة */
async function createSignedAttachmentUrls(paths) {
  const generation = attachmentUrlGuard.generation();
  const unique = [...new Set((paths || []).filter(Boolean))];
  const map = {};

  if (!unique.length || !sb) return map;

  const waiting = [];
  const uncached = [];

  unique.forEach(path => {
    const cached = getCachedAttachmentUrl(path);
    if (cached) {
      map[path] = cached;
      return;
    }

    const pending = attachmentUrlInflight.get(path);
    if (pending) {
      waiting.push(
        pending.then(result => {
          if (!attachmentUrlGuard.isCurrent(generation)) return;
          const url = result?.[path] || null;
          if (url) map[path] = url;
        })
      );
      return;
    }

    uncached.push(path);
  });

  const batchSize = 100;
  for (let index = 0; index < uncached.length; index += batchSize) {
    if (!attachmentUrlGuard.isCurrent(generation)) return {};
    const batch = uncached.slice(index, index + batchSize);
    let resolveBatch;
    const batchPromise = new Promise(resolve => { resolveBatch = resolve; });

    batch.forEach(path => attachmentUrlInflight.set(path, batchPromise));

    const batchResult = {};
    try {
      const { data, error } = await sb.storage
        .from(ATTACHMENTS_BUCKET)
        .createSignedUrls(batch, SIGNED_URL_TTL);

      if (error) throw error;

      (data || []).forEach(item => {
        if (item?.path && item.signedUrl && !item.error) {
          batchResult[item.path] = item.signedUrl;
        }
      });
    } catch (error) {
      console.error('Batch signed URLs error:', error);
    }

    if (!attachmentUrlGuard.isCurrent(generation)) {
      resolveBatch({});
      batch.forEach(path => {
        if (attachmentUrlInflight.get(path) === batchPromise) {
          attachmentUrlInflight.delete(path);
        }
      });
      return {};
    }

    // المسارات التي فشلت في الدفعة تحصل على محاولة فردية.
    for (const path of batch) {
      if (!attachmentUrlGuard.isCurrent(generation)) break;
      let url = batchResult[path] || null;
      if (!url) url = await requestSignedAttachmentUrl(path);
      if (!attachmentUrlGuard.isCurrent(generation)) break;
      if (url) {
        batchResult[path] = url;
        rememberAttachmentUrl(path, url);
        map[path] = url;
      }
    }

    if (attachmentUrlGuard.isCurrent(generation)) resolveBatch(batchResult);
    else resolveBatch({});

    batch.forEach(path => {
      if (attachmentUrlInflight.get(path) === batchPromise) {
        attachmentUrlInflight.delete(path);
      }
    });
  }

  if (waiting.length) await Promise.all(waiting);
  return attachmentUrlGuard.isCurrent(generation) ? map : {};
}

/* إعادة المحاولة دون فقدان بيانات المرفق أو المحادثة */
async function refreshAttachmentImage(img) {
  if (!img) return;

  const path = img.dataset.path;
  if (!path) {
    markAttachmentImageBroken(img);
    return;
  }

  if (img.dataset.retried === '1') {
    markAttachmentImageBroken(img);
    return;
  }

  img.dataset.retried = '1';
  // فشل تحميل الصورة يعني أن الرابط المخزن قد يكون منتهياً أو غير قابل للوصول.
  attachmentUrlCache.delete(path);

  const url = await createSignedAttachmentUrl(path);
  if (!url) {
    markAttachmentImageBroken(img);
    return;
  }

  rememberAttachmentUrl(path, url);
  img.src = url;

  const link = img.closest('a');
  if (link) link.href = url;
}

function markAttachmentImageBroken(img) {
  const path = img?.dataset?.path || '';
  const holder = img?.closest('a') || img;
  if (!holder?.parentNode) return;

  const box = document.createElement('div');
  box.className = 'message-attachment-file attachment-recovery';
  box.dataset.path = path;

  const label = document.createElement('span');
  label.textContent = (img.alt || 'صورة مرفقة') + ' — تعذر تحميل المعاينة';

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'attachment-retry-button';
  retry.textContent = 'إعادة المحاولة';
  retry.disabled = !path;
  retry.addEventListener('click', () => retryAttachmentImageFromButton(retry));

  box.append(label, retry);
  holder.replaceWith(box);
}

async function retryAttachmentImageFromButton(button) {
  const box = button?.closest('.attachment-recovery');
  const path = box?.dataset?.path;
  if (!box || !path || button.disabled) return;

  button.disabled = true;
  button.textContent = 'جارٍ إعادة التحميل…';
  attachmentUrlCache.delete(path);

  let url = null;
  // محاولتان قصيرتان تفصل بينهما مهلة، مع إبقاء زر المحاولة عند استمرار الانقطاع.
  for (let attempt = 0; attempt < 2 && !url; attempt++) {
    url = await requestSignedAttachmentUrl(path);
    if (!url && attempt === 0) await sleep(900);
  }

  if (!url) {
    button.disabled = false;
    button.textContent = 'حاول مرة أخرى';
    return;
  }

  rememberAttachmentUrl(path, url);

  const link = document.createElement('a');
  link.className = 'message-attachment-image';
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const image = document.createElement('img');
  image.src = url;
  image.dataset.path = path;
  image.alt = 'صورة مرفقة';
  image.loading = 'lazy';
  image.addEventListener('error', () => refreshAttachmentImage(image));

  link.appendChild(image);
  box.replaceWith(link);
}

/* تحميل الصور التي لا تملك رابطاً بعد الرسم */
async function hydratePendingAttachmentImages() {
  if (!view) return;

  const images = Array.from(
    view.querySelectorAll('img[data-path]')
  ).filter(img => !img.getAttribute('src'));

  if (!images.length) return;

  const map = await createSignedAttachmentUrls(
    images.map(img => img.dataset.path)
  );

  images.forEach(img => {
    const url = map[img.dataset.path];

    if (!url) {
      markAttachmentImageBroken(img);
      return;
    }

    rememberAttachmentUrl(img.dataset.path, url);

    img.src = url;

    const link = img.closest('a');

    if (link) link.href = url;
  });
}

function formatAttachmentSize(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return '';
  if (size < 1024) return size + ' B';
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
  return (size / (1024 * 1024)).toFixed(1) + ' MB';
}

function renderMessageAttachments(attachments) {
  const list = normalizeAttachments(attachments);
  if (!list.length) return '';

  return `
    <div class="message-attachments">
      ${list.map(item => {
        const path = item.path || '';
        const name = item.name || 'ملف مرفق';
        const size = formatAttachmentSize(item.size);
        const extractedText = String(item.extractedText || '').trim();
        const extractedPreview = extractedText.slice(0, 4000);
        const extractionDetails = extractedText
          ? '<details class="attachment-extracted-text"><summary>عرض النص المستخرج</summary><pre>' + escapeHtml(extractedPreview) + (extractedText.length > 4000 ? '\n\n… تم اختصار المعاينة.' : '') + '</pre></details>'
          : '';
        const uploadStatus = item.uploadError
          ? '<small class="attachment-status attachment-status-error">تعذر حفظ الملف في التخزين</small>'
          : path
            ? '<small class="attachment-status attachment-status-success">تم حفظ الملف</small>'
            : '<small class="attachment-status">الرابط غير متاح</small>';
        const downloadAction = path
          ? `<button type="button" class="attachment-download-button" onclick="downloadStoredAttachment(decodeURIComponent('${safeInlineValue(path)}'),decodeURIComponent('${safeInlineValue(name)}'))" aria-label="تنزيل ${escapeHtml(name)}">تنزيل</button>`
          : '';
        const meta = size ? `<small class="attachment-file-size">${escapeHtml(size)}</small>` : '';

        if (isImageAttachment(item) && (item.url || item.previewUrl || path)) {
          const imageUrl = item.url || item.previewUrl || '';
          return `
            <div class="attachment-item attachment-image-item">
              <a class="message-attachment-image"
                href="${escapeHtml(imageUrl || '#')}"
                target="_blank" rel="noopener noreferrer">
                <img
                  ${imageUrl ? `src="${escapeHtml(imageUrl)}"` : ''}
                  data-path="${escapeHtml(path)}"
                  alt="${escapeHtml(name)}"
                  loading="lazy"
                  onerror="refreshAttachmentImage(this)">
              </a>
              <div class="attachment-item-footer">
                <span class="attachment-item-name">${escapeHtml(name)}</span>
                ${meta}
                ${uploadStatus}
                ${downloadAction}
                ${extractionDetails}
              </div>
            </div>
          `;
        }

        const fileCard = item.url
          ? `<a class="message-attachment-file" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"><span class="attachment-file-icon">${escapeHtml(item.icon || '📄')}</span><span class="attachment-file-name-text">${escapeHtml(name)}</span><span class="attachment-file-open" aria-hidden="true">↗</span></a>`
          : `<div class="message-attachment-file attachment-unavailable"><span class="attachment-file-icon">${escapeHtml(item.icon || '📄')}</span><span class="attachment-file-name-text">${escapeHtml(name)}</span><small>الرابط غير جاهز</small></div>`;

        return `
          <div class="attachment-item attachment-document-item">
            ${fileCard}
            <div class="attachment-item-footer">
              ${meta}
              ${uploadStatus}
              ${downloadAction}
              ${extractionDetails}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/* تنزيل آمن للمرفقات الخاصة مع تجديد الرابط عند انتهاء صلاحيته */
async function downloadStoredAttachment(path, fileName) {
  if (!path) {
    showNotice('مسار الملف غير متوفر.');
    return;
  }

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt > 0) attachmentUrlCache.delete(path);
      const url = await createSignedAttachmentUrl(path);
      if (!url) throw new Error('تعذر إنشاء رابط آمن للملف.');

      const response = await fetch(url);
      if (!response.ok) {
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          attachmentUrlCache.delete(path);
          throw new Error('انتهت صلاحية الرابط أو تعذر الوصول إلى الملف.');
        }
        throw new Error('فشل تنزيل الملف (' + response.status + ').');
      }

      const blob = await response.blob();
      if (!blob.size) throw new Error('الملف الذي تم استلامه فارغ.');

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = String(fileName || 'attachment').replace(/[\\/]/g, '_');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
      showNotice('بدأ تنزيل الملف.');
      return;
    } catch (error) {
      lastError = error;
      if (attempt === 0) await sleep(500);
    }
  }

  console.error('Attachment download error:', lastError);
  showNotice(lastError?.message || 'تعذر تنزيل الملف. حاول مرة أخرى.');
}

function getAttachmentIcon(file) {
  const name = String(file?.name || '').toLowerCase();

  if (file?.type?.startsWith('image/') || isImageAttachment(file)) {
    return '🖼️';
  }

  if (name.endsWith('.pdf')) {
    return '📕';
  }

  if (name.endsWith('.docx')) {
    return '📘';
  }

  return '📄';
}

/* نسخ الملف إلى ذاكرة الصفحة فور اختياره.
   ملفات المعرض/الكاميرا على الهاتف قد تصبح غير قابلة للقراءة
   بعد الانتظار، فيفشل الرفع لاحقاً بالخطأ Failed to fetch */
async function toMemoryFile(file) {
  try {
    const buffer = await file.arrayBuffer();

    return new File(
      [buffer],
      file.name,
      {
        type: getFileMime(file),
        lastModified: file.lastModified || Date.now()
      }
    );
  } catch (error) {
    console.warn('Memory copy error:', error);
    return file;
  }
}

async function addSelectedFiles(fileList) {
  if (!requireSignedInForAttachments() || isSending || isPreparingAttachments) return;
  const incoming = Array.from(fileList || []);
  if (!incoming.length) return;

  isPreparingAttachments = true;
  closeAttachmentMenu();
  render();

  let added = 0;
  let skipped = 0;
  const rejectionReasons = [];
  try {
    for (const original of incoming) {
      if (selectedFiles.length >= MAX_FILES) {
        skipped++;
        rejectionReasons.push('يمكنك إرفاق 5 ملفات كحد أقصى. أزل ملفاً لإضافة المزيد.');
        break;
      }

      const allowed = /\.(jpg|jpeg|png|webp|pdf|docx|txt|xlsx|xls)$/i;
      if (!allowed.test(original.name || '')) {
        skipped++;
        rejectionReasons.push('نوع الملف غير مدعوم: ' + (original.name || 'ملف بدون اسم'));
        continue;
      }

      if (!original.size) {
        skipped++;
        rejectionReasons.push('الملف فارغ: ' + original.name);
        continue;
      }

      if (original.size > MAX_FILE_SIZE) {
        skipped++;
        rejectionReasons.push('حجم الملف "' + original.name + '" يتجاوز الحد المسموح (15 ميغابايت).');
        continue;
      }

      const duplicate = selectedFiles.some(item =>
        item.name === original.name && item.size === original.size
      );
      if (duplicate) {
        skipped++;
        continue;
      }

      try {
        const file = await toMemoryFile(original);
        if (isImageFile(file)) {
          const previewUrl = createAttachmentPreview(file);
          if (previewUrl) attachmentPreviewUrls.set(file, previewUrl);
        }
        selectedFiles.push(file);
        added++;
        render();
      } catch (error) {
        skipped++;
        console.error('Attachment preparation failed:', error);
        rejectionReasons.push('تعذّر تجهيز الملف: ' + original.name);
      }
    }
  } finally {
    isPreparingAttachments = false;
    render();
  }

  const notices = [];
  if (added) notices.push('تم تجهيز ' + added + ' مرفق' + (added > 1 ? 'ات' : '') + ' بنجاح.');
  if (rejectionReasons.length) notices.push(...rejectionReasons);
  if (!added && skipped && !rejectionReasons.length) {
    notices.push('هذا الملف مرفق مسبقاً.');
  }
  if (notices.length) showNotice(notices.join(' '));
}
function revokeAttachmentPreview(file) {
  if (!file) return;

  const previewUrl = attachmentPreviewUrls.get(file);
  if (!previewUrl) return;

  try {
    URL.revokeObjectURL(previewUrl);
  } catch (error) {
    console.warn('Preview cleanup error:', error);
  }

  attachmentPreviewUrls.delete(file);
}

function clearSelectedFiles() {
  selectedFiles.forEach(revokeAttachmentPreview);
  selectedFiles = [];

  // السماح باختيار الملف نفسه مرة أخرى على الهاتف.
  if (picker) picker.value = '';
  if (cameraPicker) cameraPicker.value = '';
  if (galleryPicker) galleryPicker.value = '';
}

function removeSelectedFile(index) {
  const numericIndex = Number(index);
  if (!Number.isInteger(numericIndex) || numericIndex < 0 || numericIndex >= selectedFiles.length) {
    return;
  }

  const [file] = selectedFiles.splice(numericIndex, 1);
  revokeAttachmentPreview(file);

  // إعادة رسم المعاينة فقط بعد تحديث القائمة؛ لا حاجة لتحديث الصفحة.
  render();
}


function renderSelectedAttachments() {
  if (!selectedFiles.length && !isPreparingAttachments) return '';
  const totalBytes = selectedFiles.reduce((sum, file) => sum + (file.size || 0), 0);
  const totalLabel = totalBytes >= 1024 * 1024
    ? (totalBytes / (1024 * 1024)).toFixed(1) + ' MB'
    : Math.max(1, Math.round(totalBytes / 1024)) + ' KB';

  return `
    <div class="selected-attachments" aria-live="polite">
      <div class="attachment-summary">
        <strong>المرفقات</strong>
        <span>${selectedFiles.length}/${MAX_FILES} ملفات · ${totalLabel}</span>
      </div>
      ${selectedFiles.map((file, index) => `
        <div class="selected-attachment">
          ${isImageFile(file)
            ? `<img class="selected-attachment-preview" src="${escapeHtml(attachmentPreviewUrls.get(file) || '')}" alt="${escapeHtml(file.name)}">`
            : `<span class="attachment-icon">${getAttachmentIcon(file)}</span>`}
          <div class="attachment-info">
            <span class="attachment-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
            <small>${file.size >= 1024 * 1024 ? (file.size / (1024 * 1024)).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB'}</small>
          </div>
          <div class="selected-attachment-actions"><button type="button" class="attachment-change" data-replace-attachment="${index}" aria-label="تغيير ${escapeHtml(file.name)}" title="تغيير الملف">تغيير</button><button type="button" class="attachment-remove" data-remove-attachment="${index}" aria-label="إزالة ${escapeHtml(file.name)}" title="إزالة المرفق">×</button></div>
        </div>
      `).join('')}
      ${isPreparingAttachments ? '<div class="attachment-preparing"><span class="attachment-spinner" aria-hidden="true"></span> جارٍ تجهيز المرفقات...</div>' : ''}
    </div>
  `;
}


function toggleAttachmentMenu() {
  if (isSending || isPreparingAttachments) return;
  if (!requireSignedInForAttachments()) return;
  const menu = document.getElementById('attachmentMenu');
  if (menu) {
    closeAttachmentMenu();
    return;
  }

  document.getElementById('attachmentMenuHost')?.insertAdjacentHTML(
    'beforeend',
    `
      <div class="attachment-menu" id="attachmentMenu" role="menu" aria-label="إضافة مرفق">
        <button type="button" role="menuitem" onclick="openCamera()">
          <span class="attachment-menu-icon">📷</span>
          <span><strong>الكاميرا</strong><small>التقط صورة الآن</small></span>
        </button>
        <button type="button" role="menuitem" onclick="openGalleryPicker()">
          <span class="attachment-menu-icon">🖼️</span>
          <span><strong>الصور</strong><small>اختر من معرض الهاتف</small></span>
        </button>
        <button type="button" role="menuitem" onclick="openFilePicker()">
          <span class="attachment-menu-icon">📄</span>
          <span><strong>الملفات</strong><small>PDF و Word و Excel وغيرها</small></span>
        </button>
      </div>
    `
  );
  document.querySelector('.composer-add')?.setAttribute('aria-expanded', 'true');
  document.querySelector('#attachmentMenu button')?.focus();
}

function closeAttachmentMenu() {
  document.getElementById('attachmentMenu')?.remove();
  document.querySelector('.composer-add')?.setAttribute('aria-expanded', 'false');
}

function openFilePicker(replaceIndex = null) {
  if (isSending || !requireSignedInForAttachments()) return;
  replacingAttachmentIndex = replaceIndex === null ? null : Number(replaceIndex);
  closeAttachmentMenu();
  picker?.click();
}

function openGalleryPicker() {
  if (isSending || !requireSignedInForAttachments()) return;
  closeAttachmentMenu();
  galleryPicker.click();
}

function openCamera() {
  if (isSending || !requireSignedInForAttachments()) return;
  closeAttachmentMenu();
  cameraPicker.click();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || '');

      resolve(
        result.split(',')[1] || ''
      );
    };

    reader.onerror = () => {
      reject(new Error('تعذرت قراءة الملف.'));
    };

    reader.readAsDataURL(file);
  });
}

async function prepareImageAttachments(files) {
  const result = [];

  const images = files.filter(item =>
    isImageFile(item)
  );

  for (const file of images) {
    result.push({
      name: file.name,
      mimeType: getFileMime(file),
      data: await fileToBase64(file)
    });
  }

  return result;
}

async function extractDocumentText(files, signal) {
  // تمرير جميع المرفقات؛ يتولى الخادم OCR للصور واستخراج المستندات.
  const documents = files;

  if (!documents.length) return { text: '', files: [] };

  const formData = new FormData();

  documents.forEach(file => {
    formData.append('files', file);
  });

  const response = await fetch(
    `${API_URL}/api/files/extract`,
    {
      method: 'POST',
      headers: await getApiAuthHeaders(),
      body: formData,
      signal
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const uploadError = new Error(
      result.error || 'تعذر قراءة الملفات.'
    );
    uploadError.isFileValidationError = [400, 413, 415, 422].includes(response.status);
    throw uploadError;
  }

  const extractedFiles = Array.isArray(result.files)
    ? result.files.map(file => ({
        name: String(file.name || 'ملف'),
        text: String(file.text || '').slice(0, 50000)
      }))
    : [];
  const combinedText = typeof result.text === 'string'
    ? result.text
    : extractedFiles.map(file => `\n\n--- ${file.name} ---\n${file.text}`).join('');
  return { text: combinedText, files: extractedFiles };
}

/* ==========================================
   12. تنسيق Markdown
========================================== */

function renderMarkdown(content) {
  // بعض الإجابات القديمة حُفظت بعلامات أسطر حرفية وكيانات HTML،
  // لذلك نعيدها إلى نص Markdown طبيعي قبل ترميزه وعرضه.
  const normalizedContent = String(content || '')
    .replace(/\\r\\n|\\n|\\r/g, '\n')
    .replace(/&(?:amp;)?#(x[0-9a-f]+|[0-9]+);/gi, (_, code) => {
      const value = code[0].toLowerCase() === 'x'
        ? parseInt(code.slice(1), 16)
        : parseInt(code, 10);
      try { return Number.isFinite(value) ? String.fromCodePoint(value) : _; }
      catch { return _; }
    })
    // تنظيف خصائص HTML من النص الخام قبل escapeHtml، لأنها قد تكون داخل عنوان رابط Markdown.
    .replace(/target\s*=\s*["']?(?:\\)?_blank["']?\s*[\r\n]+\s*rel\s*=\s*["']?noopener\s+noreferrer["']?\s*(?:\\)?(?:>|&gt;)?\s*/gi, '')
    // تنظيف كل خاصية منفردة أيضاً، لأن بعض السجلات القديمة حفظتها خارج صيغة Markdown.
    .replace(/(?:^|\n)[ \t]*target\s*=\s*["']?(?:\\)?_blank["']?[ \t]*/gim, '\n')
    .replace(/(?:^|\n)[ \t]*rel\s*=\s*["']?noopener\s+noreferrer["']?[ \t]*(?:\\)?(?:>|&gt;)?[ \t]*/gim, '\n')
    .replace(/(?:^|\n)[ \t]*(?:\\)?(?:>|&gt;)[ \t]*(?=\n|$)/gim, '\n')
    // إزالة خصائص فتح الروابط التي قد تكون تسربت إلى نص الإجابة القديمة.
    .replace(/(?:^|\n)\s*target\s*=\s*["']?_blank["']?\s*\n\s*rel\s*=\s*["']?noopener\s+noreferrer["']?\s*&?gt;?\s*/gim, '\n')
    .replace(/\\([\\`*_{}\[\]()#+.\->!])/g, '$1');

  // نحمي روابط Markdown قبل أي تحويل للقوائم أو الأسطر، ثم نعيدها كعناصر HTML آمنة في النهاية.
  const markdownLinks = [];
  const contentWithLinkTokens = normalizedContent.replace(
    /(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, label, rawUrl) => {
      try {
        const parsedUrl = new URL(rawUrl);
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') return label;
        const cleanLabel = String(label)
          .replace(/(?:^|\s)target\s*=\s*["']?(?:\\)?_blank["']?/gi, ' ')
          .replace(/(?:^|\s)rel\s*=\s*["']?noopener\s+noreferrer["']?/gi, ' ')
          .replace(/(?:\\)?(?:&gt;|>)/gi, ' ')
          .trim();
        const index = markdownLinks.push({ label: cleanLabel, url: parsedUrl.href }) - 1;
        return '\uE100L' + index + '\uE101';
      } catch {
        return label;
      }
    }
  );

  let text = escapeHtml(contentWithLinkTokens);

  // نحمي كتل الكود والكود المضمّن من بقية التحويلات
  const codeBlocks = [];
  const inlineCodes = [];

  text = text.replace(
    /```([\w-]*)\n?([\s\S]*?)```/g,
    (_, language, code) => {
      const cleanCode = code.replace(/\n$/, '');

      codeBlocks.push(`
      <div class="code-block">

        <div class="code-header">

          <span>
            ${escapeHtml(language || 'code')}
          </span>

          <button type="button" onclick="copyText(decodeURIComponent('${safeInlineValue(unescapeHtml(cleanCode))}'))">
            نسخ الكود
          </button>

        </div>

        <pre><code>${cleanCode}</code></pre>

      </div>
    `);

      return `\uE000B${codeBlocks.length - 1}\uE001`;
    }
  );

  text = text.replace(
    /`([^`]+)`/g,
    (_, code) => {
      inlineCodes.push(
        `<code class="inline-code">${code}</code>`
      );

      return `\uE000I${inlineCodes.length - 1}\uE001`;
    }
  );

  // توحيد المسافات والأسطر الزائدة خارج الكود حتى لا تظهر فراغات غير مقصودة في المحادثة.
  // كتل الكود والكود المضمن محمية مسبقاً برموز مؤقتة، لذلك تبقى مسافاتها كما هي.
  text = text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  text = text.replace(
    /^### (.+)$/gm,
    '<h3>$1</h3>'
  );

  text = text.replace(
    /^## (.+)$/gm,
    '<h2>$1</h2>'
  );

  text = text.replace(
    /^# (.+)$/gm,
    '<h1>$1</h1>'
  );

  text = text.replace(
    /\*\*(.+?)\*\*/g,
    '<strong>$1</strong>'
  );

  text = text.replace(
    /\*(.+?)\*/g,
    '<em>$1</em>'
  );

  text = text.replace(
    /~~(.+?)~~/g,
    '<del>$1</del>'
  );

  text = text.replace(
    /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, alt, url) => '<figure class="answer-image"><img src="' + url + '" alt="' + alt + '" loading="lazy"><figcaption>' + alt + '</figcaption></figure>'
  );
  // جداول Markdown: دعم المحاذاة والأنابيب المهروبة وتوحيد عدد الخلايا.
  text = text.replace(/(^|\n)(\|[^\n]+\|\n\|[ \t:|\-]+\|(?:\n\|[^\n]+\|?)*)/g, (_, prefix, block) => {
    const rows = block.trim().split('\n').filter(Boolean);
    const cells = row => row.trim().replace(/^\||\|$/g, '')
      .replace(/\\\|/g, '\uE002')
      .split('|').map(cell => cell.trim().replace(/\uE002/g, '|'));
    const headers = cells(rows[0]);
    const separators = cells(rows[1]);
    const alignment = headers.map((_,index) => {
      const cell = separators[index] || '';
      return /^:-+:$/.test(cell) ? 'center' : /^-+:$/.test(cell) ? 'end' : /^:-+$/.test(cell) ? 'start' : '';
    });
    if (!headers.length || !separators.length || !separators.every(cell => /^:?-{3,}:?$/.test(cell))) return prefix + block;
    const alignAttr = index => alignment[index] ? ' style="text-align:' + alignment[index] + '"' : '';
    const headerHtml = headers.map((cell,index) => '<th scope="col"' + alignAttr(index) + '>' + cell + '</th>').join('');
    const bodyHtml = rows.slice(2).map(row => {
      const values = cells(row);
      return '<tr>' + headers.map((_,index) => '<td' + alignAttr(index) + '>' + (values[index] || '') + '</td>').join('') + '</tr>';
    }).join('');
    return prefix + '<div class="answer-table-wrap" role="region" tabindex="0" aria-label="جدول قابل للتمرير أفقياً"><table class="answer-table"><thead><tr>' +
      headerHtml + '</tr></thead><tbody>' + bodyHtml + '</tbody></table></div>';
  });
  text = text.replace(/(^|\n)((?:[-*•]\s+.+(?:\n|$))+)/g, (_, prefix, block) =>
    prefix + '<ul>' + block.trim().split('\n').map(line => '<li>' + line.replace(/^[-*•]\s+/, '') + '</li>').join('') + '</ul>'
  );
  text = text.replace(/(^|\n)((?:\d+[.)]\s+.+(?:\n|$))+)/g, (_, prefix, block) =>
    prefix + '<ol>' + block.trim().split('\n').map(line => '<li>' + line.replace(/^\d+[.)]\s+/, '') + '</li>').join('') + '</ol>'
  );
  text = text.replace(/\n/g, '<br>');

  // إعادة الكود المحمي
  text = text.replace(
    /\uE000I(\d+)\uE001/g,
    (_, index) => inlineCodes[Number(index)] || ''
  );

  text = text.replace(
    /\uE000B(\d+)\uE001/g,
    (_, index) => codeBlocks[Number(index)] || ''
  );

  text = text.replace(
    /\uE100L(\d+)\uE101/g,
    (_, index) => {
      const link = markdownLinks[Number(index)];
      if (!link) return '';
      return '<a href="' + escapeHtml(link.url) + '" target="_blank" rel="noopener noreferrer">' +
        escapeHtml(link.label || link.url) + '</a>';
    }
  );

  return text;
}


// أثناء البث: لا نعيد تفسير الفقرة التي ما زال النموذج يكتبها.
// ننسّق فقط الكتل المكتملة، ونُبقي الكتلة الحالية كنص آمن حتى تكتمل.
function renderStreamingMarkdown(content) {
  const value = String(content || '');
  const blocks = value.split(/\n{2,}/);
  if (blocks.length < 2) {
    return '<span class="streaming-markdown-tail">' + escapeHtml(value) + '</span>';
  }
  const completed = blocks.slice(0, -1).join('\n\n');
  const pending = blocks[blocks.length - 1];
  return renderMarkdown(completed) +
    (pending ? '<div class="streaming-markdown-tail">' + escapeHtml(pending) + '</div>' : '');
}

/* تنسيقات أساسية لمعاينات المرفقات */
(function ensureAttachmentStyles() {
  if (document.getElementById('kelma-attachment-styles')) return;
  const style = document.createElement('style');
  style.id = 'kelma-attachment-styles';
  style.textContent = `
    .selected-attachment-preview{width:48px;height:48px;object-fit:cover;border-radius:10px;flex:0 0 48px}
    .message-attachments{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}
    .message-attachment-image{display:block;max-width:min(240px,65vw);border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.12)}
    .message-attachment-image img{display:block;width:100%;max-height:260px;object-fit:cover}
    .message-attachment-file{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid rgba(255,255,255,.12);border-radius:10px;font-size:12px;color:inherit;text-decoration:none}
  `;
  document.head.appendChild(style);
})();

/* تنسيقات تكميلية للأزرار والبطاقات (يمكن نقلها إلى style.css) */
(function ensureUiStyles() {
  if (document.getElementById('kelma-ui-styles')) return;
  const style = document.createElement('style');
  style.id = 'kelma-ui-styles';
  style.textContent = `
    #view .sidebar-item-menu{display:flex;align-items:center;gap:8px}
    #view .item-action{min-width:40px;min-height:40px;display:inline-flex;align-items:center;justify-content:center;padding:0 10px;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);color:#b8c2d6;font-size:16px;cursor:pointer}
    #view .item-action:hover{background:rgba(255,255,255,.1);color:#fff}
    #view .item-action.item-delete{color:#ff9a9a;border-color:rgba(255,100,100,.25);background:rgba(255,80,80,.07)}
    #view .item-action.item-delete:hover{background:rgba(255,80,80,.16)}
    #view .history-card-actions{display:flex;gap:8px}
    #view .history-card-actions button{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#d5dcec;font:inherit;font-size:13px;cursor:pointer}
    #view .history-card-actions button:last-child{color:#ff9a9a;border-color:rgba(255,100,100,.3);background:rgba(255,80,80,.08)}
    #view .sidebar-footer-button{min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:10px 6px;border-radius:14px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);color:#e6ebf5;font:inherit;font-size:13px;cursor:pointer}
    #view .sidebar-footer-button:hover{background:rgba(255,255,255,.09)}
    #view .danger-button{min-height:46px;padding:0 18px;border-radius:14px;border:1px solid rgba(255,100,100,.35);background:rgba(255,80,80,.1);color:#ff9a9a;font:inherit;font-weight:700;cursor:pointer}
    #view .danger-button:hover{background:rgba(255,80,80,.18)}
    #view .settings-card{display:flex;flex-direction:column;gap:14px;margin-bottom:14px;padding:16px 18px;border-radius:18px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.035)}
    #view .settings-card p{margin:6px 0 0;opacity:.75;line-height:1.7}
    #view .settings-card .primary-button,#view .settings-card .danger-button{width:100%}
    #view .settings-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
    #view .settings-version{padding:6px 12px;border-radius:999px;border:1px solid rgba(196,245,49,.3);background:rgba(196,245,49,.08);color:#d7f56a;font-size:12px;white-space:nowrap}
    #view .account-card{align-items:stretch}
    #view .account-avatar{width:60px;height:60px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#d6ff5a,#b6e91f);color:#0b1020;font-size:24px;font-weight:800}
    #view .account-info{display:flex;flex-direction:column;gap:4px}
    #view .account-email{display:block;font-size:16px;word-break:break-all}
    #view .account-meta{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06)}
    #view .account-meta div{display:flex;justify-content:space-between;gap:10px;font-size:14px}
    #view .account-meta span{opacity:.65}
    #view .chat-suggestions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:20px}
    #view .suggestion-chip{padding:10px 16px;border-radius:999px;border:1px solid rgba(196,245,49,.3);background:rgba(196,245,49,.07);color:#d7f56a;font:inherit;font-size:13px;cursor:pointer}
    #view .suggestion-chip:hover{background:rgba(196,245,49,.15)}
    #view #messageInput{max-height:160px;overflow-y:auto}
  `;
  document.head.appendChild(style);
})();

/* ==========================================
   13. عرض الرسائل
========================================== */

function renderSourceCards(sources) {
  if (!Array.isArray(sources) || !sources.length) return '';
  const seen = new Set();
  const safeSources = sources.map(source => {
    const rawUrl = String(source?.uri || source?.url || '').trim();
    let parsed;
    try { parsed = new URL(rawUrl); } catch { return null; }
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
        parsed.username || parsed.password) return null;

    // احتفظ بالرابط الأصلي للفتح، واستخدم نسخة منفصلة للمقارنة فقط.
    const originalUrl = parsed.href;
    const canonical = new URL(originalUrl);
    canonical.hash = '';
    canonical.hostname = canonical.hostname.toLowerCase().replace(/^www\./, '');
    for (const key of [...canonical.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|srsltid$)/i.test(key)) {
        canonical.searchParams.delete(key);
      }
    }
    canonical.searchParams.sort();
    canonical.pathname = canonical.pathname.replace(/\/{2,}/g, '/');
    const canonicalUrl = canonical.href.replace(/\/$/, '');
    if (seen.has(canonicalUrl)) return null;
    seen.add(canonicalUrl);

    const displayHost = canonical.hostname;
    const title = String(source?.title || source?.name || displayHost)
      .replace(/\s+/g, ' ').trim().slice(0, 180);
    const rawDate = String(source?.publishedDate || '').trim();
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const publishedDate = parsedDate && !Number.isNaN(parsedDate.getTime())
      ? new Intl.DateTimeFormat('ar-JO', {
          day: 'numeric', month: 'long', year: 'numeric'
        }).format(parsedDate)
      : '';
    return {
      number: Number.isInteger(source?.number) && source.number > 0 ? source.number : null,
      title: title || displayHost,
      url: originalUrl,
      domain: displayHost,
      publishedDate,
      evidenceLevel: source?.evidenceLevel === 'full_text' ? 'full_text' : 'search_snippet'
    };
  }).filter(Boolean).slice(0, 8);
  if (!safeSources.length) return '';
  return '<section class="answer-sources" aria-label="مصادر الإجابة">' +
    '<div class="answer-sources-heading"><span aria-hidden="true">↗</span><strong>المصادر</strong><small>' + safeSources.length + ' مصادر فريدة</small></div>' +
    '<div class="answer-sources-list">' + safeSources.map((source, index) =>
      '<a class="answer-source-card" href="' + escapeHtml(source.url) + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="answer-source-number">' + (source.number || (index + 1)) + '</span>' +
      '<span class="answer-source-copy"><strong>' + escapeHtml(source.title) + '</strong><small class="answer-source-domain" dir="ltr">' + escapeHtml(source.domain) + '</small>' +
      '<small class="answer-source-evidence ' + (source.evidenceLevel === 'full_text' ? 'evidence-full' : 'evidence-snippet') + '">' + (source.evidenceLevel === 'full_text' ? 'تم استخراج نص الصفحة' : 'مقتطف بحث قصير فقط') + '</small>' +
      (source.publishedDate ? '<small class="answer-source-date">نُشر في ' + escapeHtml(source.publishedDate) + '</small>' : '') +
      '</span>' +
      '<span class="answer-source-open"><span>فتح المصدر</span><b aria-hidden="true">↗</b></span></a>'
    ).join('') + '</div></section>';
}

function getSmartWelcomeCopy() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return { title: 'صباح الإبداع، ما الذي نبدأ به اليوم؟', subtitle: 'صباحك فرصة لفكرة جديدة… اسأل، خطّط، أو اكتشف شيئاً مختلفاً.' };
  }
  if (hour >= 12 && hour < 17) {
    return { title: 'مساء النشاط، كيف أساعدك اليوم؟', subtitle: 'حوّل أفكارك إلى خطوات واضحة، ودعنا ننجز شيئاً مميزاً.' };
  }
  if (hour >= 17 && hour < 22) {
    return { title: 'مساء الأفكار، ما الذي يشغل تفكيرك؟', subtitle: 'أنا هنا لمساعدتك في البحث والتعلّم والتخطيط والإبداع.' };
  }
  return { title: 'مرحباً بك، لنبدأ فكرة جديدة', subtitle: 'حتى في هذا الوقت، يمكن لفكرة صغيرة أن تصنع فرقاً.' };
}

function renderMessages() {
  if (!messages.length && !isSending) {
    if (isTemporaryChat) {
      return `
        <section class="chat-empty-state temporary-chat-welcome" aria-label="معلومات عن الدردشة المؤقتة">
          <div class="temporary-welcome-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>
          </div>
          <span class="temporary-welcome-kicker">وضع مؤقت مفعّل</span>
          <h2>أنت الآن في دردشة مؤقتة</h2>
          <p>تحدث واسأل واستكشف براحتك. هذه المحادثة لن تُضاف إلى سجل محادثاتك المحفوظة.</p>
          <div class="temporary-benefits">
            <div class="temporary-benefit"><span class="temporary-benefit-icon">◷</span><span><strong>خارج سجل المحادثات</strong><small>لن تظهر هذه الدردشة ضمن محادثاتك المحفوظة.</small></span></div>
            <div class="temporary-benefit"><span class="temporary-benefit-icon">✦</span><span><strong>استخدمها بشكل طبيعي</strong><small>اسأل وتابع النقاش واستخدم المساعد كالمعتاد.</small></span></div>
            <div class="temporary-benefit"><span class="temporary-benefit-icon">↔</span><span><strong>تحكّم بالوضع في أي وقت</strong><small>اضغط زر «مؤقتة» مجدداً للعودة إلى الدردشة العادية.</small></span></div>
          </div>
          <div class="temporary-welcome-note">ملاحظة: الدردشة المؤقتة لا تُحفظ في سجل محادثاتك.</div>
        </section>
      `;
    }
    const welcomeCopy = getSmartWelcomeCopy();
    return `
      <div class="chat-empty-state">
        <div class="chat-empty-icon" aria-hidden="true"><img class="kelma-emblem-image sidebar-brand-mark chat-welcome-mark" src="brain.svg" alt=""></div>
        <span class="chat-empty-kicker">مساحة أفكارك تبدأ هنا</span>
        <h2>${escapeHtml(welcomeCopy.title)}</h2>
        <p>${escapeHtml(welcomeCopy.subtitle)}</p>
        <div class="chat-suggestions">
          ${SUGGESTION_PROMPTS.map((item, index) => `
            <button type="button" class="suggestion-chip" onclick="useSuggestion(${index})">
              ${escapeHtml(item.label)}
            </button>
          `).join('')}
        </div>


      </div>
    `;
  }

  return `
    <div class="messages-list" id="messagesList">

      ${messages.map((message, index) => `
        <article class="message-row
          ${message.role === 'user'
            ? 'user-row'
            : 'assistant-row'}" data-message-index="${index}" data-message-id="${escapeHtml(message.id || '')}">

          ${message.role === 'assistant'
            ? '<div class="assistant-mark"><img class="kelma-emblem-image kelma-emblem-message" src="brain.svg" alt="" aria-hidden="true"></div>'
            : ''}

          <div class="message-content-wrap">

            ${message.role === 'user'
              ? renderMessageAttachments(message.attachments)
              : ''}

            <div class="message-content" dir="auto">
              ${renderMarkdown(message.content)}
            </div>
            ${message.role === 'assistant' ? renderSourceCards(message.sources) : ''}

            <div class="message-actions" aria-label="إجراءات الرسالة">
              ${message.role === 'user' && message.content && !isSending ? `<button type="button" class="message-action-icon" title="تعديل الرسالة" aria-label="تعديل الرسالة" onclick="editUserMessage(${index})"><svg viewBox="0 0 24 24"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"></path></svg></button>` : ''}
              ${message.role === 'assistant' && message.content && !message.isError && !message.isCancelled && !isSending ? `<button type="button" class="message-action-icon" title="إعادة توليد الإجابة" aria-label="إعادة توليد الإجابة" onclick="regenerateMessage(${index})"><svg viewBox="0 0 24 24"><path d="M20 7v5h-5"></path><path d="M4 17v-5h5"></path><path d="M5.5 9a7 7 0 0 1 11.8-2L20 12M4 12l2.7 5a7 7 0 0 0 11.8-2"></path></svg></button>` : ''}
              ${message.content && !isSending && currentSession && !isTemporaryChat ? `<button type="button" class="message-action-icon" title="تفريع المحادثة من هنا" aria-label="تفريع المحادثة" onclick="branchConversationFromMessage(${index})"><svg viewBox="0 0 24 24"><path d="M6 4v12a4 4 0 0 0 4 4h8"></path><path d="m14 16 4 4-4 4"></path><path d="M6 8h7a4 4 0 0 0 4-4V2"></path><path d="m13 6 4-4 4 4"></path></svg></button>` : ''}
              ${message.role === 'assistant' && message.content && !isSending ? `<button type="button" class="message-action-icon" title="استخدم جزءاً من الإجابة" aria-label="استخدم جزءاً من الإجابة" onclick="useSelectedAnswerPart(${index})"><svg viewBox="0 0 24 24"><path d="M4 5h16M4 10h10M4 15h16M4 20h10"></path></svg></button>` : ''}
              ${message.role === 'assistant' && Array.isArray(message.metadata?.versions) && message.metadata.versions.length > 1 ? `<span class="answer-version-control"><button type="button" onclick="switchAnswerVersion(${index}, -1)" aria-label="الإجابة السابقة">‹</button><small>${Number(message.metadata.activeVersion ?? message.metadata.versions.length - 1) + 1} / ${message.metadata.versions.length}</small><button type="button" onclick="switchAnswerVersion(${index}, 1)" aria-label="الإجابة التالية">›</button></span>` : ''}


              ${message.content
                ? `<button type="button" class="message-action-icon" aria-label="نسخ الرسالة" title="نسخ" onclick="copyMessage(${index})"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"></path></svg></button>`
                : ''}

              ${message.role === 'assistant' && message.content && !message.isError && !message.isCancelled
                ? `<button type="button" class="message-action-icon" aria-label="الاستماع إلى الإجابة" title="استماع" onclick="readMessageAloud(${index})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"></path><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"></path></svg></button>`
                : ''}

              ${message.role === 'assistant' && (message.isError || message.isCancelled)
                ? `<button type="button" onclick="retryMessage(${index})">إعادة المحاولة</button>`
                : ''}

              ${message.role === 'assistant' && message.content
                ? `
                  <button type="button" class="message-action-icon message-feedback-button" data-message-feedback="positive" aria-label="إجابة مفيدة" title="إجابة مفيدة" aria-pressed="${message.feedback === 'positive' ? 'true' : 'false'}" onclick="setMessageFeedback(${index}, 'positive', this)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8c2 0 3 2 2 4l-1 4h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"></path></svg></button>
                  <button type="button" class="message-action-icon message-feedback-button" data-message-feedback="negative" aria-label="إجابة غير مفيدة" title="إجابة غير مفيدة" aria-pressed="${message.feedback === 'negative' ? 'true' : 'false'}" onclick="setMessageFeedback(${index}, 'negative', this)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Zm0 0 5 8c2 0 3-2 2-4l-1-4h6a2 2 0 0 0 2-2l-2-7a2 2 0 0 0-2-2H7"></path></svg></button>
                  <button type="button" class="message-action-icon" aria-label="مشاركة الإجابة" title="مشاركة" onclick="shareMessage(${index})"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.7 10.6 6.6-4.2M8.7 13.4l6.6 4.2"></path></svg></button>
                  ${message.reportData
                    ? `<button type="button" onclick="downloadAnalysisReport(${index})">تنزيل تقرير Excel</button>`
                    : ''}
                `
                : ''}

            </div>

          </div>

        </article>
      `).join('')}


      ${isSending ? `
        <div class="generation-status">
          <img class="brain-thinking" src="brain.svg" alt="" aria-hidden="true">
          <span class="generation-status-copy">كلمة AI تفكر في سؤالك...</span>
          <button onclick="stopGeneration()">إيقاف</button>
        </div>
      ` : ''}

    </div>
  `;
}

/* ==========================================
   14. إرسال الرسائل
========================================== */


function renderSearchProgressMarkup() {
  const stage = typeof searchProgress?.stage === 'string'
    ? searchProgress.stage
    : 'searching';
  const isFinished = stage === 'complete' || stage === 'failed';
  const label = stage === 'complete'
    ? 'اكتمل البحث'
    : stage === 'failed'
      ? 'تعذر إكمال البحث'
      : 'البحث المباشر';
  return '<section class="search-progress-panel search-progress-compact" id="search-progress-panel" role="status" aria-live="polite" aria-label="' + label + '">' +
    '<span class="search-progress-dot' + (isFinished ? ' is-finished' : '') + '" aria-hidden="true">' +
    (stage === 'complete' ? '✓' : stage === 'failed' ? '!' : '') +
    '</span><span class="search-progress-copy"><strong>' + label + '</strong></span></section>';
}
function updateSearchProgressView() {
  const panel = document.getElementById('search-progress-panel');
  if (!panel) return;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = renderSearchProgressMarkup();
  panel.replaceWith(wrapper.firstElementChild);
}
function stopSearchProgressPolling() {
  if (searchProgressTimer) clearTimeout(searchProgressTimer);
  searchProgressTimer = null;
}

function startSearchProgressPolling(searchId, signal) {
  stopSearchProgressPolling();
  if (!searchId || !signal) return;

  const poll = async () => {
    if (signal.aborted || !isSending || !searchProgress) return;
    try {
      const response = await fetch(
        API_URL + '/api/search/progress/' + encodeURIComponent(searchId),
        { method: 'GET', cache: 'no-store', signal }
      );
      // Ignore an in-flight poll after the search UI has been cleared or
      // the request has moved to its normal-chat fallback.
      if (signal.aborted || !isSending || !searchProgress) return;
      if (response.ok) {
        const payload = await response.json().catch(() => ({}));
        // The POST request may have failed while this poll was awaiting JSON.
        if (signal.aborted || !isSending || !searchProgress) return;
        const progress = payload.progress;
        if (progress && typeof progress.stage === 'string') {
          searchProgress = {
            stage: progress.stage,
            validated: Number.isFinite(progress.validated) ? progress.validated : 0,
            received: Number.isFinite(progress.received) ? progress.received : 0
          };
          updateSearchProgressView();
          if (progress.stage === 'complete' || progress.stage === 'failed') return;
        }
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
      // تعذر قراءة حالة التقدم لا يوقف البحث نفسه.
    }
    if (!signal.aborted && isSending && searchProgress) {
      searchProgressTimer = setTimeout(poll, 1100);
    }
  };

  searchProgressTimer = setTimeout(poll, 500);
}
/* Only query other saved conversations when the user is asking to recall
   personal facts or explicitly refers to earlier chats. Ordinary prompts skip
   the two sequential Supabase reads and go straight to the AI request. */
function shouldLoadCrossConversationMemory(message) {
  const text = String(message || '').trim();
  if (!text) return false;
  return /(?:تذكر|تذكّر|ذكرت\s+لك|قلت\s+لك|أخبرتك|اخبرتك|سبق\s+أن|محادث(?:ة|ات)\s+(?:سابقة|سابقتنا|سابقة)|محادثاتنا|ما\s+(?:الذي|اللي)\s+قلت|ما\s+كان\s+(?:اسمي|مشروعي|هدفي|عملي)|(?:اسمي|سيارتي|مشروعي|مدينتي|بلدي|شركتي|متجري|ميزانيتي|خطتي|هدفي|وظيفتي)|my\s+(?:name|car|project|city|company|goal|budget)|what\s+did\s+i\s+tell\s+you|do\s+you\s+remember|previous\s+conversation)/i.test(text);
}

/* Load a small, relevance-filtered set of facts from the user's other saved chats.
   Supabase RLS keeps this query scoped to the signed-in account. */
async function loadCrossConversationMemory(currentMessage) {
  if (!currentSession || !sb) return [];
  try {
    const userId = getCurrentUserId();
    if (!userId) return [];

    // اقرأ قائمة المحادثات مباشرة من قاعدة البيانات حتى لا تعتمد الذاكرة
    // على قائمة جانبية قديمة أو لم تكتمل بعد.
    const { data: conversations, error: conversationsError } = await sb
      .from('conversations')
      .select('id')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(500);
    if (conversationsError) throw conversationsError;

    const conversationIds = (conversations || [])
      .map(item => item?.id)
      .filter(id => id && id !== currentConversationId);
    if (!conversationIds.length) return [];

    const { data, error } = await sb.from('messages')
      .select('conversation_id,role,content,created_at')
      .in('conversation_id', conversationIds)
      .in('role', ['user', 'assistant'])
      .order('created_at', { ascending: false }).limit(1000);
    if (error) throw error;

    const groups = new Map();
    for (const row of (data || []).slice().reverse()) {
      if (!row?.conversation_id || !['user', 'assistant'].includes(row.role)) continue;
      if (!groups.has(row.conversation_id)) groups.set(row.conversation_id, []);
      groups.get(row.conversation_id).push(row);
    }

    const pairs = [];
    for (const rows of groups.values()) {
      for (let i = 0; i + 1 < rows.length; i++) {
        const user = rows[i], assistant = rows[i + 1];
        if (user.role !== 'user' || assistant.role !== 'assistant') continue;
        const question = String(user.content || '').trim();
        const answer = String(assistant.content || '').trim();
        if (!question || !answer) continue;
        if (!/(?:اسمي|سيارتي|مشروعي|مشروع|النسر|رقم\\s+المشروع|عملي|وظيفتي|دراستي|مدينتي|بلدي|شركتي|متجري|أفضل|افضل|أحب|هدفي|خطتي|ميزانيتي|لوني|تذكر|تذكّر|احفظ|احتفظ|my name|my car|my project|remember)/i.test(question)) continue;
        pairs.push({ createdAt: String(user.created_at || ''), question: question.slice(0, 700), answer: answer.slice(0, 900) });
      }
    }

    const normalizeMemoryTokens = value => String(value || '').toLowerCase()
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
      .replace(/[ًٌٍَُِّْـ]/g, '')
      .split(/[^\p{L}\p{N}]+/u)
      .map(word => word.replace(/^[وف]/, '').replace(/^ال(?=.{3,})/, ''))
      .filter(word => word.length > 1);
    const queryText = String(currentMessage || '').toLowerCase()
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي');
    const queryWords = [...new Set(normalizeMemoryTokens(queryText))];
    const asksAboutCar = /(?:سيار|السيارة|سياره|لونها|لون السيارة|الصقر)/i.test(queryText);
    const asksAboutProject = /(?:مشروع|المشروع|مشروعي|النسر|رقم\\s*المشروع)/i.test(queryText);
    const asksAboutIdentity = /(?:اسمي|عمري|عملي|وظيفتي|دراستي)/i.test(queryText);

    const ranked = pairs.map(pair => {
      const combined = pair.question + ' ' + pair.answer;
      const memoryTokens = new Set(normalizeMemoryTokens(combined));
      const matches = queryWords.reduce((count, word) => count + (memoryTokens.has(word) ? 1 : 0), 0);
      const carFact = /(?:سيارتي|سيارتك|السيارة|سيارة)/i.test(combined);
      const projectFact = /(?:مشروعي|مشروعك|المشروع|مشروع|النسر|رقم\\s*731)/i.test(combined);
      const identityFact = /(?:اسمي|اسمه|عمري|وظيفتي|عملي)/i.test(combined);
      const intentBonus = (asksAboutCar && carFact ? 8 : 0) +
        (asksAboutProject && projectFact ? 12 : 0) +
        (asksAboutIdentity && identityFact ? 6 : 0);
      return { ...pair, relevance: matches * 2 + intentBonus };
    }).sort((a, b) => b.relevance - a.relevance || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    return ranked.flatMap(pair => [
      { role: 'user', text: 'معلومة محفوظة من محادثة سابقة: ' + pair.question },
      { role: 'model', text: pair.answer }
    ]);
  } catch (error) {
    console.warn('Cross-conversation memory retrieval skipped:', error?.message || error);
    return [];
  }
}

async function sendPrompt(customPrompt) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showNotice('لا يوجد اتصال بالإنترنت حالياً. أعد الاتصال ثم أرسل رسالتك.');
    return;
  }
  if (isPreparingAttachments) {
    showNotice('انتظر حتى يكتمل تجهيز المرفقات.');
    return;
  }
  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي.');
    return;
  }

  const input = document.getElementById('messageInput');

  const promptText =
    typeof customPrompt === 'string'
      ? customPrompt.trim()
      : (input?.value || '').trim();

  const files = [...selectedFiles];

  if (files.length && !requireSignedInForAttachments()) {
    clearSelectedFiles();
    return;
  }

  // إعادة قراءة الحصة عند كل إرسال حتى يتجدد الحد تلقائياً في اليوم التالي.
  if (!currentSession) guestMessages = readGuestDailyUsage();

  if (!promptText && !files.length) {
    showNotice('اكتب رسالة أو أرفق ملفاً أولاً.');
    return;
  }

  if (
    !currentSession &&
    guestMessages >= GUEST_MESSAGE_LIMIT
  ) {
    showNotice(
      'وصلت إلى حد رسائل الزائر. سجّل الدخول للمتابعة.'
    );

    go('login');
    return;
  }

  const messageText = promptText ||
    DEFAULT_ATTACHMENT_PROMPT;
  webSearchEnabled = !files.length && shouldUseAutomaticSearch(messageText);
  const isOpenRouterDiagnostic = messageText.trim() === 'اختبار اتصال OpenRouter';
  const enhancedMessageText = isOpenRouterDiagnostic ? messageText.trim() : buildAssistantPrompt(messageText, !isTemporaryChat);

  const standaloneGreeting = isStandaloneGreeting(messageText);
  let previousHistory = standaloneGreeting
    ? []
    : [...conversationHistory];

  const userMessage = {
    role: 'user',
    // لا تعرض النص الافتراضي أسفل الصورة إذا أرسل المستخدم مرفقاً فقط.
    content: promptText,
    // الاحتفاظ بملفات الرسالة في الذاكرة لإتاحة إعادة المحاولة دون إعادة إرفاقها.
    retryFiles: [...files],

    attachments: files.map(file => ({
      name: file.name,
      type: getFileMime(file),
      size: file.size,
      icon: getAttachmentIcon(file),
      previewUrl: isImageFile(file)
        ? (attachmentPreviewUrls.get(file) || createAttachmentPreview(file))
        : null
    }))
  };

  messages.push(userMessage);

  selectedFiles = [];

  // تفريغ حقل الكتابة بعد قبول الإرسال
  if (typeof customPrompt !== 'string') {
    clearComposer();
  }

  isSending = true;
  const searchId = webSearchEnabled ? makeUniqueId() : null;
  searchProgress = webSearchEnabled ? { stage: 'searching', validated: 0 } : null;

  const controller = new AbortController();
  let requestTimedOut = false;
  const requestTimeout = setTimeout(() => {
    requestTimedOut = true;
    controller.abort();
  }, CHAT_REQUEST_TIMEOUT_MS);

  requestController = controller;
  let streamingMessage = null;
  // Bind this request to the conversation that initiated it.
  let requestConversationId = currentConversationId;
  const requestConversationVersion = openConversationRequest;

  render();
  if (searchId) startSearchProgressPolling(searchId, controller.signal);

/* ==========================================
   كلمة AI — APP.JS
   النسخة المحسّنة والمنظمة
========================================== */

'use strict';

/* ==========================================
   1. العناصر الأساسية والخدمات
========================================== */

const view = document.getElementById('view');
const picker = document.getElementById('filePicker');

const SUPABASE_URL =
  'https://dpnodnnlxbjjxqmgjwuq.supabase.co';

const SUPABASE_KEY =
  'sb_publishable_xn8oQxMTBv-KaYA61MlNYg_DfivBfrw';

const API_URL = 'https://kelma-ai-test.onrender.com';

async function getApiAuthHeaders(extraHeaders = {}) {
  const headers = { ...extraHeaders };
  const nowSeconds = Math.floor(Date.now() / 1000);
  const cachedToken = currentSession?.access_token;
  const cachedExpiry = Number(currentSession?.expires_at || 0);

  // Reuse the in-memory token while it is safely valid. The auth listener
  // updates currentSession when Supabase renews the session.
  if (cachedToken && cachedExpiry > nowSeconds + 60) {
    headers.Authorization = 'Bearer ' + cachedToken;
    return headers;
  }

  if (!sb) {
    if (currentSession) throw new Error('تعذر تأكيد جلسة حسابك. أعد تسجيل الدخول قبل المتابعة.');
    return headers;
  }

  // A confirmed guest does not need a Supabase session lookup for each chat.
  if (authInitializationComplete && !currentSession) return headers;

  try {
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    const refreshedSession = data?.session || null;
    if (refreshedSession) currentSession = refreshedSession;
    const token = refreshedSession?.access_token || currentSession?.access_token;
    if (token) {
      headers.Authorization = 'Bearer ' + token;
    } else if (currentSession) {
      throw new Error('انتهت جلسة حسابك. سجّل الدخول مجدداً قبل إرسال الطلب.');
    }
  } catch (error) {
    if (currentSession) {
      throw new Error('تعذر التحقق من جلسة حسابك حالياً. لم يُرسل الطلب كضيف؛ تحقق من الاتصال ثم أعد المحاولة.');
    }
    console.warn('تعذر إرفاق رمز جلسة المستخدم:', error);
  }
  return headers;
}

async function refreshDeveloperAccess(options = {}) {
  const renderWhenDone = options.renderWhenDone !== false;
  const checkedUserId = currentSession?.user?.id || null;
  isDeveloperAdmin = false;
  if (!checkedUserId || !sb) return false;
  try {
    const headers = await getApiAuthHeaders();
    const response = await fetch(API_URL + '/api/developer/status', {
      method: 'GET', headers, cache: 'no-store'
    });
    if (!response.ok) return false;
    const result = await response.json();
    isDeveloperAdmin = result?.authorized === true &&
      currentSession?.user?.id === checkedUserId;
    return isDeveloperAdmin;
  } catch (error) {
    console.warn('Developer access check failed:', error);
    return false;
  } finally {
    if (renderWhenDone && currentSession?.user?.id === checkedUserId) render();
  }
}

async function loadDeveloperDiagnostics() {
  if (!isDeveloperAdmin || developerDiagnosticsLoading) return;
  developerDiagnosticsLoading = true;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken || '' });
    const response = await fetch(API_URL + '/api/developer/diagnostics', {
      method: 'GET', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر جلب بيانات التشخيص.');
    developerDiagnostics = { ok: true, data: result };
  } catch (error) {
    developerDiagnostics = { ok: false, error: error.message || 'تعذر الاتصال بالخادم.' };
  } finally {
    developerDiagnosticsLoading = false;
    render();
  }
}

async function runDeveloperGroqTest() {
  if (developerGroqTestLoading || !isDeveloperAdmin || !developerPanelToken) return;
  developerGroqTestLoading = true;
  developerGroqTestResult = null;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/test-groq', {
      method: 'POST', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      developerGroqTestResult = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر اختبار اتصال Groq.');
    developerGroqTestResult = {
      success: true, provider: result.provider, model: result.model,
      responseTimeMs: result.responseTimeMs, testedAt: result.testedAt
    };
    await loadDeveloperDiagnostics();
    return;
  } catch (error) {
    developerGroqTestResult = { success: false, error: error.message || 'تعذر إجراء اختبار Groq.' };
  } finally {
    developerGroqTestLoading = false;
    if (page === 'developer') render();
  }
}


async function runDeveloperGroqFallbackTest() {
  if (developerGroqFallbackTestLoading || !isDeveloperAdmin || !developerPanelToken) return;
  developerGroqFallbackTestLoading = true;
  developerGroqFallbackTestResult = null;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/test-groq-fallback', {
      method: 'POST', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      developerGroqFallbackTestResult = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'فشل اختبار مسار Groq الاحتياطي.');
    developerGroqFallbackTestResult = {
      success: true, model: result.model, responseTimeMs: result.responseTimeMs,
      testedAt: result.testedAt, note: result.note, fallbackChain: result.fallbackChain
    };
    await loadDeveloperDiagnostics();
  } catch (error) {
    developerGroqFallbackTestResult = { success: false, error: error.message || 'تعذر اختبار المسار الاحتياطي.' };
  } finally {
    developerGroqFallbackTestLoading = false;
    if (page === 'developer') render();
  }
}

async function runDeveloperAiTest() {
  if (developerAiTestLoading || !isDeveloperAdmin || !developerPanelToken) return;
  developerAiTestLoading = true;
  developerAiTestResult = null;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/test-ai', {
      method: 'POST', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      developerAiTestResult = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر اختبار مزود الذكاء الاصطناعي.');
    developerAiTestResult = { success: true, responseTimeMs: result.responseTimeMs, testedAt: result.testedAt };
    await loadDeveloperDiagnostics();
    return;
  } catch (error) {
    developerAiTestResult = { success: false, error: error.message || 'تعذر إجراء الاختبار.' };
  } finally {
    developerAiTestLoading = false;
    render();
  }
}

const GUEST_MESSAGE_LIMIT = 10;
const GUEST_USAGE_KEY = 'kelma_guest_daily_usage';
const GUEST_INVITE_SHOWN_KEY = 'kelma_guest_signup_invite_date';
const GUEST_PENDING_IMPORT_KEY = 'kelma_guest_pending_conversation';
const GUEST_ATTACHMENT_LOGIN_KEY = 'kelma_guest_attachment_login';
const MAX_FILES = 5;
const MAX_FILE_SIZE = 15 * 1024 * 1024;

const ATTACHMENTS_BUCKET = 'kelma-attachments';
const SIGNED_URL_TTL = 60 * 60; // ساعة واحدة
// روابط مؤقتة داخل الذاكرة فقط، وتنتهي صلاحيتها قبل الرابط الفعلي بدقيقة.
const attachmentUrlCache = new Map();
const attachmentUrlInflight = new Map();
// لا نوقف تشغيل الواجهة إذا تعذر تحميل ملف الحماية المساعد للمرفقات.
const attachmentUrlGuard = window.KelmaAttachmentUrlGuard?.create?.() || (() => {
  console.warn('Attachment URL guard unavailable; using the built-in safe fallback.');
  let generation = 0;
  return {
    generation: () => generation,
    advance: () => ++generation,
    isCurrent: token => token === generation,
    expiresAt: (ttlSeconds, marginMs = 0) => {
      const ttlMs = Number(ttlSeconds) * 1000;
      const safeMargin = Math.max(0, Number(marginMs) || 0);
      if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
        throw new TypeError('Attachment URL TTL must be a positive number.');
      }
      return Date.now() + Math.max(1000, ttlMs - safeMargin);
    }
  };
})();
const ATTACHMENT_URL_CACHE_MARGIN = 60 * 1000;

function clearAttachmentUrlCaches() {
  attachmentUrlGuard.advance();
  attachmentUrlCache.clear();
  attachmentUrlInflight.clear();

  messages.forEach(message => {
    if (!Array.isArray(message.attachments)) return;
    message.attachments.forEach(attachment => {
      if (attachment) attachment.url = null;
    });
  });

  libraryItems.forEach(item => {
    if (item) item.url = null;
  });
}

const APP_VERSION = '2.0.4';
const CHAT_REQUEST_TIMEOUT_MS = 120000;

const DEFAULT_ATTACHMENT_PROMPT =
  'يرجى مراجعة الملفات المرفقة والإجابة عنها.';

/* مجموعات اقتراحات متنوعة للشاشة الرئيسية.
   تُختار مجموعة واحدة عند تحميل التطبيق حتى تبقى الأزرار متطابقة
   مع useSuggestion ولا تتغير أثناء إعادة رسم الواجهة. */
const SUGGESTION_PROMPT_SETS = [
  [
    { label: 'اشرح لي ببساطة', prompt: 'اشرح لي ببساطة: ' },
    { label: 'لخّص نصاً', prompt: 'لخّص لي النص التالي:\n' },
    { label: 'اكتب رسالة رسمية', prompt: 'ساعدني في كتابة رسالة رسمية عن: ' },
    { label: 'أفكار ومقترحات', prompt: 'اقترح عليّ أفكاراً حول: ' }
  ],
  [
    { label: 'خطّط لي أسبوعي', prompt: 'ساعدني في وضع خطة أسبوعية لـ: ' },
    { label: 'قارن بين خيارين', prompt: 'قارن بين الخيارين التاليين ووضّح الأفضل: ' },
    { label: 'حسّن كتابتي', prompt: 'حسّن النص التالي واجعله أوضح وأكثر احترافية:\n' },
    { label: 'تعلّم مهارة جديدة', prompt: 'ضع لي خطة عملية لتعلّم: ' }
  ],
  [
    { label: 'حلّل فكرة', prompt: 'حلّل الفكرة التالية واذكر نقاط القوة والتحديات: ' },
    { label: 'اكتب محتوى إبداعياً', prompt: 'اكتب محتوى إبداعياً حول: ' },
    { label: 'رتّب مهامي', prompt: 'ساعدني في ترتيب هذه المهام حسب الأولوية: ' },
    { label: 'بسّط موضوعاً معقداً', prompt: 'بسّط الموضوع التالي مع أمثلة واضحة: ' }
  ],
  [
    { label: 'اقترح حلولاً', prompt: 'اقترح حلولاً عملية للمشكلة التالية: ' },
    { label: 'جهّز عرضاً تقديمياً', prompt: 'ساعدني في إعداد مخطط عرض تقديمي عن: ' },
    { label: 'اكتب بريداً احترافياً', prompt: 'اكتب بريداً إلكترونياً احترافياً بخصوص: ' },
    { label: 'استخرج أهم النقاط', prompt: 'استخرج أهم النقاط والنتائج من النص التالي:\n' }
  ],
  [
    { label: 'ابدأ مشروعاً', prompt: 'ساعدني في تحويل هذه الفكرة إلى خطة مشروع: ' },
    { label: 'تدرّب على مقابلة', prompt: 'تدرّب معي على مقابلة حول وظيفة: ' },
    { label: 'اصنع جدولاً منظماً', prompt: 'أنشئ جدولاً منظماً للمعلومات التالية: ' },
    { label: 'اكتشف أفكاراً جديدة', prompt: 'اقترح أفكاراً جديدة وغير تقليدية حول: ' }
  ],
  [
    { label: 'افهم الأرقام', prompt: 'حلّل هذه الأرقام واشرح ما تعنيه: ' },
    { label: 'اكتب وصفاً جذاباً', prompt: 'اكتب وصفاً جذاباً ومقنعاً لـ: ' },
    { label: 'حوّلها إلى خطوات', prompt: 'حوّل الموضوع التالي إلى خطوات تنفيذية واضحة: ' },
    { label: 'راجع خطتي', prompt: 'راجع الخطة التالية وحدد ما يمكن تحسينه: ' }
  ]
];
let SUGGESTION_PROMPTS = SUGGESTION_PROMPT_SETS[
  Math.floor(Math.random() * SUGGESTION_PROMPT_SETS.length)
];

/* اختيار الاقتراحات اعتماداً على عناوين أحدث المحادثات المحفوظة فقط.
   لا تُرسل العناوين إلى أي خدمة ولا نقرأ محتوى الرسائل لهذا الغرض. */
function refreshContextualSuggestions() {
  const recentTitles = (Array.isArray(savedConversations) ? savedConversations : [])
    .slice(0, 12)
    .map(item => String(item?.title || '').toLowerCase())
    .join(' ');

  if (!recentTitles.trim()) return;

  const topicRules = [
    { index: 0, words: ['تعلم','شرح','دراسة','درس','لغة','كتاب','بحث','معلومة','تعليم','شرح'] },
    { index: 1, words: ['خطة','تنظيم','جدول','مهام','وقت','أسبوع','إدارة','ترتيب','تخطيط'] },
    { index: 2, words: ['فكرة','إبداع','تصميم','محتوى','اسم','شعار','اقتراح','ابتكار'] },
    { index: 3, words: ['رسالة','بريد','كتابة','صياغة','سيرة','تسويق','منشور','وصف'] },
    { index: 4, words: ['مشروع','عمل','وظيفة','مقابلة','شركة','تجارة','متجر','موقع','تطبيق','مبيعات'] },
    { index: 5, words: ['تحليل','أرقام','بيانات','إحصاء','مقارنة','تكلفة','سعر','ميزانية','حساب'] }
  ];

  const scores = topicRules.map(rule => ({
    index: rule.index,
    score: rule.words.reduce((total, word) => total + (recentTitles.includes(word) ? 1 : 0), 0)
  })).sort((a, b) => b.score - a.score);

  if (scores[0]?.score > 0) {
    SUGGESTION_PROMPTS = SUGGESTION_PROMPT_SETS[scores[0].index];
  }
}

/* ==========================================
   2. الاتصال بقاعدة البيانات
========================================== */

let sb = null;

try {
  sb = window.supabase
    ? window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      )
    : null;
} catch (error) {
  console.error('Supabase init error:', error);
  sb = null;
}

/* ==========================================
   3. الحالة العامة
========================================== */

let currentSession = null;
let isDeveloperAdmin = false;
let developerDiagnostics = null;
let developerDiagnosticsLoading = false;
let developerPanelToken = null;
let developerUnlockLoading = false;
let developerUnlockError = '';
let developerAiTestLoading = false;
let developerAiTestResult = null;
let developerGroqTestLoading = false;
let developerGroqTestResult = null;
let developerGroqFallbackTestLoading = false;
let developerGroqFallbackTestResult = null;

let page = 'chat';
let pageHistory = [];
let settingsSection = 'main';
let sidebarAppearanceReturn = null;
const LAST_PAGE_KEY = 'kelma_last_page';
const LAST_CONVERSATION_KEY = 'kelma_last_conversation';

let messages = [];
let conversationHistory = [];
let savedConversations = [];

let currentConversationId = null;
let isTemporaryChat = false;

let isSending = false;
let requestController = null;
let searchProgress = null;
let searchProgressTimer = null;

let selectedFiles = [];
let replacingAttachmentIndex = null;
let isPreparingAttachments = false;
const attachmentPreviewUrls = new WeakMap();

let sidebarOpen = false;
let conversationSearch = '';
let sidebarSearchOpen = false;
let sidebarShowAll = false;
let conversationSearchMatchIds = null;
let conversationSearchExcerpts = new Map();
let conversationSearchScores = new Map();
let conversationSearchLoading = false;
let conversationSearchMessageCount = 0;
let conversationSearchError = false;
let conversationSearchRequest = 0;
let conversationSearchDebounceTimer = null;
let conversationSearchComposing = false;
let pendingConversationSearchJump = null;
let activeConversationSearch = null;
let openConversationRequest = 0;
// v2 stores document page offsets; v1 stored section-local offsets.
const CHAT_SCROLL_POSITIONS_KEY = 'kelma_chat_scroll_positions_v2';
let chatScrollPositions = (() => {
  try {
    const saved = JSON.parse(safeGetSessionItem(CHAT_SCROLL_POSITIONS_KEY) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
})();
let pendingConversationScrollRestore = null;
let savedConversationsRequest = 0;
let libraryItems = [];
let libraryItemsRequest = 0;
let libraryItemsLoading = false;
let libraryFilter = 'all';
let librarySearch = '';
let chatMenuOpen = false;

// مسودة الرسالة: تبقى محفوظة عند إعادة رسم الواجهة
const COMPOSER_DRAFT_KEY = 'kelma_composer_draft_v1';
let composerDraft = safeGetSessionItem(COMPOSER_DRAFT_KEY) || '';

let authListenerRegistered = false;
let authInitializationComplete = false;
// Ignore auth events emitted during the initial getSession() bootstrap.
// The initial session is rendered once by initAuth() below.

/* الذاكرة المحلية الاختيارية */
let webSearchEnabled = false; // يُحدَّد تلقائياً لكل رسالة حسب حاجتها إلى معلومات حديثة.
let voiceRepliesEnabled = safeGetItem('kelma_voice_replies') === 'true';
const KELMA_MEMORY_KEY = 'kelma_smart_memory';
const KELMA_MEMORY_CONSENT_KEY = 'kelma_smart_memory_consent';
function shouldUseAutomaticSearch(message) {
  const value = String(message || '').toLowerCase();
  // Weather is served by the dedicated live weather endpoint, not the generic web-search pipeline.
  if (/(?:الطقس|الجو|درجة\s*الحرارة|درجات\s*الحرارة|weather|forecast|temperature|rain(?:ing)?|snow(?:ing)?|wind|humidity)/i.test(value)) return false;
  return /(ابحث|بحث|مصادر|مراجع|روابط|تحقق من|تأكد من|آخر\s+الأخبار|آخر\s+أخبار|اخر\s+الاخبار|اخر\s+اخبار|اخبار|أخبار|أحدث|حالياً|اليوم|هذا الأسبوع|هذا الشهر|سعر اليوم|الطقس|نتائج اليوم|تطورات|مستجدات|قارن بين|وفقاً للدراسات|الثقاف|ثقافات|تاريخ|دلالات|ألوان.{0,30}(الورود|الورد)|معاني.{0,30}(ألوان|الورود|الورد)|قانون|طب|دواء|علمي|إحصائ|انتخابات|مباراة|ترتيب|إصدار|نسخة جديدة)/i.test(value) ||
    /\b(latest|today|current|recent|sources|references|research|studies|compare|cultural meaning|history of|price today|weather|news)\b/i.test(value);
}

// Treat a greeting-only message as a fresh conversational turn: keep the
// visible transcript, but do not feed an unrelated previous topic to the model.
function isStandaloneGreeting(message) {
  const value = String(message || '').trim()
    .replace(/[،,.!?؟؛:…]+$/g, '')
    .replace(/\s+/g, ' ');
  return /^(?:مرحبا|مرحباً|مرحبًا|اهلا|أهلا|أهلًا|هلا|السلام عليكم(?: ورحمة الله وبركاته)?|صباح الخير|مساء الخير|هاي|هالو|hello|hi|hey|good morning|good evening)$/i.test(value);
}
function buildAssistantPrompt(message, includePersonalMemory = true) {
  const consent = includePersonalMemory && safeGetItem(KELMA_MEMORY_CONSENT_KEY) === 'true';
  const memory = consent ? (safeGetItem(KELMA_MEMORY_KEY) || '').trim().slice(0, 3000) : '';
  return [
    'أجب كمساعد ذكي عام، واختر تلقائياً أسلوب الشرح المناسب لطبيعة السؤال.',
    'نسّق الإجابات الموضوعية بعنوان واضح ومقدمة قصيرة وعناوين فرعية. استخدم القوائم المرقمة للتصنيفات والخطوات، والجداول للمقارنات المفيدة، وفقرات قصيرة سهلة القراءة على الهاتف.',
    'إذا كان السؤال عن مجموعة عناصر مثل ألوان أو أنواع، فغطِّ العناصر الرئيسية ولا تختصر الإجابة إلى عنصر واحد. وضّح اختلاف المعاني باختلاف الثقافة والسياق عند الحاجة.',
    'لا تنشئ مصادر أو روابط أو صوراً غير موجودة، ولا تدّعِ أنك بحثت أو تحققت إذا لم يحدث ذلك.',
    memory ? 'ملاحظات اختار المستخدم حفظها طوعاً:\n' + memory : '',
    'طلب المستخدم:\n' + message
  ].filter(Boolean).join('\n\n');
}
function saveSmartMemory() {
  const consent = document.getElementById('kelmaMemoryConsent')?.checked === true;
  const note = (document.getElementById('kelmaMemoryText')?.value || '').trim();
  if (!consent) {
    safeSetItem(KELMA_MEMORY_CONSENT_KEY, 'false');
    safeSetItem(KELMA_MEMORY_KEY, '');
    showNotice('تم إيقاف الذاكرة ومسح الملاحظات المحلية.');
  } else {
    safeSetItem(KELMA_MEMORY_CONSENT_KEY, 'true');
    safeSetItem(KELMA_MEMORY_KEY, note.slice(0, 3000));
    showNotice('تم حفظ الملاحظات محلياً على هذا الجهاز.');
  }
  render();
}
function clearSmartMemory() {
  safeSetItem(KELMA_MEMORY_KEY, '');
  safeSetItem(KELMA_MEMORY_CONSENT_KEY, 'false');
  showNotice('تم مسح الذاكرة وإيقافها.');
  render();
}
function toggleVoiceReplies() {
  voiceRepliesEnabled = !voiceRepliesEnabled;
  safeSetItem('kelma_voice_replies', String(voiceRepliesEnabled));
  if (!voiceRepliesEnabled) stopVoiceChat();
  render();
  showNotice(voiceRepliesEnabled ? 'تم تفعيل قراءة الردود صوتياً.' : 'تم إيقاف قراءة الردود صوتياً.');
}
function getArabicSpeechVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices?.() || [];
  return voices.find(voice => /^ar-JO$/i.test(voice.lang)) ||
    voices.find(voice => /^ar(-|$)/i.test(voice.lang)) || null;
}

function speakTextAloud(text, maxLength = 12000, forceRestart = false) {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    showNotice('قراءة النص صوتياً غير مدعومة في هذا المتصفح.');
    return false;
  }
  const cleanText = String(text || '').trim().slice(0, maxLength);
  if (!cleanText) return false;
  try {
    const synth = window.speechSynthesis;
    if (!forceRestart && (synth.speaking || synth.pending)) {
      synth.cancel();
      showNotice('تم إيقاف القراءة الصوتية.');
      return false;
    }
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'ar-JO';
    utterance.rate = 1;
    const arabicVoice = getArabicSpeechVoice();
    if (arabicVoice) utterance.voice = arabicVoice;
    utterance.onstart = () => showNotice('تتم قراءة النص صوتياً.');
    utterance.onerror = event => {
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        showNotice('تعذرت قراءة النص صوتياً. تحقق من إعدادات الصوت في الجهاز.');
      }
    };
    synth.speak(utterance);
    return true;
  } catch (error) {
    console.warn('Speech playback error:', error);
    showNotice('تعذرت قراءة النص صوتياً.');
    return false;
  }
}

function speakAssistantReply(text) {
  if (!voiceRepliesEnabled || !text) return;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  speakTextAloud(text, 5000, true);
}


/* تخزين آمن: بعض المتصفحات تمنع localStorage (وضع الخصوصية) */
function safeGetItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key, value) {
  try { localStorage.setItem(key, value); } catch { /* تجاهل */ }
}

function safeRemoveItem(key) {
  try { localStorage.removeItem(key); } catch { /* تجاهل */ }
}

// Keep unfinished prompts for this tab only: survive refreshes without
// persisting private drafts across browser sessions or devices.
function safeGetSessionItem(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function safeSetSessionItem(key, value) {
  try { sessionStorage.setItem(key, value); } catch { /* تجاهل */ }
}
function safeRemoveSessionItem(key) {
  try { sessionStorage.removeItem(key); } catch { /* تجاهل */ }
}

function persistNavigationState() {
  if (['chat','history','archived','account','settings','developer'].includes(page)) {
    safeSetItem(LAST_PAGE_KEY, page);
    safeSetItem(LAST_CONVERSATION_KEY, page === 'chat' ? (currentConversationId || '') : (safeGetItem(LAST_CONVERSATION_KEY) || ''));
  }
}

async function restoreNavigationState() {
  if (safeGetItem('kelma_restore_last_page') === 'false') return false;
  const remembered = safeGetItem(LAST_PAGE_KEY);
  if (!['chat','history','archived','account','settings','developer'].includes(remembered)) return false;
  if ((remembered === 'history' || remembered === 'archived') && !currentSession) { page = 'chat'; return false; }
  page = remembered;
  if (remembered === 'chat') {
    const id = safeGetItem(LAST_CONVERSATION_KEY);
    if (currentSession && id && savedConversations.some(item => item.id === id)) {
      // openSavedConversation performs its own final render after loading.
      await openSavedConversation(id);
      return true;
    }
    currentConversationId = null; messages = []; conversationHistory = [];
  }
  // initAuth performs one final render after navigation state is restored.
  return false;
}

function getLocalDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function readGuestDailyUsage() {
  try {
    const saved = JSON.parse(safeGetItem(GUEST_USAGE_KEY) || 'null');
    if (saved?.date === getLocalDateKey() && Number.isFinite(saved.count)) {
      return Math.max(0, saved.count);
    }
  } catch { /* إعادة تعيين الاستخدام غير الصالح */ }
  return 0;
}

let guestMessages = readGuestDailyUsage();

function saveGuestDailyUsage() {
  guestMessages = Math.max(0, Number(guestMessages) || 0);
  safeSetItem(GUEST_USAGE_KEY, JSON.stringify({
    date: getLocalDateKey(),
    count: guestMessages
  }));
  // إبقاء المفتاح القديم متوافقاً مع أي واجهة سابقة.
  safeSetItem('kelma_guest_messages', String(guestMessages));
}

function renderGuestUsagePanel() {
  if (currentSession) return '';
  const used = Math.min(GUEST_MESSAGE_LIMIT, Math.max(0, Number(guestMessages) || 0));
  const remaining = Math.max(0, GUEST_MESSAGE_LIMIT - used);
  const today = getLocalDateKey();
  const inviteDismissed = safeGetItem(GUEST_INVITE_SHOWN_KEY) === today;
  const showInvite = used >= GUEST_MESSAGE_LIMIT || (used >= 7 && !inviteDismissed);

  // يبقى عداد الاستخدام ظاهراً حتى بعد إغلاق دعوة التسجيل.
  const counter = `
    <aside class="guest-usage-panel guest-usage-counter-only" aria-label="عداد رسائل الزائر">
      <div class="guest-signup-progress-heading">
        <span>استخدامك للمحادثة كزائر</span>
        <strong>${used}<small> / ${GUEST_MESSAGE_LIMIT}</small></strong>
      </div>
      <div class="guest-usage-track" role="progressbar" aria-label="الرسائل المستخدمة" aria-valuemin="0" aria-valuemax="${GUEST_MESSAGE_LIMIT}" aria-valuenow="${used}">
        <span style="width:${(used / GUEST_MESSAGE_LIMIT) * 100}%"></span>
      </div>
      <p>${used === 0 ? 'لديك ' + GUEST_MESSAGE_LIMIT + ' رسائل متاحة كزائر.' : remaining > 0 ? 'متبقي لك ' + remaining + ' رسائل كزائر.' : 'وصلت إلى الحد المخصص للزائر.'}</p>
    </aside>
  `;
  if (!showInvite) return counter;

  const limitReached = used >= GUEST_MESSAGE_LIMIT;
  return `
    <aside class="guest-usage-panel guest-signup-card" aria-label="دعوة إنشاء حساب مجاني">
      <div class="guest-signup-brand"><span class="guest-signup-brand-spark" aria-hidden="true">✦</span><strong>كــلــمــة AI</strong></div>
      <div class="guest-signup-intro">
        <h2>${limitReached ? 'أكمل رحلتك مع كلمة AI ✨' : 'استمتع بتجربة كــلــمــة AI ✨'}</h2>
        <p>${limitReached ? 'وصلت إلى الحد المخصص للرسائل كزائر. أنشئ حساباً مجانياً لمتابعة محادثتك.' : 'وصلت إلى 7 رسائل في محادثتك، ويسعدنا استمرارك معنا! أنشئ حساباً مجانياً لتحافظ على محادثاتك وتستمتع بمزايا إضافية.'}</p>
      </div>
      <div class="guest-signup-progress">
        <div class="guest-signup-progress-heading">
          <span>استخدامك للمحادثة</span>
          <strong>${used}<small> / ${GUEST_MESSAGE_LIMIT}</small></strong>
        </div>
        <div class="guest-usage-track" role="progressbar" aria-label="الرسائل المستخدمة" aria-valuemin="0" aria-valuemax="${GUEST_MESSAGE_LIMIT}" aria-valuenow="${used}">
          <span style="width:${(used / GUEST_MESSAGE_LIMIT) * 100}%"></span>
        </div>
        <p>${limitReached ? 'أنشئ حساباً مجانياً لمواصلة المحادثة.' : 'متبقي لك ' + remaining + ' رسائل كزائر.'}</p>
      </div>
      <div class="guest-signup-benefits">
        <div class="guest-signup-benefit"><span aria-hidden="true">▤</span><strong>متابعة المحادثات وحفظها</strong></div>
        <div class="guest-signup-benefit"><span aria-hidden="true">＋</span><strong>إرفاق الملفات والصور</strong></div>
        <div class="guest-signup-benefit"><span aria-hidden="true">∞</span><strong>محادثات دون حد رسائل للعضو المسجل</strong></div>
      </div>
      <div class="guest-signup-actions">
        <button type="button" class="guest-signup-primary" onclick="beginGuestAccountFlow('register')">إنشاء حساب مجاني</button>
        <button type="button" class="guest-signup-secondary" onclick="beginGuestAccountFlow('login')">تسجيل الدخول</button>
        ${limitReached ? '' : '<button type="button" class="guest-signup-dismiss" onclick="dismissGuestSignupInvite()">أو تابع المحادثة كزائر</button>'}
      </div>
    </aside>
  `;
}
function dismissGuestSignupInvite() {
  safeSetItem(GUEST_INVITE_SHOWN_KEY, getLocalDateKey());
  render();
}

function beginGuestAccountFlow(target = 'register') {
  if (!currentSession) {
    const transcript = messages
      .filter(item => ['user', 'assistant'].includes(item.role) && String(item.content || '').trim())
      .map(item => ({ role: item.role, content: String(item.content || '').slice(0, 50000) }));
    if (transcript.length) {
      safeSetItem(GUEST_PENDING_IMPORT_KEY, JSON.stringify({
        createdAt: Date.now(),
        messages: transcript
      }));
    }
  }
  go(target === 'login' ? 'login' : 'register');
}

async function importPendingGuestConversation() {
  if (!currentSession || !sb) return false;
  let pending;
  try {
    pending = JSON.parse(safeGetItem(GUEST_PENDING_IMPORT_KEY) || 'null');
  } catch { pending = null; }
  const transcript = Array.isArray(pending?.messages)
    ? pending.messages.filter(item => ['user', 'assistant'].includes(item?.role) && String(item.content || '').trim())
    : [];
  if (!transcript.length) return false;

  let conversationId = null;
  try {
    const firstPrompt = transcript.find(item => item.role === 'user')?.content || 'محادثة زائر';
    const { data, error } = await sb.from('conversations')
      .insert({ user_id: getCurrentUserId(), title: makeConversationTitle(firstPrompt, []) || 'محادثة سابقة' })
      .select('id').single();
    if (error) throw error;
    conversationId = data.id;

    for (const item of transcript) {
      await insertMessageRow({
        conversation_id: conversationId,
        role: item.role,
        content: String(item.content || ''),
        attachments: []
      });
    }

    currentConversationId = conversationId;
    messages = transcript.map(item => ({ role: item.role, content: String(item.content || ''), attachments: [] }));
    conversationHistory = transcript.map(item => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      text: String(item.content || '')
    }));
    safeRemoveItem(GUEST_PENDING_IMPORT_KEY);
    await loadSavedConversations(false);
    showNotice('تم حفظ محادثتك السابقة في حسابك بنجاح.');
    return true;
  } catch (error) {
    console.error('Guest conversation import error:', error);
    if (conversationId) {
      try {
        await sb.from('conversations').delete().eq('id', conversationId).eq('user_id', getCurrentUserId());
      } catch { /* اترك النسخة المحلية للمحاولة لاحقاً */ }
    }
    showNotice('تم تسجيل الدخول، لكن تعذر حفظ محادثة الزائر حالياً. يمكنك إعادة المحاولة لاحقاً.');
    return false;
  }
}

function requireSignedInForAttachments() {
  if (currentSession) return true;
  safeSetItem(GUEST_ATTACHMENT_LOGIN_KEY, '1');
  beginGuestAccountFlow('login');
  return false;
}

/* ==========================================
   4. الكاميرا
========================================== */

const cameraPicker = document.createElement('input');

cameraPicker.type = 'file';
cameraPicker.accept = 'image/jpeg,image/png,image/webp';
cameraPicker.setAttribute('capture', 'environment');
cameraPicker.hidden = true;

document.body.appendChild(cameraPicker);

/* ==========================================
   5. إعداد الملفات
========================================== */

if (picker) {
  picker.accept =
    'application/pdf,.docx,.txt,.xlsx,.xls';

  picker.multiple = true;
}

// اختيار الصور من معرض الهاتف بشكل منفصل عن المستندات.
const galleryPicker = document.createElement('input');
galleryPicker.type = 'file';
galleryPicker.accept = 'image/*';
galleryPicker.multiple = true;
galleryPicker.hidden = true;
document.body.appendChild(galleryPicker);

/* ==========================================
   6. الأدوات العامة
========================================== */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function unescapeHtml(value) {
  return String(value ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function safeInlineValue(value) {
  return encodeURIComponent(String(value ?? ''))
    .replace(/'/g, '%27');
}

function showNotice(message) {
  document.getElementById('kelma-notice')?.remove();

  const notice = document.createElement('div');

  notice.id = 'kelma-notice';
  notice.textContent = String(message || '');

  notice.style.cssText = `
    position:fixed;
    bottom:95px;
    left:50%;
    transform:translateX(-50%);
    z-index:999999;
    background:#202a3c;
    color:white;
    padding:12px 18px;
    border-radius:12px;
    border:1px solid #3b4960;
    max-width:90%;
    text-align:center;
    font-size:13px;
  `;

  document.body.appendChild(notice);

  setTimeout(() => {
    notice.remove();
  }, 3500);
}

function copyText(text) {
  const value = String(text || '');

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(value)
      .then(() => showNotice('تم النسخ بنجاح'))
      .catch(() => fallbackCopy(value));
  } else {
    fallbackCopy(value);
  }
}

function fallbackCopy(text) {
  const area = document.createElement('textarea');

  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';

  document.body.appendChild(area);

  area.select();

  try {
    const success = document.execCommand('copy');

    showNotice(success ? 'تم النسخ' : 'تعذر النسخ');
  } catch {
    showNotice('تعذر النسخ');
  }

  area.remove();
}

let liveVoiceChatActive = false;
let liveVoiceRecognition = null;
let liveVoiceRestartTimer = null;
let liveVoicePreviousReplySetting = null;

function stopVoiceChat() {
  liveVoiceChatActive = false;
  if (liveVoiceRestartTimer) clearTimeout(liveVoiceRestartTimer);
  liveVoiceRestartTimer = null;
  if (liveVoiceRecognition) {
    const recognition = liveVoiceRecognition; liveVoiceRecognition = null;
    try { recognition.onend = null; recognition.stop(); } catch { try { recognition.abort(); } catch {} }
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (liveVoicePreviousReplySetting !== null) { voiceRepliesEnabled = liveVoicePreviousReplySetting; liveVoicePreviousReplySetting = null; }
  const button = document.getElementById('liveVoiceButton');
  if (button) { button.classList.remove('is-active'); button.setAttribute('aria-pressed', 'false'); button.title = 'محادثة صوتية مباشرة'; }
}

function startLiveVoiceChat() {
  if (liveVoiceChatActive) { stopVoiceChat(); showNotice('تم إيقاف المحادثة الصوتية المباشرة.'); return; }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition || !('speechSynthesis' in window)) { showNotice('المحادثة الصوتية المباشرة غير مدعومة في هذا المتصفح.'); return; }
  liveVoicePreviousReplySetting = voiceRepliesEnabled; voiceRepliesEnabled = true;
  liveVoiceChatActive = true;
  const button = document.getElementById('liveVoiceButton');
  if (button) { button.classList.add('is-active'); button.setAttribute('aria-pressed', 'true'); button.title = 'إيقاف المحادثة الصوتية'; }
  showNotice('المحادثة الصوتية جاهزة. تحدث بالعربية.'); startLiveVoiceRecognition();
}

function scheduleLiveVoiceRecognition() {
  if (!liveVoiceChatActive || liveVoiceRestartTimer) return;
  liveVoiceRestartTimer = setTimeout(() => { liveVoiceRestartTimer = null; if (!liveVoiceChatActive) return; if (isSending || window.speechSynthesis?.speaking) { scheduleLiveVoiceRecognition(); return; } startLiveVoiceRecognition(); }, 450);
}

function startLiveVoiceRecognition() {
  if (!liveVoiceChatActive || isSending || liveVoiceRecognition || activeVoiceRecognition) return;
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { stopVoiceChat(); showNotice('التعرف على الصوت غير متاح حالياً.'); return; }
  const recognition = new SpeechRecognition(); liveVoiceRecognition = recognition;
  recognition.lang = 'ar-JO'; recognition.continuous = false; recognition.interimResults = true; recognition.maxAlternatives = 1;
  let transcript = '';
  recognition.onresult = event => {
    for (let i = event.resultIndex; i < event.results.length; i++) if (event.results[i].isFinal) transcript += (event.results[i][0]?.transcript || '') + ' ';
    if (transcript.trim()) { const spokenText = transcript.trim(); try { recognition.stop(); } catch {} if (liveVoiceRecognition === recognition) liveVoiceRecognition = null; sendPrompt(spokenText).finally(() => scheduleLiveVoiceRecognition()); }
  };
  recognition.onerror = event => { if (liveVoiceRecognition === recognition) liveVoiceRecognition = null; if (event.error === 'not-allowed' || event.error === 'service-not-allowed') { stopVoiceChat(); showNotice('يرجى السماح باستخدام الميكروفون لتشغيل المحادثة الصوتية.'); } else if (liveVoiceChatActive && event.error !== 'aborted') scheduleLiveVoiceRecognition(); };
  recognition.onend = () => { if (liveVoiceRecognition === recognition) liveVoiceRecognition = null; if (liveVoiceChatActive && !isSending) scheduleLiveVoiceRecognition(); };
  try { recognition.start(); } catch { liveVoiceRecognition = null; scheduleLiveVoiceRecognition(); }
}

function getCurrentUserId() {
  return currentSession?.user?.id || null;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function makeUniqueId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* مسودة الرسالة */
function setComposerDraft(value) {
  composerDraft = String(value ?? '').slice(0, 20000);
  if (composerDraft) safeSetSessionItem(COMPOSER_DRAFT_KEY, composerDraft);
  else safeRemoveSessionItem(COMPOSER_DRAFT_KEY);
}

function clearComposer() {
  composerDraft = '';
  safeRemoveSessionItem(COMPOSER_DRAFT_KEY);

  const input = document.getElementById('messageInput');

  if (input) {
    input.value = '';
    autoGrowComposer(input);
  }
}

/* حقل الكتابة يكبر مع النص حتى حد أقصى ثم يظهر له تمرير */
function autoGrowComposer(element) {
  if (!element) return;

  element.style.height = 'auto';

  element.style.height =
    Math.min(element.scrollHeight, 160) + 'px';
}

function useSuggestion(index) {
  const item = SUGGESTION_PROMPTS[index];
  const input = document.getElementById('messageInput');

  if (!item || !input) return;

  input.value = item.prompt;

  setComposerDraft(input.value);
  autoGrowComposer(input);

  input.focus();

  try {
    input.setSelectionRange(
      input.value.length,
      input.value.length
    );
  } catch {
    /* تجاهل */
  }
}

/* ==========================================
   7. التنقل بين الصفحات
========================================== */

function revokeDeveloperPanelAccess() {
  const token = developerPanelToken;
  if (!token) return;
  developerPanelToken = null;
  developerDiagnostics = null;
  getApiAuthHeaders({ 'X-Developer-Panel-Token': token }).then(headers =>
    fetch(API_URL + '/api/developer/lock', {
      method: 'POST', headers, keepalive: true, cache: 'no-store'
    }).catch(error => console.warn('Developer panel lock request failed:', error))
  ).catch(error => console.warn('Developer panel lock request failed:', error));
}

function go(target) {
  if (page === 'developer' && target !== 'developer') revokeDeveloperPanelAccess();
  if (target === 'developer' && !isDeveloperAdmin) {
    showNotice('هذه الصفحة مخصصة لمسؤول التطبيق.');
    target = 'settings';
  } else if (target === 'developer' && !developerPanelToken) {
    target = 'developer-lock';
  }
  const publicPages = [
    'welcome',
    'login',
    'register',
    'reset-password',
    'settings',
    'developer',
    'developer-lock',
    'chat',
    'share',
    'account',
    'library',
    'images',
    'customize'
  ];

  if (
    !currentSession &&
    !publicPages.includes(target) &&
    target !== 'history' &&
    target !== 'archived'
  ) {
    showNotice('سجّل الدخول للوصول إلى هذه الصفحة.');
    target = 'login';
  }

  if ((target === 'history' || target === 'archived') && !currentSession) {
    showNotice('سجّل الدخول لعرض محادثاتك السابقة.');
    target = 'login';
  }

  stopVoiceChat();

  // عند فتح الإعدادات من أي شاشة، ابدأ دائماً من صفحة الإعدادات الرئيسية.
  if (target === 'settings') settingsSection = 'main';

  if (isTemporaryChat && target !== 'chat') {
    isTemporaryChat = false;
    messages = [];
    conversationHistory = [];
    currentConversationId = null;
    clearSelectedFiles();
    clearComposer();
  }
  if (target !== page) pageHistory.push(page);
  sidebarOpen = false;
  chatMenuOpen = false;
  page = target;
  persistNavigationState();

  render();

  // انقل قارئ الشاشة ولوحة المفاتيح إلى محتوى الصفحة الجديدة بعد التنقل.
  requestAnimationFrame(() => {
    const main = document.querySelector('#view main');
    if (!main) return;
    main.setAttribute('tabindex', '-1');
    main.focus({ preventScroll: true });
  });

  if (
    (target === 'history' || target === 'archived') &&
    currentSession
  ) {
    loadSavedConversations();
  }
}

function startNewChat(temporary = false) {
  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي أولاً.');
    return;
  }
  openConversationRequest++;

  messages = [];
  conversationHistory = [];
  chatMenuOpen = false;

  currentConversationId = null;
  isTemporaryChat = Boolean(temporary);
  if (!isTemporaryChat) refreshContextualSuggestions();
  clearSelectedFiles();

  clearComposer();

  if (page !== 'chat') pageHistory.push(page);
  page = 'chat';
  sidebarOpen = false;
  if (isTemporaryChat) {
    // Refreshing a temporary chat opens a fresh empty chat, never restores its transcript.
    safeSetItem(LAST_PAGE_KEY, 'chat');
    safeRemoveItem(LAST_CONVERSATION_KEY);
  } else {
    persistNavigationState();
  }

  render();
  requestAnimationFrame(() => {
    document.getElementById('messageInput')?.focus({ preventScroll: true });
  });
}

function toggleTemporaryChat() {
  if (page !== 'chat' || currentConversationId) return;
  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي قبل تغيير وضع المحادثة.');
    return;
  }

  if (!isTemporaryChat) {
    if (messages.length) {
      showNotice('يمكن تفعيل الدردشة المؤقتة قبل إرسال أول رسالة فقط.');
      return;
    }
    isTemporaryChat = true;
    safeSetItem(LAST_PAGE_KEY, 'chat');
    safeRemoveItem(LAST_CONVERSATION_KEY);
    chatMenuOpen = false;
    render();
    return;
  }

  // الضغط مرة أخرى ينهي الدردشة المؤقتة ويعيد المستخدم إلى شاشة محادثة جديدة.
  endTemporaryChat();
}
function endTemporaryChat() {
  if (!isTemporaryChat) return;
  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي قبل إنهاء الدردشة المؤقتة.');
    return;
  }
  openConversationRequest++;
  isTemporaryChat = false;
  messages = [];
  conversationHistory = [];
  currentConversationId = null;
  chatMenuOpen = false;
  clearSelectedFiles();
  clearComposer();
  page = 'chat';
  sidebarOpen = false;
  persistNavigationState();
  render();
}

function toggleSidebar() {
  const opening = !sidebarOpen;
  sidebarOpen = opening;
  sidebarSearchOpen = false;
  render();
  requestAnimationFrame(() => {
    const target = opening
      ? document.querySelector('#kelmaSidebar .sidebar-close')
      : document.querySelector('.menu-toggle');
    target?.focus();
  });
}

function closeSidebar() {
  if (!sidebarOpen) return;
  sidebarOpen = false;
  sidebarSearchOpen = false;
  render();
  requestAnimationFrame(() => document.querySelector('.menu-toggle')?.focus());
}

function toggleSidebarSearch() {
  sidebarSearchOpen = !sidebarSearchOpen;
  if (!sidebarSearchOpen) conversationSearch = '';
  render();
  if (sidebarSearchOpen) {
    requestAnimationFrame(() => document.getElementById('conversationSearch')?.focus());
  }
}

function toggleSidebarShowAll() {
  const list = document.querySelector('.sidebar-conversations');
  const previousScrollTop = list?.scrollTop || 0;
  sidebarShowAll = !sidebarShowAll;
  render();
  requestAnimationFrame(() => {
    const nextList = document.querySelector('.sidebar-conversations');
    if (nextList) nextList.scrollTop = Math.min(previousScrollTop, Math.max(0, nextList.scrollHeight - nextList.clientHeight));
    document.querySelector('.sidebar-more-button')?.focus({ preventScroll: true });
  });
}

async function loadLibraryItems() {
  const userId = getCurrentUserId();
  const requestId = ++libraryItemsRequest;
  if (!userId || !sb) {
    libraryItems = [];
    return;
  }
  try {
    const ids = savedConversations.map(item => item.id);
    if (!ids.length) {
      if (requestId === libraryItemsRequest && getCurrentUserId() === userId) libraryItems = [];
      return;
    }
    const { data, error } = await sb.from('messages')
      .select('id,conversation_id,role,content,attachments,created_at')
      .in('conversation_id', ids)
      .eq('role', 'user')
      .order('created_at', { ascending: false });
    if (error) throw error;
    if (requestId !== libraryItemsRequest || getCurrentUserId() !== userId) return;
    const items = (data || []).flatMap(row =>
      normalizeAttachments(row.attachments).map(file => ({
        ...file,
        conversationId: row.conversation_id,
        createdAt: row.created_at,
        // نص رسالة المستخدم المحفوظة هو سياق المرفق، وليس بديلاً عن محتوى الملف نفسه.
        messageContent: String(row.content || '')
      }))
    );
    const urlMap = await createSignedAttachmentUrls(
      items.map(item => item.path).filter(Boolean)
    );
    // لا تسمح لروابط موقعة من طلب حساب سابق بالظهور بعد تبديل الحساب.
    if (requestId !== libraryItemsRequest || getCurrentUserId() !== userId) return;
    libraryItems = items.map(item => ({
      ...item,
      url: item.path ? (urlMap[item.path] || null) : null
    }));
  } catch (error) {
    if (requestId !== libraryItemsRequest || getCurrentUserId() !== userId) return;
    console.error('Library load error:', error);
    showNotice('تعذر تحميل عناصر المكتبة.');
  }
}

async function openLibraryPage(kind = 'library') {
  const userId = getCurrentUserId();
  if (!userId) {
    showNotice('سجّل الدخول لعرض مكتبتك.');
    go('login');
    return;
  }

  // اعرض الصفحة فوراً، ثم حمّل العناصر في الخلفية بدلاً من إبقاء المستخدم
  // على الشاشة السابقة حتى انتهاء طلب قاعدة البيانات وروابط الصور.
  librarySearch = '';
  libraryFilter = 'all';
  libraryItemsLoading = true;
  go(kind);

  await loadLibraryItems();
  if (getCurrentUserId() !== userId) return;
  libraryItemsLoading = false;
  if (page === kind) render();
}

function openLibraryConversation(id) {
  openSavedConversation(id);
}

function toggleChatMenu() {
  chatMenuOpen = !chatMenuOpen;
  render();
  requestAnimationFrame(() => {
    const target = chatMenuOpen
      ? document.querySelector('.chat-more-menu button')
      : document.querySelector('.chat-more-button');
    target?.focus({ preventScroll: true });
  });
}

function isConversationPinned(id) {
  return Boolean(savedConversations.find(item => item.id === id)?.is_pinned);
}
function isConversationArchived(id) {
  return Boolean(savedConversations.find(item => item.id === id)?.is_archived);
}
const conversationFlagRequests = new Set();

async function updateConversationFlag(id, field, enabled) {
  if (!currentSession || !sb || !id || !['is_pinned', 'is_archived'].includes(field)) {
    showNotice('تعذر تنفيذ العملية: تحقق من تسجيل الدخول ثم حاول مجدداً.');
    return false;
  }
  const requestKey = `${id}:${field}`;
  if (conversationFlagRequests.has(requestKey)) return false;
  conversationFlagRequests.add(requestKey);

  const userId = getCurrentUserId();
  const previous = savedConversations.find(item => item.id === id);
  const previousSnapshot = previous ? { ...previous } : null;
  const optimisticUpdatedAt = new Date().toISOString();

  // اعرض النتيجة فوراً، مع منع تكرار الطلب لنفس المحادثة حتى ينتهي الحفظ.
  if (previousSnapshot) {
    savedConversations = savedConversations.map(item => item.id === id
      ? { ...item, [field]: enabled, updated_at: optimisticUpdatedAt }
      : item);
    render();
  }

  try {
    // احفظ كل محادثة فوراً وبشكل مستقل؛ القفل المحلي يمنع تكرار
    // العملية على المحادثة نفسها دون تعطيل أرشفة محادثات أخرى.
    const { data, error } = await sb.from('conversations')
      .update({ [field]: enabled, updated_at: optimisticUpdatedAt })
      .eq('id', id).eq('user_id', userId)
      .select(`id,${field}`)
      .maybeSingle();
    if (error) throw error;
    if (!data || data[field] !== enabled) {
      throw new Error('لم يؤكد الخادم حفظ التغيير. حدّث القائمة وحاول مرة أخرى.');
    }
    if (getCurrentUserId() !== userId) return false;

    savedConversations = savedConversations.map(item => item.id === id
      ? { ...item, [field]: enabled, updated_at: optimisticUpdatedAt }
      : item);
    return true;
  } catch (error) {
    console.error('Update conversation flag:', error);
    if (getCurrentUserId() === userId && previousSnapshot) {
      savedConversations = savedConversations.map(item => item.id === id ? previousSnapshot : item);
      render();
    }
    showNotice('تعذر تحديث المحادثة: ' + (error.message || 'خطأ غير معروف'));
    return false;
  } finally {
    conversationFlagRequests.delete(requestKey);
  }
}
async function togglePinnedConversation(id) {
  if (!id) return;
  const enabled = !isConversationPinned(id);
  chatMenuOpen = false;
  if (!await updateConversationFlag(id, 'is_pinned', enabled)) return;
  render();
  showNotice(enabled ? 'تم تثبيت المحادثة في أعلى القائمة.' : 'تم إلغاء تثبيت المحادثة.');
}
async function archiveCurrentConversation(id, enabled = true) {
  if (!id) return;
  // الأرشفة والاستعادة عمليتان صريحتان، لا تعتمدان على حالة محلية قديمة.
  enabled = Boolean(enabled);
  chatMenuOpen = false;
  if (!await updateConversationFlag(id, 'is_archived', enabled)) return;
  if (enabled && currentConversationId === id) {
    currentConversationId = null;
    messages = [];
    conversationHistory = [];
    activeConversationSearch = null;
    pendingConversationSearchJump = null;
    composerDraft = '';
    safeRemoveSessionItem(COMPOSER_DRAFT_KEY);
    page = 'chat';
  }
  render();
  showNotice(enabled ? 'تمت أرشفة المحادثة ونقلها إلى المحادثات المؤرشفة.' : 'تمت استعادة المحادثة إلى السجل.');
}
async function restoreArchivedConversation(id) {
  if (!id || !await updateConversationFlag(id, 'is_archived', false)) return;
  render();
  showNotice('تمت استعادة المحادثة إلى سجل المحادثات.');
}
async function openArchivedConversations() {
  if (!currentSession) { showNotice('سجّل الدخول لعرض المحادثات المؤرشفة.'); go('login'); return; }

  // لا تدع بحث الشريط الجانبي يخفي محادثات الأرشيف.
  conversationSearch = '';
  conversationSearchMatchIds = null;
  conversationSearchExcerpts = new Map();
  conversationSearchScores = new Map();
  conversationSearchMessageCount = 0;
  conversationSearchLoading = false;
  conversationSearchError = false;
  if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);
  conversationSearchDebounceTimer = null;
  conversationSearchRequest++;

  go('archived');
  // حمّل أحدث حالة من قاعدة البيانات بعد الانتقال، ثم اعرضها دفعة واحدة.
  await loadSavedConversations(false);
  if (page === 'archived' && getCurrentUserId()) render();
}
function searchInCurrentConversation() {
  const query = (prompt('اكتب كلمة أو عبارة للبحث في هذه المحادثة:') || '').trim();
  if (!query) return;
  const matches = messages.map((item, index) => ({ item, index }))
    .filter(({ item }) => String(item.content || '').toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  if (!matches.length) {
    showNotice('لم يتم العثور على نتائج مطابقة في هذه المحادثة.');
    return;
  }
  const first = matches[0];
  const target = document.querySelector(`.message-row[data-message-index="${first.index}"]`);
  target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target?.classList.add('conversation-search-result');
  window.setTimeout(() => target?.classList.remove('conversation-search-result'), 2200);
  showNotice(`تم العثور على ${matches.length} نتيجة. انتقلت إلى أول نتيجة.`);
}

function showCurrentConversationAttachments() {
  const files = messages.flatMap((message, messageIndex) =>
    normalizeAttachments(message.attachments).map(file => ({ ...file, messageIndex }))
  );
  if (!files.length) {
    showNotice('لا توجد ملفات أو مرفقات في هذه المحادثة.');
    return;
  }
  const listing = files.map((file, index) =>
    `${index + 1}. ${file.name || 'ملف مرفق'}${file.size ? ' — ' + formatAttachmentSize(file.size) : ''}`
  ).join('\\n');
  const choice = prompt('ملفات ومرفقات هذه المحادثة:\\n\\n' + listing + '\\n\\nاكتب رقم الملف لتنزيله، أو اضغط إلغاء للرجوع:');
  if (choice === null || !choice.trim()) return;
  const selected = files[Number(choice) - 1];
  if (!selected) {
    showNotice('رقم الملف غير صحيح.');
    return;
  }
  if (!selected.path) {
    showNotice('رابط تنزيل هذا الملف غير متاح.');
    return;
  }
  downloadStoredAttachment(selected.path, selected.name || 'attachment');
}

function shareCurrentConversation() {
  const title = savedConversations.find(item => item.id === currentConversationId)?.title || 'محادثة كلمة AI';
  const content = messages.map(item => (item.role === 'user' ? 'أنت: ' : 'كلمة AI: ') + (item.content || '')).join('\n\n');
  const text = title + '\n\n' + content;
  if (navigator.share) navigator.share({ title, text }).catch(() => {});
  else copyText(text);
}

function openSettingsSection(section) {
  sidebarAppearanceReturn = null;
  settingsSection = section || 'main';
  if (page !== 'settings') pageHistory.push(page);
  page = 'settings';
  sidebarOpen = false;
  persistNavigationState();
  render();
}

function openSidebarAppearance() {
  // احتفظ بالوجهة التي جاء منها المستخدم حتى يعود إليها مباشرة،
  // بدلاً من المرور بقائمة الإعدادات الرئيسية.
  sidebarAppearanceReturn = { page, settingsSection };
  if (page !== 'settings') pageHistory.push(page);
  page = 'settings';
  settingsSection = 'appearance';
  sidebarOpen = false;
  chatMenuOpen = false;
  persistNavigationState();
  render();
}

function goBack() {
  // إلغاء صلاحية اللوحة على الخادم فور مغادرتها.
  if (page === 'developer') {
    revokeDeveloperPanelAccess();
    developerUnlockError = '';
  }
  stopVoiceChat();

  // داخل الإعدادات: ارجع من القسم الفرعي إلى قائمة الإعدادات أولاً.
  // ومن قائمة الإعدادات الرئيسية: ارجع إلى الشاشة التي سبقت فتح الإعدادات.
  if (page === 'settings' && settingsSection !== 'main') {
    if (sidebarAppearanceReturn) {
      const origin = sidebarAppearanceReturn;
      sidebarAppearanceReturn = null;
      page = origin.page && origin.page !== 'home' ? origin.page : 'chat';
      settingsSection = origin.page === 'settings' ? (origin.settingsSection || 'main') : 'main';
    } else {
      settingsSection = 'main';
    }
    sidebarOpen = false;
    chatMenuOpen = false;
    persistNavigationState();
    render();
    return;
  }

  const previous = pageHistory.pop();
  page = previous && previous !== page && previous !== 'home' ? previous : 'chat';
  if (page !== 'settings') settingsSection = 'main';
  sidebarOpen = false;
  chatMenuOpen = false;
  persistNavigationState();
  render();
}
function selectAppLanguage(language) { if (language !== 'ar') { showNotice('الواجهة الإنجليزية ستتوفر في تحديث لاحق.'); return; } safeSetItem('kelma_language','ar'); document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl'; showNotice('تم اعتماد اللغة العربية.'); }
function applyChatAppearance(mode) {
  if (!['comfortable', 'compact'].includes(mode)) return;
  safeSetItem('kelma_chat_appearance', mode);
  document.documentElement.dataset.chatAppearance = mode;
  render();
  showNotice(mode === 'compact' ? 'تم تفعيل العرض المدمج.' : 'تم تفعيل العرض المريح.');
}
function applyAppTheme(theme) { if (!['dark','light'].includes(theme)) return; safeSetItem('kelma_app_theme', theme); document.documentElement.dataset.appTheme = theme; render(); showNotice(theme === 'light' ? 'تم تفعيل المظهر الفاتح.' : 'تم تفعيل المظهر الداكن.'); }

/* ==========================================
   8. تسجيل الدخول
========================================== */


async function initAuth() {
  if (!sb) {
    showNotice('تعذر تحميل خدمة تسجيل الدخول.');
    render();
    return;
  }

  try {
    // تسجيل مستمع المصادقة أولاً قبل فحص الجلسة
    if (!authListenerRegistered) {
      authListenerRegistered = true;

      sb.auth.onAuthStateChange((event, session) => {
        // Initial auth state is handled once by getSession() below. Supabase may
        // emit additional startup events before that promise resolves; processing
        // them here would render the same signed-in screen repeatedly.
        if (event === 'INITIAL_SESSION') return;
        if (!authInitializationComplete && event !== 'PASSWORD_RECOVERY') return;

        const previousUserId = currentSession?.user?.id || null;

        if (event === 'PASSWORD_RECOVERY') {
          currentSession = session || currentSession;
          page = 'reset-password';
          sidebarOpen = false;
          render();
          return;
        }

        // نفس المستخدم (تجديد توكن أو إعادة تركيز التبويب):
        // نحدّث الجلسة فقط دون إعادة رسم الواجهة وفقدان الحالة
        if (
          session &&
          previousUserId &&
          previousUserId === session.user.id
        ) {
          currentSession = session;
          return;
        }

        const nextUserId = session?.user?.id || null;

        // عند تبديل الحساب أو تسجيل الخروج، امسح بيانات الحساب السابق
        // وألغِ أي تحميل أو بحث ما زال قيد التنفيذ.
        savedConversationsRequest++;
        openConversationRequest++;
        conversationSearchRequest++;
        libraryItemsRequest++;

        if (previousUserId !== nextUserId) {
          clearAttachmentUrlCaches();
          savedConversations = [];
          messages = [];
          conversationHistory = [];
          currentConversationId = null;
          libraryItems = [];
          conversationSearch = '';
          conversationSearchMatchIds = null;
          sidebarSearchOpen = false;
          sidebarOpen = false;
          sidebarShowAll = false;
          chatMenuOpen = false;
        }

        currentSession = session || null;
        refreshDeveloperAccess();

        if (currentSession) {
          guestMessages = 0;
          saveGuestDailyUsage();

          if (
            page === 'login' ||
            page === 'register'
          ) {
            page = 'chat';
          }

          const userId = currentSession.user.id;
          const hasPendingGuestConversation = Boolean(safeGetItem(GUEST_PENDING_IMPORT_KEY));

          render();

          // تحميل المحادثات خارج مستمع Supabase
          setTimeout(async () => {
            try {
              if (
                currentSession?.user?.id === userId
              ) {
                await loadSavedConversations(false);
                if (hasPendingGuestConversation && currentSession?.user?.id === userId) {
                  await importPendingGuestConversation();
                }

                if (
                  currentSession?.user?.id === userId
                ) {
                  render();
                }
              }
            } catch (error) {
              console.error('Post-auth load error:', error);
            }
          }, 0);

        } else {
          // لا جلسة سابقة ولا حالية: لا يوجد ما يُصفَّر
          if (!previousUserId) return;

          savedConversations = [];
          messages = [];
          conversationHistory = [];
          currentConversationId = null;

          render();
        }
      });
    }

    // فحص الجلسة بعد تسجيل المستمع. لا ننتظر تحميل المحادثات أو
    // فحص صلاحيات المطوّر قبل إظهار الواجهة الأساسية.
    const { data, error } = await sb.auth.getSession();

    if (error) throw error;

    // From this point onward, auth events represent changes after bootstrap.
    authInitializationComplete = true;
    currentSession = data.session || currentSession || null;

    if (currentSession && (page === 'login' || page === 'register')) {
      page = 'chat';
    }

    // استعد آخر شاشة محلياً واعرضها فور معرفة حالة الجلسة.
    const rememberedPage = safeGetItem(LAST_PAGE_KEY);
    if (
      ['chat','history','archived','account','settings','developer'].includes(rememberedPage) &&
      (currentSession || !['history','archived','developer'].includes(rememberedPage))
    ) {
      page = rememberedPage;
    } else if (!currentSession && ['history','archived','developer'].includes(page)) {
      page = 'chat';
    }

    // أول رسم مرئي: لا يعتمد على طلبات الشبكة الثانوية.
    render();
    document.body.classList.remove('app-booting');

    if (!currentSession) return;

    const startupUserId = currentSession.user.id;

    // هذه البيانات لا تمنع ظهور الصفحة؛ تُحمّل في الخلفية بعد الرسم الأول.
    refreshDeveloperAccess({ renderWhenDone: false }).then(isAdmin => {
      // لا نُعد بناء واجهة الدردشة لمجرد اكتمال فحص صلاحية المطوّر؛
      // إعادة بناء view.innerHTML بعد ظهور الصفحة هي سبب وميض محتمل.
      // نحدّث الشاشات الإدارية فقط عند الحاجة.
      if (
        isAdmin &&
        currentSession?.user?.id === startupUserId &&
        page !== 'chat'
      ) render();
    });

    await loadSavedConversations(false);
    if (currentSession?.user?.id !== startupUserId) return;

    // الصفحة الحالية رُسمت بالفعل قبل تحميل المحادثات.
    // لا نكرر الرسم إذا لم توجد محادثة سابقة تحتاج إلى فتح.
    await restoreNavigationState();

  } catch (error) {
    console.error('Auth error:', error);

    showNotice(
      'تعذر التحقق من الحساب: ' + error.message
    );
  }
}

async function signInWithEmail() {
  if (!sb) {
    showNotice('خدمة تسجيل الدخول غير متاحة.');
    return;
  }

  const email =
    document.getElementById('loginEmail')?.value.trim();

  const password =
    document.getElementById('loginPassword')?.value;

  if (!email || !password) {
    showNotice('أدخل البريد الإلكتروني وكلمة المرور.');
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showNotice('أدخل بريداً إلكترونياً صحيحاً.');
    return;
  }

  try {
    const { data, error } =
      await sb.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    currentSession = data.session;

    page = 'chat';

    await loadSavedConversations(false);

    render();

    showNotice('تم تسجيل الدخول بنجاح.');

  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'login'));
  }
}

async function signUpWithEmail() {
  if (!sb) {
    showNotice('خدمة التسجيل غير متاحة.');
    return;
  }

  const email =
    document.getElementById('registerEmail')?.value.trim();

  const password =
    document.getElementById('registerPassword')?.value;

  const confirmation =
    document.getElementById('registerConfirmPassword')?.value;

  if (!email || !password) {
    showNotice('أدخل البريد وكلمة المرور.');
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showNotice('أدخل بريداً إلكترونياً صحيحاً.');
    return;
  }

  if (password.length < 8) {
    showNotice('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    return;
  }

  if (password !== confirmation) {
    showNotice('كلمتا المرور غير متطابقتين.');
    return;
  }

  try {
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin
      }
    });

    if (error) throw error;

    if (data.session) {
      currentSession = data.session;

      page = 'chat';

      await loadSavedConversations(false);

      render();
    } else {
      page = 'login';

      render();

      showNotice(
        'تم إنشاء الحساب. تحقق من بريدك الإلكتروني.'
      );
    }

  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'register'));
  }
}

async function sendPasswordReset() {
  if (!sb) {
    showNotice('خدمة استعادة كلمة المرور غير متاحة.');
    return;
  }

  const email = document.getElementById('loginEmail')?.value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showNotice('أدخل بريداً إلكترونياً صحيحاً أولاً.');
    document.getElementById('loginEmail')?.focus();
    return;
  }

  try {
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });
    if (error) throw error;
    showNotice('إذا كان البريد مسجلاً، فستصلك رسالة تتضمن رابط استعادة كلمة المرور.');
  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'reset'));
  }
}

async function updateRecoveredPassword() {
  if (!sb || !currentSession) {
    showNotice('افتح رابط الاستعادة الذي وصلك عبر البريد أولاً.');
    return;
  }

  const password = document.getElementById('newPassword')?.value || '';
  const confirmation = document.getElementById('confirmNewPassword')?.value || '';

  if (password.length < 8) {
    showNotice('استخدم كلمة مرور من 8 أحرف على الأقل.');
    return;
  }
  if (password !== confirmation) {
    showNotice('كلمتا المرور غير متطابقتين.');
    return;
  }

  try {
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw error;
    page = 'chat';
    pageHistory = [];
    await loadSavedConversations(false);
    render();
    showNotice('تم تحديث كلمة المرور بنجاح.');
  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'update-password'));
  }
}

function renderResetPasswordPage() {
  return `
    <main class="auth-page">
      <div class="auth-card">
        <div class="auth-brand-kicker"><span class="auth-brand-dot"></span> كلمة AI · حماية حسابك</div>
        <div class="home-logo brain-logo" aria-label="كلمة AI"><img src="brain.svg" alt="" aria-hidden="true"></div>
        <h1>إنشاء كلمة مرور جديدة</h1>
        <p>اختر كلمة مرور جديدة لحسابك.</p>
        <label for="newPassword">كلمة المرور الجديدة</label>
        <div class="auth-password-wrap">
          <input id="newPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="8 أحرف على الأقل">
          <button class="auth-password-toggle" type="button" onclick="toggleAuthPassword('newPassword',this)" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
        </div>
        <label for="confirmNewPassword">تأكيد كلمة المرور</label>
        <div class="auth-password-wrap">
          <input id="confirmNewPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="أعد كتابة كلمة المرور">
          <button class="auth-password-toggle" type="button" onclick="toggleAuthPassword('confirmNewPassword',this)" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
        </div>
        <button class="primary-button auth-submit" type="button" onclick="updateRecoveredPassword()">حفظ كلمة المرور الجديدة</button>
        <p class="auth-switch"><button type="button" onclick="signOut()">إلغاء والعودة لتسجيل الدخول</button></p>
        <div class="auth-security-note"><span aria-hidden="true">◇</span><span>لا تشارك رابط الاستعادة أو كلمة المرور مع أي شخص.</span></div>
      </div>
    </main>
  `;
}

async function signInWithGoogle() {
  if (!sb) {
    showNotice('خدمة تسجيل الدخول غير متاحة.');
    return;
  }

  try {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin
      }
    });

    if (error) throw error;

  } catch (error) {
    showNotice(getAuthErrorMessage(error, 'google'));
  }
}

async function signOut() {
  if (!sb) return;

  if (isSending) {
    showNotice('أوقف الطلب الحالي أولاً.');
    return;
  }

  try {
    const { error } = await sb.auth.signOut();

    if (error) throw error;

    clearAttachmentUrlCaches();
    currentSession = null;

    savedConversationsRequest++;
    openConversationRequest++;
    conversationSearchRequest++;
    libraryItemsRequest++;

    savedConversations = [];
    messages = [];
    conversationHistory = [];
    currentConversationId = null;
    libraryItems = [];
    conversationSearch = '';
    conversationSearchMatchIds = null;
    sidebarSearchOpen = false;
    sidebarOpen = false;
    sidebarShowAll = false;
    chatMenuOpen = false;

    clearSelectedFiles();

    clearComposer();

    page = 'chat';

    render();

    showNotice('تم تسجيل الخروج.');

  } catch (error) {
    showNotice(
      'تعذر تسجيل الخروج: ' + error.message
    );
  }
}

/* ==========================================
   9. إدارة المحادثات المحفوظة
========================================== */

async function loadSavedConversations(shouldRender = true) {
  if (!currentSession || !sb) return;

  const userId = getCurrentUserId();
  const requestId = ++savedConversationsRequest;

  try {
    const { data, error } = await sb
      .from('conversations')
      .select('id,title,created_at,updated_at,is_pinned,is_archived')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    // لا تسمح لطلب قديم أو تابع لحساب سابق باستبدال القائمة الحالية.
    if (
      requestId !== savedConversationsRequest ||
      getCurrentUserId() !== userId
    ) return;

    savedConversations = data || [];

    if (page === 'chat' && !messages.length && !isTemporaryChat) {
      refreshContextualSuggestions();
    }

    if (
      shouldRender &&
      (page === 'history' || page === 'archived' || page === 'chat')
    ) {
      render();
    }

  } catch (error) {
    if (
      requestId !== savedConversationsRequest ||
      getCurrentUserId() !== userId
    ) return;

    console.error('Load conversations:', error);
    showNotice('تعذر تحميل المحادثات.');
  }
}

/* إدراج رسالة مع بديل احتياطي إذا كان عمود attachments نصياً */
async function insertMessageRow(row) {
  const { data, error } = await sb.from('messages').insert(row).select('id').single();
  if (!error) return data;
  if (Array.isArray(row.attachments) && row.attachments.length) {
    const retry = await sb.from('messages').insert({ ...row, attachments: JSON.stringify(row.attachments) }).select('id').single();
    if (!retry.error) return retry.data;
  }
  throw error;
}

async function removeStoragePaths(paths) {
  const list = (paths || []).filter(Boolean);

  if (!list.length || !sb) return;

  try {
    const { error } = await sb.storage
      .from(ATTACHMENTS_BUCKET)
      .remove(list);

    if (error) throw error;
  } catch (error) {
    console.warn('Storage cleanup error:', error);
  }
}

/* عنوان المحادثة: نظيف وقصير، وللمرفقات فقط يُسمّى بنوع المرفق */
function makeConversationTitle(userText, files = []) {
  const text = String(userText || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[`*#>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const list = Array.isArray(files) ? files : [];
  const hasFiles = list.length > 0;
  const hasImage = list.some(file => isImageFile(file));
  const fileLabel = hasImage ? 'صورة مرفقة' : 'ملف مرفق';

  if (!text || text === DEFAULT_ATTACHMENT_PROMPT) {
    if (!hasFiles) return 'محادثة جديدة';

    if (list.length > 1) return `${list.length} مرفقات`;

    if (hasImage) return 'صورة مرفقة';

    const name = String(list[0].name || '')
      .replace(/\.[^.]+$/, '')
      .trim();

    return (name || fileLabel).slice(0, 45);
  }

  // سؤال قصير جداً مع مرفق (مثل «ما هذه؟»): نضيف نوع المرفق
  if (hasFiles && text.length <= 14) {
    return `${text} — ${fileLabel}`;
  }

  if (text.length <= 45) return text;

  const cut = text.slice(0, 45);
  const lastSpace = cut.lastIndexOf(' ');

  return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut) + '…';
}

async function persistPendingUserMessage(userText, files = [], userMessage = null) {
  if (!currentSession || !sb || isTemporaryChat || !userMessage || userMessage.id) return userMessage?.id || null;

  let createdConversationId = null;
  let uploadedPaths = [];
  let userMessageSaved = false;

  try {
    let conversationId = currentConversationId;
    if (!conversationId) {
      const { data, error } = await sb
        .from('conversations')
        .insert({
          user_id: getCurrentUserId(),
          title: makeConversationTitle(userText, files) || 'محادثة جديدة'
        })
        .select('id')
        .single();
      if (error) throw error;
      conversationId = data.id;
      createdConversationId = data.id;
      currentConversationId = data.id;
      persistNavigationState();
    }

    const attachmentMetadata = files.length
      ? await uploadAttachments(files, conversationId)
      : [];
    uploadedPaths = attachmentMetadata.map(item => item.path).filter(Boolean);

    const failedUploads = attachmentMetadata.filter(item => item.uploadError);
    if (failedUploads.length) {
      showNotice('تعذر رفع أحد المرفقات إلى التخزين: ' + (failedUploads[0].uploadError || 'خطأ غير معروف'));
    }

    const dbAttachments = attachmentMetadata.map(item => ({
      name: item.name,
      type: item.type,
      size: item.size,
      icon: item.icon,
      ...(item.path ? { path: item.path } : {})
    }));

    const savedUserRow = await insertMessageRow({
      conversation_id: conversationId,
      role: 'user',
      content: userText,
      attachments: dbAttachments,
      metadata: userMessage.metadata || {}
    });
    if (!savedUserRow?.id) throw new Error('لم يتم تأكيد حفظ رسالة المستخدم.');
    userMessage.id = savedUserRow.id;
    userMessage._uploadedAttachmentMetadata = attachmentMetadata;
    userMessage._persistedAttachments = dbAttachments;
    userMessageSaved = true;
    uploadedPaths = [];

    const { error: updateError } = await sb
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('user_id', getCurrentUserId());
    if (updateError) throw updateError;

    await loadSavedConversations(false);
    return savedUserRow.id;
  } catch (error) {
    console.error('Pending user message save error:', error);
    await removeStoragePaths(uploadedPaths);

    if (createdConversationId && !userMessageSaved) {
      try {
        const { error: cleanupError } = await sb
          .from('conversations')
          .delete()
          .eq('id', createdConversationId)
          .eq('user_id', getCurrentUserId());
        if (cleanupError) throw cleanupError;
        if (currentConversationId === createdConversationId) {
          currentConversationId = null;
          persistNavigationState();
        }
      } catch (cleanupError) {
        console.warn('Empty conversation cleanup error:', cleanupError);
      }
    }
    throw new Error('تعذر حفظ سؤالك قبل الإرسال: ' + (error.message || 'خطأ غير معروف'));
  }
}

async function updatePersistedUserAttachments(userMessage) {
  if (!currentSession || !sb || !userMessage?.id) return;
  const metadata = Array.isArray(userMessage._uploadedAttachmentMetadata)
    ? userMessage._uploadedAttachmentMetadata : [];
  const dbAttachments = metadata.map((item, index) => {
    const extractedText = String(userMessage.attachments?.[index]?.extractedText || '').slice(0, 50000);
    return {
      name: item.name,
      type: item.type,
      size: item.size,
      icon: item.icon,
      ...(item.path ? { path: item.path } : {}),
      ...(extractedText ? { extractedText } : {})
    };
  });
  const { error } = await sb.from('messages')
    .update({ attachments: dbAttachments })
    .eq('id', userMessage.id)
    .eq('conversation_id', currentConversationId);
  if (error) throw error;
  userMessage._persistedAttachments = dbAttachments;
}

async function saveConversation(
  userText,
  answer,
  files = [],
  userMessage = null,
  assistantMessage = null
) {
  if (!currentSession || !sb || isTemporaryChat) return false;

  try {
    if (!userMessage?.id) {
      await persistPendingUserMessage(userText, files, userMessage);
    } else if (files.length) {
      await updatePersistedUserAttachments(userMessage);
    }

    if (!userMessage?.id) throw new Error('لم يتم حفظ رسالة المستخدم بشكل مؤكد.');

    const savedAssistantRow = await insertMessageRow({
      conversation_id: currentConversationId,
      role: 'assistant',
      content: answer,
      attachments: [],
      metadata: assistantMessage?.metadata || {}
    });
    if (assistantMessage && savedAssistantRow?.id) assistantMessage.id = savedAssistantRow.id;

    if (userMessage && Array.isArray(userMessage._uploadedAttachmentMetadata)) {
      const attachmentMetadata = userMessage._uploadedAttachmentMetadata;
      const urlMap = await createSignedAttachmentUrls(
        attachmentMetadata.map(item => item.path)
      );
      userMessage.attachments = attachmentMetadata.map((item, index) => ({
        ...item,
        url: item.path ? (urlMap[item.path] || null) : null,
        previewUrl: item.previewUrl ||
          userMessage.attachments?.find(old => old.name === item.name && old.size === item.size)?.previewUrl || null,
        extractedText: userMessage.attachments?.[index]?.extractedText || ''
      }));
    }

    const { error: updateError } = await sb
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', currentConversationId)
      .eq('user_id', getCurrentUserId());
    if (updateError) throw updateError;

    await loadSavedConversations(false);
    return true;
  } catch (error) {
    console.error('Save assistant response error:', error);
    showNotice('تم حفظ سؤالك ومرفقاته، لكن تعذر حفظ إجابة المساعد: ' + (error.message || 'خطأ غير معروف'));
    return false;
  }
}

function showConversationLoading(message = 'جارٍ فتح المحادثة...') {
  document.getElementById('conversation-loading-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'conversation-loading-overlay';
  overlay.className = 'conversation-loading-overlay';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.innerHTML = `
    <div class="conversation-loading-panel">
      <span class="conversation-loading-mark" aria-hidden="true"><i></i><i></i><i></i></span>
      <strong class="conversation-loading-title"></strong>
      <span class="conversation-loading-caption">نجهّز رسائلك ونرتّب تسلسل المحادثة</span>
    </div>`;
  overlay.querySelector('.conversation-loading-title').textContent = message;
  document.body.appendChild(overlay);
}

function updateConversationLoading(message) {
  const title = document.querySelector('#conversation-loading-overlay .conversation-loading-title');
  if (title) title.textContent = message;
}

function hideConversationLoading() {
  document.getElementById('conversation-loading-overlay')?.remove();
}

function rememberCurrentConversationScroll(area = document.getElementById('chatMessages'), conversationId = currentConversationId) {
  if (!conversationId || !area) return;
  // The transcript currently scrolls with the document, not inside the section.
  chatScrollPositions[conversationId] = Math.max(0, Math.round(window.scrollY || window.pageYOffset || 0));
  const ids = Object.keys(chatScrollPositions);
  if (ids.length > 80) {
    ids.slice(0, ids.length - 80).forEach(id => delete chatScrollPositions[id]);
  }
  safeSetSessionItem(CHAT_SCROLL_POSITIONS_KEY, JSON.stringify(chatScrollPositions));
}

async function openSavedConversation(id) {
  if (!currentSession || !sb || !id) return;

  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي أولاً.');
    return;
  }

  const requestId = ++openConversationRequest;
  const userId = getCurrentUserId();
  const searchJumpQuery = getConversationSearchExcerpt(id) ? conversationSearch.trim() : '';

  showConversationLoading('جارٍ فتح المحادثة...');

  try {
    // تحقق من ملكية المحادثة قبل تحميل الرسائل أو إنشاء روابط المرفقات.
    const { data: ownedConversation, error: ownerError } = await sb
      .from('conversations')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (ownerError) throw ownerError;
    if (!ownedConversation) {
      if (requestId === openConversationRequest) {
        hideConversationLoading();
        showNotice('المحادثة غير موجودة أو لا تملك صلاحية الوصول إليها.');
      }
      return;
    }

    updateConversationLoading('جارٍ تحميل الرسائل...');

    // تحميل الرسائل على صفحات متتابعة لتجنب استجابة ضخمة للمحادثات الطويلة.
    // يبقى ترتيب الرسائل والسياق الكامل محفوظين كما هما.
    const pageSize = 200;
    const loadedRows = [];
    const seenMessageIds = new Set();
    let offset = 0;

    while (true) {
      const { data, error } = await sb
        .from('messages')
        .select('id,role,content,attachments,metadata,created_at')
        .eq('conversation_id', id)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error) throw error;
      if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;

      const batch = data || [];
      for (const item of batch) {
        // حماية إضافية من التكرار عند حدود الصفحات.
        if (!seenMessageIds.has(item.id)) {
          seenMessageIds.add(item.id);
          loadedRows.push(item);
        }
      }

      if (batch.length === pageSize) {
        updateConversationLoading(`تم تحميل ${loadedRows.length} رسالة، نتابع...`);
      }
      if (batch.length < pageSize) break;
      offset += batch.length;
    }

    if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;

    // لا تفتح سجلاً فارغاً كمحادثة جديدة؛ اترك الشاشة الحالية كما هي.
    // قد تبقى سجلات فارغة إذا تعذّر حفظ أول رسالة أو تعذّر تنظيف السجل.
    if (!loadedRows.length) {
      hideConversationLoading();
      showNotice('هذه المحادثة لا تحتوي على رسائل محفوظة بعد. لم نغيّر المحادثة الحالية أو نحذف أي بيانات.');
      return;
    }

    updateConversationLoading(`اكتمل تحميل ${loadedRows.length} رسالة، جارٍ تجهيز المحادثة...`);

    const rows = loadedRows.map(item => ({
      ...item,
      attachments: normalizeAttachments(item.attachments)
    }));

    // إنشاء الروابط الموقعة للمرفقات المحفوظة على دفعات صغيرة.
    const attachmentPaths = rows.flatMap(row =>
      row.attachments.map(attachment => attachment.path).filter(Boolean)
    );
    if (attachmentPaths.length) {
      updateConversationLoading('جارٍ تجهيز المرفقات المحفوظة...');
    }
    const urlMap = await createSignedAttachmentUrls(attachmentPaths);

    // تجاهل نتيجة تحميل قديمة إذا اختار المستخدم محادثة أخرى أو تبدّل الحساب أثناء الانتظار.
    if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;

    rememberCurrentConversationScroll();
    currentConversationId = id;
    pendingConversationScrollRestore = Object.prototype.hasOwnProperty.call(chatScrollPositions, id)
      ? Math.max(0, Number(chatScrollPositions[id]) || 0)
      : null;
    pendingConversationSearchJump = searchJumpQuery
      ? { conversationId: id, query: searchJumpQuery }
      : null;
    activeConversationSearch = searchJumpQuery
      ? { conversationId: id, query: searchJumpQuery, matches: [], index: 0 }
      : null;
    chatMenuOpen = false;

    messages = rows.map(item => ({
      id: item.id,
      role: item.role,
      content: item.content || '',
      metadata: item.metadata || {},
      attachments: item.attachments.map(attachment => ({
        ...attachment,
        url: attachment.path
          ? (urlMap[attachment.path] || null)
          : null
      }))
    }));

    conversationHistory = messages.map(item => ({
      role: item.role === 'assistant'
        ? 'model'
        : 'user',
      // أعد تمرير تعليمات المرفقات داخلياً عند استكمال محادثة محفوظة،
      // دون إظهارها كنص أسفل الصورة للمستخدم.
      text: item.content ||
        (item.role === 'user' && item.attachments?.length
          ? DEFAULT_ATTACHMENT_PROMPT
          : '')
    }));

    clearSelectedFiles();
    hideConversationLoading();

    if (page !== 'chat') pageHistory.push(page);
    page = 'chat';
    sidebarOpen = false;
    persistNavigationState();

    render();

  } catch (error) {
    if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;
    hideConversationLoading();
    console.error(error);

    showNotice(
      'تعذر فتح المحادثة: ' + error.message
    );
  }
}

/* حذف ملفات المحادثة من Storage (بعد حذفها من قاعدة البيانات) */
async function removeConversationFiles(conversationId) {
  const userId = getCurrentUserId();

  if (!sb || !userId || !conversationId) return;

  try {
    const folder = `${userId}/${conversationId}`;
    const paths = [];
    const pageSize = 1000;
    let offset = 0;

    // Storage يعيد النتائج على صفحات؛ تابع حتى الوصول إلى آخر صفحة.
    while (true) {
      const { data, error } = await sb.storage
        .from(ATTACHMENTS_BUCKET)
        .list(folder, { limit: pageSize, offset });

      if (error) throw error;

      const page = (data || [])
        .filter(item => item?.name && item.id)
        .map(item => `${folder}/${item.name}`);

      paths.push(...page);

      if (!data || data.length < pageSize) break;
      offset += data.length;
    }

    // تقسيم الحذف إلى دفعات صغيرة لتجنب حدود طلب التخزين.
    for (let index = 0; index < paths.length; index += 100) {
      await removeStoragePaths(paths.slice(index, index + 100));
    }

  } catch (error) {
    console.warn('Conversation files cleanup error:', error);
  }
}

async function deleteSavedConversation(id) {
  if (!currentSession || !sb || !id) return;

  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي قبل حذف المحادثة.');
    return;
  }

  const conversation = savedConversations.find(item => item.id === id);
  if (!conversation) {
    showNotice('تعذر العثور على المحادثة. حدّث القائمة وحاول مجدداً.');
    return;
  }

  if (!confirm('هل تريد حذف هذه المحادثة نهائياً؟ لا يمكن التراجع عن الحذف.')) {
    return;
  }

  // ألغِ أي تحميل جارٍ للمحادثة بعد تأكيد الحذف فقط.
  if (currentConversationId === id) openConversationRequest++;

  try {
    const { error } = await sb
      .from('conversations')
      .delete()
      .eq('id', id)
      .eq('user_id', getCurrentUserId());

    if (error) throw error;

    // تنظيف الملفات دون تعطيل الواجهة إذا فشل
    await removeConversationFiles(id);

    if (currentConversationId === id) {
      currentConversationId = null;

      messages = [];
      conversationHistory = [];
    }

    await loadSavedConversations(false);

    render();

    showNotice('تم حذف المحادثة.');

  } catch (error) {
    showNotice(
      'تعذر حذف المحادثة: ' + error.message
    );
  }
}

async function renameConversation(id) {
  if (!currentSession || !sb || !id) return;

  const conversation = savedConversations.find(item => item.id === id);
  if (!conversation) {
    showNotice('تعذر العثور على المحادثة. حدّث القائمة وحاول مجدداً.');
    return;
  }

  const value = prompt('اكتب الاسم الجديد (حتى 80 حرفاً):', conversation.title || '');
  if (value === null) return;

  const title = value.trim().slice(0, 80);
  if (!title) {
    showNotice('اكتب اسماً صحيحاً.');
    return;
  }
  if (title === String(conversation.title || '').trim()) return;

  const userId = getCurrentUserId();
  try {
    const { data, error } = await sb
      .from('conversations')
      .update({
        title,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select('id,title,created_at,updated_at,is_pinned,is_archived')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('لم يتم العثور على المحادثة أو لا تملك صلاحية تعديلها.');

    if (getCurrentUserId() !== userId) return;
    savedConversations = savedConversations.map(item => item.id === id ? data : item);
    render();
    showNotice('تم تغيير اسم المحادثة.');
  } catch (error) {
    console.error('Rename conversation:', error);
    showNotice('تعذرت إعادة التسمية: ' + (error.message || 'خطأ غير معروف'));
  }
}

async function deleteAllConversations() {
  if (!currentSession || !sb) return;
  openConversationRequest++;

  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي أولاً.');
    return;
  }

  if (!savedConversations.length) {
    showNotice('لا توجد محادثات لحذفها.');
    return;
  }

  if (!confirm(
    'سيتم حذف جميع محادثاتك ومرفقاتها نهائياً. هل أنت متأكد؟'
  )) {
    return;
  }

  try {
    const ids = savedConversations.map(item => item.id);

    const { error } = await sb
      .from('conversations')
      .delete()
      .eq('user_id', getCurrentUserId());

    if (error) throw error;

    // تنظيف ملفات كل محادثة دون تعطيل الواجهة إذا فشل بعضها
    for (const id of ids) {
      await removeConversationFiles(id);
    }

    currentConversationId = null;

    messages = [];
    conversationHistory = [];

    await loadSavedConversations(false);

    render();

    showNotice('تم حذف المحادثات المحفوظة.');

  } catch (error) {
    showNotice(
      'تعذر حذف المحادثات: ' + error.message
    );
  }
}

/* ==========================================
   10. البحث في المحادثات
========================================== */

function getFilteredConversations(includeArchived = false) {
  const terms = getConversationSearchTerms(conversationSearch);
  const conversations = savedConversations.filter(item => {
    if (Boolean(item.is_archived) !== Boolean(includeArchived)) return false;
    if (!terms.length) return true;
    const title = normalizeArabicSearchText(item.title || '');
    const titleMatches = terms.every(term => title.includes(term));
    return titleMatches || Boolean(conversationSearchMatchIds && conversationSearchMatchIds.has(item.id));
  });
  if (terms.length) {
    return conversations.map((item, index) => {
      const title = normalizeArabicSearchText(item.title || '');
      const titleCoverage = terms.filter(term => title.includes(term)).length;
      const contentScore = conversationSearchScores?.get(item.id) || 0;
      const updatedAt = item.updated_at ? Date.parse(item.updated_at) : 0;
      return { item, index, score: titleCoverage * 4 + contentScore, updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0 };
    }).sort((a,b) => (b.score-a.score)||(b.updatedAt-a.updatedAt)||(a.index-b.index)).map(entry=>entry.item);
  }
  return conversations.sort((a,b) =>
    Number(Boolean(b.is_pinned))-Number(Boolean(a.is_pinned)) ||
    (Date.parse(b.updated_at || 0)-Date.parse(a.updated_at || 0))
  );
}
function formatConversationActivityDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ar-JO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

function getConversationSearchExcerpt(conversationId) {
  if (!conversationSearch.trim()) return '';
  const excerpt = conversationSearchExcerpts.get(conversationId);
  return excerpt ? String(excerpt).slice(0, 190) : '';
}

function normalizeArabicSearchText(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئىيی]/g, 'ي')
    .replace(/[ک]/g, 'ك')
    .toLocaleLowerCase();
}

function getConversationSearchTerms(value) {
  return [...new Set(normalizeArabicSearchText(value).trim().split(/\s+/).filter(Boolean))].slice(0, 8);
}

function buildArabicSearchPattern(query) {
  const normalized = [...normalizeArabicSearchText(query).trim()];
  if (!normalized.length) return '';
  const parts = normalized.map(character => {
    if (/[اويك]/.test(character)) return '_';
    if (/[\\%_]/.test(character)) return '\\' + character;
    return character;
  });
  return '%' + parts.join('%') + '%';
}

function findArabicSearchMatch(source, query) {
  const original = String(source || '');
  const normalizedQuery = normalizeArabicSearchText(query).trim();
  if (!original || !normalizedQuery) return null;
  let normalizedSource = '';
  const offsets = [];
  let originalOffset = 0;
  for (const character of original) {
    const nextOffset = originalOffset + character.length;
    const normalizedCharacter = normalizeArabicSearchText(character);
    for (let index = 0; index < normalizedCharacter.length; index++) {
      normalizedSource += normalizedCharacter[index];
      offsets.push({ start: originalOffset, end: nextOffset });
    }
    originalOffset = nextOffset;
  }
  const foundAt = normalizedSource.indexOf(normalizedQuery);
  if (foundAt < 0) return null;
  const first = offsets[foundAt];
  const last = offsets[foundAt + normalizedQuery.length - 1];
  return first && last ? { start: first.start, end: last.end } : null;
}

function findAllArabicSearchMatches(source, terms) {
  const original = String(source || '');
  const normalizedSource = [];
  const offsets = [];
  let originalOffset = 0;
  for (const character of original) {
    const nextOffset = originalOffset + character.length;
    const normalizedCharacter = normalizeArabicSearchText(character);
    for (let index = 0; index < normalizedCharacter.length; index++) {
      normalizedSource.push(normalizedCharacter[index]);
      offsets.push({ start: originalOffset, end: nextOffset });
    }
    originalOffset = nextOffset;
  }
  const normalized = normalizedSource.join('');
  const ranges = [];
  for (const term of terms || []) {
    const query = normalizeArabicSearchText(term).trim();
    if (!query) continue;
    let from = 0;
    while (from <= normalized.length - query.length) {
      const at = normalized.indexOf(query, from);
      if (at < 0) break;
      const first = offsets[at];
      const last = offsets[at + query.length - 1];
      if (first && last) ranges.push({ start: first.start, end: last.end, term });
      from = at + Math.max(1, query.length);
    }
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  return ranges.filter((range, index) =>
    !ranges.slice(0, index).some(previous => range.start < previous.end && range.end > previous.start)
  );
}

function findArabicSearchMatches(source, terms) {
  const matches = [];
  for (const term of terms || []) {
    const range = findArabicSearchMatch(source, term);
    if (range) matches.push(range);
  }
  return matches.sort((a, b) => a.start - b.start);
}

function renderHighlightedConversationTitle(value) {
  const title = String(value || 'محادثة');
  const terms = getConversationSearchTerms(conversationSearch);
  if (!terms.length) return escapeHtml(title);
  const ranges = findAllArabicSearchMatches(title, terms);
  if (!ranges.length) return escapeHtml(title);
  let output = '';
  let cursor = 0;
  ranges.forEach(range => {
    if (range.start < cursor) return;
    output += escapeHtml(title.slice(cursor, range.start));
    output += '<mark class="search-match-highlight">' + escapeHtml(title.slice(range.start, range.end)) + '</mark>';
    cursor = range.end;
  });
  output += escapeHtml(title.slice(cursor));
  return output;
}

function renderConversationSearchExcerpt(conversationId, className) {
  const excerpt = getConversationSearchExcerpt(conversationId);
  const terms = getConversationSearchTerms(conversationSearch);
  if (!excerpt || !terms.length) return '';
  const ranges = findAllArabicSearchMatches(excerpt, terms);
  if (!ranges.length) return '<span class="' + className + '">' + escapeHtml(excerpt) + '</span>';
  let output = '';
  let cursor = 0;
  ranges.forEach(range => {
    if (range.start < cursor) return;
    output += escapeHtml(excerpt.slice(cursor, range.start));
    output += '<mark class="search-match-highlight">' + escapeHtml(excerpt.slice(range.start, range.end)) + '</mark>';
    cursor = range.end;
  });
  output += escapeHtml(excerpt.slice(cursor));
  return '<span class="' + className + '">' + output + '</span>';
}

function buildConversationSearchExcerpt(content, terms) {
  const source = String(content || '').replace(/\s+/g, ' ').trim();
  if (!source || !terms?.length) return '';
  const occurrences = terms.map(term => findAllArabicSearchMatches(source, [term]));
  if (occurrences.some(matches => !matches.length)) return '';

  // اختر أقرب مجموعة مواضع تضم كل كلمات البحث بدلاً من أول ظهور لكل كلمة.
  const events = occurrences.flatMap((matches, termIndex) =>
    matches.map(range => ({ ...range, termIndex }))
  ).sort((a, b) => a.start - b.start || a.end - b.end);
  const counts = new Array(terms.length).fill(0);
  let covered = 0;
  let left = 0;
  let best = null;
  for (let right = 0; right < events.length; right++) {
    const event = events[right];
    if (counts[event.termIndex]++ === 0) covered++;
    while (covered === terms.length && left <= right) {
      const first = events[left];
      const last = events[right];
      const span = last.end - first.start;
      if (!best || span < best.span) best = { start: first.start, end: last.end, span };
      if (--counts[first.termIndex] === 0) covered--;
      left++;
    }
  }
  if (!best) return '';
  const start = Math.max(0, best.start - 72);
  const end = Math.min(source.length, best.end + 110);
  return (start > 0 ? '…' : '') + source.slice(start, end).trim() + (end < source.length ? '…' : '');
}

function renderHistoryItems() {
  const conversations = getFilteredConversations();

  if (conversationSearchLoading) {
    return `
      <div class="history-empty-state history-search-status" role="status" aria-live="polite">
        <span class="history-search-spinner" aria-hidden="true"></span>
        <strong>جارٍ البحث في محادثاتك...</strong>
        <p>نبحث في عناوين المحادثات ومحتوى الرسائل المحفوظة.</p>
      </div>
    `;
  }

  if (conversationSearchError && conversationSearch.trim()) {
    return `
      <div class="history-empty-state history-search-status" role="alert">
        <span class="history-empty-icon" aria-hidden="true">!</span>
        <strong>تعذر إكمال البحث</strong>
        <p>تحقق من الاتصال ثم حاول مرة أخرى. لم نعتبر تعذر البحث نتيجة فارغة.</p>
        <button type="button" class="history-empty-action" onclick="setConversationSearch(document.querySelector('.history-search input')?.value || '')">إعادة المحاولة</button>
      </div>
    `;
  }

  const searchSummary = conversationSearch.trim() ? `
    <div class="history-search-summary" role="status" aria-live="polite">
      <strong>${conversations.length} محادثة مطابقة</strong>
      <span>${conversationSearchMessageCount} رسالة تطابق جميع كلمات البحث</span>
    </div>` : '';

  if (!conversations.length) {
    return `
      <div class="history-empty-state">
        <span class="history-empty-icon" aria-hidden="true">◌</span>
        <strong>${conversationSearch.trim() ? 'لا توجد نتائج مطابقة' : 'ابدأ أول محادثة لك'}</strong>
        <p>${conversationSearch.trim() ? 'جرّب البحث بكلمات مختلفة.' : 'ستظهر محادثاتك المحفوظة هنا لتتمكن من الرجوع إليها.'}</p>
        ${conversationSearch.trim() ? '<button type="button" class="history-empty-action" onclick="setConversationSearch(\'\')">مسح البحث</button>' : '<button type="button" class="history-empty-action" onclick="startNewChat()">ابدأ محادثة جديدة</button>'}
      </div>
    `;
  }

  return searchSummary + conversations.map(item => `
    <div class="history-card">
      <button class="history-card-main" onclick="openSavedConversation('${escapeHtml(item.id)}')">
        <span class="history-icon">▤</span>
        <span>
          <strong>${renderHighlightedConversationTitle(item.title || 'محادثة جديدة')}</strong>
          <small class="history-card-date">${conversationSearch.trim() ? 'آخر نشاط · ' : ''}${escapeHtml(formatConversationActivityDate(item.updated_at))}</small>
        ${getConversationSearchExcerpt(item.id) ? renderConversationSearchExcerpt(item.id, 'history-search-excerpt') : ''}
        </span>
      </button>
      <details class="history-card-menu">
        <summary aria-label="خيارات المحادثة" title="خيارات المحادثة">⋯</summary>
        <div class="history-card-menu-popover">
          <button type="button" onclick="renameConversation('${escapeHtml(item.id)}')">إعادة تسمية</button>
          <button type="button" class="item-delete" onclick="deleteSavedConversation('${escapeHtml(item.id)}')">حذف</button>
        </div>
      </details>
    </div>
  `).join('');
}

function renderSidebarSearchResults() {
  const all = getFilteredConversations();
  const query = conversationSearch.trim();
  if (conversationSearchLoading) {
    return '<div class="sidebar-empty sidebar-search-status" role="status"><span class="sidebar-search-status-icon" aria-hidden="true"></span><span>جارٍ البحث في الرسائل...</span></div>';
  }
  if (conversationSearchError && query) {
    return '<div class="sidebar-empty sidebar-search-status sidebar-search-feedback" role="alert"><span>تعذر إكمال البحث.</span><button type="button" onclick="retryConversationSearch()">إعادة المحاولة</button></div>';
  }
  const visible = sidebarShowAll ? all : all.slice(0, 8);
  const summary = query ? `<div class="sidebar-search-summary" role="status" aria-live="polite"><strong>${all.length} محادثة</strong><span>${conversationSearchMessageCount} رسالة مطابقة</span></div>` : '';
  if (visible.length) return summary + visible.map(item => `
    <div class="sidebar-item${item.is_pinned ? ' sidebar-item-pinned' : ''}${item.id === currentConversationId ? ' sidebar-item-active' : ''}" data-conversation-id="${escapeHtml(item.id)}">
      <button class="sidebar-item-open" aria-current="${item.id === currentConversationId ? 'page' : 'false'}" aria-label="فتح المحادثة: ${escapeHtml(item.title || 'محادثة')}" title="${escapeHtml(item.title || 'محادثة')}" onclick="openSavedConversation('${escapeHtml(item.id)}')">
        <span class="sidebar-conversation-glyph kelma-icon kelma-icon-chat" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="icon-line" d="M6 7.5h20v14H15l-6 5v-5H6z"/><path class="icon-line icon-detail" d="M11 13h10M11 17h7"/><path class="icon-spark" d="m23 4 1.2 2.8L27 8l-2.8 1.2L23 12l-1.2-2.8L19 8l2.8-1.2z"/></svg></span>
        <span class="sidebar-item-copy">
          <span class="sidebar-item-title">${renderHighlightedConversationTitle(item.title || 'محادثة')}${item.is_pinned ? ' <span class="conversation-pin-mark" aria-label="محادثة مثبتة" title="محادثة مثبتة">📌</span>' : ''}</span>
          ${query ? '<small class="sidebar-item-date">آخر نشاط · ' + escapeHtml(formatConversationActivityDate(item.updated_at) || 'غير محدد') + '</small>' : ''}
          ${getConversationSearchExcerpt(item.id) ? renderConversationSearchExcerpt(item.id, 'sidebar-search-excerpt') : ''}
        </span>
      </button>
      <details class="sidebar-item-menu">
        <summary aria-label="خيارات المحادثة" title="خيارات المحادثة">⋯</summary>
        <div class="sidebar-item-menu-popover">
          <button type="button" onclick="renameConversation('${escapeHtml(item.id)}')">إعادة تسمية</button>
          <button type="button" class="item-delete" onclick="deleteSavedConversation('${escapeHtml(item.id)}')">حذف</button>
        </div>
      </details>
    </div>`).join('');
  if (query) {
    return summary + '<div class="sidebar-empty sidebar-search-status sidebar-search-feedback" role="status"><span class="sidebar-search-empty-icon" aria-hidden="true">⌕</span><strong>لم نعثر على محادثات مطابقة</strong><span class="sidebar-search-empty-hint">جرّب كلمات مختلفة أو اختصر عبارة البحث.</span><button type="button" onclick="clearConversationSearch()">مسح البحث والعودة للمحادثات</button></div>';
  }
  return '<div class="sidebar-empty sidebar-search-status">لا توجد محادثات محفوظة بعد.</div>';
}

function clearConversationSearch() {
  conversationSearchComposing = false;
  if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);
  conversationSearchDebounceTimer = null;
  document.querySelectorAll('.history-search input, .sidebar-search-active input').forEach(input => {
    input.value = '';
  });
  setConversationSearch('');
}

function retryConversationSearch() {
  const input = document.querySelector('.sidebar-search-active input, .history-search input');
  setConversationSearch(input ? input.value : conversationSearch);
}

function beginConversationSearchComposition() {
  conversationSearchComposing = true;
  if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);
  conversationSearchDebounceTimer = null;
  conversationSearchRequest++;
}

function endConversationSearchComposition(value) {
  conversationSearchComposing = false;
  scheduleConversationSearch(value);
}

function scheduleConversationSearch(value) {
  if (conversationSearchComposing) return;
  conversationSearch = value || '';
  if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);

  // أوقف أي استجابة أقدم فور تغيّر النص، حتى لا تستبدل النتائج الجديدة بنتائج متأخرة.
  conversationSearchRequest++;
  const hasQuery = Boolean(getConversationSearchTerms(conversationSearch).length);
  const pending = hasQuery && Boolean(currentSession && sb && savedConversations.length);
  document.querySelectorAll('.history-search, .sidebar-search-active').forEach(container => {
    container.classList.toggle('search-pending', pending);
    container.setAttribute('aria-busy', String(pending));
  });

  // لا نعيد رسم حقل الكتابة؛ نحدّث النتائج فقط بعد توقف الكتابة لفترة قصيرة.
  conversationSearchDebounceTimer = setTimeout(() => {
    conversationSearchDebounceTimer = null;
    setConversationSearch(conversationSearch);
  }, 280);
}

function handleConversationSearchKeydown(event) {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  clearConversationSearch();
}

function captureSidebarScrollAnchor(container) {
  if (!container) return null;
  const containerTop = container.getBoundingClientRect().top;
  const items = [...container.querySelectorAll('.sidebar-item[data-conversation-id]')];
  const anchor = items.find(item => item.getBoundingClientRect().bottom > containerTop);
  return {
    scrollTop: container.scrollTop,
    id: anchor?.dataset.conversationId || '',
    offset: anchor ? anchor.getBoundingClientRect().top - containerTop : 0
  };
}

function restoreSidebarScrollAnchor(container, anchor) {
  if (!container || !anchor) return;
  const item = anchor.id
    ? [...container.querySelectorAll('.sidebar-item[data-conversation-id]')]
        .find(candidate => candidate.dataset.conversationId === anchor.id)
    : null;
  if (item) {
    const currentOffset = item.getBoundingClientRect().top - container.getBoundingClientRect().top;
    container.scrollTop += currentOffset - anchor.offset;
    return;
  }
  container.scrollTop = Math.min(anchor.scrollTop, Math.max(0, container.scrollHeight - container.clientHeight));
}

async function setConversationSearch(value) {
  conversationSearch = value || '';
  const query = conversationSearch.trim();
  const terms = getConversationSearchTerms(query);
  const requestId = ++conversationSearchRequest;
  conversationSearchMatchIds = null;
  conversationSearchExcerpts = new Map();
  conversationSearchScores = new Map();
  conversationSearchMessageCount = 0;
  conversationSearchLoading = Boolean(terms.length && currentSession && sb && savedConversations.length);
  conversationSearchError = false;

  const updateVisibleSearch = () => {
    document.querySelectorAll('.history-search, .sidebar-search-active').forEach(container => {
      container.classList.toggle('search-pending', conversationSearchLoading);
      container.setAttribute('aria-busy', String(conversationSearchLoading));
    });
    const sidebar = document.querySelector('.sidebar-conversations');
    if (sidebar) {
      sidebar.setAttribute('aria-busy', String(conversationSearchLoading));
      const sidebarAnchor = captureSidebarScrollAnchor(sidebar);
      sidebar.innerHTML = renderSidebarSearchResults();
      requestAnimationFrame(() => restoreSidebarScrollAnchor(sidebar, sidebarAnchor));
      const more = document.querySelector('.sidebar-more-button');
      const count = getFilteredConversations().length;
      if (more) {
        more.hidden = conversationSearchLoading || conversationSearchError || count <= 8;
        more.innerHTML = (sidebarShowAll ? 'عرض أقل' : 'عرض المزيد') + ' <span aria-hidden="true">⌄</span>';
        more.setAttribute('aria-expanded', String(sidebarShowAll));
      }
    }
    const historyList = document.querySelector('.history-list');
    if (historyList) {
      historyList.setAttribute('aria-busy', String(conversationSearchLoading));
      const historyScrollTop = historyList.scrollTop;
      historyList.innerHTML = renderHistoryItems();
      historyList.scrollTop = historyScrollTop;
    }
  };

  updateVisibleSearch();

  if (terms.length && currentSession && sb) {
    const ids = savedConversations.map(item => item.id);
    if (ids.length) {
      try {
        const matches = new Set();
        const scores = new Map();
        let matchedMessages = 0;
        const pageSize = 100;
        let offset = 0;
        const patterns = terms.map(term => buildArabicSearchPattern(term));

        while (true) {
          let request = sb.from('messages')
            .select('conversation_id,content')
            .in('conversation_id', ids)
            .order('id', { ascending: true });
          patterns.forEach(pattern => { request = request.ilike('content', pattern); });
          const { data, error } = await request.range(offset, offset + pageSize - 1);

          if (error) throw error;
          if (requestId !== conversationSearchRequest) return;
          (data || []).forEach(row => {
            if (!row.conversation_id) return;
            const matchedTerms = terms.filter(term => findArabicSearchMatch(row.content, term));
            if (matchedTerms.length !== terms.length) return;
            matchedMessages++;
            matches.add(row.conversation_id);
            scores.set(row.conversation_id, (scores.get(row.conversation_id) || 0) + matchedTerms.length * 2);
            if (!conversationSearchExcerpts.has(row.conversation_id)) {
              const excerpt = buildConversationSearchExcerpt(row.content, terms);
              if (excerpt) conversationSearchExcerpts.set(row.conversation_id, excerpt);
            }
          });
          if (!data || data.length < pageSize) break;
          offset += data.length;
        }

        if (requestId !== conversationSearchRequest) return;
        conversationSearchMatchIds = matches;
        conversationSearchScores = scores;
        conversationSearchMessageCount = matchedMessages;
      } catch (error) {
        console.warn('Conversation content search error:', error);
        if (requestId === conversationSearchRequest) conversationSearchError = true;
      }
    }
  }

  if (requestId !== conversationSearchRequest) return;
  conversationSearchLoading = false;
  updateVisibleSearch();
}
/* ==========================================
   11. الملفات والمرفقات
========================================== */

const MIME_BY_EXTENSION = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  docx:
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain'
};

function getFileExtension(name) {
  const parts = String(name || '').split('.');

  if (parts.length < 2) return '';

  return parts.pop().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/* نوع الملف الحقيقي: بعض الأجهزة ترجع type فارغاً */
function getFileMime(file) {
  if (file?.type) return file.type;

  return (
    MIME_BY_EXTENSION[getFileExtension(file?.name)] ||
    'application/octet-stream'
  );
}

function isImageFile(file) {
  return getFileMime(file).startsWith('image/');
}

/* يعمل مع ملف أو مع بيانات مرفق محفوظة */
function isImageAttachment(item) {
  if (item?.type?.startsWith('image/')) return true;

  return /\.(jpg|jpeg|png|webp)$/i.test(
    String(item?.name || '')
  );
}

/* تحويل عمود attachments إلى مصفوفة بأمان (jsonb أو نص JSON) */
function normalizeAttachments(value) {
  let result = value;

  for (let i = 0; i < 2; i++) {
    if (typeof result === 'string') {
      try {
        result = JSON.parse(result);
      } catch {
        return [];
      }
    }
  }

  if (!Array.isArray(result)) return [];

  return result.filter(
    item => item && typeof item === 'object'
  );
}

function createAttachmentPreview(file) {
  if (!isImageFile(file)) return null;
  try {
    return URL.createObjectURL(file);
  } catch (error) {
    console.warn('Preview URL error:', error);
    return null;
  }
}

/* رفع مباشر عبر REST بطلب بسيط (بديل إذا فشل رفع المكتبة) */
async function uploadViaRest(file, path, mime) {
  try {
    const { data } = await sb.auth.getSession();

    const token =
      data?.session?.access_token ||
      currentSession?.access_token ||
      SUPABASE_KEY;

    const response = await fetch(
      `${SUPABASE_URL}/storage/v1/object/${ATTACHMENTS_BUCKET}/${encodeURI(path)}`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          'Content-Type': mime,
          'x-upsert': 'false'
        },
        body: file
      }
    );

    if (response.ok) return null;

    const detail = await response.json().catch(() => ({}));

    return new Error(
      (detail.message || detail.error || 'فشل الرفع') +
      ` (${response.status})`
    );

  } catch (error) {
    return new Error(
      (error.message || 'Failed to fetch') +
      ' [REST]' +
      (navigator.onLine === false ? ' — لا يوجد اتصال بالإنترنت' : '')
    );
  }
}

async function uploadSingleAttachment(file, path, mime) {
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    let error = null;

    try {
      const result = await sb.storage
        .from(ATTACHMENTS_BUCKET)
        .upload(path, file, {
          contentType: mime,
          upsert: false
        });

      error = result.error;
    } catch (thrown) {
      error = thrown;
    }

    if (!error) return null;

    // الرفع نجح سابقاً لكن الرد ضاع
    if (/already exists|duplicate/i.test(error.message || '')) {
      return null;
    }

    // فشل شبكة من المكتبة: نجرّب الرفع المباشر
    if (/fetch|network|load failed/i.test(error.message || '')) {
      const restError = await uploadViaRest(file, path, mime);

      if (!restError) return null;

      if (/already exists|duplicate/i.test(restError.message || '')) {
        return null;
      }

      error = restError;
    }

    lastError = error;

    if (attempt === 0) await sleep(700);
  }

  return lastError;
}

/* رفع الصور والمستندات إلى Supabase Storage وإرجاع بياناتها */
async function uploadAttachments(files, conversationId) {
  const uploaded = [];
  const userId = getCurrentUserId();

  for (const file of files) {
    const mime = getFileMime(file);
    const isImage = mime.startsWith('image/');

    const extension =
      getFileExtension(file.name) ||
      (isImage ? 'jpg' : 'bin');

    const path =
      `${userId}/${conversationId}/${makeUniqueId()}.${extension}`;

    const baseInfo = {
      name: file.name,
      type: mime,
      size: file.size,
      icon: getAttachmentIcon(file)
    };

    let uploadFailure = null;

    try {
      uploadFailure = await uploadSingleAttachment(
        file,
        path,
        mime
      );
    } catch (error) {
      uploadFailure = error;
    }

    if (uploadFailure) {
      console.error('Attachment upload error:', uploadFailure);

      uploaded.push({
        ...baseInfo,
        previewUrl: isImage
          ? (attachmentPreviewUrls.get(file) ||
             createAttachmentPreview(file))
          : null,
        uploadError:
          uploadFailure.message || 'خطأ غير معروف'
      });

      continue;
    }

    uploaded.push({
      ...baseInfo,
      path
    });
  }

  return uploaded;
}

function cacheAttachmentUrl(path, url) {
  if (!path || !url) return;

  messages.forEach(message => {
    if (!Array.isArray(message.attachments)) return;

    message.attachments.forEach(attachment => {
      if (attachment.path === path) attachment.url = url;
    });
  });
}

async function requestSignedAttachmentUrl(path) {
  if (!path || !sb) return null;

  try {
    const { data, error } = await sb.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL);

    if (error) {
      console.error('Signed URL error:', error);
      return null;
    }

    return data?.signedUrl || null;
  } catch (error) {
    console.error('Signed URL exception:', error);
    return null;
  }
}

function getCachedAttachmentUrl(path) {
  if (!path) return null;
  const entry = attachmentUrlCache.get(path);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    attachmentUrlCache.delete(path);
    return null;
  }

  return entry.url || null;
}

function rememberAttachmentUrl(path, url) {
  if (!path || !url) return;
  attachmentUrlCache.set(path, {
    url,
    expiresAt: attachmentUrlGuard.expiresAt(SIGNED_URL_TTL, ATTACHMENT_URL_CACHE_MARGIN)
  });
  // حدّ أعلى بسيط يمنع نمو الكاش بلا حدود في الجلسات الطويلة.
  while (attachmentUrlCache.size > 500) {
    const oldestPath = attachmentUrlCache.keys().next().value;
    attachmentUrlCache.delete(oldestPath);
  }
  cacheAttachmentUrl(path, url);
}

async function createSignedAttachmentUrl(path) {
  if (!path || !sb) return null;

  const cached = getCachedAttachmentUrl(path);
  if (cached) return cached;

  const pending = attachmentUrlInflight.get(path);
  if (pending) return pending;

  const generation = attachmentUrlGuard.generation();
  const request = requestSignedAttachmentUrl(path)
    .then(url => {
      if (!attachmentUrlGuard.isCurrent(generation)) return null;
      if (url) rememberAttachmentUrl(path, url);
      return url;
    })
    .finally(() => {
      if (attachmentUrlInflight.get(path) === request) {
        attachmentUrlInflight.delete(path);
      }
    });

  attachmentUrlInflight.set(path, request);
  return request;
}

/* توليد عدة روابط دفعة واحدة مع كاش مؤقت ومنع الطلبات المكررة */
async function createSignedAttachmentUrls(paths) {
  const generation = attachmentUrlGuard.generation();
  const unique = [...new Set((paths || []).filter(Boolean))];
  const map = {};

  if (!unique.length || !sb) return map;

  const waiting = [];
  const uncached = [];

  unique.forEach(path => {
    const cached = getCachedAttachmentUrl(path);
    if (cached) {
      map[path] = cached;
      return;
    }

    const pending = attachmentUrlInflight.get(path);
    if (pending) {
      waiting.push(
        pending.then(result => {
          if (!attachmentUrlGuard.isCurrent(generation)) return;
          const url = result?.[path] || null;
          if (url) map[path] = url;
        })
      );
      return;
    }

    uncached.push(path);
  });

  const batchSize = 100;
  for (let index = 0; index < uncached.length; index += batchSize) {
    if (!attachmentUrlGuard.isCurrent(generation)) return {};
    const batch = uncached.slice(index, index + batchSize);
    let resolveBatch;
    const batchPromise = new Promise(resolve => { resolveBatch = resolve; });

    batch.forEach(path => attachmentUrlInflight.set(path, batchPromise));

    const batchResult = {};
    try {
      const { data, error } = await sb.storage
        .from(ATTACHMENTS_BUCKET)
        .createSignedUrls(batch, SIGNED_URL_TTL);

      if (error) throw error;

      (data || []).forEach(item => {
        if (item?.path && item.signedUrl && !item.error) {
          batchResult[item.path] = item.signedUrl;
        }
      });
    } catch (error) {
      console.error('Batch signed URLs error:', error);
    }

    if (!attachmentUrlGuard.isCurrent(generation)) {
      resolveBatch({});
      batch.forEach(path => {
        if (attachmentUrlInflight.get(path) === batchPromise) {
          attachmentUrlInflight.delete(path);
        }
      });
      return {};
    }

    // المسارات التي فشلت في الدفعة تحصل على محاولة فردية.
    for (const path of batch) {
      if (!attachmentUrlGuard.isCurrent(generation)) break;
      let url = batchResult[path] || null;
      if (!url) url = await requestSignedAttachmentUrl(path);
      if (!attachmentUrlGuard.isCurrent(generation)) break;
      if (url) {
        batchResult[path] = url;
        rememberAttachmentUrl(path, url);
        map[path] = url;
      }
    }

    if (attachmentUrlGuard.isCurrent(generation)) resolveBatch(batchResult);
    else resolveBatch({});

    batch.forEach(path => {
      if (attachmentUrlInflight.get(path) === batchPromise) {
        attachmentUrlInflight.delete(path);
      }
    });
  }

  if (waiting.length) await Promise.all(waiting);
  return attachmentUrlGuard.isCurrent(generation) ? map : {};
}

/* إعادة المحاولة دون فقدان بيانات المرفق أو المحادثة */
async function refreshAttachmentImage(img) {
  if (!img) return;

  const path = img.dataset.path;
  if (!path) {
    markAttachmentImageBroken(img);
    return;
  }

  if (img.dataset.retried === '1') {
    markAttachmentImageBroken(img);
    return;
  }

  img.dataset.retried = '1';
  // فشل تحميل الصورة يعني أن الرابط المخزن قد يكون منتهياً أو غير قابل للوصول.
  attachmentUrlCache.delete(path);

  const url = await createSignedAttachmentUrl(path);
  if (!url) {
    markAttachmentImageBroken(img);
    return;
  }

  rememberAttachmentUrl(path, url);
  img.src = url;

  const link = img.closest('a');
  if (link) link.href = url;
}

function markAttachmentImageBroken(img) {
  const path = img?.dataset?.path || '';
  const holder = img?.closest('a') || img;
  if (!holder?.parentNode) return;

  const box = document.createElement('div');
  box.className = 'message-attachment-file attachment-recovery';
  box.dataset.path = path;

  const label = document.createElement('span');
  label.textContent = (img.alt || 'صورة مرفقة') + ' — تعذر تحميل المعاينة';

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'attachment-retry-button';
  retry.textContent = 'إعادة المحاولة';
  retry.disabled = !path;
  retry.addEventListener('click', () => retryAttachmentImageFromButton(retry));

  box.append(label, retry);
  holder.replaceWith(box);
}

async function retryAttachmentImageFromButton(button) {
  const box = button?.closest('.attachment-recovery');
  const path = box?.dataset?.path;
  if (!box || !path || button.disabled) return;

  button.disabled = true;
  button.textContent = 'جارٍ إعادة التحميل…';
  attachmentUrlCache.delete(path);

  let url = null;
  // محاولتان قصيرتان تفصل بينهما مهلة، مع إبقاء زر المحاولة عند استمرار الانقطاع.
  for (let attempt = 0; attempt < 2 && !url; attempt++) {
    url = await requestSignedAttachmentUrl(path);
    if (!url && attempt === 0) await sleep(900);
  }

  if (!url) {
    button.disabled = false;
    button.textContent = 'حاول مرة أخرى';
    return;
  }

  rememberAttachmentUrl(path, url);

  const link = document.createElement('a');
  link.className = 'message-attachment-image';
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const image = document.createElement('img');
  image.src = url;
  image.dataset.path = path;
  image.alt = 'صورة مرفقة';
  image.loading = 'lazy';
  image.addEventListener('error', () => refreshAttachmentImage(image));

  link.appendChild(image);
  box.replaceWith(link);
}

/* تحميل الصور التي لا تملك رابطاً بعد الرسم */
async function hydratePendingAttachmentImages() {
  if (!view) return;

  const images = Array.from(
    view.querySelectorAll('img[data-path]')
  ).filter(img => !img.getAttribute('src'));

  if (!images.length) return;

  const map = await createSignedAttachmentUrls(
    images.map(img => img.dataset.path)
  );

  images.forEach(img => {
    const url = map[img.dataset.path];

    if (!url) {
      markAttachmentImageBroken(img);
      return;
    }

    rememberAttachmentUrl(img.dataset.path, url);

    img.src = url;

    const link = img.closest('a');

    if (link) link.href = url;
  });
}

function formatAttachmentSize(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return '';
  if (size < 1024) return size + ' B';
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
  return (size / (1024 * 1024)).toFixed(1) + ' MB';
}

function renderMessageAttachments(attachments) {
  const list = normalizeAttachments(attachments);
  if (!list.length) return '';

  return `
    <div class="message-attachments">
      ${list.map(item => {
        const path = item.path || '';
        const name = item.name || 'ملف مرفق';
        const size = formatAttachmentSize(item.size);
        const extractedText = String(item.extractedText || '').trim();
        const extractedPreview = extractedText.slice(0, 4000);
        const extractionDetails = extractedText
          ? '<details class="attachment-extracted-text"><summary>عرض النص المستخرج</summary><pre>' + escapeHtml(extractedPreview) + (extractedText.length > 4000 ? '\n\n… تم اختصار المعاينة.' : '') + '</pre></details>'
          : '';
        const uploadStatus = item.uploadError
          ? '<small class="attachment-status attachment-status-error">تعذر حفظ الملف في التخزين</small>'
          : path
            ? '<small class="attachment-status attachment-status-success">تم حفظ الملف</small>'
            : '<small class="attachment-status">الرابط غير متاح</small>';
        const downloadAction = path
          ? `<button type="button" class="attachment-download-button" onclick="downloadStoredAttachment(decodeURIComponent('${safeInlineValue(path)}'),decodeURIComponent('${safeInlineValue(name)}'))" aria-label="تنزيل ${escapeHtml(name)}">تنزيل</button>`
          : '';
        const meta = size ? `<small class="attachment-file-size">${escapeHtml(size)}</small>` : '';

        if (isImageAttachment(item) && (item.url || item.previewUrl || path)) {
          const imageUrl = item.url || item.previewUrl || '';
          return `
            <div class="attachment-item attachment-image-item">
              <a class="message-attachment-image"
                href="${escapeHtml(imageUrl || '#')}"
                target="_blank" rel="noopener noreferrer">
                <img
                  ${imageUrl ? `src="${escapeHtml(imageUrl)}"` : ''}
                  data-path="${escapeHtml(path)}"
                  alt="${escapeHtml(name)}"
                  loading="lazy"
                  onerror="refreshAttachmentImage(this)">
              </a>
              <div class="attachment-item-footer">
                <span class="attachment-item-name">${escapeHtml(name)}</span>
                ${meta}
                ${uploadStatus}
                ${downloadAction}
                ${extractionDetails}
              </div>
            </div>
          `;
        }

        const fileCard = item.url
          ? `<a class="message-attachment-file" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"><span class="attachment-file-icon">${escapeHtml(item.icon || '📄')}</span><span class="attachment-file-name-text">${escapeHtml(name)}</span><span class="attachment-file-open" aria-hidden="true">↗</span></a>`
          : `<div class="message-attachment-file attachment-unavailable"><span class="attachment-file-icon">${escapeHtml(item.icon || '📄')}</span><span class="attachment-file-name-text">${escapeHtml(name)}</span><small>الرابط غير جاهز</small></div>`;

        return `
          <div class="attachment-item attachment-document-item">
            ${fileCard}
            <div class="attachment-item-footer">
              ${meta}
              ${uploadStatus}
              ${downloadAction}
              ${extractionDetails}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/* تنزيل آمن للمرفقات الخاصة مع تجديد الرابط عند انتهاء صلاحيته */
async function downloadStoredAttachment(path, fileName) {
  if (!path) {
    showNotice('مسار الملف غير متوفر.');
    return;
  }

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt > 0) attachmentUrlCache.delete(path);
      const url = await createSignedAttachmentUrl(path);
      if (!url) throw new Error('تعذر إنشاء رابط آمن للملف.');

      const response = await fetch(url);
      if (!response.ok) {
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          attachmentUrlCache.delete(path);
          throw new Error('انتهت صلاحية الرابط أو تعذر الوصول إلى الملف.');
        }
        throw new Error('فشل تنزيل الملف (' + response.status + ').');
      }

      const blob = await response.blob();
      if (!blob.size) throw new Error('الملف الذي تم استلامه فارغ.');

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = String(fileName || 'attachment').replace(/[\\/]/g, '_');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
      showNotice('بدأ تنزيل الملف.');
      return;
    } catch (error) {
      lastError = error;
      if (attempt === 0) await sleep(500);
    }
  }

  console.error('Attachment download error:', lastError);
  showNotice(lastError?.message || 'تعذر تنزيل الملف. حاول مرة أخرى.');
}

function getAttachmentIcon(file) {
  const name = String(file?.name || '').toLowerCase();

  if (file?.type?.startsWith('image/') || isImageAttachment(file)) {
    return '🖼️';
  }

  if (name.endsWith('.pdf')) {
    return '📕';
  }

  if (name.endsWith('.docx')) {
    return '📘';
  }

  return '📄';
}

/* نسخ الملف إلى ذاكرة الصفحة فور اختياره.
   ملفات المعرض/الكاميرا على الهاتف قد تصبح غير قابلة للقراءة
   بعد الانتظار، فيفشل الرفع لاحقاً بالخطأ Failed to fetch */
async function toMemoryFile(file) {
  try {
    const buffer = await file.arrayBuffer();

    return new File(
      [buffer],
      file.name,
      {
        type: getFileMime(file),
        lastModified: file.lastModified || Date.now()
      }
    );
  } catch (error) {
    console.warn('Memory copy error:', error);
    return file;
  }
}

async function addSelectedFiles(fileList) {
  if (!requireSignedInForAttachments() || isSending || isPreparingAttachments) return;
  const incoming = Array.from(fileList || []);
  if (!incoming.length) return;

  isPreparingAttachments = true;
  closeAttachmentMenu();
  render();

  let added = 0;
  let skipped = 0;
  const rejectionReasons = [];
  try {
    for (const original of incoming) {
      if (selectedFiles.length >= MAX_FILES) {
        skipped++;
        rejectionReasons.push('يمكنك إرفاق 5 ملفات كحد أقصى. أزل ملفاً لإضافة المزيد.');
        break;
      }

      const allowed = /\.(jpg|jpeg|png|webp|pdf|docx|txt|xlsx|xls)$/i;
      if (!allowed.test(original.name || '')) {
        skipped++;
        rejectionReasons.push('نوع الملف غير مدعوم: ' + (original.name || 'ملف بدون اسم'));
        continue;
      }

      if (!original.size) {
        skipped++;
        rejectionReasons.push('الملف فارغ: ' + original.name);
        continue;
      }

      if (original.size > MAX_FILE_SIZE) {
        skipped++;
        rejectionReasons.push('حجم الملف "' + original.name + '" يتجاوز الحد المسموح (15 ميغابايت).');
        continue;
      }

      const duplicate = selectedFiles.some(item =>
        item.name === original.name && item.size === original.size
      );
      if (duplicate) {
        skipped++;
        continue;
      }

      try {
        const file = await toMemoryFile(original);
        if (isImageFile(file)) {
          const previewUrl = createAttachmentPreview(file);
          if (previewUrl) attachmentPreviewUrls.set(file, previewUrl);
        }
        selectedFiles.push(file);
        added++;
        render();
      } catch (error) {
        skipped++;
        console.error('Attachment preparation failed:', error);
        rejectionReasons.push('تعذّر تجهيز الملف: ' + original.name);
      }
    }
  } finally {
    isPreparingAttachments = false;
    render();
  }

  const notices = [];
  if (added) notices.push('تم تجهيز ' + added + ' مرفق' + (added > 1 ? 'ات' : '') + ' بنجاح.');
  if (rejectionReasons.length) notices.push(...rejectionReasons);
  if (!added && skipped && !rejectionReasons.length) {
    notices.push('هذا الملف مرفق مسبقاً.');
  }
  if (notices.length) showNotice(notices.join(' '));
}
function revokeAttachmentPreview(file) {
  if (!file) return;

  const previewUrl = attachmentPreviewUrls.get(file);
  if (!previewUrl) return;

  try {
    URL.revokeObjectURL(previewUrl);
  } catch (error) {
    console.warn('Preview cleanup error:', error);
  }

  attachmentPreviewUrls.delete(file);
}

function clearSelectedFiles() {
  selectedFiles.forEach(revokeAttachmentPreview);
  selectedFiles = [];

  // السماح باختيار الملف نفسه مرة أخرى على الهاتف.
  if (picker) picker.value = '';
  if (cameraPicker) cameraPicker.value = '';
  if (galleryPicker) galleryPicker.value = '';
}

function removeSelectedFile(index) {
  const numericIndex = Number(index);
  if (!Number.isInteger(numericIndex) || numericIndex < 0 || numericIndex >= selectedFiles.length) {
    return;
  }

  const [file] = selectedFiles.splice(numericIndex, 1);
  revokeAttachmentPreview(file);

  // إعادة رسم المعاينة فقط بعد تحديث القائمة؛ لا حاجة لتحديث الصفحة.
  render();
}


function renderSelectedAttachments() {
  if (!selectedFiles.length && !isPreparingAttachments) return '';
  const totalBytes = selectedFiles.reduce((sum, file) => sum + (file.size || 0), 0);
  const totalLabel = totalBytes >= 1024 * 1024
    ? (totalBytes / (1024 * 1024)).toFixed(1) + ' MB'
    : Math.max(1, Math.round(totalBytes / 1024)) + ' KB';

  return `
    <div class="selected-attachments" aria-live="polite">
      <div class="attachment-summary">
        <strong>المرفقات</strong>
        <span>${selectedFiles.length}/${MAX_FILES} ملفات · ${totalLabel}</span>
      </div>
      ${selectedFiles.map((file, index) => `
        <div class="selected-attachment">
          ${isImageFile(file)
            ? `<img class="selected-attachment-preview" src="${escapeHtml(attachmentPreviewUrls.get(file) || '')}" alt="${escapeHtml(file.name)}">`
            : `<span class="attachment-icon">${getAttachmentIcon(file)}</span>`}
          <div class="attachment-info">
            <span class="attachment-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
            <small>${file.size >= 1024 * 1024 ? (file.size / (1024 * 1024)).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB'}</small>
          </div>
          <div class="selected-attachment-actions"><button type="button" class="attachment-change" data-replace-attachment="${index}" aria-label="تغيير ${escapeHtml(file.name)}" title="تغيير الملف">تغيير</button><button type="button" class="attachment-remove" data-remove-attachment="${index}" aria-label="إزالة ${escapeHtml(file.name)}" title="إزالة المرفق">×</button></div>
        </div>
      `).join('')}
      ${isPreparingAttachments ? '<div class="attachment-preparing"><span class="attachment-spinner" aria-hidden="true"></span> جارٍ تجهيز المرفقات...</div>' : ''}
    </div>
  `;
}


function toggleAttachmentMenu() {
  if (isSending || isPreparingAttachments) return;
  if (!requireSignedInForAttachments()) return;
  const menu = document.getElementById('attachmentMenu');
  if (menu) {
    closeAttachmentMenu();
    return;
  }

  document.getElementById('attachmentMenuHost')?.insertAdjacentHTML(
    'beforeend',
    `
      <div class="attachment-menu" id="attachmentMenu" role="menu" aria-label="إضافة مرفق">
        <button type="button" role="menuitem" onclick="openCamera()">
          <span class="attachment-menu-icon">📷</span>
          <span><strong>الكاميرا</strong><small>التقط صورة الآن</small></span>
        </button>
        <button type="button" role="menuitem" onclick="openGalleryPicker()">
          <span class="attachment-menu-icon">🖼️</span>
          <span><strong>الصور</strong><small>اختر من معرض الهاتف</small></span>
        </button>
        <button type="button" role="menuitem" onclick="openFilePicker()">
          <span class="attachment-menu-icon">📄</span>
          <span><strong>الملفات</strong><small>PDF و Word و Excel وغيرها</small></span>
        </button>
      </div>
    `
  );
  document.querySelector('.composer-add')?.setAttribute('aria-expanded', 'true');
  document.querySelector('#attachmentMenu button')?.focus();
}

function closeAttachmentMenu() {
  document.getElementById('attachmentMenu')?.remove();
  document.querySelector('.composer-add')?.setAttribute('aria-expanded', 'false');
}

function openFilePicker(replaceIndex = null) {
  if (isSending || !requireSignedInForAttachments()) return;
  replacingAttachmentIndex = replaceIndex === null ? null : Number(replaceIndex);
  closeAttachmentMenu();
  picker?.click();
}

function openGalleryPicker() {
  if (isSending || !requireSignedInForAttachments()) return;
  closeAttachmentMenu();
  galleryPicker.click();
}

function openCamera() {
  if (isSending || !requireSignedInForAttachments()) return;
  closeAttachmentMenu();
  cameraPicker.click();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || '');

      resolve(
        result.split(',')[1] || ''
      );
    };

    reader.onerror = () => {
      reject(new Error('تعذرت قراءة الملف.'));
    };

    reader.readAsDataURL(file);
  });
}

async function prepareImageAttachments(files) {
  const result = [];

  const images = files.filter(item =>
    isImageFile(item)
  );

  for (const file of images) {
    result.push({
      name: file.name,
      mimeType: getFileMime(file),
      data: await fileToBase64(file)
    });
  }

  return result;
}

async function extractDocumentText(files, signal) {
  // تمرير جميع المرفقات؛ يتولى الخادم OCR للصور واستخراج المستندات.
  const documents = files;

  if (!documents.length) return { text: '', files: [] };

  const formData = new FormData();

  documents.forEach(file => {
    formData.append('files', file);
  });

  const response = await fetch(
    `${API_URL}/api/files/extract`,
    {
      method: 'POST',
      headers: await getApiAuthHeaders(),
      body: formData,
      signal
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const uploadError = new Error(
      result.error || 'تعذر قراءة الملفات.'
    );
    uploadError.isFileValidationError = [400, 413, 415, 422].includes(response.status);
    throw uploadError;
  }

  const extractedFiles = Array.isArray(result.files)
    ? result.files.map(file => ({
        name: String(file.name || 'ملف'),
        text: String(file.text || '').slice(0, 50000)
      }))
    : [];
  const combinedText = typeof result.text === 'string'
    ? result.text
    : extractedFiles.map(file => `\n\n--- ${file.name} ---\n${file.text}`).join('');
  return { text: combinedText, files: extractedFiles };
}

/* ==========================================
   12. تنسيق Markdown
========================================== */

function renderMarkdown(content) {
  // بعض الإجابات القديمة حُفظت بعلامات أسطر حرفية وكيانات HTML،
  // لذلك نعيدها إلى نص Markdown طبيعي قبل ترميزه وعرضه.
  const normalizedContent = String(content || '')
    .replace(/\\r\\n|\\n|\\r/g, '\n')
    .replace(/&(?:amp;)?#(x[0-9a-f]+|[0-9]+);/gi, (_, code) => {
      const value = code[0].toLowerCase() === 'x'
        ? parseInt(code.slice(1), 16)
        : parseInt(code, 10);
      try { return Number.isFinite(value) ? String.fromCodePoint(value) : _; }
      catch { return _; }
    })
    // تنظيف خصائص HTML من النص الخام قبل escapeHtml، لأنها قد تكون داخل عنوان رابط Markdown.
    .replace(/target\s*=\s*["']?(?:\\)?_blank["']?\s*[\r\n]+\s*rel\s*=\s*["']?noopener\s+noreferrer["']?\s*(?:\\)?(?:>|&gt;)?\s*/gi, '')
    // تنظيف كل خاصية منفردة أيضاً، لأن بعض السجلات القديمة حفظتها خارج صيغة Markdown.
    .replace(/(?:^|\n)[ \t]*target\s*=\s*["']?(?:\\)?_blank["']?[ \t]*/gim, '\n')
    .replace(/(?:^|\n)[ \t]*rel\s*=\s*["']?noopener\s+noreferrer["']?[ \t]*(?:\\)?(?:>|&gt;)?[ \t]*/gim, '\n')
    .replace(/(?:^|\n)[ \t]*(?:\\)?(?:>|&gt;)[ \t]*(?=\n|$)/gim, '\n')
    // إزالة خصائص فتح الروابط التي قد تكون تسربت إلى نص الإجابة القديمة.
    .replace(/(?:^|\n)\s*target\s*=\s*["']?_blank["']?\s*\n\s*rel\s*=\s*["']?noopener\s+noreferrer["']?\s*&?gt;?\s*/gim, '\n')
    .replace(/\\([\\`*_{}\[\]()#+.\->!])/g, '$1');

  // نحمي روابط Markdown قبل أي تحويل للقوائم أو الأسطر، ثم نعيدها كعناصر HTML آمنة في النهاية.
  const markdownLinks = [];
  const contentWithLinkTokens = normalizedContent.replace(
    /(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, label, rawUrl) => {
      try {
        const parsedUrl = new URL(rawUrl);
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') return label;
        const cleanLabel = String(label)
          .replace(/(?:^|\s)target\s*=\s*["']?(?:\\)?_blank["']?/gi, ' ')
          .replace(/(?:^|\s)rel\s*=\s*["']?noopener\s+noreferrer["']?/gi, ' ')
          .replace(/(?:\\)?(?:&gt;|>)/gi, ' ')
          .trim();
        const index = markdownLinks.push({ label: cleanLabel, url: parsedUrl.href }) - 1;
        return '\uE100L' + index + '\uE101';
      } catch {
        return label;
      }
    }
  );

  let text = escapeHtml(contentWithLinkTokens);

  // نحمي كتل الكود والكود المضمّن من بقية التحويلات
  const codeBlocks = [];
  const inlineCodes = [];

  text = text.replace(
    /```([\w-]*)\n?([\s\S]*?)```/g,
    (_, language, code) => {
      const cleanCode = code.replace(/\n$/, '');

      codeBlocks.push(`
      <div class="code-block">

        <div class="code-header">

          <span>
            ${escapeHtml(language || 'code')}
          </span>

          <button type="button" onclick="copyText(decodeURIComponent('${safeInlineValue(unescapeHtml(cleanCode))}'))">
            نسخ الكود
          </button>

        </div>

        <pre><code>${cleanCode}</code></pre>

      </div>
    `);

      return `\uE000B${codeBlocks.length - 1}\uE001`;
    }
  );

  text = text.replace(
    /`([^`]+)`/g,
    (_, code) => {
      inlineCodes.push(
        `<code class="inline-code">${code}</code>`
      );

      return `\uE000I${inlineCodes.length - 1}\uE001`;
    }
  );

  // توحيد المسافات والأسطر الزائدة خارج الكود حتى لا تظهر فراغات غير مقصودة في المحادثة.
  // كتل الكود والكود المضمن محمية مسبقاً برموز مؤقتة، لذلك تبقى مسافاتها كما هي.
  text = text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  text = text.replace(
    /^### (.+)$/gm,
    '<h3>$1</h3>'
  );

  text = text.replace(
    /^## (.+)$/gm,
    '<h2>$1</h2>'
  );

  text = text.replace(
    /^# (.+)$/gm,
    '<h1>$1</h1>'
  );

  text = text.replace(
    /\*\*(.+?)\*\*/g,
    '<strong>$1</strong>'
  );

  text = text.replace(
    /\*(.+?)\*/g,
    '<em>$1</em>'
  );

  text = text.replace(
    /~~(.+?)~~/g,
    '<del>$1</del>'
  );

  text = text.replace(
    /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, alt, url) => '<figure class="answer-image"><img src="' + url + '" alt="' + alt + '" loading="lazy"><figcaption>' + alt + '</figcaption></figure>'
  );
  // جداول Markdown: دعم المحاذاة والأنابيب المهروبة وتوحيد عدد الخلايا.
  text = text.replace(/(^|\n)(\|[^\n]+\|\n\|[ \t:|\-]+\|(?:\n\|[^\n]+\|?)*)/g, (_, prefix, block) => {
    const rows = block.trim().split('\n').filter(Boolean);
    const cells = row => row.trim().replace(/^\||\|$/g, '')
      .replace(/\\\|/g, '\uE002')
      .split('|').map(cell => cell.trim().replace(/\uE002/g, '|'));
    const headers = cells(rows[0]);
    const separators = cells(rows[1]);
    const alignment = headers.map((_,index) => {
      const cell = separators[index] || '';
      return /^:-+:$/.test(cell) ? 'center' : /^-+:$/.test(cell) ? 'end' : /^:-+$/.test(cell) ? 'start' : '';
    });
    if (!headers.length || !separators.length || !separators.every(cell => /^:?-{3,}:?$/.test(cell))) return prefix + block;
    const alignAttr = index => alignment[index] ? ' style="text-align:' + alignment[index] + '"' : '';
    const headerHtml = headers.map((cell,index) => '<th scope="col"' + alignAttr(index) + '>' + cell + '</th>').join('');
    const bodyHtml = rows.slice(2).map(row => {
      const values = cells(row);
      return '<tr>' + headers.map((_,index) => '<td' + alignAttr(index) + '>' + (values[index] || '') + '</td>').join('') + '</tr>';
    }).join('');
    return prefix + '<div class="answer-table-wrap" role="region" tabindex="0" aria-label="جدول قابل للتمرير أفقياً"><table class="answer-table"><thead><tr>' +
      headerHtml + '</tr></thead><tbody>' + bodyHtml + '</tbody></table></div>';
  });
  text = text.replace(/(^|\n)((?:[-*•]\s+.+(?:\n|$))+)/g, (_, prefix, block) =>
    prefix + '<ul>' + block.trim().split('\n').map(line => '<li>' + line.replace(/^[-*•]\s+/, '') + '</li>').join('') + '</ul>'
  );
  text = text.replace(/(^|\n)((?:\d+[.)]\s+.+(?:\n|$))+)/g, (_, prefix, block) =>
    prefix + '<ol>' + block.trim().split('\n').map(line => '<li>' + line.replace(/^\d+[.)]\s+/, '') + '</li>').join('') + '</ol>'
  );
  text = text.replace(/\n/g, '<br>');

  // إعادة الكود المحمي
  text = text.replace(
    /\uE000I(\d+)\uE001/g,
    (_, index) => inlineCodes[Number(index)] || ''
  );

  text = text.replace(
    /\uE000B(\d+)\uE001/g,
    (_, index) => codeBlocks[Number(index)] || ''
  );

  text = text.replace(
    /\uE100L(\d+)\uE101/g,
    (_, index) => {
      const link = markdownLinks[Number(index)];
      if (!link) return '';
      return '<a href="' + escapeHtml(link.url) + '" target="_blank" rel="noopener noreferrer">' +
        escapeHtml(link.label || link.url) + '</a>';
    }
  );

  return text;
}


// أثناء البث: لا نعيد تفسير الفقرة التي ما زال النموذج يكتبها.
// ننسّق فقط الكتل المكتملة، ونُبقي الكتلة الحالية كنص آمن حتى تكتمل.
function renderStreamingMarkdown(content) {
  const value = String(content || '');
  const blocks = value.split(/\n{2,}/);
  if (blocks.length < 2) {
    return '<span class="streaming-markdown-tail">' + escapeHtml(value) + '</span>';
  }
  const completed = blocks.slice(0, -1).join('\n\n');
  const pending = blocks[blocks.length - 1];
  return renderMarkdown(completed) +
    (pending ? '<div class="streaming-markdown-tail">' + escapeHtml(pending) + '</div>' : '');
}

/* تنسيقات أساسية لمعاينات المرفقات */
(function ensureAttachmentStyles() {
  if (document.getElementById('kelma-attachment-styles')) return;
  const style = document.createElement('style');
  style.id = 'kelma-attachment-styles';
  style.textContent = `
    .selected-attachment-preview{width:48px;height:48px;object-fit:cover;border-radius:10px;flex:0 0 48px}
    .message-attachments{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}
    .message-attachment-image{display:block;max-width:min(240px,65vw);border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.12)}
    .message-attachment-image img{display:block;width:100%;max-height:260px;object-fit:cover}
    .message-attachment-file{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid rgba(255,255,255,.12);border-radius:10px;font-size:12px;color:inherit;text-decoration:none}
  `;
  document.head.appendChild(style);
})();

/* تنسيقات تكميلية للأزرار والبطاقات (يمكن نقلها إلى style.css) */
(function ensureUiStyles() {
  if (document.getElementById('kelma-ui-styles')) return;
  const style = document.createElement('style');
  style.id = 'kelma-ui-styles';
  style.textContent = `
    #view .sidebar-item-menu{display:flex;align-items:center;gap:8px}
    #view .item-action{min-width:40px;min-height:40px;display:inline-flex;align-items:center;justify-content:center;padding:0 10px;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);color:#b8c2d6;font-size:16px;cursor:pointer}
    #view .item-action:hover{background:rgba(255,255,255,.1);color:#fff}
    #view .item-action.item-delete{color:#ff9a9a;border-color:rgba(255,100,100,.25);background:rgba(255,80,80,.07)}
    #view .item-action.item-delete:hover{background:rgba(255,80,80,.16)}
    #view .history-card-actions{display:flex;gap:8px}
    #view .history-card-actions button{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#d5dcec;font:inherit;font-size:13px;cursor:pointer}
    #view .history-card-actions button:last-child{color:#ff9a9a;border-color:rgba(255,100,100,.3);background:rgba(255,80,80,.08)}
    #view .sidebar-footer-button{min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:10px 6px;border-radius:14px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);color:#e6ebf5;font:inherit;font-size:13px;cursor:pointer}
    #view .sidebar-footer-button:hover{background:rgba(255,255,255,.09)}
    #view .danger-button{min-height:46px;padding:0 18px;border-radius:14px;border:1px solid rgba(255,100,100,.35);background:rgba(255,80,80,.1);color:#ff9a9a;font:inherit;font-weight:700;cursor:pointer}
    #view .danger-button:hover{background:rgba(255,80,80,.18)}
    #view .settings-card{display:flex;flex-direction:column;gap:14px;margin-bottom:14px;padding:16px 18px;border-radius:18px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.035)}
    #view .settings-card p{margin:6px 0 0;opacity:.75;line-height:1.7}
    #view .settings-card .primary-button,#view .settings-card .danger-button{width:100%}
    #view .settings-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
    #view .settings-version{padding:6px 12px;border-radius:999px;border:1px solid rgba(196,245,49,.3);background:rgba(196,245,49,.08);color:#d7f56a;font-size:12px;white-space:nowrap}
    #view .account-card{align-items:stretch}
    #view .account-avatar{width:60px;height:60px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#d6ff5a,#b6e91f);color:#0b1020;font-size:24px;font-weight:800}
    #view .account-info{display:flex;flex-direction:column;gap:4px}
    #view .account-email{display:block;font-size:16px;word-break:break-all}
    #view .account-meta{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06)}
    #view .account-meta div{display:flex;justify-content:space-between;gap:10px;font-size:14px}
    #view .account-meta span{opacity:.65}
    #view .chat-suggestions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:20px}
    #view .suggestion-chip{padding:10px 16px;border-radius:999px;border:1px solid rgba(196,245,49,.3);background:rgba(196,245,49,.07);color:#d7f56a;font:inherit;font-size:13px;cursor:pointer}
    #view .suggestion-chip:hover{background:rgba(196,245,49,.15)}
    #view #messageInput{max-height:160px;overflow-y:auto}
  `;
  document.head.appendChild(style);
})();

/* ==========================================
   13. عرض الرسائل
========================================== */

function renderSourceCards(sources) {
  if (!Array.isArray(sources) || !sources.length) return '';
  const seen = new Set();
  const safeSources = sources.map(source => {
    const rawUrl = String(source?.uri || source?.url || '').trim();
    let parsed;
    try { parsed = new URL(rawUrl); } catch { return null; }
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
        parsed.username || parsed.password) return null;

    // احتفظ بالرابط الأصلي للفتح، واستخدم نسخة منفصلة للمقارنة فقط.
    const originalUrl = parsed.href;
    const canonical = new URL(originalUrl);
    canonical.hash = '';
    canonical.hostname = canonical.hostname.toLowerCase().replace(/^www\./, '');
    for (const key of [...canonical.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|srsltid$)/i.test(key)) {
        canonical.searchParams.delete(key);
      }
    }
    canonical.searchParams.sort();
    canonical.pathname = canonical.pathname.replace(/\/{2,}/g, '/');
    const canonicalUrl = canonical.href.replace(/\/$/, '');
    if (seen.has(canonicalUrl)) return null;
    seen.add(canonicalUrl);

    const displayHost = canonical.hostname;
    const title = String(source?.title || source?.name || displayHost)
      .replace(/\s+/g, ' ').trim().slice(0, 180);
    const rawDate = String(source?.publishedDate || '').trim();
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const publishedDate = parsedDate && !Number.isNaN(parsedDate.getTime())
      ? new Intl.DateTimeFormat('ar-JO', {
          day: 'numeric', month: 'long', year: 'numeric'
        }).format(parsedDate)
      : '';
    return {
      number: Number.isInteger(source?.number) && source.number > 0 ? source.number : null,
      title: title || displayHost,
      url: originalUrl,
      domain: displayHost,
      publishedDate,
      evidenceLevel: source?.evidenceLevel === 'full_text' ? 'full_text' : 'search_snippet'
    };
  }).filter(Boolean).slice(0, 8);
  if (!safeSources.length) return '';
  return '<section class="answer-sources" aria-label="مصادر الإجابة">' +
    '<div class="answer-sources-heading"><span aria-hidden="true">↗</span><strong>المصادر</strong><small>' + safeSources.length + ' مصادر فريدة</small></div>' +
    '<div class="answer-sources-list">' + safeSources.map((source, index) =>
      '<a class="answer-source-card" href="' + escapeHtml(source.url) + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="answer-source-number">' + (source.number || (index + 1)) + '</span>' +
      '<span class="answer-source-copy"><strong>' + escapeHtml(source.title) + '</strong><small class="answer-source-domain" dir="ltr">' + escapeHtml(source.domain) + '</small>' +
      '<small class="answer-source-evidence ' + (source.evidenceLevel === 'full_text' ? 'evidence-full' : 'evidence-snippet') + '">' + (source.evidenceLevel === 'full_text' ? 'تم استخراج نص الصفحة' : 'مقتطف بحث قصير فقط') + '</small>' +
      (source.publishedDate ? '<small class="answer-source-date">نُشر في ' + escapeHtml(source.publishedDate) + '</small>' : '') +
      '</span>' +
      '<span class="answer-source-open"><span>فتح المصدر</span><b aria-hidden="true">↗</b></span></a>'
    ).join('') + '</div></section>';
}

function getSmartWelcomeCopy() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return { title: 'صباح الإبداع، ما الذي نبدأ به اليوم؟', subtitle: 'صباحك فرصة لفكرة جديدة… اسأل، خطّط، أو اكتشف شيئاً مختلفاً.' };
  }
  if (hour >= 12 && hour < 17) {
    return { title: 'مساء النشاط، كيف أساعدك اليوم؟', subtitle: 'حوّل أفكارك إلى خطوات واضحة، ودعنا ننجز شيئاً مميزاً.' };
  }
  if (hour >= 17 && hour < 22) {
    return { title: 'مساء الأفكار، ما الذي يشغل تفكيرك؟', subtitle: 'أنا هنا لمساعدتك في البحث والتعلّم والتخطيط والإبداع.' };
  }
  return { title: 'مرحباً بك، لنبدأ فكرة جديدة', subtitle: 'حتى في هذا الوقت، يمكن لفكرة صغيرة أن تصنع فرقاً.' };
}

function renderMessages() {
  if (!messages.length && !isSending) {
    if (isTemporaryChat) {
      return `
        <section class="chat-empty-state temporary-chat-welcome" aria-label="معلومات عن الدردشة المؤقتة">
          <div class="temporary-welcome-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>
          </div>
          <span class="temporary-welcome-kicker">وضع مؤقت مفعّل</span>
          <h2>أنت الآن في دردشة مؤقتة</h2>
          <p>تحدث واسأل واستكشف براحتك. هذه المحادثة لن تُضاف إلى سجل محادثاتك المحفوظة.</p>
          <div class="temporary-benefits">
            <div class="temporary-benefit"><span class="temporary-benefit-icon">◷</span><span><strong>خارج سجل المحادثات</strong><small>لن تظهر هذه الدردشة ضمن محادثاتك المحفوظة.</small></span></div>
            <div class="temporary-benefit"><span class="temporary-benefit-icon">✦</span><span><strong>استخدمها بشكل طبيعي</strong><small>اسأل وتابع النقاش واستخدم المساعد كالمعتاد.</small></span></div>
            <div class="temporary-benefit"><span class="temporary-benefit-icon">↔</span><span><strong>تحكّم بالوضع في أي وقت</strong><small>اضغط زر «مؤقتة» مجدداً للعودة إلى الدردشة العادية.</small></span></div>
          </div>
          <div class="temporary-welcome-note">ملاحظة: الدردشة المؤقتة لا تُحفظ في سجل محادثاتك.</div>
        </section>
      `;
    }
    const welcomeCopy = getSmartWelcomeCopy();
    return `
      <div class="chat-empty-state">
        <div class="chat-empty-icon" aria-hidden="true"><img class="kelma-emblem-image sidebar-brand-mark chat-welcome-mark" src="brain.svg" alt=""></div>
        <span class="chat-empty-kicker">مساحة أفكارك تبدأ هنا</span>
        <h2>${escapeHtml(welcomeCopy.title)}</h2>
        <p>${escapeHtml(welcomeCopy.subtitle)}</p>
        <div class="chat-suggestions">
          ${SUGGESTION_PROMPTS.map((item, index) => `
            <button type="button" class="suggestion-chip" onclick="useSuggestion(${index})">
              ${escapeHtml(item.label)}
            </button>
          `).join('')}
        </div>


      </div>
    `;
  }

  return `
    <div class="messages-list" id="messagesList">

      ${messages.map((message, index) => `
        <article class="message-row
          ${message.role === 'user'
            ? 'user-row'
            : 'assistant-row'}" data-message-index="${index}" data-message-id="${escapeHtml(message.id || '')}">

          ${message.role === 'assistant'
            ? '<div class="assistant-mark"><img class="kelma-emblem-image kelma-emblem-message" src="brain.svg" alt="" aria-hidden="true"></div>'
            : ''}

          <div class="message-content-wrap">

            ${message.role === 'user'
              ? renderMessageAttachments(message.attachments)
              : ''}

            <div class="message-content" dir="auto">
              ${renderMarkdown(message.content)}
            </div>
            ${message.role === 'assistant' ? renderSourceCards(message.sources) : ''}

            <div class="message-actions" aria-label="إجراءات الرسالة">
              ${message.role === 'user' && message.content && !isSending ? `<button type="button" class="message-action-icon" title="تعديل الرسالة" aria-label="تعديل الرسالة" onclick="editUserMessage(${index})"><svg viewBox="0 0 24 24"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"></path></svg></button>` : ''}
              ${message.role === 'assistant' && message.content && !message.isError && !message.isCancelled && !isSending ? `<button type="button" class="message-action-icon" title="إعادة توليد الإجابة" aria-label="إعادة توليد الإجابة" onclick="regenerateMessage(${index})"><svg viewBox="0 0 24 24"><path d="M20 7v5h-5"></path><path d="M4 17v-5h5"></path><path d="M5.5 9a7 7 0 0 1 11.8-2L20 12M4 12l2.7 5a7 7 0 0 0 11.8-2"></path></svg></button>` : ''}
              ${message.content && !isSending && currentSession && !isTemporaryChat ? `<button type="button" class="message-action-icon" title="تفريع المحادثة من هنا" aria-label="تفريع المحادثة" onclick="branchConversationFromMessage(${index})"><svg viewBox="0 0 24 24"><path d="M6 4v12a4 4 0 0 0 4 4h8"></path><path d="m14 16 4 4-4 4"></path><path d="M6 8h7a4 4 0 0 0 4-4V2"></path><path d="m13 6 4-4 4 4"></path></svg></button>` : ''}
              ${message.role === 'assistant' && message.content && !isSending ? `<button type="button" class="message-action-icon" title="استخدم جزءاً من الإجابة" aria-label="استخدم جزءاً من الإجابة" onclick="useSelectedAnswerPart(${index})"><svg viewBox="0 0 24 24"><path d="M4 5h16M4 10h10M4 15h16M4 20h10"></path></svg></button>` : ''}
              ${message.role === 'assistant' && Array.isArray(message.metadata?.versions) && message.metadata.versions.length > 1 ? `<span class="answer-version-control"><button type="button" onclick="switchAnswerVersion(${index}, -1)" aria-label="الإجابة السابقة">‹</button><small>${Number(message.metadata.activeVersion ?? message.metadata.versions.length - 1) + 1} / ${message.metadata.versions.length}</small><button type="button" onclick="switchAnswerVersion(${index}, 1)" aria-label="الإجابة التالية">›</button></span>` : ''}


              ${message.content
                ? `<button type="button" class="message-action-icon" aria-label="نسخ الرسالة" title="نسخ" onclick="copyMessage(${index})"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"></path></svg></button>`
                : ''}

              ${message.role === 'assistant' && message.content && !message.isError && !message.isCancelled
                ? `<button type="button" class="message-action-icon" aria-label="الاستماع إلى الإجابة" title="استماع" onclick="readMessageAloud(${index})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"></path><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"></path></svg></button>`
                : ''}

              ${message.role === 'assistant' && (message.isError || message.isCancelled)
                ? `<button type="button" onclick="retryMessage(${index})">إعادة المحاولة</button>`
                : ''}

              ${message.role === 'assistant' && message.content
                ? `
                  <button type="button" class="message-action-icon message-feedback-button" data-message-feedback="positive" aria-label="إجابة مفيدة" title="إجابة مفيدة" aria-pressed="${message.feedback === 'positive' ? 'true' : 'false'}" onclick="setMessageFeedback(${index}, 'positive', this)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8c2 0 3 2 2 4l-1 4h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"></path></svg></button>
                  <button type="button" class="message-action-icon message-feedback-button" data-message-feedback="negative" aria-label="إجابة غير مفيدة" title="إجابة غير مفيدة" aria-pressed="${message.feedback === 'negative' ? 'true' : 'false'}" onclick="setMessageFeedback(${index}, 'negative', this)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Zm0 0 5 8c2 0 3-2 2-4l-1-4h6a2 2 0 0 0 2-2l-2-7a2 2 0 0 0-2-2H7"></path></svg></button>
                  <button type="button" class="message-action-icon" aria-label="مشاركة الإجابة" title="مشاركة" onclick="shareMessage(${index})"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.7 10.6 6.6-4.2M8.7 13.4l6.6 4.2"></path></svg></button>
                  ${message.reportData
                    ? `<button type="button" onclick="downloadAnalysisReport(${index})">تنزيل تقرير Excel</button>`
                    : ''}
                `
                : ''}

            </div>

          </div>

        </article>
      `).join('')}


      ${isSending ? `
        <div class="generation-status">
          <img class="brain-thinking" src="brain.svg" alt="" aria-hidden="true">
          <span class="generation-status-copy">كلمة AI تفكر في سؤالك...</span>
          <button onclick="stopGeneration()">إيقاف</button>
        </div>
      ` : ''}

    </div>
  `;
}

/* ==========================================
   14. إرسال الرسائل
========================================== */


function renderSearchProgressMarkup() {
  const stage = typeof searchProgress?.stage === 'string'
    ? searchProgress.stage
    : 'searching';
  const isFinished = stage === 'complete' || stage === 'failed';
  const label = stage === 'complete'
    ? 'اكتمل البحث'
    : stage === 'failed'
      ? 'تعذر إكمال البحث'
      : 'البحث المباشر';
  return '<section class="search-progress-panel search-progress-compact" id="search-progress-panel" role="status" aria-live="polite" aria-label="' + label + '">' +
    '<span class="search-progress-dot' + (isFinished ? ' is-finished' : '') + '" aria-hidden="true">' +
    (stage === 'complete' ? '✓' : stage === 'failed' ? '!' : '') +
    '</span><span class="search-progress-copy"><strong>' + label + '</strong></span></section>';
}
function updateSearchProgressView() {
  const panel = document.getElementById('search-progress-panel');
  if (!panel) return;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = renderSearchProgressMarkup();
  panel.replaceWith(wrapper.firstElementChild);
}
function stopSearchProgressPolling() {
  if (searchProgressTimer) clearTimeout(searchProgressTimer);
  searchProgressTimer = null;
}

function startSearchProgressPolling(searchId, signal) {
  stopSearchProgressPolling();
  if (!searchId || !signal) return;

  const poll = async () => {
    if (signal.aborted || !isSending || !searchProgress) return;
    try {
      const response = await fetch(
        API_URL + '/api/search/progress/' + encodeURIComponent(searchId),
        { method: 'GET', cache: 'no-store', signal }
      );
      // Ignore an in-flight poll after the search UI has been cleared or
      // the request has moved to its normal-chat fallback.
      if (signal.aborted || !isSending || !searchProgress) return;
      if (response.ok) {
        const payload = await response.json().catch(() => ({}));
        // The POST request may have failed while this poll was awaiting JSON.
        if (signal.aborted || !isSending || !searchProgress) return;
        const progress = payload.progress;
        if (progress && typeof progress.stage === 'string') {
          searchProgress = {
            stage: progress.stage,
            validated: Number.isFinite(progress.validated) ? progress.validated : 0,
            received: Number.isFinite(progress.received) ? progress.received : 0
          };
          updateSearchProgressView();
          if (progress.stage === 'complete' || progress.stage === 'failed') return;
        }
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
      // تعذر قراءة حالة التقدم لا يوقف البحث نفسه.
    }
    if (!signal.aborted && isSending && searchProgress) {
      searchProgressTimer = setTimeout(poll, 1100);
    }
  };

  searchProgressTimer = setTimeout(poll, 500);
}
/* Only query other saved conversations when the user is asking to recall
   personal facts or explicitly refers to earlier chats. Ordinary prompts skip
   the two sequential Supabase reads and go straight to the AI request. */
function shouldLoadCrossConversationMemory(message) {
  const text = String(message || '').trim();
  if (!text) return false;
  return /(?:تذكر|تذكّر|ذكرت\s+لك|قلت\s+لك|أخبرتك|اخبرتك|سبق\s+أن|محادث(?:ة|ات)\s+(?:سابقة|سابقتنا|سابقة)|محادثاتنا|ما\s+(?:الذي|اللي)\s+قلت|ما\s+كان\s+(?:اسمي|مشروعي|هدفي|عملي)|(?:اسمي|سيارتي|مشروعي|مدينتي|بلدي|شركتي|متجري|ميزانيتي|خطتي|هدفي|وظيفتي)|my\s+(?:name|car|project|city|company|goal|budget)|what\s+did\s+i\s+tell\s+you|do\s+you\s+remember|previous\s+conversation)/i.test(text);
}

/* Load a small, relevance-filtered set of facts from the user's other saved chats.
   Supabase RLS keeps this query scoped to the signed-in account. */
async function loadCrossConversationMemory(currentMessage) {
  if (!currentSession || !sb) return [];
  try {
    const userId = getCurrentUserId();
    if (!userId) return [];

    // اقرأ قائمة المحادثات مباشرة من قاعدة البيانات حتى لا تعتمد الذاكرة
    // على قائمة جانبية قديمة أو لم تكتمل بعد.
    const { data: conversations, error: conversationsError } = await sb
      .from('conversations')
      .select('id')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(500);
    if (conversationsError) throw conversationsError;

    const conversationIds = (conversations || [])
      .map(item => item?.id)
      .filter(id => id && id !== currentConversationId);
    if (!conversationIds.length) return [];

    const { data, error } = await sb.from('messages')
      .select('conversation_id,role,content,created_at')
      .in('conversation_id', conversationIds)
      .in('role', ['user', 'assistant'])
      .order('created_at', { ascending: false }).limit(1000);
    if (error) throw error;

    const groups = new Map();
    for (const row of (data || []).slice().reverse()) {
      if (!row?.conversation_id || !['user', 'assistant'].includes(row.role)) continue;
      if (!groups.has(row.conversation_id)) groups.set(row.conversation_id, []);
      groups.get(row.conversation_id).push(row);
    }

    const pairs = [];
    for (const rows of groups.values()) {
      for (let i = 0; i + 1 < rows.length; i++) {
        const user = rows[i], assistant = rows[i + 1];
        if (user.role !== 'user' || assistant.role !== 'assistant') continue;
        const question = String(user.content || '').trim();
        const answer = String(assistant.content || '').trim();
        if (!question || !answer) continue;
        if (!/(?:اسمي|سيارتي|مشروعي|مشروع|النسر|رقم\\s+المشروع|عملي|وظيفتي|دراستي|مدينتي|بلدي|شركتي|متجري|أفضل|افضل|أحب|هدفي|خطتي|ميزانيتي|لوني|تذكر|تذكّر|احفظ|احتفظ|my name|my car|my project|remember)/i.test(question)) continue;
        pairs.push({ createdAt: String(user.created_at || ''), question: question.slice(0, 700), answer: answer.slice(0, 900) });
      }
    }

    const normalizeMemoryTokens = value => String(value || '').toLowerCase()
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
      .replace(/[ًٌٍَُِّْـ]/g, '')
      .split(/[^\p{L}\p{N}]+/u)
      .map(word => word.replace(/^[وف]/, '').replace(/^ال(?=.{3,})/, ''))
      .filter(word => word.length > 1);
    const queryText = String(currentMessage || '').toLowerCase()
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي');
    const queryWords = [...new Set(normalizeMemoryTokens(queryText))];
    const asksAboutCar = /(?:سيار|السيارة|سياره|لونها|لون السيارة|الصقر)/i.test(queryText);
    const asksAboutProject = /(?:مشروع|المشروع|مشروعي|النسر|رقم\\s*المشروع)/i.test(queryText);
    const asksAboutIdentity = /(?:اسمي|عمري|عملي|وظيفتي|دراستي)/i.test(queryText);

    const ranked = pairs.map(pair => {
      const combined = pair.question + ' ' + pair.answer;
      const memoryTokens = new Set(normalizeMemoryTokens(combined));
      const matches = queryWords.reduce((count, word) => count + (memoryTokens.has(word) ? 1 : 0), 0);
      const carFact = /(?:سيارتي|سيارتك|السيارة|سيارة)/i.test(combined);
      const projectFact = /(?:مشروعي|مشروعك|المشروع|مشروع|النسر|رقم\\s*731)/i.test(combined);
      const identityFact = /(?:اسمي|اسمه|عمري|وظيفتي|عملي)/i.test(combined);
      const intentBonus = (asksAboutCar && carFact ? 8 : 0) +
        (asksAboutProject && projectFact ? 12 : 0) +
        (asksAboutIdentity && identityFact ? 6 : 0);
      return { ...pair, relevance: matches * 2 + intentBonus };
    }).sort((a, b) => b.relevance - a.relevance || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    return ranked.flatMap(pair => [
      { role: 'user', text: 'معلومة محفوظة من محادثة سابقة: ' + pair.question },
      { role: 'model', text: pair.answer }
    ]);
  } catch (error) {
    console.warn('Cross-conversation memory retrieval skipped:', error?.message || error);
    return [];
  }
}

async function sendPrompt(customPrompt) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showNotice('لا يوجد اتصال بالإنترنت حالياً. أعد الاتصال ثم أرسل رسالتك.');
    return;
  }
  if (isPreparingAttachments) {
    showNotice('انتظر حتى يكتمل تجهيز المرفقات.');
    return;
  }
  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي.');
    return;
  }

  const input = document.getElementById('messageInput');

  const promptText =
    typeof customPrompt === 'string'
      ? customPrompt.trim()
      : (input?.value || '').trim();

  const files = [...selectedFiles];

  if (files.length && !requireSignedInForAttachments()) {
    clearSelectedFiles();
    return;
  }

  // إعادة قراءة الحصة عند كل إرسال حتى يتجدد الحد تلقائياً في اليوم التالي.
  if (!currentSession) guestMessages = readGuestDailyUsage();

  if (!promptText && !files.length) {
    showNotice('اكتب رسالة أو أرفق ملفاً أولاً.');
    return;
  }

  if (
    !currentSession &&
    guestMessages >= GUEST_MESSAGE_LIMIT
  ) {
    showNotice(
      'وصلت إلى حد رسائل الزائر. سجّل الدخول للمتابعة.'
    );

    go('login');
    return;
  }

  const messageText = promptText ||
    DEFAULT_ATTACHMENT_PROMPT;
  webSearchEnabled = !files.length && shouldUseAutomaticSearch(messageText);
  const isOpenRouterDiagnostic = messageText.trim() === 'اختبار اتصال OpenRouter';
  const enhancedMessageText = isOpenRouterDiagnostic ? messageText.trim() : buildAssistantPrompt(messageText, !isTemporaryChat);

  const standaloneGreeting = isStandaloneGreeting(messageText);
  let previousHistory = standaloneGreeting
    ? []
    : [...conversationHistory];

  const userMessage = {
    role: 'user',
    // لا تعرض النص الافتراضي أسفل الصورة إذا أرسل المستخدم مرفقاً فقط.
    content: promptText,
    // الاحتفاظ بملفات الرسالة في الذاكرة لإتاحة إعادة المحاولة دون إعادة إرفاقها.
    retryFiles: [...files],

    attachments: files.map(file => ({
      name: file.name,
      type: getFileMime(file),
      size: file.size,
      icon: getAttachmentIcon(file),
      previewUrl: isImageFile(file)
        ? (attachmentPreviewUrls.get(file) || createAttachmentPreview(file))
        : null
    }))
  };

  messages.push(userMessage);

  selectedFiles = [];

  // تفريغ حقل الكتابة بعد قبول الإرسال
  if (typeof customPrompt !== 'string') {
    clearComposer();
  }

  isSending = true;
  const searchId = webSearchEnabled ? makeUniqueId() : null;
  searchProgress = webSearchEnabled ? { stage: 'searching', validated: 0 } : null;

  const controller = new AbortController();
  let requestTimedOut = false;
  const requestTimeout = setTimeout(() => {
    requestTimedOut = true;
    controller.abort();
  }, CHAT_REQUEST_TIMEOUT_MS);

  requestController = controller;
  let streamingMessage = null;
  // Bind this request to the conversation that initiated it.
  const requestConversationId = currentConversationId;
  const requestConversationVersion = openConversationRequest;

  render();
  if (searchId) startSearchProgressPolling(searchId, controller.signal);

  try {
    if (currentSession && !isTemporaryChat) {
      await persistPendingUserMessage(promptText, files, userMessage);
      requestConversationId = currentConversationId;
    }

    const images = await prepareImageAttachments(files);

    if (controller.signal.aborted) {
      throw new DOMException(
        'تم إيقاف الطلب',
        'AbortError'
      );
    }

    const extractionResult = await extractDocumentText(files, controller.signal);
    const attachmentsText = extractionResult.text;

    // اربط النص المستخرج بكل مستند حسب ترتيب الإرسال، ليُحفظ مع بيانات المرفق.
    const documentFiles = files;
    extractionResult.files.forEach((extracted, index) => {
      const originalFile = documentFiles[index];
      const attachmentIndex = originalFile ? files.indexOf(originalFile) : -1;
      if (attachmentIndex >= 0 && userMessage.attachments[attachmentIndex]) {
        userMessage.attachments[attachmentIndex].extractedText =
          String(extracted.text || '').slice(0, 50000);
      }
    });

    if (currentSession && !isTemporaryChat && userMessage.id && files.length) {
      await updatePersistedUserAttachments(userMessage);
    }

    if (controller.signal.aborted) {
      throw new DOMException(
        'تم إيقاف الطلب',
        'AbortError'
      );
    }


    if (!isTemporaryChat && !standaloneGreeting && currentSession &&
        shouldLoadCrossConversationMemory(messageText)) {
      const savedFactHistory = await loadCrossConversationMemory(messageText);
      if (savedFactHistory.length) previousHistory = [...savedFactHistory, ...previousHistory];
    }

    const isTablePrompt = /(?:^|\s)(?:جدول|جداول|جدولاً|جداولاً|table|tables)(?:$|\s|[،,.!?؟؛:])/i.test(messageText);
    const useStreamingChat = !webSearchEnabled && !files.length && !images.length &&
      !attachmentsText.trim() && !isOpenRouterDiagnostic && !isTablePrompt;
    let response = await fetch(
      API_URL + (webSearchEnabled ? '/api/search' : (useStreamingChat ? '/api/chat/stream' : '/api/chat')),
      {
        method: 'POST',
        headers: await getApiAuthHeaders({ 'Content-Type': 'application/json' }),
        signal: controller.signal,
        body: JSON.stringify({ message: isOpenRouterDiagnostic ? messageText.trim() : enhancedMessageText, userPrompt: messageText, history: previousHistory, images, attachmentsText, ...(searchId ? { searchId } : {}) })
      }
    );
    let result = {};
    if (useStreamingChat && response.ok) {
      const contentType = String(response.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('text/event-stream') || !response.body?.getReader) {
        throw new Error('تعذر بدء البث المباشر للرد.');
      }
      streamingMessage = { role: 'assistant', content: '', isStreaming: true };
      messages.push(streamingMessage);
      render();
      const streamingIndex = messages.length - 1;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedAnswer = '';
      let streamError = '';
      let streamRenderQueued = false;
      let streamRenderStopped = false;
      const scheduleStreamRender = () => {
        if (streamRenderQueued || streamRenderStopped) return;
        streamRenderQueued = true;
        requestAnimationFrame(() => {
          streamRenderQueued = false;
          if (streamRenderStopped) return;
          const messageNode = document.querySelector('[data-message-index="' + streamingIndex + '"] .message-content');
          if (!messageNode?.isConnected) return;

          // تابع نهاية الرد فقط إذا كان المستخدم يقرأ قرب أسفل الصفحة.
          // إذا تحرك للأعلى أثناء البث، لا نغيّر موضع قراءته.
          const previousScrollY = window.scrollY || window.pageYOffset || 0;
          const previousPageHeight = document.documentElement.scrollHeight;
          const wasFollowingLatest = previousPageHeight -
            (previousScrollY + window.innerHeight) <= 180;

          messageNode.classList.add('is-streaming');
          messageNode.innerHTML = renderStreamingMarkdown(streamedAnswer);
          const statusCopy = document.querySelector('.generation-status-copy');
          if (statusCopy) statusCopy.textContent = 'تُكتب الإجابة الآن...';

          if (wasFollowingLatest &&
              Math.abs((window.scrollY || window.pageYOffset || 0) - previousScrollY) <= 2) {
            window.scrollTo(0, document.documentElement.scrollHeight);
          }
        });
      };
      const consumeStreamLine = line => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const payload = trimmed.slice(5).trim();
        if (!payload) return;
        let event;
        try { event = JSON.parse(payload); } catch { return; }
        if (event.error) streamError = String(event.error);
        if (typeof event.text === 'string' && event.text) {
          streamedAnswer += event.text;
          const messageNode = document.querySelector('[data-message-index="' + streamingIndex + '"] .message-content');
          if (
            requestConversationVersion !== openConversationRequest ||
            requestConversationId !== currentConversationId ||
            page !== 'chat' ||
            !messageNode?.isConnected
          ) {
            streamError = 'تغيّر سياق المحادثة أثناء وصول الرد. أعد المحاولة داخل المحادثة المطلوبة.';
            return;
          }
          // نجمع أجزاء البث في تحديث إطار واحد لتقليل إعادة الرسم في الردود الطويلة.
          scheduleStreamRender();
        }
      };
      while (true) {
        if (controller.signal.aborted) throw new DOMException('تم إيقاف الطلب', 'AbortError');
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        lines.forEach(consumeStreamLine);
        if (streamError) throw new Error(streamError);
      }
      buffer += decoder.decode();
      if (buffer.trim()) consumeStreamLine(buffer);
      if (streamError) throw new Error(streamError);
      if (!streamedAnswer.trim()) throw new Error('لم يصل رد من المساعد.');
      streamRenderStopped = true;
      streamingMessage.content = streamedAnswer;
      const completedMessageNode = document.querySelector('[data-message-index="' + streamingIndex + '"] .message-content');
      if (completedMessageNode?.isConnected) {
        const previousScrollY = window.scrollY || window.pageYOffset || 0;
        const previousPageHeight = document.documentElement.scrollHeight;
        const wasFollowingLatest = previousPageHeight -
          (previousScrollY + window.innerHeight) <= 180;

        completedMessageNode.classList.remove('is-streaming');
        completedMessageNode.innerHTML = renderMarkdown(streamedAnswer);

        if (wasFollowingLatest &&
            Math.abs((window.scrollY || window.pageYOffset || 0) - previousScrollY) <= 2) {
          window.scrollTo(0, document.documentElement.scrollHeight);
        }
      }
      delete streamingMessage.isStreaming;
      result = { answer: streamedAnswer };
    } else {
      result = await response.json().catch(() => ({}));
    }
    if (!response.ok && webSearchEnabled && !controller.signal.aborted) {
      // A provider outage is not a search-engine failure: retrying normal chat
      // would call the same unavailable model and leave the thinking state visible.
      if (result.code === 'AI_FALLBACK_UNAVAILABLE') {
        throw new Error(result.error || 'تعذر الاتصال بالنموذج الاحتياطي حالياً. يرجى المحاولة مرة أخرى.');
      }
      // For search-only failures, stop search progress before continuing with normal chat.
      stopSearchProgressPolling();
      searchProgress = null;
      render();
      response = await fetch(API_URL + '/api/chat', {
        method: 'POST',
        headers: await getApiAuthHeaders({ 'Content-Type': 'application/json' }),
        signal: controller.signal,
        body: JSON.stringify({ message: isOpenRouterDiagnostic ? messageText.trim() : enhancedMessageText, userPrompt: messageText, history: previousHistory, images, attachmentsText })
      });
      result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || ('خطأ في الخادم (' + response.status + ')'));
      result.answer = (result.answer || result.response || result.message || '') +
        '\n\nتنبيه: تعذّر الوصول إلى مزود البحث، لذا هذه الإجابة من المساعد دون تحقق مباشر من مصادر الإنترنت.';
    } else if (!response.ok) {
      const serverMessage = result.error || ('خطأ في الخادم (' + response.status + ')');
      const diagnostic = webSearchEnabled && result.diagnostic ?
        '\nتفاصيل Gemini: ' + String(result.diagnostic).slice(0, 500) : '';
      throw new Error(serverMessage + diagnostic);
    }
    if (
      requestConversationVersion !== openConversationRequest ||
      requestConversationId !== currentConversationId ||
      page !== 'chat'
    ) {
      throw new DOMException('تغيّر سياق المحادثة قبل اكتمال الرد.', 'AbortError');
    }
    if (controller.signal.aborted) {
      throw new DOMException(
        'تم إيقاف الطلب',
        'AbortError'
      );
    }

    let answer =
      result.answer ||
      result.response ||
      result.message;

    const responseSources = Array.isArray(result.sources)
      ? result.sources.slice(0, 8).filter(source => {
          try {
            const url = new URL(String(source?.uri || source?.url || ''));
            return url.protocol === 'https:' || url.protocol === 'http:';
          } catch { return false; }
        }).map(source => ({
          number: Number.isInteger(Number(source.number)) && Number(source.number) > 0
            ? Number(source.number) : null,
          title: String(source.title || source.name || 'مصدر').slice(0, 180),
          uri: String(source.uri || source.url),
          publishedDate: String(source.publishedDate || '').slice(0, 10),
          evidenceLevel: source.evidenceLevel === 'full_text' ? 'full_text' : 'search_snippet'
        }))
      : [];

    if (!answer) {
      throw new Error('لم يصل رد من المساعد.');
    }

    let completedAssistantMessage;
    if (streamingMessage) {
      streamingMessage.content = answer;
      streamingMessage.sources = responseSources;
      streamingMessage.reportData = files.length ? { attachmentsText } : null;
      streamingMessage.metadata = streamingMessage.metadata || {};
      delete streamingMessage.isStreaming;
      completedAssistantMessage = streamingMessage;
    } else {
      completedAssistantMessage = {
        role: 'assistant',
        content: answer,
        sources: responseSources,
        reportData: files.length ? { attachmentsText } : null,
        metadata: {}
      };
      messages.push(completedAssistantMessage);
    }
    speakAssistantReply(answer);

    conversationHistory.push(
      {
        role: 'user',
        text: messageText
      },
      {
        role: 'model',
        text: answer
      }
    );

    if (currentSession && !isTemporaryChat) {
      // احفظ النص الذي كتبه المستخدم فقط؛ تبقى تعليمات المرفقات داخلية للخادم.
      const savedAnswer = responseSources.length
        ? answer + '\\n\\nروابط المصادر:\\n' + responseSources.map((source, index) =>
            (index + 1) + '. [' + source.title.replace(/[\\[\\]]/g, '') + '](' + source.uri + ')'
          ).join('\\n')
        : answer;
      await saveConversation(
        promptText,
        savedAnswer,
        files,
        userMessage,
        completedAssistantMessage
      );
    } else if (!currentSession) {
      guestMessages++;
      saveGuestDailyUsage();
    }

  } catch (error) {
    if (streamingMessage) {
      const streamingIndex = messages.indexOf(streamingMessage);
      if (streamingIndex >= 0) messages.splice(streamingIndex, 1);
      streamingMessage = null;
    }
    if (error.name === 'AbortError' && requestTimedOut) {
      messages.push({
        role: 'assistant',
        content: 'استغرق الطلب وقتاً أطول من المتوقع وانتهت مهلة الانتظار. تحقق من الاتصال ثم أعد المحاولة.',
        isError: true
      });
      showNotice('انتهت مهلة الطلب بعد دقيقتين. يمكنك إعادة المحاولة.');
    } else if (error.name === 'AbortError') {
      messages.push({
        role: 'assistant',
        content: 'تم إيقاف الرد قبل اكتماله. يمكنك إعادة المحاولة.',
        isCancelled: true
      });
      showNotice('تم إيقاف الطلب.');
    } else {
      console.error('Chat error:', error);

      const isFileValidationError = error.isFileValidationError === true;
      const errorDetails = String(error.message || 'سبب غير محدد').slice(0, 350);
      const visibleError = isFileValidationError
        ? 'تعذر معالجة الملف المرفق: ' + errorDetails
        : 'عذراً، تعذر إكمال الطلب هذه المرة.\\n\\nالتفاصيل: ' + errorDetails + '\\n\\nيمكنك الضغط على «إعادة المحاولة».';

      messages.push({
        role: 'assistant',
        isError: true,
        content: visibleError
      });

      showNotice(
        isFileValidationError
          ? visibleError
          : (error.message || 'تعذر الاتصال بالمساعد.')
      );
    }

  } finally {
    clearTimeout(requestTimeout);
    if (requestController === controller) {
      stopSearchProgressPolling();
      requestController = null;
      isSending = false;
      searchProgress = null;

      render();
    }
  }
}

function stopGeneration() {
  if (!isSending || !requestController) {
    return;
  }

  requestController.abort();

  showNotice('جارٍ إيقاف الطلب...');
}

async function deleteConversationMessageRows(rows) {
  if (!currentSession || !sb) return true;
  const list = Array.isArray(rows) ? rows : [];
  const ids = list.map(item => item?.id).filter(Boolean);
  if (!ids.length) return true;
  const { error } = await sb.from('messages').delete().in('id', ids);
  if (error) throw error;
  // احذف ملفات التخزين التي لم تعد مرتبطة برسائل بعد تعديلها أو إعادة توليدها.
  const paths = list.flatMap(item =>
    normalizeAttachments(item?.attachments).map(attachment => attachment.path).filter(Boolean)
  );
  await removeStoragePaths(paths);
  return true;
}

function rebuildConversationHistory() {
  conversationHistory = messages.map(item => ({
    role: item.role === 'assistant' ? 'model' : 'user',
    text: item.content || (item.role === 'user' && item.attachments?.length ? DEFAULT_ATTACHMENT_PROMPT : '')
  })).filter(item => item.text);
}

async function restoreMessageAttachmentFiles(message) {
  const attachments = Array.isArray(message?.attachments) ? message.attachments : [];
  if (!attachments.length) return [];

  // الرسالة التي لم تُغلق جلستها بعد قد تحتفظ بالملفات الأصلية في الذاكرة.
  if (Array.isArray(message.retryFiles) && message.retryFiles.length === attachments.length) {
    return [...message.retryFiles];
  }

  if (!currentSession || !sb) {
    throw new Error('يجب تسجيل الدخول لاسترجاع المرفقات المحفوظة.');
  }

  const restored = [];
  for (const attachment of attachments) {
    if (!attachment?.path) {
      throw new Error('تعذر استرجاع الملف «' + String(attachment?.name || 'المرفق') + '» لأن نسخته الأصلية غير موجودة في التخزين.');
    }
    const { data, error } = await sb.storage.from(ATTACHMENTS_BUCKET).download(attachment.path);
    if (error || !data) {
      throw new Error('تعذر تنزيل المرفق «' + String(attachment.name || 'ملف') + '»: ' + (error?.message || 'الملف غير متاح.'));
    }
    const mime = String(attachment.type || data.type || 'application/octet-stream');
    const name = String(attachment.name || 'attachment');
    restored.push(new File([data], name, {
      type: mime,
      lastModified: Date.now()
    }));
  }
  return restored;
}

async function editUserMessage(index) {
  if (isSending) return;
  const target = messages[index];
  if (!target || target.role !== 'user') return;
  if (selectedFiles.length) {
    showNotice('أرسل المرفقات الموجودة في مربع الكتابة أو أزلها قبل تعديل رسالة سابقة.');
    return;
  }
  const edited = window.prompt('عدّل رسالتك ثم اضغط موافق لإعادة إرسالها:', target.content || '');
  if (edited === null) return;
  const nextText = edited.trim();
  if (!nextText && !target.attachments?.length) {
    showNotice('اكتب نصاً أو احتفظ بمرفق واحد على الأقل.');
    return;
  }
  const originalTail = messages.slice(index);
  const originalHistory = [...conversationHistory];
  try {
    // لا نحذف الرسائل أو ملفاتها قبل نجاح إعادة الإرسال والحفظ.
    const files = await restoreMessageAttachmentFiles(target);
    messages = messages.slice(0, index);
    rebuildConversationHistory();
    selectedFiles = files;
    render();
    await sendPrompt(nextText);

    const generated = messages.slice(index);
    const generatedAnswer = [...generated].reverse().find(item =>
      item.role === 'assistant' && item.content && !item.isError && !item.isCancelled
    );
    const savedSuccessfully = !!generatedAnswer && (!currentSession || !!generatedAnswer.id);

    if (!savedSuccessfully) {
      messages = [...messages.slice(0, index), ...originalTail];
      conversationHistory = originalHistory;
      selectedFiles = [];
      render();
      showNotice('لم يكتمل تعديل الرسالة؛ احتفظنا بالرسائل والمرفقات الأصلية كما هي. يمكنك المحاولة مرة أخرى.');
      return;
    }

    // بعد نجاح الحفظ فقط، احذف النسخة القديمة ومرفقاتها.
    try {
      await deleteConversationMessageRows(originalTail);
    } catch (cleanupError) {
      console.warn('Old edited messages cleanup failed:', cleanupError);
      showNotice('تم حفظ التعديل، لكن تعذر تنظيف النسخة القديمة. لم نفقد الرسائل الجديدة.');
    }
  } catch (error) {
    console.error('Edit message failed:', error);
    messages = [...messages.slice(0, index), ...originalTail];
    conversationHistory = originalHistory;
    selectedFiles = [];
    render();
    showNotice('تعذر تعديل الرسالة، وقد احتفظنا بالنسخة الأصلية: ' + (error.message || 'خطأ غير معروف'));
  }
}

async function regenerateMessage(assistantIndex) {
  if (isSending) return;
  const answer = messages[assistantIndex], userIndex = assistantIndex - 1, question = messages[userIndex];
  if (!answer || answer.role !== 'assistant' || !question || question.role !== 'user') {
    showNotice('تعذر تحديد السؤال المرتبط بهذه الإجابة.');
    return;
  }
  if (selectedFiles.length) {
    showNotice('أرسل المرفقات الموجودة في مربع الكتابة أو أزلها قبل إعادة التوليد.');
    return;
  }
  const prompt = question.content || '';
  if (!prompt.trim() && !question.attachments?.length) return;
  const previousVersions = Array.isArray(answer.metadata?.versions) ? [...answer.metadata.versions] : [];
  if (answer.content && !previousVersions.some(item => item.content === answer.content)) {
    previousVersions.push({ content: answer.content, createdAt: new Date().toISOString() });
  }
  const originalTail = messages.slice(userIndex);
  const originalHistory = [...conversationHistory];
  try {
    const files = await restoreMessageAttachmentFiles(question);
    // احتفظ بالرسائل القديمة حتى يكتمل الرد الجديد وحفظه بنجاح.
    messages = messages.slice(0, userIndex);
    rebuildConversationHistory();
    selectedFiles = files;
    render();
    await sendPrompt(prompt);

    const generated = messages.slice(userIndex);
    const newAnswer = [...generated].reverse().find(item =>
      item.role === 'assistant' && item.content && !item.isError && !item.isCancelled
    );
    if (!newAnswer || (currentSession && !newAnswer.id)) {
      messages = [...messages.slice(0, userIndex), ...originalTail];
      conversationHistory = originalHistory;
      selectedFiles = [];
      render();
      showNotice('لم تكتمل إعادة التوليد؛ احتفظنا بالإجابة والملفات الأصلية.');
      return;
    }

    newAnswer.metadata = {
      ...(newAnswer.metadata || {}),
      versions: [...previousVersions, { content: newAnswer.content, createdAt: new Date().toISOString() }],
      activeVersion: previousVersions.length
    };
    if (currentSession && newAnswer.id) {
      const result = await sb.from('messages').update({ metadata: newAnswer.metadata }).eq('id', newAnswer.id);
      if (result.error) throw result.error;
    }

    // احذف الرسائل القديمة ومرفقاتها بعد حفظ النسخة الجديدة فقط.
    try {
      await deleteConversationMessageRows(originalTail);
    } catch (cleanupError) {
      console.warn('Old regenerated messages cleanup failed:', cleanupError);
      showNotice('تم حفظ الإجابة الجديدة، لكن تعذر تنظيف النسخة السابقة.');
    }
    render();
    showNotice('تم إنشاء نسخة جديدة من الإجابة، ويمكنك التنقل بين النسخ.');
  } catch (error) {
    console.error('Regenerate answer failed:', error);
    // لا تستبدل النسخة الأصلية إذا تعثرت إعادة التوليد أو حفظ النسخة الجديدة.
    messages = [...messages.slice(0, userIndex), ...originalTail];
    conversationHistory = originalHistory;
    selectedFiles = [];
    render();
    showNotice('تعذرت إعادة توليد الإجابة، واحتفظنا بالنسخة الأصلية: ' + (error.message || 'خطأ غير معروف'));
  }
}

function switchAnswerVersion(index, direction) {
  const message = messages[index], versions = Array.isArray(message?.metadata?.versions) ? message.metadata.versions : [];
  if (!versions.length) return;
  const current = Math.max(0, Math.min(versions.length - 1, Number(message.metadata.activeVersion ?? versions.length - 1)));
  const next = Math.max(0, Math.min(versions.length - 1, current + direction)); if (next === current) return;
  message.metadata.activeVersion = next; message.content = String(versions[next]?.content || '');
  if (currentSession && message.id) sb.from('messages').update({ content: message.content, metadata: message.metadata }).eq('id', message.id).then(({ error }) => { if (error) console.warn('Could not persist answer version:', error); });
  rebuildConversationHistory(); render();
}

async function branchConversationFromMessage(index) {
  if (isSending || isTemporaryChat || !currentSession || !sb || !currentConversationId) { showNotice('تفريع المحادثة متاح للمحادثات المحفوظة بعد تسجيل الدخول.'); return; }
  const sourceId = currentConversationId, prefix = messages.slice(0, index + 1);
  if (!prefix.length) return;
  if (prefix.some(item => item.attachments?.length)) { showNotice('تفريع السياق الذي يحتوي على مرفقات غير متاح حالياً؛ اختر رسالة نصية لا تسبقها مرفقات.'); return; }
  let createdId = null;
  try {
    showConversationLoading('جارٍ إنشاء محادثة متفرعة...');
    const titleBase = savedConversations.find(item => item.id === sourceId)?.title || 'محادثة';
    const { data: created, error: createError } = await sb.from('conversations').insert({ user_id: getCurrentUserId(), title: ('فرع: ' + titleBase).slice(0, 80), metadata: { branchOf: sourceId, branchMessageIndex: index } }).select('id').single();
    if (createError) throw createError;
    createdId = created.id;
    const newRows = [];
    for (const item of prefix) {
      const { data, error } = await sb.from('messages').insert({ conversation_id: createdId, role: item.role, content: String(item.content || ''), attachments: Array.isArray(item.attachments) ? item.attachments.map(file => ({ name: file.name, type: file.type, size: file.size, icon: file.icon, extractedText: file.extractedText || '' })) : [], metadata: item.metadata && typeof item.metadata === 'object' ? item.metadata : {} }).select('id,role,content,attachments,metadata').single();
      if (error) throw error;
      newRows.push(data);
    }
    const { error: updateError } = await sb.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', createdId).eq('user_id', getCurrentUserId());
    if (updateError) throw updateError;
    rememberCurrentConversationScroll();
    currentConversationId = createdId;
    messages = newRows.map(row => ({ id: row.id, role: row.role, content: row.content || '', attachments: normalizeAttachments(row.attachments), metadata: row.metadata || {} }));
    rebuildConversationHistory(); activeConversationSearch = null; pendingConversationSearchJump = null; chatMenuOpen = false;
    await loadSavedConversations(false); hideConversationLoading(); page = 'chat'; sidebarOpen = false; render();
    showNotice('تم إنشاء محادثة متفرعة مع الاحتفاظ بالسياق حتى الرسالة المحددة.');
  } catch (error) {
    hideConversationLoading();
    if (createdId) { try { await sb.from('conversations').delete().eq('id', createdId).eq('user_id', getCurrentUserId()); } catch {} }
    console.error('Branch conversation failed:', error); showNotice('تعذر إنشاء المحادثة المتفرعة: ' + (error.message || 'خطأ غير معروف'));
  }
}

function useSelectedAnswerPart(index) {
  const message = messages[index]; if (!message || message.role !== 'assistant') return;
  const selection = window.getSelection?.(), selectedText = String(selection?.toString?.() || '').trim();
  const row = document.querySelector('[data-message-index="' + index + '"] .message-content');
  if (!selectedText || !row || !selection.rangeCount || !row.contains(selection.getRangeAt(0).commonAncestorContainer)) { showNotice('حدّد أولاً جزءاً من الإجابة، ثم اضغط هذا الزر.'); return; }
  const task = window.prompt('ماذا تريد أن أفعل بالجزء المحدد؟', 'اشرح هذا الجزء ببساطة مع مثال.');
  if (task === null || !task.trim()) return;
  const prompt = task.trim() + '\n\nالنص المحدد من الإجابة:\n' + selectedText;
  selection.removeAllRanges(); sendPrompt(prompt);
}

function retryMessage(assistantIndex) {
  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي أولاً.');
    return;
  }

  const failedMessage = messages[assistantIndex];
  const userIndex = assistantIndex - 1;
  const userMessage = messages[userIndex];

  if (
    !failedMessage ||
    failedMessage.role !== 'assistant' ||
    (!failedMessage.isError && !failedMessage.isCancelled) ||
    !userMessage ||
    userMessage.role !== 'user'
  ) {
    showNotice('تعذر تحديد الرسالة المطلوب إعادة المحاولة لها.');
    return;
  }

  const retryFiles = Array.isArray(userMessage.retryFiles)
    ? [...userMessage.retryFiles]
    : [];

  if (
    userMessage.attachments?.length &&
    retryFiles.length !== userMessage.attachments.length
  ) {
    showNotice('يرجى إرفاق الملفات مرة أخرى ثم إعادة إرسال الرسالة.');
    return;
  }

  const prompt = userMessage.content || '';
  messages.splice(userIndex, 2);
  selectedFiles = retryFiles;
  sendPrompt(prompt);
}

function handleComposerKeydown(event) {
  if (event.key !== 'Enter' || event.shiftKey) return;
  if (event.isComposing || event.keyCode === 229) return;

  event.preventDefault();

  // تجاهل تكرار ضغط المفتاح أو الإرسال أثناء معالجة الطلب الحالي.
  if (event.repeat || isSending) return;

  sendPrompt();
}

/* ==========================================
   15. المشاركة
========================================== */

async function downloadAnalysisReport(index) {
  const message = messages[index];
  if (!message || message.role !== 'assistant' || !message.reportData) {
    showNotice('لا تتوفر بيانات لإنشاء التقرير.');
    return;
  }
  try {
    showNotice('جارٍ إنشاء تقرير Excel...');
    const response = await fetch(API_URL + '/api/files/report', {
      method: 'POST',
      headers: await getApiAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        summary: message.content || '',
        attachmentsText: message.reportData.attachmentsText || ''
      })
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'تعذر إنشاء التقرير.');
    }
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    const expectedType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (contentType && !contentType.includes(expectedType) && !contentType.includes('application/octet-stream')) {
      const errorBody = await response.clone().json().catch(() => ({}));
      throw new Error(errorBody.error || 'استجابة الخادم ليست ملف Excel صالحاً.');
    }
    const blob = await response.blob();
    if (blob.size < 4) {
      throw new Error('الملف الناتج فارغ أو غير مكتمل؛ لم يتم تنزيل التقرير.');
    }
    // ملف XLSX هو أرشيف ZIP؛ افحص توقيعه لمنع تنزيل صفحة خطأ باسم Excel.
    const signature = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    if (signature[0] !== 0x50 || signature[1] !== 0x4B ||
        !([0x03, 0x05, 0x07].includes(signature[2])) ||
        !([0x04, 0x06, 0x08].includes(signature[3]))) {
      throw new Error('استلم التطبيق ملفاً غير صالح بصيغة Excel. أعد المحاولة، وإذا تكرر الخطأ أرسل تفاصيله.');
    }
    const reportBlob = new Blob([blob], { type: expectedType });
    const url = URL.createObjectURL(reportBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kelma-ai-report.xlsx';
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    // إبقاء العنصر والرابط مدة أطول يساعد بعض متصفحات Android على إكمال التنزيل.
    window.setTimeout(() => link.remove(), 10000);
    window.setTimeout(() => URL.revokeObjectURL(url), 120000);
    showNotice('تم تجهيز تقرير Excel. إذا لم يبدأ التنزيل، تحقق من إشعارات المتصفح ومجلد التنزيلات.');
  } catch (error) {
    console.error('Report download error:', error);
    showNotice(error.message || 'تعذر تنزيل التقرير.');
  }
}

async function shareMessage(index) {
  const message = messages[index];

  if (!message?.content) return;

  try {
    if (navigator.share) {
      await navigator.share({
        title: 'كلمة AI',
        text: message.content
      });
    } else {
      copyText(message.content);
    }

  } catch (error) {
    if (error.name !== 'AbortError') {
      copyText(message.content);
    }
  }
}

function copyMessage(index) {
  const message = messages[index];
  if (!message?.content) {
    showNotice('لا يوجد نص في هذه الرسالة لنسخه.');
    return;
  }
  copyText(message.content);
}

function readMessageAloud(index) {
  const message = messages[index];
  if (!message?.content) {
    showNotice('لا يوجد نص لقراءته صوتياً.');
    return;
  }
  speakTextAloud(message.content, 12000);
}

function setMessageFeedback(index, rating, button) {
  const message = messages[index];
  if (!message || message.role !== 'assistant' || (rating !== 'positive' && rating !== 'negative')) return;
  message.feedback = message.feedback === rating ? null : rating;
  const row = button && button.closest('.message-row');
  if (row) row.querySelectorAll('[data-message-feedback]').forEach(control => {
    const selected = control.getAttribute('data-message-feedback') === message.feedback;
    control.classList.toggle('is-selected', selected);
    control.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });
  showNotice(message.feedback === 'positive' ? 'شكراً لك، يسعدنا أن الإجابة أفادتك.' : message.feedback === 'negative' ? 'شكراً لملاحظتك، سنستفيد منها لتحسين التجربة.' : 'تم إلغاء تقييمك.');
}

/* ==========================================
   16. الإملاء الصوتي
========================================== */

let activeVoiceRecognition = null;
let voiceFinalTranscript = '';
let voiceInterimTranscript = '';
let voiceWasCancelled = false;

function startVoiceInput() {
  if (isSending || isPreparingAttachments || activeVoiceRecognition) return;

  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    showNotice('الإملاء الصوتي غير مدعوم في هذا المتصفح.');
    return;
  }

  voiceFinalTranscript = '';
  voiceInterimTranscript = '';
  voiceWasCancelled = false;

  const recognition = new SpeechRecognition();
  activeVoiceRecognition = recognition;
  recognition.lang = 'ar-JO';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  const returnFocusTarget = document.activeElement;
  const overlay = document.createElement('div');
  overlay.className = 'voice-recording-overlay';
  overlay.id = 'voiceRecordingOverlay';
  overlay.innerHTML = `
    <section class="voice-recording-panel" role="dialog" aria-modal="true" aria-label="التسجيل الصوتي" aria-describedby="voiceLiveTranscript" tabindex="-1">
      <div class="voice-recording-top">
        <span class="voice-recording-dot"></span>
        <span id="voiceRecordingStatus">جارٍ الاستماع...</span>
      </div>
      <div class="voice-wave" aria-hidden="true">
        ${Array.from({length: 30}, (_, i) => `<i style="--wave-i:${i}"></i>`).join('')}
      </div>
      <p class="voice-recording-hint">تحدث الآن، وسيظهر كلامك هنا</p>
      <div class="voice-live-transcript" id="voiceLiveTranscript">أنا أستمع إليك...</div>
      <div class="voice-recording-actions">
        <button type="button" class="voice-cancel-button" id="voiceCancelButton">إلغاء</button>
        <button type="button" class="voice-done-button" id="voiceDoneButton">تم</button>
      </div>
    </section>
  `;

  document.body.appendChild(overlay);

  const transcriptBox = overlay.querySelector('#voiceLiveTranscript');
  transcriptBox?.setAttribute('aria-live', 'polite');
  overlay.querySelector('#voiceCancelButton')?.focus({ preventScroll: true });
  const status = overlay.querySelector('#voiceRecordingStatus');
  const cancelButton = overlay.querySelector('#voiceCancelButton');
  const doneButton = overlay.querySelector('#voiceDoneButton');

  const refreshTranscript = () => {
    const text = (voiceFinalTranscript + ' ' + voiceInterimTranscript).trim();
    transcriptBox.textContent = text || 'أنا أستمع إليك...';
  };

  const closeOverlay = () => {
    if (!overlay.isConnected) return;
    overlay.remove();
    if (activeVoiceRecognition === recognition) {
      activeVoiceRecognition = null;
    }
    if (returnFocusTarget?.isConnected && typeof returnFocusTarget.focus === 'function') {
      returnFocusTarget.focus({ preventScroll: true });
    }
  };

  const stopAndInsert = () => {
    voiceWasCancelled = false;
    try { recognition.stop(); } catch {}
    const transcript = (voiceFinalTranscript + ' ' + voiceInterimTranscript).trim();
    closeOverlay();

    if (transcript) {
      const input = document.getElementById('messageInput');
      if (input) {
        input.value = (input.value + ' ' + transcript).trim();
        setComposerDraft(input.value);
        autoGrowComposer(input);
        input.focus();
      }
    } else {
      showNotice('لم يتم التقاط كلام واضح. حاول مرة أخرى.');
    }
  };

  cancelButton.addEventListener('click', () => {
    voiceWasCancelled = true;
    try { recognition.abort(); } catch {}
    closeOverlay();
  });

  doneButton.addEventListener('click', stopAndInsert);

  overlay.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      voiceWasCancelled = true;
      try { recognition.abort(); } catch {}
      closeOverlay();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [cancelButton, doneButton].filter(button =>
      button.isConnected && !button.disabled && button.getClientRects().length
    );
    if (!focusable.length) {
      event.preventDefault();
      overlay.querySelector('.voice-recording-panel')?.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === overlay.querySelector('.voice-recording-panel'))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  overlay.addEventListener('click', event => {
    if (event.target === overlay) {
      voiceWasCancelled = true;
      try { recognition.abort(); } catch {}
      closeOverlay();
    }
  });

  recognition.onresult = event => {
    voiceInterimTranscript = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript || '';
      if (result.isFinal) {
        voiceFinalTranscript += (voiceFinalTranscript ? ' ' : '') + text;
      } else {
        voiceInterimTranscript += text;
      }
    }
    refreshTranscript();
  };

  recognition.onerror = event => {
    if (voiceWasCancelled || event.error === 'aborted') return;
    const messages = {
      'not-allowed': 'يرجى السماح باستخدام الميكروفون من إعدادات المتصفح.',
      'service-not-allowed': 'خدمة الإملاء الصوتي غير متاحة لهذا الموقع.',
      'no-speech': 'لم نلتقط صوتاً. تحدث بالقرب من الميكروفون ثم حاول مجدداً.',
      'audio-capture': 'تعذر الوصول إلى الميكروفون. تحقق من توصيله وأذوناته.',
      'network': 'تعذر الاتصال بخدمة الإملاء الصوتي. تحقق من الإنترنت.',
      'language-not-supported': 'التعرف على اللغة العربية غير مدعوم في هذا المتصفح.'
    };
    status.textContent = messages[event.error] || 'توقف الإملاء الصوتي بسبب خطأ.';
    overlay.classList.add('voice-recording-paused');
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      showNotice(messages[event.error]);
      closeOverlay();
    } else {
      showNotice(messages[event.error] || 'تعذر استمرار الإملاء الصوتي.');
    }
  };

  recognition.onend = () => {
    if (voiceWasCancelled) return;
    status.textContent = voiceFinalTranscript.trim()
      ? 'انتهى الاستماع — اضغط تم'
      : 'توقف الاستماع — اضغط تم أو أعد المحاولة';
    overlay.classList.add('voice-recording-paused');
  };

  try {
    recognition.start();
  } catch {
    closeOverlay();
    showNotice('تعذر تشغيل الإملاء الصوتي.');
  }
}

/* ==========================================
   17. القائمة الجانبية
========================================== */

function handleSidebarBrandKeydown(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  startNewChat();
}

function renderSidebarConversationItem(item, archived = false) {
  const pinned = Boolean(item.is_pinned);
  return `
    <div class="sidebar-item${pinned && !archived ? ' sidebar-item-pinned' : ''}${item.id === currentConversationId ? ' sidebar-item-active' : ''}">
      <button class="sidebar-item-open" aria-current="${item.id === currentConversationId ? 'page' : 'false'}" aria-label="فتح المحادثة: ${escapeHtml(item.title || 'محادثة')}" title="${escapeHtml(item.title || 'محادثة')}" onclick="openSavedConversation('${escapeHtml(item.id)}')">
        <span class="sidebar-conversation-glyph kelma-icon kelma-icon-chat" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="icon-line" d="M6 7.5h20v14H15l-6 5v-5H6z"/><path class="icon-line icon-detail" d="M11 13h10M11 17h7"/></svg></span>
        <span class="sidebar-item-copy"><span class="sidebar-item-title">${escapeHtml(item.title || 'محادثة')}${pinned && !archived ? ' <span class="conversation-pin-mark" aria-label="محادثة مثبتة" title="محادثة مثبتة">📌</span>' : ''}</span></span>
      </button>
      <details class="sidebar-item-menu"><summary aria-label="خيارات المحادثة" title="خيارات المحادثة">⋯</summary>
        <div class="sidebar-item-menu-popover">
          ${!archived ? `<button type="button" onclick="event.stopPropagation(); togglePinnedConversation('${escapeHtml(item.id)}')">${pinned ? 'إلغاء تثبيت المحادثة' : 'تثبيت المحادثة'}</button><button type="button" onclick="event.preventDefault(); event.stopPropagation(); archiveCurrentConversation('${escapeHtml(item.id)}')">أرشفة المحادثة</button>` : `<button type="button" onclick="event.stopPropagation(); restoreArchivedConversation('${escapeHtml(item.id)}')">استعادة إلى السجل</button>`}
          <button type="button" onclick="event.stopPropagation(); renameConversation('${escapeHtml(item.id)}')">إعادة تسمية</button>
          <button type="button" class="item-delete" onclick="event.stopPropagation(); deleteSavedConversation('${escapeHtml(item.id)}')">حذف</button>
        </div>
      </details>
    </div>`;
}
function renderSidebar() {
  const all = getFilteredConversations();
  const pinned = all.filter(item => item.is_pinned);
  const regular = all.filter(item => !item.is_pinned);
  const visibleRegular = sidebarShowAll ? regular : regular.slice(0, Math.max(0, 8 - pinned.length));
  const items = [
    pinned.length ? `<div class="sidebar-section-label">المثبتة</div>${pinned.map(item => renderSidebarConversationItem(item)).join('')}` : '',
    regular.length ? `<div class="sidebar-section-label">${pinned.length ? 'محادثات أخرى' : 'محادثاتك'}</div>${visibleRegular.map(item => renderSidebarConversationItem(item)).join('')}` : ''
  ].filter(Boolean).join('') || (conversationSearch.trim() ? '<div class="sidebar-empty sidebar-search-empty">لا توجد نتائج مطابقة.<button type="button" onclick="setConversationSearch(&quot;&quot;)">مسح البحث</button></div>' : '<div class="sidebar-empty">لا توجد محادثات بعد.</div>');
  return `
    <div class="sidebar-backdrop ${sidebarOpen ? 'show' : ''}" onclick="closeSidebar()" aria-hidden="true"></div>
    <aside id="kelmaSidebar" class="sidebar ${sidebarOpen ? 'open' : ''}" aria-label="القائمة الرئيسية" aria-hidden="${!sidebarOpen}" ${sidebarOpen ? "" : "inert"}>
      <div class="sidebar-header">
        <div class="sidebar-brand" role="button" tabindex="0" aria-label="بدء محادثة جديدة" title="محادثة جديدة" onclick="startNewChat()" onkeydown="handleSidebarBrandKeydown(event)">
          <img class="kelma-emblem-image kelma-emblem-top sidebar-brand-mark" src="brain.svg" alt="" aria-hidden="true"><span class="sidebar-brand-name">كــلــمــة <b>AI</b></span>
        </div>
        <div class="sidebar-head-actions">
          <button class="sidebar-search-toggle" type="button" onclick="toggleSidebarSearch()" aria-label="بحث في المحادثات" aria-expanded="${sidebarSearchOpen}" aria-controls="conversationSearch" title="بحث"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 5 5"/></svg></button>
          <button class="sidebar-close" type="button" onclick="closeSidebar()" aria-label="إغلاق القائمة" title="إغلاق">×</button>
        </div>
      </div>
      ${sidebarSearchOpen ? `<div class="sidebar-search sidebar-search-active"><input id="conversationSearch" type="search" aria-label="البحث في المحادثات" placeholder="ابحث في محادثاتك..." value="${escapeHtml(conversationSearch)}" oninput="scheduleConversationSearch(this.value)" oncompositionstart="beginConversationSearchComposition()" oncompositionend="endConversationSearchComposition(this.value)" onkeydown="handleConversationSearchKeydown(event)" autocomplete="off"></div>` : ''}
      <nav class="sidebar-primary-nav" aria-label="التنقل الرئيسي">
        <button class="sidebar-nav-button ${page === 'images' ? 'active' : ''}" type="button" aria-current="${page === 'images' ? 'page' : 'false'}" onclick="openLibraryPage('images')"><span class="sidebar-nav-icon kelma-icon kelma-icon-images" aria-hidden="true"><svg viewBox="0 0 32 32"><rect class="icon-line" x="5" y="6" width="22" height="20" rx="5"/><circle class="icon-line icon-detail" cx="12" cy="13" r="2.3"/><path class="icon-line" d="m7 23 6-6 4 4 3-3 5 5"/></svg></span><span>الصور</span></button>
        <button class="sidebar-nav-button ${page === 'library' ? 'active' : ''}" type="button" aria-current="${page === 'library' ? 'page' : 'false'}" onclick="openLibraryPage('library')"><span class="sidebar-nav-icon kelma-icon kelma-icon-library" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="icon-line" d="M5 9 16 4l11 5v14l-11 5L5 23z"/><path class="icon-line" d="m5 9 11 5 11-5M16 14v14"/><path class="icon-line icon-detail" d="m10 7 11 5"/></svg></span><span>المكتبة</span></button>
        <button class="sidebar-nav-button ${(page === 'customize' || (page === 'settings' && settingsSection === 'appearance')) ? 'active' : ''}" type="button" aria-current="${(page === 'customize' || (page === 'settings' && settingsSection === 'appearance')) ? 'page' : 'false'}" onclick="openSidebarAppearance()"><span class="sidebar-nav-icon kelma-icon kelma-icon-custom" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="icon-line" d="M6 9h20M6 16h20M6 23h20"/><circle class="icon-knob" cx="12" cy="9" r="3"/><circle class="icon-knob" cx="21" cy="16" r="3"/><circle class="icon-knob" cx="15" cy="23" r="3"/></svg></span><span>تخصيص</span></button>
      </nav>
      <div class="sidebar-divider" role="separator"></div>
      <div class="sidebar-conversations" aria-label="المحادثات المحفوظة">${items}</div>
      ${regular.length > visibleRegular.length ? `<button class="sidebar-more-button" onclick="toggleSidebarShowAll()" aria-expanded="${sidebarShowAll}">${sidebarShowAll ? 'عرض أقل' : 'عرض المزيد'} <span>⌄</span></button>` : ''}
      <button class="sidebar-archived-link ${page === 'archived' ? 'active' : ''}" type="button" onclick="openArchivedConversations()" aria-current="${page === 'archived' ? 'page' : 'false'}"><span aria-hidden="true">📦</span> المحادثات المؤرشفة</button>
      <div class="sidebar-account-area">
        <button class="sidebar-account-card" type="button" onclick="openSettingsSection('main')" aria-label="فتح الإعدادات">
          <span class="sidebar-account-avatar" aria-hidden="true">${currentSession ? escapeHtml((currentSession.user?.email || 'ك').trim().charAt(0).toUpperCase()) : '👤'}</span>
          <span class="sidebar-account-copy"><strong>${currentSession ? escapeHtml(currentSession.user?.user_metadata?.full_name || currentSession.user?.user_metadata?.name || 'حسابي') : 'حساب زائر'}</strong><small>${currentSession ? escapeHtml(currentSession.user?.email || 'إدارة الحساب') : 'سجّل الدخول لحفظ محادثاتك'}</small></span>
        </button>
        ${!currentSession ? '<div class="sidebar-guest-actions"><button type="button" onclick="beginGuestAccountFlow(\'login\')">تسجيل الدخول</button><button type="button" onclick="beginGuestAccountFlow(\'register\')">إنشاء حساب مجاني</button></div>' : ''}
        <button class="sidebar-dock-chat" type="button" onclick="startNewChat()"><span aria-hidden="true">＋</span> الدردشة</button>
      </div>
    </aside>
  `;
}

/* ==========================================
   18. الشريط العلوي
========================================== */

function renderTopbar() {
  const showTopbarBack = ['settings', 'account', 'customize', 'history', 'archived', 'library', 'images', 'developer', 'developer-lock'].includes(page);
  return `
    <header class="topbar">
      <div class="topbar-right">
        ${showTopbarBack ? `
          <button class="menu-toggle menu-toggle-back" type="button" onclick="goBack()" aria-label="العودة إلى الصفحة السابقة" title="رجوع">
            <svg class="menu-toggle-back-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        ` : `
          <button class="menu-toggle" onclick="toggleSidebar()" aria-label="فتح القائمة" aria-expanded="${sidebarOpen}" aria-controls="kelmaSidebar" title="القائمة">
            <svg class="menu-toggle-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="25" height="25" aria-hidden="true" focusable="false" style="display:block!important;width:25px!important;height:25px!important;min-width:25px!important;max-width:25px!important;opacity:1!important;visibility:visible!important;overflow:visible!important;fill:none!important;stroke:#8FE2C4!important;stroke-width:2!important;stroke-linecap:round!important;stroke-linejoin:round!important"><path d="M4 7H24 M4 14H19 M4 21H15" fill="none" stroke="#8FE2C4" stroke-width="2" stroke-linecap="round"></path></svg>
          </button>
        `}
      </div>
      ${(page === 'home' || !currentSession || showTopbarBack || (page === 'chat' && (!currentConversationId || messages.length > 0))) ? `
        <div class="topbar-left">
        ${page === 'chat' && messages.length > 0 && !isTemporaryChat ? `
          <div class="chat-header-menu-wrap">
            <button class="chat-more-button" type="button" onclick="toggleChatMenu()" aria-label="خيارات المحادثة" title="خيارات المحادثة" aria-haspopup="menu" aria-expanded="${chatMenuOpen}">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/></svg>
            </button>
            ${chatMenuOpen ? `
              <div class="chat-more-menu" role="menu" aria-label="خيارات المحادثة">
                <button type="button" role="menuitem" onclick="chatMenuOpen=false;startNewChat()">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>محادثة جديدة</span>
                </button>
                ${currentSession && currentConversationId ? `
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;renameConversation('${escapeHtml(currentConversationId)}')">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.8 4.3 4.3-.8L19.8 7.7a2.1 2.1 0 0 0-3-3L4 16.5Z"/><path d="m14.8 6.7 3 3"/></svg><span>إعادة تسمية المحادثة</span>
                  </button>
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;render();shareCurrentConversation()">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.6 6.6-4.2M8.7 13.4l6.6 4.2"/></svg><span>مشاركة المحادثة</span>
                  </button>
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;render();showCurrentConversationAttachments()">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h6l5 5v13H5V3h3Z"/><path d="M14 3v6h5M8 14h8M8 18h6"/></svg><span>الملفات والمرفقات</span>
                  </button>
                  <div class="chat-more-menu-divider" role="separator"></div>
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;togglePinnedConversation('${escapeHtml(currentConversationId)}')">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4 8 0 1 5 3 3v2H4v-2l3-3 1-5ZM12 14v7"/></svg><span>${isConversationPinned(currentConversationId) ? 'إلغاء التثبيت' : 'إضافة إلى المفضلة'}</span>
                  </button>
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;archiveCurrentConversation('${escapeHtml(currentConversationId)}',true)">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v4H4zM6 9v10h12V9M9 13h6"/></svg><span>أرشفة المحادثة</span>
                  </button>
                  <div class="chat-more-menu-divider" role="separator"></div>
                  <button type="button" role="menuitem" class="is-danger" onclick="chatMenuOpen=false;deleteSavedConversation('${escapeHtml(currentConversationId)}')">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg><span>حذف المحادثة</span>
                  </button>
                ` : ''}
              </div>
            ` : ''}
          </div>
        ` : ''}
          ${(page === 'home' || (page === 'chat' && !currentConversationId)) ? `
            <button class="topbar-temporary-button${isTemporaryChat ? ' is-active' : ''}" type="button" onclick="toggleTemporaryChat()" aria-label="${isTemporaryChat ? 'إلغاء الدردشة المؤقتة' : 'بدء دردشة مؤقتة'}" title="${isTemporaryChat ? 'إلغاء الدردشة المؤقتة' : 'دردشة مؤقتة'}" aria-pressed="${isTemporaryChat}">
              <svg class="temporary-chat-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"></circle><path d="M12 7v5l3.2 2"></path></svg><span class="temporary-chat-label">مؤقتة</span>
            </button>` : ''}
          ${!currentSession && !showTopbarBack ? `<button class="topbar-login" onclick="beginGuestAccountFlow('login')">تسجيل الدخول</button>` : ''}
        </div>` : ''}
    </header>
  `;
}

/* ==========================================
   20. تسجيل الدخول
========================================== */

function renderLoginPage() {
  const attachmentLogin = safeGetItem(GUEST_ATTACHMENT_LOGIN_KEY) === '1';
  return `
    <main class="auth-page">
      <div class="auth-card ${attachmentLogin ? 'auth-card-attachment' : ''}">
        <div class="auth-brand-kicker"><span class="auth-brand-dot"></span> كلمة AI · مساحة ذكية لأفكارك</div>
        <div class="home-logo brain-logo" aria-label="كلمة AI"><img src="brain.svg" alt="" aria-hidden="true"></div>
        <h1>${attachmentLogin ? 'افتح إمكانيات المرفقات' : 'مرحباً بعودتك'}</h1>
        <p>${attachmentLogin ? 'تسجيل الدخول مطلوب لرفع الصور والملفات واستخدام الكاميرا داخل محادثاتك.' : 'سجّل الدخول لمتابعة محادثاتك.'}</p>
        ${attachmentLogin ? `
          <section class="auth-attachment-info" aria-label="مزايا المرفقات بعد تسجيل الدخول">
            <div><span aria-hidden="true">▧</span><span>رفع الصور واستخدام الكاميرا</span></div>
            <div><span aria-hidden="true">▤</span><span>إرفاق ملفات PDF وWord وExcel</span></div>
            <div><span aria-hidden="true">↗</span><span>تحليل المرفقات داخل المحادثة</span></div>
          </section>
          <p class="auth-attachment-hint">يمكنك إنشاء حساب مجاني للبدء، أو العودة للمتابعة كزائر دون مرفقات.</p>
        ` : ''}
        ${safeGetItem(GUEST_PENDING_IMPORT_KEY) ? '<div class="auth-guest-restore-note">ستتم محاولة حفظ محادثتك السابقة في حسابك بعد تسجيل الدخول.</div>' : ''}
        <button class="google-login-button" type="button" onclick="signInWithGoogle()"><span aria-hidden="true">G</span> المتابعة باستخدام Google</button>
        <div class="auth-divider"><span>أو باستخدام البريد الإلكتروني</span></div>
        <form class="auth-form" onsubmit="event.preventDefault();signInWithEmail()">
          <label for="loginEmail">البريد الإلكتروني</label>
          <input id="loginEmail" type="email" autocomplete="email" inputmode="email" required maxlength="254" placeholder="name@example.com">
          <label for="loginPassword">كلمة المرور</label>
          <div class="auth-password-wrap">
            <input id="loginPassword" type="password" autocomplete="current-password" required placeholder="كلمة المرور">
            <button class="auth-password-toggle" type="button" onclick="toggleAuthPassword('loginPassword',this)" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
          </div>
          <button id="loginSubmit" class="primary-button auth-submit" type="submit">تسجيل الدخول</button>
        </form>
        <p class="auth-switch"><button type="button" onclick="sendPasswordReset()">نسيت كلمة المرور؟</button></p>
        <p class="auth-switch">ليس لديك حساب؟ <button type="button" onclick="go('register')">إنشاء حساب مجاني</button></p>
        ${attachmentLogin ? '<p class="auth-switch auth-guest-return"><button type="button" onclick="safeRemoveItem(\'kelma_guest_attachment_login\');go(\'chat\')">العودة والمتابعة كزائر</button></p>' : ''}
        <div class="auth-security-note"><span aria-hidden="true">◇</span><span>بيانات الدخول تُستخدم للوصول إلى حسابك ومحادثاتك المحفوظة.</span></div>
      </div>
    </main>
  `;
}

/* ==========================================
   21. إنشاء حساب
========================================== */

function renderRegisterPage() {
  return `
    <main class="auth-page">
      <div class="auth-card">
        <div class="auth-brand-kicker"><span class="auth-brand-dot"></span> كلمة AI · مساحة ذكية لأفكارك</div>
        <div class="home-logo brain-logo" aria-label="كلمة AI"><img src="brain.svg" alt="" aria-hidden="true"></div>
        <h1>أنشئ حسابك</h1>
        <p>ابدأ استخدام كلمة AI واحفظ محادثاتك.</p>
        ${safeGetItem(GUEST_PENDING_IMPORT_KEY) ? '<div class="auth-guest-restore-note">ستتم محاولة حفظ محادثتك السابقة في حسابك بعد إنشاء الحساب.</div>' : ''}
        <button class="google-login-button" type="button" onclick="signInWithGoogle()"><span aria-hidden="true">G</span> المتابعة باستخدام Google</button>
        <div class="auth-divider"><span>أو باستخدام البريد الإلكتروني</span></div>
        <form class="auth-form" onsubmit="event.preventDefault();signUpWithEmail()">
          <label for="registerEmail">البريد الإلكتروني</label>
          <input id="registerEmail" type="email" autocomplete="email" inputmode="email" required maxlength="254" placeholder="name@example.com">
          <label for="registerPassword">كلمة المرور</label>
          <div class="auth-password-wrap">
            <input id="registerPassword" type="password" autocomplete="new-password" required minlength="8" placeholder="8 أحرف على الأقل">
            <button class="auth-password-toggle" type="button" onclick="toggleAuthPassword('registerPassword',this)" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
          </div>
          <label for="registerConfirmPassword">تأكيد كلمة المرور</label>
          <div class="auth-password-wrap">
            <input id="registerConfirmPassword" type="password" autocomplete="new-password" required minlength="8" placeholder="أعد كتابة كلمة المرور">
            <button class="auth-password-toggle" type="button" onclick="toggleAuthPassword('registerConfirmPassword',this)" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
          </div>
          <button class="primary-button auth-submit" type="submit">إنشاء الحساب</button>
        </form>
        <p class="auth-switch">لديك حساب بالفعل؟ <button type="button" onclick="go('login')">تسجيل الدخول</button></p>
        <div class="auth-security-note"><span aria-hidden="true">◇</span><span>أنشئ حساباً لحفظ محادثاتك والعودة إليها لاحقاً.</span></div>
      </div>
    </main>
  `;
}

function toggleAuthPassword(inputId, button) {
  const input = document.getElementById(inputId);
  if (!input || !button) return;
  const reveal = input.type === 'password';
  input.type = reveal ? 'text' : 'password';
  button.textContent = reveal ? 'إخفاء' : 'إظهار';
  button.setAttribute('aria-label', reveal ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
  button.setAttribute('aria-pressed', String(reveal));
}

function getAuthErrorMessage(error, action) {
  const message = String(error?.message || '').toLowerCase();
  if (/invalid login credentials|invalid credentials/.test(message)) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  if (/email not confirmed/.test(message)) return 'يرجى تأكيد بريدك الإلكتروني أولاً، ثم حاول تسجيل الدخول.';
  if (/user already registered|already been registered/.test(message)) return 'هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول بدلاً من إنشاء حساب جديد.';
  if (/password.*(weak|short)|weak password/.test(message)) return 'كلمة المرور ضعيفة. استخدم كلمة مرور أطول وأكثر أماناً.';
  if (/rate limit|too many requests/.test(message)) return 'تم إجراء محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.';
  if (/network|fetch failed|failed to fetch/.test(message)) return 'تعذر الاتصال بالخدمة. تحقق من اتصال الإنترنت وحاول مجدداً.';
  if (/expired|invalid.*(token|otp)|token.*(expired|invalid)|otp_expired/.test(message)) return 'رابط الاستعادة غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.';
  if (/password.*(weak|short)|weak password/.test(message)) return 'كلمة المرور ضعيفة. استخدم كلمة مرور أطول وأكثر أماناً.';
  if (/redirect|provider is not enabled|unsupported provider/.test(message)) return 'تسجيل الدخول عبر Google غير مهيأ حالياً. جرّب البريد الإلكتروني أو تواصل مع الدعم.';
  if (action === 'login') return 'تعذر تسجيل الدخول حالياً. تحقق من البيانات وحاول مجدداً.';
  if (action === 'register') return 'تعذر إنشاء الحساب حالياً. تحقق من البيانات وحاول مجدداً.';
  if (action === 'reset') return 'تعذر إرسال رابط الاستعادة حالياً. حاول مجدداً بعد قليل.';
  if (action === 'update-password') return 'تعذر تحديث كلمة المرور. اطلب رابط استعادة جديداً وحاول مجدداً.';
  return 'تعذر إكمال تسجيل الدخول باستخدام Google حالياً.';
}

/* ==========================================
   22. صفحة المحادثة
========================================== */


function updateConversationSearchNavigator() {
  const state = activeConversationSearch;
  const label = document.getElementById('conversationSearchPosition');
  if (!state || !label) return;
  const total = state.matches.length;
  const currentCount = state.occurrenceCounts?.[state.index] || 0;
  const perTerm = state.termOccurrenceCounts?.[state.index] || [];
  const termSummary = getConversationSearchTerms(state.query || '')
    .map((term, termIndex) => `${term}: ${perTerm[termIndex] || 0}`)
    .join(' · ');
  label.textContent = total
    ? `الرسالة ${state.index + 1} من ${total} · ${currentCount} مواضع — ${termSummary}`
    : 'لا توجد رسائل مطابقة';
  const buttons = document.querySelectorAll('.conversation-search-navigator-actions button');
  if (buttons.length >= 2) {
    buttons[0].disabled = total < 2;
    buttons[1].disabled = total < 2;
  }
}

function focusConversationSearchMatch(index, behavior = 'smooth') {
  const state = activeConversationSearch;
  const area = document.getElementById('chatMessages');
  if (!state || !area || !state.matches.length) return;
  state.index = (index + state.matches.length) % state.matches.length;
  const targetIndex = state.matches[state.index];
  const target = area.querySelector(`[data-message-index="${targetIndex}"]`);
  if (!target) return;

  area.querySelectorAll('.message-search-term-highlight').forEach(mark => {
    mark.replaceWith(...Array.from(mark.childNodes));
  });
  area.querySelectorAll('.message-search-highlight').forEach(node => node.classList.remove('message-search-highlight'));

  target.classList.add('message-search-highlight');
  target.setAttribute('tabindex', '-1');
  target.setAttribute('aria-label', 'رسالة تحتوي على مواضع مطابقة لكلمات البحث');
  target.focus({ preventScroll: true });

  const terms = getConversationSearchTerms(state.query || '');
  const content = target.querySelector('.message-content');
  let firstHighlight = null;
  let highlightedCount = 0;
  if (content && terms.length) {
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.closest('script,style,code,pre,.message-search-term-highlight')
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      }
    });
    const textNodes = [];
    let textNode;
    while ((textNode = walker.nextNode())) textNodes.push(textNode);
    textNodes.forEach(node => {
      const ranges = findAllArabicSearchMatches(node.nodeValue || '', terms);
      for (let index = ranges.length - 1; index >= 0; index--) {
        const match = ranges[index];
        const range = document.createRange();
        range.setStart(node, match.start);
        range.setEnd(node, match.end);
        const mark = document.createElement('mark');
        mark.className = 'message-search-term-highlight';
        mark.setAttribute('aria-label', 'كلمة مطابقة');
        try {
          range.surroundContents(mark);
          firstHighlight = mark;
          highlightedCount++;
        } catch (error) {
          console.warn('Could not highlight search occurrence:', error);
        }
      }
    });
  }
  if (state.occurrenceCounts) state.occurrenceCounts[state.index] = highlightedCount || state.occurrenceCounts[state.index] || 0;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  (firstHighlight || target).scrollIntoView({
    behavior: reduceMotion ? 'auto' : behavior,
    block: 'center',
    inline: 'nearest'
  });
  updateConversationSearchNavigator();
  updateChatScrollButton(area);
}

function navigateConversationSearch(direction) {
  const state = activeConversationSearch;
  if (!state || !state.matches.length) return;
  focusConversationSearchMatch(state.index + (Number(direction) < 0 ? -1 : 1));
}

function clearActiveConversationSearch() {
  activeConversationSearch = null;
  document.querySelectorAll('.message-search-highlight').forEach(node => {
    node.classList.remove('message-search-highlight');
    node.removeAttribute('aria-label');
    node.removeAttribute('tabindex');
  });
  document.getElementById('conversationSearchNavigator')?.remove();
}

function renderChatPage() {
  const title = savedConversations.find(
    item => item.id === currentConversationId
  )?.title || 'محادثة جديدة';

  return `
    <main class="chat-page">

      ${activeConversationSearch?.conversationId === currentConversationId ? `
        <div class="conversation-search-navigator" id="conversationSearchNavigator" role="region" aria-label="نتائج البحث داخل المحادثة">
          <div class="conversation-search-navigator-copy">
            <strong>نتائج البحث</strong>
            <span id="conversationSearchPosition" aria-live="polite">جارٍ تحديد النتائج...</span>
          </div>
          <div class="conversation-search-navigator-actions">
            <button type="button" onclick="navigateConversationSearch(-1)" aria-label="النتيجة السابقة" title="النتيجة السابقة">↑</button>
            <button type="button" onclick="navigateConversationSearch(1)" aria-label="النتيجة التالية" title="النتيجة التالية">↓</button>
            <button type="button" onclick="clearActiveConversationSearch()" aria-label="إغلاق البحث" title="إغلاق البحث">×</button>
          </div>
        </div>` : ''}

      <section
        class="chat-messages"
        id="chatMessages"
        data-conversation-id="${escapeHtml(currentConversationId || '')}">

        ${renderMessages()}

      </section>

      ${renderGuestUsagePanel()}

      <button type="button" class="chat-scroll-latest" id="chatScrollLatest"
        onclick="scrollChatToLatest()" aria-label="الانتقال إلى أحدث رسالة" title="الانتقال إلى أحدث رسالة" hidden>
        ↓ <span>أحدث رسالة</span>
      </button>

      <section class="chat-composer">

        ${renderSelectedAttachments()}

        <div class="composer-box">

          <textarea
            id="messageInput"
            aria-label="اكتب رسالتك إلى كلمة AI" placeholder="اسأل كلمة AI عن أي شيء..."
            rows="1"
            oninput="setComposerDraft(this.value); autoGrowComposer(this)"
            >${escapeHtml(composerDraft)}</textarea>

          <div class="composer-actions">

            <div class="composer-tools" id="attachmentMenuHost">

              <button
                type="button"
                class="composer-add"
                onclick="toggleAttachmentMenu()"
                title="إضافة صورة أو ملف"
                aria-label="إضافة صورة أو ملف"
                aria-haspopup="menu"
                aria-controls="attachmentMenu"
                aria-expanded="false"
                ${isSending || isPreparingAttachments ? "disabled" : ""}>
                <svg class="kelma-attach-art" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="m11.5 16.5 8.2-8.2a4.6 4.6 0 0 1 6.5 6.5L14 27a7 7 0 0 1-9.9-9.9L17 4.2"/><path d="m9.1 18.9 10.6-10.6"/></svg>
              </button>

            </div>

            <div class="composer-send-actions">
              <button
                type="button"
                class="composer-live-voice ${liveVoiceChatActive ? 'is-active' : ''}"
                id="liveVoiceButton"
                onclick="startLiveVoiceChat()"
                title="${liveVoiceChatActive ? 'إيقاف المحادثة الصوتية' : 'محادثة صوتية مباشرة'}"
                aria-label="محادثة صوتية مباشرة"
                aria-pressed="${liveVoiceChatActive ? 'true' : 'false'}"
                ${isSending || isPreparingAttachments ? "disabled" : ""}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4M7 6v12M11 3v18M15 7v10M19 10v4M23 11v2"/></svg>
              </button>
              <button
                type="button"
                class="composer-mic"
                onclick="startVoiceInput()"
                title="الإملاء الصوتي"
                aria-label="الإملاء الصوتي"
                ${isSending || isPreparingAttachments ? "disabled" : ""}>
                <svg class="kelma-mic-art" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="11" y="3.5" width="10" height="17" rx="5"/><path d="M7 15.5a9 9 0 0 0 18 0M16 24.5V29M11.5 29h9"/></svg>
              </button>
              <button
                type="button"
                class="send-button"
                onclick="sendPrompt()"
                aria-label="إرسال الرسالة"
                ${isSending || isPreparingAttachments ? 'disabled' : ''}>
                <svg class="kelma-send-art" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M4.5 15.2 27 5.5l-7.2 21-4.1-9.1-11.2-2.2Z"/><path d="m15.7 17.4 7.1-7.1"/></svg>
              </button>
            </div>

          </div>

        </div>

      </section>

    </main>
  `;
}

/* ==========================================
   23. سجل المحادثات
========================================== */

function renderArchivedPage() {
  const conversations = getFilteredConversations(true);
  return `
    <main class="standard-page settings-page history-page archived-page">
      <div class="page-heading"><h1>المحادثات المؤرشفة</h1><p>محادثاتك المؤرشفة محفوظة هنا، ويمكنك استعادتها في أي وقت.</p></div>
      <div class="history-list">
        ${conversations.length ? conversations.map(item => `
          <div class="history-card">
            <button class="history-card-main" onclick="openSavedConversation('${escapeHtml(item.id)}')"><span class="history-icon">▤</span><span><strong>${escapeHtml(item.title || 'محادثة جديدة')}</strong><small class="history-card-date">${escapeHtml(formatConversationActivityDate(item.updated_at))}</small></span></button>
            <div class="archived-card-actions"><button type="button" onclick="restoreArchivedConversation('${escapeHtml(item.id)}')">استعادة</button><button type="button" class="item-delete" onclick="deleteSavedConversation('${escapeHtml(item.id)}')">حذف</button></div>
          </div>`).join('') : `<div class="history-empty-state"><span class="history-empty-icon" aria-hidden="true">📦</span><strong>لا توجد محادثات مؤرشفة</strong><p>عندما تؤرشف محادثة، ستظهر هنا ويمكنك استعادتها لاحقاً.</p></div>`}
      </div>
    </main>`;
}

function renderHistoryPage() {
  return `
    <main class="standard-page history-page">

      <div class="page-heading">

        <h1>محادثاتي</h1>

        <p>
          استعرض محادثاتك السابقة وتابع من حيث توقفت.
        </p>

      </div>

      <div class="history-search">

        <input
          id="historyConversationSearch"
          type="search"
          aria-label="البحث في المحادثات"
          aria-controls="historySearchResults"
          placeholder="ابحث عن محادثة أو كلمة داخلها..."
          value="${escapeHtml(conversationSearch)}"
          oninput="scheduleConversationSearch(this.value)"
          oncompositionstart="beginConversationSearchComposition()"
          oncompositionend="endConversationSearchComposition(this.value)"
          onkeydown="handleConversationSearchKeydown(event)"
          autocomplete="off">

      </div>

      <div class="history-list" id="historySearchResults" aria-live="polite" aria-relevant="additions text">

        ${renderHistoryItems()}

      </div>

    </main>
  `;
}

function getLibrarySearchableText(item) {
  const parts = [item?.name, item?.messageContent];
  // بعض الإصدارات أو أنواع المرفقات قد تحفظ نصاً مستخرجاً ضمن بيانات JSONB.
  // نقرأ حقول النص الموجودة فقط، ولا نفترض وجود عمود أو مخطط جديد.
  if (item && typeof item === 'object') {
    Object.entries(item).forEach(([key, value]) => {
      if (/(text|content|ocr)/i.test(key) && typeof value === 'string') parts.push(value);
    });
  }
  return parts.filter(Boolean).join(' ').slice(0, 50000).toLocaleLowerCase();
}

function getLibraryMatchExcerpt(item, query) {
  if (!query) return '';
  const name = String(item?.name || '').toLocaleLowerCase();
  if (name.includes(query)) return '';
  const searchable = getLibrarySearchableText(item);
  const index = searchable.indexOf(query);
  if (index < 0) return '';
  const start = Math.max(0, index - 55);
  const end = Math.min(searchable.length, index + query.length + 85);
  return (start > 0 ? '…' : '') + searchable.slice(start, end).trim() + (end < searchable.length ? '…' : '');
}

function renderLibraryPage(imagesOnly = false) {
  const allFiles = libraryItems.filter(item => !imagesOnly || isImageAttachment(item));
  const query = librarySearch.trim().toLocaleLowerCase();
  const files = allFiles.filter(item => {
    const image = isImageAttachment(item);
    const matchesType = imagesOnly || libraryFilter === 'all' ||
      (libraryFilter === 'images' && image) ||
      (libraryFilter === 'files' && !image);
    const matchesText = !query || getLibrarySearchableText(item).includes(query);
    return matchesType && matchesText;
  });
  const imageCount = allFiles.filter(isImageAttachment).length;
  const fileCount = allFiles.length - imageCount;
  return `
    <main class="standard-page settings-page library-page">
      <div class="page-heading">
        <h1>${imagesOnly ? 'معرض الصور' : 'المكتبة'}</h1>
        <p>${imagesOnly ? 'استعرض الصور التي أرفقتها في محادثاتك وافتح المحادثة الأصلية.' : 'كل الملفات والصور التي أرفقتها في محادثاتك.'}</p>
      </div>
      ${imagesOnly ? `
        <section class="images-library-intro">
          <div class="images-library-intro-icon" aria-hidden="true">▧</div>
          <div class="images-library-intro-copy">
            <strong>صورك في مكان واحد</strong>
            <p>هذه الصفحة تعرض الصور المرفقة في محادثاتك المحفوظة. يمكنك فتح المحادثة المرتبطة بكل صورة للرجوع إلى سياقها.</p>
          </div>
          <button type="button" class="images-library-add" onclick="startNewChat()">إرفاق صورة</button>
        </section>
      ` : ''}
      <div class="library-toolbar">
        <label class="library-search-wrap">
          <span aria-hidden="true">⌕</span>
          <input type="search" aria-label="البحث في المكتبة" placeholder="${imagesOnly ? 'ابحث باسم الصورة...' : 'ابحث باسم الملف...'}" value="${escapeHtml(librarySearch)}" oninput="setLibrarySearch(this.value)">
        </label>
        ${!imagesOnly ? `<div class="library-filters" role="group" aria-label="تصفية عناصر المكتبة">
          <button type="button" class="library-filter ${libraryFilter === 'all' ? 'active' : ''}" aria-pressed="${libraryFilter === 'all'}" onclick="setLibraryFilter('all')">الكل <span>${allFiles.length}</span></button>
          <button type="button" class="library-filter ${libraryFilter === 'images' ? 'active' : ''}" aria-pressed="${libraryFilter === 'images'}" onclick="setLibraryFilter('images')">الصور <span>${imageCount}</span></button>
          <button type="button" class="library-filter ${libraryFilter === 'files' ? 'active' : ''}" aria-pressed="${libraryFilter === 'files'}" onclick="setLibraryFilter('files')">الملفات <span>${fileCount}</span></button>
        </div>` : `<div class="library-result-count">${imageCount} صورة محفوظة</div>`}
      </div>
      <div class="library-grid">
        ${libraryItemsLoading ? '<div class="library-loading" role="status"><span class="library-loading-spinner" aria-hidden="true"></span><strong>جارٍ تحميل المحتوى</strong><p>لحظات ونجهّز ملفاتك وصورك.</p></div>' : files.length ? files.map(file => {
          const name = file.name || 'مرفق';
          const size = formatAttachmentSize(file.size);
          const path = file.path || '';
          const matchExcerpt = getLibraryMatchExcerpt(file, query);
          const preview = isImageAttachment(file) && file.url
            ? `<img class="library-thumb" src="${escapeHtml(file.url)}" data-path="${escapeHtml(path)}" alt="" loading="lazy" onerror="refreshAttachmentImage(this)">`
            : `<span class="library-file-icon">${isImageAttachment(file) ? '▧' : escapeHtml(file.icon || '▤')}</span>`;
          return `
            <article class="library-item ${imagesOnly ? 'library-image-item' : ''}" data-library-index="${libraryItems.indexOf(file)}" data-library-name="${escapeHtml(name.toLocaleLowerCase())}">
              <button class="library-item-open" type="button" onclick="openLibraryConversation('${safeInlineValue(file.conversationId || '')}')" aria-label="فتح المحادثة التي تحتوي على ${escapeHtml(name)}">
                <span class="library-item-preview">
                  ${preview}
                  ${imagesOnly ? '<span class="library-image-open-hint">فتح المحادثة ↗</span>' : ''}
                </span>
              </button>
              <strong title="${escapeHtml(name)}">${escapeHtml(name)}</strong>
              <small>${file.createdAt ? new Date(file.createdAt).toLocaleDateString('ar') : 'ملف محفوظ'}${size ? ' · ' + escapeHtml(size) : ''}</small>
              ${matchExcerpt ? `<p class="library-match-context"><span>مطابقة في سياق المحادثة</span> ${escapeHtml(matchExcerpt)}</p>` : ''}
              <div class="library-item-actions">
                <button type="button" class="library-download-button" ${path ? '' : 'disabled'} onclick="downloadStoredAttachment(decodeURIComponent('${safeInlineValue(path)}'),decodeURIComponent('${safeInlineValue(name)}'))">تنزيل</button>
                <button type="button" class="library-open-chat-button" onclick="openLibraryConversation('${safeInlineValue(file.conversationId || '')}')">فتح المحادثة</button>
              </div>
            </article>`;
        }).join('') : `<div class="library-empty ${imagesOnly ? 'images-library-empty' : ''}"><span aria-hidden="true">${query ? '⌕' : '▤'}</span><strong>${query ? 'لا توجد نتائج مطابقة' : (allFiles.length ? 'لا توجد عناصر في هذا التصنيف' : (imagesOnly ? 'لا توجد صور محفوظة بعد' : 'مكتبتك فارغة حالياً'))}</strong><p>${query ? 'جرّب اسماً آخر أو امسح البحث.' : (imagesOnly ? 'أرفق صورة في محادثة جديدة، وستظهر هنا بعد حفظ المحادثة.' : 'أرفق صورة أو مستنداً في محادثة، وسيظهر هنا تلقائياً.')}</p>${query ? '<button type="button" onclick="setLibrarySearch(\'\')">مسح البحث</button>' : (imagesOnly ? '<button type="button" class="primary-button" onclick="startNewChat()">ابدأ محادثة وأرفق صورة</button>' : '')}</div>`}
        <div class="library-search-empty" hidden><strong>لا توجد نتائج مطابقة</strong><p>جرّب اسماً آخر أو امسح البحث.</p><button type="button" onclick="setLibrarySearch('')">مسح البحث</button></div>
      </div>
    </main>`;
}
function setLibraryFilter(filter) {
  if (!['all', 'images', 'files'].includes(filter)) return;
  libraryFilter = filter;
  render();
}

function setLibrarySearch(value) {
  librarySearch = String(value || '');
  const query = librarySearch.trim().toLocaleLowerCase();
  const cards = Array.from(document.querySelectorAll('.library-item'));
  let visibleCount = 0;
  cards.forEach(card => {
    const itemIndex = Number(card.dataset.libraryIndex);
    const item = Number.isInteger(itemIndex) ? libraryItems[itemIndex] : null;
    const searchable = item ? getLibrarySearchableText(item) : (card.dataset.libraryName || '');
    const visible = !query || searchable.includes(query);
    card.hidden = !visible;
    if (visible) visibleCount++;
  });
  const empty = document.querySelector('.library-search-empty');
  if (empty) empty.hidden = !query || visibleCount > 0;
  const baseEmpty = document.querySelector('.library-empty');
  if (baseEmpty) baseEmpty.hidden = !!query;
}

function renderCustomizePage() {
  const mode = safeGetItem('kelma_chat_appearance') || 'comfortable';
  const theme = safeGetItem('kelma_app_theme') || 'dark';
  const choice = (title, description, active, action, label) => `
    <div class="settings-card customize-option ${active ? 'is-active' : ''}">
      <div class="customize-option-copy"><strong>${title}</strong><p>${description}</p></div>
      <button type="button" class="customize-select ${active ? 'active' : ''}" onclick="${action}">${active ? 'مفعّل ✓' : label}</button>
    </div>`;
  return `
    <main class="standard-page customize-page settings-subpage">
      <div class="page-heading settings-subpage-heading"><h1>تخصيص التجربة</h1><p>اضبط مظهر التطبيق وطريقة عرض المحادثات بما يناسبك.</p></div>
      <section class="customize-section" aria-labelledby="customize-theme-title">
        <div class="customize-section-heading"><h2 id="customize-theme-title">مظهر التطبيق</h2><p>يتغير شكل الواجهة بالكامل عند اختيارك.</p></div>
        ${choice('الوضع الداكن','خلفية داكنة ولمسات زمردية وتركوازية.',theme === 'dark',"applyAppTheme('dark')",'اختيار')}
        ${choice('الوضع الفاتح','ألوان هادئة وواضحة للقراءة نهاراً.',theme === 'light',"applyAppTheme('light')",'اختيار')}
      </section>
      <section class="customize-section" aria-labelledby="customize-density-title">
        <div class="customize-section-heading"><h2 id="customize-density-title">كثافة المحادثة</h2><p>اختر مقدار المسافة بين الرسائل.</p></div>
        ${choice('العرض المريح','مسافات أوسع وقراءة هادئة.',mode === 'comfortable',"applyChatAppearance('comfortable')",'اختيار')}
        ${choice('العرض المدمج','يعرض محتوى أكثر في مساحة أقل.',mode === 'compact',"applyChatAppearance('compact')",'اختيار')}
      </section>
      <div class="settings-card customize-note"><strong>إعداداتك محفوظة على هذا الجهاز</strong><p>يمكنك تغيير المظهر وكثافة المحادثة في أي وقت من هذه الصفحة أو من الإعدادات.</p></div>
    </main>`;
}

/* ==========================================
   24. الحساب
========================================== */


function kelmaActionIcon(name) {
  const shapes = {
    settings:'<circle cx="16" cy="16" r="4"/><path d="M16 3v5M16 24v5M3 16h5M24 16h5M7 7l3.5 3.5M21.5 21.5 25 25M25 7l-3.5 3.5M10.5 21.5 7 25"/>',
    account:'<circle cx="16" cy="10.5" r="5"/><path d="M5 28c1.5-6 5.3-9 11-9s9.5 3 11 9"/>',
    sliders:'<path d="M5 8h22M5 16h22M5 24h22"/><circle cx="12" cy="8" r="3"/><circle cx="21" cy="16" r="3"/><circle cx="15" cy="24" r="3"/>',
    developer:'<rect x="3" y="5" width="26" height="18" rx="2.5"/><path d="M11 28h10M16 23v5M11 11l-3 3 3 3M21 11l3 3-3 3"/>',
    customize:'<path d="M5 8h22M5 16h22M5 24h22"/><circle cx="12" cy="8" r="3"/><circle cx="21" cy="16" r="3"/><circle cx="15" cy="24" r="3"/>',
    history:'<path d="M6 13a10 10 0 1 1 2 9M6 6v7h7M16 10v7l5 3"/>',
    language:'<circle cx="16" cy="16" r="11"/><path d="M5 16h22M16 5c5 5 5 17 0 22M16 5c-5 5-5 17 0 22"/>',
    appearance:'<path d="M16 4a12 12 0 1 0 12 12A10 10 0 0 1 16 4z"/>',
    memory:'<path d="M16 5c-5-4-11 1-9 6-4 3-2 9 2 10-1 5 4 8 7 5 3 3 8 0 7-5 4-1 6-7 2-10 2-5-4-10-9-6zM16 7v18"/>',
    privacy:'<path d="M16 4 26 8v7c0 7-4 11-10 14C10 26 6 22 6 15V8zM11 16l3.5 3.5L21 13"/>',
    help:'<circle cx="16" cy="16" r="11"/><path d="M12.5 12a3.6 3.6 0 1 1 5.7 2.9c-1.5 1-2.2 1.7-2.2 3.6M16 23v.2"/>',
    about:'<circle cx="16" cy="16" r="11"/><path d="M16 14v7M16 10v.2"/>'
  };
  const key = shapes[name] ? name : 'about';
  return '<span class="kelma-ui-icon"><svg viewBox="0 0 32 32" aria-hidden="true">' + shapes[key] + '</svg></span>';
}

function renderAccountPage(backToSettings = false) {
  const user = currentSession?.user;
  const email = user?.email || '';
  const metadata = user?.user_metadata || {};
  const displayName = String(
    metadata.full_name || metadata.name || metadata.display_name || ''
  ).trim().slice(0, 120);
  const avatarCandidate = metadata.avatar_url || metadata.picture || '';
  let avatarUrl = '';
  try {
    const parsedAvatar = new URL(String(avatarCandidate));
    if (parsedAvatar.protocol === 'https:') avatarUrl = parsedAvatar.href;
  } catch { /* تجاهل روابط الصور غير الصالحة */ }
  const initial = (displayName[0] || email.trim()[0] || '؟').toUpperCase();
  const providerName = user?.app_metadata?.provider ||
    user?.app_metadata?.providers?.[0] || 'email';
  const provider = providerName === 'google' ? 'Google' :
    providerName === 'email' ? 'البريد الإلكتروني' : 'مزود تسجيل الدخول';
  const joinedDate = user?.created_at ? new Date(user.created_at) : null;
  const joined = joinedDate && !Number.isNaN(joinedDate.getTime())
    ? joinedDate.toLocaleDateString('ar') : '';
  const action = (icon, title, description, handler) => `
    <button type="button" class="account-action-row" onclick="${handler}">
      <span class="account-action-icon" aria-hidden="true">${kelmaActionIcon(icon)}</span>
      <span class="account-action-copy"><strong>${title}</strong><small>${description}</small></span>
      <span class="account-action-arrow" aria-hidden="true">‹</span>
    </button>`;
  return `
    <main class="standard-page account-page settings-subpage">
      <div class="page-heading settings-subpage-heading"><h1>حسابي</h1><p>معلومات حسابك وإدارة تجربتك في كلمة AI.</p></div>
      <section class="account-profile-panel">
        <div class="account-profile-top">
          <div class="account-avatar"${avatarUrl ? ' data-has-avatar="true"' : ''}>
            ${avatarUrl
              ? `<img src="${escapeHtml(avatarUrl)}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove();this.parentElement.textContent='${escapeHtml(initial)}';this.parentElement.removeAttribute('data-has-avatar')">`
              : (currentSession ? escapeHtml(initial) : '👤')}
          </div>
          <div class="account-info">
            ${displayName ? `<strong class="account-display-name">${escapeHtml(displayName)}</strong>` : ''}
            <strong class="account-email">${escapeHtml(email || 'حساب زائر')}</strong>
            <small>${currentSession ? 'حساب مسجل' : 'تستخدم كلمة AI دون تسجيل الدخول'}</small>
          </div>
          <span class="account-status-dot" aria-label="${currentSession ? 'حساب مسجل' : 'حساب زائر'}"></span>
        </div>
        ${currentSession ? `
          <div class="account-meta">
            <div><span>طريقة تسجيل الدخول</span><strong>${escapeHtml(provider)}</strong></div>
            <div><span>المحادثات المحفوظة</span><strong>${savedConversations.length}</strong></div>
            ${joined ? `<div><span>تاريخ الانضمام</span><strong>${escapeHtml(joined)}</strong></div>` : ''}
          </div>
          <p class="account-profile-note">تُعرض بيانات الاسم والصورة من مزوّد تسجيل الدخول عند توفرها.</p>
        ` : `<button type="button" class="primary-button account-login-cta" onclick="go('login')">تسجيل الدخول</button>`}
      </section>
      ${currentSession ? '<button type="button" class="account-signout-button" onclick="signOut()">تسجيل الخروج</button>' : ''}
    </main>
  `;
}

/* ==========================================
   25. الإعدادات
========================================== */

/* ==========================================
   25. الإعدادات
========================================== */

function renderSettingsPage() {
  const section = settingsSection || 'main';
  const theme = safeGetItem('kelma_app_theme') || 'dark';
  const density = safeGetItem('kelma_chat_appearance') || 'comfortable';
  const back = '';
  const row = (icon, title, desc, target) => '<button type="button" class="settings-link-card settings-hub-row" onclick="openSettingsSection(&quot;' + target + '&quot;)"><span class="settings-link-icon" aria-hidden="true">' + kelmaActionIcon(({ "◇":"account", "文":"language", "◐":"appearance", "✧":"memory", "♧":"privacy", "?":"help", "ⓘ":"about" })[icon] || "about") + '</span><span class="settings-row-copy"><strong>' + title + '</strong><small>' + desc + '</small></span><span class="settings-link-arrow" aria-hidden="true">‹</span></button>';
  if (section === 'main') {
    const accountTitle = currentSession ? 'حسابك جاهز' : 'تجربة الزائر';
    const accountDescription = currentSession
      ? 'إدارة ملفك الشخصي وبيانات تسجيل الدخول'
      : 'سجّل الدخول لحفظ محادثاتك ومتابعتها';
    const hubTile = (icon, title, desc, target, tone) =>
      '<button type="button" class="settings-control-tile tone-' + tone + '" onclick="openSettingsSection(&quot;' + target + '&quot;)">' +
      '<span class="settings-tile-icon" aria-hidden="true">' + kelmaActionIcon(icon) + '</span>' +
      '<span class="settings-tile-copy"><strong>' + title + '</strong><small>' + desc + '</small></span>' +
      '<span class="settings-tile-arrow" aria-hidden="true">‹</span></button>';
    return '<main class="standard-page settings-page settings-overview settings-control-center">' +
      '<header class="settings-control-hero">' +
        '<div class="settings-hero-orbit settings-hero-orbit-one"></div><div class="settings-hero-orbit settings-hero-orbit-two"></div>' +
        '<div class="settings-hero-copy"><span class="settings-eyebrow">KELMA AI · CONTROL CENTER</span><h1>مركز التحكم</h1><p>كل إعدادات تجربتك الذكية، في مساحة واحدة.</p></div>' +
        '<div class="settings-hero-symbol" aria-hidden="true">' + kelmaActionIcon('settings') + '</div>' +
        '<span class="settings-hero-glow"></span>' +
      '</header>' +
      '<button type="button" class="settings-account-feature" onclick="openSettingsSection(&quot;account&quot;)">' +
        '<span class="settings-account-avatar" aria-hidden="true">' + kelmaActionIcon('account') + '</span>' +
        '<span class="settings-account-copy"><strong>' + accountTitle + '</strong><small>' + accountDescription + '</small></span>' +
        '<span class="settings-account-action">' + (currentSession ? 'إدارة الحساب' : 'تسجيل الدخول') + ' <b>‹</b></span>' +
      '</button>' +
      '<section class="settings-control-section"><div class="settings-control-heading"><div><span class="settings-section-kicker">PERSONALIZE</span><h2>تخصيص التجربة</h2></div><span class="settings-section-mark">' + kelmaActionIcon('sliders') + '</span></div>' +
        '<div class="settings-control-grid">' +
          hubTile('appearance','المظهر والألوان','ألوان الواجهة وكثافة المحادثة','appearance','mint') +
          hubTile('language','لغة التطبيق','لغة القوائم واتجاه العرض','language','blue') +
          hubTile('memory','الذاكرة الذكية','ملاحظاتك وتفضيلاتك','memory','violet') +
          hubTile('privacy','الخصوصية والأمان','بياناتك وحماية حسابك','privacy','green') +
          hubTile('help','المساعدة والدعم','إرشادات وإجابات سريعة','help','amber') +
          hubTile('about','حول كلمة AI','معلومات التطبيق والإصدار','about','cyan') +
        '</div>' +
      '</section>' +
      (isDeveloperAdmin ? '<section class="settings-control-section settings-admin-section"><div class="settings-control-heading"><div><span class="settings-section-kicker">ADMIN TOOLS</span><h2>إدارة التطبيق</h2></div><span class="settings-section-mark">' + kelmaActionIcon('developer') + '</span></div><button type="button" class="settings-admin-entry" onclick="go(&quot;developer&quot;)"><span class="settings-admin-icon">' + kelmaActionIcon('developer') + '</span><span><strong>لوحة المطوّر</strong><small>مراقبة الأداء والخدمات وتشخيص النسخة التجريبية</small></span><b>‹</b></button></section>' : '') +
      (currentSession
        ? '<section class="settings-control-section settings-account-actions"><div class="settings-control-heading"><div><span class="settings-section-kicker">ACCOUNT ACTIONS</span><h2>إدارة الحساب والبيانات</h2></div></div><div class="settings-danger-card"><div class="settings-danger-copy"><strong>حذف جميع المحادثات</strong><p>حذف نهائي للمحادثات المحفوظة ومرفقاتها، ولا يمكن التراجع عنه.</p></div><button class="danger-button" onclick="deleteAllConversations()">حذف المحادثات</button></div><div class="settings-signout-wrap"><button class="settings-signout-button" onclick="signOut()">تسجيل الخروج</button></div></section>'
        : '<section class="settings-login-feature"><span class="settings-login-feature-icon">' + kelmaActionIcon('account') + '</span><div><strong>احتفظ بمحادثاتك معك</strong><p>سجّل الدخول للوصول إلى محادثاتك المحفوظة من أجهزتك.</p></div><button type="button" onclick="go(&quot;login&quot;)">تسجيل الدخول</button></section>') +
      '<p class="settings-control-footer">كلمة AI <span>·</span> مساحة ذكية صُممت لتكون تجربتك أكثر سلاسة.</p>' +
      '</main>';
  }
  if (section === 'account') return renderAccountPage(true);
  if (section === 'memory') {
    const consent = safeGetItem(KELMA_MEMORY_CONSENT_KEY) === 'true';
    const memory = escapeHtml(safeGetItem(KELMA_MEMORY_KEY) || '');
    return '<main class="standard-page settings-page settings-subpage">' + back + '<div class="page-heading"><h1>الذاكرة الذكية</h1><p>احفظ تفضيلات أو ملاحظات تختارها لتظهر كسياق في محادثاتك القادمة على هذا الجهاز.</p></div>' +
      '<div class="settings-card"><strong>الخصوصية أولاً</strong><p>الذاكرة اختيارية ومحلية على هذا الجهاز حالياً، وليست مزامنة بين الأجهزة. لا تحفظ كلمات مرور أو بيانات شديدة الحساسية.</p></div>' +
      '<div class="settings-card settings-preference-row"><div><strong>أوافق على استخدام الذاكرة</strong><p>لن تُستخدم الملاحظات ما لم تفعّل هذا الخيار.</p></div><label class="kelma-switch"><input id="kelmaMemoryConsent" type="checkbox" ' + (consent ? 'checked' : '') + '><span></span></label></div>' +
      '<div class="settings-card"><label for="kelmaMemoryText"><strong>ملاحظاتي وتفضيلاتي</strong></label><textarea id="kelmaMemoryText" class="kelma-memory-input" maxlength="3000" placeholder="مثال: أفضل الإجابات المختصرة والخطوات العملية...">' + memory + '</textarea><p class="settings-note">حد أقصى 3000 حرف. لا تحفظ شيئاً دون موافقتك.</p><button class="primary-button" onclick="saveSmartMemory()">حفظ إعدادات الذاكرة</button><button class="danger-button" onclick="clearSmartMemory()">مسح الذاكرة وإيقافها</button></div>' +
      '<div class="settings-card settings-preference-row"><div><strong>قراءة الردود صوتياً</strong><p>استخدم نطق الجهاز لقراءة إجابات المساعد.</p></div><label class="kelma-switch"><input type="checkbox" ' + (voiceRepliesEnabled ? 'checked' : '') + ' onchange="toggleVoiceReplies()"><span></span></label></div></main>';
  }
  if (section === 'language') {
    const language = safeGetItem('kelma_language') || 'ar';
    return '<main class="standard-page settings-page settings-subpage"><div class="page-heading"><h1>اللغة</h1><p>اختر لغة واجهة كلمة AI وطريقة عرض النصوص والقوائم.</p></div>' +
      '<section class="settings-group"><div class="settings-group-heading"><strong>لغة التطبيق</strong><small>اللغة المتاحة حالياً لواجهة التطبيق.</small></div>' +
      '<button type="button" class="settings-card settings-choice-row" aria-pressed="true" onclick="selectAppLanguage(&quot;ar&quot;)"><div><strong>العربية</strong><p>واجهة عربية كاملة باتجاه الكتابة من اليمين إلى اليسار.</p></div><span class="settings-version">' + (language === 'ar' ? 'مفعّلة ✓' : 'تفعيل') + '</span></button>' +
      '<div class="settings-card settings-language-note"><strong>المزيد من اللغات</strong><p>نعمل على إتاحة لغات إضافية في تحديثات قادمة. ستبقى الواجهة بالعربية حتى تتوفر لغة أخرى.</p><span class="settings-version">قريباً</span></div></section></main>';
  }
  if (section === 'appearance') return '<main class="standard-page settings-page">' + back + '<div class="page-heading"><h1>المظهر</h1><p>خصّص ألوان الواجهة وطريقة عرض الرسائل لتكون القراءة أكثر راحة في مختلف الأوقات.</p></div>' + '<section class="settings-group"><div class="settings-group-heading"><strong>ألوان الواجهة</strong><small>اختر النمط الذي يناسب إضاءة المكان وتفضيلاتك.</small></div>' + '<button type="button" class="settings-card settings-choice-row" aria-pressed="' + (theme === 'dark') + '" onclick="applyAppTheme(&quot;dark&quot;)"><div><strong>الوضع الداكن الزمردي</strong><p>خلفية كحلية مريحة في الإضاءة المنخفضة، مع لمسات ليمونية متناسقة مع هوية كلمة AI.</p></div><span class="settings-version">' + (theme === 'dark' ? 'مفعّل ✓' : 'اختيار') + '</span></button>' + '<button type="button" class="settings-card settings-choice-row" aria-pressed="' + (theme === 'light') + '" onclick="applyAppTheme(&quot;light&quot;)"><div><strong>الوضع الفاتح</strong><p>خلفيات فاتحة وتباين واضح يساعد على قراءة النصوص في الأماكن المضيئة.</p></div><span class="settings-version">' + (theme === 'light' ? 'مفعّل ✓' : 'اختيار') + '</span></button></section>' + '<section class="settings-group"><div class="settings-group-heading"><strong>كثافة المحادثة</strong><small>تحكّم في المسافات وحجم المحتوى الظاهر أثناء القراءة.</small></div>' + '<button type="button" class="settings-card settings-choice-row" aria-pressed="' + (density === 'comfortable') + '" onclick="applyChatAppearance(&quot;comfortable&quot;)"><div><strong>العرض المريح</strong><p>مسافات أوسع بين الرسائل لتسهيل القراءة ومتابعة المحادثات الطويلة.</p></div><span class="settings-version">' + (density === 'comfortable' ? 'مفعّل ✓' : 'اختيار') + '</span></button>' + '<button type="button" class="settings-card settings-choice-row" aria-pressed="' + (density === 'compact') + '" onclick="applyChatAppearance(&quot;compact&quot;)"><div><strong>العرض المدمج</strong><p>مسافات أقل بين الرسائل لعرض محتوى أكثر على الشاشة وتقليل التمرير.</p></div><span class="settings-version">' + (density === 'compact' ? 'مفعّل ✓' : 'اختيار') + '</span></button></section></main>';
  if (section === 'privacy') return '<main class="standard-page settings-page settings-subpage"><div class="page-heading"><h1>الخصوصية والأمان</h1><p>تحكّم ببياناتك وتعرّف على كيفية حماية حسابك واستخدام معلوماتك داخل كلمة AI.</p></div>' +
    '<section class="settings-group"><div class="settings-group-heading"><strong>أمان الحساب</strong><small>إرشادات للحفاظ على إمكانية الوصول إلى حسابك.</small></div><div class="settings-card"><strong>تسجيل الدخول والجلسات</strong><p>تُدار جلسة الدخول من خلال خدمة المصادقة. استخدم كلمة مرور قوية، ولا تشارك كلمة المرور أو روابط استعادة الحساب أو رموز التحقق مع أي شخص.</p></div><div class="settings-card"><strong>التحقق من البريد الإلكتروني</strong><p>يساعد تأكيد بريدك الإلكتروني على إثبات ملكية عنوان الحساب واستقبال رسائل استعادة الوصول عند الحاجة.</p></div></section>' +
    '<section class="settings-group"><div class="settings-group-heading"><strong>بياناتك ومحتواك</strong><small>معلومات عن المحادثات والملفات والإعدادات.</small></div><div class="settings-card"><strong>المحادثات والمرفقات</strong><p>تُحفظ المحادثات والملفات المرتبطة بحسابك ضمن خدمات التطبيق، ويمكنك الوصول إلى محادثاتك من السجل وإلى الملفات المتاحة من المكتبة.</p></div><div class="settings-card"><strong>الذاكرة الذكية</strong><p>الملاحظات التي تضيفها إلى الذاكرة الذكية اختيارية وتُحفظ محلياً على هذا الجهاز، ولا تُستخدم ما لم تفعّل موافقتك.</p></div><div class="settings-card"><strong>التحكم والحذف</strong><p>يمكنك مسح الذاكرة من صفحتها، وحذف المحادثات المحفوظة من قسم إدارة البيانات في الإعدادات. حذف المحادثات إجراء نهائي لا يمكن التراجع عنه.</p></div></section></main>';
  if (section === 'help') return '<main class="standard-page settings-page settings-subpage"><div class="page-heading"><h1>المساعدة والدعم</h1><p>إجابات واضحة تساعدك على استخدام أدوات كلمة AI والاستفادة منها.</p></div>' +
    '<section class="settings-group"><div class="settings-group-heading"><strong>البدء والاستخدام</strong><small>إرشادات للمهام الأساسية.</small></div><details class="settings-card settings-help-item"><summary>كيف أبدأ محادثة جديدة؟</summary><p>اختر «محادثة جديدة» من القائمة الجانبية، واكتب سؤالك في مربع الكتابة ثم اضغط إرسال.</p></details><details class="settings-card settings-help-item"><summary>كيف أرفق ملفاً أو صورة؟</summary><p>اضغط زر الإضافة بجانب مربع الكتابة، ثم اختر المصدر المناسب مثل الكاميرا أو الصور أو الملفات. رفع المرفقات متاح للحسابات المسجلة.</p></details><details class="settings-card settings-help-item"><summary>أين أجد محادثاتي السابقة؟</summary><p>افتح القائمة الجانبية للوصول إلى محادثاتك المحفوظة، ويمكنك استخدام البحث للعثور على محادثة.</p></details></section>' +
    '<section class="settings-group"><div class="settings-group-heading"><strong>التخصيص والحساب</strong><small>إدارة تجربتك داخل التطبيق.</small></div><details class="settings-card settings-help-item"><summary>كيف أغيّر المظهر؟</summary><p>افتح الإعدادات ثم المظهر، واختر الوضع الداكن أو الفاتح، وحدد كثافة عرض الرسائل المناسبة لك.</p></details><details class="settings-card settings-help-item"><summary>هل الذاكرة الذكية إلزامية؟</summary><p>لا، الذاكرة اختيارية. لا تُستخدم ملاحظاتك إلا بعد تفعيل الموافقة، ويمكنك إيقافها ومسحها في أي وقت من صفحة الذاكرة الذكية.</p></details><details class="settings-card settings-help-item"><summary>كيف أحافظ على حسابي؟</summary><p>استخدم كلمة مرور قوية، وأكد بريدك الإلكتروني، ولا تشارك بيانات تسجيل الدخول أو روابط الاستعادة مع الآخرين.</p></details></section></main>';
  return '<main class="standard-page settings-page settings-subpage"><div class="page-heading"><h1>حول كلمة AI</h1><p>مساحة ذكية تساعدك على الكتابة والتفكير والتعلّم وإنجاز المهام.</p></div>' +
    '<section class="settings-card settings-about-card"><div><strong>كلمة AI</strong><p>مساعدك الذكي العربي، صُمم لتقديم تجربة محادثة واضحة وسهلة الاستخدام.</p></div><span class="settings-version">الإصدار ' + escapeHtml(APP_VERSION) + '</span></section>' +
    '<section class="settings-group"><div class="settings-group-heading"><strong>ماذا يقدّم التطبيق؟</strong><small>أدواتك الأساسية في مكان واحد.</small></div><div class="settings-card"><strong>محادثات ذكية</strong><p>اسأل، اكتب، لخّص، تعلّم، واستكشف الأفكار من خلال محادثة واحدة.</p></div><div class="settings-card"><strong>الملفات والمرفقات</strong><p>أرفق المستندات والصور المدعومة واطلب المساعدة في فهم محتواها.</p></div><div class="settings-card"><strong>تجربة قابلة للتخصيص</strong><p>اختر المظهر وكثافة المحادثة، وأدر تفضيلاتك وذاكرتك المحلية من الإعدادات.</p></div></section><p class="settings-note settings-about-footer">شكراً لاستخدامك كلمة AI.</p></main>';

}
/* ==========================================
   26. صفحة المطور
========================================== */

function renderDeveloperUnlockPage() {
  return `
    <main class="standard-page developer-page">
      <div class="page-heading" style="text-align:center">
        <h1>حماية لوحة المطوّر</h1>
        <p>أدخل الرقم السري الخاص بك للمتابعة</p>
      </div>
      <section class="settings-card" style="max-width:460px;margin:24px auto;text-align:center">
        <div class="developer-mark" aria-hidden="true" style="margin-left:auto;margin-right:auto">🔒</div>
        <label for="developerPanelPin" style="display:block;text-align:center;margin:12px 0"><strong>الرقم السري</strong></label>
        <input id="developerPanelPin" class="settings-input" type="password"
          maxlength="128" style="text-align:center"
          autocomplete="off" placeholder="أدخل الرقم السري" aria-describedby="developerPinError">
        <p id="developerPinError" class="settings-note" role="alert">${escapeHtml(developerUnlockError)}</p>
        <button type="button" class="primary-button" onclick="unlockDeveloperPanel()"
          ${developerUnlockLoading ? 'disabled' : ''}>
          ${developerUnlockLoading ? 'جارٍ التحقق…' : 'فتح لوحة المطوّر'}
        </button>
      </section>
    </main>
  `;
}

async function unlockDeveloperPanel() {
  if (developerUnlockLoading) return;
  const input = document.getElementById('developerPanelPin');
  const pin = String(input?.value || '');
  if (pin.length < 8 || pin.length > 128) {
    developerUnlockError = 'أدخل كلمة مرور من 8 إلى 128 حرفاً أو رقماً أو رمزاً.';
    render();
    return;
  }
  developerUnlockLoading = true;
  developerUnlockError = '';
  render();
  try {
    const headers = await getApiAuthHeaders({ 'Content-Type': 'application/json' });
    const response = await fetch(API_URL + '/api/developer/unlock', {
      method: 'POST', headers, cache: 'no-store',
      body: JSON.stringify({ pin })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'تعذر فتح لوحة المطوّر.');
    developerPanelToken = result.token;
    developerDiagnostics = null;
    developerUnlockError = '';
    page = 'developer';
    persistNavigationState();
    render();
    loadDeveloperDiagnostics();
  } catch (error) {
    developerUnlockError = error.message || 'تعذر التحقق من الرقم السري.';
  } finally {
    developerUnlockLoading = false;
    if (page === 'developer-lock') render();
  }
}

function downloadDeveloperDiagnostics() {
  const data = developerDiagnostics?.data;
  if (!developerDiagnostics?.ok || !data) {
    showNotice('حدّث فحص النظام أولاً قبل تصدير التقرير.');
    return;
  }

  // Export an allowlisted diagnostic snapshot only; never include credentials,
  // user content, session tokens, or raw provider responses.
  const memory = data.stability?.memory || {};
  const heapUsedMb = Number.isFinite(Number(memory.heapUsedMb)) ? Number(memory.heapUsedMb) : null;
  const heapLimitMb = Number.isFinite(Number(memory.heapLimitMb)) ? Number(memory.heapLimitMb) : null;
  const heapPercent = heapUsedMb !== null && heapLimitMb > 0
    ? Math.min(100, Math.round(heapUsedMb / heapLimitMb * 100))
    : null;
  const memoryState = heapPercent === null ? 'unknown' : heapPercent >= 85 ? 'high' : heapPercent >= 65 ? 'moderate' : 'normal';
  const searchSnapshot = data.search && typeof data.search === 'object' ? data.search : null;
  const searchPipeline = searchSnapshot?.aiTopicPipeline && typeof searchSnapshot.aiTopicPipeline === 'object'
    ? searchSnapshot.aiTopicPipeline
    : null;
  const fullTextSourceCount = typeof searchPipeline?.finalSourcesWithFullText === 'number'
    ? searchPipeline.finalSourcesWithFullText
    : null;
  const finalSourceCount = typeof searchPipeline?.finalSourceCount === 'number'
    ? searchPipeline.finalSourceCount
    : null;
  const fullTextCoveragePercent = finalSourceCount > 0 && fullTextSourceCount !== null
    ? Math.min(100, Math.round(fullTextSourceCount / finalSourceCount * 100))
    : null;
  const safeCount = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Math.max(0, Math.floor(Number(value)));
  const safeSearchSnapshot = searchSnapshot ? {
    status: ["running", "processing", "completed", "failed"].includes(searchSnapshot.status) ? searchSnapshot.status : "unknown",
    stage: ["searching", "discovering", "reading", "verifying", "completed", "failed"].includes(searchSnapshot.stage) ? searchSnapshot.stage : "unknown",
    recordedAt: searchSnapshot.recordedAt || null,
    lastSuccessfulAt: searchSnapshot.lastSuccessfulAt || null,
    startedAt: searchSnapshot.startedAt || null,
    durationMs: safeCount(searchSnapshot.durationMs),
    failedAt: searchSnapshot.failedAt || null,
    failureType: ["no_valid_results", "timeout", "search_error"].includes(searchSnapshot.failureType) ? searchSnapshot.failureType : null,
    received: safeCount(searchSnapshot.received),
    searchQueryCount: safeCount(searchSnapshot.searchQueryCount),
    searchQueryFailures: safeCount(searchSnapshot.searchQueryFailures),
    matchedAndRanked: safeCount(searchSnapshot.matchedAndRanked),
    uniqueReturned: safeCount(searchSnapshot.uniqueReturned),
    candidateCount: safeCount(searchSnapshot.candidateCount),
    validatedCount: safeCount(searchSnapshot.validatedCount),
    dateGateInput: safeCount(searchSnapshot.dateGateInput),
    dateGatePassed: safeCount(searchSnapshot.dateGatePassed),
    dateGateRejected: safeCount(searchSnapshot.dateGateRejected),
    fallbackScraped: safeCount(searchSnapshot.fallbackScraped),
    aggregatorOriginalPublisherVerified: safeCount(searchSnapshot.aggregatorOriginalPublisherVerified),
    searchLanes: (Array.isArray(searchSnapshot.searchLanes) ? searchSnapshot.searchLanes : []).map(item => ({
      lane: String(item.lane || "general").slice(0, 40),
      returned: safeCount(item.returned) ?? 0,
      ranked: safeCount(item.ranked),
      validated: safeCount(item.validated),
      selected: safeCount(item.selected),
      failed: Boolean(item.failed),
      contributionStatus: item.failed ? "failed" :
        safeCount(item.returned) === 0 ? "no_results" :
        safeCount(item.ranked) === null || safeCount(item.validated) === null || safeCount(item.selected) === null ? "unknown" :
        safeCount(item.selected) > 0 ? "selected" :
        safeCount(item.ranked) === 0 ? "not_ranked" :
        safeCount(item.validated) === 0 ? "not_validated" : "not_selected"
    })),
    aiTopicPipeline: searchPipeline ? {
      finalSourceCount,
      finalPublisherDomains: safeCount(searchPipeline.finalPublisherDomains),
      rejectionReasons: {
        dateOutsideRange: safeCount(searchPipeline.dateGateRejected),
        duplicate: safeCount(searchPipeline.duplicateRejected),
        weakTopicalSignal: safeCount(searchPipeline.lowSignalRejected),
        invalidUrl: safeCount(searchPipeline.invalidUrlRejected),
        missingSpecificEvidence: safeCount(searchPipeline.missingSpecificEvidenceRejected),
        extraction: searchPipeline.extractionRejections && typeof searchPipeline.extractionRejections === "object"
          ? Object.fromEntries(["explicitExclusion", "videoPage", "unverifiedAggregator", "missingSpecificEvidence"].map(key =>
              [key, safeCount(searchPipeline.extractionRejections[key]) ?? 0]))
          : null
      },
      finalSourcesWithFullText: fullTextSourceCount,
      finalSourcesSnippetOnly: safeCount(searchPipeline.finalSourcesSnippetOnly),
      finalFullTextPublisherDomains: safeCount(searchPipeline.finalFullTextPublisherDomains),
      fullTextCoveragePercent,
      finalPublisherTypes: searchPipeline.finalPublisherTypes && typeof searchPipeline.finalPublisherTypes === "object"
        ? Object.fromEntries(["official", "independent", "research", "other"].map(type => [type, safeCount(searchPipeline.finalPublisherTypes[type]) ?? 0]))
        : null
    } : null
  } : null;
  const report = {
    reportType: 'kelma-ai-developer-diagnostics',
    schemaVersion: 5,
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    serverVersion: data.server?.version || null,
    diagnosticSummary: {
      server: data.server?.status || 'unknown',
      authentication: data.supabase?.authStatus || 'unknown',
      aiConfiguration: data.ai?.status || 'unknown',
      search: data.search?.recordedAt ? 'has_recent_run' : 'not_tested_since_restart',
      searchQuality: {
        available: Boolean(searchSnapshot?.recordedAt && searchPipeline),
        finalSourceCount,
        fullTextSourceCount,
        snippetOnlySourceCount: typeof searchPipeline?.finalSourcesSnippetOnly === 'number' ? searchPipeline.finalSourcesSnippetOnly : null,
        fullTextPublisherDomains: typeof searchPipeline?.finalFullTextPublisherDomains === 'number' ? searchPipeline.finalFullTextPublisherDomains : null,
        fullTextCoveragePercent
      },
      memory: {
        heapUsedMb,
        heapLimitMb,
        heapUsagePercent: heapPercent,
        state: memoryState
      }
    },
    environment: data.environment || 'test',
    checkedAt: data.checkedAt || null,
    server: {
      status: data.server?.status || 'unknown',
      version: data.server?.version || null,
      uptimeSeconds: safeCount(data.server?.uptimeSeconds),
      responseTimeMs: safeCount(data.server?.responseTimeMs)
    },
    supabase: {
      authStatus: data.supabase?.authStatus || 'unknown'
    },
    ai: {
      status: data.ai?.status || 'unknown',
      primaryModel: String(data.ai?.primaryModel || '').slice(0, 100) || null,
      fallbackModel: String(data.ai?.fallbackModel || '').slice(0, 100) || null
    },
    limits: {
      guestMessagesPerDay: safeCount(data.limits?.guestMessagesPerDay),
      filesPerRequest: safeCount(data.limits?.filesPerRequest),
      maxFileSizeMB: safeCount(data.limits?.maxFileSizeMB)
    },
    stability: {
      status: data.stability?.status || 'unknown',
      windowMinutes: safeCount(data.stability?.windowMinutes),
      serverErrorsLast15Minutes: safeCount(data.stability?.serverErrorsLast15Minutes),
      providerFailuresLast15Minutes: safeCount(data.stability?.providerFailuresLast15Minutes),
      lastErrorAt: data.stability?.lastErrorAt || null,
      memory: {
        rssMb: Number.isFinite(Number(data.stability?.memory?.rssMb)) ? Number(data.stability.memory.rssMb) : null,
        heapUsedMb,
        heapTotalMb: Number.isFinite(Number(memory.heapTotalMb)) ? Number(memory.heapTotalMb) : null,
        heapLimitMb
      }
    },
    search: safeSearchSnapshot,
    checks: (Array.isArray(data.checks) ? data.checks : []).slice(0, 10).map(item => ({
      type: String(item.type || 'فحص النظام').slice(0, 60),
      success: Boolean(item.success),
      responseTimeMs: safeCount(item.responseTimeMs),
      at: item.at || null
    })),
    events: (Array.isArray(data.events) ? data.events : []).map(item => ({
      at: item.at || null,
      level: ["info", "warning", "error"].includes(item.level) ? item.level : "info",
      category: String(item.category || "النظام").slice(0, 60),
      message: String(item.message || "").slice(0, 180)
    })),
    errors: {
      totalSinceRestart: Number(data.errors?.totalSinceRestart || 0),
      server5xxTotalSinceRestart: Number(data.errors?.totalSinceRestart || 0),
      countingRule: 'HTTP 5xx server errors only; client-side 4xx responses are not included.',
      recent: (Array.isArray(data.errors?.recent) ? data.errors.recent : []).map(item => ({
        category: item.category || 'خطأ غير محدد',
        status: Number(item.status || 0),
        endpoint: item.endpoint || '',
        at: item.at || null
      }))
    }
  };

  const blob = new Blob([JSON.stringify(report, null, 2)], {
    type: 'application/json;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'kelma-ai-diagnostics-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderDeveloperPage() {
  const data = developerDiagnostics?.data || {};
  const server = data.server || {};
  const frontendVersion = APP_VERSION;
  const backendVersion = String(server.version || '').trim();
  const versionComparisonAvailable = Boolean(backendVersion);
  const versionsMatch = versionComparisonAvailable && frontendVersion === backendVersion;
  const versionStatusLabel = !versionComparisonAvailable ? 'بانتظار فحص الخادم' : versionsMatch ? 'رقما الإصدار متطابقان' : 'الواجهة والخادم يستخدمان رقمَي إصدار مستقلين';
  const ai = data.ai || {};
  const limits = data.limits || {};
  const search = data.search || {};
  const searchAvailable = Boolean(search.recordedAt);
  const searchMetricsAvailable = typeof search.received === 'number';
  const searchStatusLabel = search.status === 'running' || search.status === 'processing'
    ? 'البحث قيد التنفيذ'
    : search.status === 'failed'
      ? 'آخر عملية بحث فشلت'
      : search.status === 'completed'
        ? 'آخر عملية بحث اكتملت'
        : 'غير مختبر منذ آخر تشغيل';
  const searchStageLabels = {
    searching: 'بدء جمع النتائج من مسارات البحث',
    discovering: 'اكتشاف مصادر ونتائج إضافية',
    reading: 'قراءة الصفحات واستخراج النصوص',
    verifying: 'ترتيب النتائج والتحقق من صلاحيتها',
    completed: 'اكتملت العملية',
    failed: 'توقفت العملية بسبب إخفاق'
  };
  const searchStageLabel = searchStageLabels[search.stage] || (searchAvailable ? 'المرحلة غير محددة في السجل' : 'لا توجد عملية محفوظة');
  const searchFailureLabels = {
    no_valid_results: 'لم تجتز أي صفحة شروط الصلة والتحقق؛ لم تتوفر نتائج صالحة.',
    timeout: 'انتهت مهلة البحث قبل اكتمال العملية.',
    search_error: 'حدث خطأ أثناء تنفيذ البحث أو تجهيز الإجابة.'
  };
  const searchFailureLabel = searchFailureLabels[search.failureType] || '';
  const searchLanes = Array.isArray(search.searchLanes) ? search.searchLanes : [];
  const searchLaneLabels = {
    general: 'بحث عام',
    models: 'نماذج الذكاء الاصطناعي',
    research: 'الأبحاث والدراسات',
    applications: 'التطبيقات والاستخدامات',
    policy: 'السياسات والتنظيم',
    tools: 'الأدوات والمنصات',
    official_primary: 'المصادر الرسمية',
    independent_reporting: 'التغطية الصحفية المستقلة'
  };
  const searchLaneFailureCount = searchLanes.filter(item => item && item.failed === true).length;
  const searchLaneEmptyCount = searchLanes.filter(item => item && item.failed !== true && Number(item.returned || 0) === 0).length;
  const searchLaneSuccessCount = searchLanes.length - searchLaneFailureCount;
  const searchLaneUnusedCount = searchLanes.filter(item => item && !item.failed && Number(item.returned || 0) > 0 && Number(item.selected || 0) === 0).length;
  const searchPipeline = search.aiTopicPipeline || {};
  const searchPublisherTypes = searchPipeline.finalPublisherTypes || {};
  const fullTextCoverage = typeof searchPipeline.finalSourceCount === 'number' &&
    Number.isFinite(searchPipeline.finalSourceCount) &&
    searchPipeline.finalSourceCount > 0 &&
    typeof searchPipeline.finalSourcesWithFullText === 'number' &&
    Number.isFinite(searchPipeline.finalSourcesWithFullText)
    ? Math.min(100, Math.round(searchPipeline.finalSourcesWithFullText / searchPipeline.finalSourceCount * 100))
    : null;
  const citationInventoryTotal = typeof searchPipeline.citedSourceCount === 'number' &&
    Number.isFinite(searchPipeline.citedSourceCount) &&
    typeof searchPipeline.uncitedSourceCount === 'number' &&
    Number.isFinite(searchPipeline.uncitedSourceCount)
    ? searchPipeline.citedSourceCount + searchPipeline.uncitedSourceCount
    : 0;
  const citationCoverage = citationInventoryTotal > 0
    ? Math.min(100, Math.round(searchPipeline.citedSourceCount / citationInventoryTotal * 100))
    : null;
  const formatSearchCount = value => typeof value === 'number' && Number.isFinite(value) ? String(value) : '—';
  const performanceChecks = Array.isArray(data.checks) ? data.checks.filter(item => Number.isFinite(Number(item.responseTimeMs))) : [];
  const performanceTimes = performanceChecks.map(item => Math.max(0, Number(item.responseTimeMs)));
  const performanceAverage = performanceTimes.length ? Math.round(performanceTimes.reduce((sum, value) => sum + value, 0) / performanceTimes.length) : null;
  const sortedPerformanceTimes = [...performanceTimes].sort((left, right) => left - right);
  const performanceMedian = sortedPerformanceTimes.length ? Math.round((sortedPerformanceTimes[Math.floor((sortedPerformanceTimes.length - 1) / 2)] + sortedPerformanceTimes[Math.ceil((sortedPerformanceTimes.length - 1) / 2)]) / 2) : null;
  const performanceP95 = sortedPerformanceTimes.length ? sortedPerformanceTimes[Math.min(sortedPerformanceTimes.length - 1, Math.ceil(sortedPerformanceTimes.length * 0.95) - 1)] : null;
  const latestPerformanceTimes = performanceTimes.slice(0, 3);
  const previousPerformanceTimes = performanceTimes.slice(3, 6);
  const latestPerformanceAverage = latestPerformanceTimes.length ? Math.round(latestPerformanceTimes.reduce((sum, value) => sum + value, 0) / latestPerformanceTimes.length) : null;
  const previousPerformanceAverage = previousPerformanceTimes.length ? Math.round(previousPerformanceTimes.reduce((sum, value) => sum + value, 0) / previousPerformanceTimes.length) : null;
  const performanceTrendPercent = previousPerformanceAverage > 0 && latestPerformanceAverage !== null ? Math.round((latestPerformanceAverage - previousPerformanceAverage) / previousPerformanceAverage * 100) : null;
  const performanceTrendState = performanceTrendPercent === null ? 'unknown' : performanceTrendPercent >= 25 ? 'slower' : performanceTrendPercent <= -25 ? 'faster' : 'steady';
  const performanceTrendLabel = performanceTrendState === 'slower' ? 'ارتفاع ملحوظ في مدة تنفيذ الفحوصات' : performanceTrendState === 'faster' ? 'تحسن ملحوظ في مدة تنفيذ الفحوصات' : performanceTrendState === 'steady' ? 'مدة التنفيذ مستقرة مقارنة بالفحوصات السابقة' : 'بيانات غير كافية لمقارنة الاتجاه';
  const performanceFastest = performanceChecks.length ? performanceChecks.reduce((best, item) => Number(item.responseTimeMs) < Number(best.responseTimeMs) ? item : best) : null;
  const performanceSlowest = performanceChecks.length ? performanceChecks.reduce((worst, item) => Number(item.responseTimeMs) > Number(worst.responseTimeMs) ? item : worst) : null;
  const performanceSuccessRate = performanceChecks.length ? Math.round(performanceChecks.filter(item => item.success).length / performanceChecks.length * 100) : null;
  const performanceState = performanceAverage === null ? 'unknown' : performanceAverage <= 800 ? 'good' : performanceAverage <= 2000 ? 'moderate' : 'slow';
  const performanceStateLabel = performanceState === 'good' ? 'استجابة سريعة' : performanceState === 'moderate' ? 'استجابة متوسطة' : performanceState === 'slow' ? 'استجابة بطيئة' : 'بانتظار الفحوصات';
  const performanceSuccessState = performanceSuccessRate === null ? 'unknown' : performanceSuccessRate === 100 ? 'good' : performanceSuccessRate >= 80 ? 'moderate' : 'slow';
  const performanceSuccessLabel = performanceSuccessState === 'good' ? 'ممتاز' : performanceSuccessState === 'moderate' ? 'يحتاج متابعة' : performanceSuccessState === 'slow' ? 'توجد إخفاقات' : 'غير متاح';
  const stability = data.stability || {};
  const stabilityState = ['stable', 'warning', 'critical'].includes(stability.status) ? stability.status : 'unknown';
  const stabilityLabel = stabilityState === 'stable' ? 'الخادم مستقر' : stabilityState === 'warning' ? 'يحتاج متابعة' : stabilityState === 'critical' ? 'مؤشر خطر' : 'بانتظار الفحص';
  const stabilityMessage = stabilityState === 'stable' ? 'لم تُسجل أخطاء داخلية في الخادم خلال آخر 15 دقيقة.' : stabilityState === 'warning' ? 'رُصدت أخطاء داخلية محدودة خلال آخر 15 دقيقة؛ راجع سجل الأخطاء.' : stabilityState === 'critical' ? 'تكررت أخطاء الخادم خلال آخر 15 دقيقة؛ يلزم فحص السجلات.' : 'تظهر مؤشرات الاستقرار بعد تحديث بيانات التشخيص.';
  const stabilityMemory = stability.memory || {};
  const checked = data.checkedAt ? new Date(data.checkedAt).toLocaleString('ar-JO') : 'لم يتم الفحص بعد';
  const uptime = Number(server.uptimeSeconds || 0);
  const uptimeText = uptime > 0 ? Math.floor(uptime / 86400) + ' يوم، ' + Math.floor((uptime % 86400) / 3600) + ' ساعة، ' + Math.floor((uptime % 3600) / 60) + ' دقيقة' : 'غير متاح';
  const statusPill = (ok, yes, no) => '<span class="settings-version">' + (ok ? yes : no) + '</span>';
  const overviewReady = Boolean(developerDiagnostics?.ok && data.server && data.supabase && data.ai);
  const overviewHealthy = overviewReady && server.status === 'running' && data.supabase?.authStatus === 'connected' && ai.status === 'configured';
  const overviewState = !overviewReady ? 'unknown' : overviewHealthy ? 'good' : 'warning';
  const overviewLabel = overviewState === 'good' ? 'إعداد الخدمات الأساسية مكتمل' : overviewState === 'warning' ? 'توجد خدمة تحتاج إلى مراجعة' : 'بانتظار بيانات التشخيص';
  const recentErrorCount = Array.isArray(data.errors?.recent) ? data.errors.recent.length : 0;
  const totalChecksCount = Array.isArray(data.checks) ? data.checks.length : 0;
  const heapUsedMb = Number(stabilityMemory.heapUsedMb || 0);
  const heapTotalMb = Number(stabilityMemory.heapTotalMb || 0);
  const heapLimitMb = Number(stabilityMemory.heapLimitMb || 0);
  const heapPercent = heapLimitMb > 0 ? Math.min(100, Math.round(heapUsedMb / heapLimitMb * 100)) : null;
  const memoryState = heapPercent === null ? 'unknown' : heapPercent >= 85 ? 'high' : heapPercent >= 65 ? 'moderate' : 'normal';
  const memoryLabel = memoryState === 'high' ? 'مرتفع' : memoryState === 'moderate' ? 'متوسط' : memoryState === 'normal' ? 'طبيعي' : 'غير متاح';
  const serverErrorCount = Number(stability.serverErrorsLast15Minutes || 0);
  const providerErrorCount = Number(stability.providerFailuresLast15Minutes || 0);
  const chartChecks = performanceChecks.slice(0, 8).reverse();
  const chartMax = Math.max(1, ...chartChecks.map(item => Number(item.responseTimeMs) || 0));
  const errorCategories = (Array.isArray(data.errors?.recent) ? data.errors.recent : []).reduce((summary, item) => {
    const category = String(item.category || 'أخطاء أخرى');
    summary[category] = (summary[category] || 0) + 1;
    return summary;
  }, {});
  const topErrorCategories = Object.entries(errorCategories).sort((left, right) => right[1] - left[1]).slice(0, 4);
  const developerAlerts = [];
  const addDeveloperAlert = (priority, title, detail, recommendation, metric = '') => developerAlerts.push({ priority, title, detail, recommendation, metric });
  if (developerDiagnostics?.ok) {
    if (stabilityState === 'critical') addDeveloperAlert('high', 'تكرار أخطاء الخادم', stabilityMessage, 'راجع سجل أخطاء الخادم وحدد المسارات المتأثرة قبل إجراء أي تغيير.', serverErrorCount + ' خطأ خادم خلال 15 دقيقة');
    else if (stabilityState === 'warning') addDeveloperAlert('medium', 'مؤشر استقرار يحتاج متابعة', stabilityMessage, 'راقب تكرار الأخطاء وافحص تفاصيلها في قسم سجل الأخطاء.', serverErrorCount + ' خطأ خادم خلال 15 دقيقة');
    if (memoryState === 'high') addDeveloperAlert('high', 'استهلاك ذاكرة JavaScript مرتفع', 'بلغ استخدام الذاكرة ' + heapPercent + '% من حد V8 التقريبي.', 'راقب تغير الاستهلاك مع تكرار الفحوصات وافحص السجلات إذا استمر الارتفاع.', heapPercent + '%');
    else if (memoryState === 'moderate') addDeveloperAlert('medium', 'استهلاك الذاكرة أعلى من المعتاد', 'استخدام الذاكرة عند ' + heapPercent + '% من الحد التقريبي.', 'تابع المؤشر في الفحوصات القادمة للتأكد من عدم استمرار الارتفاع.', heapPercent + '%');
    if (performanceState === 'slow') addDeveloperAlert('high', 'مدة تنفيذ الفحوصات مرتفعة', 'متوسط مدة تنفيذ الفحوصات المسجلة ' + performanceAverage + ' مللي ثانية.', 'قارن الفحوصات الأخيرة بسجل الأداء وافحص حالة الخادم والمزوّد.', performanceAverage + ' ms');
    else if (performanceState === 'moderate') addDeveloperAlert('medium', 'مدة تنفيذ الفحوصات متوسطة', 'متوسط مدة تنفيذ الفحوصات المسجلة ' + performanceAverage + ' مللي ثانية.', 'تابع متوسط الاستجابة في الفحوصات التالية.', performanceAverage + ' ms');
    if (performanceTrendState === 'slower') addDeveloperAlert('high', 'ارتفاع حديث في مدة التنفيذ', 'ارتفع متوسط مدة آخر الفحوصات بنسبة ' + performanceTrendPercent + '% مقارنة بالمجموعة السابقة.', 'راجع سجل مدد التنفيذ لمعرفة ما إذا كان الارتفاع مستمراً أو مرتبطاً بفحص منفرد.', '+' + performanceTrendPercent + '%');
    if (performanceSuccessState === 'slow') addDeveloperAlert('high', 'انخفاض نجاح الفحوصات', 'نسبة نجاح الفحوصات المسجلة ' + performanceSuccessRate + '%.', 'افحص نتائج الفحوصات الفاشلة وسجل الأخطاء لتحديد نطاق المشكلة.', performanceSuccessRate + '% نجاح');
    else if (performanceSuccessState === 'moderate') addDeveloperAlert('medium', 'بعض الفحوصات لم تنجح', 'نسبة النجاح المسجلة ' + performanceSuccessRate + '%.', 'راجع الفحوصات غير الناجحة وتابع النسبة بعد الفحص التالي.', performanceSuccessRate + '% نجاح');
    if (providerErrorCount > 0) addDeveloperAlert(providerErrorCount >= 3 ? 'high' : 'medium', 'إخفاقات مزوّد الذكاء الاصطناعي', 'سُجلت إخفاقات للمزوّد خلال آخر 15 دقيقة.', 'راجع سجل المزود واختبر الاتصال من أدوات التشخيص عند الحاجة.', providerErrorCount + ' إخفاق');
    if (serverErrorCount > 0 && stabilityState !== 'critical' && stabilityState !== 'warning') addDeveloperAlert(serverErrorCount >= 3 ? 'high' : 'medium', 'أخطاء خادم مسجلة', 'توجد أخطاء خادم ضمن نافذة آخر 15 دقيقة.', 'راجع سجل الأخطاء لمعرفة المسارات والحالات المرتبطة بها.', serverErrorCount + ' خطأ');
    if (recentErrorCount > 0) addDeveloperAlert('info', 'أخطاء ضمن السجل المعروض', 'عدد عناصر سجل الأخطاء المعروضة حالياً: ' + recentErrorCount + '. هذا العدد منفصل عن عدادات آخر 15 دقيقة.', 'استخدم البحث والتصفية في قسم الأخطاء لمراجعة التفاصيل.', recentErrorCount + ' عنصر');
    if (!developerAlerts.length && (performanceState === 'unknown' || memoryState === 'unknown' || stabilityState === 'unknown')) addDeveloperAlert('info', 'بيانات التشخيص غير مكتملة', 'بعض مؤشرات الأداء أو الذاكرة أو الاستقرار لم تتوفر بعد.', 'حدّث الفحص لاحقاً بعد توفر بيانات كافية؛ لا يُصنّف غياب البيانات كحالة سليمة.');
  }
  const alertPriorityRank = { high: 0, medium: 1, info: 2 };
  developerAlerts.sort((left, right) => alertPriorityRank[left.priority] - alertPriorityRank[right.priority]);
  const developerAlertCounts = { high: developerAlerts.filter(item => item.priority === 'high').length, medium: developerAlerts.filter(item => item.priority === 'medium').length, info: developerAlerts.filter(item => item.priority === 'info').length };
  const diagnosticErrorRows = Array.isArray(data.errors?.recent) ? data.errors.recent : [];
  const diagnosticEventRows = Array.isArray(data.events) ? data.events : [];
  const diagnosticErrorGroups = Object.values(diagnosticErrorRows.reduce((groups, item) => {
    const category = String(item.category || 'خطأ غير محدد').trim().slice(0, 80);
    const endpoint = String(item.endpoint || 'مسار غير محدد').trim().slice(0, 120);
    const key = category + '::' + endpoint;
    if (!groups[key]) groups[key] = { category, endpoint, count: 0, latestAt: null, statuses: {} };
    groups[key].count += 1;
    const status = Number(item.status || 0);
    if (status) groups[key].statuses[status] = (groups[key].statuses[status] || 0) + 1;
    const stamp = Date.parse(item.at || '');
    if (Number.isFinite(stamp) && (!groups[key].latestAt || stamp > groups[key].latestAt)) groups[key].latestAt = stamp;
    return groups;
  }, {})).sort((left, right) => right.count - left.count || (right.latestAt || 0) - (left.latestAt || 0)).slice(0, 4);
  const diagnosticEventGroups = Object.values(diagnosticEventRows.reduce((groups, item) => {
    const category = String(item.category || 'النظام').trim().slice(0, 80);
    const level = ['info', 'warning', 'error'].includes(item.level) ? item.level : 'info';
    const key = category + '::' + level;
    if (!groups[key]) groups[key] = { category, level, count: 0, latestAt: null };
    groups[key].count += 1;
    const stamp = Date.parse(item.at || '');
    if (Number.isFinite(stamp) && (!groups[key].latestAt || stamp > groups[key].latestAt)) groups[key].latestAt = stamp;
    return groups;
  }, {})).sort((left, right) => right.count - left.count || (right.latestAt || 0) - (left.latestAt || 0)).slice(0, 4);
  const timedErrorRows = diagnosticErrorRows.map(item => ({ item, stamp: Date.parse(item.at || '') })).filter(entry => Number.isFinite(entry.stamp));
  const timedEventRows = diagnosticEventRows.map(item => ({ item, stamp: Date.parse(item.at || '') })).filter(entry => Number.isFinite(entry.stamp));
  const temporallyAdjacentErrors = timedErrorRows.filter(error => timedEventRows.some(event => Math.abs(event.stamp - error.stamp) <= 120000)).length;
  const diagnosticPatternDataAvailable = diagnosticErrorRows.length > 0 || diagnosticEventRows.length > 0;
  const diagnosticPatternMarkup = diagnosticErrorGroups.length || diagnosticEventGroups.length ?
    '<div class="developer-pattern-columns">' +
    '<div class="developer-pattern-column"><strong class="developer-pattern-heading">الفئات والمسارات المتكررة</strong>' +
    (diagnosticErrorGroups.length ? diagnosticErrorGroups.map(group => '<article class="developer-pattern-row"><div><b>' + escapeHtml(group.category) + '</b><small>' + escapeHtml(group.endpoint) + '</small></div><span>' + group.count + ' مرات</span></article>').join('') : '<p class="settings-note">لا توجد أخطاء كافية لتجميعها.</p>') + '</div>' +
    '<div class="developer-pattern-column"><strong class="developer-pattern-heading">أنماط أحداث النظام</strong>' +
    (diagnosticEventGroups.length ? diagnosticEventGroups.map(group => '<article class="developer-pattern-row"><div><b>' + escapeHtml(group.category) + '</b><small>' + (group.level === 'error' ? 'خطأ' : group.level === 'warning' ? 'تحذير' : 'معلومة') + '</small></div><span>' + group.count + ' مرات</span></article>').join('') : '<p class="settings-note">لا توجد أحداث كافية لتجميعها.</p>') + '</div></div>' :
    '<div class="developer-pattern-empty"><strong>لا توجد سجلات كافية لاكتشاف الأنماط</strong><p>ستظهر النتائج بعد تسجيل أخطاء أو أحداث جديدة.</p></div>';
  const developerAlertsMarkup = developerAlerts.map(item => '<article class="developer-alert-item is-' + item.priority + '"><span class="developer-alert-symbol" aria-hidden="true">' + (item.priority === 'high' ? '!' : item.priority === 'medium' ? '•' : 'i') + '</span><div class="developer-alert-copy"><div class="developer-alert-title"><strong>' + escapeHtml(item.title) + '</strong><span>' + (item.priority === 'high' ? 'أولوية عالية' : item.priority === 'medium' ? 'متابعة' : 'معلومة') + '</span></div><p>' + escapeHtml(item.detail) + '</p><small><b>التوصية:</b> ' + escapeHtml(item.recommendation) + '</small></div>' + (item.metric ? '<span class="developer-alert-metric">' + escapeHtml(item.metric) + '</span>' : '') + '</article>').join('');
  return `
    <main class="standard-page developer-page">
      <div class="page-heading developer-page-heading"><h1>لوحة المطوّر</h1><p>مركز مراقبة وتشخيص النسخة التجريبية من كلمة AI.</p><button type="button" class="primary-button" onclick="downloadDeveloperDiagnostics()" ${developerDiagnostics?.ok ? "" : "disabled"}>تصدير تقرير JSON</button></div>
      <section class="settings-card developer-identity">
        <div class="developer-mark" aria-hidden="true"><svg class="developer-mark-icon" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><rect x="3.5" y="4.5" width="41" height="29" rx="4.5" fill="none" stroke="currentColor" stroke-width="3.2"/><path d="M17 42h14M24 33.5V42" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="31.5" cy="20" r="6.2" fill="#1b2b20" stroke="currentColor" stroke-width="2.8"/><path d="M31.5 10.5v3M31.5 26.5v3M22 20h3M38 20h3M24.8 13.3l2.1 2.1M36.1 24.6l2.1 2.1M38.2 13.3l-2.1 2.1M26.9 24.6l-2.1 2.1" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></div>
        <div><strong>مرحباً، مسؤول التطبيق</strong><p>هذه اللوحة خاصة بحساب المسؤول، ولا تعرض مفاتيح الخدمات أو بيانات المستخدمين.</p></div>
        <span class="settings-version">v${escapeHtml(APP_VERSION)}</span>
      </section>
      <section class="developer-overview is-${overviewState}" aria-label="نظرة عامة على حالة النظام">
        <div class="developer-overview-main">
          <span class="developer-overview-indicator" aria-hidden="true"></span>
          <div><strong>${overviewLabel}</strong><small>${overviewReady ? 'آخر تحديث: ' + escapeHtml(checked) : 'اضغط تحديث الفحص لجلب الحالة الفعلية للخدمات.'}</small></div>
        </div>
        <p class="settings-note">هذا المؤشر يتحقق من جاهزية الخادم واتصال المصادقة ووجود إعدادات مزود الذكاء الاصطناعي؛ ولا يُعد إثباتاً لنجاح استجابة المزود. استخدم اختبار استجابة الذكاء الاصطناعي للتحقق الفعلي.</p>
        <div class="developer-overview-grid">
          <a class="developer-overview-metric" href="#developer-system"><small>الخدمات الأساسية</small><strong>${overviewReady ? (overviewHealthy ? '3 / 3' : ((server.status === 'running' ? 1 : 0) + (data.supabase?.authStatus === 'connected' ? 1 : 0) + (ai.status === 'configured' ? 1 : 0)) + ' / 3') : '—'}</strong></a>
          <a class="developer-overview-metric" href="#developer-errors"><small>الأخطاء المعروضة</small><strong>${overviewReady ? recentErrorCount : '—'}</strong></a>
          <a class="developer-overview-metric" href="#developer-history"><small>الفحوصات المسجلة</small><strong>${overviewReady ? totalChecksCount : '—'}</strong></a>
          <a class="developer-overview-metric" href="#developer-stability"><small>أخطاء آخر 15 دقيقة</small><strong>${overviewReady ? Number(stability.serverErrorsLast15Minutes || 0) + Number(stability.providerFailuresLast15Minutes || 0) : '—'}</strong></a>
        </div>
        <nav class="developer-quick-nav" aria-label="التنقل داخل لوحة المطور">
          <a href="#developer-system">حالة النظام</a><a href="#developer-alerts">مركز التنبيهات</a><a href="#developer-patterns">تحليل الأنماط</a><a href="#developer-search">البحث المباشر</a><a href="#developer-performance">الأداء</a><a href="#developer-errors">الأخطاء</a><a href="#developer-history">سجل الفحوصات</a><a href="#developer-stability">الاستقرار</a><a href="#developer-limits">حدود الاستخدام</a>
        </nav>
      </section>
      <section class="settings-group developer-alerts-group" id="developer-alerts">
        <div class="settings-group-heading"><strong>مركز التنبيهات الذكي</strong><small>${developerDiagnostics?.ok ? "آخر تحديث: " + escapeHtml(checked) : "بانتظار بيانات التشخيص"}</small></div>
        <div class="developer-alerts-panel">
          <div class="developer-alerts-summary">
            <div><strong>${developerDiagnostics?.ok ? developerAlerts.length : "—"}</strong><span>إجمالي التنبيهات</span></div>
            <div class="is-high"><strong>${developerDiagnostics?.ok ? developerAlertCounts.high : "—"}</strong><span>عالية</span></div>
            <div class="is-medium"><strong>${developerDiagnostics?.ok ? developerAlertCounts.medium : "—"}</strong><span>تحتاج متابعة</span></div>
            <div class="is-info"><strong>${developerDiagnostics?.ok ? developerAlertCounts.info : "—"}</strong><span>معلوماتية</span></div>
          </div>
          <div class="developer-alerts-list">
            ${!developerDiagnostics?.ok ? '<div class="developer-alerts-empty"><strong>لا توجد بيانات كافية حتى الآن</strong><p>حدّث فحص النظام لعرض التنبيهات المبنية على المؤشرات الفعلية.</p></div>' : developerAlerts.length ? developerAlertsMarkup : '<div class="developer-alerts-empty is-clear"><span aria-hidden="true">✓</span><strong>لا توجد تنبيهات حالياً</strong><p>لم ترصد المؤشرات المتاحة حالات تتجاوز عتبات التنبيه المحددة.</p></div>'}
          </div>
          <p class="developer-alerts-footnote">التنبيهات للقراءة والتوجيه فقط؛ لا تنفّذ تغييرات تلقائية على الخادم ولا تعرض بيانات المستخدمين أو أسرار الخدمات.</p>
        </div>
      </section>
      <section class="settings-group developer-patterns-group" id="developer-patterns">
        <div class="settings-group-heading"><strong>تحليل أنماط الأخطاء والأحداث</strong><small>تحليل محلي للسجلات المتاحة فقط</small></div>
        <div class="developer-pattern-panel">
          <div class="developer-pattern-summary">
            <div><strong>${developerDiagnostics?.ok ? diagnosticErrorRows.length : "—"}</strong><span>أخطاء معروضة</span></div>
            <div><strong>${developerDiagnostics?.ok ? diagnosticEventRows.length : "—"}</strong><span>أحداث مسجلة</span></div>
            <div><strong>${developerDiagnostics?.ok ? diagnosticErrorGroups.filter(group => group.count > 1).length : "—"}</strong><span>مجموعات أخطاء متكررة</span></div>
            <div><strong>${developerDiagnostics?.ok ? temporallyAdjacentErrors : "—"}</strong><span>أخطاء قرب حدث زمني</span></div>
          </div>
          ${!developerDiagnostics?.ok ? '<div class="developer-pattern-empty"><strong>بانتظار بيانات التشخيص</strong><p>حدّث الفحص لجلب السجلات التي يمكن تحليلها.</p></div>' : diagnosticPatternDataAvailable ? diagnosticPatternMarkup : '<div class="developer-pattern-empty"><strong>لا توجد سجلات حتى الآن</strong><p>سيبدأ التحليل عند توفر أحداث أو أخطاء مسجلة.</p></div>'}
          <p class="developer-pattern-note">التكرار والتقارب الزمني مؤشرات للمراجعة فقط، ولا تثبت أن حدثاً تسبب في خطأ. يعتمد التحليل على آخر السجلات التي يعرضها الخادم، وليس على سجل تاريخي كامل.</p>
        </div>
      </section>
      <section class="settings-group" id="developer-system">
        <div class="settings-group-heading"><strong>حالة النظام</strong><small>آخر فحص: ${escapeHtml(checked)}</small></div>
        <div class="settings-card">
          <div class="settings-preference-row"><div><strong>خادم التطبيق</strong><p>${escapeHtml(server.status === 'running' ? 'الخادم يعمل ويستجيب' : (server.status ? 'الخادم غير متاح' : 'لم يتم اختباره بعد'))}</p></div>${statusPill(server.status === 'running','يعمل',server.status ? 'متعطل' : 'غير مختبر')}</div>
          <div class="settings-preference-row"><div><strong>خدمة الذكاء الاصطناعي</strong><p>${escapeHtml(ai.status === 'configured' ? 'تم إعداد مزود ذكاء اصطناعي؛ الإعداد لا يثبت نجاح الاستجابة' : (ai.status === 'not_configured' ? 'لم يتم إعداد مزود ذكاء اصطناعي' : 'لم يتم التحقق بعد'))}</p></div>${statusPill(ai.status === 'configured', 'الإعداد مكتمل', ai.status === 'not_configured' ? 'غير مهيأة' : 'غير مختبرة')}</div>
          <div class="settings-preference-row"><div><strong>خدمة الحسابات وقاعدة المصادقة</strong><p>${escapeHtml(data.supabase?.authStatus === 'connected' ? 'اتصال خدمة المصادقة ناجح' : (data.supabase?.authStatus === 'unavailable' ? 'تعذر الاتصال بخدمة المصادقة' : 'لم يتم التحقق بعد'))}</p></div>${statusPill(data.supabase?.authStatus === 'connected', 'متصلة', data.supabase?.authStatus === 'unavailable' ? 'متعذرة' : 'غير مختبرة')}</div>
          ${developerDiagnostics?.ok === false ? '<p class="settings-note">' + escapeHtml(developerDiagnostics.error || 'حدث خطأ أثناء الفحص.') + '</p>' : ''}
          ${developerDiagnosticsLoading ? '<p class="settings-note">جارٍ تحديث بيانات التشخيص…</p>' : ''}
          <div class="developer-ai-test">
            <div class="developer-ai-test-copy"><strong>اختبار استجابة الذكاء الاصطناعي</strong><small>يرسل طلباً تجريبياً قصيراً لقياس الاستجابة الفعلية دون استخدام محادثات المستخدمين.</small></div>
            <button type="button" class="primary-button" onclick="runDeveloperAiTest()" ${developerAiTestLoading ? 'disabled' : ''}>${developerAiTestLoading ? 'جارٍ اختبار الاتصال…' : 'اختبار الآن'}</button>
            ${developerAiTestResult ? (developerAiTestResult.success ? '<p class="developer-ai-test-result is-success">نجح الاختبار · زمن الاستجابة: ' + escapeHtml(String(developerAiTestResult.responseTimeMs)) + ' مللي ثانية · ' + escapeHtml(new Date(developerAiTestResult.testedAt).toLocaleString('ar-JO')) + '</p>' : '<p class="developer-ai-test-result is-error">' + escapeHtml(developerAiTestResult.error || 'فشل الاختبار') + '</p>') : ''}
          </div>
          <div class="developer-ai-test">
            <div class="developer-ai-test-copy"><strong>اختبار اتصال Groq الاحتياطي</strong><small>اختبار مباشر مستقل للمزوّد، لا يوقف Gemini ولا يغيّر مسار المحادثات. يستهلك طلباً تجريبياً واحداً من Groq.</small></div>
            <button type="button" class="primary-button" onclick="runDeveloperGroqTest()" ${developerGroqTestLoading ? 'disabled' : ''}>${developerGroqTestLoading ? 'جارٍ اختبار Groq…' : 'اختبار Groq الآن'}</button>
            ${developerGroqTestResult ? (developerGroqTestResult.success ? '<p class="developer-ai-test-result is-success">نجح اتصال Groq · النموذج: ' + escapeHtml(developerGroqTestResult.model || 'غير محدد') + ' · زمن الاستجابة: ' + escapeHtml(String(developerGroqTestResult.responseTimeMs)) + ' مللي ثانية · ' + escapeHtml(new Date(developerGroqTestResult.testedAt).toLocaleString('ar-JO')) + '</p>' : '<p class="developer-ai-test-result is-error">' + escapeHtml(developerGroqTestResult.error || 'فشل اختبار Groq') + '</p>') : ''}
          </div>
          <div class="developer-ai-test">
            <div class="developer-ai-test-copy"><strong>اختبار سلسلة Gemini إلى Groq</strong><small>يشغّل محرك الاحتياط نفسه المستخدم في المحادثات، مع محاكاة فشل نموذجي Gemini داخل الاختبار فقط ثم التحقق من الانتقال إلى Groq. لا يستدعي Gemini أو OpenRouter ولا يغيّر مسار المستخدمين. يستهلك طلباً واحداً من Groq.</small></div>
            <button type="button" class="primary-button" onclick="runDeveloperGroqFallbackTest()" ${developerGroqFallbackTestLoading ? 'disabled' : ''}>${developerGroqFallbackTestLoading ? 'جارٍ اختبار الانتقال…' : 'اختبار الانتقال إلى Groq'}</button>
            ${developerGroqFallbackTestResult ? (developerGroqFallbackTestResult.success ? '<p class="developer-ai-test-result is-success">نجح اختبار الانتقال بعد محاكاة تعذّر Gemini · Groq: ' + escapeHtml(developerGroqFallbackTestResult.model || 'غير محدد') + ' · ' + escapeHtml(String(developerGroqFallbackTestResult.responseTimeMs)) + ' مللي ثانية · ' + escapeHtml(new Date(developerGroqFallbackTestResult.testedAt).toLocaleString('ar-JO')) + '</p>' : '<p class="developer-ai-test-result is-error">' + escapeHtml(developerGroqFallbackTestResult.error || 'فشل اختبار الانتقال') + '</p>') : ''}
          </div>
          <button type="button" class="primary-button" onclick="loadDeveloperDiagnostics()" ${developerDiagnosticsLoading ? 'disabled' : ''}>تحديث الفحص</button>
        </div>
      </section>
      <section class="settings-group" id="developer-search">
        <div class="settings-group-heading"><strong>مراقبة البحث المباشر</strong><small>آخر عملية بحث مسجلة داخل ذاكرة الخادم فقط</small></div>
        <div class="settings-card">
          <div class="settings-preference-row"><div><strong>آخر بحث ناجح</strong><p>${search.lastSuccessfulAt ? escapeHtml(new Date(search.lastSuccessfulAt).toLocaleString('ar-JO')) : 'لا يوجد بحث ناجح مسجل منذ تشغيل الخادم'}</p></div>${statusPill(Boolean(search.lastSuccessfulAt), 'مسجل', 'غير متاح')}</div>
          <div class="settings-preference-row"><div><strong>حالة بيانات البحث</strong><p>${escapeHtml(searchStatusLabel)}${searchAvailable ? ' · آخر تحديث: ' + escapeHtml(new Date(search.recordedAt).toLocaleString('ar-JO')) : ' · لا يعني ذلك أن خدمة البحث متعطلة؛ تظهر المقاييس بعد اكتمال مرحلة جمع النتائج.'}</p></div>${statusPill(search.status === 'completed', 'مكتملة', search.status === 'failed' ? 'فشلت' : (search.status === 'running' || search.status === 'processing' ? 'قيد التنفيذ' : 'غير مختبرة'))}</div>
          <div class="settings-preference-row"><div><strong>مرحلة البحث</strong><p>${escapeHtml(searchStageLabel)}</p></div>${statusPill(search.status === 'completed', 'اكتملت', search.status === 'failed' ? 'متوقفة' : (search.status === 'running' || search.status === 'processing' ? 'تعمل' : 'غير متاحة'))}</div>
          ${search.status === 'failed' ? '<p class="settings-note developer-search-failure">' + escapeHtml(searchFailureLabel || 'لم يُسجّل سبب تفصيلي لهذا الإخفاق.') + '</p>' : ''}
          <div class="developer-performance-grid">
            <div class="settings-card developer-performance-card"><small>النتائج المستلمة</small><strong>${searchMetricsAvailable ? formatSearchCount(search.received) : '—'}</strong><span>مجموع ما أعادته المسارات؛ قد تتكرر الصفحة بين أكثر من استعلام.</span></div>
            <div class="settings-card developer-performance-card"><small>بعد المطابقة والترتيب</small><strong>${searchMetricsAvailable ? formatSearchCount(search.matchedAndRanked) : '—'}</strong><span>مرشحات مرتبة قبل التحقق النهائي</span></div>
            <div class="settings-card developer-performance-card"><small>النتائج الصالحة النهائية</small><strong>${searchMetricsAvailable ? formatSearchCount(search.uniqueReturned) : '—'}</strong><span>اجتازت التصفية والتحقق</span></div>
            <div class="settings-card developer-performance-card"><small>استعلامات البحث</small><strong>${searchMetricsAvailable ? formatSearchCount(search.searchQueryCount) : '—'}</strong><span>إخفاقات: ${searchMetricsAvailable ? formatSearchCount(search.searchQueryFailures) : '—'}</span></div>
            <div class="settings-card developer-performance-card"><small>مدة عملية البحث</small><strong>${searchMetricsAvailable && typeof search.durationMs === 'number' ? (search.durationMs / 1000).toFixed(1) + ' ث' : '—'}</strong><span>من بدء العملية حتى اكتمالها أو فشلها</span></div>
            <div class="settings-card developer-performance-card"><small>نتائج خارج نطاق التاريخ</small><strong>${searchMetricsAvailable ? formatSearchCount(search.dateGateRejected) : '—'}</strong><span>استبعاد زمني عند تطبيق النطاق</span></div>
          </div>
          <div class="settings-preference-row"><div><strong>مسارات البحث</strong><p>إجمالي المسارات: ${searchMetricsAvailable ? searchLanes.length : '—'} · المكتملة: ${searchMetricsAvailable ? searchLaneSuccessCount : '—'} · دون نتائج: ${searchMetricsAvailable ? searchLaneEmptyCount : '—'} · المتعثرة: ${searchMetricsAvailable ? searchLaneFailureCount : '—'} · لم تساهم في النهائي: ${searchMetricsAvailable ? searchLaneUnusedCount : '—'}</p></div></div>
          ${searchMetricsAvailable && searchLanes.length ? '<div class="developer-error-categories">' + searchLanes.map(item => {
            const laneName = String(item.lane || 'general');
            const laneStatus = item.failed ? 'تعذّر' : Number(item.returned || 0) === 0 ? 'اكتمل دون نتائج' : 'اكتمل';
            const stageCounts = 'مرتبة ' + formatSearchCount(item.ranked) + ' · متحققة ' + formatSearchCount(item.validated) + ' · مختارة ' + formatSearchCount(item.selected);
            const dropStage = item.failed ? 'تعذّر تنفيذ المسار' : Number(item.returned || 0) === 0 ? 'لم يستلم نتائج' : typeof item.ranked !== 'number' || typeof item.validated !== 'number' || typeof item.selected !== 'number' ? 'تفاصيل المراحل غير متاحة' : Number(item.selected) > 0 ? 'ساهم في النتائج النهائية' : Number(item.ranked) === 0 ? 'توقّف قبل الترتيب' : Number(item.validated) === 0 ? 'لم يجتز التحقق' : 'اجتاز التحقق ولم يدخل الاختيار النهائي';
            return '<div><span>' + escapeHtml(searchLaneLabels[laneName] || laneName) + ' · ' + laneStatus + '<small class="settings-help-text">' + stageCounts + '</small><small class="settings-help-text">' + dropStage + '</small></span><strong>' + Number(item.returned || 0) + '</strong></div>';
          }).join('') + '</div>' : ''}
          <div class="settings-preference-row"><div><strong>مصادر الذكاء الاصطناعي النهائية</strong><p>توزيع نطاقات الناشرين بعد التحقق النهائي في بحث أخبار الذكاء الاصطناعي ذي النطاق الزمني فقط؛ لا يتضمن عناوين الصفحات أو استعلامات المستخدم.</p></div></div>
          <div class="developer-error-categories">
            <div><span>رسمية</span><strong>${searchMetricsAvailable && searchPipeline.finalPublisherTypes ? formatSearchCount(searchPublisherTypes.official) : '—'}</strong></div>
            <div><span>صحفية مستقلة</span><strong>${searchMetricsAvailable && searchPipeline.finalPublisherTypes ? formatSearchCount(searchPublisherTypes.independent) : '—'}</strong></div>
            <div><span>بحثية</span><strong>${searchMetricsAvailable && searchPipeline.finalPublisherTypes ? formatSearchCount(searchPublisherTypes.research) : '—'}</strong></div>
            <div><span>أخرى</span><strong>${searchMetricsAvailable && searchPipeline.finalPublisherTypes ? formatSearchCount(searchPublisherTypes.other) : '—'}</strong></div>
          </div>
          <div class="settings-preference-row"><div><strong>استخدام المصادر في الإجابة</strong><p>المصادر المستشهد بها: ${searchMetricsAvailable && searchPipeline.citedSourceCount !== undefined ? formatSearchCount(searchPipeline.citedSourceCount) : '—'} · مصادر لم يُستشهد بها: ${searchMetricsAvailable && searchPipeline.uncitedSourceCount !== undefined ? formatSearchCount(searchPipeline.uncitedSourceCount) : '—'}</p><p class="settings-help-text">يُحتسب هذا المؤشر فقط لعمليات البحث الإخبارية الزمنية التي يتوفر لها جرد استشهادات؛ وقد لا يظهر في البحث العام أو غير الزمني.</p><p>نسبة تغطية الاستشهادات: ${searchMetricsAvailable && citationCoverage !== null ? citationCoverage + '%' : '—'}</p></div></div>
          <div class="settings-preference-row"><div><strong>جودة النصوص المستخرجة</strong><p>نص مستخرج (250 حرفاً فأكثر): ${searchMetricsAvailable && searchPipeline.finalSourcesWithFullText !== undefined ? formatSearchCount(searchPipeline.finalSourcesWithFullText) : '—'} · مقتطف قصير: ${searchMetricsAvailable && searchPipeline.finalSourcesSnippetOnly !== undefined ? formatSearchCount(searchPipeline.finalSourcesSnippetOnly) : '—'}</p><p class="settings-help-text">يُعرض هذا التصنيف عند توفر جرد المصادر للبحث الإخباري الزمني؛ ويُصنّف المصدر حسب طول النص المستخرج، وليس حسب موثوقية الناشر.</p><p>تنوع الناشرين ذوي النص الكامل: ${searchMetricsAvailable && searchPipeline.finalFullTextPublisherDomains !== undefined ? formatSearchCount(searchPipeline.finalFullTextPublisherDomains) : '—'}</p>
          <p>نسبة المصادر ذات النص الكامل: ${searchMetricsAvailable && fullTextCoverage !== null ? fullTextCoverage + '%' : '—'}</p></div></div>
          <div class="settings-preference-row"><div><strong>أسباب استبعاد النتائج</strong>
            <p>خارج نطاق التاريخ: ${searchMetricsAvailable ? formatSearchCount(searchPipeline.dateGateRejected) : '—'} · مكررة: ${searchMetricsAvailable ? formatSearchCount(searchPipeline.duplicateRejected) : '—'} · إشارة موضوعية ضعيفة: ${searchMetricsAvailable ? formatSearchCount(searchPipeline.lowSignalRejected) : '—'}</p>
            <p>رابط غير صالح: ${searchMetricsAvailable ? formatSearchCount(searchPipeline.invalidUrlRejected) : '—'} · دليل تخصصي غير كافٍ: ${searchMetricsAvailable ? formatSearchCount(searchPipeline.missingSpecificEvidenceRejected) : '—'}</p>
            <p class="settings-help-text">استبعاد مرحلة استخراج النص: استبعاد صريح ${searchMetricsAvailable ? formatSearchCount(searchPipeline.extractionRejections?.explicitExclusion) : '—'} · صفحات فيديو ${searchMetricsAvailable ? formatSearchCount(searchPipeline.extractionRejections?.videoPage) : '—'} · مجمّعات غير موثّقة ${searchMetricsAvailable ? formatSearchCount(searchPipeline.extractionRejections?.unverifiedAggregator) : '—'} · دليل تخصصي غير كافٍ ${searchMetricsAvailable ? formatSearchCount(searchPipeline.extractionRejections?.missingSpecificEvidence) : '—'}.</p><p class="settings-help-text">قد تتداخل بعض العدّادات لأنها تقيس مراحل مختلفة؛ لا تجمعها للحصول على إجمالي الاستبعادات.</p>
          </div></div>
          <p class="settings-note">هذه الإحصاءات تخص آخر بحث فقط وتُحفظ مؤقتاً في ذاكرة الخادم؛ تُصفّر عند إعادة تشغيله. لا تعرض محتوى البحث أو روابط المصادر. وتوضح حالة التنفيذ أو الفشل حتى لا تُعرض إحصاءات عملية سابقة على أنها نتيجة البحث الجاري.</p>
        </div>
      </section>
      <section class="settings-group" id="developer-server">
        <div class="settings-group-heading"><strong>الأداء ومعلومات الخادم</strong><small>بيانات تشغيل فعلية من خادم التجربة</small></div>
        <div class="settings-card">
          <div class="settings-preference-row"><div><strong>مقارنة إصدارات الواجهة والخادم</strong><p>${escapeHtml(versionStatusLabel)}</p></div></div>
          <div class="settings-preference-row"><div><strong>إصدار الواجهة</strong><p>${escapeHtml(frontendVersion)}</p></div></div>
          <div class="settings-preference-row"><div><strong>إصدار الخادم</strong><p>${escapeHtml(backendVersion || 'غير متاح')}</p></div></div>
          <p class="settings-note">قد تختلف الأرقام بصورة طبيعية لأن الواجهة والخادم مكوّنان مستقلان ولكل منهما رقم إصدار خاص. اختلاف الرقمين وحده لا يعني وجود خطأ. حالة نشر Render ورقم commit لا يُستنتجان من هذه المقارنة.</p>
          <div class="settings-preference-row"><div><strong>مدة تشغيل الخادم</strong><p>${escapeHtml(uptimeText)}</p></div></div>
          <div class="settings-preference-row"><div><strong>زمن تنفيذ الفحص</strong><p>${Number.isFinite(Number(server.responseTimeMs)) ? escapeHtml(String(server.responseTimeMs) + ' مللي ثانية') : 'غير متاح'}</p></div></div>
          <div class="settings-preference-row"><div><strong>النموذج الأساسي</strong><p>${escapeHtml(ai.primaryModel || 'غير متاح')}</p></div></div>
          <div class="settings-preference-row"><div><strong>النموذج الاحتياطي</strong><p>${escapeHtml(ai.fallbackModel || 'غير متاح')}</p></div></div>
          <div class="settings-preference-row"><div><strong>بيئة التشغيل</strong><p>النسخة التجريبية · auth-integration</p></div></div>
        </div>
      </section>
      <section class="settings-group" id="developer-errors">
        <div class="settings-group-heading"><strong>مراقبة أخطاء الخادم</strong><small>أخطاء الخادم الداخلية HTTP 5xx منذ تشغيل الخادم</small></div>
        <div class="settings-card">
          <div class="settings-preference-row"><div><strong>إجمالي أخطاء الخادم</strong><p>${escapeHtml(String(data.errors?.totalSinceRestart ?? 0))} خطأ داخلي منذ آخر تشغيل · لا يشمل أخطاء الطلبات 4xx الناتجة عن إدخال أو صلاحيات أو حدود استخدام.</p></div></div>
          ${topErrorCategories.length ? '<p class="settings-note">توزيع الفئات أدناه محسوب من آخر ' + (Array.isArray(data.errors?.recent) ? data.errors.recent.length : 0) + ' أخطاء معروضة، وليس من السجل الكامل.</p><div class="developer-error-categories">' + topErrorCategories.map(([category, count]) => '<div><span>' + escapeHtml(category) + '</span><strong>' + count + '</strong></div>').join('') + '</div>' : ''}
          <div class="developer-diagnostic-tools" data-dev-tools="errors">
            <label class="developer-diagnostic-search"><span class="sr-only">البحث في أخطاء الخادم</span><input type="search" data-dev-diagnostic-search placeholder="ابحث في الفئة أو المسار أو معرّف التتبع…" autocomplete="off"></label>
            <div class="developer-diagnostic-filters" role="group" aria-label="تصفية أخطاء الخادم"><button type="button" class="is-active" data-dev-diagnostic-filter="all" aria-pressed="true">الكل</button><button type="button" data-dev-diagnostic-filter="critical" aria-pressed="false">أخطاء 5xx</button><button type="button" data-dev-diagnostic-filter="warning" aria-pressed="false">أخطاء 4xx</button></div>
          </div>
          <p class="developer-diagnostic-count" data-dev-diagnostic-count>—</p>
          ${Array.isArray(data.errors?.recent) && data.errors.recent.length ? data.errors.recent.map(item => {
            const statusCode = Number(item.status || 500);
            const severity = statusCode >= 500 ? 'critical' : statusCode >= 400 ? 'warning' : 'info';
            const searchable = [item.category, item.endpoint, item.requestId, statusCode].filter(Boolean).join(' ');
            return '<article class="developer-error-item is-' + severity + '" data-dev-diagnostic-row data-dev-level="' + severity + '" data-dev-search="' + escapeHtml(searchable) + '"><div class="developer-error-item-heading"><strong>' + escapeHtml(item.category || "خطأ في الخادم") + '</strong><span>HTTP ' + escapeHtml(String(statusCode)) + '</span></div><p>' + escapeHtml(item.endpoint || "مسار غير محدد") + '</p><small>' + escapeHtml(item.at ? new Date(item.at).toLocaleString("ar-JO") : "وقت غير متاح") + ' · معرّف التتبع: ' + escapeHtml(item.requestId || "—") + '</small></article>';
          }).join("") : '<p class="settings-note">لا توجد أخطاء خادم مسجلة منذ آخر تشغيل.</p>'}
          <p class="settings-note developer-diagnostic-empty" data-dev-diagnostic-empty hidden>لا توجد نتائج تطابق البحث والتصفية الحالية.</p>
        </div>
      </section>
      <section class="settings-group" id="developer-performance">
        <div class="settings-group-heading"><strong>ملخص الأداء</strong><small>تحليل مدة تنفيذ آخر 10 فحوصات مسجلة منذ تشغيل الخادم</small></div>
        <div class="developer-performance-status is-${performanceState}">
          <strong>${performanceStateLabel}</strong>
          <span>${performanceAverage === null ? 'نفّذ فحص جاهزية الخدمات أو اختبار الذكاء الاصطناعي لعرض تقييم مدة التنفيذ.' : performanceState === 'good' ? 'متوسط مدة تنفيذ الفحوصات ضمن النطاق السريع.' : performanceState === 'moderate' ? 'مدة التنفيذ مقبولة، ويُنصح بمراقبة الفحوصات التالية.' : 'مدة التنفيذ مرتفعة؛ راجع سجل الفحوصات وأوقات الذروة.'}</span>
        </div>
        <div class="developer-performance-insights" aria-label="تحليل اتجاه الأداء">
          <div class="developer-performance-insight"><small>المدة الوسيطة</small><strong>${performanceMedian === null ? '—' : escapeHtml(String(performanceMedian) + ' ms')}</strong><span>يقلل تأثير الفحوصات الشاذة</span></div>
          <div class="developer-performance-insight"><small>المئين 95 للمدة</small><strong>${performanceP95 === null ? '—' : escapeHtml(String(performanceP95) + ' ms')}</strong><span>قيمة تمثل الطرف الأبطأ من مدد التنفيذ</span></div>
          <div class="developer-performance-insight is-${performanceTrendState}"><small>اتجاه آخر الفحوصات</small><strong>${performanceTrendPercent === null ? '—' : (performanceTrendPercent > 0 ? '+' : '') + performanceTrendPercent + '%'}</strong><span>${performanceTrendLabel}</span></div>
        </div>
        <div class="developer-performance-grid">
          <div class="settings-card developer-performance-card"><small>متوسط مدة التنفيذ</small><strong>${performanceAverage === null ? '—' : escapeHtml(String(performanceAverage) + ' ms')}</strong><span>من ${performanceTimes.length} فحص · ${performanceStateLabel}</span></div>
          <div class="settings-card developer-performance-card"><small>أقصر مدة فحص</small><strong>${performanceFastest ? escapeHtml(String(performanceFastest.responseTimeMs) + ' ms') : '—'}</strong><span>${performanceFastest ? escapeHtml(performanceFastest.type || 'فحص') : 'لا توجد بيانات'}</span></div>
          <div class="settings-card developer-performance-card"><small>أطول مدة فحص</small><strong>${performanceSlowest ? escapeHtml(String(performanceSlowest.responseTimeMs) + ' ms') : '—'}</strong><span>${performanceSlowest ? escapeHtml(performanceSlowest.type || 'فحص') : 'لا توجد بيانات'}</span></div>
          <div class="settings-card developer-performance-card"><small>نسبة النجاح</small><strong>${performanceSuccessRate === null ? '—' : escapeHtml(String(performanceSuccessRate) + '%')}</strong><span class="developer-performance-rate is-${performanceSuccessState}">${performanceSuccessLabel} · ${performanceChecks.filter(item => item.success).length} ناجح · ${performanceChecks.filter(item => !item.success).length} فاشل</span></div>
        </div>
        <div class="settings-card developer-latency-chart">
          <div class="developer-chart-heading"><strong>منحنى زمن الاستجابة</strong><small>آخر ${chartChecks.length} فحوصات متاحة</small></div>
          ${chartChecks.length ? '<div class="developer-chart-bars" role="img" aria-label="مخطط أزمنة الاستجابة لآخر الفحوصات">' + chartChecks.map((item, index) => {
            const value = Math.max(0, Number(item.responseTimeMs) || 0);
            const height = Math.max(7, Math.round(value / chartMax * 100));
            return '<div class="developer-chart-column"><span class="developer-chart-value">' + escapeHtml(String(value)) + '</span><div class="developer-chart-track"><i class="' + (item.success ? 'is-success' : 'is-error') + '" style="height:' + height + '%"></i></div><small>' + escapeHtml(String(index + 1)) + '</small></div>';
          }).join('') + '</div><p class="developer-chart-footnote">كل عمود يمثل مدة تنفيذ فحص واحد بالمللي ثانية، وليس قياساً مستقلاً لزمن استجابة الخادم أو مزوّد الذكاء الاصطناعي؛ الأحدث إلى اليمين.</p>' : '<p class="settings-note">سيظهر منحنى الأداء بعد تسجيل الفحوصات.</p>'}
        </div>
      </section>

      <section class="settings-group" id="developer-history">
        <div class="settings-group-heading"><strong>سجل الفحوصات</strong><small>آخر 10 عمليات فحص منذ تشغيل الخادم</small><p class="settings-note">«جاهزية الخدمات الأساسية» تتحقق من اتصال Supabase Auth ووجود إعداد لمزوّد AI فقط. لا تعني أن المزوّد أجاب بنجاح؛ لذلك يُعرض اختبار الذكاء الاصطناعي الفعلي كسجل مستقل.</p></div>
        <div class="settings-card developer-check-history">
          ${Array.isArray(data.checks) && data.checks.length ? data.checks.map(item => '<div class="developer-check-row"><div class="developer-check-copy"><strong>' + escapeHtml(item.type || 'فحص النظام') + '</strong><small>' + escapeHtml(item.at ? new Date(item.at).toLocaleString('ar-JO') : 'وقت غير متاح') + '</small></div><div class="developer-check-meta"><span class="developer-check-status ' + (item.success ? 'is-success' : 'is-error') + '">' + (item.success ? 'ناجح' : 'فشل') + '</span><small>' + escapeHtml(String(item.responseTimeMs ?? 0)) + ' مللي ثانية</small></div></div>').join('') : '<p class="settings-note">لا توجد فحوصات مسجلة بعد. شغّل فحص جاهزية الخدمات أو اختبار الذكاء الاصطناعي لبدء السجل.</p>'}
        </div>
      </section>
      <section class="settings-group" id="developer-events">
        <div class="settings-group-heading"><strong>سجل أحداث النظام</strong><small>آخر 30 حدثاً منذ تشغيل الخادم · يُعاد ضبطه عند إعادة التشغيل</small></div>
        <div class="developer-diagnostic-tools" data-dev-tools="events">
          <label class="developer-diagnostic-search"><span class="sr-only">البحث في أحداث النظام</span><input type="search" data-dev-diagnostic-search placeholder="ابحث في نوع الحدث أو تفاصيله…" autocomplete="off"></label>
          <div class="developer-diagnostic-filters" role="group" aria-label="تصفية أحداث النظام"><button type="button" class="is-active" data-dev-diagnostic-filter="all" aria-pressed="true">الكل</button><button type="button" data-dev-diagnostic-filter="info" aria-pressed="false">معلومة</button><button type="button" data-dev-diagnostic-filter="warning" aria-pressed="false">تحذير</button><button type="button" data-dev-diagnostic-filter="error" aria-pressed="false">خطأ</button></div>
        </div>
        <p class="developer-diagnostic-count" data-dev-diagnostic-count>—</p>
        <div class="settings-card developer-check-history">
          ${Array.isArray(data.events) && data.events.length ? data.events.map(item => {
            const level = ["info", "warning", "error"].includes(item.level) ? item.level : "info";
            const levelLabel = level === "error" ? "خطأ" : level === "warning" ? "تحذير" : "معلومة";
            const searchable = [item.category, item.message].filter(Boolean).join(' ');
            return '<div class="developer-check-row" data-dev-diagnostic-row data-dev-level="' + level + '" data-dev-search="' + escapeHtml(searchable) + '"><div class="developer-check-copy"><strong>' + escapeHtml(item.category || "النظام") + '</strong><small>' + escapeHtml(item.message || "") + '</small><small>' + escapeHtml(item.at ? new Date(item.at).toLocaleString('ar-JO') : 'وقت غير متاح') + '</small></div><div class="developer-check-meta"><span class="developer-check-status ' + (level === "error" ? "is-error" : level === "warning" ? "is-warning" : "is-success") + '">' + levelLabel + '</span></div></div>';
          }).join('') : '<p class="settings-note">لا توجد أحداث مسجلة بعد. ستظهر هنا أحداث بدء التشغيل والفحوصات وأخطاء الخادم.</p>'}
        </div>
        <p class="settings-note developer-diagnostic-empty" data-dev-diagnostic-empty hidden>لا توجد نتائج تطابق البحث والتصفية الحالية.</p>
        </div>
      </section>
      <section class="settings-group" id="developer-stability">
        <div class="settings-group-heading"><strong>مراقبة استقرار الخادم</strong><small>مؤشرات متجددة خلال آخر 15 دقيقة</small></div>
        <div class="settings-card developer-stability-card">
          <div class="developer-stability-banner is-${stabilityState}">
            <strong>${stabilityLabel}</strong>
            <span>${stabilityMessage}</span>
          </div>
          <div class="settings-preference-row"><div><strong>أخطاء الخادم الداخلية</strong><p>${escapeHtml(String(stability.serverErrorsLast15Minutes ?? '—'))} خلال آخر 15 دقيقة</p></div></div>
          <div class="settings-preference-row"><div><strong>إخفاقات مزوّد الذكاء الاصطناعي</strong><p>${escapeHtml(String(stability.providerFailuresLast15Minutes ?? '—'))} خلال آخر 15 دقيقة · تُعرض منفصلة عن أعطال الخادم</p></div></div>
          <div class="settings-preference-row"><div><strong>استهلاك ذاكرة العملية</strong><p>الذاكرة الكلية للعملية (RSS): ${escapeHtml(String(stabilityMemory.rssMb ?? '—'))} MB · ذاكرة JavaScript المستخدمة: ${escapeHtml(String(stabilityMemory.heapUsedMb ?? '—'))} MB.</p></div><span class="developer-memory-state is-${memoryState}">${memoryLabel}</span></div>
          <div class="developer-memory-meter">
            <div class="developer-memory-meter-heading"><strong>استخدام حد ذاكرة JavaScript</strong><span>${heapPercent === null ? '—' : heapPercent + '%'}</span></div>
            <div class="developer-memory-meter-track"><i class="is-${memoryState}" style="width:${heapPercent === null ? 0 : heapPercent}%"></i></div>
            <small>${heapUsedMb.toFixed(1)} MB مستخدمة من حد V8 التقريبي البالغ ${heapLimitMb > 0 ? heapLimitMb.toFixed(1) + ' MB' : 'غير متاح'}. الذاكرة المحجوزة حالياً (${heapTotalMb.toFixed(1)} MB) تتغير تلقائياً ولا تُستخدم وحدها لتصنيف الضغط.</small>
          </div>
          <div class="developer-stability-counters">
            <div><small>أخطاء الخادم</small><strong>${serverErrorCount}</strong><span>آخر 15 دقيقة</span></div>
            <div><small>أخطاء مزوّد AI</small><strong>${providerErrorCount}</strong><span>آخر 15 دقيقة</span></div>
          </div>
          <div class="settings-preference-row"><div><strong>آخر خطأ خلال الفترة</strong><p>${escapeHtml(stability.lastErrorAt ? new Date(stability.lastErrorAt).toLocaleString('ar-JO') : 'لا توجد أخطاء مسجلة')}</p></div></div>
        </div>
      </section>
      <section class="settings-group" id="developer-limits">
        <div class="settings-group-heading"><strong>حدود الاستخدام الحالية</strong><small>القيم المعلنة في الخادم</small></div>
        <div class="settings-card">
          <div class="settings-preference-row"><div><strong>رسائل الزائر</strong><p>${escapeHtml(String(limits.guestMessagesPerDay ?? '—'))} رسالة يومياً</p></div></div>
          <div class="settings-preference-row"><div><strong>عدد الملفات في الطلب</strong><p>${escapeHtml(String(limits.filesPerRequest ?? '—'))} ملفات</p></div></div>
          <div class="settings-preference-row"><div><strong>حجم الملف الواحد</strong><p>${escapeHtml(String(limits.maxFileSizeMB ?? '—'))} MB</p></div></div>
        </div>
      </section>
      <p class="settings-note">ملاحظة: فحص خدمة المصادقة وزمن تنفيذ الفحص مؤشرات تشغيلية؛ ولا يكشفان بيانات المستخدمين أو مفاتيح الخدمات.</p>
    </main>
  `;
}

function updateChatScrollButton(area) {
  const button = document.getElementById('chatScrollLatest');
  if (!area || !button) return;

  // المحادثة تتمدد مع الصفحة؛ لذلك نحسب المسافة من نافذة العرض
  // وليس من scrollTop الداخلي لقسم الرسائل.
  const pageHeight = Math.max(
    document.documentElement.scrollHeight,
    document.body?.scrollHeight || 0
  );
  const distance = pageHeight - ((window.scrollY || window.pageYOffset || 0) + window.innerHeight);
  button.hidden = distance <= 180;
}

function handleChatWindowScroll() {
  updateChatScrollButton(document.getElementById('chatMessages'));
}

function scrollChatToLatest() {
  const area = document.getElementById('chatMessages');
  if (!area) return;
  window.scrollTo({
    top: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0),
    behavior: 'smooth'
  });
  requestAnimationFrame(handleChatWindowScroll);
}

function renderApp() {
  if (!view) return;

  // نحفظ ما كُتب في حقل الرسالة قبل إعادة بناء الواجهة
  const currentInput =
    document.getElementById('messageInput');

  if (currentInput) {
    composerDraft = currentInput.value;
  }

  // احتفظ بموضع القراءة قبل إعادة بناء واجهة المحادثة.
  // لا ننقل المستخدم إلى آخر المحادثة إذا كان يراجع رسائل أقدم.
  const previousChatArea = page === 'chat'
    ? document.getElementById('chatMessages')
    : null;
  const previousChatScrollTop = previousChatArea
    ? previousChatArea.scrollTop
    : 0;
  // Replacing view.innerHTML can reset the document viewport on mobile.
  // Preserve the actual page position as well as the transcript's own position.
  const previousWindowScrollY = window.scrollY || window.pageYOffset || 0;
  const wasNearPageBottom = document.documentElement.scrollHeight -
    (previousWindowScrollY + window.innerHeight) <= 180;
  if (previousChatArea) rememberCurrentConversationScroll(
    previousChatArea,
    previousChatArea.dataset.conversationId || currentConversationId
  );
  const shouldStickToBottom = !previousChatArea ||
    (previousChatArea.scrollHeight -
      previousChatArea.scrollTop -
      previousChatArea.clientHeight <= 140);

  let content = '';

  switch (page) {

    case 'login':
      content = renderLoginPage();
      break;

    case 'register':
      content = renderRegisterPage();
      break;

    case 'reset-password':
      content = renderResetPasswordPage();
      break;

    case 'chat':
      content = renderChatPage();
      break;

    case 'history':
      content = renderHistoryPage();
      break;

    case 'archived':
      content = renderArchivedPage();
      break;

    case 'library':
      content = renderLibraryPage(false);
      break;

    case 'images':
      content = renderLibraryPage(true);
      break;

    case 'customize':
      content = renderCustomizePage();
      break;

    case 'account':
      content = renderAccountPage();
      break;

    case 'settings':
      content = renderSettingsPage();
      break;

    case 'developer-lock':
      if (isDeveloperAdmin) {
        content = renderDeveloperUnlockPage();
      } else {
        page = 'settings';
        settingsSection = 'main';
        content = renderSettingsPage();
      }
      break;

    case 'developer':
      if (isDeveloperAdmin && developerPanelToken) {
        content = renderDeveloperPage();
      } else if (isDeveloperAdmin) {
        page = 'developer-lock';
        content = renderDeveloperUnlockPage();
      } else {
        page = 'settings';
        settingsSection = 'main';
        content = renderSettingsPage();
      }
      break;

    default:
      page = 'chat';
      content = renderChatPage();
  }

  // Apply persisted appearance before inserting the screen to avoid a
  // dark-to-saved-theme repaint on normal browser reloads.
  document.documentElement.dataset.chatAppearance = safeGetItem('kelma_chat_appearance') || 'comfortable';
  document.documentElement.dataset.appTheme = safeGetItem('kelma_app_theme') || 'dark';

  view.innerHTML = `
    ${renderTopbar()}
    ${content}
    ${renderSidebar()}
  `;
  if (page === 'developer' && isDeveloperAdmin && !developerDiagnostics && !developerDiagnosticsLoading) loadDeveloperDiagnostics();

  if (page === 'chat') {
    autoGrowComposer(
      document.getElementById('messageInput')
    );

    const searchJump = pendingConversationSearchJump;
    if (searchJump && searchJump.conversationId === currentConversationId) {
      pendingConversationSearchJump = null;
      // البحث يحدد موضع الرسالة صراحةً، لذلك يتقدم على موضع القراءة المحفوظ.
      pendingConversationScrollRestore = null;
      requestAnimationFrame(() => {
        const query = searchJump.query.toLocaleLowerCase();
        const state = activeConversationSearch;
        if (!state || state.conversationId !== currentConversationId) return;
        const searchTerms = getConversationSearchTerms(query);
        state.occurrenceCounts = [];
        state.termOccurrenceCounts = [];
        state.matches = messages.reduce((matches, message, index) => {
          const occurrences = findAllArabicSearchMatches(message.content, searchTerms);
          if (searchTerms.length && searchTerms.every(term => findArabicSearchMatch(message.content, term))) {
            matches.push(index);
            state.occurrenceCounts.push(occurrences.length);
            state.termOccurrenceCounts.push(searchTerms.map(term =>
              occurrences.filter(occurrence => occurrence.term === term).length
            ));
          }
          return matches;
        }, []);
        state.totalOccurrences = state.occurrenceCounts.reduce((sum, count) => sum + count, 0);
        state.index = 0;
        updateConversationSearchNavigator();
        if (state.matches.length) focusConversationSearchMatch(0);
        else showNotice('لم تعد هناك رسائل مطابقة داخل هذه المحادثة.');
      });
    } else {
      const restoreSavedPosition = pendingConversationScrollRestore;
      pendingConversationScrollRestore = null;
      const restoreChatViewport = () => {
        const area = document.getElementById('chatMessages');
        if (!area) return;

        if (restoreSavedPosition === null || !Number.isFinite(restoreSavedPosition)) {
          if (shouldStickToBottom && messages.length) {
            area.scrollTop = area.scrollHeight;
          } else if (!messages.length) {
            // شاشة المحادثة الجديدة تبدأ من أعلى محتوى الترحيب.
            area.scrollTop = 0;
          } else {
            area.scrollTop = previousChatScrollTop;
          }
        } else {
          area.scrollTop = 0;
        }
        // Restore the saved document position for this conversation. The chat
        // currently scrolls with the page, so area.scrollTop alone is ineffective.
        if (restoreSavedPosition !== null && Number.isFinite(restoreSavedPosition)) {
          const maxPageScroll = Math.max(0,
            document.documentElement.scrollHeight - window.innerHeight);
          window.scrollTo(0, Math.min(restoreSavedPosition, maxPageScroll));
        } else if (messages.length && wasNearPageBottom) {
          window.scrollTo(0, document.documentElement.scrollHeight);
        } else {
          window.scrollTo(0, previousWindowScrollY);
        }
        rememberCurrentConversationScroll(area);
        updateChatScrollButton(area);
        // نافذة المتصفح هي حاوية التمرير الفعلية للمحادثة.
        window.removeEventListener('scroll', handleChatWindowScroll);
        window.addEventListener('scroll', handleChatWindowScroll, { passive: true });
        area.addEventListener('scroll', () => {
          rememberCurrentConversationScroll(area);
        }, { passive: true });
      };

      // Wait for the new transcript to pass an additional layout frame before
      // clamping a saved page offset; this avoids restoring against a short,
      // not-yet-settled document height on long conversations.
      if (restoreSavedPosition !== null && Number.isFinite(restoreSavedPosition)) {
        requestAnimationFrame(() => requestAnimationFrame(restoreChatViewport));
      } else {
        requestAnimationFrame(restoreChatViewport);
      }
    }

    // تحميل الصور التي ليس لها رابط جاهز
    hydratePendingAttachmentImages().catch(error => {
      console.warn('Hydrate images error:', error);
    });
  }
}

/* غلاف آمن: خطأ داخل الرسم لا يوقف التطبيق بالكامل */
function render() {
  try {
    renderApp();
  } catch (error) {
    console.error('Render error:', error);

    if (view) {
      view.innerHTML = `
        <main class="standard-page">
          <div class="settings-card">
            <div>
              <strong>حدث خطأ غير متوقع</strong>
              <p>اضغط الزر لإعادة تحميل التطبيق.</p>
            </div>
            <button class="primary-button"
              onclick="location.reload()">
              إعادة التحميل
            </button>
          </div>
        </main>
      `;
    }
  }
}

// تصفية محلية لسجلات لوحة المطوّر دون طلب بيانات إضافية من الخادم.
function applyDeveloperDiagnosticFilter(host) {
  if (!host) return;
  const tools = host.querySelector('[data-dev-tools]');
  if (!tools) return;
  const query = (tools.querySelector('[data-dev-diagnostic-search]')?.value || '').trim().toLocaleLowerCase();
  const activeFilter = tools.querySelector('[data-dev-diagnostic-filter].is-active')?.dataset.devDiagnosticFilter || 'all';
  const rows = Array.from(host.querySelectorAll('[data-dev-diagnostic-row]'));
  let visible = 0;
  rows.forEach(row => {
    const levelMatch = activeFilter === 'all' || row.dataset.devLevel === activeFilter;
    const searchMatch = !query || (row.dataset.devSearch || '').toLocaleLowerCase().includes(query);
    const show = levelMatch && searchMatch;
    row.hidden = !show;
    if (show) visible += 1;
  });
  const count = host.querySelector('[data-dev-diagnostic-count]');
  if (count) count.textContent = 'عرض ' + visible + ' من ' + rows.length + ' سجل';
  const empty = host.querySelector('[data-dev-diagnostic-empty]');
  if (empty) empty.hidden = visible !== 0 || rows.length === 0;
}
document.addEventListener('input', event => {
  if (!event.target.matches('[data-dev-diagnostic-search]')) return;
  applyDeveloperDiagnosticFilter(event.target.closest('.settings-group'));
});
document.addEventListener('click', event => {
  const filter = event.target.closest('[data-dev-diagnostic-filter]');
  if (!filter) return;
  const tools = filter.closest('[data-dev-tools]');
  if (!tools) return;
  tools.querySelectorAll('[data-dev-diagnostic-filter]').forEach(button => {
    const active = button === filter;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  applyDeveloperDiagnosticFilter(filter.closest('.settings-group'));
});

/* ==========================================
   28. ربط الأحداث
========================================== */

// إبقاء التنقل بلوحة المفاتيح داخل القائمة الجانبية المفتوحة على الشاشات الصغيرة.
function trapSidebarFocus(event) {
  const sidebar = document.getElementById('kelmaSidebar');
  if (!sidebar) return;

  const focusable = Array.from(sidebar.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter(element =>
    !element.hidden &&
    element.getAttribute('aria-hidden') !== 'true' &&
    element.getClientRects().length > 0
  );

  if (!focusable.length) {
    event.preventDefault();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (!sidebar.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }

  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

// إغلاق القوائم المنبثقة والنوافذ الجانبية بلوحة المفاتيح أو بالنقر خارجها.
document.addEventListener('keydown', event => {
  if (
    event.key === 'Tab' &&
    sidebarOpen &&
    window.matchMedia?.('(max-width: 900px)').matches
  ) {
    trapSidebarFocus(event);
    return;
  }

  if (event.key !== 'Escape') return;
  const attachmentMenu = document.getElementById('attachmentMenu');
  if (attachmentMenu) {
    event.preventDefault();
    closeAttachmentMenu();
    document.querySelector('.composer-add')?.focus();
    return;
  }
  const openItemMenu = document.querySelector('.sidebar-item-menu[open], .history-card-menu[open]');
  if (openItemMenu) {
    event.preventDefault();
    const trigger = openItemMenu.querySelector('summary');
    openItemMenu.open = false;
    trigger?.focus({ preventScroll: true });
    return;
  }
  if (chatMenuOpen) {
    event.preventDefault();
    chatMenuOpen = false;
    render();
    requestAnimationFrame(() => document.querySelector('.chat-more-button')?.focus({ preventScroll: true }));
    return;
  }
  if (sidebarOpen) {
    event.preventDefault();
    sidebarOpen = false;
    sidebarSearchOpen = false;
    render();
    requestAnimationFrame(() => document.querySelector('.menu-toggle')?.focus({ preventScroll: true }));
  }
});

document.addEventListener('click', event => {
  document.querySelectorAll('.sidebar-item-menu[open], .history-card-menu[open]').forEach(menu => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  const chatMenuWrap = document.querySelector('.chat-header-menu-wrap');
  if (chatMenuOpen && event.target.isConnected && chatMenuWrap && !chatMenuWrap.contains(event.target)) {
    chatMenuOpen = false;
    render();
  }
  const attachmentMenu = document.getElementById('attachmentMenu');
  const attachmentHost = document.getElementById('attachmentMenuHost');
  if (attachmentMenu && attachmentHost && !attachmentHost.contains(event.target)) {
    closeAttachmentMenu();
  }
});

// حذف المرفقات عبر تفويض الحدث: يعمل حتى بعد إعادة رسم واجهة المحادثة.
document.addEventListener('click', event => {
  const replaceButton = event.target.closest('[data-replace-attachment]');
  if (replaceButton) {
    event.preventDefault();
    event.stopPropagation();
    openFilePicker(replaceButton.dataset.replaceAttachment);
    return;
  }

  const removeButton = event.target.closest('[data-remove-attachment]');
  if (!removeButton) return;

  event.preventDefault();
  event.stopPropagation();
  removeSelectedFile(removeButton.dataset.removeAttachment);
});

if (picker) {
  picker.addEventListener('change', event => {
    const files = event.target.files;
    const replaceIndex = replacingAttachmentIndex;
    replacingAttachmentIndex = null;
    if (replaceIndex !== null && files && files.length) removeSelectedFile(replaceIndex);
    addSelectedFiles(files);
    picker.value = '';
  });
}

galleryPicker.addEventListener('change', event => {
  addSelectedFiles(event.target.files);
  galleryPicker.value = '';
});

cameraPicker.addEventListener(
  'change',
  event => {
    addSelectedFiles(event.target.files);

    cameraPicker.value = '';
  }
);

// قفل لوحة المطوّر أيضاً عند إغلاق الصفحة أو تحديثها أو مغادرة التبويب.
window.addEventListener('pagehide', () => {
  if (page === 'developer') revokeDeveloperPanelAccess();
});

/* معالجة الأخطاء العامة حتى لا يتعطل التطبيق بصمت */
let lastGlobalNoticeAt = 0;

function reportGlobalError(label, error) {
  console.error(label, error);

  const now = Date.now();

  if (now - lastGlobalNoticeAt > 5000) {
    lastGlobalNoticeAt = now;
    showNotice('حدث خطأ غير متوقع. حاول مرة أخرى.');
  }
}

window.addEventListener('offline', () => {
  showNotice('انقطع اتصال الإنترنت. ستبقى مسودتك محفوظة حتى تعود الشبكة.');
});

window.addEventListener('online', () => {
  showNotice('عاد اتصال الإنترنت. يمكنك متابعة المحادثة.');
});

window.addEventListener('error', event => {
  reportGlobalError(
    'Unhandled error:',
    event.error || event.message
  );
});

window.addEventListener('unhandledrejection', event => {
  reportGlobalError(
    'Unhandled rejection:',
    event.reason
  );
});

/* ==========================================
   29. تشغيل التطبيق
========================================== */

async function initApp() {
  // Paint the application immediately. Authentication and saved data are
  // resolved afterwards so a slow auth request cannot leave the page blank.
  try {
    render();
  } catch (error) {
    console.error('Initial render error:', error);
  }
  document.body.classList.remove('app-booting');

  if (!sb) {
    showNotice('تعذر الاتصال بخدمة الحسابات.');
    return;
  }

  try {
    await initAuth();
    if (!view?.innerHTML?.trim()) render();
  } catch (error) {
    console.error('Init error:', error);
    if (!view?.innerHTML?.trim()) render();
  }
}

initApp();

/* ==========================================
   نهاية ملف كلمة AI
========================================== */
