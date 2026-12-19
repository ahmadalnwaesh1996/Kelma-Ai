
/* ==========================================
   KELMA AI — APP.JS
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

const GUEST_MESSAGE_LIMIT = 5;
const MAX_FILES = 5;
const MAX_FILE_SIZE = 15 * 1024 * 1024;

/* ==========================================
   2. الاتصال بقاعدة البيانات
========================================== */

const sb = window.supabase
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

/* ==========================================
   3. الحالة العامة
========================================== */

let currentSession = null;

let page = 'home';

let messages = [];
let conversationHistory = [];
let savedConversations = [];

let currentConversationId = null;

let isSending = false;
let requestController = null;

let selectedFiles = [];
const attachmentPreviewUrls = new WeakMap();

let sidebarOpen = false;
let conversationSearch = '';

let authListenerRegistered = false;

let guestMessages = Number(
  localStorage.getItem('kelma_guest_messages') || 0
);

if (!Number.isFinite(guestMessages) || guestMessages < 0) {
  guestMessages = 0;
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
    'image/jpeg,image/png,image/webp,application/pdf,.docx,.txt';

  picker.multiple = true;
}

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

function stopVoiceChat() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function getCurrentUserId() {
  return currentSession?.user?.id || null;
}

/* ==========================================
   7. التنقل بين الصفحات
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
    'share',
    'account'
  ];

  if (
    !currentSession &&
    !publicPages.includes(target) &&
    target !== 'history'
  ) {
    showNotice('سجّل الدخول للوصول إلى هذه الصفحة.');
    target = 'login';
  }

  if (target === 'history' && !currentSession) {
    showNotice('سجّل الدخول لعرض محادثاتك السابقة.');
    target = 'login';
  }

  stopVoiceChat();

  sidebarOpen = false;
  page = target;

  render();

  if (
    target === 'history' &&
    currentSession
  ) {
    loadSavedConversations();
  }
}

function startNewChat() {
  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي أولاً.');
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

function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  render();
}

function closeSidebar() {
  if (!sidebarOpen) return;

  sidebarOpen = false;
  render();
}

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
        currentSession = session || null;

        if (currentSession) {
          guestMessages = 0;

          localStorage.setItem(
            'kelma_guest_messages',
            '0'
          );

          if (
            page === 'login' ||
            page === 'register'
          ) {
            page = 'home';
          }

          const userId = currentSession.user.id;

          render();

          // تحميل المحادثات خارج مستمع Supabase
          setTimeout(async () => {
            if (
              currentSession?.user?.id === userId
            ) {
              await loadSavedConversations(false);

              if (
                currentSession?.user?.id === userId
              ) {
                render();
              }
            }
          }, 0);

        } else {
          savedConversations = [];
          messages = [];
          conversationHistory = [];
          currentConversationId = null;

          render();
        }
      });
    }

    // فحص الجلسة بعد تسجيل المستمع
    const { data, error } = await sb.auth.getSession();

    if (error) throw error;

    currentSession = data.session || currentSession || null;

    if (currentSession) {
      if (
        page === 'login' ||
        page === 'register'
      ) {
        page = 'home';
      }

      await loadSavedConversations(false);
    }

  } catch (error) {
    console.error('Auth error:', error);

    showNotice(
      'تعذر التحقق من الحساب: ' + error.message
    );
  }

  render();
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

  try {
    const { data, error } =
      await sb.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    currentSession = data.session;

    page = 'home';

    await loadSavedConversations(false);

    render();

    showNotice('تم تسجيل الدخول بنجاح.');

  } catch (error) {
    showNotice(
      'تعذر تسجيل الدخول: ' + error.message
    );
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
    showNotice(
      'تعذر إنشاء الحساب: ' + error.message
    );
  }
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
    showNotice(
      'تعذر تسجيل الدخول باستخدام Google: ' +
      error.message
    );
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

    currentSession = null;

    savedConversations = [];

    messages = [];
    conversationHistory = [];

    currentConversationId = null;

    selectedFiles = [];

    page = 'home';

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

  try {
    const { data, error } = await sb
      .from('conversations')
      .select('id,title,created_at,updated_at')
      .eq('user_id', getCurrentUserId())
      .order('updated_at', { ascending: false });

    if (error) throw error;

    savedConversations = data || [];

    if (
      shouldRender &&
      (page === 'history' || page === 'chat')
    ) {
      render();
    }

  } catch (error) {
    console.error('Load conversations:', error);
    showNotice('تعذر تحميل المحادثات.');
  }
}

async function saveConversation(userText, answer, files = []) {
  if (!currentSession || !sb) return;

  try {
    let conversationId = currentConversationId;

    if (!conversationId) {
      const title = String(userText || 'محادثة جديدة')
        .replace(/\s+/g, ' ')
        .slice(0, 55);

      const { data, error } = await sb
        .from('conversations')
        .insert({
          user_id: getCurrentUserId(),
          title: title || 'محادثة جديدة'
        })
        .select('id')
        .single();

      if (error) throw error;
      conversationId = data.id;
      currentConversationId = data.id;
    }

    const attachmentMetadata = [];
    const imageFiles = files.filter(file => file.type?.startsWith('image/'));
    const documentFiles = files.filter(file => !file.type?.startsWith('image/'));

    if (imageFiles.length) {
      const uploadedImages = await uploadImageAttachments(imageFiles, conversationId);
      attachmentMetadata.push(...uploadedImages);
      if (uploadedImages.some(item => item.uploadError)) {
        showNotice('تم حفظ المحادثة، لكن تعذر رفع صورة أو أكثر إلى التخزين.');
      }
    }

    for (const file of documentFiles) {
      attachmentMetadata.push({
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        icon: getAttachmentIcon(file)
      });
    }

    // لا نحفظ روابط المعاينة المؤقتة أو روابط التوقيع داخل قاعدة البيانات.
    const dbAttachments = attachmentMetadata.map(item => ({
      name: item.name,
      type: item.type,
      size: item.size,
      icon: item.icon,
      ...(item.path ? { path: item.path } : {})
    }));

    const { error: userError } = await sb
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: 'user',
        content: userText,
        attachments: dbAttachments
      });

    if (userError) throw userError;

    const { error: assistantError } = await sb
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: 'assistant',
        content: answer,
        attachments: []
      });

    if (assistantError) throw assistantError;

    // تحديث عناصر الرسالة الحالية بروابط معاينة مؤقتة/دائمة.
    const userMessage = [...messages].reverse().find(item => item.role === 'user' && item.content === userText);
    if (userMessage) {
      userMessage.attachments = await Promise.all(attachmentMetadata.map(async item => ({
        ...item,
        url: item.path ? await createSignedAttachmentUrl(item.path) : item.previewUrl || null
      })));
    }

    const { error: updateError } = await sb
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('user_id', getCurrentUserId());

    if (updateError) throw updateError;
    await loadSavedConversations(false);

  } catch (error) {
    console.error('Save error:', error);
    showNotice('وصل الرد لكن تعذر حفظ المحادثة: ' + error.message);
  }
}

async function openSavedConversation(id) {
  if (!currentSession || !sb) return;

  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي أولاً.');
    return;
  }

  try {
    const { data, error } = await sb
      .from('messages')
      .select('id,role,content,attachments,created_at')
      .eq('conversation_id', id)
      .order('created_at', { ascending: true });

    if (error) throw error;

    currentConversationId = id;

    messages = await Promise.all((data || []).map(async item => {
      const attachments = Array.isArray(item.attachments)
        ? await Promise.all(item.attachments.map(async attachment => ({
            ...attachment,
            url: attachment.path
              ? await createSignedAttachmentUrl(attachment.path)
              : null
          })))
        : [];

      return {
        id: item.id,
        role: item.role,
        content: item.content || '',
        attachments
      };
    }));

    conversationHistory = messages.map(item => ({
      role: item.role === 'assistant'
        ? 'model'
        : 'user',
      text: item.content
    }));

    selectedFiles = [];

    page = 'chat';
    sidebarOpen = false;

    render();

  } catch (error) {
    console.error(error);

    showNotice(
      'تعذر فتح المحادثة: ' + error.message
    );
  }
}

async function deleteSavedConversation(id) {
  if (!currentSession || !sb) return;

  if (!confirm('هل تريد حذف هذه المحادثة نهائياً؟')) {
    return;
  }

  try {
    const { error } = await sb
      .from('conversations')
      .delete()
      .eq('id', id)
      .eq('user_id', getCurrentUserId());

    if (error) throw error;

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
  if (!currentSession || !sb) return;

  const conversation = savedConversations.find(
    item => item.id === id
  );

  if (!conversation) return;

  const value = prompt(
    'اكتب الاسم الجديد:',
    conversation.title || ''
  );

  if (value === null) return;

  const title = value.trim();

  if (!title) {
    showNotice('اكتب اسماً صحيحاً.');
    return;
  }

  try {
    const { error } = await sb
      .from('conversations')
      .update({
        title: title.slice(0, 80),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('user_id', getCurrentUserId());

    if (error) throw error;

    await loadSavedConversations(false);

    render();

    showNotice('تم تغيير اسم المحادثة.');

  } catch (error) {
    showNotice(
      'تعذرت إعادة التسمية: ' + error.message
    );
  }
}

/* ==========================================
   10. البحث في المحادثات
========================================== */

