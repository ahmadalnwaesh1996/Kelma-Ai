/* ==========================================
   KELMA AI — APP.JS
   الجزء 1: الإعدادات والحالة والمحادثات
========================================== */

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

/* إعدادات Supabase والخادم */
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

/* الحالة العامة */
let currentSession = null;

const GUEST_MESSAGE_LIMIT = 5;
let guestMessages = Number(
  localStorage.getItem('kelma_guest_messages') || 0
);

let page = 'welcome';
let messages = [];
let history = [];
let conversationHistory = [];
let isSending = false;

let currentConversationId = null;
let savedConversations = [];

let sharePhrase = 'كل رحلة تبدأ بكلمة.';
let isGeneratingSharePhrase = false;

let selectedFiles = [];
let draftPrompt = '';
let requestController = null;
let editingMessageIndex = null;
let isRegenerating = false;
let lastSubmittedPrompt = '';

/* البحث والقائمة الجانبية */
let sidebarOpen = false;
let conversationSearch = '';
let renamingConversationId = null;

const MAX_FILES = 5;
const MAX_IMAGE_SIZE = 2.5 * 1024 * 1024;
const MAX_TOTAL_IMAGE_SIZE = 6 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;

if (picker) {
  picker.accept =
    'image/jpeg,image/png,image/webp,application/pdf,.docx,.txt';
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

/* حماية النصوص */
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}

