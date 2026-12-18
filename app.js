const view = document.getElementById('view');
const nav = document.getElementById('bottomNav');
const picker = document.getElementById('filePicker');

/* الكاميرا */
const cameraPicker = document.createElement('input');
cameraPicker.type = 'file';
cameraPicker.accept = 'image/jpeg,image/png,image/webp';
cameraPicker.setAttribute('capture', 'environment');
cameraPicker.hidden = true;
document.body.appendChild(cameraPicker);

/* Supabase */
const SUPABASE_URL = 'https://dpnodnnlxbjjxqmgjwuq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xn8oQxMTBv-KaYA61MlNYg_DfivBfrw';
const API_URL = 'https://kelma-ai-test.onrender.com';

const sb = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage
    }
  }
);

let currentSession = null;

const GUEST_MESSAGE_LIMIT = 5;
let guestMessages = Number(localStorage.getItem('kelma_guest_messages') || 0);

let page = 'welcome';
let messages = [];
let history = [];
let conversationHistory = [];
let isSending = false;
let currentConversationId = null;
let savedConversations = [];

let sharePhrase = 'كل رحلة تبدأ بكلمة.';
let isGeneratingSharePhrase = false;

/* الملفات */
let selectedFiles = [];
let draftPrompt = '';

const MAX_FILES = 5;
const MAX_IMAGE_SIZE = 2.5 * 1024 * 1024;
const MAX_TOTAL_IMAGE_SIZE = 6 * 1024 * 1024;

if (picker) {
  picker.accept = 'image/jpeg,image/png,image/webp,application/pdf,.docx,.txt';
  picker.multiple = true;
}

/* الصوت */
let speechRecognition = null;
let voiceMode = false;
let isVoiceSpeaking = false;
let recognitionManuallyStopped = false;

const fallbackSharePhrases = [
  'كل رحلة تبدأ بكلمة.',
  'أفكارك تستحق أن ترى النور.',
  'حوّل كلماتك إلى إنجازات.',
  'الإبداع يبدأ بفكرة.',
  'كلمة واحدة قد تصنع الفرق.',
  'أطلق العنان لخيالك.',
  'كل فكرة عظيمة تبدأ بخطوة.',
  'اجعل كلماتك تترك أثراً.',
  'ابدأ صغيراً، واحلم كبيراً.',
  'وراء كل إنجاز فكرة.',
  'اصنع من أفكارك واقعاً.',
  'الإبداع لا يعرف الحدود.',
  'اليوم فكرة، وغداً إنجاز.',
  'كل كلمة تحمل فرصة جديدة.',
  'أبدع بطريقتك الخاصة.'
];

/* إيقاف الصوت */
function stopVoiceChat() {
  voiceMode = false;
  recognitionManuallyStopped = true;

  if (speechRecognition) {
    try {
      speechRecognition.stop();
    } catch (e) {}

    speechRecognition = null;
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  isVoiceSpeaking = false;
}

/* التنقل بين الصفحات */
function go(p) {
  const publicPages = [
    'welcome',
    'login',
    'register',
    'developer',
    'settings',
    'home',
    'chat',
    'share'
  ];

  if (!currentSession && !publicPages.includes(p)) {
    page = 'welcome';
    render();
    return;
  }

  if (p !== 'chat') {
    stopVoiceChat();
  }

  page = p;
  render();

  if (p === 'history' && currentSession) {
    loadSavedConversations();
  }

  if (p === 'share') {
    generateSharePhrase();
  }
}

/* بدء محادثة جديدة */
function startNewChat() {
  if (isSending) return;

  stopVoiceChat();

  messages = [];
  conversationHistory = [];
  currentConversationId = null;
  selectedFiles = [];
  draftPrompt = '';

  page = 'chat';
  render();
}

/* تحميل المحادثات */
async function loadSavedConversations() {
  if (!currentSession) return;

  const { data, error } = await sb
    .from('conversations')
    .select('id,title,created_at,updated_at')
    .eq('user_id', currentSession.user.id)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('Conversation loading error:', error);
    return;
  }

  savedConversations = data || [];

  if (page === 'history') {
    render();
  }
}

/* فتح محادثة قديمة */
async function openSavedConversation(id) {
  if (!currentSession || isSending) return;

  stopVoiceChat();

  const conversation = savedConversations.find(x => x.id === id);

  if (!conversation) {
    alert('لم يتم العثور على المحادثة.');
    return;
  }

  const { data, error } = await sb
    .from('messages')
    .select('id,role,content,created_at')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true });

  if (error) {
    alert('تعذر فتح المحادثة: ' + error.message);
    return;
  }

  currentConversationId = id;

  messages = (data || []).map(m => ({
    role: m.role,
    text: m.content
  }));

  conversationHistory = (data || []).map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    text: m.content
  }));

  selectedFiles = [];
  draftPrompt = '';

  page = 'chat';
  render();
}