function getFilteredConversations() {
  const query = conversationSearch
    .trim()
    .toLowerCase();

  return savedConversations.filter(item =>
    String(item.title || '')
      .toLowerCase()
      .includes(query)
  );
}

function renderSidebarConversationItems() {
  const conversations = getFilteredConversations();

  if (!conversations.length) {
    return `
      <div class="sidebar-empty">
        لا توجد محادثات محفوظة.
      </div>
    `;
  }

  return conversations.map(item => `
    <div class="sidebar-item">

      <button class="sidebar-item-open"
        onclick="openSavedConversation('${escapeHtml(item.id)}')">

        <span>▤</span>

        <span class="sidebar-item-title">
          ${escapeHtml(item.title || 'محادثة جديدة')}
        </span>

      </button>

      <div class="sidebar-item-menu">

        <button
          onclick="renameConversation('${escapeHtml(item.id)}')">
          ✎
        </button>

        <button
          onclick="deleteSavedConversation('${escapeHtml(item.id)}')">
          ×
        </button>

      </div>

    </div>
  `).join('');
}

function renderHistoryItems() {
  const conversations = getFilteredConversations();

  if (!conversations.length) {
    return `
      <p class="empty-state">
        لا توجد محادثات لعرضها.
      </p>
    `;
  }

  return conversations.map(item => `
    <div class="history-card">

      <button class="history-card-main"
        onclick="openSavedConversation('${escapeHtml(item.id)}')">

        <span class="history-icon">▤</span>

        <span>
          <strong>
            ${escapeHtml(item.title || 'محادثة جديدة')}
          </strong>

          <small>
            ${item.updated_at
              ? new Date(item.updated_at).toLocaleString('ar')
              : ''}
          </small>
        </span>

      </button>

      <div class="history-card-actions">

        <button
          onclick="renameConversation('${escapeHtml(item.id)}')">
          إعادة تسمية
        </button>

        <button
          onclick="deleteSavedConversation('${escapeHtml(item.id)}')">
          حذف
        </button>

      </div>

    </div>
  `).join('');
}

