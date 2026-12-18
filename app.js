
/* ==========================================
   KELMA AI — APP.JS
   النسخة المصححة والمنظمة
========================================== */

'use strict';

/* العناصر الأساسية */
const view = document.getElementById('view');
const nav = document.getElementById('bottomNav');
const picker = document.getElementById('filePicker');

/* إعدادات الخدمات */
const SUPABASE_URL = 'https://dpnodnnlxbjjxqmgjwuq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xn8oQXMTBv-KaYA61MlNYg_DfivBfrw';
const API_URL = 'https://kelma-ai-test.onrender.com';

/* الاتصال بقاعدة البيانات */
const sb = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

/* الحالة العامة */
let currentSession = null;
let page = 'home';
let messages = [];
let conversationHistory = [];
let savedConversations = [];
let currentConversationId = null;

let isSending = false;
let requestController = null;
let selectedFiles = [];
let sidebarOpen = false;
let conversationSearch = '';

let guestMessages = Number(
  localStorage.getItem('kelma_guest_messages') || 0
);

const GUEST_MESSAGE_LIMIT = 5;
const MAX_FILES = 5;

/* الكاميرا */
const cameraPicker = document.createElement('input');
cameraPicker.type = 'file';
cameraPicker.accept = 'image/jpeg,image/png,image/webp';
cameraPicker.setAttribute('capture', 'environment');
cameraPicker.hidden = true;
document.body.appendChild(cameraPicker);

/* ضبط الملفات */
if (picker) {
  picker.accept =
    'image/jpeg,image/png,image/webp,application/pdf,.docx,.txt';
  picker.multiple = true;
}

/* ==========================================
   أدوات عامة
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

function showNotice(message) {
  document.getElementById('kelma-notice')?.remove();

  const notice = document.createElement('div');
  notice.id = 'kelma-notice';
  notice.textContent = message;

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
  setTimeout(() => notice.remove(), 3000);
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
    document.execCommand('copy');
    showNotice('تم النسخ');
  } catch {
    showNotice('تعذر النسخ');
  }

  area.remove();
}

function stopVoiceChat() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/* ==========================================
   التنقل
========================================== */

function go(target) {
  const publicPages = [
    'home',
    'welcome',
    'login',
    'register',
    'settings',
    'developer',
    'chat',
    'share'
  ];

  if (!currentSession &&
      !publicPages.includes(target) &&
      target !== 'account') {
    showNotice('سجّل الدخول للوصول إلى هذه الصفحة.');
    target = 'login';
  }

  stopVoiceChat();
  sidebarOpen = false;
  page = target;

  render();

  if (target === 'history' && currentSession) {
    loadSavedConversations();
  }
}

function startNewChat() {
  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي أولاً.');
    return;
  }

  messages = [];
  conversationHistory = [];
  currentConversationId = null;
  selectedFiles = [];

  page = 'chat';
  sidebarOpen = false;
  render();
}

/* ==========================================
   تسجيل الدخول والحساب
========================================== */

async function initAuth() {
  if (!sb) {
    showNotice('تعذر تحميل خدمة تسجيل الدخول.');
    return;
  }

  try {
    const { data, error } = await sb.auth.getSession();

    if (error) throw error;

    currentSession = data.session || null;

    if (currentSession) {
      page = 'home';
      await loadSavedConversations();
    }

    sb.auth.onAuthStateChange(async (_event, session) => {
      currentSession = session || null;

      if (currentSession) {
        guestMessages = 0;
        localStorage.setItem('kelma_guest_messages', '0');

        if (page === 'login' || page === 'register') {
          page = 'home';
        }

        await loadSavedConversations();
      } else {
        savedConversations = [];
      }

      render();
    });

  } catch (error) {
    console.error(error);
    showNotice('تعذر التحقق من الحساب.');
  }

  render();
}

async function signInWithEmail() {
  const email = document.getElementById('loginEmail')?.value.trim();
  const password = document.getElementById('loginPassword')?.value;

  if (!email || !password) {
    showNotice('أدخل البريد الإلكتروني وكلمة المرور.');
    return;
  }

  try {
    const { data, error } = await sb.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    currentSession = data.session;
    page = 'home';

    await loadSavedConversations();
    render();

    showNotice('تم تسجيل الدخول بنجاح.');

  } catch (error) {
    showNotice('تعذر تسجيل الدخول: ' + error.message);
  }
}

