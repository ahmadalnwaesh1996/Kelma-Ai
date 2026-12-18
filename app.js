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

/* حالة المحادثة والمرفقات */
let selectedFiles = [];
let draftPrompt = '';
let requestController = null;
let editingMessageIndex = null;
let isRegenerating = false;
let lastSubmittedPrompt = '';

const MAX_FILES = 5;
const MAX_IMAGE_SIZE = 2.5 * 1024 * 1024;
const MAX_TOTAL_IMAGE_SIZE = 6 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;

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

/* تنسيقات المحادثة الإضافية */
(function addChatEnhancements() {
  if (document.getElementById('kelma-chat-enhancements')) return;

  const style = document.createElement('style');
  style.id = 'kelma-chat-enhancements';

  style.textContent = `
    .message-content {
      line-height: 1.85;
      overflow-wrap: anywhere;
      text-align: right;
    }

    .message-content p { margin: 0 0 13px; }
    .message-content p:last-child { margin-bottom: 0; }

    .message-content h1,
    .message-content h2,
    .message-content h3,
    .message-content h4 {
      margin: 20px 0 10px;
      line-height: 1.5;
      font-weight: 800;
    }

    .message-content h1 { font-size: 1.35em; }
    .message-content h2 { font-size: 1.22em; }
    .message-content h3 { font-size: 1.1em; }

    .message-content ul,
    .message-content ol {
      padding-right: 25px;
      padding-left: 0;
      margin: 10px 0 16px;
    }

    .message-content li { margin: 5px 0; }

    .message-content blockquote {
      border-right: 3px solid var(--lime,#c4f52b);
      margin: 14px 0;
      padding: 8px 13px;
      color: var(--muted,#9aa5ba);
      background: rgba(255,255,255,.035);
      border-radius: 7px;
    }

    .message-content pre {
      direction: ltr;
      text-align: left;
      white-space: pre;
      overflow-x: auto;
      background: #080d18;
      border: 1px solid #29344a;
      border-radius: 12px;
      padding: 15px;
      margin: 13px 0;
      font-size: 13px;
      line-height: 1.65;
    }

    .message-content code {
      direction: ltr;
      unicode-bidi: plaintext;
      font-family: Consolas,Monaco,monospace;
      background: rgba(150,160,180,.13);
      border-radius: 5px;
      padding: 2px 5px;
      font-size: .92em;
    }

    .message-content pre code {
      background: transparent;
      padding: 0;
      border-radius: 0;
    }

    .message-content a {
      color: var(--lime,#c4f52b);
      text-decoration: underline;
      overflow-wrap: anywhere;
    }

    .message-content table {
      width: 100%;
      border-collapse: collapse;
      display: block;
      overflow-x: auto;
      margin: 14px 0;
      direction: rtl;
    }

    .message-content th,
    .message-content td {
      border: 1px solid #344056;
      padding: 9px 11px;
      text-align: right;
      min-width: 90px;
    }

    .message-content th {
      background: rgba(196,245,43,.09);
      font-weight: 800;
    }

    .message-content hr {
      border: 0;
      border-top: 1px solid #344056;
      margin: 18px 0;
    }

    .message-tools {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin: 12px 0 20px;
      direction: rtl;
    }

    .message-tool {
      border: 1px solid var(--line,#283149);
      background: transparent;
      color: var(--muted,#9aa5ba);
      border-radius: 9px;
      padding: 6px 10px;
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }

    .message-tool:hover {
      color: var(--lime,#c4f52b);
      border-color: var(--lime,#c4f52b);
    }

    .message-edit-area {
      width: 100%;
      min-height: 90px;
      resize: vertical;
      background: var(--panel,#151c2d);
      color: var(--text,#f4f6ff);
      border: 1px solid var(--line,#283149);
      border-radius: 12px;
      padding: 12px;
      font: inherit;
      line-height: 1.7;
    }

    .message-edit-actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }

    .message-edit-actions button {
      border: 0;
      border-radius: 8px;
      padding: 8px 13px;
      cursor: pointer;
      font: inherit;
    }

    .message-edit-save {
      background: var(--lime,#c4f52b);
      color: #111;
    }

    .message-edit-cancel {
      background: var(--panel,#151c2d);
      color: var(--text,#f4f6ff);
    }

    .generation-status {
      color: var(--muted,#9aa5ba);
      font-size: 13px;
      margin: 8px 0;
    }

    .composer-stop {
      border: 1px solid #b94b4b;
      color: #ff8585;
      background: transparent;
      border-radius: 10px;
      padding: 7px 10px;
      cursor: pointer;
    }

    .composer-camera { cursor: pointer; }

    /* المرفقات المختارة قبل الإرسال */
    .selected-files {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      padding: 10px 12px;
      direction: rtl;
    }

    .attachment-chip {
      position: relative;
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: 100%;
      min-width: 0;
      padding: 7px;
      border: 1px solid var(--line,#283149);
      border-radius: 12px;
      background: var(--panel,#151c2d);
    }

    .attachment-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 150px;
      font-size: 12px;
    }

    .attachment-remove {
      border: 0;
      background: transparent;
      color: #ff8585;
      font-size: 20px;
      cursor: pointer;
      padding: 0 5px;
    }

    .selected-image-preview {
      width: 58px;
      height: 58px;
      object-fit: cover;
      border-radius: 8px;
      cursor: pointer;
      display: block;
    }

    /* مرفقات الرسائل */
    .message-attachments {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
      direction: rtl;
    }

    .message-attachment-image {
      width: min(220px, 65vw);
      max-height: 240px;
      object-fit: cover;
      border-radius: 13px;
      border: 1px solid var(--line,#283149);
      cursor: zoom-in;
      display: block;
    }

    .message-file-card {
      display: flex;
      align-items: center;
      gap: 10px;
      max-width: 100%;
      min-width: 150px;
      padding: 11px 13px;
      background: var(--panel,#151c2d);
      border: 1px solid var(--line,#283149);
      border-radius: 11px;
      font-size: 12px;
    }

    .message-file-icon {
      font-size: 23px;
      flex-shrink: 0;
    }

    .message-file-name {
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    /* عارض الصور المكبرة */
    .image-preview-overlay {
      position: fixed;
      inset: 0;
      z-index: 999999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(0,0,0,.88);
    }

    .image-preview-overlay img {
      max-width: 100%;
      max-height: 85vh;
      object-fit: contain;
      border-radius: 12px;
    }

    .image-preview-close {
      position: absolute;
      top: 18px;
      left: 18px;
      width: 42px;
      height: 42px;
      border: 1px solid #ffffff55;
      border-radius: 50%;
      background: #202a3c;
      color: white;
      font-size: 25px;
      cursor: pointer;
    }
  `;

  document.head.appendChild(style);
})();