function setConversationSearch(value) {
  conversationSearch = value || '';

  const sidebarList = document.querySelector(
    '.sidebar-conversations'
  );

  const historyList = document.querySelector(
    '.history-list'
  );

  if (sidebarList) {
    sidebarList.innerHTML =
      renderSidebarConversationItems();
  }

  if (historyList) {
    historyList.innerHTML =
      renderHistoryItems();
  }
}

/* ==========================================
   11. الملفات والمرفقات
========================================== */

function createAttachmentPreview(file) {
  if (!file.type?.startsWith('image/')) return null;
  try {
    return URL.createObjectURL(file);
  } catch (error) {
    console.warn('Preview URL error:', error);
    return null;
  }
}

async function uploadImageAttachments(files, conversationId) {
  const uploaded = [];
  const userId = getCurrentUserId();

  for (const file of files.filter(item => item.type?.startsWith('image/'))) {
    const extension = (file.name.split('.').pop() || 'jpg')
      .toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const uniqueId = (window.crypto?.randomUUID)
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const path = `${userId}/${conversationId}/${uniqueId}.${extension}`;

    const { error } = await sb.storage
      .from('kelma-attachments')
      .upload(path, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false
      });

    if (error) {
      console.error('Attachment upload error:', error);
      uploaded.push({
        name: file.name,
        type: file.type,
        size: file.size,
        icon: getAttachmentIcon(file),
        previewUrl: createAttachmentPreview(file),
        uploadError: true
      });
      continue;
    }

    uploaded.push({
      name: file.name,
      type: file.type,
      size: file.size,
      icon: getAttachmentIcon(file),
      path
    });
  }

  return uploaded;
}