/* حذف محادثة */
async function deleteSavedConversation(id) {
  if (!currentSession) return;

  if (!confirm('هل تريد حذف هذه المحادثة نهائياً؟')) return;

  const { error } = await sb
    .from('conversations')
    .delete()
    .eq('id', id)
    .eq('user_id', currentSession.user.id);

  if (error) {
    alert('تعذر حذف المحادثة: ' + error.message);
    return;
  }

  if (currentConversationId === id) {
    currentConversationId = null;
    messages = [];
    conversationHistory = [];
  }

  await loadSavedConversations();
}

/* حفظ المحادثة */
async function saveConversation(v, answer) {
  if (!currentSession) return;

  try {
    let conversationId = currentConversationId;

    if (!conversationId) {
      const title = v.slice(0, 55) || 'محادثة جديدة';

      const { data, error } = await sb
        .from('conversations')
        .insert({
          user_id: currentSession.user.id,
          title
        })
        .select('id')
        .single();

      if (error) throw error;

      conversationId = data.id;
      currentConversationId = conversationId;
    }

    const { error: userMessageError } = await sb
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: 'user',
        content: v
      });

    if (userMessageError) throw userMessageError;

    const { error: assistantMessageError } = await sb
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: 'assistant',
        content: answer
      });

    if (assistantMessageError) throw assistantMessageError;

    const { error: updateError } = await sb
      .from('conversations')
      .update({
        updated_at: new Date().toISOString()
      })
      .eq('id', conversationId)
      .eq('user_id', currentSession.user.id);

    if (updateError) throw updateError;

    await loadSavedConversations();

  } catch (error) {
    console.error('Conversation saving error:', error);

    alert(
      'وصل رد Kelma AI، لكن تعذر حفظ المحادثة في قاعدة البيانات. ' +
      error.message
    );
  }
}

/* تسجيل الدخول بالبريد */
async function loginWithEmail() {
  const email = document.getElementById('authEmail')?.value.trim();
  const password = document.getElementById('authPassword')?.value;

  if (!email || !password) {
    alert('أدخل البريد الإلكتروني وكلمة المرور');
    return;
  }

  const { data, error } = await sb.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    alert('تعذر تسجيل الدخول: ' + error.message);
    return;
  }

  currentSession = data?.session || null;
  await loadSavedConversations();
  go('home');
}

/* إنشاء حساب */
async function registerWithEmail() {
  const email = document.getElementById('authEmail')?.value.trim();
  const password = document.getElementById('authPassword')?.value;

  if (!email || !password) {
    alert('أدخل البريد الإلكتروني وكلمة المرور');
    return;
  }

  if (password.length < 6) {
    alert('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
    return;
  }

  const { data, error } = await sb.auth.signUp({
    email,
    password
  });

  if (error) {
    alert('تعذر إنشاء الحساب: ' + error.message);
    return;
  }

  if (data.session) {
    currentSession = data.session;
    await loadSavedConversations();
    go('home');
  } else {
    alert('تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده ثم سجّل الدخول.');
    go('login');
  }
}

/* تسجيل الدخول بواسطة Google */
async function loginWithGoogle() {
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin
    }
  });

  if (error) {
    alert('تعذر تسجيل الدخول عبر Google: ' + error.message);
  }
}

/* تسجيل الخروج */
async function logoutUser() {
  stopVoiceChat();

  const { error } = await sb.auth.signOut();

  if (error) {
    alert('تعذر تسجيل الخروج: ' + error.message);
    return;
  }

  currentSession = null;
  currentConversationId = null;
  savedConversations = [];
  messages = [];
  conversationHistory = [];
  selectedFiles = [];

  go('welcome');
}

document.getElementById('backBtn').onclick = () => go('home');

/* عرض الملفات المختارة */
function renderSelectedFiles() {
  if (!selectedFiles.length) return '';

  return `
    <div class="selected-files">
      ${selectedFiles.map((file, index) => `
        <div class="attachment-chip">
          <span>${file.type.startsWith('image/') ? '🖼️' : '📄'}</span>
          <span class="attachment-name">${escapeHtml(file.name)}</span>
          <button type="button"
            onclick="removeAttachment(${index})"
            aria-label="إزالة الملف">×</button>
        </div>
      `).join('')}
    </div>
  `;
}

/* إزالة ملف */
function removeAttachment(index) {
  selectedFiles.splice(index, 1);
  render();
}