/* تحرير روابط المعاينة المؤقتة للملفات المختارة */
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
    'welcome', 'login', 'register', 'developer',
    'settings', 'home', 'chat', 'share'
  ];

  if (!currentSession && !publicPages.includes(p)) {
    page = 'welcome';
    render();
    return;
  }

  if (p !== 'chat') stopVoiceChat();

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

  clearSelectedFiles();

  messages = [];
  history = [];
  conversationHistory = [];
  currentConversationId = null;
  draftPrompt = '';
  editingMessageIndex = null;
  isRegenerating = false;
  lastSubmittedPrompt = '';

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

/* استخراج أسماء المرفقات من الرسائل القديمة */
function extractSavedAttachments(text) {
  const match = String(text || '').match(/\n\n\[المرفقات:\s*(.*?)\]\s*$/s);

  if (!match) {
    return {
      text: String(text || ''),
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
    text: String(text || '').slice(0, match.index).trim(),
    attachments
  };
}

/* فتح محادثة قديمة */
async function openSavedConversation(id) {
  if (!currentSession || isSending) return;

  stopVoiceChat();
  clearSelectedFiles();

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

  messages = (data || []).map(m => {
    const parsed = m.role === 'user'
      ? extractSavedAttachments(m.content)
      : { text: m.content, attachments: [] };

    return {
      id: m.id,
      role: m.role,
      text: parsed.text,
      attachments: parsed.attachments
    };
  });

  /* لا نضيف أسماء الملفات إلى سياق الذكاء الاصطناعي */
  conversationHistory = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    text: m.text
  }));

  draftPrompt = '';
  editingMessageIndex = null;
  isRegenerating = false;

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

/* حفظ المحادثة مع إرجاع معرّفات الرسائل */
async function saveConversation(v, answer, options = {}) {
  if (!currentSession) return null;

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

    const { data: assistantData, error: assistantError } = await sb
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
      .update({ updated_at: new Date().toISOString() })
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
    alert('وصل رد Kelma AI، لكن تعذر حفظ المحادثة: ' + error.message);
    return null;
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

  clearSelectedFiles();

  currentSession = null;
  currentConversationId = null;
  savedConversations = [];
  messages = [];
  conversationHistory = [];

  go('welcome');
}