async function createSignedAttachmentUrl(path) {
  if (!path || !sb) return null;
  const { data, error } = await sb.storage
    .from('kelma-attachments')
    .createSignedUrl(path, 60 * 60);
  if (error) {
    console.error('Signed URL error:', error);
    return null;
  }
  return data?.signedUrl || null;
}

function renderMessageAttachments(attachments) {
  if (!Array.isArray(attachments) || !attachments.length) return '';

  return `
    <div class="message-attachments">
      ${attachments.map(item => {
        const imageUrl = item.url || item.previewUrl || '';
        if (item.type?.startsWith('image/') && imageUrl) {
          return `
            <a class="message-attachment-image" href="${escapeHtml(imageUrl)}" target="_blank" rel="noopener noreferrer">
              <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(item.name || 'صورة مرفقة')}" loading="lazy">
            </a>
          `;
        }
        return `
          <div class="message-attachment-file">
            <span>${escapeHtml(item.icon || '📄')}</span>
            <span>${escapeHtml(item.name || 'ملف مرفق')}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function getAttachmentIcon(file) {
  if (file.type?.startsWith('image/')) {
    return '🖼️';
  }

  if (file.name.toLowerCase().endsWith('.pdf')) {
    return '📕';
  }

  if (file.name.toLowerCase().endsWith('.docx')) {
    return '📘';
  }

  return '📄';
}

function addSelectedFiles(fileList) {
  for (const file of Array.from(fileList || [])) {
    if (selectedFiles.length >= MAX_FILES) {
      showNotice('يمكنك إرفاق 5 ملفات كحد أقصى.');
      break;
    }

    const allowed =
      /\.(jpg|jpeg|png|webp|pdf|docx|txt)$/i;

    if (!allowed.test(file.name)) {
      showNotice('نوع الملف غير مدعوم.');
      continue;
    }

    if (file.size > MAX_FILE_SIZE) {
      showNotice('حجم الملف أكبر من 15 MB.');
      continue;
    }

    const duplicate = selectedFiles.some(item =>
      item.name === file.name &&
      item.size === file.size
    );

    if (!duplicate) {
      if (file.type?.startsWith('image/')) {
        const previewUrl = createAttachmentPreview(file);
        if (previewUrl) attachmentPreviewUrls.set(file, previewUrl);
      }
      selectedFiles.push(file);
    }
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

          ${file.type?.startsWith('image/')
            ? `<img class="selected-attachment-preview" src="${escapeHtml(attachmentPreviewUrls.get(file) || '')}" alt="${escapeHtml(file.name)}">`
            : `<span class="attachment-icon">${getAttachmentIcon(file)}</span>`} 

          <div class="attachment-info">

            <span class="attachment-name">
              ${escapeHtml(file.name)}
            </span>

            <small>
              ${(file.size / 1024).toFixed(0)} KB
            </small>

          </div>

          <button
            type="button"
            class="attachment-remove"
            onclick="removeSelectedFile(${index})">
            ×
          </button>

        </div>
      `).join('')}

    </div>
  `;
}


function openFilePicker() {
  if (isSending) return;
  picker?.click();
}

function openCamera() {
  if (isSending) return;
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
    item.type.startsWith('image/')
  );

  for (const file of images) {
    result.push({
      name: file.name,
      mimeType: file.type,
      data: await fileToBase64(file)
    });
  }

  return result;
}

async function extractDocumentText(files, signal) {
  const documents = files.filter(file =>
    !file.type.startsWith('image/')
  );

  if (!documents.length) return '';

  const formData = new FormData();

  documents.forEach(file => {
    formData.append('files', file);
  });

  const response = await fetch(
    `${API_URL}/api/files/extract`,
    {
      method: 'POST',
      body: formData,
      signal
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.error || 'تعذر قراءة الملفات.'
    );
  }

  if (typeof result.text === 'string') {
    return result.text;
  }

  if (Array.isArray(result.files)) {
    return result.files.map(file =>
      `\n\n--- ${file.name || 'ملف'} ---\n${file.text || ''}`
    ).join('');
  }

  return '';
}