/* عرض الصفحات */
function render() {
  nav.classList.toggle(
    'hide',
    ['welcome', 'login', 'register'].includes(page)
  );

  nav.querySelectorAll('button').forEach(b => {
    b.classList.toggle('active', b.dataset.page === page);
  });

  document.getElementById('backBtn').hidden =
    ['welcome', 'home', 'login'].includes(page);

  let html = '';

  /* صفحة الترحيب */
  if (page === 'welcome') {
    html = `
      <section class="hero page">
        <div class="logo">ك<span>✦</span></div>

        <h1>Kelma <em class="lime">Ai</em></h1>
        <h2>كلمتك تصنع كل شيء</h2>

        <p class="tagline">
          مساعدك الذكي للكتابة والترجمة والتفكير والإبداع.
          اطلب ما تريد من خلال محادثة واحدة.
        </p>

        <div class="chips">
          ${['كتابة', 'ترجمة', 'تحليل', 'تلخيص', 'أفكار', 'برمجة']
            .map(x => `<span class="chip">${x}</span>`).join('')}
        </div>

        <button class="btn" onclick="startNewChat()">
          ابدأ المحادثة مجاناً
        </button>

        <button class="btn secondary" style="margin-top:12px"
          onclick="go('register')">
          إنشاء حساب
        </button>

        <button class="btn secondary" style="margin-top:12px"
          onclick="go('login')">
          لدي حساب
        </button>
      </section>
    `;
  }

  /* تسجيل الدخول */
  if (page === 'login') {
    html = `
      <div class="page">
        <h1>مرحباً بعودتك</h1>

        <div class="panel">
          <button class="btn secondary" onclick="loginWithGoogle()">
            المتابعة مع Google
          </button>

          <p class="center" style="margin:18px">أو بالبريد الإلكتروني</p>

          <label>البريد الإلكتروني</label>
          <input class="field" id="authEmail" type="email"
            placeholder="name@email.com">

          <label>كلمة المرور</label>
          <input class="field" id="authPassword" type="password"
            placeholder="كلمة المرور">

          <button class="btn" onclick="loginWithEmail()">
            تسجيل الدخول
          </button>

          <p class="center" style="margin-top:15px">
            ليس لديك حساب؟
            <a class="lime" onclick="go('register')">أنشئ حساباً</a>
          </p>
        </div>
      </div>
    `;
  }

  /* إنشاء حساب */
  if (page === 'register') {
    html = `
      <div class="page">
        <h1>إنشاء حساب جديد</h1>

        <div class="panel">
          <label>البريد الإلكتروني</label>
          <input class="field" id="authEmail" type="email"
            placeholder="name@email.com">

          <label>كلمة المرور</label>
          <input class="field" id="authPassword" type="password"
            placeholder="6 أحرف على الأقل">

          <button class="btn" onclick="registerWithEmail()">
            إنشاء الحساب
          </button>

          <p class="center" style="margin-top:15px">
            لديك حساب؟
            <a class="lime" onclick="go('login')">تسجيل الدخول</a>
          </p>
        </div>
      </div>
    `;
  }

  /* الرئيسية */
  if (page === 'home') {
    html = `
      <div class="page home-page">
        <div class="row">
          <div>
            <h2>${currentSession ? 'أهلاً بك من جديد 👋' : 'أهلاً بك في Kelma AI 👋'}</h2>
            <p>ماذا يمكنني مساعدتك اليوم؟</p>
          </div>
          <span class="logo small">ك<span>✦</span></span>
        </div>

        <div class="panel center" style="margin-top:25px">
          <div class="logo" style="margin:auto">ك<span>✦</span></div>
          <h2>ابدأ من فكرة</h2>
          <p>اكتب سؤالك أو اطلب المساعدة في أي موضوع.</p>

          <button class="btn" onclick="startNewChat()">
            ＋ ابدأ محادثة جديدة
          </button>

          ${currentSession ? `
            <button class="btn secondary" style="margin-top:10px"
              onclick="go('history')">
              عرض محادثاتي السابقة
            </button>
          ` : `
            <p class="lime" style="margin-top:15px">
              الرسائل المجانية المتبقية:
              ${Math.max(0, GUEST_MESSAGE_LIMIT - guestMessages)}
              من ${GUEST_MESSAGE_LIMIT}
            </p>

            <button class="btn secondary" style="margin-top:10px"
              onclick="go('register')">
              إنشاء حساب مجاني
            </button>
          `}
        </div>

        <div class="section-head" style="margin-top:25px">
          <h2>يمكنك أن تطلب مني</h2>
        </div>

        <div class="panel">
          <p>✦ كتابة وتحرير النصوص</p>
          <p>✦ الترجمة إلى مختلف اللغات</p>
          <p>✦ تلخيص الملفات والمحتوى</p>
          <p>✦ شرح الأكواد ومساعدتك في البرمجة</p>
          <p>✦ تحليل الصور والأفكار</p>
        </div>
      </div>
    `;
  }

  /* المحادثة */
  if (page === 'chat') {
    html = `
      <div class="chat-page">

        <header class="chat-header">
          <div class="chat-brand">
            <span class="chat-brand-logo">ك<span>✦</span></span>
            <div>
              <strong>Kelma <em>AI</em></strong>
              <small>مساعدك الذكي</small>
            </div>
          </div>

          <div class="chat-actions">
            ${currentSession ? `
              <button class="chat-action" onclick="go('history')">
                المحادثات
              </button>
            ` : ''}

            <button class="chat-action new-chat-action"
              onclick="startNewChat()">
              ＋ جديد
            </button>
          </div>
        </header>

        ${messages.length === 0 ? `
          <section class="chat-welcome">
            <div class="welcome-symbol">ك<span>✦</span></div>

            <h1 class="welcome-main">
              أهلاً بك! 👋 أنا Kelma AI، كيف أستطيع مساعدتك اليوم؟
            </h1>

            <p class="welcome-sub">كيف يمكنني مساعدتك؟</p>
          </section>
        ` : ''}

        ${!currentSession ? `
          <div class="guest-counter">
            <span>الرسائل المجانية المتبقية</span>
            <strong>
              ${Math.max(0, GUEST_MESSAGE_LIMIT - guestMessages)}
              / ${GUEST_MESSAGE_LIMIT}
            </strong>
          </div>
        ` : ''}

        <div id="chat" class="chat-messages">
          ${messages.map(m => `
            <article class="chat-message ${m.role === 'user' ? 'user-message' : 'assistant-message'}">
              ${m.role === 'assistant' ? `
                <span class="assistant-mark">✦</span>
              ` : ''}

              <div class="message-content">${escapeHtml(m.text)}</div>
            </article>
          `).join('')}
        </div>

        ${renderSelectedFiles()}

        <div class="chat-composer">
          <button class="composer-add"
            onclick="pickFiles()"
            ${isSending ? 'disabled' : ''}
            aria-label="إضافة صورة أو ملف">
            ＋
          </button>

          <button class="composer-camera"
            onclick="openCamera()"
            ${isSending ? 'disabled' : ''}
            aria-label="التقاط صورة بالكاميرا"
            title="التقاط صورة">
            📷
          </button>

          <input id="prompt"
            value="${escapeHtml(draftPrompt)}"
            placeholder="اسأل Kelma AI أي شيء..."
            autocomplete="off"
            ${isSending ? 'disabled' : ''}
            oninput="draftPrompt=this.value"
            onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendPrompt()}">

          <button class="composer-mic"
            onclick="toggleVoiceInput()"
            ${isSending ? 'disabled' : ''}
            aria-label="تسجيل صوتي">🎙️</button>

          <button class="composer-voice"
            onclick="toggleVoiceChat()"
            ${isSending ? 'disabled' : ''}
            aria-label="محادثة صوتية">
            ${voiceMode ? '⏹️' : '🗣️'}
          </button>

          <button class="composer-send"
            onclick="sendPrompt()"
            ${isSending ? 'disabled' : ''}
            aria-label="إرسال الرسالة">
            ➤
          </button>
        </div>

        <p class="chat-disclaimer">
          قد يخطئ الذكاء الاصطناعي أحياناً، تحقق من المعلومات المهمة.
        </p>

      </div>
    `;
  }

  /* سجل المحادثات */
  if (page === 'history') {
    html = `
      <div class="page">
        <h1>محادثاتي</h1>
        <p>محادثاتك المحفوظة في حسابك</p>

        <button class="btn small" onclick="startNewChat()">
          ＋ محادثة جديدة
        </button>

        ${savedConversations.length
          ? savedConversations.map(c => `
            <div class="panel" style="margin-top:12px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
                <div style="flex:1;cursor:pointer"
                  onclick="openSavedConversation('${c.id}')">
                  <b>${escapeHtml(c.title)}</b>
                  <p class="muted" style="font-size:12px;margin-top:7px">
                    ${new Date(c.updated_at).toLocaleString('ar')}
                  </p>
                </div>

                <button class="btn ghost small"
                  onclick="deleteSavedConversation('${c.id}')">
                  حذف
                </button>
              </div>

              <button class="btn secondary small" style="margin-top:10px"
                onclick="openSavedConversation('${c.id}')">
                فتح المحادثة
              </button>
            </div>
          `).join('')
          : '<div class="empty">لا توجد محادثات محفوظة بعد. ابدأ محادثة جديدة وستُحفظ تلقائياً.</div>'}
      </div>
    `;
  }

  /* الحساب */
  if (page === 'account') {
    html = `
      <div class="page">
        <h1>حسابي</h1>

        <div class="center panel">
          <div class="logo" style="width:90px;height:90px;border-radius:50%;font-size:50px;margin:auto">ك</div>
          <h2>${escapeHtml(currentSession?.user?.email || 'حسابي')}</h2>
          <span class="chip lime">خطة مجانية تجريبية</span>
        </div>

        <div class="panel">
          <h3>استخدام Kelma AI</h3>
          <p>استمتع بالمحادثة الذكية ومساعدتك في إنجاز مهامك.</p>
        </div>

        <button class="btn" onclick="go('settings')">
          الإعدادات
        </button>

        <button class="btn secondary" style="margin-top:10px"
          onclick="go('share')">
          شارك Kelma AI
        </button>
      </div>
    `;
  }

  /* الإعدادات */
  if (page === 'settings') {
    const accountEmail =
      currentSession?.user?.email || 'زائر بدون تسجيل دخول';

    const accountName =
      currentSession?.user?.user_metadata?.full_name ||
      'مرحباً بك في Kelma Ai';

    html = `
      <div class="page">
        <h1>الإعدادات</h1>

        <div class="panel">
          <h2>${escapeHtml(accountName)}</h2>
          <p>${escapeHtml(accountEmail)}</p>

          ${[
            ['الحساب والاشتراك', '›'],
            ['اللغة واللهجة', 'العربية'],
            ['المظهر', 'داكن'],
            ['الإشعارات', '›'],
            ['الذاكرة', 'مفعّلة']
          ].map(x => `
            <div class="setting-row">
              <b>${x[0]}</b>
              <span class="muted">${x[1]}</span>
            </div>
          `).join('')}
        </div>

        <div class="panel">
          ${[
            ['الخصوصية والأمان', '›'],
            ['المساعدة والدعم', '›']
          ].map(x => `
            <div class="setting-row">
              <b>${x[0]}</b>
              <span class="muted">${x[1]}</span>
            </div>
          `).join('')}

          <div class="setting-row" onclick="go('developer')" style="cursor:pointer">
            <b>حول التطبيق</b>
            <span class="muted">Kelma Ai 1.0 ›</span>
          </div>
        </div>

        ${currentSession ? `
          <button class="btn secondary" onclick="logoutUser()">
            تسجيل الخروج
          </button>
        ` : ''}
      </div>
    `;
  }

  /* عن المطور */
  if (page === 'developer') {
    html = `
      <div class="page">
        <h1>عن المطور</h1>
        <p>هوية Kelma Ai ومعلومات المطور</p>

        <div class="panel" style="padding:8px;overflow:hidden">
          <img
            src="https://raw.githubusercontent.com/ahmadalnwaesh1996/Kelma-Ai/main/developer.png"
            alt="المطور"
            style="width:100%;height:auto;display:block;border-radius:18px">
        </div>

        <div class="panel center">
          <h2>أحمد النوايسة</h2>
          <p class="lime">المؤسس والمطور</p>
          <p>Kelma Ai — كلمتك تصنع كل شيء</p>
          <p class="muted">الإصدار 1.0</p>
          <p>تم التطوير بواسطة أحمد النوايسة</p>
          <p class="muted">© 2026 Kelma Ai. جميع الحقوق محفوظة.</p>
        </div>
      </div>
    `;
  }

  /* المشاركة */
  if (page === 'share') {
    html = `
      <div class="page">
        <h1>شارك نتيجتك</h1>
        <p>بطاقة جاهزة للنشر</p>

        <div class="share-card">
          <b>✦ ترجمة بـ Kelma</b>

          <strong id="sharePhrase">
            ${escapeHtml(sharePhrase)}
          </strong>

          <b>صُنع بـ Kelma Ai</b>
        </div>

        <div class="btnrow" style="margin-top:15px">
          <button class="btn" onclick="shareResult()">
            مشاركة
          </button>

          <button class="btn secondary" onclick="copyShareText()">
            نسخ النص
          </button>
        </div>

        <button class="btn ghost" style="margin-top:12px;width:100%"
          onclick="generateSharePhrase()"
          ${isGeneratingSharePhrase ? 'disabled' : ''}>
          ${isGeneratingSharePhrase ? 'جارٍ إنشاء عبارة جديدة...' : '✦ عبارة جديدة'}
        </button>
      </div>
    `;
  }

  view.innerHTML = html;

  if (page === 'chat') {
    const chatMessages = document.getElementById('chat');

    if (chatMessages) {
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    const promptInput = document.getElementById('prompt');

    if (promptInput && !isSending) {
      promptInput.value = draftPrompt;
    }
  }
}

/* توليد عبارة مشاركة */
async function generateSharePhrase() {
  if (isGeneratingSharePhrase) return;

  isGeneratingSharePhrase = true;

  if (page === 'share') render();

  const prompt = `
أنت الكاتب الإبداعي لتطبيق Kelma AI.
اكتب عبارة عربية قصيرة وجديدة تصلح لبطاقة مشاركة.
الشروط:
- عبارة واحدة فقط.
- باللغة العربية الفصحى.
- قصيرة وجميلة ومؤثرة.
- متنوعة في كل طلب.
- لا تذكر اسم أي شخص أو شركة.
- لا تكتب مقدمة أو شرحاً.
- لا تكرر العبارة التقليدية "كل رحلة تبدأ بكلمة".
أعد العبارة وحدها فقط.
`;

  try {
    const response = await fetch(`${API_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: prompt,
        history: []
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'تعذر توليد العبارة');
    }

    let phrase = String(data.answer || '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/^["'«»“”\s]+|["'«»“”\s]+$/g, '')
      .replace(/^(العبارة|الشعار)\s*[:：-]\s*/i, '')
      .trim();

    phrase = phrase.split('\n')[0].trim();

    if (!phrase || phrase.length > 180) {
      throw new Error('العبارة التي وصلت غير مناسبة');
    }

    sharePhrase = phrase;

  } catch (error) {
    console.error('Share phrase generation error:', error);

    const alternatives = fallbackSharePhrases.filter(
      phrase => phrase !== sharePhrase
    );

    sharePhrase = alternatives[
      Math.floor(Math.random() * alternatives.length)
    ] || 'كل فكرة عظيمة تبدأ بخطوة.';

  } finally {
    isGeneratingSharePhrase = false;

    if (page === 'share') render();
  }
}

/* نص بطاقة المشاركة */
function getShareText() {
  return `✦ ترجمة بـ Kelma\n${sharePhrase}\nصُنع بـ Kelma Ai`;
}

function copyShareText() {
  copyText(getShareText());
}

/* فتح منتقي الملفات */
function pickFiles() {
  if (isSending) return;

  if (!picker) {
    alert('تعذر العثور على أداة اختيار الملفات.');
    return;
  }

  picker.click();
}

/* فتح الكاميرا */
function openCamera() {
  if (isSending) return;
  cameraPicker.click();
}

/* التحقق من الملفات وإضافتها */
function addSelectedFiles(fileList) {
  const files = Array.from(fileList || []);

  for (const file of files) {
    if (selectedFiles.length >= MAX_FILES) {
      alert(`يمكنك إرفاق ${MAX_FILES} ملفات كحد أقصى.`);
      break;
    }

    const isImage = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ].includes(file.type);

    const isPDF =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');

    const isWord =
      file.name.toLowerCase().endsWith('.docx');

    const isText =
      file.type === 'text/plain' ||
      file.name.toLowerCase().endsWith('.txt');

    if (!isImage && !isPDF && !isWord && !isText) {
      alert(`نوع الملف غير مدعوم: ${file.name}`);
      continue;
    }

    if (isImage) {
      if (file.size > MAX_IMAGE_SIZE) {
        alert(`حجم الصورة كبير: ${file.name}. الحد الأقصى 2.5 ميغابايت.`);
        continue;
      }

      const totalImageSize = selectedFiles
        .filter(f => f.type.startsWith('image/'))
        .reduce((sum, f) => sum + f.size, 0);

      if (totalImageSize + file.size > MAX_TOTAL_IMAGE_SIZE) {
        alert('إجمالي حجم الصور يجب ألا يتجاوز 6 ميغابايت.');
        continue;
      }
    } else if (file.size > 10 * 1024 * 1024) {
      alert(`حجم الملف كبير: ${file.name}. الحد الأقصى 10 ميغابايت.`);
      continue;
    }

    selectedFiles.push(file);
  }

  render();
}

/* استقبال الملفات */
if (picker) {
  picker.addEventListener('change', () => {
    addSelectedFiles(picker.files);
    picker.value = '';
  });
}

/* استقبال الصور من الكاميرا */
cameraPicker.addEventListener('change', () => {
  addSelectedFiles(cameraPicker.files);
  cameraPicker.value = '';
});

/* تحويل الصورة إلى Base64 */
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1];

      if (!base64) {
        reject(new Error(`تعذرت قراءة الصورة: ${file.name}`));
        return;
      }

      resolve({
        mimeType: file.type,
        data: base64
      });
    };

    reader.onerror = () => reject(
      new Error(`حدث خطأ أثناء قراءة الصورة: ${file.name}`)
    );

    reader.readAsDataURL(file);
  });
}

/* استخراج النص من ملف */
async function extractDocumentText(file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/api/files/extract`, {
    method: 'POST',
    body: formData
  });

  let data;

  try {
    data = await response.json();
  } catch (e) {
    throw new Error('تعذر قراءة استجابة استخراج الملف.');
  }

  if (!response.ok) {
    throw new Error(data.error || `تعذر استخراج الملف: ${file.name}`);
  }

  if (!data.text) {
    throw new Error(`لم يتم العثور على نص قابل للاستخراج في ${file.name}`);
  }

  return `\n\n--- محتوى الملف: ${file.name} ---\n${data.text}`;
}

/* تجهيز المرفقات */
async function prepareAttachments(files) {
  const images = [];
  let attachmentsText = '';

  for (const file of files) {
    if (file.type.startsWith('image/')) {
      images.push(await fileToBase64(file));
    } else {
      attachmentsText += await extractDocumentText(file);
    }
  }

  return {
    images,
    attachmentsText
  };
}

/* إرسال المحادثة */
async function sendPrompt() {
  if (isSending) return;

  const el = document.getElementById('prompt');
  const typedText = (el?.value || draftPrompt).trim();
  const files = [...selectedFiles];

  if (!typedText && !files.length) return;

  if (!currentSession && guestMessages >= GUEST_MESSAGE_LIMIT) {
    alert('انتهت رسائلك المجانية. أنشئ حساباً مجانياً لمتابعة المحادثة.');
    go('register');
    return;
  }

  const attachmentNames = files.map(f => f.name);

  const v = typedText ||
    'يرجى تحليل الملفات والصور المرفقة والإجابة عنها.';

  const savedUserText = attachmentNames.length
    ? `${v}\n\n[المرفقات: ${attachmentNames.join('، ')}]`
    : v;

  isSending = true;

  messages.push({
    role: 'user',
    text: savedUserText
  });

  history.unshift(v);

  const assistantIndex = messages.length;

  messages.push({
    role: 'assistant',
    text: 'يفكر...'
  });

  selectedFiles = [];
  draftPrompt = '';

  render();

  try {
    const attachments = await prepareAttachments(files);

    const response = await fetch(`${API_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: v,
        history: conversationHistory.slice(-20),
        images: attachments.images,
        attachmentsText: attachments.attachmentsText
      })
    });

    let data;

    try {
      data = await response.json();
    } catch (e) {
      throw new Error('استجابة الخادم غير صالحة.');
    }

    if (!response.ok) {
      throw new Error(data.error || 'حدث خطأ أثناء إرسال الرسالة');
    }

    const answer = data.answer || 'لم يصل رد من المساعد';

    messages[assistantIndex].text = answer;

    conversationHistory.push(
      {
        role: 'user',
        text: v
      },
      {
        role: 'model',
        text: answer
      }
    );

    if (!currentSession) {
      guestMessages++;

      localStorage.setItem(
        'kelma_guest_messages',
        String(guestMessages)
      );
    } else {
      await saveConversation(savedUserText, answer);
    }

    isSending = false;
    render();

    if (voiceMode) {
      speakText(answer, true);
    }

  } catch (error) {
    console.error('Send message error:', error);

    messages[assistantIndex].text =
      'تعذر إكمال الطلب: ' + error.message;

    selectedFiles = files;

    isSending = false;
    render();

    if (voiceMode) {
      startVoiceRecognition(true);
    }
  }
}

/* التسجيل الصوتي لمرة واحدة */
function toggleVoiceInput() {
  if (isSending) return;

  if (speechRecognition) {
    recognitionManuallyStopped = true;

    try {
      speechRecognition.stop();
    } catch (e) {}

    speechRecognition = null;
    return;
  }

  startVoiceRecognition(false);
}

/* تشغيل التعرف على الكلام */
function startVoiceRecognition(isContinuous = voiceMode) {
  const Recognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!Recognition) {
    alert('التعرف على الكلام غير مدعوم في هذا المتصفح. جرّب Chrome.');
    voiceMode = false;
    return;
  }

  if (speechRecognition) {
    try {
      speechRecognition.stop();
    } catch (e) {}
  }

  recognitionManuallyStopped = false;

  const recognition = new Recognition();
  speechRecognition = recognition;

  recognition.lang = 'ar';
  recognition.continuous = Boolean(isContinuous);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = event => {
    let transcript = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (event.results[i].isFinal) {
        transcript += event.results[i][0].transcript;
      }
    }

    transcript = transcript.trim();

    if (!transcript) return;

    if (voiceMode) {
      draftPrompt = transcript;

      if (!isSending) {
        sendPrompt();
      }

      return;
    }

    const input = document.getElementById('prompt');

    if (input) {
      draftPrompt = transcript;
      input.value = transcript;
      input.focus();
    }
  };

  recognition.onerror = event => {
    console.error('Speech recognition error:', event.error);

    if (
      event.error === 'not-allowed' ||
      event.error === 'service-not-allowed'
    ) {
      voiceMode = false;
      recognitionManuallyStopped = true;
      alert('يرجى السماح باستخدام الميكروفون من إعدادات المتصفح.');
      render();
    }
  };

  recognition.onend = () => {
    if (speechRecognition === recognition) {
      speechRecognition = null;
    }

    if (
      voiceMode &&
      !isVoiceSpeaking &&
      !isSending &&
      !recognitionManuallyStopped &&
      page === 'chat'
    ) {
      setTimeout(() => {
        if (
          voiceMode &&
          !speechRecognition &&
          !isVoiceSpeaking &&
          !isSending
        ) {
          startVoiceRecognition(true);
        }
      }, 600);
    }
  };

  try {
    recognition.start();
  } catch (error) {
    console.error('Speech recognition start error:', error);
    speechRecognition = null;

    if (voiceMode) {
      voiceMode = false;
      render();
      alert('تعذر تشغيل المحادثة الصوتية.');
    }
  }
}

/* تشغيل وإيقاف المحادثة الصوتية */
function toggleVoiceChat() {
  if (voiceMode) {
    stopVoiceChat();
    render();
    return;
  }

  const Recognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!Recognition) {
    alert('التعرف على الكلام غير مدعوم في هذا المتصفح. جرّب Chrome.');
    return;
  }

  if (!('speechSynthesis' in window)) {
    alert('قراءة الردود صوتياً غير مدعومة في هذا المتصفح.');
    return;
  }

  voiceMode = true;
  recognitionManuallyStopped = false;

  render();
  startVoiceRecognition(true);
}

/* قراءة رد المساعد أثناء المحادثة الصوتية */
function speakText(text, continueVoice = false) {
  if (!('speechSynthesis' in window)) {
    alert('قراءة النص صوتياً غير مدعومة في هذا المتصفح.');
    return;
  }

  if (!text) return;

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(String(text));

  utterance.lang = 'ar';
  utterance.rate = 1;
  utterance.pitch = 1;

  isVoiceSpeaking = true;

  utterance.onend = () => {
    isVoiceSpeaking = false;

    if (
      continueVoice &&
      voiceMode &&
      page === 'chat' &&
      !isSending
    ) {
      startVoiceRecognition(true);
    }
  };

  utterance.onerror = () => {
    isVoiceSpeaking = false;

    if (continueVoice && voiceMode && page === 'chat') {
      startVoiceRecognition(true);
    }
  };

  window.speechSynthesis.speak(utterance);
}

/* نسخ النص */
function copyText(t) {
  if (!navigator.clipboard) {
    alert(t);
    return;
  }

  navigator.clipboard.writeText(t)
    .then(() => alert('تم النسخ'))
    .catch(() => alert(t));
}

/* مشاركة */
function shareResult() {
  const text = getShareText();

  if (navigator.share) {
    navigator.share({
      title: 'Kelma Ai',
      text
    }).catch(() => {});
  } else {
    copyText(text);
  }
}

/* حماية النصوص */
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}

/* تهيئة تسجيل الدخول */
async function initAuth() {
  try {
    const { data, error } = await sb.auth.getSession();

    if (error) {
      console.error(error);
    }

    currentSession = data?.session || null;

    if (
      currentSession &&
      ['welcome', 'login', 'register'].includes(page)
    ) {
      page = 'home';
    }

    if (currentSession) {
      await loadSavedConversations();
    }

    render();

    sb.auth.onAuthStateChange((event, session) => {
      currentSession = session || null;

      if (
        session &&
        ['welcome', 'login', 'register'].includes(page)
      ) {
        go('home');
      }

      if (event === 'SIGNED_OUT') {
        stopVoiceChat();

        messages = [];
        conversationHistory = [];
        currentConversationId = null;
        savedConversations = [];
        selectedFiles = [];

        go('welcome');
      }

      if (event === 'SIGNED_IN') {
        loadSavedConversations();
      }

      if (page === 'settings') {
        render();
      }
    });

  } catch (error) {
    console.error('Auth initialization error:', error);
    render();
  }
}

/* تشغيل التطبيق */
initAuth();