async function signUpWithEmail() {
  const email = document.getElementById('registerEmail')?.value.trim();
  const password = document.getElementById('registerPassword')?.value;
  const confirmation =
    document.getElementById('registerConfirmPassword')?.value;

  if (!email || !password) {
    showNotice('أدخل البريد وكلمة المرور.');
    return;
  }

  if (password.length < 6) {
    showNotice('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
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
      page = 'home';
      await loadSavedConversations();
      render();
    } else {
      page = 'login';
      render();
      showNotice('تم إنشاء الحساب. تحقق من بريدك الإلكتروني.');
    }

  } catch (error) {
    showNotice('تعذر إنشاء الحساب: ' + error.message);
  }
}

async function signInWithGoogle() {
  try {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin
      }
    });

    if (error) throw error;
  } catch (error) {
    showNotice('تعذر تسجيل الدخول باستخدام Google: ' + error.message);
  }
}

async function signOut() {
  if (!sb) return;

  const { error } = await sb.auth.signOut();

  if (error) {
    showNotice('تعذر تسجيل الخروج: ' + error.message);
    return;
  }

  currentSession = null;
  savedConversations = [];
  messages = [];
  conversationHistory = [];
  currentConversationId = null;
  page = 'home';

  render();
  showNotice('تم تسجيل الخروج.');
}

/* ==========================================
   المحادثات المحفوظة
========================================== */

async function loadSavedConversations() {
  if (!currentSession) return;

  const { data, error } = await sb
    .from('conversations')
    .select('id,title,created_at,updated_at')
    .eq('user_id', currentSession.user.id)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error(error);
    showNotice('تعذر تحميل المحادثات.');
    return;
  }

  savedConversations = data || [];

  if (page === 'history' || page === 'chat') {
    render();
  }
}

async function saveConversation(userText, answer) {
  if (!currentSession) return;

  try {
    let conversationId = currentConversationId;

    if (!conversationId) {
      const title = String(userText || 'محادثة جديدة')
        .replace(/\s+/g, ' ')
        .slice(0, 55);

      const { data, error } = await sb
        .from('conversations')
        .insert({
          user_id: currentSession.user.id,
          title: title || 'محادثة جديدة'
        })
        .select('id')
        .single();

      if (error) throw error;

      conversationId = data.id;
      currentConversationId = data.id;
    }

    const { error: userError } = await sb
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: 'user',
        content: userText
      });

    if (userError) throw userError;

    const { error: assistantError } = await sb
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: 'assistant',
        content: answer
      });

    if (assistantError) throw assistantError;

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
    console.error('Save error:', error);
    showNotice('وصل الرد لكن تعذر حفظ المحادثة: ' + error.message);
  }
}

async function openSavedConversation(id) {
  if (!currentSession || isSending) return;

  const { data, error } = await sb
    .from('messages')
    .select('id,role,content,created_at')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true });

  if (error) {
    showNotice('تعذر فتح المحادثة: ' + error.message);
    return;
  }

  currentConversationId = id;

  messages = (data || []).map(item => ({
    id: item.id,
    role: item.role,
    content: item.content || ''
  }));

  conversationHistory = messages.map(item => ({
    role: item.role === 'assistant' ? 'model' : 'user',
    text: item.content
  }));

  page = 'chat';
  sidebarOpen = false;
  render();
}

async function deleteSavedConversation(id) {
  if (!currentSession) return;
  if (!confirm('هل تريد حذف هذه المحادثة نهائياً؟')) return;

  const { error } = await sb
    .from('conversations')
    .delete()
    .eq('id', id)
    .eq('user_id', currentSession.user.id);

  if (error) {
    showNotice('تعذر حذف المحادثة: ' + error.message);
    return;
  }

  if (currentConversationId === id) {
    currentConversationId = null;
    messages = [];
    conversationHistory = [];
  }

  await loadSavedConversations();
  showNotice('تم حذف المحادثة.');
}