/* ==========================================
   12. تنسيق Markdown
========================================== */

function renderMarkdown(content) {
  let text = escapeHtml(content || '');

  text = text.replace(
    /```([\w-]*)\n?([\s\S]*?)```/g,
    (_, language, code) => `
      <div class="code-block">

        <div class="code-header">

          <span>
            ${escapeHtml(language || 'code')}
          </span>

          <button onclick="copyText(decodeURIComponent('${safeInlineValue(code)}'))">
            نسخ الكود
          </button>

        </div>

        <pre><code>${code}</code></pre>

      </div>
    `
  );

  text = text.replace(
    /`([^`]+)`/g,
    '<code class="inline-code">$1</code>'
  );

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
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, label, url) => {
      return `
        <a href="${url}"
          target="_blank"
          rel="noopener noreferrer">
          ${label}
        </a>
      `;
    }
  );

  text = text.replace(/\n/g, '<br>');

  return text;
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
    .message-attachment-file{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid rgba(255,255,255,.12);border-radius:10px;font-size:12px}
  `;
  document.head.appendChild(style);
})();

/* ==========================================
   13. عرض الرسائل
========================================== */

function renderMessages() {
  if (!messages.length && !isSending) {
    return `
      <div class="chat-empty-state">

        <div class="chat-empty-icon">✦</div>

        <h2>أهلاً بك! 👋</h2>

        <p>
          أنا Kelma AI، كيف أستطيع مساعدتك اليوم؟
        </p>

      </div>
    `;
  }

  return `
    <div class="messages-list" id="messagesList">

      ${messages.map((message, index) => `
        <article class="message-row
          ${message.role === 'user'
            ? 'user-row'
            : 'assistant-row'}">

          ${message.role === 'assistant'
            ? '<div class="assistant-mark">✦</div>'
            : ''}

          <div class="message-content-wrap">

            ${message.role === 'user'
              ? renderMessageAttachments(message.attachments)
              : ''}

            <div class="message-content">
              ${renderMarkdown(message.content)}
            </div>

            <div class="message-actions">

              <button
                onclick="copyText(decodeURIComponent('${safeInlineValue(message.content || '')}'))">
                نسخ
              </button>

              ${message.role === 'assistant'
                ? `
                  <button onclick="shareMessage(${index})">
                    مشاركة
                  </button>
                `
                : ''}

            </div>

          </div>

        </article>
      `).join('')}

      ${isSending ? `
        <div class="generation-status">

          <span>✦</span>

          <span>Kelma AI يكتب الآن...</span>

          <button onclick="stopGeneration()">
            إيقاف
          </button>

        </div>
      ` : ''}

    </div>
  `;
}

/* ==========================================
   14. إرسال الرسائل
========================================== */