document.getElementById('backBtn').onclick = () => go('home');
/* تحديد أيقونة الملف حسب نوعه */
function getAttachmentIcon(file) {
  const name = String(file?.name || '').toLowerCase();
  const type = String(file?.type || '');

  if (type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(name)) {
    return '🖼️';
  }

  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return '📕';
  }

  if (name.endsWith('.docx')) {
    return '📘';
  }

  if (name.endsWith('.txt')) {
    return '📄';
  }

  return '📎';
}

/* فتح معاينة صورة */
function openImagePreview(src) {
  if (!src) return;

  closeImagePreview();

  const overlay = document.createElement('div');
  overlay.className = 'image-preview-overlay';
  overlay.id = 'kelmaImagePreview';

  overlay.innerHTML = `
    <button type="button" class="image-preview-close"
      aria-label="إغلاق">×</button>
    <img src="${escapeHtml(src)}" alt="معاينة الصورة">
  `;

  overlay.addEventListener('click', event => {
    if (
      event.target === overlay ||
      event.target.classList.contains('image-preview-close')
    ) {
      closeImagePreview();
    }
  });

  document.body.appendChild(overlay);
}

/* إغلاق معاينة الصورة */
function closeImagePreview() {
  const overlay = document.getElementById('kelmaImagePreview');
  if (overlay) overlay.remove();
}

/* معاينة صورة من الملفات المختارة */
function openSelectedImage(index) {
  const file = selectedFiles[index];

  if (file?.previewUrl) {
    openImagePreview(file.previewUrl);
  }
}

/* معاينة صورة داخل رسالة */
function openMessageImage(messageIndex, attachmentIndex) {
  const attachment = messages[messageIndex]?.attachments?.[attachmentIndex];

  if (attachment?.previewUrl) {
    openImagePreview(attachment.previewUrl);
  }
}

/* عرض الملفات المختارة قبل الإرسال */
function renderSelectedFiles() {
  if (!selectedFiles.length) return '';

  return `
    <div class="selected-files">
      ${selectedFiles.map((file, index) => {
        const isImage = (file.type || '').startsWith('image/');

        return `
          <div class="attachment-chip">
            ${
              isImage && file.previewUrl
                ? `<img class="selected-image-preview"
                    src="${escapeHtml(file.previewUrl)}"
                    alt="${escapeHtml(file.name)}"
                    onclick="openSelectedImage(${index})">`
                : `<span class="message-file-icon">${getAttachmentIcon(file)}</span>`
            }

            <span class="attachment-name" title="${escapeHtml(file.name)}">
              ${escapeHtml(file.name)}
            </span>

            <button type="button"
              class="attachment-remove"
              onclick="removeAttachment(${index})"
              aria-label="إزالة الملف">×</button>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/* إزالة مرفق */
function removeAttachment(index) {
  const file = selectedFiles[index];

  if (file?.previewUrl) {
    try {
      URL.revokeObjectURL(file.previewUrl);
    } catch (error) {}
  }

  selectedFiles.splice(index, 1);
  render();
}

/* عرض مرفقات الرسالة */
function renderMessageAttachments(attachments, messageIndex) {
  if (!Array.isArray(attachments) || !attachments.length) return '';

  return `
    <div class="message-attachments">
      ${attachments.map((file, attachmentIndex) => {
        const isImage =
          (file.type || '').startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name || '');

        if (isImage && file.previewUrl) {
          return `
            <img
              class="message-attachment-image"
              src="${escapeHtml(file.previewUrl)}"
              alt="${escapeHtml(file.name || 'صورة مرفقة')}"
              onclick="openMessageImage(${messageIndex},${attachmentIndex})">
          `;
        }

        return `
          <div class="message-file-card">
            <span class="message-file-icon">${getAttachmentIcon(file)}</span>
            <span class="message-file-name">
              ${escapeHtml(file.name || 'ملف مرفق')}
            </span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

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

/* تنسيق الروابط والنصوص داخل Markdown */
function renderInlineMarkdown(text) {
  let s = escapeHtml(text);

  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );

  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__(.+?)__/g, '<strong>$1</strong>');
  s = s.replace(/\*(.+?)\*/g, '<em>$1</em>');

  s = s.replace(
    /(^|[\s(])(https?:\/\/[^\s<]+)/g,
    '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>'
  );

  return s;
}

/* تحويل Markdown إلى HTML */
function renderMarkdown(rawText) {
  const text = String(rawText || '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');

  let html = '';
  let paragraph = [];
  let listType = null;
  let inCode = false;
  let codeLines = [];
  let codeLanguage = '';

  function flushParagraph() {
    if (!paragraph.length) return;

    html += `<p>${paragraph.map(renderInlineMarkdown).join('<br>')}</p>`;
    paragraph = [];
  }

  function closeList() {
    if (listType) {
      html += `</${listType}>`;
      listType = null;
    }
  }

  function closeCode() {
    const code = escapeHtml(codeLines.join('\n'));

    html += `<pre><code class="language-${escapeHtml(codeLanguage)}">${code}</code></pre>`;

    codeLines = [];
    codeLanguage = '';
    inCode = false;
  }

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      flushParagraph();
      closeList();

      if (!inCode) {
        inCode = true;
        codeLanguage = trimmed.slice(3).trim();
        codeLines = [];
      } else {
        closeCode();
      }

      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      closeList();
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);

    if (heading) {
      flushParagraph();
      closeList();

      const level = heading[1].length;
      html += `<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`;

      continue;
    }

    if (/^([-*_])\1\1+\s*$/.test(trimmed)) {
      flushParagraph();
      closeList();
      html += '<hr>';
      continue;
    }

    if (trimmed.startsWith('>')) {
      flushParagraph();
      closeList();

      html += `<blockquote>${renderInlineMarkdown(
        trimmed.replace(/^>\s?/, '')
      )}</blockquote>`;

      continue;
    }

    const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
    const unordered = trimmed.match(/^[-*+]\s+(.+)$/);

    if (ordered || unordered) {
      flushParagraph();

      const wantedType = ordered ? 'ol' : 'ul';

      if (listType !== wantedType) {
        closeList();
        listType = wantedType;
        html += `<${listType}>`;
      }

      html += `<li>${renderInlineMarkdown(
        (ordered || unordered)[1]
      )}</li>`;

      continue;
    }

    closeList();
    paragraph.push(trimmed);
  }

  flushParagraph();
  closeList();

  if (inCode) closeCode();

  return html;
}