async function renameConversation(id) {
  const conversation = savedConversations.find(item => item.id === id);
  if (!conversation) return;

  const value = prompt('اكتب الاسم الجديد:', conversation.title || '');
  if (value === null) return;

  const title = value.trim();

  if (!title) {
    showNotice('اكتب اسماً صحيحاً.');
    return;
  }

  const { error } = await sb
    .from('conversations')
    .update({
      title: title.slice(0, 80),
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .eq('user_id', currentSession.user.id);

  if (error) {
    showNotice('تعذرت إعادة التسمية: ' + error.message);
    return;
  }

  await loadSavedConversations();
  showNotice('تم تغيير اسم المحادثة.');
}

/* ==========================================
   الملفات والمرفقات
========================================== */

function getAttachmentIcon(file) {
  if (file.type?.startsWith('image/')) return '🖼️';
  if (file.name.toLowerCase().endsWith('.pdf')) return '📕';
  if (file.name.toLowerCase().endsWith('.docx')) return '📘';
  return '📄';
}

function addSelectedFiles(fileList) {
  for (const file of Array.from(fileList || [])) {
    if (selectedFiles.length >= MAX_FILES) {
      showNotice('يمكنك إرفاق 5 ملفات كحد أقصى.');
      break;
    }

    const allowed = /\.(jpg|jpeg|png|webp|pdf|docx|txt)$/i;

    if (!allowed.test(file.name)) {
      showNotice('نوع الملف غير مدعوم.');
      continue;
    }

    if (file.size > 15 * 1024 * 1024) {
      showNotice('حجم الملف أكبر من 15 MB.');
      continue;
    }

    const duplicate = selectedFiles.some(item =>
      item.name === file.name && item.size === file.size
    );

    if (!duplicate) selectedFiles.push(file);
  }

  render();
}

function removeSelectedFile(index) {
  selectedFiles.splice(index, 1);
  render();
}

function renderSelectedAttachments() {
  if (!selectedFiles.length) return '';

  return `
    <div class="selected-attachments">
      ${selectedFiles.map((file, index) => `
        <div class="selected-attachment">
          <span>${getAttachmentIcon(file)}</span>
          <div class="attachment-info">
            <span class="attachment-name">${escapeHtml(file.name)}</span>
            <small>${(file.size / 1024).toFixed(0)} KB</small>
          </div>
          <button type="button"
            class="attachment-remove"
            onclick="removeSelectedFile(${index})">×</button>
        </div>
      `).join('')}
    </div>
  `;
}

function openFilePicker() {
  picker?.click();
}

function openCamera() {
  cameraPicker.click();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.split(',')[1] || '');
    };

    reader.onerror = () => reject(new Error('تعذرت قراءة الملف.'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageAttachments(files) {
  const result = [];

  for (const file of files.filter(item => item.type.startsWith('image/'))) {
    result.push({
      name: file.name,
      mimeType: file.type,
      data: await fileToBase64(file)
    });
  }

  return result;
}

async function extractDocumentText(files) {
  const documents = files.filter(file => !file.type.startsWith('image/'));

  if (!documents.length) return '';

  const formData = new FormData();

  documents.forEach(file => {
    formData.append('files', file);
  });

  const response = await fetch(`${API_URL}/api/files/extract`, {
    method: 'POST',
    body: formData
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || 'تعذر قراءة الملفات.');
  }

  if (typeof result.text === 'string') return result.text;

  if (Array.isArray(result.files)) {
    return result.files.map(file =>
      `\n\n--- ${file.name || 'ملف'} ---\n${file.text || ''}`
    ).join('');
  }

  return '';
}

/* ==========================================
   تنسيق الرسائل
========================================== */

function renderMarkdown(content) {
  let text = escapeHtml(content || '');

  text = text.replace(/```([\w-]*)\n?([\s\S]*?)```/g,
    (_, language, code) => `
      <div class="code-block">
        <div class="code-header">
          <span>${escapeHtml(language || 'code')}</span>
          <button onclick="copyText(decodeURIComponent('${encodeURIComponent(code)}'))">
            نسخ الكود
          </button>
        </div>
        <pre><code>${code}</code></pre>
      </div>
    `
  );

  text = text.replace(/`([^`]+)`/g,
    '<code class="inline-code">$1</code>');

  text = text.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  text = text.replace(/^## (.+)$/gm, '<h2>$1</h2>');
  text = text.replace(/^# (.+)$/gm, '<h1>$1</h1>');
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
  text = text.replace(/~~(.+?)~~/g, '<del>$1</del>');

  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  text = text.replace(/\n/g, '<br>');

  return text;
}

function renderMessages() {
  if (!messages.length && !isSending) {
    return `
      <div class="chat-empty-state">
        <div class="chat-empty-icon">✦</div>
        <h2>أهلاً بك! 👋</h2>
        <p>أنا Kelma AI، كيف أستطيع مساعدتك اليوم؟</p>
      </div>
    `;
  }

  return `
    <div class="messages-list" id="messagesList">
      ${messages.map((message, index) => `
        <article class="message-row ${message.role === 'user' ? 'user-row' : 'assistant-row'}">
          ${message.role === 'assistant'
            ? '<div class="assistant-mark">✦</div>'
            : ''}

          <div class="message-content-wrap">
            <div class="message-content">
              ${renderMarkdown(message.content)}
            </div>

            <div class="message-actions">
              <button onclick="copyText(decodeURIComponent('${encodeURIComponent(message.content || '')}'))">
                نسخ
              </button>

              ${message.role === 'assistant'
                ? `<button onclick="shareMessage(${index})">مشاركة</button>`
                : ''}
            </div>
          </div>
        </article>
      `).join('')}

      ${isSending ? `
        <div class="generation-status">
          <span>✦</span>
          <span>Kelma AI يكتب الآن...</span>
          <button onclick="stopGeneration()">إيقاف</button>
        </div>
      ` : ''}
    </div>
  `;
}

/* ==========================================
   إرسال الرسائل
========================================== */

async function sendPrompt(customPrompt) {
  if (isSending) return;

  const input = document.getElementById('messageInput');

  const promptText = typeof customPrompt === 'string'
    ? customPrompt.trim()
    : (input?.value || '').trim();

  const files = [...selectedFiles];

  if (!promptText && !files.length) {
    showNotice('اكتب رسالة أو أرفق ملفاً أولاً.');
    return;
  }

  if (!currentSession && guestMessages >= GUEST_MESSAGE_LIMIT) {
    showNotice('وصلت إلى حد رسائل الزائر. سجّل الدخول للمتابعة.');
    go('login');
    return;
  }

  const messageText = promptText ||
    'يرجى مراجعة الملفات المرفقة والإجابة عنها.';

  const previousHistory = [...conversationHistory];

  messages.push({
    role: 'user',
    content: messageText,
    attachments: files.map(file => ({
      name: file.name,
      icon: getAttachmentIcon(file)
    }))
  });

  selectedFiles = [];
  isSending = true;

  render();

  try {
    requestController = new AbortController();

    const images = await prepareImageAttachments(files);
    const attachmentsText = await extractDocumentText(files);

    const response = await fetch(`${API_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      signal: requestController.signal,
      body: JSON.stringify({
        message: messageText,
        history: previousHistory,
        images,
        attachmentsText
      })
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.error || `خطأ في الخادم (${response.status})`);
    }

    const answer = result.answer || result.response || result.message;

    if (!answer) {
      throw new Error('لم يصل رد من المساعد.');
    }

    messages.push({
      role: 'assistant',
      content: answer
    });

    conversationHistory.push(
      { role: 'user', text: messageText },
      { role: 'model', text: answer }
    );

    if (currentSession) {
      await saveConversation(messageText, answer);
    } else {
      guestMessages++;
      localStorage.setItem(
        'kelma_guest_messages',
        String(guestMessages)
      );
    }

  } catch (error) {
    if (error.name === 'AbortError') {
      showNotice('تم إيقاف الطلب.');
    } else {
      console.error(error);

      messages.push({
        role: 'assistant',
        content: 'عذراً، حدث خطأ أثناء معالجة طلبك.\n\n' +
          error.message
      });

      showNotice(error.message || 'تعذر الاتصال بالمساعد.');
    }
  } finally {
    isSending = false;
    requestController = null;
    render();
  }
}