/* إشعار التطبيق */
function showNotice(message) {
  const old = document.getElementById('kelma-notice');
  if (old) old.remove();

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
    color:#fff;
    padding:11px 18px;
    border:1px solid #3b4960;
    border-radius:12px;
    font-size:13px;
    box-shadow:0 5px 25px #0005;
    max-width:90%;
    text-align:center;
  `;

  document.body.appendChild(notice);
  setTimeout(() => notice.remove(), 2500);
}

/* نسخ النص */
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
  } catch (error) {
    alert('تعذر النسخ تلقائياً.');
  }

  area.remove();
}

/* تنظيف الملفات المختارة */
function clearSelectedFiles() {
  selectedFiles.forEach(file => {
    if (file.previewUrl) {
      try {
        URL.revokeObjectURL(file.previewUrl);
      } catch (error) {}
    }
  });

  selectedFiles = [];
}

/* إيقاف المحادثة الصوتية */
function stopVoiceChat() {
  voiceMode = false;
  recognitionManuallyStopped = true;

  if (speechRecognition) {
    try {
      speechRecognition.stop();
    } catch (error) {}

    speechRecognition = null;
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  isVoiceSpeaking = false;
}

/* التنقل */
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
    closeSidebar();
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

/* محادثة جديدة */
function startNewChat() {
  if (isSending) {
    showNotice('أوقف الرد الحالي أولاً لبدء محادثة جديدة.');
    return;
  }

  stopVoiceChat();
  clearSelectedFiles();

  messages = [];
  history = [];
  conversationHistory = [];
  currentConversationId = null;

  draftPrompt = '';
  editingMessageIndex = null;
  isRegenerating = false;
  lastSubmittedPrompt = '';

  sidebarOpen = false;
  page = 'chat';

  render();
}

/* تحميل المحادثات من Supabase */
async function loadSavedConversations() {
  if (!currentSession) return;

  const { data, error } = await sb
    .from('conversations')
    .select('id,title,created_at,updated_at')
    .eq('user_id', currentSession.user.id)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('Conversation loading error:', error);
    showNotice('تعذر تحميل المحادثات.');
    return;
  }

  savedConversations = data || [];

  if (page === 'history' || page === 'chat') {
    render();
  }
}

/* استخراج المرفقات من الرسائل المحفوظة */
function extractSavedAttachments(text) {
  const source = String(text || '');

  const match = source.match(
    /\n\n\[المرفقات:\s*(.*?)\]\s*$/s
  );

  if (!match) {
    return {
      text: source,
      attachments: []
    };
  }

  const names = match[1]
    .split(/[،,]/)
    .map(name => name.trim())
    .filter(Boolean);

  const attachments = names.map(name => {
    const lower = name.toLowerCase();
    let type = 'application/octet-stream';

    if (/\.(jpg|jpeg|png|webp|gif)$/i.test(lower)) {
      type = 'image/unknown';
    } else if (lower.endsWith('.pdf')) {
      type = 'application/pdf';
    } else if (lower.endsWith('.docx')) {
      type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    } else if (lower.endsWith('.txt')) {
      type = 'text/plain';
    }

    return {
      name,
      type,
      size: 0,
      previewUrl: null,
      oldAttachment: true
    };
  });

  return {
    text: source.slice(0, match.index).trim(),
    attachments
  };
}

/* فتح محادثة محفوظة */
async function openSavedConversation(id) {
  if (!currentSession || isSending) return;

  stopVoiceChat();
  clearSelectedFiles();

  const conversation = savedConversations.find(
    item => item.id === id
  );

  if (!conversation) {
    showNotice('لم يتم العثور على المحادثة.');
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

  messages = (data || []).map(message => {
    const parsed = message.role === 'user'
      ? extractSavedAttachments(message.content)
      : {
          text: message.content,
          attachments: []
        };

    return {
      id: message.id,
      role: message.role,
      text: parsed.text,
      attachments: parsed.attachments
    };
  });

  conversationHistory = messages.map(message => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    text: message.text
  }));

  draftPrompt = '';
  editingMessageIndex = null;
  isRegenerating = false;
  sidebarOpen = false;

  page = 'chat';
  render();
}

/* حذف محادثة */
async function deleteSavedConversation(id) {
  if (!currentSession) return;

  if (!confirm('هل تريد حذف هذه المحادثة نهائياً؟')) {
    return;
  }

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
    draftPrompt = '';
  }

  showNotice('تم حذف المحادثة');
  await loadSavedConversations();
}

/* إعادة تسمية محادثة */
async function renameConversation(id) {
  if (!currentSession) return;

  const conversation = savedConversations.find(
    item => item.id === id
  );

  if (!conversation) return;

  const newTitle = prompt(
    'اكتب الاسم الجديد للمحادثة:',
    conversation.title || ''
  );

  if (newTitle === null) return;

  const title = newTitle.trim();

  if (!title) {
    alert('اسم المحادثة لا يمكن أن يكون فارغاً.');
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
    alert('تعذرت إعادة تسمية المحادثة: ' + error.message);
    return;
  }

  showNotice('تم تحديث اسم المحادثة');
  await loadSavedConversations();
}

/* حفظ المحادثة والرسائل */
async function saveConversation(v, answer, options = {}) {
  if (!currentSession) return null;

  try {
    let conversationId = currentConversationId;

    if (!conversationId) {
      const title = String(v || 'محادثة جديدة')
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
      currentConversationId = conversationId;
    }

    let userMessageId = null;

    if (!options.skipUser) {
      const { data, error } = await sb
        .from('messages')
        .insert({
          conversation_id: conversationId,
          role: 'user',
          content: v
        })
        .select('id')
        .single();

      if (error) throw error;

      userMessageId = data.id;
    }

    const { data: assistantData, error: assistantError } =
      await sb
        .from('messages')
        .insert({
          conversation_id: conversationId,
          role: 'assistant',
          content: answer
        })
        .select('id')
        .single();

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

    return {
      userMessageId,
      assistantMessageId: assistantData.id
    };

  } catch (error) {
    console.error('Conversation saving error:', error);

    showNotice(
      'وصل الرد، لكن تعذر حفظ المحادثة: ' + error.message
    );

    return null;
  }
}
/* ==========================================
   PART 2 — AUTH, ATTACHMENTS & MESSAGE RENDER
========================================== */

/* المصادقة */
async function initAuth() {
  if (!sb) {
    showNotice('تعذر الاتصال بخدمة تسجيل الدخول.');
    render();
    return;
  }

  try {
    const { data: { session }, error } = await sb.auth.getSession();
    if (error) throw error;

    currentSession = session || null;

    sb.auth.onAuthStateChange(async (_event, session) => {
      currentSession = session || null;

      if (currentSession) {
        guestMessageCount = 0;
        await loadSavedConversations();
        if (page === 'login' || page === 'register') page = 'home';
      } else {
        savedConversations = [];
      }

      render();
    });

    if (currentSession) {
      await loadSavedConversations();
      page = 'home';
    }

    render();
  } catch (error) {
    console.error('Auth initialization error:', error);
    render();
  }
}

async function signInWithGoogle() {
  if (!sb) return showNotice('خدمة تسجيل الدخول غير متاحة حالياً.');

  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin
    }
  });

  if (error) showNotice('تعذر تسجيل الدخول باستخدام Google: ' + error.message);
}

async function signInWithEmail() {
  const email = document.getElementById('loginEmail')?.value?.trim();
  const password = document.getElementById('loginPassword')?.value;

  if (!email || !password) {
    showNotice('أدخل البريد الإلكتروني وكلمة المرور.');
    return;
  }

  const button = document.getElementById('loginSubmit');
  if (button) button.disabled = true;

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
  } catch (error) {
    showNotice('تعذر تسجيل الدخول: ' + error.message);
  } finally {
    if (button) button.disabled = false;
  }
}

async function signUpWithEmail() {
  const email = document.getElementById('registerEmail')?.value?.trim();
  const password = document.getElementById('registerPassword')?.value;
  const confirmPassword = document.getElementById('registerConfirmPassword')?.value;

  if (!email || !password) {
    showNotice('أدخل البريد الإلكتروني وكلمة المرور.');
    return;
  }

  if (password.length < 6) {
    showNotice('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
    return;
  }

  if (confirmPassword && password !== confirmPassword) {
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
      showNotice('تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيد التسجيل.');
      page = 'login';
      render();
    }
  } catch (error) {
    showNotice('تعذر إنشاء الحساب: ' + error.message);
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
}

/* الملفات والمرفقات */
function getAttachmentIcon(file) {
  const type = file?.type || '';
  const name = file?.name || '';

  if (type.startsWith('image/')) return '🖼️';
  if (type.includes('pdf') || name.toLowerCase().endsWith('.pdf')) return '📕';
  if (type.includes('word') || /\.(doc|docx)$/i.test(name)) return '📘';
  if (type.includes('text') || /\.txt$/i.test(name)) return '📄';

  return '📎';
}

function isImageFile(file) {
  return !!file && file.type?.startsWith('image/');
}

function formatFileSize(bytes) {
  if (!bytes) return '0 KB';

  if (bytes < 1024 * 1024) {
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function validateSelectedFile(file) {
  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];

  const allowedExtensions = /\.(jpe?g|png|webp|pdf|txt|doc|docx)$/i;

  if (!allowedTypes.includes(file.type) && !allowedExtensions.test(file.name)) {
    showNotice('نوع الملف غير مدعوم. يمكنك رفع الصور وPDF وWord وTXT.');
    return false;
  }

  const maxSize = isImageFile(file)
    ? 10 * 1024 * 1024
    : 15 * 1024 * 1024;

  if (file.size > maxSize) {
    showNotice(isImageFile(file)
      ? 'حجم الصورة يجب ألا يتجاوز 10 MB.'
      : 'حجم الملف يجب ألا يتجاوز 15 MB.');
    return false;
  }

  return true;
}

function addSelectedFiles(fileList) {
  const files = Array.from(fileList || []);

  for (const file of files) {
    if (!validateSelectedFile(file)) continue;

    const duplicate = selectedFiles.some(item =>
      item.name === file.name &&
      item.size === file.size &&
      item.lastModified === file.lastModified
    );

    if (duplicate) continue;

    if (selectedFiles.length >= 10) {
      showNotice('يمكنك إرفاق 10 ملفات كحد أقصى.');
      break;
    }

    selectedFiles.push(file);
  }

  render();
}

function removeSelectedFile(index) {
  if (index < 0 || index >= selectedFiles.length) return;
  selectedFiles.splice(index, 1);
  render();
}

function renderSelectedAttachments() {
  if (!selectedFiles.length) return '';

  return `
    <div class="selected-attachments">
      ${selectedFiles.map((file, index) => `
        <div class="selected-attachment">
          <span class="attachment-icon">${getAttachmentIcon(file)}</span>
          <div class="attachment-info">
            <span class="attachment-name">${escapeHtml(file.name)}</span>
            <small>${formatFileSize(file.size)}</small>
          </div>
          <button type="button"
            class="attachment-remove"
            onclick="removeSelectedFile(${index})"
            aria-label="إزالة الملف">×</button>
        </div>
      `).join('')}
    </div>
  `;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };

    reader.onerror = () => reject(new Error('تعذرت قراءة الملف.'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageAttachments(files) {
  const images = [];

  for (const file of files.filter(isImageFile)) {
    const base64 = await fileToBase64(file);

    images.push({
      name: file.name,
      mimeType: file.type,
      data: base64
    });
  }

  return images;
}

async function extractDocumentText(files) {
  const documents = files.filter(file => !isImageFile(file));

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
    throw new Error(result.error || 'تعذر استخراج محتوى الملفات.');
  }

  if (typeof result.text === 'string') return result.text;

  if (Array.isArray(result.files)) {
    return result.files.map(item =>
      `\n\n--- ${item.name || 'ملف'} ---\n${item.text || ''}`
    ).join('');
  }

  return '';
}

/* عرض المرفقات داخل الرسائل */
function renderMessageAttachments(attachments) {
  if (!Array.isArray(attachments) || !attachments.length) return '';

  return `
    <div class="message-attachments">
      ${attachments.map(file => `
        <div class="message-attachment">
          <span>${escapeHtml(file.icon || '📎')}</span>
          <span>${escapeHtml(file.name || 'مرفق')}</span>
        </div>
      `).join('')}
    </div>
  `;
}

/* تنسيق Markdown */
function renderMarkdown(content) {
  if (!content) return '';

  let text = escapeHtml(String(content));

  text = text.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, language, code) => `
    <div class="code-block">
      <div class="code-header">
        <span>${escapeHtml(language || 'code')}</span>
        <button type="button"
          onclick="copyText(decodeURIComponent('${encodeURIComponent(code)}'))">
          نسخ الكود
        </button>
      </div>
      <pre><code>${code}</code></pre>
    </div>
  `);

  text = text.replace(/`([^`]+)`/g,
    '<code class="inline-code">$1</code>');

  text = text.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  text = text.replace(/^## (.+)$/gm, '<h2>$1</h2>');
  text = text.replace(/^# (.+)$/gm, '<h1>$1</h1>');

  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
  text = text.replace(/~~(.+?)~~/g, '<del>$1</del>');

  text = text.replace(/^\s*[-*] (.+)$/gm, '<li>$1</li>');
  text = text.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>');
  text = text.replace(/<\/ul>\s*<ul>/g, '');

  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  text = text.replace(/\n/g, '<br>');

  return text;
}

/* أزرار الرسائل */
function renderMessageActions(message, index) {
  if (!message || message.role !== 'assistant') return '';

  return `
    <div class="message-actions">
      <button type="button"
        onclick="copyText(decodeURIComponent('${encodeURIComponent(message.content || '')}'))"
        title="نسخ الإجابة">نسخ</button>

      <button type="button"
        onclick="regenerateAnswer()"
        title="إعادة إنشاء الإجابة">إعادة المحاولة</button>

      <button type="button"
        onclick="shareMessage(${index})"
        title="مشاركة الإجابة">مشاركة</button>
    </div>
  `;
}

function renderUserMessageActions(message, index) {
  if (!message || message.role !== 'user') return '';

  return `
    <div class="message-actions user-message-actions">
      <button type="button"
        onclick="editMessage(${index})"
        title="تعديل الرسالة">تعديل</button>

      <button type="button"
        onclick="copyText(decodeURIComponent('${encodeURIComponent(message.content || '')}'))"
        title="نسخ الرسالة">نسخ</button>
    </div>
  `;
}

/* حالة كتابة المساعد */
function renderGenerationStatus() {
  if (!isSending) return '';

  return `
    <div class="generation-status" id="generationStatus">
      <span class="generation-symbol">✦</span>
      <span>Kelma AI يكتب الآن...</span>
      <button type="button" onclick="stopGeneration()">إيقاف</button>
    </div>
  `;
}

/* عرض المحادثات */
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
              ${renderMarkdown(message.content || '')}
            </div>

            ${renderMessageAttachments(message.attachments)}

            ${message.role === 'user'
              ? renderUserMessageActions(message, index)
              : renderMessageActions(message, index)}
          </div>
        </article>
      `).join('')}

      ${renderGenerationStatus()}
    </div>
  `;
}

/* زر الرجوع */
const backBtn = document.getElementById('backBtn');

if (backBtn) {
  backBtn.onclick = () => {
    go('home');
  };
}
/* ==========================================
   PART 3 — SIDEBAR, SEARCH & PAGE RENDERING
========================================== */

/* القائمة الجانبية */
function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  render();
}

function closeSidebar() {
  if (!sidebarOpen) return;
  sidebarOpen = false;
  render();
}

function setConversationSearch(value) {
  conversationSearch = value || '';

  const input = document.getElementById('conversationSearch');
  const position = input?.selectionStart;

  render();

  const updatedInput = document.getElementById('conversationSearch');

  if (updatedInput) {
    updatedInput.focus();
    if (position !== undefined) {
      updatedInput.setSelectionRange(position, position);
    }
  }
}

function getFilteredConversations() {
  const query = conversationSearch.trim().toLowerCase();

  if (!query) return savedConversations;

  return savedConversations.filter(conversation =>
    String(conversation.title || '').toLowerCase().includes(query)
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

        <button type="button"
          class="sidebar-close"
          onclick="closeSidebar()"
          aria-label="إغلاق القائمة">×</button>
      </div>

      <button type="button"
        class="sidebar-new-chat"
        onclick="startNewChat(); closeSidebar();">
        <span>＋</span>
        <span>محادثة جديدة</span>
      </button>

      <div class="sidebar-search">
        <span>⌕</span>
        <input
          id="conversationSearch"
          type="search"
          placeholder="ابحث في محادثاتك..."
          value="${escapeHtml(conversationSearch)}"
          oninput="setConversationSearch(this.value)">
      </div>

      <div class="sidebar-section-title">محادثاتك السابقة</div>

      <div class="sidebar-conversations">
        ${conversations.length
          ? conversations.map(conversation => `
            <div class="sidebar-item ${currentConversationId === conversation.id ? 'active' : ''}">
              <button type="button"
                class="sidebar-item-open"
                onclick="openSavedConversation('${escapeHtml(conversation.id)}'); closeSidebar();">
                <span class="sidebar-item-icon">▤</span>
                <span class="sidebar-item-title">
                  ${escapeHtml(conversation.title || 'محادثة جديدة')}
                </span>
              </button>

              <div class="sidebar-item-menu">
                <button type="button"
                  onclick="renameConversation('${escapeHtml(conversation.id)}')"
                  title="إعادة تسمية">✎</button>

                <button type="button"
                  onclick="deleteSavedConversation('${escapeHtml(conversation.id)}')"
                  title="حذف المحادثة">×</button>
              </div>
            </div>
          `).join('')
          : `
            <div class="sidebar-empty">
              ${conversationSearch.trim()
                ? 'لا توجد نتائج مطابقة للبحث.'
                : 'لا توجد محادثات محفوظة بعد.'}
            </div>
          `}
      </div>

      <div class="sidebar-footer">
        <button type="button"
          class="sidebar-footer-button"
          onclick="go('account'); closeSidebar();">
          <span>◉</span>
          <span>حسابي</span>
        </button>

        <button type="button"
          class="sidebar-footer-button"
          onclick="go('settings'); closeSidebar();">
          <span>⚙</span>
          <span>الإعدادات</span>
        </button>
      </div>
    </aside>
  `;
}

/* رأس الصفحة */
function renderTopbar() {
  return `
    <header class="topbar">
      <div class="topbar-right">
        <button type="button"
          class="menu-toggle"
          onclick="toggleSidebar()"
          aria-label="القائمة">☰</button>

        <button type="button"
          class="topbar-logo"
          onclick="go('home')">
          <span>✦</span>
          <span>Kelma AI</span>
        </button>
      </div>

      <div class="topbar-left">
        ${currentSession
          ? `
            <button type="button"
              class="topbar-account"
              onclick="go('account')">
              حسابي
            </button>
          `
          : `
            <button type="button"
              class="topbar-login"
              onclick="go('login')">
              تسجيل الدخول
            </button>
          `}
      </div>
    </header>
  `;
}

/* الصفحة الرئيسية */
function renderHomePage() {
  return `
    <main class="home-page">
      <div class="home-content">
        <div class="home-logo">✦</div>

        <h1>مرحباً بك في <span>Kelma AI</span></h1>

        <p>مساعدك الذكي للإجابة عن أسئلتك ومساعدتك في إنجاز أعمالك.</p>

        <button type="button"
          class="primary-button"
          onclick="startNewChat()">
          ابدأ محادثة جديدة
          <span>←</span>
        </button>

        <div class="home-secondary-actions">
          <button type="button"
            onclick="go('history')">
            محادثاتي السابقة
          </button>

          ${currentSession
            ? ''
            : `
              <button type="button"
                onclick="go('login')">
                تسجيل الدخول
              </button>
            `}
        </div>
      </div>
    </main>
  `;
}

/* صفحة تسجيل الدخول */
function renderLoginPage() {
  return `
    <main class="auth-page">
      <div class="auth-card">
        <div class="auth-logo">✦</div>

        <h1>مرحباً بعودتك</h1>
        <p>سجّل الدخول لمتابعة محادثاتك.</p>

        <button type="button"
          class="google-login-button"
          onclick="signInWithGoogle()">
          <span>G</span>
          المتابعة باستخدام Google
        </button>

        <div class="auth-divider"><span>أو باستخدام البريد الإلكتروني</span></div>

        <label for="loginEmail">البريد الإلكتروني</label>
        <input id="loginEmail"
          type="email"
          placeholder="name@example.com"
          autocomplete="email">

        <label for="loginPassword">كلمة المرور</label>
        <input id="loginPassword"
          type="password"
          placeholder="كلمة المرور"
          autocomplete="current-password">

        <button type="button"
          id="loginSubmit"
          class="primary-button auth-submit"
          onclick="signInWithEmail()">
          تسجيل الدخول
        </button>

        <p class="auth-switch">
          ليس لديك حساب؟
          <button type="button" onclick="go('register')">إنشاء حساب</button>
        </p>
      </div>
    </main>
  `;
}

/* صفحة إنشاء الحساب */
function renderRegisterPage() {
  return `
    <main class="auth-page">
      <div class="auth-card">
        <div class="auth-logo">✦</div>

        <h1>أنشئ حسابك</h1>
        <p>ابدأ استخدام Kelma AI واحفظ محادثاتك.</p>

        <button type="button"
          class="google-login-button"
          onclick="signInWithGoogle()">
          <span>G</span>
          المتابعة باستخدام Google
        </button>

        <div class="auth-divider"><span>أو باستخدام البريد الإلكتروني</span></div>

        <label for="registerEmail">البريد الإلكتروني</label>
        <input id="registerEmail"
          type="email"
          placeholder="name@example.com"
          autocomplete="email">

        <label for="registerPassword">كلمة المرور</label>
        <input id="registerPassword"
          type="password"
          placeholder="6 أحرف على الأقل"
          autocomplete="new-password">

        <label for="registerConfirmPassword">تأكيد كلمة المرور</label>
        <input id="registerConfirmPassword"
          type="password"
          placeholder="أعد كتابة كلمة المرور"
          autocomplete="new-password">

        <button type="button"
          class="primary-button auth-submit"
          onclick="signUpWithEmail()">
          إنشاء الحساب
        </button>

        <p class="auth-switch">
          لديك حساب بالفعل؟
          <button type="button" onclick="go('login')">تسجيل الدخول</button>
        </p>
      </div>
    </main>
  `;
}

/* صفحة المحادثة */
function renderChatPage() {
  return `
    <main class="chat-page">
      <div class="chat-header">
        <div>
          <h2>${escapeHtml(
            savedConversations.find(c => c.id === currentConversationId)?.title
            || 'محادثة جديدة'
          )}</h2>
          <span>Kelma AI</span>
        </div>

        <button type="button"
          class="new-chat-button"
          onclick="startNewChat()">
          ＋ محادثة جديدة
        </button>
      </div>

      <section class="chat-messages" id="chatMessages">
        ${renderMessages()}
      </section>

      <section class="chat-composer">
        ${renderSelectedAttachments()}

        <div class="composer-box">
          <textarea
            id="messageInput"
            placeholder="اكتب رسالتك هنا..."
            rows="1"
            onkeydown="handleComposerKeydown(event)"></textarea>

          <div class="composer-actions">
            <div class="composer-tools">
              <button type="button"
                onclick="openFilePicker()"
                title="إرفاق ملف">＋</button>

              <button type="button"
                onclick="openCamera()"
                title="التقاط صورة">📷</button>

              <button type="button"
                onclick="startVoiceInput()"
                title="الإملاء الصوتي">🎙</button>
            </div>

            <button type="button"
              class="send-button"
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

/* صفحة سجل المحادثات */
function renderHistoryPage() {
  return `
    <main class="standard-page">
      <div class="page-heading">
        <h1>محادثاتي</h1>
        <p>استعرض محادثاتك السابقة وتابع من حيث توقفت.</p>
      </div>

      <div class="history-search">
        <input
          type="search"
          placeholder="ابحث عن محادثة..."
          value="${escapeHtml(conversationSearch)}"
          oninput="setConversationSearch(this.value)">
      </div>

      <div class="history-list">
        ${getFilteredConversations().length
          ? getFilteredConversations().map(conversation => `
            <div class="history-card">
              <button type="button"
                class="history-card-main"
                onclick="openSavedConversation('${escapeHtml(conversation.id)}')">
                <span class="history-icon">▤</span>
                <span>
                  <strong>${escapeHtml(conversation.title || 'محادثة جديدة')}</strong>
                  <small>${conversation.updated_at
                    ? new Date(conversation.updated_at).toLocaleString('ar')
                    : ''}</small>
                </span>
              </button>

              <div class="history-card-actions">
                <button type="button"
                  onclick="renameConversation('${escapeHtml(conversation.id)}')">
                  إعادة تسمية
                </button>

                <button type="button"
                  onclick="deleteSavedConversation('${escapeHtml(conversation.id)}')">
                  حذف
                </button>
              </div>
            </div>
          `).join('')
          : '<p class="empty-state">لا توجد محادثات لعرضها.</p>'}
      </div>
    </main>
  `;
}

/* صفحة الحساب */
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
          ? `
            <button type="button"
              class="danger-button"
              onclick="signOut()">
              تسجيل الخروج
            </button>
          `
          : `
            <button type="button"
              class="primary-button"
              onclick="go('login')">
              تسجيل الدخول
            </button>
          `}
      </div>
    </main>
  `;
}

/* صفحة الإعدادات */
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

/* صفحة عن المطور */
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

/* الصفحة الرئيسية للتطبيق */
function render() {
  if (!view) return;

  let content = '';

  switch (page) {
    case 'home':
      content = renderHomePage();
      break;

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
    nav.style.display = ['login', 'register'].includes(page) ? 'none' : '';
  }

  if (page === 'chat') {
    requestAnimationFrame(() => {
      const messagesList = document.getElementById('messagesList');
      const chatMessages = document.getElementById('chatMessages');

      if (messagesList && chatMessages) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
      }

      document.getElementById('messageInput')?.focus();
    });
  }
}

/* نهاية الجزء الثالث */
/* ==========================================
   PART 4 — CHAT, SEND, EDIT, VOICE & INIT
========================================== */

/* إيقاف التوليد */
function stopGeneration() {
  if (requestController) {
    requestController.abort();
    requestController = null;
  }

  isSending = false;
  render();
  showNotice('تم إيقاف التوليد.');
}

/* التعامل مع حقل الكتابة */
function handleComposerKeydown(event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendPrompt();
  }
}

/* فتح الملفات والكاميرا */
function openFilePicker() {
  if (!picker) return;
  picker.click();
}

function openCamera() {
  if (!cameraPicker) return;
  cameraPicker.click();
}

/* إرسال الرسالة */
async function sendPrompt(customPrompt) {
  if (isSending) return;

  const input = document.getElementById('messageInput');

  const prompt = typeof customPrompt === 'string'
    ? customPrompt.trim()
    : (input?.value || draftPrompt || '').trim();

  const files = [...selectedFiles];

  if (!prompt && !files.length) {
    showNotice('اكتب رسالة أو أرفق ملفاً أولاً.');
    return;
  }

  if (!currentSession && guestMessageCount >= 5) {
    showNotice('وصلت إلى الحد المسموح للرسائل كزائر. سجّل الدخول لمتابعة المحادثة.');
    go('login');
    return;
  }

  isSending = true;
  lastSubmittedPrompt = prompt;
  draftPrompt = '';

  const attachmentInfo = files.map(file => ({
    name: file.name,
    icon: getAttachmentIcon(file)
  }));

  messages.push({
    role: 'user',
    content: prompt || 'يرجى مراجعة الملفات المرفقة.',
    attachments: attachmentInfo
  });

  const historyBeforeRequest = [...conversationHistory];

  clearSelectedFiles();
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
        message: prompt || 'راجع الملفات المرفقة وأجب عنها.',
        history: historyBeforeRequest,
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
      throw new Error('لم يصل رد من المساعد. حاول مرة أخرى.');
    }

    messages.push({
      role: 'assistant',
      content: answer
    });

    conversationHistory.push(
      {
        role: 'user',
        content: prompt || 'راجع الملفات المرفقة وأجب عنها.'
      },
      {
        role: 'assistant',
        content: answer
      }
    );

    if (!currentSession) {
      guestMessageCount++;
    }

    await saveConversation();

  } catch (error) {
    if (error.name === 'AbortError') {
      showNotice('تم إيقاف الطلب.');
    } else {
      console.error('Send message error:', error);

      messages.push({
        role: 'assistant',
        content: 'عذراً، حدث خطأ أثناء معالجة طلبك.\n\n' +
          (error.message || 'يرجى المحاولة مرة أخرى.')
      });

      showNotice(error.message || 'تعذر الاتصال بالمساعد.');
    }
  } finally {
    isSending = false;
    requestController = null;
    render();
  }
}

/* تعديل رسالة المستخدم */
function editMessage(index) {
  if (isSending) return;

  const message = messages[index];

  if (!message || message.role !== 'user') return;

  editingMessageIndex = index;

  const input = document.getElementById('messageInput');

  if (input) {
    input.value = message.content || '';
    input.focus();
  }

  const sendButton = document.querySelector('.send-button');

  if (sendButton) {
    sendButton.textContent = 'حفظ التعديل';
    sendButton.onclick = saveEditedMessage;
  }

  showNotice('عدّل رسالتك ثم اضغط حفظ التعديل.');
}

/* حفظ تعديل الرسالة */
async function saveEditedMessage() {
  if (isSending || editingMessageIndex === null) return;

  const input = document.getElementById('messageInput');
  const newText = input?.value?.trim();

  if (!newText) {
    showNotice('اكتب نص الرسالة المعدلة.');
    return;
  }

  const index = editingMessageIndex;

  if (!messages[index] || messages[index].role !== 'user') {
    editingMessageIndex = null;
    return;
  }

  const oldMessages = [...messages];
  const oldHistory = [...conversationHistory];

  messages = messages.slice(0, index);
  conversationHistory = conversationHistory.slice(0, index);

  messages.push({
    role: 'user',
    content: newText
  });

  editingMessageIndex = null;

  if (input) input.value = '';

  await sendPrompt(newText);

  if (messages.length <= index + 1) {
    messages = oldMessages;
    conversationHistory = oldHistory;
    render();
  }
}

/* إعادة توليد الإجابة */
async function regenerateAnswer() {
  if (isSending || !messages.length) return;

  let assistantIndex = messages.length - 1;

  if (messages[assistantIndex]?.role !== 'assistant') {
    showNotice('لا توجد إجابة لإعادة توليدها.');
    return;
  }

  const oldMessages = [...messages];
  const oldHistory = [...conversationHistory];

  messages.pop();

  if (conversationHistory.length) {
    conversationHistory.pop();
  }

  const lastUserMessage = [...messages].reverse().find(
    message => message.role === 'user'
  );

  if (!lastUserMessage) {
    messages = oldMessages;
    conversationHistory = oldHistory;
    return;
  }

  const prompt = lastUserMessage.content;

  if (currentSession && currentConversationId) {
    await sb.from('messages')
      .delete()
      .eq('conversation_id', currentConversationId)
      .eq('user_id', currentSession.user.id)
      .eq('role', 'assistant')
      .order('created_at', { ascending: false })
      .limit(1);
  }

  await sendPrompt(prompt);
}

/* مشاركة رسالة */
async function shareMessage(index) {
  const message = messages[index];

  if (!message?.content) return;

  const text = message.content;

  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Kelma AI',
        text
      });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }

  await copyText(text);
  showNotice('تم نسخ الإجابة للمشاركة.');
}

/* الإملاء الصوتي */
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
  recognition.maxAlternatives = 1;

  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript;
    const input = document.getElementById('messageInput');

    if (input) {
      input.value = `${input.value} ${transcript}`.trim();
      input.focus();
    }
  };

  recognition.onerror = () => {
    showNotice('تعذر استخدام الميكروفون.');
  };

  recognition.start();
}

/* المحادثة الصوتية */
function startVoiceChat() {
  const input = document.getElementById('messageInput');

  if (!input) {
    showNotice('افتح المحادثة أولاً.');
    return;
  }

  startVoiceInput();
}

/* قراءة الإجابة صوتياً */
function speakMessage(index) {
  const message = messages[index];

  if (!message?.content || !('speechSynthesis' in window)) {
    showNotice('القراءة الصوتية غير متاحة.');
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(message.content);
  utterance.lang = 'ar';
  utterance.rate = 1;

  window.speechSynthesis.speak(utterance);
}

/* ربط عناصر رفع الملفات */
if (picker) {
  picker.addEventListener('change', event => {
    addSelectedFiles(event.target.files);
    picker.value = '';
  });
}

if (cameraPicker) {
  cameraPicker.addEventListener('change', event => {
    addSelectedFiles(event.target.files);
    cameraPicker.value = '';
  });
}

/* القائمة السفلية */
if (nav) {
  nav.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');

    if (!button) return;

    const targetPage = button.dataset.page;

    if (targetPage) go(targetPage);
  });
}

/* تحديث قائمة المحادثات دون إزعاج شاشة الإرسال */
const originalLoadSavedConversations = loadSavedConversations;

/* تشغيل التطبيق */
async function initApp() {
  if (!view) {
    console.error('لم يتم العثور على عنصر view.');
    return;
  }

  render();

  if (sb) {
    await initAuth();
  } else {
    render();
  }
}

/* بدء التطبيق */
initApp();

/* نهاية ملف app.js */
/* نهاية الجزء الثاني */