/* عرض أدوات الرسالة */
function renderMessageTools(message, index) {
  if (message.role === 'user') {
    return `
      <div class="message-tools">
        <button class="message-tool" onclick="editMessage(${index})">✎ تعديل</button>
        <button class="message-tool" onclick="copyMessage(${index})">نسخ</button>
      </div>
    `;
  }

  if (message.role === 'assistant' && message.text !== 'يفكر...') {
    return `
      <div class="message-tools">
        <button class="message-tool" onclick="copyMessage(${index})">▢ نسخ</button>
        <button class="message-tool" onclick="regenerateAnswer(${index})">↻ إعادة المحاولة</button>
        <button class="message-tool" onclick="shareMessage(${index})">↗ مشاركة</button>
      </div>
    `;
  }

  return '';
}

/* محرر رسالة المستخدم */
function renderMessageEditor(index) {
  const message = messages[index];

  return `
    <div class="message-editor">
      <textarea id="edit-message-${index}"
        class="message-edit-area">${escapeHtml(message.text)}</textarea>

      <div class="message-edit-actions">
        <button class="message-edit-save" onclick="saveEditedMessage(${index})">
          إعادة الإرسال
        </button>

        <button class="message-edit-cancel" onclick="cancelEditMessage()">
          إلغاء
        </button>
      </div>
    </div>
  `;
}

/* عرض جميع الرسائل */
function renderMessages() {
  return messages.map((m, index) => {
    const isEditing = editingMessageIndex === index;

    return `
      <article class="chat-message ${m.role === 'user' ? 'user-message' : 'assistant-message'}">
        ${m.role === 'assistant' ? '<span class="assistant-mark">✦</span>' : ''}

        <div class="message-content">
          ${isEditing ? renderMessageEditor(index) : renderMarkdown(m.text)}
          ${!isEditing ? renderMessageAttachments(m.attachments, index) : ''}
        </div>

        ${!isEditing ? renderMessageTools(m, index) : ''}
      </article>
    `;
  }).join('');
}