function stopGeneration() {
  requestController?.abort();
  requestController = null;
  isSending = false;
  render();
  showNotice('تم إيقاف التوليد.');
}

function handleComposerKeydown(event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendPrompt();
  }
}

/* ==========================================
   المشاركة والصوت
========================================== */

async function shareMessage(index) {
  const message = messages[index];
  if (!message?.content) return;

  try {
    if (navigator.share) {
      await navigator.share({
        title: 'Kelma AI',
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

function startVoiceInput() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    showNotice('الإملاء الصوتي غير مدعوم في هذا المتصفح.');
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'ar';
  recognition.interimResults = false;

  recognition.onresult = event => {
    const input = document.getElementById('messageInput');

    if (input) {
      input.value = (
        input.value + ' ' +
        event.results[0][0].transcript
      ).trim();
      input.focus();
    }
  };

  recognition.onerror = () => {
    showNotice('تعذر استخدام الميكروفون.');
  };

  recognition.start();
}

/* ==========================================
   القائمة الجانبية
========================================== */

function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  render();
}

function closeSidebar() {
  sidebarOpen = false;
  render();
}

function setConversationSearch(value) {
  conversationSearch = value || '';
  render();
}

function getFilteredConversations() {
  const query = conversationSearch.trim().toLowerCase();

  return savedConversations.filter(item =>
    String(item.title || '').toLowerCase().includes(query)
  );
}

function renderSidebar() {
  const conversations = getFilteredConversations();

  return `
    <div class="sidebar-backdrop ${sidebarOpen ? 'show' : ''}"
      onclick="closeSidebar()"></div>

    <aside class="sidebar ${sidebarOpen ? 'open' : ''}">
      <div class="sidebar-header">
        <div class="sidebar-brand">
          <span class="brand-symbol">✦</span>
          <span>Kelma AI</span>
        </div>

        <button class="sidebar-close"
          onclick="closeSidebar()">×</button>
      </div>

      <button class="sidebar-new-chat"
        onclick="startNewChat()">
        ＋ محادثة جديدة
      </button>

      <div class="sidebar-search">
        <input id="conversationSearch"
          type="search"
          placeholder="ابحث في محادثاتك..."
          value="${escapeHtml(conversationSearch)}"
          oninput="setConversationSearch(this.value)">
      </div>

      <div class="sidebar-section-title">محادثاتك السابقة</div>

      <div class="sidebar-conversations">
        ${conversations.length
          ? conversations.map(item => `
            <div class="sidebar-item">
              <button class="sidebar-item-open"
                onclick="openSavedConversation('${escapeHtml(item.id)}')">
                <span>▤</span>
                <span class="sidebar-item-title">
                  ${escapeHtml(item.title || 'محادثة جديدة')}
                </span>
              </button>

              <div class="sidebar-item-menu">
                <button onclick="renameConversation('${escapeHtml(item.id)}')">✎</button>
                <button onclick="deleteSavedConversation('${escapeHtml(item.id)}')">×</button>
              </div>
            </div>
          `).join('')
          : '<div class="sidebar-empty">لا توجد محادثات محفوظة.</div>'}
      </div>

      <div class="sidebar-footer">
        <button class="sidebar-footer-button"
          onclick="go('account')">◉ حسابي</button>

        <button class="sidebar-footer-button"
          onclick="go('settings')">⚙ الإعدادات</button>
      </div>
    </aside>
  `;
}

/* ==========================================
   رأس الصفحات
========================================== */

function renderTopbar() {
  return `
    <header class="topbar">
      <div class="topbar-right">
        <button class="menu-toggle"
          onclick="toggleSidebar()">☰</button>

        <button class="topbar-logo"
          onclick="go('home')">
          <span>✦</span>
          <span>Kelma AI</span>
        </button>
      </div>

      <div class="topbar-left">
        ${currentSession
          ? `<button class="topbar-account" onclick="go('account')">حسابي</button>`
          : `<button class="topbar-login" onclick="go('login')">تسجيل الدخول</button>`}
      </div>
    </header>
  `;
}

/* ==========================================
   الصفحات
========================================== */

function renderHomePage() {
  return `
    <main class="home-page">
      <div class="home-content">
        <div class="home-logo">✦</div>

        <h1>مرحباً بك في <span>Kelma AI</span></h1>

        <p>مساعدك الذكي للإجابة عن أسئلتك ومساعدتك في إنجاز أعمالك.</p>

        <button class="primary-button"
          onclick="startNewChat()">
          ابدأ محادثة جديدة ←
        </button>

        <div class="home-secondary-actions">
          <button onclick="go('history')">محادثاتي السابقة</button>
          ${!currentSession
            ? `<button onclick="go('login')">تسجيل الدخول</button>`
            : ''}
        </div>
      </div>
    </main>
  `;
}

function renderLoginPage() {
  return `
    <main class="auth-page">
      <div class="auth-card">
        <div class="auth-logo">✦</div>
        <h1>مرحباً بعودتك</h1>
        <p>سجّل الدخول لمتابعة محادثاتك.</p>

        <button class="google-login-button"
          onclick="signInWithGoogle()">
          <span>G</span> المتابعة باستخدام Google
        </button>

        <div class="auth-divider">
          <span>أو باستخدام البريد الإلكتروني</span>
        </div>

        <label for="loginEmail">البريد الإلكتروني</label>
        <input id="loginEmail" type="email"
          placeholder="name@example.com">

        <label for="loginPassword">كلمة المرور</label>
        <input id="loginPassword" type="password"
          placeholder="كلمة المرور">

        <button id="loginSubmit"
          class="primary-button auth-submit"
          onclick="signInWithEmail()">
          تسجيل الدخول
        </button>

        <p class="auth-switch">
          ليس لديك حساب؟
          <button onclick="go('register')">إنشاء حساب</button>
        </p>
      </div>
    </main>
  `;
}

function renderRegisterPage() {
  return `
    <main class="auth-page">
      <div class="auth-card">
        <div class="auth-logo">✦</div>
        <h1>أنشئ حسابك</h1>
        <p>ابدأ استخدام Kelma AI واحفظ محادثاتك.</p>

        <button class="google-login-button"
          onclick="signInWithGoogle()">
          <span>G</span> المتابعة باستخدام Google
        </button>

        <div class="auth-divider">
          <span>أو باستخدام البريد الإلكتروني</span>
        </div>

        <label for="registerEmail">البريد الإلكتروني</label>
        <input id="registerEmail" type="email"
          placeholder="name@example.com">

        <label for="registerPassword">كلمة المرور</label>
        <input id="registerPassword" type="password"
          placeholder="6 أحرف على الأقل">

        <label for="registerConfirmPassword">تأكيد كلمة المرور</label>
        <input id="registerConfirmPassword" type="password"
          placeholder="أعد كتابة كلمة المرور">

        <button class="primary-button auth-submit"
          onclick="signUpWithEmail()">
          إنشاء الحساب
        </button>

        <p class="auth-switch">
          لديك حساب بالفعل؟
          <button onclick="go('login')">تسجيل الدخول</button>
        </p>
      </div>
    </main>
  `;
}

function renderChatPage() {
  const title = savedConversations.find(
    item => item.id === currentConversationId
  )?.title || 'محادثة جديدة';

  return `
    <main class="chat-page">
      <div class="chat-header">
        <div>
          <h2>${escapeHtml(title)}</h2>
          <span>Kelma AI</span>
        </div>

        <button class="new-chat-button"
          onclick="startNewChat()">＋ محادثة جديدة</button>
      </div>

      <section class="chat-messages" id="chatMessages">
        ${renderMessages()}
      </section>

      <section class="chat-composer">
        ${renderSelectedAttachments()}

        <div class="composer-box">
          <textarea id="messageInput"
            placeholder="اكتب رسالتك هنا..."
            rows="1"
            onkeydown="handleComposerKeydown(event)"></textarea>

          <div class="composer-actions">
            <div class="composer-tools">
              <button onclick="openFilePicker()" title="إرفاق ملف">＋</button>
              <button onclick="openCamera()" title="التقاط صورة">📷</button>
              <button onclick="startVoiceInput()" title="الإملاء الصوتي">🎙</button>
            </div>

            <button class="send-button"
              onclick="sendPrompt()"
              ${isSending ? 'disabled' : ''}>
              إرسال ↑
            </button>
          </div>
        </div>
      </section>
    </main>
  `;
}

function renderHistoryPage() {
  const conversations = getFilteredConversations();

  return `
    <main class="standard-page">
      <div class="page-heading">
        <h1>محادثاتي</h1>
        <p>استعرض محادثاتك السابقة وتابع من حيث توقفت.</p>
      </div>

      <div class="history-search">
        <input type="search"
          placeholder="ابحث عن محادثة..."
          value="${escapeHtml(conversationSearch)}"
          oninput="setConversationSearch(this.value)">
      </div>

      <div class="history-list">
        ${conversations.length
          ? conversations.map(item => `
            <div class="history-card">
              <button class="history-card-main"
                onclick="openSavedConversation('${escapeHtml(item.id)}')">
                <span class="history-icon">▤</span>
                <span>
                  <strong>${escapeHtml(item.title || 'محادثة جديدة')}</strong>
                  <small>${item.updated_at
                    ? new Date(item.updated_at).toLocaleString('ar')
                    : ''}</small>
                </span>
              </button>

              <div class="history-card-actions">
                <button onclick="renameConversation('${escapeHtml(item.id)}')">إعادة تسمية</button>
                <button onclick="deleteSavedConversation('${escapeHtml(item.id)}')">حذف</button>
              </div>
            </div>
          `).join('')
          : '<p class="empty-state">لا توجد محادثات لعرضها.</p>'}
      </div>
    </main>
  `;
}

function renderAccountPage() {
  return `
    <main class="standard-page">
      <div class="page-heading">
        <h1>حسابي</h1>
        <p>إدارة حسابك في Kelma AI.</p>
      </div>

      <div class="settings-card">
        <div class="account-avatar">👤</div>
        <div class="account-info">
          <strong>${escapeHtml(currentSession?.user?.email || 'زائر')}</strong>
          <small>${currentSession ? 'حساب مسجل' : 'تستخدم التطبيق كزائر'}</small>
        </div>

        ${currentSession
          ? `<button class="danger-button" onclick="signOut()">تسجيل الخروج</button>`
          : `<button class="primary-button" onclick="go('login')">تسجيل الدخول</button>`}
      </div>
    </main>
  `;
}

function renderSettingsPage() {
  return `
    <main class="standard-page">
      <div class="page-heading">
        <h1>الإعدادات</h1>
        <p>إعدادات التطبيق وتجربة الاستخدام.</p>
      </div>

      <div class="settings-card">
        <div>
          <strong>Kelma AI</strong>
          <p>مساعدك الذكي العربي.</p>
        </div>
        <span class="settings-version">الإصدار الحالي</span>
      </div>

      <div class="settings-card">
        <div>
          <strong>الخصوصية</strong>
          <p>تُحفظ المحادثات المرتبطة بحسابك في قاعدة البيانات.</p>
        </div>
      </div>
    </main>
  `;
}

function renderDeveloperPage() {
  return `
    <main class="standard-page">
      <div class="page-heading">
        <h1>عن المطور</h1>
        <p>معلومات عن مشروع Kelma AI.</p>
      </div>

      <div class="settings-card">
        <div>
          <strong>Kelma AI</strong>
          <p>مشروع مساعد ذكي يهدف إلى تقديم تجربة عربية سهلة وعملية.</p>
        </div>
      </div>
    </main>
  `;
}

/* ==========================================
   عرض التطبيق
========================================== */

function render() {
  if (!view) return;

  let content = '';

  switch (page) {
    case 'login':
      content = renderLoginPage();
      break;

    case 'register':
      content = renderRegisterPage();
      break;

    case 'chat':
      content = renderChatPage();
      break;

    case 'history':
      content = renderHistoryPage();
      break;

    case 'account':
      content = renderAccountPage();
      break;

    case 'settings':
      content = renderSettingsPage();
      break;

    case 'developer':
      content = renderDeveloperPage();
      break;

    default:
      content = renderHomePage();
  }

  view.innerHTML = `
    ${renderTopbar()}
    ${content}
    ${renderSidebar()}
  `;

  if (nav) {
    nav.style.display =
      ['login', 'register'].includes(page) ? 'none' : '';
  }

  if (page === 'chat') {
    requestAnimationFrame(() => {
      const area = document.getElementById('chatMessages');
      if (area) area.scrollTop = area.scrollHeight;
    });
  }
}

/* ==========================================
   ربط الأحداث
========================================== */

if (picker) {
  picker.addEventListener('change', event => {
    addSelectedFiles(event.target.files);
    picker.value = '';
  });
}

cameraPicker.addEventListener('change', event => {
  addSelectedFiles(event.target.files);
  cameraPicker.value = '';
});

if (nav) {
  nav.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (button?.dataset.page) {
      go(button.dataset.page);
    }
  });
}

/* ==========================================
   تشغيل التطبيق
========================================== */

async function initApp() {
  render();

  if (sb) {
    await initAuth();
  } else {
    showNotice('تعذر الاتصال بخدمة الحسابات.');
  }
}

initApp();

/* نهاية ملف KELMA AI */