async function sendPrompt(customPrompt) {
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
    'يرجى مراجعة الملفات المرفقة والإجابة عنها.';

  const previousHistory = [
    ...conversationHistory
  ];

  messages.push({
    role: 'user',
    content: messageText,

    attachments: files.map(file => ({
      name: file.name,
      type: file.type,
      size: file.size,
      icon: getAttachmentIcon(file),
      previewUrl: file.type?.startsWith('image/')
        ? (attachmentPreviewUrls.get(file) || createAttachmentPreview(file))
        : null
    }))
  });

  selectedFiles = [];

  isSending = true;

  const controller = new AbortController();

  requestController = controller;

  render();

  try {
    const images = await prepareImageAttachments(files);

    if (controller.signal.aborted) {
      throw new DOMException(
        'تم إيقاف الطلب',
        'AbortError'
      );
    }

    const attachmentsText =
      await extractDocumentText(
        files,
        controller.signal
      );

    if (controller.signal.aborted) {
      throw new DOMException(
        'تم إيقاف الطلب',
        'AbortError'
      );
    }

    const response = await fetch(
      `${API_URL}/api/chat`,
      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json'
        },

        signal: controller.signal,

        body: JSON.stringify({
          message: messageText,
          history: previousHistory,
          images,
          attachmentsText
        })
      }
    );

    const result = await response.json()
      .catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error ||
        `خطأ في الخادم (${response.status})`
      );
    }

    if (controller.signal.aborted) {
      throw new DOMException(
        'تم إيقاف الطلب',
        'AbortError'
      );
    }

    const answer =
      result.answer ||
      result.response ||
      result.message;

    if (!answer) {
      throw new Error('لم يصل رد من المساعد.');
    }

    messages.push({
      role: 'assistant',
      content: answer
    });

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

    if (currentSession) {
      await saveConversation(
        messageText,
        answer,
        files
      );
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
      console.error('Chat error:', error);

      messages.push({
        role: 'assistant',

        content:
          'عذراً، حدث خطأ أثناء معالجة طلبك.\n\n' +
          error.message
      });

      showNotice(
        error.message ||
        'تعذر الاتصال بالمساعد.'
      );
    }

  } finally {
    if (requestController === controller) {
      requestController = null;
      isSending = false;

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

function handleComposerKeydown(event) {
  if (
    event.key === 'Enter' &&
    !event.shiftKey &&
    !event.isComposing
  ) {
    event.preventDefault();

    sendPrompt();
  }
}

/* ==========================================
   15. المشاركة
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

/* ==========================================
   16. الإملاء الصوتي
========================================== */

function startVoiceInput() {
  if (isSending) return;

  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    showNotice(
      'الإملاء الصوتي غير مدعوم في هذا المتصفح.'
    );

    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = 'ar';
  recognition.interimResults = false;

  recognition.onresult = event => {
    const input =
      document.getElementById('messageInput');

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

  try {
    recognition.start();
  } catch {
    showNotice('تعذر تشغيل الإملاء الصوتي.');
  }
}

/* ==========================================
   17. القائمة الجانبية
========================================== */

function renderSidebar() {
  return `
    <div class="sidebar-backdrop
      ${sidebarOpen ? 'show' : ''}"
      onclick="closeSidebar()">
    </div>

    <aside class="sidebar
      ${sidebarOpen ? 'open' : ''}">

      <div class="sidebar-header">

        <div class="sidebar-brand">
          <span class="brand-symbol">✦</span>
          <span>Kelma AI</span>
        </div>

        <button class="sidebar-close"
          onclick="closeSidebar()">
          ×
        </button>

      </div>

      <button class="sidebar-new-chat"
        onclick="startNewChat()">
        ＋ محادثة جديدة
      </button>

      <div class="sidebar-search">

        <input
          id="conversationSearch"
          type="search"
          placeholder="ابحث في محادثاتك..."
          value="${escapeHtml(conversationSearch)}"
          oninput="setConversationSearch(this.value)">

      </div>

      <div class="sidebar-section-title">
        محادثاتك السابقة
      </div>

      <div class="sidebar-conversations">
        ${renderSidebarConversationItems()}
      </div>

      <div class="sidebar-footer">

        <button class="sidebar-footer-button"
          onclick="go('history')">
          ▤ سجل المحادثات
        </button>

        <button class="sidebar-footer-button"
          onclick="go('account')">
          ◉ حسابي
        </button>

        <button class="sidebar-footer-button"
          onclick="go('settings')">
          ⚙ الإعدادات
        </button>

      </div>

    </aside>
  `;
}

/* ==========================================
   18. الشريط العلوي
========================================== */

function renderTopbar() {
  return `
    <header class="topbar">

      <div class="topbar-right">

        <button class="menu-toggle"
          onclick="toggleSidebar()">
          ☰
        </button>

        <button class="topbar-logo"
          onclick="go('home')">

          <span>✦</span>
          <span>Kelma AI</span>

        </button>

      </div>

      <div class="topbar-left">

        ${currentSession
          ? `
            <button class="topbar-account"
              onclick="go('account')">
              حسابي
            </button>
          `
          : `
            <button class="topbar-login"
              onclick="go('login')">
              تسجيل الدخول
            </button>
          `}

      </div>

    </header>
  `;
}

/* ==========================================
   19. الصفحة الرئيسية
========================================== */

function renderHomePage() {
  return `
    <main class="home-page">

      <div class="home-content">

        <div class="home-logo">✦</div>

        <h1>
          مرحباً بك في
          <span>Kelma AI</span>
        </h1>

        <p>
          مساعدك الذكي للإجابة عن أسئلتك
          ومساعدتك في إنجاز أعمالك.
        </p>

        <button class="primary-button"
          onclick="startNewChat()">
          ابدأ محادثة جديدة ←
        </button>

        <div class="home-secondary-actions">

          ${currentSession
            ? `
              <button onclick="go('history')">
                محادثاتي السابقة
              </button>
            `
            : `
              <button onclick="go('login')">
                تسجيل الدخول
              </button>
            `}

        </div>

      </div>

    </main>
  `;
}

/* ==========================================
   20. تسجيل الدخول
========================================== */

function renderLoginPage() {
  return `
    <main class="auth-page">

      <div class="auth-card">

        <div class="auth-logo">✦</div>

        <h1>مرحباً بعودتك</h1>

        <p>
          سجّل الدخول لمتابعة محادثاتك.
        </p>

        <button class="google-login-button"
          onclick="signInWithGoogle()">

          <span>G</span>
          المتابعة باستخدام Google

        </button>

        <div class="auth-divider">
          <span>أو باستخدام البريد الإلكتروني</span>
        </div>

        <label for="loginEmail">
          البريد الإلكتروني
        </label>

        <input
          id="loginEmail"
          type="email"
          autocomplete="email"
          placeholder="name@example.com">

        <label for="loginPassword">
          كلمة المرور
        </label>

        <input
          id="loginPassword"
          type="password"
          autocomplete="current-password"
          placeholder="كلمة المرور">

        <button
          id="loginSubmit"
          class="primary-button auth-submit"
          onclick="signInWithEmail()">

          تسجيل الدخول

        </button>

        <p class="auth-switch">

          ليس لديك حساب؟

          <button onclick="go('register')">
            إنشاء حساب
          </button>

        </p>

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

        <div class="auth-logo">✦</div>

        <h1>أنشئ حسابك</h1>

        <p>
          ابدأ استخدام Kelma AI واحفظ محادثاتك.
        </p>

        <button class="google-login-button"
          onclick="signInWithGoogle()">

          <span>G</span>
          المتابعة باستخدام Google

        </button>

        <div class="auth-divider">
          <span>أو باستخدام البريد الإلكتروني</span>
        </div>

        <label for="registerEmail">
          البريد الإلكتروني
        </label>

        <input
          id="registerEmail"
          type="email"
          autocomplete="email"
          placeholder="name@example.com">

        <label for="registerPassword">
          كلمة المرور
        </label>

        <input
          id="registerPassword"
          type="password"
          autocomplete="new-password"
          placeholder="6 أحرف على الأقل">

        <label for="registerConfirmPassword">
          تأكيد كلمة المرور
        </label>

        <input
          id="registerConfirmPassword"
          type="password"
          autocomplete="new-password"
          placeholder="أعد كتابة كلمة المرور">

        <button
          class="primary-button auth-submit"
          onclick="signUpWithEmail()">

          إنشاء الحساب

        </button>

        <p class="auth-switch">

          لديك حساب بالفعل؟

          <button onclick="go('login')">
            تسجيل الدخول
          </button>

        </p>

      </div>

    </main>
  `;
}

/* ==========================================
   22. صفحة المحادثة
========================================== */


function renderChatPage() {
  const title = savedConversations.find(
    item => item.id === currentConversationId
  )?.title || 'محادثة جديدة';

  return `
    <main class="chat-page">

      <div class="chat-header">

        <div class="chat-header-info">
          <h2>${escapeHtml(title)}</h2>
          <span>Kelma AI</span>
        </div>

        <button
          class="new-chat-button"
          onclick="startNewChat()">
          ＋ محادثة جديدة
        </button>

      </div>

      <section
        class="chat-messages"
        id="chatMessages">

        ${renderMessages()}

      </section>

      <section class="chat-composer">

        ${renderSelectedAttachments()}

        <div class="composer-box">

          <textarea
            id="messageInput"
            placeholder="اكتب رسالتك هنا..."
            rows="1"
            onkeydown="handleComposerKeydown(event)">
          </textarea>

          <div class="composer-actions">

            <div class="composer-tools">

              <button
                onclick="openFilePicker()"
                title="إرفاق ملف">
                ＋
              </button>

              <button
                onclick="openCamera()"
                title="التقاط صورة">
                📷
              </button>

              <button
                onclick="startVoiceInput()"
                title="الإملاء الصوتي">
                🎙
              </button>

            </div>

            <button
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

/* ==========================================
   23. سجل المحادثات
========================================== */

function renderHistoryPage() {
  return `
    <main class="standard-page">

      <div class="page-heading">

        <h1>محادثاتي</h1>

        <p>
          استعرض محادثاتك السابقة وتابع من حيث توقفت.
        </p>

      </div>

      <div class="history-search">

        <input
          type="search"
          placeholder="ابحث عن محادثة..."
          value="${escapeHtml(conversationSearch)}"
          oninput="setConversationSearch(this.value)">

      </div>

      <div class="history-list">

        ${renderHistoryItems()}

      </div>

    </main>
  `;
}

/* ==========================================
   24. الحساب
========================================== */

function renderAccountPage() {
  return `
    <main class="standard-page">

      <div class="page-heading">

        <h1>حسابي</h1>

        <p>
          إدارة حسابك في Kelma AI.
        </p>

      </div>

      <div class="settings-card">

        <div class="account-avatar">
          👤
        </div>

        <div class="account-info">

          <strong>
            ${escapeHtml(
              currentSession?.user?.email || 'زائر'
            )}
          </strong>

          <small>
            ${currentSession
              ? 'حساب مسجل'
              : 'تستخدم التطبيق كزائر'}
          </small>

        </div>

        ${currentSession
          ? `
            <button
              class="danger-button"
              onclick="signOut()">
              تسجيل الخروج
            </button>
          `
          : `
            <button
              class="primary-button"
              onclick="go('login')">
              تسجيل الدخول
            </button>
          `}

      </div>

    </main>
  `;
}

/* ==========================================
   25. الإعدادات
========================================== */

function renderSettingsPage() {
  return `
    <main class="standard-page">

      <div class="page-heading">

        <h1>الإعدادات</h1>

        <p>
          إعدادات التطبيق وتجربة الاستخدام.
        </p>

      </div>

      <div class="settings-card">

        <div>

          <strong>Kelma AI</strong>

          <p>
            مساعدك الذكي العربي.
          </p>

        </div>

        <span class="settings-version">
          الإصدار الحالي
        </span>

      </div>

      <div class="settings-card">

        <div>

          <strong>الخصوصية</strong>

          <p>
            تُحفظ المحادثات المرتبطة بحسابك في قاعدة البيانات.
          </p>

        </div>

      </div>

    </main>
  `;
}

/* ==========================================
   26. صفحة المطور
========================================== */

function renderDeveloperPage() {
  return `
    <main class="standard-page">

      <div class="page-heading">

        <h1>عن المطور</h1>

        <p>
          معلومات عن مشروع Kelma AI.
        </p>

      </div>

      <div class="settings-card">

        <div>

          <strong>Kelma AI</strong>

          <p>
            مشروع مساعد ذكي يهدف إلى تقديم
            تجربة عربية سهلة وعملية.
          </p>

        </div>

      </div>

    </main>
  `;
}

/* ==========================================
   27. عرض التطبيق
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

  if (page === 'chat') {
    requestAnimationFrame(() => {
      const area = document.getElementById(
        'chatMessages'
      );

      if (area) {
        area.scrollTop = area.scrollHeight;
      }
    });
  }
}

/* ==========================================
   28. ربط الأحداث
========================================== */

if (picker) {
  picker.addEventListener('change', event => {
    addSelectedFiles(event.target.files);

    picker.value = '';
  });
}

cameraPicker.addEventListener(
  'change',
  event => {
    addSelectedFiles(event.target.files);

    cameraPicker.value = '';
  }
);

/* ==========================================
   29. تشغيل التطبيق
========================================== */

async function initApp() {
  render();

  if (sb) {
    await initAuth();
  } else {
    showNotice(
      'تعذر الاتصال بخدمة الحسابات.'
    );
  }
}

initApp();

/* ==========================================
   نهاية ملف KELMA AI
========================================== */