/* إظهار حالة التوليد */
function renderGenerationStatus() {
  if (!isSending) return '';

  return `<div class="generation-status">✦ Kelma AI يكتب الآن...</div>`;
}
/* عرض الصفحات */
function render() {
  nav.classList.toggle('hide', ['welcome', 'login', 'register'].includes(page));

  nav.querySelectorAll('button').forEach(b => {
    b.classList.toggle('active', b.dataset.page === page);
  });

  document.getElementById('backBtn').hidden =
    ['welcome', 'home', 'login'].includes(page);

  let html = '';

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
        <button class="btn" onclick="startNewChat()">ابدأ المحادثة مجاناً</button>
        <button class="btn secondary" style="margin-top:12px" onclick="go('register')">إنشاء حساب</button>
        <button class="btn secondary" style="margin-top:12px" onclick="go('login')">لدي حساب</button>
      </section>
    `;
  }

  if (page === 'login') {
    html = `
      <div class="page">
        <h1>مرحباً بعودتك</h1>
        <div class="panel">
          <button class="btn secondary" onclick="loginWithGoogle()">المتابعة مع Google</button>
          <p class="center" style="margin:18px">أو بالبريد الإلكتروني</p>
          <label>البريد الإلكتروني</label>
          <input class="field" id="authEmail" type="email" placeholder="name@email.com">
          <label>كلمة المرور</label>
          <input class="field" id="authPassword" type="password" placeholder="كلمة المرور">
          <button class="btn" onclick="loginWithEmail()">تسجيل الدخول</button>
          <p class="center" style="margin-top:15px">
            ليس لديك حساب؟ <a class="lime" onclick="go('register')">أنشئ حساباً</a>
          </p>
        </div>
      </div>
    `;
  }

  if (page === 'register') {
    html = `
      <div class="page">
        <h1>إنشاء حساب جديد</h1>
        <div class="panel">
          <label>البريد الإلكتروني</label>
          <input class="field" id="authEmail" type="email" placeholder="name@email.com">
          <label>كلمة المرور</label>
          <input class="field" id="authPassword" type="password" placeholder="6 أحرف على الأقل">
          <button class="btn" onclick="registerWithEmail()">إنشاء الحساب</button>
          <p class="center" style="margin-top:15px">
            لديك حساب؟ <a class="lime" onclick="go('login')">تسجيل الدخول</a>
          </p>
        </div>
      </div>
    `;
  }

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
          <button class="btn" onclick="startNewChat()">＋ ابدأ محادثة جديدة</button>
          ${currentSession ? `
            <button class="btn secondary" style="margin-top:10px" onclick="go('history')">
              عرض محادثاتي السابقة
            </button>
          ` : `
            <p class="lime" style="margin-top:15px">
              الرسائل المجانية المتبقية:
              ${Math.max(0, GUEST_MESSAGE_LIMIT - guestMessages)}
              من ${GUEST_MESSAGE_LIMIT}
            </p>
            <button class="btn secondary" style="margin-top:10px" onclick="go('register')">
              إنشاء حساب مجاني
            </button>
          `}
        </div>
        <div class="section-head" style="margin-top:25px"><h2>يمكنك أن تطلب مني</h2></div>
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

  if (page === 'chat') {
    html = `
      <div class="chat-page">
        <header class="chat-header">
          <div class="chat-brand">
            <span class="chat-brand-logo">ك<span>✦</span></span>
            <div><strong>Kelma <em>AI</em></strong><small>مساعدك الذكي</small></div>
          </div>
          <div class="chat-actions">
            ${currentSession ? `<button class="chat-action" onclick="go('history')">المحادثات</button>` : ''}
            <button class="chat-action new-chat-action" onclick="startNewChat()">＋ جديد</button>
          </div>
        </header>

        ${messages.length === 0 ? `
          <section class="chat-welcome">
            <div class="welcome-symbol">ك<span>✦</span></div>
            <h1 class="welcome-main">أهلاً بك! 👋 أنا Kelma AI، كيف أستطيع مساعدتك اليوم؟</h1>
            <p class="welcome-sub">كيف يمكنني مساعدتك؟</p>
          </section>
        ` : ''}

        ${!currentSession ? `
          <div class="guest-counter">
            <span>الرسائل المجانية المتبقية</span>
            <strong>${Math.max(0, GUEST_MESSAGE_LIMIT - guestMessages)} / ${GUEST_MESSAGE_LIMIT}</strong>
          </div>
        ` : ''}

        <div id="chat" class="chat-messages">
          ${renderMessages()}
          ${renderGenerationStatus()}
        </div>

        ${renderSelectedFiles()}

        <div class="chat-composer">
          <button class="composer-add" onclick="pickFiles()" ${isSending ? 'disabled' : ''}
            aria-label="إضافة صورة أو ملف">＋</button>
          <button class="composer-camera" onclick="openCamera()" ${isSending ? 'disabled' : ''}
            aria-label="التقاط صورة بالكاميرا" title="التقاط صورة">📷</button>
          <input id="prompt" value="${escapeHtml(draftPrompt)}"
            placeholder="اسأل Kelma AI أي شيء..." autocomplete="off"
            ${isSending ? 'disabled' : ''}
            oninput="draftPrompt=this.value"
            onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendPrompt()}">
          <button class="composer-mic" onclick="toggleVoiceInput()" ${isSending ? 'disabled' : ''}
            aria-label="تسجيل صوتي">🎙️</button>
          <button class="composer-voice" onclick="toggleVoiceChat()" ${isSending ? 'disabled' : ''}
            aria-label="محادثة صوتية">${voiceMode ? '⏹️' : '🗣️'}</button>
          ${isSending ? `
            <button class="composer-stop" onclick="stopGeneration()" aria-label="إيقاف التوليد">■</button>
          ` : `
            <button class="composer-send" onclick="sendPrompt()" aria-label="إرسال الرسالة">➤</button>
          `}
        </div>
        <p class="chat-disclaimer">قد يخطئ الذكاء الاصطناعي أحياناً، تحقق من المعلومات المهمة.</p>
      </div>
    `;
  }

  if (page === 'history') {
    html = `
      <div class="page">
        <h1>محادثاتي</h1>
        <p>محادثاتك المحفوظة في حسابك</p>
        <button class="btn small" onclick="startNewChat()">＋ محادثة جديدة</button>
        ${savedConversations.length
          ? savedConversations.map(c => `
            <div class="panel" style="margin-top:12px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
                <div style="flex:1;cursor:pointer" onclick="openSavedConversation('${c.id}')">
                  <b>${escapeHtml(c.title)}</b>
                  <p class="muted" style="font-size:12px;margin-top:7px">
                    ${new Date(c.updated_at).toLocaleString('ar')}
                  </p>
                </div>
                <button class="btn ghost small" onclick="deleteSavedConversation('${c.id}')">حذف</button>
              </div>
              <button class="btn secondary small" style="margin-top:10px"
                onclick="openSavedConversation('${c.id}')">فتح المحادثة</button>
            </div>
          `).join('')
          : '<div class="empty">لا توجد محادثات محفوظة بعد. ابدأ محادثة جديدة وستُحفظ تلقائياً.</div>'}
      </div>
    `;
  }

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
        <button class="btn" onclick="go('settings')">الإعدادات</button>
        <button class="btn secondary" style="margin-top:10px" onclick="go('share')">شارك Kelma AI</button>
      </div>
    `;
  }

  if (page === 'settings') {
    const accountEmail = currentSession?.user?.email || 'زائر بدون تسجيل دخول';
    const accountName = currentSession?.user?.user_metadata?.full_name || 'مرحباً بك في Kelma Ai';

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
          ].map(x => `<div class="setting-row"><b>${x[0]}</b><span class="muted">${x[1]}</span></div>`).join('')}
        </div>
        <div class="panel">
          ${[
            ['الخصوصية والأمان', '›'],
            ['المساعدة والدعم', '›']
          ].map(x => `<div class="setting-row"><b>${x[0]}</b><span class="muted">${x[1]}</span></div>`).join('')}
          <div class="setting-row" onclick="go('developer')" style="cursor:pointer">
            <b>حول التطبيق</b><span class="muted">Kelma Ai 1.0 ›</span>
          </div>
        </div>
        ${currentSession ? `<button class="btn secondary" onclick="logoutUser()">تسجيل الخروج</button>` : ''}
      </div>
    `;
  }

  if (page === 'developer') {
    html = `
      <div class="page">
        <h1>عن المطور</h1>
        <p>هوية Kelma Ai ومعلومات المطور</p>
        <div class="panel" style="padding:8px;overflow:hidden">
          <img src="https://raw.githubusercontent.com/ahmadalnwaesh1996/Kelma-Ai/main/developer.png"
            alt="المطور" style="width:100%;height:auto;display:block;border-radius:18px">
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

  if (page === 'share') {
    html = `
      <div class="page">
        <h1>شارك نتيجتك</h1>
        <p>بطاقة جاهزة للنشر</p>
        <div class="share-card">
          <b>✦ ترجمة بـ Kelma</b>
          <strong id="sharePhrase">${escapeHtml(sharePhrase)}</strong>
          <b>صُنع بـ Kelma Ai</b>
        </div>
        <div class="btnrow" style="margin-top:15px">
          <button class="btn" onclick="shareResult()">مشاركة</button>
          <button class="btn secondary" onclick="copyShareText()">نسخ النص</button>
        </div>
        <button class="btn ghost" style="margin-top:12px;width:100%"
          onclick="generateSharePhrase()" ${isGeneratingSharePhrase ? 'disabled' : ''}>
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

/* نسخ رسالة */
async function copyMessage(index) {
  const message = messages[index];
  if (!message) return;

  try {
    await navigator.clipboard.writeText(message.text);
    showNotice('تم نسخ الرسالة');
  } catch (error) {
    copyText(message.text);
  }
}

/* مشاركة رسالة */
async function shareMessage(index) {
  const message = messages[index];
  if (!message) return;

  const text = `${message.text}\n\nصُنع بـ Kelma AI`;

  if (navigator.share) {
    try {
      await navigator.share({ title: 'Kelma AI', text });
    } catch (error) {}
  } else {
    copyText(text);
  }
}

/* رسالة إشعار بسيطة */
function showNotice(message) {
  const old = document.getElementById('kelma-notice');
  if (old) old.remove();

  const notice = document.createElement('div');
  notice.id = 'kelma-notice';
  notice.textContent = message;

  notice.style.cssText = `
    position:fixed;bottom:95px;left:50%;transform:translateX(-50%);
    z-index:99999;background:#202a3c;color:#fff;padding:11px 18px;
    border:1px solid #3b4960;border-radius:12px;font-size:13px;
    box-shadow:0 5px 25px #0005;
  `;

  document.body.appendChild(notice);
  setTimeout(() => notice.remove(), 2200);
}

/* تعديل رسالة المستخدم */
function editMessage(index) {
  if (isSending) return;
  if (!messages[index] || messages[index].role !== 'user') return;

  editingMessageIndex = index;
  render();

  const textarea = document.getElementById(`edit-message-${index}`);

  if (textarea) {
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }
}

/* إلغاء التعديل */
function cancelEditMessage() {
  editingMessageIndex = null;
  render();
}

/* حفظ التعديل وإعادة الإرسال */
async function saveEditedMessage(index) {
  if (isSending) return;

  const textarea = document.getElementById(`edit-message-${index}`);
  const newText = textarea?.value.trim();

  if (!newText) {
    alert('اكتب الرسالة أولاً.');
    return;
  }

  if (!messages[index] || messages[index].role !== 'user') return;

  if (currentSession && currentConversationId) {
    const affectedIds = messages.slice(index).map(m => m.id).filter(Boolean);

    if (affectedIds.length) {
      const { error } = await sb
        .from('messages')
        .delete()
        .eq('conversation_id', currentConversationId)
        .in('id', affectedIds);

      if (error) {
        alert('تعذر تحديث المحادثة المحفوظة: ' + error.message);
        return;
      }
    }
  }

  messages = messages.slice(0, index);
  conversationHistory = conversationHistory.slice(0, index);
  editingMessageIndex = null;
  draftPrompt = newText;

  render();
  sendPrompt();
}

/* إعادة توليد إجابة المساعد */
async function regenerateAnswer(index) {
  if (isSending) return;
  if (!messages[index] || messages[index].role !== 'assistant') return;

  let userIndex = index - 1;

  while (userIndex >= 0 && messages[userIndex].role !== 'user') {
    userIndex--;
  }

  if (userIndex < 0) {
    alert('لم أتمكن من العثور على السؤال الأصلي.');
    return;
  }

  const originalPrompt = messages[userIndex].text
    .replace(/\n\n\[المرفقات:.*\]$/s, '')
    .trim();

  const oldAnswerId = messages[index].id;

  if (currentSession && currentConversationId && oldAnswerId) {
    const { error } = await sb
      .from('messages')
      .delete()
      .eq('id', oldAnswerId)
      .eq('conversation_id', currentConversationId);

    if (error) {
      alert('تعذر حذف الإجابة القديمة: ' + error.message);
      return;
    }
  }

  messages = messages.slice(0, index);
  conversationHistory = conversationHistory.slice(0, userIndex);
  draftPrompt = originalPrompt;
  isRegenerating = true;

  render();
  sendPrompt();
}

/* إيقاف توليد الإجابة */
function stopGeneration() {
  if (!isSending) return;
  if (requestController) requestController.abort();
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
      headers: { 'Content-Type': 'application/json' },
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

/* اختيار الملفات */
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

    const isWord = file.name.toLowerCase().endsWith('.docx');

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
        .filter(f => (f.type || '').startsWith('image/'))
        .reduce((sum, f) => sum + f.size, 0);

      if (totalImageSize + file.size > MAX_TOTAL_IMAGE_SIZE) {
        alert('إجمالي حجم الصور يجب ألا يتجاوز 6 ميغابايت.');
        continue;
      }

      if (!file.previewUrl) {
        file.previewUrl = URL.createObjectURL(file);
      }

    } else if (file.size > MAX_DOCUMENT_SIZE) {
      alert(`حجم الملف كبير: ${file.name}. الحد الأقصى 10 ميغابايت.`);
      continue;
    }

    selectedFiles.push(file);
  }

  render();
}

/* استقبال الملفات والصور */
if (picker) {
  picker.addEventListener('change', () => {
    addSelectedFiles(picker.files);
    picker.value = '';
  });
}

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

    reader.onerror = () => {
      reject(new Error(`حدث خطأ أثناء قراءة الصورة: ${file.name}`));
    };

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
    if ((file.type || '').startsWith('image/')) {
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

/* إرسال السؤال إلى الخادم */
async function sendPrompt() {
  if (isSending) return;

  const el = document.getElementById('prompt');
  const typedText = (el?.value || draftPrompt).trim();
  const files = [...selectedFiles];

  if (!typedText && !files.length) return;

  const regenerating = isRegenerating;

  if (
    !currentSession &&
    guestMessages >= GUEST_MESSAGE_LIMIT &&
    !regenerating
  ) {
    alert('انتهت رسائلك المجانية. أنشئ حساباً مجانياً لمتابعة المحادثة.');
    go('register');
    return;
  }

  isRegenerating = false;

  const attachmentNames = files.map(f => f.name);
  const v = typedText || 'يرجى تحليل الملفات والصور المرفقة والإجابة عنها.';

  const savedUserText = attachmentNames.length
    ? `${v}\n\n[المرفقات: ${attachmentNames.join('، ')}]`
    : v;

  lastSubmittedPrompt = v;
  isSending = true;
  requestController = new AbortController();

  if (!regenerating) {
    messages.push({
      role: 'user',
      text: savedUserText,
      attachments: files.map(file => ({
        name: file.name,
        type: file.type,
        size: file.size,
        previewUrl: file.previewUrl || null
      }))
    });
  }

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
      signal: requestController.signal,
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
      { role: 'user', text: v },
      { role: 'model', text: answer }
    );

    if (!currentSession) {
      if (!regenerating) {
        guestMessages++;

        localStorage.setItem(
          'kelma_guest_messages',
          String(guestMessages)
        );
      }

    } else {
      const savedIds = await saveConversation(savedUserText, answer, {
        skipUser: regenerating
      });

      if (savedIds) {
        if (!regenerating && messages[assistantIndex - 1]) {
          messages[assistantIndex - 1].id = savedIds.userMessageId;
        }

        if (messages[assistantIndex]) {
          messages[assistantIndex].id = savedIds.assistantMessageId;
        }
      }
    }

    isSending = false;
    requestController = null;
    render();

    if (voiceMode) {
      speakText(answer, true);
    }

  } catch (error) {
    console.error('Send message error:', error);

    if (error.name === 'AbortError') {
      messages[assistantIndex].text =
        'تم إيقاف توليد الإجابة. يمكنك إرسال سؤال جديد أو إعادة المحاولة.';
    } else {
      messages[assistantIndex].text =
        'تعذر إكمال الطلب: ' + error.message;

      selectedFiles = files;
    }

    isSending = false;
    requestController = null;
    render();

    if (voiceMode && error.name !== 'AbortError') {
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
    recognitionManuallyStopped = true;

    try {
      speechRecognition.stop();
    } catch (e) {}

    speechRecognition = null;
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

      if (!isSending && !isVoiceSpeaking) {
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

      if (speechRecognition === recognition) {
        speechRecognition = null;
      }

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
          !isSending &&
          !recognitionManuallyStopped &&
          page === 'chat'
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

/* نطق رد المساعد داخل المحادثة الصوتية فقط */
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
function copyText(text) {
  if (!navigator.clipboard) {
    alert(text);
    return;
  }

  navigator.clipboard.writeText(String(text))
    .then(() => showNotice('تم النسخ'))
    .catch(() => alert(text));
}

/* مشاركة بطاقة Kelma */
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
        clearSelectedFiles();

        messages = [];
        conversationHistory = [];
        currentConversationId = null;
        savedConversations = [];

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
