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

// Use the same-origin Cloudflare Worker so API requests receive the signed guest proxy proof.
const API_URL = window.location.origin;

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

async function runDeveloperCodeScan() {
  if (!isDeveloperAdmin || developerCodeScanLoading) return;
  developerCodeScanLoading = true;
  developerCodeScanError = '';
  renderDeveloperPreservingScroll();
  try {
    const headers = await getApiAuthHeaders({
      'X-Developer-Panel-Token': developerPanelToken || '',
      'Content-Type': 'application/json'
    });
    const response = await fetch(API_URL + '/api/developer/code-scan', {
      method: 'POST', headers, cache: 'no-store', body: JSON.stringify({})
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر فحص ملفات المشروع.');
    developerCodeScanResult = result;
  } catch (error) {
    developerCodeScanError = error.message || 'تعذر الاتصال بخدمة فحص ملفات المشروع.';
  } finally {
    developerCodeScanLoading = false;
    if (page === 'developer') renderDeveloperPreservingScroll();
  }
}



async function runDeveloperRepairTokenCheck() {
  if (!isDeveloperAdmin || developerRepairTokenCheckLoading) return;
  developerRepairTokenCheckLoading = true;
  developerRepairTokenCheckError = '';
  developerRepairTokenCheckResult = null;
  renderDeveloperPreservingScroll();
  try {
    const headers = await getApiAuthHeaders({
      'X-Developer-Panel-Token': developerPanelToken || '',
      'Content-Type': 'application/json'
    });
    const response = await fetch(API_URL + '/api/developer/repair-token-check', {
      method: 'POST', headers, cache: 'no-store', body: JSON.stringify({})
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر التحقق من مفتاح GitHub.');
    developerRepairTokenCheckResult = result;
  } catch (error) {
    developerRepairTokenCheckError = error.message || 'تعذر الاتصال بخدمة التحقق من مفتاح GitHub.';
  } finally {
    developerRepairTokenCheckLoading = false;
    if (page === 'developer') renderDeveloperPreservingScroll();
  }
}


async function runDeveloperRepairWriteCheck() {
  if (!isDeveloperAdmin || developerRepairWriteCheckLoading) return;
  developerRepairWriteCheckLoading = true;
  developerRepairWriteCheckError = '';
  developerRepairWriteCheckResult = null;
  renderDeveloperPreservingScroll();
  try {
    const headers = await getApiAuthHeaders({
      'X-Developer-Panel-Token': developerPanelToken || '',
      'Content-Type': 'application/json'
    });
    const response = await fetch(API_URL + '/api/developer/repair-write-check', {
      method: 'POST', headers, cache: 'no-store', body: JSON.stringify({})
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok && response.status !== 207) {
      const diagnosticCode = typeof result.code === 'string' ? ' [' + result.code + ']' : '';
      throw new Error((result.error || 'لم ينجح اختبار صلاحية الكتابة.') + diagnosticCode);
    }
    developerRepairWriteCheckResult = result;
  } catch (error) {
    developerRepairWriteCheckError = error.message || 'تعذر الاتصال بخدمة اختبار صلاحية الكتابة.';
  } finally {
    developerRepairWriteCheckLoading = false;
    if (page === 'developer') renderDeveloperPreservingScroll();
  }
}



function prepareDeveloperRepairReport() {
  if (!isDeveloperAdmin || !developerCodeScanResult?.success) return;
  developerRepairReportOpen = true;
  renderDeveloperPreservingScroll();
}

function renderDeveloperRepairReportMarkup() {
  if (!developerRepairReportOpen) return '';
  const findings = Array.isArray(developerCodeScanResult?.findings) ? developerCodeScanResult.findings : [];
  const syntaxChecks = Array.isArray(developerCodeScanResult?.syntaxChecks) ? developerCodeScanResult.syntaxChecks : [];
  const failedSyntax = syntaxChecks.filter(item => item.passed === false);
  const securityReviewItems = findings.filter(item =>
    item.id === 'html-output-review' ||
    (item.type === 'security' && item.confirmedVulnerability !== true)
  );
  const confirmedVulnerabilities = findings.filter(item =>
    item.type === 'security' && item.confirmedVulnerability === true
  );
  const warningItems = findings.filter(item =>
    item.severity === 'warning' || item.type === 'warning'
  );
  const informationalItems = findings.filter(item =>
    item.severity === 'info' || item.type === 'coverage'
  );
  const reviewItems = findings.filter(item =>
    (item.severity === 'review' || item.severity === 'high') &&
    !securityReviewItems.includes(item) &&
    !warningItems.includes(item)
  );
  const rows = [
    ...failedSyntax.map(item => ({
      title: 'خطأ صياغة: ' + String(item.file || 'ملف غير محدد'),
      reason: 'فشل تحليل الملف نحوياً. يلزم فحص رسالة الخطأ والسياق قبل اختيار تعديل آمن.',
      category: 'خطأ يحتاج معالجة',
      finding: null
    })),
    ...findings.filter(item => item.severity === 'high' && !securityReviewItems.includes(item)).map(item => ({
      title: String(item.title || 'نتيجة عالية الأولوية'),
      reason: String(item.detail || item.recommendation || 'يلزم تحليل السبب قبل الإصلاح.'),
      category: 'أولوية عالية · تحقق مطلوب',
      finding: item
    })),
    ...securityReviewItems.map(item => ({
      title: String(item.title || 'ملاحظة أمنية تحتاج مراجعة'),
      reason: String(item.recommendation || 'تتبّع مصدر البيانات وسياق استخدامها قبل اعتماد أي تعديل.'),
      category: 'مراجعة أمنية · ليست ثغرة مؤكدة',
      finding: item
    })),
    ...warningItems.map(item => ({
      title: String(item.title || 'تحذير'),
      reason: String(item.detail || item.recommendation || 'يلزم التحقق من هذا التحذير.'),
      category: 'تحذير يحتاج تحققاً',
      finding: item
    })),
    ...reviewItems.map(item => ({
      title: String(item.title || 'نتيجة تحتاج مراجعة'),
      reason: String(item.recommendation || item.detail || 'لا يوجد إصلاح آلي موثوق محدد لهذه النتيجة.'),
      category: 'مراجعة يدوية',
      finding: item
    }))
  ];
  const htmlFinding = findings.find(item => item.id === 'html-output-review');
  const sinkDetails = Array.isArray(htmlFinding?.sinkDetails) ? htmlFinding.sinkDetails : [];
  const nonStaticSinkCount = sinkDetails.filter(item => item.assessment !== 'static_literal').length;
  const sinkMarkup = sinkDetails.length ? '<div class="developer-code-scan-findings"><h4>تحليل مواضع إدراج HTML (' + sinkDetails.length + ') · تحتاج تتبعاً أو تحققاً: ' + nonStaticSinkCount + '</h4>' + sinkDetails.map(item => {
    const context = Array.isArray(item.context) ? item.context : [];
    return '<article class="developer-code-scan-finding is-review"><div class="developer-code-scan-finding-top"><strong>' + escapeHtml(item.sink || 'موضع HTML') + ' · السطر ' + Number(item.line || 0) + '</strong><span>' + escapeHtml(item.assessmentLabel || 'مراجعة مطلوبة') + '</span></div>'
      + '<p>' + escapeHtml(item.assessmentLabel || 'يلزم تتبع القيمة حتى مصدرها') + '</p>'
      + '<small>مؤشرات أولية: ' + (item.templateInterpolation ? 'قالب ديناميكي' : 'لا يظهر قالب ديناميكي في السطر') + ' · ' + (item.dynamicSignals ? 'أسماء متغيرات ديناميكية محتملة' : 'لا تظهر أسماء متغيرات معروفة') + ' · ' + (item.escapeNearby ? 'عُثر على دالة ترميز قريبة' : 'لم يُعثر على دالة ترميز معروفة قرب الموضع') + '</small>'
      + '<pre class="developer-code-scan-context">' + context.map(row => escapeHtml(String(row.line) + ': ' + String(row.text || ''))).join('\n') + '</pre>'
      + '<p>' + escapeHtml(item.note || '') + '</p></article>';
  }).join('') + '</div>' : '';
  return '<section class="developer-code-scan-result developer-repair-report" aria-label="تقرير قابلية الإصلاح">'
    + '<div class="developer-code-scan-meta"><strong>تقرير الإصلاح داخل المساعد الذكي</strong><span>الحالة: تصنيف وتحليل فقط · دون تعديل ملفات</span></div>'
    + '<div class="developer-code-scan-summary"><div><b>0</b><span>إصلاحات آلية منفذة</span></div><div><b>' + failedSyntax.length + '</b><span>أخطاء صياغة</span></div><div><b>' + securityReviewItems.length + '</b><span>ملاحظات أمنية للمراجعة</span></div><div><b>' + warningItems.length + '</b><span>تحذيرات</span></div><div><b>' + informationalItems.length + '</b><span>ملاحظات معلوماتية</span></div></div>'
    + '<p class="developer-code-scan-note">' + (confirmedVulnerabilities.length
      ? 'عدد الثغرات المؤكدة وفق نتائج الفحص: ' + confirmedVulnerabilities.length + '. يجب مراجعة الدليل قبل اعتماد الإصلاح.'
      : 'لم يرصد هذا الفحص المحدود ثغرات مؤكدة. هذا لا يثبت خلو المشروع من الثغرات.') + '</p>'
    + (rows.length ? '<div class="developer-code-scan-findings">' + rows.map(item => '<article class="developer-code-scan-finding is-review"><div class="developer-code-scan-finding-top"><strong>' + escapeHtml(item.title) + '</strong><span>' + escapeHtml(item.category) + '</span></div><p>' + escapeHtml(item.reason) + '</p></article>').join('') + '</div>' : '<div class="developer-code-scan-clear"><strong>لا توجد نتائج تحتاج معالجة أو مراجعة ضمن القواعد الحالية.</strong><p>تظل نتيجة الفحص محدودة بالقواعد والملفات التي تم تحليلها.</p></div>')
    + sinkMarkup
    + '<p class="developer-code-scan-note">المقاطع المعروضة سياق محدود وليست تحليلاً كاملاً لتدفق البيانات. وجود دالة ترميز قريبة لا يثبت أنها عالجت القيمة نفسها؛ وعدم ظهورها لا يثبت وجود ثغرة. لا تُنفّذ إصلاحات تلقائية في هذه المرحلة.</p>'
    + '<button type="button" class="developer-copilot-repair-open" onclick="developerRepairReportOpen = false; renderDeveloperPreservingScroll()">إغلاق تقرير الإصلاح</button>'
    + '</section>';
}
function renderDeveloperRepairTokenCheckMarkup() {
  if (developerRepairTokenCheckLoading) {
    return '<div class="developer-code-scan-result"><p>جارٍ التحقق من مفتاح GitHub والوصول إلى فرع الاختبار…</p></div>';
  }
  if (developerRepairTokenCheckError) {
    return '<div class="developer-code-scan-result is-error"><strong>تعذر التحقق من المفتاح</strong><p>' + escapeHtml(developerRepairTokenCheckError) + '</p></div>';
  }
  const result = developerRepairTokenCheckResult;
  if (!result?.success) return '';
  return '<div class="developer-code-scan-result"><div class="developer-code-scan-meta"><strong>اتصال GitHub مؤكد</strong><span>قراءة فقط · دون أي تعديل</span></div>'
    + '<p>تم التحقق من وصول المفتاح إلى المستودع وفرع الاختبار.</p>'
    + '<div class="developer-code-scan-checks"><span class="is-good">✓ ' + escapeHtml(result.repository || '') + '</span><span class="is-good">✓ ' + escapeHtml(result.branch || '') + '</span><span>Commit: ' + escapeHtml(String(result.commitSha || '').slice(0, 12)) + '</span></div>'
    + '<p class="developer-code-scan-note">هذا الاختبار يؤكد المصادقة والوصول للقراءة فقط. لا يختبر صلاحية Contents: Read and write، لذلك لن يفعّل زر اعتماد الإصلاح.</p></div>';
}

function renderDeveloperRepairWriteCheckMarkup() {
  if (developerRepairWriteCheckLoading) {
    return '<div class="developer-code-scan-result"><p>جارٍ اختبار الكتابة على فرع مؤقت ثم حذفه…</p></div>';
  }
  if (developerRepairWriteCheckError) {
    return '<div class="developer-code-scan-result is-error"><strong>لم يكتمل اختبار الكتابة</strong><p>' + escapeHtml(developerRepairWriteCheckError) + '</p></div>';
  }
  const result = developerRepairWriteCheckResult;
  if (!result) return '';
  if (result.cleanupSucceeded === false) {
    return '<div class="developer-code-scan-result is-error"><strong>تم إثبات صلاحية الكتابة، لكن التنظيف لم يكتمل</strong><p>' + escapeHtml(result.warning || 'يجب حذف الفرع المؤقت يدوياً: ' + (result.temporaryBranch || '')) + '</p></div>';
  }
  if (result.success && result.writePermissionVerified && result.cleanupSucceeded) {
    return '<div class="developer-code-scan-result"><div class="developer-code-scan-meta"><strong>صلاحية الكتابة مؤكدة</strong><span>تم حذف الفرع المؤقت بنجاح</span></div><p>نجح إنشاء ملف اختبار وقراءته على فرع مؤقت، ثم حذف الفرع. لم يتم تعديل auth-integration أو main.</p></div>';
  }
  return '<div class="developer-code-scan-result is-error"><strong>صلاحية الكتابة غير مؤكدة</strong><p>لم ينجح الاختبار. بقيت آلية اعتماد الإصلاح معطلة.</p></div>';
}


function renderDeveloperCodeScanMarkup() {
  if (developerCodeScanLoading) {
    return '<div class="developer-code-scan-result"><p>جارٍ قراءة لقطة فرع التطوير وفحص الملفات المحددة…</p></div>';
  }
  if (developerCodeScanError) {
    return '<div class="developer-code-scan-result is-error"><strong>تعذر إكمال الفحص</strong><p>' + escapeHtml(developerCodeScanError) + '</p></div>';
  }
  const result = developerCodeScanResult;
  if (!result?.success) return '';
  const summary = result.summary || {};
  const checks = Array.isArray(result.syntaxChecks) ? result.syntaxChecks : [];
  const checkedFiles = Array.isArray(result.filesChecked) ? result.filesChecked : checks.map(item => item.file);
  const findings = Array.isArray(result.findings) ? result.findings : [];
  const findingMarkup = findings.length ? findings.map(item => {
    const severity = item.severity === 'high' ? 'high' : item.severity === 'review' ? 'review' : 'info';
    const severityLabel = severity === 'high' ? 'يتطلب إصلاحاً' : severity === 'review' ? 'مراجعة يدوية' : 'ملاحظة تغطية';
    const location = item.lines?.length ? 'الأسطر: ' + item.lines.join('، ') : item.line ? 'السطر: ' + item.line : 'الموضع: الملف بالكامل';
    return '<article class="developer-code-scan-finding is-' + severity + '"><div class="developer-code-scan-finding-top"><strong>' + escapeHtml(item.title || 'نتيجة الفحص') + '</strong><span>' + severityLabel + '</span></div><small>' + escapeHtml(item.file || '') + ' · ' + escapeHtml(location) + '</small><p>' + escapeHtml(item.detail || '') + '</p><p><b>الخطوة المقترحة:</b> ' + escapeHtml(item.recommendation || '') + '</p></article>';
  }).join('') : '<div class="developer-code-scan-clear"><strong>لم يرصد الفحص المحدود أخطاء ضمن القواعد التي شغّلها.</strong><p>هذا لا يثبت خلو المشروع من الثغرات.</p></div>';
  return '<div class="developer-code-scan-result"><div class="developer-code-scan-meta"><strong>نتيجة فحص المصدر</strong><span>الفرع: ' + escapeHtml(result.branch || '') + '</span><span>Commit: ' + escapeHtml(String(result.commitSha || '').slice(0, 12)) + '</span></div>'
    + '<div class="developer-code-scan-summary"><div><b>' + Number(summary.filesChecked || 0) + '</b><span>ملفات مفحوصة</span></div><div><b>' + Number(summary.syntaxPassed || 0) + '</b><span>فحوصات صياغة ناجحة</span></div><div><b>' + Number(summary.syntaxFailed || 0) + '</b><span>أخطاء صياغة</span></div><div><b>' + Number(summary.manualReviewItems || 0) + '</b><span>تحتاج مراجعة</span></div></div>'
    + '<div class="developer-code-scan-checks" aria-label="ملفات المصدر التي تمت قراءتها">' + checkedFiles.map(file => '<span class="is-good">✓ ' + escapeHtml(file) + '</span>').join('') + '</div>'
    + '<small class="developer-code-scan-note">فحوصات الصياغة نُفذت على الملفات القابلة للتحليل فقط:</small>'
    + '<div class="developer-code-scan-checks" aria-label="نتائج فحوصات الصياغة">' + checks.map(item => '<span class="' + (item.passed ? 'is-good' : 'is-bad') + '">' + (item.passed ? '✓ ' : '✕ ') + escapeHtml(item.file) + '</span>').join('') + '</div>'
    + findingMarkup + '<small class="developer-code-scan-note">' + escapeHtml(result.coverageNote || '') + '</small></div>';
}

async function loadDeveloperDiagnostics() {
  if (!isDeveloperAdmin || developerDiagnosticsLoading) return;
  developerDiagnosticsLoading = true;
  renderDeveloperPreservingScroll();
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
    await loadDeveloperEarlyWarningHistory();
  } catch (error) {
    developerDiagnostics = { ok: false, error: error.message || 'تعذر الاتصال بالخادم.' };
  } finally {
    developerDiagnosticsLoading = false;
    if (page === 'developer') renderDeveloperPreservingScroll();
  }
}

async function loadDeveloperEarlyWarningHistory() {
  if (!isDeveloperAdmin || !developerPanelToken) return;
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/early-warnings', { method: 'GET', headers, cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'تعذر تحميل سجل الإشارات.');
    developerEarlyWarningHistory = Array.isArray(result.items) ? result.items : [];
    developerEarlyWarningHistoryStats = result.stats && typeof result.stats === 'object' ? result.stats : {
      totalCount: developerEarlyWarningHistory.length,
      activeCount: developerEarlyWarningHistory.filter(item => item.is_active).length,
      disappearedCount: developerEarlyWarningHistory.filter(item => !item.is_active).length,
      reappearedCount: developerEarlyWarningHistory.filter(item => Number(item.reappearance_count) > 0).length
    };
    developerEarlyWarningHistoryLoaded = true;
  } catch (error) { console.warn('Early warning history load failed:', error); }
}

async function syncDeveloperEarlyWarningHistory(signals, checkedAt) {
  if (!isDeveloperAdmin || !developerPanelToken || !checkedAt || developerEarlyWarningSyncInFlight || developerEarlyWarningSyncKey === checkedAt) return;
  developerEarlyWarningSyncKey = checkedAt;
  developerEarlyWarningSyncInFlight = true;
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/early-warnings/sync', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        warnings: (Array.isArray(signals) ? signals : []).map(item => ({
          title: item.title,
          detail: item.detail,
          recommendation: item.action
        }))
      }),
      cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'تعذر حفظ سجل الإشارات.');
    developerEarlyWarningHistory = Array.isArray(result.items) ? result.items : [];
    developerEarlyWarningHistoryStats = result.stats && typeof result.stats === 'object' ? result.stats : {
      totalCount: developerEarlyWarningHistory.length,
      activeCount: developerEarlyWarningHistory.filter(item => item.is_active).length,
      disappearedCount: developerEarlyWarningHistory.filter(item => !item.is_active).length,
      reappearedCount: developerEarlyWarningHistory.filter(item => Number(item.reappearance_count) > 0).length
    };
    developerEarlyWarningHistoryLoaded = true;
    if (page === 'developer') renderDeveloperPreservingScroll();
  } catch (error) {
    developerEarlyWarningSyncKey = '';
    console.warn('Early warning history sync failed:', error);
  } finally {
    developerEarlyWarningSyncInFlight = false;
  }
}

function filterDeveloperAlertRecords() {
  const root = document.querySelector('#view .developer-page');
  if (!root) return;
  const query = String(root.querySelector('[data-alert-search]')?.value || '').trim().toLocaleLowerCase('ar');
  const status = root.querySelector('[data-alert-status-filter]')?.value || 'all';
  const priority = root.querySelector('[data-alert-priority-filter]')?.value || 'all';
  const rows = Array.from(root.querySelectorAll('[data-developer-alert-record]'));
  let visible = 0;
  rows.forEach(row => {
    const matches = (!query || String(row.dataset.search || '').includes(query))
      && (status === 'all' || row.dataset.status === status)
      && (priority === 'all' || row.dataset.priority === priority);
    row.hidden = !matches;
    if (matches) visible++;
  });
  const count = root.querySelector('[data-alert-filter-count]');
  if (count) count.textContent = visible + ' من ' + rows.length + ' سجل';
  const empty = root.querySelector('[data-alert-filter-empty]');
  if (empty) empty.hidden = visible !== 0 || rows.length === 0;
}

function resetDeveloperAlertFilters() {
  const root = document.querySelector('#view .developer-page');
  if (!root) return;
  const search = root.querySelector('[data-alert-search]');
  const status = root.querySelector('[data-alert-status-filter]');
  const priority = root.querySelector('[data-alert-priority-filter]');
  if (search) search.value = '';
  if (status) status.value = 'all';
  if (priority) priority.value = 'all';
  filterDeveloperAlertRecords();
}

function sortDeveloperAlertRecords() {
  const root = document.querySelector('#view .developer-page');
  const list = root?.querySelector('.developer-alert-records');
  const select = root?.querySelector('[data-alert-sort]');
  if (!list || !select) return;
  const rows = Array.from(list.querySelectorAll('[data-developer-alert-record]'));
  const mode = select.value || 'newest';
  const priorityRank = { high: 0, medium: 1, info: 2 };
  rows.sort((a, b) => {
    const aDate = Date.parse(a.dataset.lastSeen || '') || 0;
    const bDate = Date.parse(b.dataset.lastSeen || '') || 0;
    if (mode === 'oldest') return aDate - bDate;
    if (mode === 'priority') return (priorityRank[a.dataset.priority] ?? 3) - (priorityRank[b.dataset.priority] ?? 3) || bDate - aDate;
    if (mode === 'unresolved') {
      const rank = { new: 0, reviewing: 1, resolved: 2 };
      return (rank[a.dataset.status] ?? 3) - (rank[b.dataset.status] ?? 3) || bDate - aDate;
    }
    return bDate - aDate;
  });
  rows.forEach(row => list.appendChild(row));
}

function exportDeveloperAlertRecords() {
  const root = document.querySelector('#view .developer-page');
  const list = root?.querySelector('.developer-alert-records');
  if (!root || !list) return;
  const visibleKeys = new Set(
    Array.from(list.querySelectorAll('[data-developer-alert-record]'))
      .filter(row => !row.hidden)
      .map(row => row.dataset.alertKey)
      .filter(Boolean)
  );
  const records = developerAlertRecords.filter(record => visibleKeys.has(record.alert_key));
  if (!records.length) {
    showNotice('لا توجد تنبيهات ظاهرة لتصديرها. غيّر الفلاتر أولاً.');
    return;
  }
  const keys = new Set(records.map(record => record.alert_key));
  const payload = {
    product: 'Kelma AI',
    report: 'Developer Alert Records',
    exportedAt: new Date().toISOString(),
    exportedCount: records.length,
    note: 'يتضمن هذا التقرير التنبيهات الظاهرة بعد تطبيق البحث والفلاتر، ولا يتضمن بيانات المستخدمين أو أسرار الخدمات.',
    records: records.map(record => ({
      alertKey: record.alert_key,
      title: record.title,
      service: record.service,
      priority: record.priority,
      status: record.status,
      detail: record.detail,
      recommendation: record.recommendation,
      metric: record.metric,
      isActive: record.is_active,
      firstSeen: record.first_seen,
      lastSeen: record.last_seen,
      resolvedAt: record.resolved_at,
      statusHistory: developerAlertHistory
        .filter(entry => entry.alert_key === record.alert_key)
        .map(entry => ({
          previousStatus: entry.previous_status,
          newStatus: entry.new_status,
          changedAt: entry.changed_at
        }))
    }))
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'kelma-ai-alerts-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showNotice('تم تصدير ' + records.length + ' تنبيه بصيغة JSON.');
}

function getEffectiveDeveloperAlertStatus(record) {
  const status = ['new', 'reviewing', 'resolved'].includes(record?.status) ? record.status : 'new';
  return record?.is_active === true && status === 'resolved' ? 'new' : status;
}

function getDeveloperAlertService(item) {
  const title = String(item?.title || '');
  return /ذكاء اصطناعي|المزوّد/i.test(title) ? 'مزوّد الذكاء الاصطناعي'
    : /ذاكرة/i.test(title) ? 'ذاكرة الخادم'
    : /بحث/i.test(title) ? 'البحث المباشر'
    : /فحص|تنفيذ|نجاح/i.test(title) ? 'فحوصات النظام'
    : 'خادم التطبيق';
}

async function fetchDeveloperAlertRecords() {
  const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken || '' });
  const response = await fetch(API_URL + '/api/developer/alerts', { method: 'GET', headers, cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (response.status === 423) {
    developerPanelToken = null;
    developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
    page = 'developer-lock';
    developerDiagnostics = null;
    return false;
  }
  if (!response.ok) throw new Error(result.error || 'تعذر تحميل سجل التنبيهات.');
  developerAlertRecords = Array.isArray(result.items) ? result.items : [];
  developerAlertHistory = Array.isArray(result.history) ? result.history : [];
  developerAlertRecordsLoaded = true;
  developerAlertSyncError = '';
  return true;
}

async function syncDeveloperAlertRecords(alerts) {
  if (!isDeveloperAdmin || !developerPanelToken || !developerDiagnostics?.ok || developerAlertSyncInFlight) return;
  const payload = (Array.isArray(alerts) ? alerts : []).map(item => ({
    priority: item.priority,
    title: item.title,
    detail: item.detail,
    recommendation: item.recommendation,
    metric: item.metric || '',
    service: getDeveloperAlertService(item)
  }));
  const signature = JSON.stringify(payload);
  if (developerAlertRecordsLoaded && signature === developerAlertSyncKey) return;
  developerAlertSyncInFlight = true;
  developerAlertSyncKey = signature;
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken, 'Content-Type': 'application/json' });
    const response = await fetch(API_URL + '/api/developer/alerts/sync', {
      method: 'POST', headers, cache: 'no-store', body: JSON.stringify({ alerts: payload })
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر حفظ حالة التنبيهات.');
    developerAlertRecords = Array.isArray(result.items) ? result.items : [];
    developerAlertHistory = Array.isArray(result.history) ? result.history : [];
    developerAlertRecordsLoaded = true;
    developerAlertSyncError = '';
  } catch (error) {
    developerAlertSyncKey = '';
    developerAlertSyncError = error.message || 'تعذر مزامنة التنبيهات.';
  } finally {
    developerAlertSyncInFlight = false;
    if (page === 'developer') renderDeveloperPreservingScroll();
  }
}

function renderDeveloperPreservingScroll() {
  const root = document.querySelector('#view .developer-page');
  const rootScrollTop = root?.scrollTop || 0;
  const windowScrollY = window.scrollY || window.pageYOffset || 0;
  render();
  requestAnimationFrame(() => {
    const nextRoot = document.querySelector('#view .developer-page');
    if (nextRoot) nextRoot.scrollTop = rootScrollTop;
    window.scrollTo(0, windowScrollY);
  });
}

async function updateDeveloperAlertStatus(alertKey, status) {
  if (!/^[a-f0-9]{64}$/i.test(String(alertKey || '')) || !['new', 'reviewing', 'resolved'].includes(status) || developerAlertUpdatingKey) return;
  developerAlertUpdatingKey = alertKey;
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken || '', 'Content-Type': 'application/json' });
    const response = await fetch(API_URL + '/api/developer/alerts/' + encodeURIComponent(alertKey), {
      method: 'PATCH', headers, cache: 'no-store', body: JSON.stringify({ status })
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر تحديث حالة التنبيه.');
    await fetchDeveloperAlertRecords();
    showNotice('تم تحديث حالة التنبيه وحفظ التغيير في السجل.');
  } catch (error) {
    showNotice(error.message || 'تعذر تحديث حالة التنبيه.');
  } finally {
    developerAlertUpdatingKey = null;
    if (page === 'developer') renderDeveloperPreservingScroll();
  }
}

async function createDeveloperTestAlert() {
  if (!isDeveloperAdmin || !developerPanelToken || developerAlertUpdatingKey) return;
  developerAlertUpdatingKey = 'creating-test';
  renderDeveloperPreservingScroll();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken, 'Content-Type': 'application/json' });
    const response = await fetch(API_URL + '/api/developer/alerts/test', {
      method: 'POST', headers, cache: 'no-store', body: JSON.stringify({})
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر إنشاء التنبيه التجريبي.');
    await fetchDeveloperAlertRecords();
    showNotice('تم إنشاء التنبيه التجريبي. يمكنك الآن اختبار حالات المتابعة.');
  } catch (error) {
    showNotice(error.message || 'تعذر إنشاء التنبيه التجريبي.');
  } finally {
    developerAlertUpdatingKey = null;
    if (page === 'developer') renderDeveloperPreservingScroll();
  }
}

async function deleteDeveloperTestAlert(alertKey) {
  const record = developerAlertRecords.find(item => item.alert_key === alertKey);
  if (!record || record.service !== 'اختبار نظام التنبيهات' || record.title !== 'اختبار نظام التنبيهات') return;
  const confirmed = await showKelmaDeleteConfirm({
    title: 'حذف التنبيه التجريبي؟',
    description: 'سيُحذف سجل الاختبار وتغييرات حالته فقط. لن تتأثر التنبيهات التشغيلية.',
    confirmText: 'حذف الاختبار'
  });
  if (!confirmed) return;
  developerAlertUpdatingKey = alertKey;
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken || '' });
    const response = await fetch(API_URL + '/api/developer/alerts/test/' + encodeURIComponent(alertKey), {
      method: 'DELETE', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر حذف التنبيه التجريبي.');
    await fetchDeveloperAlertRecords();
    showNotice('تم حذف التنبيه التجريبي وسجل تغيير حالته.');
  } catch (error) {
    showNotice(error.message || 'تعذر حذف التنبيه التجريبي.');
  } finally {
    developerAlertUpdatingKey = null;
    if (page === 'developer') renderDeveloperPreservingScroll();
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


async function runDeveloperProviderRecoveryTest() {
  if (developerProviderRecoveryTestLoading || !isDeveloperAdmin || !developerPanelToken) return;
  developerProviderRecoveryTestLoading = true;
  developerProviderRecoveryTestResult = null;
  renderDeveloperPreservingScroll();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/test-provider-recovery', { method: 'POST', headers, cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      developerProviderRecoveryTestResult = null;
      return;
    }
    if (!response.ok) throw new Error(result.error || 'فشل اختبار استعادة Gemini.');
    developerProviderRecoveryTestResult = {
      success: true, fallbackModel: result.fallbackModel, recoveryModel: result.recoveryModel,
      responseTimeMs: result.responseTimeMs, testedAt: result.testedAt, note: result.note
    };
    await loadDeveloperDiagnostics();
  } catch (error) {
    developerProviderRecoveryTestResult = { success: false, error: error.message || 'تعذر اختبار استعادة Gemini.' };
  } finally {
    developerProviderRecoveryTestLoading = false;
    if (page === 'developer') renderDeveloperPreservingScroll();
  }
}

async function runDeveloperAiTest() {
  if (developerAiTestLoading || !isDeveloperAdmin || !developerPanelToken) return;
  developerAiTestLoading = true;
  developerAiTestResult = null;
  renderDeveloperPreservingScroll();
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
    if (page === 'developer') renderDeveloperPreservingScroll();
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
let developerCodeScanLoading = false;
let developerCodeScanResult = null;
let developerCodeScanError = '';
let developerRepairTokenCheckLoading = false;
let developerRepairTokenCheckResult = null;
let developerRepairTokenCheckError = '';
let developerRepairWriteCheckLoading = false;
let developerRepairWriteCheckResult = null;
let developerRepairWriteCheckError = '';
let developerRepairReportOpen = false;
let developerPanelToken = null;
let developerUnlockLoading = false;
let developerUnlockError = '';
let developerAiTestLoading = false;
let developerAiTestResult = null;
let developerGroqTestLoading = false;
let developerGroqTestResult = null;
let developerGroqFallbackTestLoading = false;
let developerGroqFallbackTestResult = null;
let developerProviderRecoveryTestLoading = false;
let developerProviderRecoveryTestResult = null;
let developerFeedback = null;
let developerFeedbackLoading = false;
let developerFeedbackCategory = 'all';
let developerFeedbackStatus = 'all';
let developerFeedbackUpdating = null;
let developerAlertRecords = [];
let developerEarlyWarningHistory = [];
let developerEarlyWarningHistoryStats = { totalCount: 0, activeCount: 0, disappearedCount: 0, reappearedCount: 0 };
let developerEarlyWarningHistoryLoaded = false;
let developerEarlyWarningSyncKey = '';
let developerEarlyWarningSyncInFlight = false;
let developerEarlyWarningTestLoading = false;
let developerEarlyWarningTestResult = null;
let developerAlertHistory = [];
let developerAlertRecordsLoaded = false;
let developerAlertSyncKey = '';
let developerAlertSyncInFlight = false;
let developerAlertUpdatingKey = null;
let developerAlertSyncError = '';

let page = 'chat';
let pageHistory = [];
let agencyGoal = '';
let agencyBusy = false;
let agencyError = '';
let agencyResult = null;
let agencyController = null;
let developerReturnPage = null;
let settingsSection = 'main';
let settingsSectionHistory = [];
let sidebarAppearanceReturn = null;
const LAST_PAGE_KEY = 'kelma_last_page';
const LAST_CONVERSATION_KEY = 'kelma_last_conversation';
const LAST_SETTINGS_SECTION_KEY = 'kelma_last_settings_section';
const LAST_PROJECT_KEY = 'kelma_last_project';

let messages = [];
let conversationHistory = [];
let savedConversations = [];
let kelmaProjects = [];
let activeProjectId = null;
let projectsLoading = false;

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
function getSmartMemoryStorageKey() {
  const userId = getCurrentUserId();
  return userId ? `${KELMA_MEMORY_KEY}:${userId}` : KELMA_MEMORY_KEY;
}
function getSmartMemoryConsentStorageKey() {
  const userId = getCurrentUserId();
  return userId ? `${KELMA_MEMORY_CONSENT_KEY}:${userId}` : KELMA_MEMORY_CONSENT_KEY;
}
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
  const consent = includePersonalMemory && safeGetItem(getSmartMemoryConsentStorageKey()) === 'true';
  const memory = consent ? (safeGetItem(getSmartMemoryStorageKey()) || '').trim().slice(0, 3000) : '';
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
    safeSetItem(getSmartMemoryConsentStorageKey(), 'false');
    safeSetItem(getSmartMemoryStorageKey(), '');
    showNotice('تم إيقاف الذاكرة ومسح الملاحظات المحلية.');
  } else {
    safeSetItem(getSmartMemoryConsentStorageKey(), 'true');
    safeSetItem(getSmartMemoryStorageKey(), note.slice(0, 3000));
    showNotice('تم حفظ الملاحظات محلياً على هذا الجهاز.');
  }
  render();
}
function clearSmartMemory() {
  safeSetItem(getSmartMemoryStorageKey(), '');
  safeSetItem(getSmartMemoryConsentStorageKey(), 'false');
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
  if (['chat','history','archived','account','settings','developer','agency'].includes(page)) {
    safeSetItem(LAST_PAGE_KEY, page);
    safeSetItem(LAST_SETTINGS_SECTION_KEY, page === 'settings' ? (settingsSection || 'main') : (safeGetItem(LAST_SETTINGS_SECTION_KEY) || 'main'));
    safeSetItem(LAST_PROJECT_KEY, activeProjectId || '');
    safeSetItem(LAST_CONVERSATION_KEY, page === 'chat' ? (currentConversationId || '') : (safeGetItem(LAST_CONVERSATION_KEY) || ''));
  }
}

async function restoreNavigationState() {
  if (safeGetItem('kelma_restore_last_page') === 'false') return false;
  const remembered = safeGetItem(LAST_PAGE_KEY);
  if (!['chat','history','archived','account','settings','developer','agency'].includes(remembered)) return false;
  if ((remembered === 'history' || remembered === 'archived') && !currentSession) { page = 'chat'; return false; }
  page = remembered;
  if (remembered === 'settings') {
    const rememberedSection = safeGetItem(LAST_SETTINGS_SECTION_KEY) || 'main';
    settingsSection = /^[a-z0-9_-]{1,48}$/i.test(rememberedSection) ? rememberedSection : 'main';
  }
  if (remembered === 'chat') {
    const rememberedProject = safeGetItem(LAST_PROJECT_KEY);
    activeProjectId = rememberedProject && kelmaProjects.some(project => project.id === rememberedProject)
      ? rememberedProject : null;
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
  // Guest quota resets at midnight in the server's canonical Asia/Amman timezone.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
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

// حدّث عداد التبويبات الأخرى عندما تتغير الحصة المحفوظة في هذا المتصفح.
window.addEventListener('storage', event => {
  if (event.key !== GUEST_USAGE_KEY && event.key !== 'kelma_guest_messages') return;
  if (currentSession) return;
  const previousCount = guestMessages;
  guestMessages = readGuestDailyUsage();
  if (guestMessages !== previousCount && page === 'chat') render();
});

// مزامنة العداد المحلي مع الحصة التي أكدها الخادم.
// في SSE تُرسل الترويسات قبل تثبيت الحجز؛ نضيف الرسالة بعد حدث done فقط.
function syncGuestQuotaFromResponse(response, completedQuota = null) {
  if (currentSession) return false;
  const quotaDate = String(completedQuota?.usageDate || '');
  const quotaUsed = completedQuota?.usedCount;
  if (/^\d{4}-\d{2}-\d{2}$/.test(quotaDate) &&
      Number.isInteger(Number(quotaUsed)) &&
      Number(quotaUsed) >= 0 && Number(quotaUsed) <= GUEST_MESSAGE_LIMIT &&
      quotaDate === getLocalDateKey()) {
    guestMessages = Number(quotaUsed);
    saveGuestDailyUsage();
    return true;
  }
  if (!response?.headers) return false;
  const serverDate = String(response.headers.get('X-Kelma-Guest-Quota-Date') || '');
  const usedHeader = response.headers.get('X-Kelma-Guest-Quota-Used');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(serverDate) ||
      !/^\d{1,2}$/.test(String(usedHeader ?? ''))) return false;
  if (serverDate !== getLocalDateKey()) return false;
  // JSON responses contain the final count after reservation completion.
  const serverUsed = Number(usedHeader);
  if (serverUsed > GUEST_MESSAGE_LIMIT) return false;
  guestMessages = serverUsed;
  saveGuestDailyUsage();
  return true;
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

const guestImportTools = window.KelmaGuestConversationImport;
const createGuestImportId = guestImportTools?.createGuestImportId || (() => null);
const normalizeGuestTranscript = guestImportTools?.normalizeGuestTranscript || (() => []);
const isGuestImportId = guestImportTools?.isGuestImportId || (() => false);
const isGuestImportTranscriptComplete = guestImportTools?.isGuestImportTranscriptComplete || (() => false);
const isGuestImportExpiredForApp = guestImportTools?.isGuestImportExpiredForApp || (() => true);

function beginGuestAccountFlow(target = 'register') {
  if (!currentSession) {
    const transcript = normalizeGuestTranscript(messages);
    if (transcript.length) {
      let existing = null;
      try { existing = JSON.parse(safeGetItem(GUEST_PENDING_IMPORT_KEY) || 'null'); } catch {}
      const samePendingTranscript = isGuestImportId(existing?.importId) &&
        !isGuestImportExpiredForApp(existing?.createdAt) &&
        isGuestImportTranscriptComplete(normalizeGuestTranscript(existing?.messages), transcript);
      safeSetItem(GUEST_PENDING_IMPORT_KEY, JSON.stringify({
        createdAt: samePendingTranscript ? Number(existing.createdAt) : Date.now(),
        importId: samePendingTranscript ? existing.importId : createGuestImportId(),
        ownerUserId: samePendingTranscript ? (existing.ownerUserId || null) : null,
        messages: transcript
      }));
    }
  }
  go(target === 'login' ? 'login' : 'register');
}

async function performPendingGuestConversationImport() {
  if (!guestImportTools) {
    showNotice('تعذر تحميل وحدة استيراد المحادثة. أعد تحميل الصفحة ثم حاول مجدداً.');
    return false;
  }
  if (!currentSession || !sb) return false;
  let pending;
  try {
    pending = JSON.parse(safeGetItem(GUEST_PENDING_IMPORT_KEY) || 'null');
  } catch { pending = null; }
  if (pending && isGuestImportExpiredForApp(pending.createdAt)) {
    safeRemoveItem(GUEST_PENDING_IMPORT_KEY);
    showNotice('انتهت صلاحية نسخة محادثة الزائر المحلية بعد سبعة أيام، وتم حذف النسخة المؤقتة من هذا الجهاز.');
    return false;
  }
  const transcript = normalizeGuestTranscript(pending?.messages);
  if (!transcript.length) return false;

  const ownerUserId = getCurrentUserId();
  if (!ownerUserId) return false;
  if (pending.ownerUserId && pending.ownerUserId !== ownerUserId) {
    showNotice('هذه محادثة زائر مرتبطة بحساب آخر. سجّل الدخول بالحساب الذي بدأت به عملية الحفظ لإكمال الاستيراد.');
    return false;
  }

  const importId = isGuestImportId(pending.importId) ? pending.importId : createGuestImportId();
  pending = { ...pending, importId, ownerUserId, messages: transcript };
  safeSetItem(GUEST_PENDING_IMPORT_KEY, JSON.stringify(pending));

  let conversationId = null;
  let createdConversationThisAttempt = false;
  const assertImportContext = () => {
    if (getCurrentUserId() !== ownerUserId) {
      throw new DOMException('تغير الحساب أثناء استيراد محادثة الزائر؛ أوقفنا العملية.', 'AbortError');
    }
  };

  try {
    // Recover an earlier attempt with the same stable import ID before creating another conversation.
    const { data: existingRows, error: lookupError } = await sb.from('conversations')
      .select('id').eq('user_id', ownerUserId)
      .contains('metadata', { guest_import_id: importId }).limit(2);
    if (lookupError) throw lookupError;
    if (Array.isArray(existingRows) && existingRows.length > 1) {
      throw new Error('تعذر التحقق من نسخة استيراد الزائر الفريدة.');
    }

    if (existingRows?.length === 1) {
      conversationId = existingRows[0].id;
      const { data: existingMessages, error: messagesError } = await sb.from('messages')
        .select('role,content').eq('conversation_id', conversationId).order('created_at', { ascending: true });
      if (messagesError) throw messagesError;
      const isComplete = isGuestImportTranscriptComplete(existingMessages, transcript);
      if (!isComplete) {
        const { data: deletedRows, error: deleteError } = await sb.from('conversations')
          .delete().eq('id', conversationId).eq('user_id', ownerUserId).select('id');
        if (deleteError || !Array.isArray(deletedRows) || !deletedRows.some(row => row.id === conversationId)) {
          throw new Error('تعذر تنظيف محاولة الاستيراد السابقة بأمان.');
        }
        conversationId = null;
      }
    }

    if (!conversationId) {
      const firstPrompt = transcript.find(item => item.role === 'user')?.content || 'محادثة زائر';
      const { data, error } = await sb.from('conversations')
        .insert({
          user_id: ownerUserId,
          title: makeConversationTitle(firstPrompt, []) || 'محادثة سابقة',
          metadata: { guest_import_id: importId, guest_import_version: 1 }
        })
        .select('id').single();
      if (error) throw error;
      conversationId = data.id;
      createdConversationThisAttempt = true;
      assertImportContext();

      for (const item of transcript) {
        await insertMessageRow({
          conversation_id: conversationId,
          role: item.role,
          content: item.content,
          attachments: []
        });
        assertImportContext();
      }
    }

    assertImportContext();
    currentConversationId = conversationId;
    messages = transcript.map(item => ({ role: item.role, content: item.content, attachments: [] }));
    conversationHistory = transcript.map(item => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      text: item.content
    }));
    await loadSavedConversations(false);
    assertImportContext();
    safeRemoveItem(GUEST_PENDING_IMPORT_KEY);
    showNotice('تم حفظ محادثتك السابقة في حسابك بنجاح.');
    return true;
  } catch (error) {
    console.warn('Guest conversation import failed:', error?.name || 'Error');
    let cleanupFailed = false;
    if (createdConversationThisAttempt && conversationId && getCurrentUserId() === ownerUserId) {
      try {
        const { data: deletedRows, error: cleanupError } = await sb.from('conversations')
          .delete().eq('id', conversationId).eq('user_id', ownerUserId)
          .select('id');
        if (cleanupError || !Array.isArray(deletedRows) || !deletedRows.some(row => row.id === conversationId)) {
          cleanupFailed = true;
        }
      } catch {
        cleanupFailed = true;
      }
    }
    if (getCurrentUserId() === ownerUserId) {
      showNotice(cleanupFailed
        ? 'تعذر استيراد المحادثة وتنظيف النسخة الجزئية. احتفظنا بنسخة الزائر لإعادة المحاولة، وقد تبقى نسخة غير مكتملة في سجل الحساب.'
        : 'تم تسجيل الدخول، لكن تعذر حفظ محادثة الزائر حالياً. يمكنك إعادة المحاولة لاحقاً.');
    }
    return false;
  }
}

let pendingGuestConversationImportPromise = null;

function importPendingGuestConversation() {
  if (pendingGuestConversationImportPromise) return pendingGuestConversationImportPromise;
  pendingGuestConversationImportPromise = performPendingGuestConversationImport()
    .finally(() => { pendingGuestConversationImportPromise = null; });
  return pendingGuestConversationImportPromise;
}

function cleanupExpiredPendingGuestImport() {
  if (!guestImportTools) return false;
  const raw = safeGetItem(GUEST_PENDING_IMPORT_KEY);
  if (!raw) return false;
  let pending = null;
  try { pending = JSON.parse(raw); } catch {}
  if (pending && !isGuestImportExpiredForApp(pending.createdAt)) return false;
  safeRemoveItem(GUEST_PENDING_IMPORT_KEY);
  showNotice(pending
    ? 'انتهت صلاحية نسخة محادثة الزائر المحلية بعد سبعة أيام، وتم حذف النسخة المؤقتة من هذا الجهاز.'
    : 'تعذر قراءة نسخة محادثة الزائر المحلية، فتم حذف البيانات المؤقتة غير الصالحة.');
  return true;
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
    'customize',
    'agency'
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
  if (target === 'developer-lock' && page !== 'developer-lock' && page !== 'developer') {
    developerReturnPage = { page, settingsSection };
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
  // أغلق قائمة خيارات المحادثة قبل الانتقال إلى شاشة دردشة جديدة؛ القائمة
  // تُعرض خارج الشريط الجانبي على مستوى document، لذلك لا تختفي مع إعادة الرسم وحدها.
  closeSidebarConversationMenus();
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
  if (!opening) closeAllProjectMenus();
  sidebarOpen = opening;
  sidebarSearchOpen = false;
  render();
  requestAnimationFrame(() => {
    const target = opening
      ? document.querySelector('#kelmaSidebar .sidebar-search-toggle')
      : document.querySelector('.menu-toggle');
    target?.focus();
  });
}

function closeSidebar() {
  closeAllProjectMenus();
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
  const list = document.querySelector('.sidebar-conversation-list');
  const previousScrollTop = list?.scrollTop || 0;
  sidebarShowAll = !sidebarShowAll;
  render();
  requestAnimationFrame(() => {
    const nextList = document.querySelector('.sidebar-conversations');
    if (nextList) nextList.scrollTop = Math.min(previousScrollTop, Math.max(0, nextList.scrollHeight - nextList.clientHeight));
    document.querySelector('.sidebar-archived-link')?.focus({ preventScroll: true });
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
    const ids = savedConversations.map(item => item.id).filter(Boolean);
    if (!ids.length) {
      if (requestId === libraryItemsRequest && getCurrentUserId() === userId) {
        libraryItems = [];
      }
      return;
    }

    const pager = window.KelmaAttachmentReferencePager;
    if (typeof pager?.collectByCursor !== 'function') {
      throw new Error('Library pagination is unavailable; loading was stopped safely.');
    }

    const rows = [];
    const conversationBatchSize = 100;
    const pageSize = 500;

    // Split large conversation lists into bounded PostgREST IN queries, then
    // use an id cursor so the library is not silently truncated at the row cap.
    for (let index = 0; index < ids.length; index += conversationBatchSize) {
      if (requestId !== libraryItemsRequest || getCurrentUserId() !== userId) return;
      const group = ids.slice(index, index + conversationBatchSize);
      const batch = await pager.collectByCursor(async (cursor, limit) => {
        let query = sb.from('messages')
          .select('id,conversation_id,role,content,attachments,created_at')
          .in('conversation_id', group)
          .eq('role', 'user')
          .order('id', { ascending: true })
          .limit(limit);
        if (cursor) query = query.gt('id', cursor);
        const { data, error } = await query;
        if (error) throw error;
        return data || [];
      }, pageSize);
      rows.push(...batch);
    }

    if (requestId !== libraryItemsRequest || getCurrentUserId() !== userId) return;

    rows.sort((a, b) => {
      const aTime = Date.parse(a.created_at || '') || 0;
      const bTime = Date.parse(b.created_at || '') || 0;
      return bTime - aTime || String(b.id).localeCompare(String(a.id));
    });

    const items = rows.flatMap(row =>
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
  const userId = getCurrentUserId();
  if (!userId) {
    showNotice('تعذر التحقق من حسابك الحالي. سجّل الدخول مجدداً وحاول.');
    return false;
  }
  const requestKey = `${userId}:${id}:${field}`;
  if (conversationFlagRequests.has(requestKey)) return false;
  const previous = savedConversations.find(item => item.id === id);
  if (!previous) {
    showNotice('تعذر العثور على المحادثة. حدّث القائمة وحاول مجدداً.');
    return false;
  }
  conversationFlagRequests.add(requestKey);

  const previousSnapshot = { ...previous };
  const optimisticUpdatedAt = new Date().toISOString();

  // اعرض النتيجة فوراً، مع منع تكرار الطلب لنفس المحادثة حتى ينتهي الحفظ.
  savedConversations = savedConversations.map(item => item.id === id
    ? { ...item, [field]: enabled, updated_at: optimisticUpdatedAt }
    : item);
  render();

  try {
    const { data, error } = await sb.from('conversations')
      .update({ [field]: enabled, updated_at: optimisticUpdatedAt })
      .eq('id', id).eq('user_id', userId)
      .select(`id,${field}`)
      .maybeSingle();

    if (getCurrentUserId() !== userId) return false;
    if (error) throw error;
    if (!data || data[field] !== enabled) {
      throw new Error('لم يؤكد الخادم حفظ التغيير. حدّث القائمة وحاول مرة أخرى.');
    }

    const currentIndex = savedConversations.findIndex(item => item.id === id);
    if (currentIndex < 0) {
      throw new Error('لم تعد المحادثة موجودة في القائمة الحالية؛ حدّث القائمة للتحقق من النتيجة.');
    }
    savedConversations = savedConversations.map(item => item.id === id
      ? { ...item, [field]: enabled, updated_at: optimisticUpdatedAt }
      : item);
    return true;
  } catch (error) {
    console.error('Update conversation flag:', error);
    if (getCurrentUserId() === userId) {
      savedConversations = savedConversations.map(item => item.id === id ? previousSnapshot : item);
      render();
      showNotice('تعذر تحديث المحادثة: ' + (error.message || 'خطأ غير معروف'));
    }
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
  const nextSection = section || 'main';
  sidebarAppearanceReturn = null;
  if (page === 'settings') {
    if (settingsSection && settingsSection !== nextSection) {
      settingsSectionHistory.push(settingsSection);
    }
  } else {
    pageHistory.push(page);
    settingsSectionHistory = [];
  }
  settingsSection = nextSection;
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

function returnToDeveloperProtection() {
  if (page !== 'developer') return;
  revokeDeveloperPanelAccess();
  developerUnlockError = '';
  developerDiagnostics = null;
  stopVoiceChat();
  page = 'developer-lock';
  sidebarOpen = false;
  chatMenuOpen = false;
  persistNavigationState();
  render();
}

function returnFromDeveloperAccess() {
  if (page === 'developer') {
    revokeDeveloperPanelAccess();
    developerUnlockError = '';
  }
  stopVoiceChat();
  const origin = developerReturnPage;
  developerReturnPage = null;
  if (origin && origin.page && origin.page !== 'developer' && origin.page !== 'developer-lock' && origin.page !== 'home') {
    if (pageHistory[pageHistory.length - 1] === origin.page) pageHistory.pop();
    page = origin.page;
    settingsSection = origin.page === 'settings' ? (origin.settingsSection || 'main') : 'main';
  } else {
    const previous = pageHistory.pop();
    page = previous && previous !== page && previous !== 'home' ? previous : 'chat';
    if (page !== 'settings') settingsSection = 'main';
  }
  sidebarOpen = false;
  chatMenuOpen = false;
  persistNavigationState();
  render();
}

function goBack() {
  if (page === 'developer') {
    returnToDeveloperProtection();
    return;
  }
  if (page === 'developer-lock') {
    returnFromDeveloperAccess();
    return;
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
      settingsSectionHistory = [];
    } else if (settingsSectionHistory.length) {
      settingsSection = settingsSectionHistory.pop();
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
          // Stop any in-flight generation before clearing the previous
          // account's transcript so late callbacks cannot repopulate it.
          if (requestController) requestController.abort();
          isSending = false;
          searchProgress = null;
          clearAttachmentUrlCaches();

          // Drafts and selected local files belong to the previous identity too.
          // Clear them on account changes, but retain them for same-user token refreshes.
          clearSelectedFiles();
          clearComposer();

          // Scroll/search restoration state must not cross account boundaries.
          chatScrollPositions = {};
          safeRemoveSessionItem(CHAT_SCROLL_POSITIONS_KEY);
          pendingConversationScrollRestore = null;
          pendingConversationSearchJump = null;
          activeConversationSearch = null;

          hideConversationLoading();
          savedConversations = [];
          messages = [];
          conversationHistory = [];
          currentConversationId = null;

          // Do not briefly expose the previous account's projects or library
          // while the new account's data is loading.
          kelmaProjects = [];
          activeProjectId = null;
          projectsLoading = false;
          libraryItems = [];
          libraryItemsLoading = false;
          librarySearch = '';
          libraryFilter = 'all';
          isTemporaryChat = false;

          conversationSearch = '';
          conversationSearchMatchIds = null;
          conversationSearchExcerpts = new Map();
          conversationSearchScores = new Map();
          conversationSearchMessageCount = 0;
          conversationSearchLoading = false;
          conversationSearchError = false;
          if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);
          conversationSearchDebounceTimer = null;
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
    const rememberedSettingsSection = safeGetItem(LAST_SETTINGS_SECTION_KEY) || 'main';
    if (rememberedPage === 'settings' && /^[a-z0-9_-]{1,48}$/i.test(rememberedSettingsSection)) {
      settingsSection = rememberedSettingsSection;
    }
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
    const rememberedProjectId = safeGetItem(LAST_PROJECT_KEY);
    activeProjectId = rememberedProjectId && kelmaProjects.some(project => project.id === rememberedProjectId)
      ? rememberedProjectId : null;

    // الصفحة الحالية رُسمت بالفعل قبل تحميل المحادثات.
    // لا نكرر الرسم إذا لم توجد محادثة سابقة تحتاج إلى فتح.
    const restoredConversation = await restoreNavigationState();
    // Projects are loaded after the first paint; redraw once their saved selection is known.
    if (!restoredConversation && page === 'chat' && activeProjectId) render();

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

let googleIdentityScriptPromise = null;
let googleIdentityPending = false;
let googleIdentityNonce = null;
let googleIdentityButtonInitializing = false;

function loadGoogleIdentityServices() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleIdentityScriptPromise) return googleIdentityScriptPromise;

  googleIdentityScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client?hl=ar';
    script.async = true;
    script.onload = () => {
      if (window.google?.accounts?.id) resolve();
      else {
        googleIdentityScriptPromise = null;
        reject(new Error('Google Identity Services loaded without its API.'));
      }
    };
    script.onerror = () => {
      googleIdentityScriptPromise = null;
      reject(new Error('Could not download Google Identity Services.'));
    };
    document.head.appendChild(script);
  });

  return googleIdentityScriptPromise;
}

async function createGoogleSignInNonce() {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const nonce = btoa(String.fromCharCode(...randomBytes));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
  const hashedNonce = Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
  return { nonce, hashedNonce };
}

async function prepareGoogleAccountChooser() {
  if (!sb) throw new Error('خدمة تسجيل الدخول غير متاحة حالياً.');
  await loadGoogleIdentityServices();
  const noncePair = await createGoogleSignInNonce();
  googleIdentityNonce = noncePair.nonce;
  window.google.accounts.id.initialize({
    client_id: '411271601383-1qpg0u0fkvofoappjpur4qt4ajhmh7k9.apps.googleusercontent.com',
    callback: handleGoogleIdentityCredential,
    nonce: noncePair.hashedNonce,
    auto_select: false,
    cancel_on_tap_outside: true
  });
}

function startGoogleAccountChooser(button, automatic = false) {
  if (!window.google?.accounts?.id || !googleIdentityNonce || googleIdentityPending) {
    if (button) {
      button.hidden = false;
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.innerHTML = '<span class="google-brand-mark" aria-hidden="true">G</span><span>إعادة المحاولة</span>';
    }
    if (!automatic) showNotice('تعذر تجهيز اختيار حساب Google. حاول مرة أخرى.');
    return;
  }
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.innerHTML = '<span class="google-brand-mark" aria-hidden="true">G</span><span>جارٍ فتح حسابات Google…</span>';
  }
  // Start Google's secure account UI as soon as the bottom sheet is ready.
  window.google.accounts.id.prompt(notification => {
    const notShown = notification.isNotDisplayed?.() || notification.isSkippedMoment?.();
    if (notShown) {
      if (button?.isConnected) {
        button.hidden = false;
        button.disabled = false;
        button.removeAttribute('aria-busy');
        button.innerHTML = '<span class="google-brand-mark" aria-hidden="true">G</span><span>اختيار حساب Google</span>';
      }
      showNotice('لم يتمكن Google من عرض اختيار الحساب. حاول مرة أخرى أو تحقق من إعدادات المتصفح.');
    }
  });
}

async function handleGoogleIdentityCredential(response) {
  if (!sb || !response?.credential || googleIdentityPending) {
    if (!response?.credential) showNotice('لم يتم استلام رمز تسجيل الدخول من Google.');
    return;
  }

  const nonce = googleIdentityNonce;
  googleIdentityNonce = null;
  if (!nonce) {
    showNotice('انتهت صلاحية محاولة تسجيل الدخول. أعد المحاولة.');
    try { await prepareGoogleAccountChooser(); } catch (error) {
      console.error('Google account chooser preparation failed:', error);
    }
    return;
  }

  googleIdentityPending = true;
  closeGoogleSignInSheet();
  try {
    const { error } = await sb.auth.signInWithIdToken({
      provider: 'google',
      token: response.credential,
      nonce
    });
    if (error) throw error;
  } catch (error) {
    console.error('Google ID token sign-in error:', error);
    showNotice(getAuthErrorMessage(error, 'google'));
    try { await prepareGoogleAccountChooser(); } catch (prepareError) {
      console.error('Google account chooser preparation failed:', prepareError);
    }
  } finally {
    googleIdentityPending = false;
  }
}

function closeGoogleSignInSheet() {
  const sheet = document.getElementById('googleSignInSheet');
  if (!sheet) return;
  sheet.classList.remove('is-open');
  document.body.classList.remove('google-sheet-open');
  window.setTimeout(() => sheet.remove(), 240);
}

function openGoogleSignInSheet() {
  // Legacy inline handler: the official Google button is rendered directly in the auth page.
  initializeGoogleIdentityButton();
}async function signInWithGoogleOAuth(button) {
  // Use Google's ID-token flow on this page instead of redirect-based OAuth.
  // This prevents the browser from returning to Supabase's configured Site URL
  // when the user started sign-in from a Pages branch preview.
  if (!sb || googleIdentityPending || googleIdentityButtonInitializing) return;
  googleIdentityButtonInitializing = true;
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  }
  try {
    closeGoogleSignInSheet();
    await prepareGoogleAccountChooser();
    googleIdentityButtonInitializing = false;
    startGoogleAccountChooser(button);
  } catch (error) {
    console.error('Google Identity sign-in preparation failed:', error);
    showNotice(getAuthErrorMessage(error, 'google'));
    googleIdentityButtonInitializing = false;
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.innerHTML = '<span class="google-brand-mark" aria-hidden="true">G</span><span>إعادة المحاولة</span>';
    }
  }
}

async function initializeGoogleIdentityButton() {
  const host = document.getElementById('googleSignInButton');
  if (!host || googleIdentityButtonInitializing) return;

  googleIdentityButtonInitializing = true;
  host.textContent = 'جارٍ تحميل تسجيل الدخول عبر Google…';
  try {
    await loadGoogleIdentityServices();
    if (!host.isConnected) return;

    const noncePair = await createGoogleSignInNonce();
    if (!host.isConnected) return;
    googleIdentityNonce = noncePair.nonce;

    window.google.accounts.id.initialize({
      client_id: '411271601383-1qpg0u0fkvofoappjpur4qt4ajhmh7k9.apps.googleusercontent.com',
      callback: handleGoogleIdentityCredential,
      nonce: noncePair.hashedNonce
    });

    host.replaceChildren();
    const googleButtonWidth = Math.min(360, Math.max(240, Math.floor(host.clientWidth || 320)));
    window.google.accounts.id.renderButton(host, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'left',
      width: googleButtonWidth,
      locale: 'ar'
    });
  } catch (error) {
    console.error('Google Identity Services initialization error:', error);
    if (host.isConnected) {
      host.textContent = 'تعذر الاتصال بخدمة تسجيل الدخول من Google. تحقق من اتصالك ثم أعد المحاولة.';
    }
  } finally {
    googleIdentityButtonInitializing = false;
  }
}
async function requestAccountDeletion(confirmation, email) {
  const pendingKey = 'kelma.accountDeletion.pending.v1';
  let pending = null;
  try {
    const stored = window.sessionStorage?.getItem(pendingKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && typeof parsed.operationId === 'string' &&
          typeof parsed.capability === 'string' && typeof parsed.userId === 'string') {
        pending = parsed;
      }
    }
  } catch {}

  if (!pending && (!sb || !currentSession?.user?.id)) {
    showNotice('سجّل الدخول أولاً لطلب حذف الحساب.');
    return false;
  }
  if (pending && currentSession?.user?.id && pending.userId !== currentSession.user.id) {
    showNotice('رمز الاستئناف محفوظ لحساب آخر. لن نستخدمه مع الحساب الحالي.');
    return false;
  }
  if (pending && (!/^[0-9a-f-]{36}$/i.test(pending.operationId) || !/^[A-Za-z0-9_-]{40,}$/.test(pending.capability))) {
    showNotice('بيانات الاستئناف المحفوظة غير صالحة. لم يتم إرسال أي طلب.');
    return false;
  }
  if (isSending) {
    showNotice('أوقف الطلب الحالي أولاً.');
    return false;
  }

  const userId = pending?.userId || currentSession.user.id;
  try {
    if (!pending) {
      // Verify sessionStorage is writable before creating a journal operation.
      try {
        const storage = window.sessionStorage;
        const probeKey = pendingKey + '.probe';
        storage.setItem(probeKey, 'ready');
        storage.removeItem(probeKey);
      } catch {
        throw new Error('يتطلب حذف الحساب مساحة جلسة قابلة للكتابة لحفظ رمز الاستئناف. لم يبدأ الحذف.');
      }
      const startHeaders = await getApiAuthHeaders({ 'Content-Type': 'application/json' });
      const startResponse = await fetch(API_URL + '/api/account/delete/start', {
        method: 'POST',
        headers: startHeaders,
        body: JSON.stringify({ confirmation, email }),
        cache: 'no-store'
      });
      let startResult = {};
      try { startResult = await startResponse.json(); } catch {}
      if (!startResponse.ok || !startResult?.operationId || !startResult?.capability) {
        throw new Error(startResult?.error || 'تعذر بدء عملية حذف الحساب.');
      }

      pending = {
        operationId: String(startResult.operationId),
        capability: String(startResult.capability),
        userId
      };
      try {
        window.sessionStorage?.setItem(pendingKey, JSON.stringify(pending));
      } catch {
        throw new Error('تعذر حفظ رمز استئناف الحذف بأمان في هذه الجلسة. لم يبدأ حذف البيانات؛ تحقق من إعدادات تخزين المتصفح وحاول مجدداً.');
      }
    }

    const resumeHeaders = {
      'Content-Type': 'application/json',
      'X-Account-Deletion-Capability': pending.capability
    };
    const response = await fetch(API_URL + '/api/account/delete/resume', {
      method: 'POST',
      headers: resumeHeaders,
      body: JSON.stringify({ operationId: pending.operationId }),
      cache: 'no-store'
    });
    let result = {};
    try { result = await response.json(); } catch {}
    if (!response.ok || result?.success !== true) {
      throw new Error(result?.error || 'لم تكتمل عملية حذف الحساب. احتفظ برمز الاستئناف وحاول مرة أخرى.');
    }

    // The durable server journal confirms Auth deletion. Purge only this account's local data.
    let localStorageRef = null;
    let sessionStorageRef = null;
    try { localStorageRef = window.localStorage; } catch {}
    try { sessionStorageRef = window.sessionStorage; } catch {}
    const stillDeletingAccountIsActive = currentSession?.user?.id === userId;
    const cleanup = window.KelmaAccountLocalCleanup?.clearAccountLocalData?.({
      userId,
      localStorage: localStorageRef,
      sessionStorage: sessionStorageRef,
      clearCurrentTabState: stillDeletingAccountIsActive
    });
    if (!cleanup?.cleared) {
      throw new Error('تم حذف الحساب من الخادم، لكن تعذر تأكيد تنظيف البيانات المحلية. أعد المحاولة لتنظيف بيانات هذا الحساب.');
    }

    try { window.sessionStorage?.removeItem(pendingKey); } catch {}
    if (currentSession?.user?.id === userId) {
      const { error } = await sb.auth.signOut({ scope: 'local' });
      if (error) {
        currentSession = null;
        clearAttachmentUrlCaches();
        showNotice('تم حذف الحساب وتنظيف بياناته المحلية، لكن تعذر إنهاء الجلسة محلياً. أعد تحميل الصفحة.');
        window.location.reload();
        return true;
      }
    }

    showNotice('تم حذف الحساب وتنظيف بياناته المحلية.');
    window.location.reload();
    return true;
  } catch (error) {
    showNotice(error?.message || 'تعذر طلب حذف الحساب.');
    return false;
  }
}


function openAccountDeletionDialog() {
  const pendingKey = "kelma.accountDeletion.pending.v1";
  const ownerUserId = currentSession?.user?.id || null;
  const ownerEmail = String(currentSession?.user?.email || "").trim();
  let pendingResume = null;
  try {
    const stored = window.sessionStorage?.getItem(pendingKey);
    const parsed = stored ? JSON.parse(stored) : null;
    if (parsed && typeof parsed.operationId === "string" &&
        typeof parsed.capability === "string" && typeof parsed.userId === "string") {
      pendingResume = parsed;
    }
  } catch {}
  if (!ownerUserId && !pendingResume) {
    showNotice("سجّل الدخول أولاً لطلب حذف الحساب.");
    return;
  }
  if (pendingResume && ownerUserId && pendingResume.userId !== ownerUserId) {
    showNotice("توجد عملية حذف محفوظة لحساب آخر. سجّل الدخول إلى الحساب المرتبط بها لاستئنافها.");
    return;
  }
  if (document.getElementById("kelmaAccountDeletionModal")) return;

  const overlay = document.createElement("div");
  overlay.id = "kelmaAccountDeletionModal";
  overlay.className = "kelma-project-modal kelma-delete-overlay";
  overlay.innerHTML = `
    <section class="kelma-project-dialog kelma-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="kelmaAccountDeletionTitle" aria-describedby="kelmaAccountDeletionDescription">
      <div class="kelma-project-modal-icon kelma-delete-icon" aria-hidden="true">!</div>
      <h2 id="kelmaAccountDeletionTitle">${pendingResume ? "استئناف حذف الحساب" : "حذف الحساب نهائياً؟"}</h2>
      <p id="kelmaAccountDeletionDescription">${pendingResume ? "توجد عملية حذف بدأت سابقاً ولم تصل إلى الاكتمال. سيُستخدم رمز الاستئناف المحفوظ في هذه الجلسة لمتابعتها بأمان." : "سيؤدي ذلك إلى حذف حسابك وبياناته ومرفقاته. لا يمكن التراجع عن العملية بعد اكتمالها. اكتب DELETE وأدخل بريد حسابك للتأكيد."}</p>
      <form id="kelmaAccountDeletionForm">
        <label for="kelmaAccountDeletionWord" id="kelmaAccountDeletionWordLabel">اكتب DELETE للتأكيد</label>
        <input id="kelmaAccountDeletionWord" name="confirmation" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" required>
        <label for="kelmaAccountDeletionEmail" id="kelmaAccountDeletionEmailLabel">بريد الحساب</label>
        <input id="kelmaAccountDeletionEmail" name="email" type="email" autocomplete="email" required>
        <p id="kelmaAccountDeletionStatus" role="status" aria-live="polite"></p>
        <div class="kelma-project-modal-actions kelma-delete-actions">
          <button type="button" class="kelma-project-cancel kelma-delete-cancel">إلغاء</button>
          <button type="submit" class="kelma-delete-submit">حذف الحساب نهائياً</button>
        </div>
      </form>
    </section>`;
  document.body.appendChild(overlay);

  const form = overlay.querySelector("#kelmaAccountDeletionForm");
  const confirmationInput = overlay.querySelector("#kelmaAccountDeletionWord");
  const emailInput = overlay.querySelector("#kelmaAccountDeletionEmail");
  const status = overlay.querySelector("#kelmaAccountDeletionStatus");
  const submit = form.querySelector('[type="submit"]');
  const close = () => overlay.remove();

  emailInput.value = ownerEmail;
  if (pendingResume) {
    confirmationInput.required = false;
    emailInput.required = false;
    confirmationInput.hidden = true;
    emailInput.hidden = true;
    overlay.querySelector("#kelmaAccountDeletionWordLabel").hidden = true;
    overlay.querySelector("#kelmaAccountDeletionEmailLabel").hidden = true;
    submit.textContent = "استئناف عملية الحذف";
  }
  overlay.querySelector(".kelma-delete-cancel").addEventListener("click", close);
  overlay.addEventListener("click", event => {
    if (event.target === overlay) close();
  });
  overlay.addEventListener("keydown", event => {
    if (event.key === "Escape") close();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    if (pendingResume && currentSession?.user?.id && currentSession.user.id !== pendingResume.userId) {
      status.textContent = "تغير الحساب؛ أُوقف الاستئناف لحماية الحساب الآخر.";
      return;
    }
    if (!pendingResume && currentSession?.user?.id !== ownerUserId) {
      status.textContent = "تغير الحساب؛ أُوقف الطلب لحماية بياناتك.";
      return;
    }
    const confirmation = String(confirmationInput.value || "").trim();
    const email = String(emailInput.value || "").trim();
    if (!pendingResume && confirmation !== "DELETE") {
      status.textContent = "اكتب DELETE كما هي تماماً.";
      confirmationInput.focus();
      return;
    }
    if (!pendingResume && email.toLowerCase() !== ownerEmail.toLowerCase()) {
      status.textContent = "أدخل بريد الحساب الحالي كما هو.";
      emailInput.focus();
      return;
    }

    submit.disabled = true;
    submit.textContent = "جارٍ تنفيذ الحذف الآمن…";
    status.textContent = "يتم التحقق من الجلسة وبدء عملية الحذف القابلة للاستئناف.";
    const completed = await requestAccountDeletion(confirmation, email);
    if (completed) {
      close();
      return;
    }
    if (overlay.isConnected) {
      submit.disabled = false;
      submit.textContent = "إعادة المحاولة";
      status.textContent = "لم تكتمل العملية. يمكنك إعادة المحاولة بعد مراجعة رسالة الحالة.";
    }
  });

  requestAnimationFrame(() => (pendingResume ? submit : confirmationInput).focus());
}

async function signOut() {
  if (!sb) return;

  if (isSending) {
    showNotice('أوقف الطلب الحالي أولاً.');
    return;
  }

  try {
    const { error } = await sb.auth.signOut({ scope: 'local' });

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

    // Keep the explicit sign-out path consistent with auth identity changes.
    kelmaProjects = [];
    activeProjectId = null;
    projectsLoading = false;
    libraryItems = [];
    libraryItemsLoading = false;
    librarySearch = '';
    libraryFilter = 'all';
    isTemporaryChat = false;

    chatScrollPositions = {};
    safeRemoveSessionItem(CHAT_SCROLL_POSITIONS_KEY);
    pendingConversationScrollRestore = null;
    pendingConversationSearchJump = null;
    activeConversationSearch = null;

    conversationSearch = '';
    conversationSearchMatchIds = null;
    conversationSearchExcerpts = new Map();
    conversationSearchScores = new Map();
    conversationSearchMessageCount = 0;
    conversationSearchLoading = false;
    conversationSearchError = false;
    if (conversationSearchDebounceTimer) clearTimeout(conversationSearchDebounceTimer);
    conversationSearchDebounceTimer = null;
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

/* إدارة المشاريع ومساحات العمل */
function closeKelmaProjectModal() {
  const modal = document.getElementById('kelmaProjectModal');
  if (!modal) return;
  modal.remove();
}

function createKelmaProject() {
  const ownerUserId = getCurrentUserId();
  if (!currentSession || !sb || !ownerUserId) {
    showNotice('سجّل الدخول لإنشاء مشروع وحفظه.');
    return;
  }
  if (document.getElementById('kelmaProjectModal')) return;
  const modal = document.createElement('div');
  modal.id = 'kelmaProjectModal';
  modal.className = 'kelma-project-modal';
  modal.innerHTML = `
    <div class="kelma-project-dialog" role="dialog" aria-modal="true" aria-labelledby="kelmaProjectTitle">
      <button type="button" class="kelma-project-close" aria-label="إغلاق">×</button>
      <div class="kelma-project-modal-icon" aria-hidden="true">▦</div>
      <h2 id="kelmaProjectTitle">إنشاء مشروع جديد</h2>
      <p>اجمع محادثاتك وملفاتك وتعليماتك في مساحة واحدة.</p>
      <form id="kelmaProjectForm">
        <label for="kelmaProjectName">اسم المشروع</label>
        <input id="kelmaProjectName" name="projectName" type="text" maxlength="80" placeholder="مثلاً: مشروع العمل" autocomplete="off" required>
        <div class="kelma-project-modal-actions">
          <button type="button" class="kelma-project-cancel">إلغاء</button>
          <button type="submit" class="kelma-project-submit">إنشاء المشروع</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(modal);
  const input = modal.querySelector('#kelmaProjectName');
  const form = modal.querySelector('#kelmaProjectForm');
  const close = () => closeKelmaProjectModal();
  modal.addEventListener('click', event => { if (event.target === modal) close(); });
  modal.querySelector('.kelma-project-close').addEventListener('click', close);
  modal.querySelector('.kelma-project-cancel').addEventListener('click', close);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('.kelma-project-submit');
    const cleanName = String(input.value || '').trim().slice(0, 80);
    if (!cleanName) {
      input.focus();
      showNotice('اكتب اسماً للمشروع أولاً.');
      return;
    }
    submit.disabled = true;
    submit.textContent = 'جارٍ الإنشاء…';
    try {
      const { data, error } = await sb.from('projects').insert({
        user_id: ownerUserId, name: cleanName
      }).select('id,name,description,instructions,color,created_at,updated_at').single();
      if (error) throw error;
      if (getCurrentUserId() !== ownerUserId) {
        modal.remove();
        return;
      }
      kelmaProjects = [data, ...kelmaProjects];
      activeProjectId = data.id;
      close();
      render();
      showNotice('تم إنشاء المشروع. ستُحفظ المحادثات الجديدة داخله.');
    } catch (error) {
      console.error('Create project:', error);
      if (getCurrentUserId() !== ownerUserId) {
        modal.remove();
        return;
      }
      submit.disabled = false;
      submit.textContent = 'إنشاء المشروع';
      showNotice('تعذر إنشاء المشروع: ' + (error.message || 'خطأ غير معروف'));
    }
  });
  modal.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
  });
  requestAnimationFrame(() => input.focus());
}

function renameKelmaProject(projectId) {
  const ownerUserId = getCurrentUserId();
  const project = kelmaProjects.find(item => item.id === projectId);
  if (!project || !currentSession || !sb || !ownerUserId) return;

  document.getElementById('kelmaProjectRenameModal')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'kelmaProjectRenameModal';
  overlay.className = 'kelma-project-modal project-rename-overlay';
  overlay.innerHTML = `
    <section class="kelma-project-dialog project-rename-modal" role="dialog" aria-modal="true" aria-labelledby="projectRenameTitle">
      <div class="kelma-project-modal-icon" aria-hidden="true">✎</div>
      <h2 id="projectRenameTitle">إعادة تسمية المشروع</h2>
      <p>اختر اسماً واضحاً يعكس محتوى مشروعك.</p>
      <form class="project-rename-form">
        <label for="projectRenameInput">اسم المشروع</label>
        <input id="projectRenameInput" class="project-rename-input" type="text" maxlength="80" autocomplete="off" />
        <div class="project-rename-counter"><span id="projectRenameCount">0</span> / 80</div>
        <div class="kelma-project-modal-actions">
          <button type="button" class="kelma-project-cancel project-rename-cancel">إلغاء</button>
          <button type="button" class="kelma-project-submit project-rename-save">حفظ التغييرات</button>
        </div>
      </form>
    </section>`;
  document.body.appendChild(overlay);

  const input = overlay.querySelector('#projectRenameInput');
  const counter = overlay.querySelector('#projectRenameCount');
  const close = () => overlay.remove();
  input.value = project.name || '';
  counter.textContent = String(input.value.length);
  input.addEventListener('input', () => { counter.textContent = String(input.value.length); });
  overlay.querySelector('.project-rename-cancel').addEventListener('click', close);
  overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
  overlay.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
    if (event.key === 'Enter') overlay.querySelector('.project-rename-save').click();
  });
  overlay.querySelector('.project-rename-save').addEventListener('click', async event => {
    const button = event.currentTarget;
    const name = input.value.trim().slice(0, 80);
    if (!name) {
      input.classList.add('is-invalid');
      input.focus();
      return;
    }
    if (name === project.name) { close(); return; }
    button.disabled = true;
    button.textContent = 'جارٍ الحفظ…';
    try {
      const { data, error } = await sb.from('projects')
        .update({ name, updated_at: new Date().toISOString() })
        .eq('id', projectId)
        .eq('user_id', ownerUserId)
        .select('id,name,description,instructions,color,created_at,updated_at')
        .maybeSingle();
      if (error) throw error;
      if (getCurrentUserId() !== ownerUserId) {
        overlay.remove();
        return;
      }
      if (!data) throw new Error('لم يتم العثور على المشروع أو لا تملك صلاحية تعديله.');
      kelmaProjects = kelmaProjects.map(item => item.id === projectId ? data : item);
      close();
      render();
      showNotice('تم تغيير اسم المشروع.');
    } catch (error) {
      console.error('Rename project:', error);
      if (getCurrentUserId() !== ownerUserId) {
        overlay.remove();
        return;
      }
      button.disabled = false;
      button.textContent = 'حفظ التغييرات';
      showNotice('تعذر إعادة تسمية المشروع: ' + (error.message || 'خطأ غير معروف'));
    }
  });
  requestAnimationFrame(() => { input.focus(); input.select(); });
}


function showKelmaDeleteConfirm({ title, description, confirmText = 'حذف' }) {
  return new Promise(resolve => {
    document.getElementById('kelmaDeleteConfirmModal')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'kelmaDeleteConfirmModal';
    overlay.className = 'kelma-project-modal kelma-delete-overlay';
    overlay.innerHTML = `
      <section class="kelma-project-dialog kelma-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="kelmaDeleteConfirmTitle" aria-describedby="kelmaDeleteConfirmDescription">
        <div class="kelma-project-modal-icon kelma-delete-icon" aria-hidden="true">⌫</div>
        <h2 id="kelmaDeleteConfirmTitle"></h2>
        <p id="kelmaDeleteConfirmDescription"></p>
        <div class="kelma-project-modal-actions kelma-delete-actions">
          <button type="button" class="kelma-project-cancel kelma-delete-cancel">إلغاء</button>
          <button type="button" class="kelma-delete-submit"></button>
        </div>
      </section>`;
    overlay.querySelector('#kelmaDeleteConfirmTitle').textContent = String(title || '');
    overlay.querySelector('#kelmaDeleteConfirmDescription').textContent = String(description || '');
    overlay.querySelector('.kelma-delete-submit').textContent = String(confirmText || 'حذف');
    document.body.appendChild(overlay);
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      overlay.remove();
      resolve(value);
    };
    overlay.querySelector('.kelma-delete-cancel').addEventListener('click', () => finish(false));
    overlay.querySelector('.kelma-delete-submit').addEventListener('click', () => finish(true));
    overlay.addEventListener('click', event => {
      if (event.target === overlay) finish(false);
    });
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') finish(false);
    });
    requestAnimationFrame(() => overlay.querySelector('.kelma-delete-cancel')?.focus());
  });
}

async function deleteKelmaProject(projectId) {
  const project = kelmaProjects.find(item => item.id === projectId);
  if (!project || !currentSession || !sb) return;

  const confirmed = await showKelmaDeleteConfirm({
    title: 'حذف المشروع؟',
    description: 'هل تريد حذف مشروع «' + escapeHtml(project.name || '') + '»؟ ستبقى جميع محادثاته محفوظة في «كل المحادثات» ولن تُحذف.',
    confirmText: 'حذف المشروع'
  });
  if (!confirmed) return;

  const userId = getCurrentUserId();
  if (!userId) {
    showNotice('تعذر التحقق من حسابك الحالي. سجّل الدخول مجدداً وحاول.');
    return;
  }

  const isSameDeleteContext = () =>
    getCurrentUserId() === userId &&
    currentSession &&
    kelmaProjects.some(item => item.id === projectId);
  const assertDeleteContext = () => {
    if (!isSameDeleteContext()) {
      throw new Error('تغير الحساب أو سياق المشروع أثناء الحذف؛ أوقفنا العملية.');
    }
  };

  const updatedRows = [];
  const pageSize = 500;
  let offset = 0;
  let deletedProject = false;

  const parseMetadata = value => {
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch {
        return {};
      }
    }
    return {};
  };

  try {
    // Supabase may cap a normal select response; paginate to avoid leaving
    // conversations linked to a project merely because the user has many rows.
    while (true) {
      const { data: rows, error: readError } = await sb.from('conversations')
        .select('id,metadata')
        .eq('user_id', userId)
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (readError) throw readError;
      assertDeleteContext();

      const pageRows = rows || [];
      for (const item of pageRows) {
        const originalMetadata = parseMetadata(item.metadata);
        if (originalMetadata.project_id !== projectId) continue;

        const nextMetadata = { ...originalMetadata };
        delete nextMetadata.project_id;

        const { data: updated, error: updateError } = await sb.from('conversations')
          .update({ metadata: nextMetadata })
          .eq('id', item.id)
          .eq('user_id', userId)
          .select('id')
          .maybeSingle();

        if (updateError) throw updateError;
        if (!updated) {
          throw new Error('تعذر تأكيد تحديث إحدى المحادثات المرتبطة بالمشروع.');
        }

        // Record the confirmed mutation before checking whether the user
        // switched accounts, so the same owner can still roll it back safely.
        updatedRows.push({ id: item.id, metadata: originalMetadata });
        assertDeleteContext();
      }

      if (pageRows.length < pageSize) break;
      offset += pageRows.length;
    }

    assertDeleteContext();
    const { data: deleted, error: deleteError } = await sb.from('projects')
      .delete()
      .eq('id', projectId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle();

    if (deleteError) throw deleteError;
    if (!deleted) {
      throw new Error('لم يتم العثور على المشروع أو لم يتم تأكيد حذفه.');
    }
    deletedProject = true;
    if (getCurrentUserId() !== userId) {
      console.warn('Project deleted after account context changed; skipped local state updates.');
      return;
    }

    kelmaProjects = kelmaProjects.filter(item => item.id !== projectId);
    if (activeProjectId === projectId) activeProjectId = null;
    savedConversations = savedConversations.map(item => {
      const metadata = parseMetadata(item.metadata);
      if (metadata.project_id !== projectId) return item;
      const nextMetadata = { ...metadata };
      delete nextMetadata.project_id;
      return { ...item, metadata: nextMetadata };
    });
    render();
    showNotice('تم حذف المشروع، وبقيت محادثاته محفوظة في «كل المحادثات».');
  } catch (error) {
    const rollbackErrors = [];

    if (!deletedProject && getCurrentUserId() === userId) {
      for (const row of [...updatedRows].reverse()) {
        try {
          const { data: restored, error: rollbackError } = await sb.from('conversations')
            .update({ metadata: row.metadata })
            .eq('id', row.id)
            .eq('user_id', userId)
            .select('id')
            .maybeSingle();
          if (rollbackError) throw rollbackError;
          if (!restored) throw new Error('لم يتم تأكيد استرجاع المحادثة ' + row.id);
        } catch (rollbackError) {
          rollbackErrors.push({ id: row.id, error: rollbackError });
        }
      }
    }

    console.error('Delete project:', error, rollbackErrors);
    showNotice(rollbackErrors.length
      ? 'تعذر حذف المشروع، وفشل استرجاع بعض ارتباطات المحادثات. لم نعلن نجاح العملية؛ يلزم فحص هذه الارتباطات.'
      : 'تعذر حذف المشروع؛ أُعيدت ارتباطات المحادثات التي تم تحديثها.');
  }
}

function selectKelmaProject(projectId) {
  const nextProjectId = projectId || null;

  if (nextProjectId !== activeProjectId) {
    if (isSending) {
      showNotice('انتظر انتهاء الرد الحالي قبل الانتقال إلى مشروع آخر.');
      return;
    }

    // لا نعرض محادثة المشروع السابق عند فتح مشروع مختلف.
    openConversationRequest++;
    currentConversationId = null;
    messages = [];
    conversationHistory = [];
    isTemporaryChat = false;
    chatMenuOpen = false;
    activeConversationSearch = null;
    pendingConversationSearchJump = null;
    clearSelectedFiles();
    clearComposer();
  }

  activeProjectId = nextProjectId;
  page = 'chat';
  sidebarOpen = false;
  persistNavigationState();
  render();
}

async function assignConversationToProject(conversationId, projectId) {
  if (!currentSession || !sb || !conversationId) {
    showNotice('تعذر تنفيذ النقل: تأكد من تسجيل الدخول.');
    return;
  }
  const userId = getCurrentUserId();
  if (!userId) {
    showNotice('تعذر التحقق من حسابك الحالي. سجّل الدخول مجدداً وحاول.');
    return;
  }
  const conversation = savedConversations.find(item => item.id === conversationId);
  if (!conversation) {
    showNotice('لم نعثر على المحادثة المطلوبة. حدّث قائمة المحادثات وحاول مجدداً.');
    return;
  }
  if (projectId && !kelmaProjects.some(project => project.id === projectId)) {
    showNotice('المشروع المحدد غير متاح. حدّث قائمة المشاريع وحاول مجدداً.');
    return;
  }
  const currentMetadata = typeof conversation.metadata === 'string'
    ? (() => { try { return JSON.parse(conversation.metadata) || {}; } catch { return {}; } })()
    : (conversation.metadata || {});
  const metadata = { ...currentMetadata };
  if (projectId) metadata.project_id = projectId;
  else delete metadata.project_id;

  try {
    const { data, error } = await sb.from('conversations')
      .update({ metadata })
      .eq('id', conversationId)
      .eq('user_id', userId)
      .select('id,metadata')
      .maybeSingle();

    if (getCurrentUserId() !== userId) return;
    if (error) throw error;
    if (!data) {
      throw new Error('لم يتم تحديث سجل المحادثة؛ تحقق من صلاحية التعديل أو ملكية السجل.');
    }

    // Refresh both conversations and projects after the confirmed write;
    // this also reconciles a project deleted or refreshed during the request.
    await loadSavedConversations(false);
    if (getCurrentUserId() !== userId) return;
    render();
    showNotice(projectId ? 'تم نقل المحادثة إلى المشروع بنجاح.' : 'تم إخراج المحادثة من المشروع.');
  } catch (error) {
    console.error('Assign conversation to project:', error);
    if (getCurrentUserId() === userId) {
      showNotice('تعذر نقل المحادثة: ' + (error.message || 'حدث خطأ غير معروف'));
    }
  }
}

async function loadSavedConversations(shouldRender = true) {
  if (!currentSession || !sb) return;

  const userId = getCurrentUserId();
  const requestId = ++savedConversationsRequest;

  try {
    const { data, error } = await sb
      .from('conversations')
      .select('id,title,created_at,updated_at,is_pinned,is_archived,metadata')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    // لا تسمح لطلب قديم أو تابع لحساب سابق باستبدال القائمة الحالية.
    if (
      requestId !== savedConversationsRequest ||
      getCurrentUserId() !== userId
    ) return;

    savedConversations = data || [];
    try {
      projectsLoading = true;
      const { data: projectRows, error: projectError } = await sb.from('projects')
        .select('id,name,description,instructions,color,created_at,updated_at')
        .eq('user_id', userId).order('updated_at', { ascending: false });
      if (projectError) throw projectError;
      if (requestId === savedConversationsRequest && getCurrentUserId() === userId) {
        kelmaProjects = projectRows || [];
        if (activeProjectId && !kelmaProjects.some(project => project.id === activeProjectId)) activeProjectId = null;
      }
    } catch (projectError) {
      if (requestId === savedConversationsRequest && getCurrentUserId() === userId) {
        console.warn('Load projects:', projectError);
      }
    } finally {
      // An older account's request must not clear the loading state owned by
      // a newer request/session.
      if (requestId === savedConversationsRequest && getCurrentUserId() === userId) {
        projectsLoading = false;
      }
    }

    // The account or a newer refresh may have changed while projects loaded.
    if (
      requestId !== savedConversationsRequest ||
      getCurrentUserId() !== userId
    ) return;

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
  // messages.attachments is JSONB in the active Supabase schema. Sending a
  // second INSERT with JSON.stringify after an arbitrary error is unsafe:
  // the first INSERT may already have committed while its response was lost,
  // and JSON.stringify would store a JSON string rather than a JSON array.
  const { data, error } = await sb
    .from('messages')
    .insert(row)
    .select('id')
    .single();
  if (error) throw error;
  return data;
}

async function removeStoragePaths(paths, expectedUserId = getCurrentUserId()) {
  const list = [...new Set((paths || []).filter(path => typeof path === 'string' && path))];
  if (!list.length || !sb) return [];

  const runner = window.KelmaAttachmentCleanupRunner;
  if (typeof runner?.removeInBatches !== 'function') {
    throw new Error('Batched Storage deletion is unavailable; cleanup was stopped safely.');
  }

  return runner.removeInBatches(list, expectedUserId, {
    getUserId: getCurrentUserId,
    removeBatch: async batch => {
      const { error } = await sb.storage
        .from(ATTACHMENTS_BUCKET)
        .remove(batch);
      if (error) {
        console.warn('Storage cleanup error:', error);
        throw error;
      }
    },
    batchSize: 1000
  });
}

async function getMessageAttachmentPaths(conversationId = null) {
  if (!sb) return [];
  const pager = window.KelmaAttachmentReferencePager;
  if (typeof pager?.collectByCursor !== 'function') {
    throw new Error('Attachment reference pagination is unavailable; cleanup was stopped safely.');
  }

  const rows = await pager.collectByCursor(async (cursor, pageSize) => {
    let query = sb.from('messages')
      .select('id,attachments')
      .order('id', { ascending: true })
      .limit(pageSize);
    if (conversationId) query = query.eq('conversation_id', conversationId);
    if (cursor) query = query.gt('id', cursor);

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }, 1000);

  const paths = [];
  rows.forEach(row => {
    normalizeAttachments(row?.attachments).forEach(attachment => {
      if (attachment?.path) paths.push(attachment.path);
    });
  });
  return paths;
}

async function getUserConversationIds(userId) {
  if (!sb || !userId) return [];
  const pager = window.KelmaAttachmentReferencePager;
  if (typeof pager?.collectByCursor !== 'function') {
    throw new Error('Conversation pagination is unavailable; bulk cleanup was stopped safely.');
  }

  const rows = await pager.collectByCursor(async (cursor, pageSize) => {
    let query = sb.from('conversations')
      .select('id')
      .eq('user_id', userId)
      .order('id', { ascending: true })
      .limit(pageSize);
    if (cursor) query = query.gt('id', cursor);

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }, 1000);

  return rows.map(item => item?.id).filter(Boolean);
}

async function removeUnreferencedStoragePaths(paths, expectedUserId = getCurrentUserId()) {
  const candidates = [...new Set((paths || []).filter(path => typeof path === 'string' && path))];
  if (!candidates.length || !sb) return { removed: [], retained: [] };
  return KelmaAttachmentCleanupRunner.removeUnreferenced(candidates, expectedUserId, {
    getUserId: getCurrentUserId,
    getReferencedPaths: getMessageAttachmentPaths,
    selectCandidates: KelmaAttachmentCleanupPolicy.selectCandidates,
    removePaths: removeStoragePaths
  });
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

  const ownerUserId = getCurrentUserId();
  let persistenceConversationId = currentConversationId;
  const isOriginalPersistenceContext = () =>
    getCurrentUserId() === ownerUserId &&
    currentConversationId === persistenceConversationId;

  let createdConversationId = null;
  let uploadedPaths = [];
  let userMessageSaved = false;

  try {
    let conversationId = currentConversationId;
    if (!conversationId) {
      const { data, error } = await sb
        .from('conversations')
        .insert({
          user_id: ownerUserId,
          title: makeConversationTitle(userText, files) || 'محادثة جديدة',
          metadata: activeProjectId ? { project_id: activeProjectId } : {}
        })
        .select('id')
        .single();
      if (error) throw error;
      conversationId = data.id;
      createdConversationId = data.id;
      if (!isOriginalPersistenceContext()) {
        throw new Error('تغير الحساب أو المحادثة أثناء إنشاء المحادثة؛ أوقفنا الحفظ لحماية بياناتك.');
      }
      persistenceConversationId = data.id;
      currentConversationId = data.id;
      persistNavigationState();
    }

    if (!isOriginalPersistenceContext()) {
      throw new Error('تغير الحساب أو المحادثة قبل رفع المرفقات؛ أوقفنا الحفظ.');
    }

    const attachmentMetadata = files.length
      ? await uploadAttachments(files, conversationId)
      : [];
    if (!isOriginalPersistenceContext()) {
      uploadedPaths = attachmentMetadata.map(item => item.path).filter(Boolean);
      throw new Error('تغير الحساب أو المحادثة أثناء رفع المرفقات؛ أوقفنا حفظ الرسالة.');
    }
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
      ...(item.path ? { path: item.path } : {}),
      ...(item.uploadError ? { uploadError: String(item.uploadError).slice(0, 500) } : {})
    }));

    // Keep one UUID on the in-memory message across retries. If Postgres
    // committed the INSERT but its response was lost, the next attempt uses
    // the same primary key and can safely discover the already-saved row.
    const persistenceId = userMessage._persistenceId ||
      (window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
            const random = Math.random() * 16 | 0;
            return (char === 'x' ? random : (random & 0x3 | 0x8)).toString(16);
          }));
    userMessage._persistenceId = persistenceId;

    let savedUserRow;
    try {
      savedUserRow = await insertMessageRow({
        id: persistenceId,
        conversation_id: conversationId,
        role: 'user',
        content: userText,
        attachments: dbAttachments,
        metadata: userMessage.metadata || {}
      });
    } catch (insertError) {
      // A failed response does not prove that the INSERT was rolled back.
      // Only treat it as saved when the exact stable ID resolves to the same
      // user message in the intended conversation.
      const { data: existingRow, error: lookupError } = await sb
        .from('messages')
        .select('id, conversation_id, role, content')
        .eq('id', persistenceId)
        .eq('conversation_id', conversationId)
        .eq('role', 'user')
        .maybeSingle();

      if (lookupError || !existingRow || existingRow.content !== userText) {
        throw insertError;
      }
      savedUserRow = existingRow;
      console.warn('Recovered an ambiguous user-message INSERT using its stable ID.');
    }
    if (!savedUserRow?.id) throw new Error('لم يتم تأكيد حفظ رسالة المستخدم.');
    userMessage.id = savedUserRow.id;
    userMessage._conversationId = conversationId;

    // The message row now durably references its uploaded files. Mark the
    // persistence as committed before checking the mutable UI context, so a
    // later context switch cannot trigger rollback of a saved conversation.
    userMessageSaved = true;
    uploadedPaths = [];

    if (!isOriginalPersistenceContext()) {
      throw new Error('تغير الحساب أو المحادثة بعد حفظ السؤال؛ أوقفنا بقية الطلب دون تغيير الشاشة الحالية.');
    }
    // Keep the database destination attached to this message. The global
    // currentConversationId may change while network operations are awaiting.
    userMessage._uploadedAttachmentMetadata = attachmentMetadata;
    userMessage._persistedAttachments = dbAttachments;

    // The user message is now durably inserted. Refreshing the conversation
    // timestamp/list is secondary and must not turn a successful insert into
    // a reported send failure (which can make edit/regenerate restore stale UI).
    try {
      const { error: updateError } = await sb
        .from('conversations')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', conversationId)
        .eq('user_id', ownerUserId);
      if (updateError) throw updateError;
    } catch (refreshError) {
      console.warn('User message saved; conversation timestamp refresh failed:', refreshError);
    }

    if (getCurrentUserId() !== ownerUserId) return savedUserRow.id;

    try {
      await loadSavedConversations(false);
    } catch (refreshError) {
      console.warn('User message saved; conversation list refresh failed:', refreshError);
    }
    return savedUserRow.id;
  } catch (error) {
    console.error('Pending user message save error:', error);
    if (getCurrentUserId() === ownerUserId) {
      try {
        await removeUnreferencedStoragePaths(uploadedPaths, ownerUserId);
      } catch (cleanupError) {
        console.warn('Failed to clean uploaded files after message-save error:', cleanupError);
      }
    } else if (uploadedPaths.length) {
      console.warn('Skipped uploaded-file cleanup because the active account changed.');
    }

    if (createdConversationId && !userMessageSaved && getCurrentUserId() === ownerUserId) {
      try {
        const { error: cleanupError } = await sb
          .from('conversations')
          .delete()
          .eq('id', createdConversationId)
          .eq('user_id', ownerUserId);
        if (cleanupError) throw cleanupError;
        if (currentConversationId === createdConversationId &&
            getCurrentUserId() === ownerUserId) {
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

async function updatePersistedUserAttachments(
  userMessage,
  expectedAttachmentCount = userMessage?.attachments?.length || 0
) {
  if (!currentSession || !sb || !userMessage?.id) return;
  const ownerUserId = getCurrentUserId();
  const conversationId = userMessage._conversationId || currentConversationId;
  if (!ownerUserId || !conversationId) {
    throw new Error('تعذر تحديد الحساب أو المحادثة لحفظ بيانات المرفقات.');
  }
  const metadata = Array.isArray(userMessage._uploadedAttachmentMetadata)
    ? userMessage._uploadedAttachmentMetadata : [];

  // Never replace durable attachment references with an empty/partial list
  // if in-memory upload metadata is unexpectedly missing during a save retry.
  if (metadata.length !== expectedAttachmentCount) {
    throw new Error('تعذر التحقق من بيانات جميع المرفقات؛ أبقينا المرفقات المحفوظة دون تغيير. أعد فتح المحادثة وحاول مجدداً.');
  }

  const dbAttachments = metadata.map((item, index) => {
    const extractedText = String(userMessage.attachments?.[index]?.extractedText || '').slice(0, 50000);
    return {
      name: item.name,
      type: item.type,
      size: item.size,
      icon: item.icon,
      ...(item.path ? { path: item.path } : {}),
      ...(item.uploadError ? { uploadError: String(item.uploadError).slice(0, 500) } : {}),
      ...(extractedText ? { extractedText } : {})
    };
  });
  const { data, error } = await sb.from('messages')
    .update({ attachments: dbAttachments })
    .eq('id', userMessage.id)
    .eq('conversation_id', conversationId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data?.id) throw new Error('لم يؤكد الخادم تحديث مرفقات الرسالة.');
  if (getCurrentUserId() !== ownerUserId) {
    throw new Error('تغير الحساب أثناء تحديث المرفقات؛ أوقفنا متابعة الطلب.');
  }
  userMessage._persistedAttachments = dbAttachments;
}

async function saveConversation(
  userText,
  answer,
  files = [],
  userMessage = null,
  assistantMessage = null,
  targetConversationId = userMessage?._conversationId || currentConversationId
) {
  if (!currentSession || !sb || isTemporaryChat) return false;
  const ownerUserId = getCurrentUserId();
  const conversationIdAtStart = targetConversationId;
  const isSameSaveContext = () =>
    !!ownerUserId &&
    getCurrentUserId() === ownerUserId &&
    (!conversationIdAtStart || currentConversationId === conversationIdAtStart);

  try {
    if (!userMessage?.id) {
      await persistPendingUserMessage(userText, files, userMessage);
    } else if (files.length) {
      await updatePersistedUserAttachments(userMessage, files.length);
    }

    if (!userMessage?.id) throw new Error('لم يتم حفظ رسالة المستخدم بشكل مؤكد.');
    if (!isSameSaveContext()) return true;
    const conversationId = userMessage?._conversationId || targetConversationId;
    if (!conversationId) throw new Error('تعذر تحديد المحادثة الأصلية لحفظ الإجابة.');
    if (userMessage?._conversationId && targetConversationId &&
        userMessage._conversationId !== targetConversationId) {
      throw new Error('تغيرت وجهة حفظ الرسالة؛ أوقفنا العملية لحماية المحادثات.');
    }

    // Reuse one primary key if the response was committed but its network
    // acknowledgement was lost. This prevents duplicate assistant rows.
    const assistantPersistenceId = assistantMessage?._persistenceId ||
      (window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
            const random = Math.random() * 16 | 0;
            return (char === 'x' ? random : (random & 0x3 | 0x8)).toString(16);
          }));
    if (assistantMessage) assistantMessage._persistenceId = assistantPersistenceId;

    let savedAssistantRow;
    try {
      savedAssistantRow = await insertMessageRow({
        id: assistantPersistenceId,
        conversation_id: conversationId,
        role: 'assistant',
        content: answer,
        attachments: [],
        metadata: assistantMessage?.metadata || {}
      });
    } catch (insertError) {
      const { data: existingRow, error: lookupError } = await sb
        .from('messages')
        .select('id, conversation_id, role, content')
        .eq('id', assistantPersistenceId)
        .eq('conversation_id', conversationId)
        .eq('role', 'assistant')
        .maybeSingle();

      if (lookupError || !existingRow || existingRow.content !== answer) {
        throw insertError;
      }
      savedAssistantRow = existingRow;
      console.warn('Recovered an ambiguous assistant-message INSERT using its stable ID.');
    }
    if (assistantMessage && savedAssistantRow?.id) assistantMessage.id = savedAssistantRow.id;
    if (!isSameSaveContext()) return true;

    if (userMessage && Array.isArray(userMessage._uploadedAttachmentMetadata)) {
      const attachmentMetadata = userMessage._uploadedAttachmentMetadata;
      try {
        const urlMap = await createSignedAttachmentUrls(
          attachmentMetadata.map(item => item.path)
        );
        if (!isSameSaveContext()) return true;
        userMessage.attachments = attachmentMetadata.map((item, index) => ({
          ...item,
          url: item.path ? (urlMap[item.path] || null) : null,
          previewUrl: item.previewUrl ||
            userMessage.attachments?.find(old => old.name === item.name && old.size === item.size)?.previewUrl || null,
          extractedText: userMessage.attachments?.[index]?.extractedText || ''
        }));
      } catch (urlError) {
        // Signed URLs are presentation-only; the persisted storage paths remain
        // valid and URLs can be regenerated when the conversation is reopened.
        console.warn('Messages saved; signed attachment URL refresh failed:', urlError);
      }
    }

    // Both message rows are confirmed at this point. List/timestamp refreshes
    // must not report the durable answer as unsaved.
    try {
      const { error: updateError } = await sb
        .from('conversations')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', conversationId)
        .eq('user_id', ownerUserId);
      if (updateError) throw updateError;
    } catch (refreshError) {
      console.warn('Messages saved; conversation timestamp refresh failed:', refreshError);
    }

    if (isSameSaveContext()) {
      try {
        await loadSavedConversations(false);
      } catch (refreshError) {
        console.warn('Messages saved; conversation list refresh failed:', refreshError);
      }
    }
    return true;
  } catch (error) {
    console.error('Save assistant response error:', error);
    if (isSameSaveContext()) {
      showNotice('تم حفظ سؤالك ومرفقاته، لكن تعذر حفظ إجابة المساعد: ' + (error.message || 'خطأ غير معروف'));
    }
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
    if (requestId !== openConversationRequest || getCurrentUserId() !== userId) return;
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
    activeProjectId = savedConversations.find(item => item.id === id)?.metadata?.project_id || null;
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
async function removeConversationFiles(conversationId, expectedUserId = getCurrentUserId()) {
  const userId = expectedUserId;

  if (!sb || !userId || !conversationId) return;
  KelmaAttachmentCleanupGuard.assertCurrentUser(userId, getCurrentUserId);

  try {
    const folder = `${userId}/${conversationId}`;
    const prefix = `${folder}/`;
    const pageSize = 1000;
    const storageBucket = sb.storage.from(ATTACHMENTS_BUCKET);
    const pager = window.KelmaAttachmentReferencePager;

    if (!pager || typeof pager.collectStorageObjectsByCursor !== 'function' ||
        typeof storageBucket.listV2 !== 'function') {
      throw new Error('Cursor-based Storage listing is unavailable; cleanup was stopped safely.');
    }

    const objects = await pager.collectStorageObjectsByCursor(async (cursor, limit) => {
      KelmaAttachmentCleanupGuard.assertCurrentUser(userId, getCurrentUserId);
      const options = { prefix, limit };
      if (cursor) options.cursor = cursor;

      const { data, error } = await storageBucket.listV2(options);
      if (error) throw error;
      KelmaAttachmentCleanupGuard.assertCurrentUser(userId, getCurrentUserId);
      return data;
    }, pageSize);

    const paths = pager.getStorageObjectPaths(objects, prefix);

    // احذف الملفات غير المشار إليها برسائل أخرى، بما فيها فروع المحادثة.
    KelmaAttachmentCleanupGuard.assertCurrentUser(userId, getCurrentUserId);
    await removeUnreferencedStoragePaths(paths, userId);

  } catch (error) {
    console.warn('Conversation files cleanup error:', error);
    throw error;
  }
}

async function deleteSavedConversation(id) {
  if (!currentSession || !sb || !id) return;

  if (isSending) {
    showNotice('انتظر انتهاء الرد الحالي قبل حذف المحادثة.');
    return;
  }

  const userId = getCurrentUserId();
  if (!userId) {
    showNotice('تعذر التحقق من حسابك الحالي. سجّل الدخول مجدداً وحاول.');
    return;
  }

  const conversation = savedConversations.find(item => item.id === id);
  if (!conversation) {
    showNotice('تعذر العثور على المحادثة. حدّث القائمة وحاول مجدداً.');
    return;
  }

  const confirmed = await showKelmaDeleteConfirm({
    title: 'حذف المحادثة نهائياً؟',
    description: 'سيتم حذف المحادثة وجميع رسائلها ومرفقاتها نهائياً. لا يمكن التراجع عن هذا الإجراء.',
    confirmText: 'حذف المحادثة'
  });
  if (!confirmed) return;
  if (getCurrentUserId() !== userId) {
    showNotice('تغير الحساب أثناء تأكيد الحذف؛ لم نحذف أي محادثة.');
    return;
  }

  try {
    const attachmentPaths = await getMessageAttachmentPaths(id);

    // Do not let an operation started in one account continue under another.
    if (getCurrentUserId() !== userId) {
      throw new Error('تغير الحساب أثناء الحذف؛ أوقفنا العملية لحماية بيانات الحسابين.');
    }

    const { data: deleted, error } = await sb.from('conversations')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!deleted?.id) {
      throw new Error('لم يتم تأكيد حذف المحادثة. حدّث القائمة وتحقق من حالتها.');
    }

    // Database deletion is complete. Storage cleanup is a separate operation
    // and must never be reported as successful if it fails.
    let cleanupFailed = false;
    if (getCurrentUserId() === userId) {
      try {
        await removeUnreferencedStoragePaths(attachmentPaths, userId);
        KelmaAttachmentCleanupGuard.assertCurrentUser(userId, getCurrentUserId);
        await removeConversationFiles(id, userId);
      } catch (cleanupError) {
        cleanupFailed = true;
        console.warn('Conversation deleted but attachment cleanup failed:', cleanupError);
      }
    } else {
      cleanupFailed = true;
      console.warn('Skipped storage cleanup because the active account changed.');
    }

    // Never mutate the visible chat after the account/session has changed.
    if (getCurrentUserId() !== userId) {
      console.warn('Skipped conversation UI refresh because the active account changed.');
      return;
    }

    if (currentConversationId === id) {
      currentConversationId = null;
      messages = [];
      conversationHistory = [];
    }

    await loadSavedConversations(false);
    if (getCurrentUserId() !== userId) return;

    render();
    showNotice(cleanupFailed
      ? 'حُذفت المحادثة من قاعدة البيانات، لكن لم يكتمل تنظيف بعض الملفات. لم نحذف الملفات التي ما زالت مستخدمة.'
      : 'تم حذف المحادثة ومرفقاتها غير المستخدمة.');
  } catch (error) {
    console.error('Delete conversation failed:', error);
    if (getCurrentUserId() === userId) {
      showNotice('تعذر تأكيد حذف المحادثة: ' + (error.message || 'خطأ غير معروف'));
    }
  }
}

function closeRenameConversationModal() {
  document.getElementById('kelmaRenameModal')?.remove();
}

async function renameConversation(id) {
  if (!currentSession || !sb || !id) return;

  const conversation = savedConversations.find(item => item.id === id);
  if (!conversation) {
    showNotice('تعذر العثور على المحادثة. حدّث القائمة وحاول مجدداً.');
    return;
  }
  if (document.getElementById('kelmaRenameModal')) return;

  const modal = document.createElement('div');
  modal.id = 'kelmaRenameModal';
  modal.className = 'kelma-project-modal';
  modal.innerHTML = `
    <div class="kelma-project-dialog" role="dialog" aria-modal="true" aria-labelledby="kelmaRenameTitle">
      <button type="button" class="kelma-project-close" aria-label="إغلاق">×</button>
      <div class="kelma-project-modal-icon" aria-hidden="true">✎</div>
      <h2 id="kelmaRenameTitle">إعادة تسمية المحادثة</h2>
      <p>اكتب عنواناً واضحاً يسهل عليك العثور على هذه المحادثة لاحقاً.</p>
      <form id="kelmaRenameForm">
        <label for="kelmaRenameInput">اسم المحادثة</label>
        <input id="kelmaRenameInput" name="conversationName" type="text" maxlength="80" autocomplete="off" required>
        <div class="kelma-project-modal-actions">
          <button type="button" class="kelma-project-cancel">إلغاء</button>
          <button type="submit" class="kelma-project-submit">حفظ الاسم</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(modal);

  const input = modal.querySelector('#kelmaRenameInput');
  const form = modal.querySelector('#kelmaRenameForm');
  input.value = String(conversation.title || '').slice(0, 80);
  const close = () => closeRenameConversationModal();
  modal.addEventListener('click', event => { if (event.target === modal) close(); });
  modal.querySelector('.kelma-project-close').addEventListener('click', close);
  modal.querySelector('.kelma-project-cancel').addEventListener('click', close);
  modal.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const title = String(input.value || '').trim().slice(0, 80);
    if (!title) {
      input.focus();
      showNotice('اكتب اسماً صحيحاً للمحادثة.');
      return;
    }
    if (title === String(conversation.title || '').trim()) {
      close();
      return;
    }

    const submit = form.querySelector('.kelma-project-submit');
    submit.disabled = true;
    submit.textContent = 'جارٍ الحفظ…';
    const userId = getCurrentUserId();
    if (!userId) {
      submit.disabled = false;
      submit.textContent = 'حفظ الاسم';
      showNotice('تعذر التحقق من حسابك الحالي. سجّل الدخول مجدداً وحاول.');
      return;
    }
    try {
      const { data, error } = await sb
        .from('conversations')
        .update({ title, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', userId)
        .select('id,title,created_at,updated_at,is_pinned,is_archived')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('لم يتم العثور على المحادثة أو لا تملك صلاحية تعديلها.');
      if (getCurrentUserId() !== userId) {
        modal.remove();
        return;
      }
      savedConversations = savedConversations.map(item => item.id === id ? { ...item, ...data } : item);
      close();
      render();
      showNotice('تم تغيير اسم المحادثة.');
    } catch (error) {
      console.error('Rename conversation:', error);
      if (getCurrentUserId() === userId && modal.isConnected) {
        submit.disabled = false;
        submit.textContent = 'حفظ الاسم';
        showNotice('تعذرت إعادة التسمية: ' + (error.message || 'خطأ غير معروف'));
      } else {
        modal.remove();
      }
    }
  });

  requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

async function exportKelmaAccountData(format = 'json') {
  if (!currentSession || !sb) { showNotice('سجّل الدخول أولاً لتصدير بيانات حسابك.'); return; }
  const kind = format === 'html' ? 'html' : 'json';
  const userId = getCurrentUserId();
  const buttons = ['kelmaExportJsonButton','kelmaExportHtmlButton'].map(id=>document.getElementById(id)).filter(Boolean);
  if (buttons.some(button=>button.disabled)) return;
  buttons.forEach(button=>{button.disabled=true;button.dataset.originalText=button.textContent;button.textContent='جارٍ التجهيز…';});
  showNotice('جارٍ جمع بيانات الحساب والمحادثات لتجهيز ملف التصدير.');
  const fetchAllRows=async(table,select,configure=query=>query)=>{
    const rows=[];let offset=0;const pageSize=500;
    while(true){const {data,error}=await configure(sb.from(table).select(select)).range(offset,offset+pageSize-1);if(error)throw error;const batch=data||[];rows.push(...batch);if(batch.length<pageSize)break;offset+=batch.length;}
    return rows;
  };
  try{
    const [conversations,projects]=await Promise.all([
      fetchAllRows('conversations','id,title,created_at,updated_at,is_pinned,is_archived,metadata',q=>q.eq('user_id',userId).order('created_at',{ascending:true}).order('id',{ascending:true})),
      fetchAllRows('projects','id,name,description,instructions,color,created_at,updated_at',q=>q.eq('user_id',userId).order('created_at',{ascending:true}).order('id',{ascending:true}))
    ]);
    const messages=[],ids=conversations.map(item=>item.id),pageSize=500;
    for(let index=0;index<ids.length;index+=100){const group=ids.slice(index,index+100);let offset=0;while(true){
      const {data,error}=await sb.from('messages').select('id,conversation_id,role,content,attachments,metadata,created_at').in('conversation_id',group).order('created_at',{ascending:true}).order('id',{ascending:true}).range(offset,offset+pageSize-1);
      if(error)throw error;const batch=data||[];messages.push(...batch);if(batch.length<pageSize)break;offset+=batch.length;
    }if(getCurrentUserId()!==userId)throw new Error('تغير الحساب أثناء تجهيز التصدير. أعد المحاولة.');}
    if(getCurrentUserId()!==userId)throw new Error('تغير الحساب أثناء تجهيز التصدير. أعد المحاولة.');
    const payload={format:'kelma-ai-account-export',version:1,exportedAt:new Date().toISOString(),account:{email:currentSession?.user?.email||null},projects,conversations,messages,
      localPreferences:{theme:safeGetItem('kelma_app_theme')||'dark',chatAppearance:safeGetItem('kelma_chat_appearance')||'comfortable',language:safeGetItem('kelma_language')||'ar',memoryConsent:safeGetItem(getSmartMemoryConsentStorageKey())==='true',smartMemory:safeGetItem(getSmartMemoryConsentStorageKey())==='true'?(safeGetItem(getSmartMemoryStorageKey())||''):null},
      notes:['يتضمن هذا التصدير بيانات المحادثات والرسائل والمشاريع وبيانات المرفقات الوصفية.','لا يتضمن كلمات المرور أو رموز الجلسات أو مفاتيح الخدمات أو محتوى الملفات الثنائية المرفقة.']};
    let blob,ext;
    if(kind==='html'){
      const esc=v=>escapeHtml(v==null?'':(typeof v==='string'?v:JSON.stringify(v,null,2)));
      const byConversation=new Map();messages.forEach(m=>{if(!byConversation.has(m.conversation_id))byConversation.set(m.conversation_id,[]);byConversation.get(m.conversation_id).push(m);});
      const projectHtml=projects.length?projects.map(p=>'<article class="project"><h3>'+esc(p.name||'مشروع بدون اسم')+'</h3>'+(p.description?'<p>'+esc(p.description)+'</p>':'')+'</article>').join(''):'<p class="empty">لا توجد مشاريع محفوظة.</p>';
      const chatsHtml=conversations.length?conversations.map(c=>{
        const list=byConversation.get(c.id)||[];
        const body=list.length?list.map(m=>'<article class="message"><header><b>'+esc(m.role==='user'?'أنت':m.role==='assistant'?'كلمة AI':m.role||'رسالة')+'</b><time>'+esc(m.created_at||'')+'</time></header><div class="content">'+esc(m.content||'')+'</div>'+(m.attachments?'<details><summary>بيانات المرفقات</summary><pre>'+esc(m.attachments)+'</pre></details>':'')+'</article>').join(''):'<p class="empty">لا توجد رسائل.</p>';
        return '<details class="chat" open><summary>'+esc(c.title||'محادثة بدون عنوان')+' <small>'+list.length+' رسالة</small></summary>'+body+'</details>';
      }).join(''):'<p class="empty">لا توجد محادثات محفوظة.</p>';
      const html='<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>بيانات حسابك - كلمة AI</title><style>*{box-sizing:border-box}body{margin:0;background:#f3f5f3;color:#202923;font:15px/1.85 Tahoma,Arial,sans-serif}.wrap{max-width:920px;margin:auto;padding:24px 14px 50px}.hero{background:#101812;color:white;padding:24px;border-radius:18px}.brand{color:#c4f52b;font-weight:bold}.hero h1{margin:8px 0}.muted,small,time{color:#829087;font-size:12px}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:14px 0}.stat,.panel,.project,.chat,.message{background:white;border:1px solid #e1e7e2;border-radius:12px}.stat{text-align:center;padding:12px}.stat b{display:block;font-size:22px}.panel{padding:16px;margin-top:14px}.panel h2{font-size:18px;margin:0 0 12px}.project,.message{padding:12px;margin:9px 0}.project h3{margin:0}.chat{margin:9px 0;padding:12px}.chat summary{cursor:pointer;font-weight:bold}.message header{display:flex;justify-content:space-between;gap:8px;margin-bottom:7px}.content{white-space:pre-wrap;overflow-wrap:anywhere}.empty{color:#78847b}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f5f7f5;padding:9px}.note{background:#f4f7ef;padding:10px;border-radius:9px;font-size:12px}@media(max-width:560px){.wrap{padding:12px 9px 35px}.hero{padding:18px}.stats{gap:6px}.stat{padding:9px 3px}.panel{padding:12px}}</style></head><body><main class="wrap"><header class="hero"><div class="brand">كلمة AI</div><h1>نسخة من بيانات حسابك</h1><div class="muted">تاريخ التصدير: '+esc(new Date(payload.exportedAt).toLocaleString('ar'))+'<br>البريد: '+esc(payload.account.email||'غير متوفر')+'</div></header><section class="stats"><div class="stat"><b>'+projects.length+'</b>مشروع</div><div class="stat"><b>'+conversations.length+'</b>محادثة</div><div class="stat"><b>'+messages.length+'</b>رسالة</div></section><section class="panel"><h2>المشاريع</h2>'+projectHtml+'</section><section class="panel"><h2>المحادثات والرسائل</h2>'+chatsHtml+'</section><section class="panel"><h2>ملاحظات التصدير</h2>'+payload.notes.map(n=>'<p class="note">'+esc(n)+'</p>').join('')+'<p class="note">تفضيلات التطبيق: '+esc(payload.localPreferences)+'</p></section></main></body></html>';
      blob=new Blob(['\uFEFF',html],{type:'text/html;charset=utf-8'});ext='html';
    }else{blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'});ext='json';}
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='kelma-ai-data-'+new Date().toISOString().slice(0,10)+'.'+ext;link.style.display='none';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    showNotice(kind==='html'?'تم تجهيز نسخة HTML القابلة للقراءة وبدء تنزيلها.':'تم تجهيز ملف JSON وبدء تنزيله.');
  }catch(error){console.error('Export account data:',error);showNotice(error?.message||'تعذر تصدير بياناتك. حاول مرة أخرى.');}
  finally{buttons.forEach(button=>{button.disabled=false;button.textContent=button.dataset.originalText||(button.id==='kelmaExportHtmlButton'?'تصدير HTML':'تصدير JSON');delete button.dataset.originalText;});}
}

async function deleteAllConversations() {
  if (!currentSession || !sb) return;

  if (isSending) {
    showNotice('انتظر انتهاء الطلب الحالي أولاً.');
    return;
  }

  const userId = getCurrentUserId();
  if (!userId) {
    showNotice('تعذر التحقق من حسابك الحالي. سجّل الدخول مجدداً وحاول.');
    return;
  }

  const confirmed = await showKelmaDeleteConfirm({
    title: 'حذف جميع المحادثات؟',
    description: 'سيتم حذف جميع محادثاتك المحفوظة ورسائلها ومرفقاتها نهائياً. لا يمكن التراجع عن هذا الإجراء.',
    confirmText: 'حذف جميع المحادثات'
  });
  if (!confirmed) return;
  if (getCurrentUserId() !== userId) {
    showNotice('تغير الحساب أثناء تأكيد الحذف؛ لم نحذف أي محادثات.');
    return;
  }

  openConversationRequest++;

  try {
    const ids = await getUserConversationIds(userId);
    if (!ids.length) {
      showNotice('لا توجد محادثات محفوظة لحذفها.');
      return;
    }

    const attachmentPaths = await getMessageAttachmentPaths();
    if (getCurrentUserId() !== userId) {
      throw new Error('تغير الحساب أثناء تجهيز الحذف؛ أوقفنا العملية لحماية بياناتك.');
    }

    // Small batches avoid oversized PostgREST IN filters and keep RETURNING
    // responses below the project's row-return limit.
    const batchSize = 200;
    const deletedIds = [];
    const deletionErrors = [];

    for (let offset = 0; offset < ids.length; offset += batchSize) {
      if (getCurrentUserId() !== userId) {
        deletionErrors.push(new Error('تغير الحساب أثناء الحذف؛ أوقفنا بقية الدفعات.'));
        break;
      }

      const batch = ids.slice(offset, offset + batchSize);
      try {
        const { data, error } = await sb.from('conversations')
          .delete()
          .eq('user_id', userId)
          .in('id', batch)
          .select('id');

        if (error) throw error;
        const confirmedIds = (data || []).map(row => row.id).filter(Boolean);
        deletedIds.push(...confirmedIds);

        const confirmedSet = new Set(confirmedIds);
        const missing = batch.filter(id => !confirmedSet.has(id));
        if (missing.length) {
          deletionErrors.push(new Error('لم يتم تأكيد حذف ' + missing.length + ' محادثة في إحدى الدفعات.'));
          break;
        }
      } catch (batchError) {
        deletionErrors.push(batchError);
        break;
      }
    }

    const deletedSet = new Set(deletedIds);
    const incomplete = ids.filter(id => !deletedSet.has(id));
    const cleanupErrors = [];

    if (getCurrentUserId() === userId) {
      try {
        await removeUnreferencedStoragePaths(attachmentPaths, userId);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError);
      }

      for (const id of deletedIds) {
        try {
          KelmaAttachmentCleanupGuard.assertCurrentUser(userId, getCurrentUserId);
          await removeConversationFiles(id, userId);
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError);
        }
      }
    } else {
      cleanupErrors.push(new Error('تم تبديل الحساب؛ تم إيقاف تنظيف التخزين.'));
    }

    if (getCurrentUserId() !== userId) {
      console.warn('Skipped bulk deletion UI refresh because the active account changed.');
      return;
    }

    currentConversationId = null;
    messages = [];
    conversationHistory = [];
    await loadSavedConversations(false);
    if (getCurrentUserId() !== userId) return;
    render();

    if (incomplete.length || deletionErrors.length) {
      console.warn('Bulk conversation deletion was partial:', deletionErrors);
      showNotice('حُذف ' + deletedIds.length + ' من أصل ' + ids.length +
        ' محادثة. لم تكتمل العملية؛ حدّث القائمة وأعد المحاولة للمحادثات المتبقية.');
    } else if (cleanupErrors.length) {
      console.warn('Bulk conversation storage cleanup errors:', cleanupErrors);
      showNotice('حُذفت جميع المحادثات من قاعدة البيانات، لكن تعذر تنظيف بعض الملفات من التخزين.');
    } else {
      showNotice('تم حذف جميع المحادثات ومرفقاتها غير المستخدمة.');
    }
  } catch (error) {
    console.error('Delete all conversations failed:', error);
    if (getCurrentUserId() === userId) {
      showNotice('تعذر إكمال حذف المحادثات: ' + (error.message || 'خطأ غير معروف'));
    }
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
      <button class="history-card-main" onclick="openSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">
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
          <button type="button" onclick="renameConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">إعادة تسمية</button>

          <button type="button" class="item-delete" onclick="deleteSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">حذف</button>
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
      <button class="sidebar-item-open" aria-current="${item.id === currentConversationId ? 'page' : 'false'}" aria-label="فتح المحادثة: ${escapeHtml(item.title || 'محادثة')}" title="${escapeHtml(item.title || 'محادثة')}" onclick="openSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">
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
          <button type="button" onclick="renameConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">إعادة تسمية</button>
          <button type="button" class="item-delete" onclick="deleteSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">حذف</button>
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
        more.hidden = conversationSearchLoading || conversationSearchError || count <= 8 || sidebarShowAll;
        more.textContent = 'عرض المزيد';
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
        const conversationBatchSize = 100;
        const patterns = terms.map(term => buildArabicSearchPattern(term));

        // Keep each IN filter small so large accounts do not exceed URL/query limits.
        for (let batchStart = 0; batchStart < ids.length; batchStart += conversationBatchSize) {
          if (requestId !== conversationSearchRequest) return;
          const conversationIds = ids.slice(batchStart, batchStart + conversationBatchSize);
          let offset = 0;

          while (true) {
            if (requestId !== conversationSearchRequest) return;
            let request = sb.from('messages')
              .select('conversation_id,content')
              .in('conversation_id', conversationIds)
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

    // لا نعدّ تعارض المسار نجاحاً إلا بعد التحقق من تطابق محتوى الملف المخزّن.
    if (/already exists|duplicate/i.test(error.message || '')) {
      const recovery = window.KelmaAttachmentUploadRecovery;
      const matches = recovery && await recovery.verifyDuplicateUpload(
        file,
        () => sb.storage.from(ATTACHMENTS_BUCKET).download(path)
      );
      if (matches) return null;
      error = new Error('مسار الملف موجود لكن تعذر التحقق من تطابق محتواه؛ لم نعتبر الرفع ناجحاً.');
    }

    // فشل شبكة من المكتبة: نجرّب الرفع المباشر
    if (/fetch|network|load failed/i.test(error.message || '')) {
      const restError = await uploadViaRest(file, path, mime);

      if (!restError) return null;

      if (/already exists|duplicate/i.test(restError.message || '')) {
        const recovery = window.KelmaAttachmentUploadRecovery;
        const matches = recovery && await recovery.verifyDuplicateUpload(
          file,
          () => sb.storage.from(ATTACHMENTS_BUCKET).download(path)
        );
        if (matches) return null;
        error = new Error('مسار الملف موجود لكن تعذر التحقق من تطابق محتواه؛ لم نعتبر الرفع ناجحاً.');
      } else {
        error = restError;
      }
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
        pending.then(url => {
          if (!attachmentUrlGuard.isCurrent(generation)) return;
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
    const resolveByPath = new Map();
    const promiseByPath = new Map();
    const settledPaths = new Set();

    // Every in-flight entry resolves to one URL string, regardless of whether
    // the request originated from the single-item or batch helper.
    batch.forEach(path => {
      let resolvePath;
      const pathPromise = new Promise(resolve => { resolvePath = resolve; });
      resolveByPath.set(path, resolvePath);
      promiseByPath.set(path, pathPromise);
      attachmentUrlInflight.set(path, pathPromise);
    });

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
      batch.forEach(path => resolveByPath.get(path)?.(null));
      batch.forEach(path => {
        if (attachmentUrlInflight.get(path) === promiseByPath.get(path)) {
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
        rememberAttachmentUrl(path, url);
        map[path] = url;
      }
      resolveByPath.get(path)?.(url);
      settledPaths.add(path);
    }

    // Resolve any remaining waiters if the account/session changed mid-batch.
    batch.forEach(path => {
      if (!settledPaths.has(path)) resolveByPath.get(path)?.(null);
      if (attachmentUrlInflight.get(path) === promiseByPath.get(path)) {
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

  // لا تسمح لطلب بدأ في جلسة سابقة بتحديث واجهة الحساب الحالي.
  const generation = attachmentUrlGuard.generation();
  button.disabled = true;
  button.textContent = 'جارٍ إعادة التحميل…';
  attachmentUrlCache.delete(path);

  let url = null;
  // محاولتان قصيرتان تفصل بينهما مهلة، مع إبقاء زر المحاولة عند استمرار الانقطاع.
  for (let attempt = 0; attempt < 2 && !url; attempt++) {
    url = await createSignedAttachmentUrl(path);
    if (!attachmentUrlGuard.isCurrent(generation)) return;
    if (!url && attempt === 0) {
      await sleep(900);
      if (!attachmentUrlGuard.isCurrent(generation)) return;
    }
  }

  if (!attachmentUrlGuard.isCurrent(generation) || !box.isConnected) return;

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

  // أوقف أي تنزيل بدأ في جلسة حساب سابقة عند تبديل الحساب أو تسجيل الخروج.
  const generation = attachmentUrlGuard.generation();
  const operationUserId = getCurrentUserId();
  const isCurrentDownload = () =>
    attachmentUrlGuard.isCurrent(generation) &&
    getCurrentUserId() === operationUserId;

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (!isCurrentDownload()) return;
      if (attempt > 0) attachmentUrlCache.delete(path);
      const url = await createSignedAttachmentUrl(path);
      if (!isCurrentDownload()) return;
      if (!url) throw new Error('تعذر إنشاء رابط آمن للملف.');

      const response = await fetch(url);
      if (!isCurrentDownload()) return;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          attachmentUrlCache.delete(path);
          throw new Error('انتهت صلاحية الرابط أو تعذر الوصول إلى الملف.');
        }
        throw new Error('فشل تنزيل الملف (' + response.status + ').');
      }

      const blob = await response.blob();
      if (!isCurrentDownload()) return;
      if (!blob.size) throw new Error('الملف الذي تم استلامه فارغ.');

      const objectUrl = URL.createObjectURL(blob);
      if (!isCurrentDownload()) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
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
      if (!isCurrentDownload()) return;
      lastError = error;
      if (attempt === 0) await sleep(500);
    }
  }

  if (!isCurrentDownload()) return;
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

  const extractionValidator = window.KelmaAttachmentExtractionResponse;
  if (!extractionValidator || typeof extractionValidator.validate !== 'function') {
    throw new Error('تعذر تحميل وحدة التحقق من الملفات؛ لم نرسل السؤال إلى المساعد.');
  }
  return extractionValidator.validate(result, documents);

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
    (_, alt, url) => {
      try {
        const parsedUrl = new URL(unescapeHtml(url));
        if ((parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
            parsedUrl.username || parsedUrl.password) return alt;
        const safeUrl = escapeHtml(parsedUrl.href);
        return '<figure class="answer-image"><img src="' + safeUrl + '" alt="' + alt + '" loading="lazy" referrerpolicy="no-referrer"><figcaption>' + alt + '</figcaption></figure>';
      } catch {
        return alt;
      }
    }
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

function renderKelmaHomeDashboard() {
  const recent = (Array.isArray(savedConversations) ? savedConversations : [])
    .filter(item => !item.archived_at && !item.is_archived)
    .slice(0, 2);
  const recentMarkup = recent.length ? recent.map(item => `
    <button type="button" class="kelma-home-recent-item" onclick="openSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">
      <span class="kelma-home-recent-mark"><img src="brain.svg" alt="" aria-hidden="true"></span>
      <span><strong>${escapeHtml(item.title || 'محادثة جديدة')}</strong><small>تابع محادثتك</small></span><b>‹</b>
    </button>`).join('') : '<p class="kelma-home-muted">ستظهر محادثاتك الأخيرة هنا بعد بدء الاستخدام.</p>';
  return `
    <section class="kelma-home-dashboard" aria-label="لوحة Kelma AI الرئيسية">
      <div class="kelma-home-hero">
        <div class="kelma-home-hero-copy">
          <span class="kelma-home-eyebrow">KELMA AI · YOUR INTELLIGENT WORKSPACE</span>
          <h1>👋 مرحباً بك في <em>Kelma AI</em></h1>
          <p>منصتك الشاملة للذكاء الاصطناعي... كل ما تحتاجه في مكان واحد.</p>
          <div class="kelma-home-orb" aria-hidden="true"><img src="brain.svg" alt="" class="kelma-home-brand-icon"><i></i><b></b></div>
        </div>
        <div class="kelma-home-prompt-hint"><span>✦</span> ابدأ محادثتك مع كلمة AI واكتشف أدواتك الذكية من مكان واحد.</div>
      </div>
      <div class="kelma-home-tools" aria-label="أدوات Kelma AI">
        <button type="button" class="kelma-home-tool kelma-home-tool-tutor" onclick="useSuggestion(0)"><span class="kelma-home-tool-icon">🎓</span><strong>التعليم والتحليل</strong><small>تعلّم، حلّل، واكتشف</small><b>←</b></button>
        <button type="button" class="kelma-home-tool kelma-home-tool-code" onclick="useSuggestion(1)"><span class="kelma-home-tool-icon">⌘</span><strong>البرمجة والتطوير</strong><small>اكتب كودك بسهولة</small><b>←</b></button>
        <button type="button" class="kelma-home-tool kelma-home-tool-media" onclick="openLibraryPage('images')"><span class="kelma-home-tool-icon">▧</span><strong>إنشاء الصور والفيديو</strong><small>استكشف أدوات الوسائط</small><b>←</b></button>
        <button type="button" class="kelma-home-tool kelma-home-tool-trading" onclick="go('trading')"><span class="kelma-home-tool-icon">▥</span><strong>مركز التداول الذكي</strong><small>تداول بذكاء وأمان</small><b>←</b></button>
        <button type="button" class="kelma-home-tool kelma-home-tool-all" onclick="go('agency')"><span class="kelma-home-tool-icon">▦</span><strong>جميع الأدوات</strong><small>أدوات متقدمة ومتنوعة</small><b>←</b></button>
      </div>
      <div class="kelma-home-panels">
        <section class="kelma-home-panel kelma-home-status"><h2><span>●</span> حالة المنصة</h2><strong>مرحباً بك في مساحة عملك</strong><p>اختر أداة أو ابدأ محادثة جديدة للانطلاق.</p><button type="button" onclick="openSettingsSection('main')">إعدادات المنصة ←</button></section>
        <section class="kelma-home-panel kelma-home-quick"><h2>⚡ أدوات سريعة</h2><div class="kelma-home-quick-grid"><button type="button" onclick="go('agency')">✦ وكالة المساعدين</button><button type="button" onclick="openLibraryPage('images')">▧ معرض الصور</button><button type="button" onclick="go('history')">◷ سجل المحادثات</button><button type="button" onclick="openSettingsSection('main')">⚙ الإعدادات</button></div></section>
        <section class="kelma-home-panel kelma-home-recent"><h2>◴ أحدث المحادثات <button type="button" onclick="go('history')">عرض الكل ←</button></h2><div class="kelma-home-recent-list">${recentMarkup}</div></section>
      </div>
      <button type="button" class="kelma-home-trading-banner" onclick="go('trading')"><span class="kelma-home-chart" aria-hidden="true">▂▅▃▆▇▃▅▇</span><span><small>محاكاة فقط · لا يوجد تداول حقيقي</small><strong>مركز التداول الذكي – بيئة محاكاة تعليمية متقدمة</strong></span><b>ابدأ الآن　←</b></button>
    </section>`;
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
    return renderKelmaHomeDashboard();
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
        <div class="generation-status" role="status" aria-live="polite" aria-atomic="true">
          <img class="brain-thinking" src="brain.svg" alt="" aria-hidden="true">
          <span class="generation-status-copy">كلمة AI تفكر في سؤالك...</span>
          ${searchProgress && !['complete', 'failed'].includes(searchProgress.stage) ? '<span class="thinking-search-indicator" aria-label="البحث المباشر جارٍ" title="البحث المباشر جارٍ"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.7"></circle><path d="m16 16 5 5"></path></svg></span>' : ''}
          <button type="button" onclick="stopGeneration()" aria-label="إيقاف توليد الإجابة">إيقاف</button>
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
      const pollHeaders = await getApiAuthHeaders();
      // Authentication headers may resolve after the search was cancelled,
      // cleared, or switched to its normal-chat fallback. Do not issue a stale
      // progress request once that context is no longer active.
      if (signal.aborted || !isSending || !searchProgress) return;
      const response = await fetch(
        API_URL + '/api/search/progress/' + encodeURIComponent(searchId),
        { method: 'GET', headers: pollHeaders, cache: 'no-store', signal }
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
    const memoryRowsBuilder = window.KelmaConversationMemory?.buildArchivedConversationMemoryFromRows;
    if (typeof memoryRowsBuilder !== 'function') {
      console.warn('Cross-conversation memory skipped: shared memory filter unavailable.');
      return [];
    }
    const { data: conversations, error: conversationsError } = await sb
      .from('conversations').select('id').eq('user_id', userId)
      .order('updated_at', { ascending: false }).limit(500);
    if (conversationsError) throw conversationsError;
    const conversationIds = (conversations || []).map(item => item?.id)
      .filter(id => id && id !== currentConversationId);
    if (!conversationIds.length) return [];
    const { data, error } = await sb.from('messages')
      .select('conversation_id,role,content,created_at')
      .in('conversation_id', conversationIds).in('role', ['user', 'assistant'])
      .order('created_at', { ascending: false }).limit(1000);
    if (error) throw error;
    const filteredMemory = memoryRowsBuilder(data || [], {
      maxPairs: 4, maxChars: 2600, currentMessage
    });
    return filteredMemory.map(item => ({
      role: item.role, text: String(item.parts?.[0]?.text || '')
    })).filter(item => item.text);
  } catch (error) {
    console.warn('Cross-conversation memory retrieval skipped:', error?.name || 'Error');
    return [];
  }
}

async function sendPrompt(customPrompt, retryUserMessage = null) {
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

  const userMessage = retryUserMessage ? {
    ...retryUserMessage,
    role: 'user',
    content: promptText,
    retryFiles: [...files],
    attachments: Array.isArray(retryUserMessage.attachments) && retryUserMessage.attachments.length
      ? retryUserMessage.attachments
      : files.map(file => ({
          name: file.name,
          type: getFileMime(file),
          size: file.size,
          icon: getAttachmentIcon(file),
          previewUrl: isImageFile(file)
            ? (attachmentPreviewUrls.get(file) || createAttachmentPreview(file))
            : null
        }))
  } : {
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

  // Retry replaces the existing user/error pair only after all send preflight
  // checks above have passed. This keeps the original transcript visible when
  // offline, busy, or attachment/auth guards reject the retry.
  let replacedRetryPair = false;
  if (retryUserMessage) {
    const retryIndex = messages.findIndex(item =>
      item === retryUserMessage ||
      (retryUserMessage.id && item?.id === retryUserMessage.id)
    );
    if (retryIndex >= 0) {
      const following = messages[retryIndex + 1];
      if (following?.role === 'assistant' && (following.isError || following.isCancelled)) {
        messages.splice(retryIndex, 2, userMessage);
        replacedRetryPair = true;
      }
    }
  }
  if (!replacedRetryPair) messages.push(userMessage);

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
  const requestUserId = getCurrentUserId();

  render();
  if (searchId) startSearchProgressPolling(searchId, controller.signal);

  try {
    if (currentSession && !isTemporaryChat) {
      await persistPendingUserMessage(promptText, files, userMessage);
      requestConversationId = userMessage._conversationId || requestConversationId;
    }

    if (
      requestConversationVersion !== openConversationRequest ||
      requestConversationId !== currentConversationId ||
      requestUserId !== getCurrentUserId() ||
      page !== 'chat'
    ) {
      throw new DOMException('تغير الحساب أو المحادثة أثناء تجهيز الرسالة؛ أوقفنا الإرسال لحماية بياناتك.', 'AbortError');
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
      if (
        requestConversationVersion !== openConversationRequest ||
        requestConversationId !== currentConversationId ||
        requestUserId !== getCurrentUserId() ||
        page !== 'chat'
      ) {
        throw new DOMException('تغير الحساب أو المحادثة أثناء استرجاع السياق؛ أوقفنا الإرسال.', 'AbortError');
      }
      if (savedFactHistory.length) previousHistory = [...savedFactHistory, ...previousHistory];
    }

    const isTablePrompt = /(?:^|\s)(?:جدول|جداول|جدولاً|جداولاً|table|tables)(?:$|\s|[،,.!?؟؛:])/i.test(messageText);
    const useStreamingChat = !webSearchEnabled && !files.length && !images.length &&
      !attachmentsText.trim() && !isOpenRouterDiagnostic && !isTablePrompt;
    const requestHeaders = await getApiAuthHeaders({ 'Content-Type': 'application/json' });
    if (
      requestConversationVersion !== openConversationRequest ||
      requestConversationId !== currentConversationId ||
      requestUserId !== getCurrentUserId() ||
      page !== 'chat' ||
      controller.signal.aborted
    ) {
      throw new DOMException('تغير سياق الحساب أو المحادثة قبل إرسال الطلب؛ أوقفنا الإرسال لحماية بياناتك.', 'AbortError');
    }
    let response = await fetch(
      API_URL + (webSearchEnabled ? '/api/search' : (useStreamingChat ? '/api/chat/stream' : '/api/chat')),
      {
        method: 'POST',
        headers: requestHeaders,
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
      let streamCompleted = false;
      let streamQuotaStatus = null;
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
        if (event.done === true) {
          streamCompleted = true;
          if (event.quota && typeof event.quota === 'object') streamQuotaStatus = event.quota;
        }
        if (typeof event.text === 'string' && event.text) {
          streamedAnswer += event.text;
          const messageNode = document.querySelector('[data-message-index="' + streamingIndex + '"] .message-content');
          if (
            requestConversationVersion !== openConversationRequest ||
            requestConversationId !== currentConversationId ||
            requestUserId !== getCurrentUserId() ||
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
      if (!streamCompleted) {
        throw new Error('انقطع اتصال البث قبل تأكيد اكتمال الإجابة. لم تُحفظ الإجابة الجزئية؛ يمكنك إعادة المحاولة.');
      }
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
      result = { answer: streamedAnswer, guestQuota: streamQuotaStatus };
    } else {
      result = await response.json().catch(() => ({}));
    }
    if (!response.ok && webSearchEnabled && !controller.signal.aborted) {
      // A provider outage is not a search-engine failure: retrying normal chat
      // would call the same unavailable model and leave the thinking state visible.
      if (result.code === 'AI_FALLBACK_UNAVAILABLE') {
        throw new Error(result.error || 'تعذر الاتصال بالنموذج الاحتياطي حالياً. يرجى المحاولة مرة أخرى.');
      }
      if (result.code === 'SEARCH_PROVIDERS_UNAVAILABLE') {
        throw new Error(result.error || 'البحث المباشر غير متاح حالياً ضمن الخدمات المجانية المفعّلة.');
      }
      // For search-only failures, stop search progress before continuing with normal chat.
      stopSearchProgressPolling();
      searchProgress = null;
      render();
      const fallbackHeaders = await getApiAuthHeaders({ 'Content-Type': 'application/json' });
      if (
        requestConversationVersion !== openConversationRequest ||
        requestConversationId !== currentConversationId ||
        requestUserId !== getCurrentUserId() ||
        page !== 'chat' ||
        controller.signal.aborted
      ) {
        throw new DOMException('تغير سياق الحساب أو المحادثة قبل إرسال الطلب الاحتياطي؛ أوقفناه لحماية بياناتك.', 'AbortError');
      }
      response = await fetch(API_URL + '/api/chat', {
        method: 'POST',
        headers: fallbackHeaders,
        signal: controller.signal,
        body: JSON.stringify({ message: isOpenRouterDiagnostic ? messageText.trim() : enhancedMessageText, userPrompt: messageText, history: previousHistory, images, attachmentsText })
      });
      result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || ('خطأ في الخادم (' + response.status + ')'));
      result.answer = (result.answer || result.response || result.message || '') +
        '\n\nتنبيه: تعذّر الوصول إلى مزود البحث، لذا هذه الإجابة من المساعد دون تحقق مباشر من مصادر الإنترنت.';
    } else if (!response.ok) {
      const serverMessage = result.error || ('خطأ في الخادم (' + response.status + ')');
      throw new Error(serverMessage);
    }
    if (
      requestConversationVersion !== openConversationRequest ||
      requestConversationId !== currentConversationId ||
      requestUserId !== getCurrentUserId() ||
      page !== 'chat'
    ) {
      throw new DOMException('تغيّر الحساب أو سياق المحادثة قبل اكتمال الرد.', 'AbortError');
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
        metadata: {},
        // Carry the same assistant row ID through a save retry for this user turn.
        ...(userMessage._assistantPersistenceId
          ? { _persistenceId: userMessage._assistantPersistenceId }
          : {})
      };
      messages.push(completedAssistantMessage);
    }
    if (userMessage._assistantPersistenceId && !completedAssistantMessage._persistenceId) {
      completedAssistantMessage._persistenceId = userMessage._assistantPersistenceId;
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
      const conversationSaved = await saveConversation(
        promptText,
        savedAnswer,
        files,
        userMessage,
        completedAssistantMessage,
        requestConversationId
      );

      if (!conversationSaved &&
          requestConversationVersion === openConversationRequest &&
          requestConversationId === currentConversationId &&
          requestUserId === getCurrentUserId() &&
          page === 'chat') {
        // Keep the generated answer visible, but expose the retry action.
        // Reuse its stable ID so an ambiguous prior INSERT cannot duplicate it.
        completedAssistantMessage._saveRetryPayload = {
          userText: promptText,
          answer: savedAnswer,
          displayAnswer: answer,
          files: [...files],
          conversationId: requestConversationId
        };
        completedAssistantMessage.isError = true;
        completedAssistantMessage.content = answer +
          '\n\nتعذر تأكيد حفظ الإجابة في المحادثة. يمكنك إعادة المحاولة لحفظ الإجابة نفسها دون توليدها من جديد.';
        const lastUserTurn = conversationHistory[conversationHistory.length - 2];
        const lastAssistantTurn = conversationHistory[conversationHistory.length - 1];
        if (lastUserTurn?.role === 'user' && lastUserTurn.text === messageText &&
            lastAssistantTurn?.role === 'model' && lastAssistantTurn.text === answer) {
          conversationHistory.splice(-2, 2);
        }
      }
    } else if (!currentSession) {
      if (!syncGuestQuotaFromResponse(response, result.guestQuota)) {
        guestMessages++;
        saveGuestDailyUsage();
      }
    }

  } catch (error) {
    // An account switch or navigation invalidates this request. Do not append
    // its cancellation/error message to whichever transcript is now visible.
    if (
      requestConversationVersion !== openConversationRequest ||
      requestConversationId !== currentConversationId ||
      requestUserId !== getCurrentUserId() ||
      page !== 'chat'
    ) return;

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
      console.warn('Chat request failed:', { name: error?.name || 'Error' });
      const isFileValidationError = error.isFileValidationError === true;
      const visibleError = isFileValidationError
        ? 'تعذر التحقق من الملف المرفق أو معالجته. تحقق من نوع الملف وحجمه ثم أعد المحاولة.'
        : 'عذراً، تعذر إكمال الطلب هذه المرة. يمكنك إعادة المحاولة بعد قليل.';
      messages.push({ role: 'assistant', isError: true, content: visibleError });
      showNotice(visibleError);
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
  const ids = [...new Set(list.map(item => item?.id).filter(Boolean))];
  if (!ids.length) return true;

  const userId = getCurrentUserId();
  const conversationId = currentConversationId;
  if (!userId) throw new Error('تعذر التحقق من الحساب قبل حذف الرسائل.');
  if (!conversationId) throw new Error('تعذر تحديد المحادثة قبل حذف الرسائل.');

  const assertDeleteContext = () => {
    if (getCurrentUserId() !== userId || currentConversationId !== conversationId) {
      throw new Error('تغير الحساب أو المحادثة أثناء حذف الرسائل؛ أوقفنا بقية العملية.');
    }
  };
  assertDeleteContext();
  const deletedIds = [];
  const batchSize = 200;
  const getPathsForDeletedRows = deletedRows => deletedRows.flatMap(item =>
    normalizeAttachments(item?.attachments).map(attachment => attachment.path).filter(Boolean)
  );
  const cleanupConfirmedRows = async () => {
    if (!deletedIds.length || getCurrentUserId() !== userId) return;
    const deletedSet = new Set(deletedIds);
    const confirmedRows = list.filter(item => deletedSet.has(item?.id));
    const paths = getPathsForDeletedRows(confirmedRows);
    if (!paths.length) return;
    try {
      await removeUnreferencedStoragePaths(paths, userId);
    } catch (cleanupError) {
      console.warn('Confirmed deleted message attachments could not be fully cleaned:', cleanupError);
    }
  };

  try {
    for (let offset = 0; offset < ids.length; offset += batchSize) {
      assertDeleteContext();

      const batch = ids.slice(offset, offset + batchSize);
      const { data, error } = await sb.from('messages')
        .delete()
        .eq('conversation_id', conversationId)
        .in('id', batch)
        .select('id');

      assertDeleteContext();
      if (error) throw error;

      const confirmed = (data || []).map(row => row.id).filter(Boolean);
      deletedIds.push(...confirmed);
      const confirmedSet = new Set(confirmed);
      const missing = batch.filter(id => !confirmedSet.has(id));

      if (missing.length) {
        throw new Error('لم يتم تأكيد حذف جميع الرسائل المحددة؛ تم حذف ' +
          deletedIds.length + ' من أصل ' + ids.length + ' رسالة.');
      }
    }
  } catch (deleteError) {
    // Batch deletion is not atomic. Clean only attachments belonging to rows
    // the server explicitly confirmed as deleted, then preserve the error.
    await cleanupConfirmedRows();
    if (deletedIds.length) deleteError.deletedIds = [...new Set(deletedIds)];
    throw deleteError;
  }

  // Storage cleanup is deliberately after confirmed row deletion. The
  // reference scan protects any path still used by another message/branch.
  if (getCurrentUserId() === userId) {
    try {
      await removeUnreferencedStoragePaths(getPathsForDeletedRows(list), userId);
    } catch (cleanupError) {
      console.warn('Message rows deleted but attachment cleanup failed:', cleanupError);
      if (getCurrentUserId() === userId) {
        showNotice('حُذفت الرسائل، لكن تعذر تنظيف بعض المرفقات القديمة من التخزين.');
      }
    }
  } else {
    console.warn('Skipped message attachment cleanup because the active account changed.');
  }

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

  const operationUserId = getCurrentUserId();
  const assertRestoreOwner = () => {
    if (getCurrentUserId() !== operationUserId ||
        (operationUserId && (!currentSession || !sb))) {
      throw new Error('تغير الحساب أثناء استرجاع المرفقات؛ أوقفنا العملية لحماية الملفات.');
    }
  };
  assertRestoreOwner();

  // الرسالة التي لم تُغلق جلستها بعد قد تحتفظ بالملفات الأصلية في الذاكرة.
  if (Array.isArray(message.retryFiles) && message.retryFiles.length === attachments.length) {
    assertRestoreOwner();
    return [...message.retryFiles];
  }

  if (!operationUserId || !currentSession || !sb) {
    throw new Error('يجب تسجيل الدخول لاسترجاع المرفقات المحفوظة.');
  }

  const restored = [];
  for (const attachment of attachments) {
    assertRestoreOwner();
    const path = typeof attachment?.path === 'string' ? attachment.path : '';
    const segments = path.split('/');
    if (!path || !path.startsWith(operationUserId + '/') ||
        path.startsWith('/') || path.includes('\\') || path.includes('\0') ||
        segments.length < 3 ||
        segments.some(segment => !segment || segment === '.' || segment === '..')) {
      throw new Error('تعذر استرجاع الملف «' + String(attachment?.name || 'المرفق') + '» لأن مسار التخزين غير صالح أو لا يتبع الحساب الحالي.');
    }

    const { data, error } = await sb.storage.from(ATTACHMENTS_BUCKET).download(path);
    assertRestoreOwner();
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
  assertRestoreOwner();
  return restored;
}

async function editUserMessage(index) {
  if (isSending) return;
  const operationUserId = getCurrentUserId();
  const operationConversationId = currentConversationId;
  const operationConversationVersion = openConversationRequest;
  const isSameEditContext = () =>
    operationUserId === getCurrentUserId() &&
    operationConversationId === currentConversationId &&
    operationConversationVersion === openConversationRequest &&
    page === 'chat';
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
    if (!isSameEditContext()) return;
    messages = messages.slice(0, index);
    rebuildConversationHistory();
    selectedFiles = files;
    render();
    await sendPrompt(nextText);
    if (!isSameEditContext()) return;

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
      if (isSameEditContext()) {
        showNotice('تم حفظ التعديل، لكن تعذر تنظيف النسخة القديمة. لم نفقد الرسائل الجديدة.');
      }
    }
  } catch (error) {
    console.error('Edit message failed:', error);
    if (!isSameEditContext()) return;
    messages = [...messages.slice(0, index), ...originalTail];
    conversationHistory = originalHistory;
    selectedFiles = [];
    render();
    showNotice('تعذر تعديل الرسالة، وقد احتفظنا بالنسخة الأصلية: ' + (error.message || 'خطأ غير معروف'));
  }
}

async function regenerateMessage(assistantIndex) {
  if (isSending) return;
  const operationUserId = getCurrentUserId();
  const operationConversationId = currentConversationId;
  const operationConversationVersion = openConversationRequest;
  const isSameRegenerateContext = () =>
    operationUserId === getCurrentUserId() &&
    operationConversationId === currentConversationId &&
    operationConversationVersion === openConversationRequest &&
    page === 'chat';
  let generatedAnswerId = null;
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
    if (!isSameRegenerateContext()) return;
    // احتفظ بالرسائل القديمة حتى يكتمل الرد الجديد وحفظه بنجاح.
    messages = messages.slice(0, userIndex);
    rebuildConversationHistory();
    selectedFiles = files;
    render();
    await sendPrompt(prompt);
    if (!isSameRegenerateContext()) return;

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

    generatedAnswerId = newAnswer.id || null;
    newAnswer.metadata = {
      ...(newAnswer.metadata || {}),
      versions: [...previousVersions, { content: newAnswer.content, createdAt: new Date().toISOString() }],
      activeVersion: previousVersions.length
    };
    if (currentSession && newAnswer.id) {
      if (!sb || !operationUserId || !operationConversationId) {
        throw new Error('تعذر تحديد الحساب أو المحادثة لحفظ نسخة الإجابة.');
      }
      const { data: savedVersion, error: versionSaveError } = await sb.from('messages')
        .update({ metadata: newAnswer.metadata })
        .eq('id', newAnswer.id)
        .eq('conversation_id', operationConversationId)
        .select('id')
        .maybeSingle();
      if (versionSaveError) throw versionSaveError;
      if (!savedVersion?.id) {
        throw new Error('لم يؤكد الخادم حفظ بيانات نسخ الإجابة.');
      }
      if (!isSameRegenerateContext()) return;
    }

    // لا تحذف الرسائل الأصلية إذا تبدل الحساب أو سياق المحادثة أثناء الحفظ.
    if (!isSameRegenerateContext()) return;

    // احذف الرسائل القديمة ومرفقاتها بعد حفظ النسخة الجديدة فقط.
    try {
      await deleteConversationMessageRows(originalTail);
    } catch (cleanupError) {
      console.warn('Old regenerated messages cleanup failed:', cleanupError);
      if (isSameRegenerateContext()) {
        showNotice('تم حفظ الإجابة الجديدة، لكن تعذر تنظيف النسخة السابقة.');
      }
    }
    render();
    showNotice('تم إنشاء نسخة جديدة من الإجابة، ويمكنك التنقل بين النسخ.');
  } catch (error) {
    console.error('Regenerate answer failed:', error);
    if (!isSameRegenerateContext()) return;
    // إذا أُدرجت الإجابة الجديدة لكن تعذر حفظ بيانات نسخها، أزل السجل اليتيم.
    if (currentSession && generatedAnswerId && sb) {
      try {
        const { error: orphanDeleteError } = await sb.from('messages')
          .delete()
          .eq('id', generatedAnswerId)
          .eq('conversation_id', currentConversationId);
        if (orphanDeleteError) console.warn('Orphan regenerated answer cleanup failed:', orphanDeleteError);
      } catch (cleanupError) {
        console.warn('Orphan regenerated answer cleanup failed:', cleanupError);
      }
    }
    // لا تستبدل النسخة الأصلية إذا تعثرت إعادة التوليد أو حفظ النسخة الجديدة.
    messages = [...messages.slice(0, userIndex), ...originalTail];
    conversationHistory = originalHistory;
    selectedFiles = [];
    render();
    showNotice('تعذرت إعادة توليد الإجابة، واحتفظنا بالنسخة الأصلية: ' + (error.message || 'خطأ غير معروف'));
  }
}

async function switchAnswerVersion(index, direction) {
  if (page !== 'chat') return;

  const message = messages[index];
  const operationUserId = getCurrentUserId();
  const operationConversationId = currentConversationId;
  const operationConversationVersion = openConversationRequest;
  const isSameVersionContext = () =>
    page === 'chat' &&
    operationUserId === getCurrentUserId() &&
    operationConversationId === currentConversationId &&
    operationConversationVersion === openConversationRequest;

  if (currentSession && (!sb || !operationUserId || !operationConversationId)) return;
  const versions = Array.isArray(message?.metadata?.versions) ? message.metadata.versions : [];
  if (!versions.length || message?._versionSavePending || !isSameVersionContext()) return;

  const current = Math.max(0, Math.min(versions.length - 1, Number(message.metadata.activeVersion ?? versions.length - 1)));
  const next = Math.max(0, Math.min(versions.length - 1, current + direction));
  if (next === current) return;

  const previousContent = message.content;
  const previousMetadata = { ...(message.metadata || {}) };
  const nextContent = String(versions[next]?.content || '');
  const nextMetadata = { ...previousMetadata, activeVersion: next };

  message._versionSavePending = true;
  message.metadata = nextMetadata;
  message.content = nextContent;
  rebuildConversationHistory();
  render();

  try {
    if (currentSession) {
      if (!sb || !operationConversationId || !operationUserId || !message.id) {
        throw new Error('تعذر تحديد سجل الإجابة أو جلسة المحادثة لحفظ النسخة.');
      }
      const { data, error } = await sb.from('messages')
        .update({ content: nextContent, metadata: nextMetadata })
        .eq('id', message.id)
        .eq('conversation_id', operationConversationId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data?.id) throw new Error('لم يؤكد الخادم حفظ نسخة الإجابة.');

      if (!isSameVersionContext()) return;
    }
  } catch (error) {
    if (!isSameVersionContext()) return;
    message.content = previousContent;
    message.metadata = previousMetadata;
    rebuildConversationHistory();
    showNotice('تعذر حفظ نسخة الإجابة؛ أعدنا العرض إلى النسخة المحفوظة.');
    console.warn('Could not persist answer version:', error);
  } finally {
    delete message._versionSavePending;
    if (isSameVersionContext()) render();
  }
}

async function branchConversationFromMessage(index) {
  if (isSending || isTemporaryChat || !currentSession || !sb || !currentConversationId) {
    showNotice('تفريع المحادثة متاح للمحادثات المحفوظة بعد تسجيل الدخول.');
    return;
  }

  const sourceId = currentConversationId;
  const sourceUserId = getCurrentUserId();
  const sourceConversationVersion = openConversationRequest;
  const isSameSourceContext = () =>
    sourceUserId === getCurrentUserId() &&
    sourceId === currentConversationId &&
    sourceConversationVersion === openConversationRequest &&
    page === 'chat';
  const assertSourceContext = () => {
    if (!isSameSourceContext()) {
      throw new DOMException(
        'تغير الحساب أو المحادثة أثناء إنشاء الفرع؛ أوقفنا العملية لحماية بياناتك.',
        'AbortError'
      );
    }
  };

  const prefix = messages.slice(0, index + 1);
  if (!prefix.length || !sourceUserId) return;

  let createdId = null;
  const copiedStoragePaths = [];

  try {
    showConversationLoading('جارٍ إنشاء محادثة متفرعة...');
    const titleBase = savedConversations.find(item => item.id === sourceId)?.title || 'محادثة';
    const { data: created, error: createError } = await sb.from('conversations')
      .insert({
        user_id: sourceUserId,
        title: ('فرع: ' + titleBase).slice(0, 80),
        metadata: { branchOf: sourceId, branchMessageIndex: index }
      })
      .select('id')
      .single();
    if (createError) throw createError;
    createdId = created.id;
    assertSourceContext();

    const newRows = [];
    for (const item of prefix) {
      const copiedAttachments = [];

      for (const file of normalizeAttachments(item.attachments)) {
        const copied = {
          name: file.name || 'ملف مرفق',
          type: file.type || '',
          size: Number(file.size) || 0,
          icon: file.icon || '',
          ...(file.extractedText ? { extractedText: file.extractedText } : {}),
          ...(file.uploadError ? { uploadError: file.uploadError } : {})
        };

        if (file.path) {
          // كل فرع يحصل على نسخة مستقلة؛ حذف الأصل لا يؤثر في مرفقات الفرع.
          const { data: blob, error: downloadError } = await sb.storage
            .from(ATTACHMENTS_BUCKET)
            .download(file.path);
          assertSourceContext();
          if (downloadError || !blob) {
            throw new Error('تعذر نسخ المرفق «' + copied.name + '»: ' +
              (downloadError?.message || 'الملف الأصلي غير متاح.'));
          }

          const mime = String(file.type || blob.type || 'application/octet-stream');
          const extension = getFileExtension(copied.name) || 'bin';
          const newPath = `${sourceUserId}/${createdId}/${makeUniqueId()}.${extension}`;
          const uploadFailure = await uploadSingleAttachment(
            new File([blob], copied.name, { type: mime, lastModified: Date.now() }),
            newPath,
            mime
          );
          if (uploadFailure) {
            throw new Error('تعذر حفظ نسخة المرفق «' + copied.name + '»: ' +
              (uploadFailure.message || 'فشل الرفع.'));
          }

          // Track the uploaded object before checking context so an abort
          // immediately after upload can still clean up this exact new path.
          copiedStoragePaths.push(newPath);
          assertSourceContext();
          copied.path = newPath;
        }

        copiedAttachments.push(copied);
      }

      const { data, error } = await sb.from('messages').insert({
        conversation_id: createdId,
        role: item.role,
        content: String(item.content || ''),
        attachments: copiedAttachments,
        metadata: item.metadata && typeof item.metadata === 'object' ? item.metadata : {}
      }).select('id,role,content,attachments,metadata').single();
      assertSourceContext();
      if (error) throw error;
      newRows.push(data);
    }

    const { error: updateError } = await sb.from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', createdId)
      .eq('user_id', sourceUserId);
    assertSourceContext();
    if (updateError) throw updateError;

    await loadSavedConversations(false);
    assertSourceContext();

    rememberCurrentConversationScroll();
    currentConversationId = createdId;
    messages = newRows.map(row => ({
      id: row.id,
      role: row.role,
      content: row.content || '',
      attachments: normalizeAttachments(row.attachments),
      metadata: row.metadata || {}
    }));
    rebuildConversationHistory();
    activeConversationSearch = null;
    pendingConversationSearchJump = null;
    chatMenuOpen = false;
    hideConversationLoading();
    page = 'chat';
    sidebarOpen = false;
    render();
    showNotice('تم إنشاء محادثة متفرعة بنسخ مستقلة من المرفقات؛ يمكنك حذف الأصل أو الفرع دون التأثير في الآخر.');
  } catch (error) {
    hideConversationLoading();
    // Only clean up through the original signed-in account. If the account
    // changed, RLS must remain the authority; never retry cleanup as another user.
    let branchDeleted = !createdId;
    if (createdId && getCurrentUserId() === sourceUserId) {
      try {
        const { error: deleteError } = await sb.from('conversations')
          .delete()
          .eq('id', createdId)
          .eq('user_id', sourceUserId);
        if (deleteError) throw deleteError;
        branchDeleted = true;
      } catch (deleteError) {
        console.error('Could not remove incomplete branch:', deleteError);
      }
    }

    if (branchDeleted && copiedStoragePaths.length && getCurrentUserId() === sourceUserId) {
      try {
        await removeUnreferencedStoragePaths(copiedStoragePaths, sourceUserId);
      } catch (cleanupError) {
        console.warn('Could not clean copied branch attachments:', cleanupError);
      }
    }

    if (isSameSourceContext()) {
      console.error('Branch conversation failed:', error);
      showNotice('تعذر إنشاء المحادثة المتفرعة: ' + (error.message || 'خطأ غير معروف'));
    } else {
      console.warn('Branch creation stopped after the source context changed:', error);
    }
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

async function retryMessage(assistantIndex) {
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

  if (failedMessage._saveRetryPayload) {
    const payload = failedMessage._saveRetryPayload;
    if (!currentSession || isTemporaryChat || !userMessage.id || !payload.conversationId) {
      showNotice('تعذر استعادة عملية الحفظ؛ أعد فتح المحادثة ثم حاول مجدداً.');
      return;
    }
    const ownerUserId = getCurrentUserId();
    const conversationId = currentConversationId;
    const conversationVersion = openConversationRequest;
    isSending = true;
    render();
    try {
      const saved = await saveConversation(
        payload.userText,
        payload.answer,
        payload.files,
        userMessage,
        failedMessage,
        payload.conversationId
      );
      if (ownerUserId !== getCurrentUserId() ||
          conversationId !== currentConversationId ||
          conversationVersion !== openConversationRequest ||
          page !== 'chat') return;
      if (!saved) {
        showNotice('ما زال حفظ الإجابة متعذراً. لم نُعِد توليدها أو نكررها.');
        return;
      }
      failedMessage.content = payload.displayAnswer;
      failedMessage.isError = false;
      delete failedMessage._saveRetryPayload;
      rebuildConversationHistory();
      showNotice('تم حفظ الإجابة الأصلية بنجاح.');
    } catch (error) {
      console.error('Retry saving assistant answer failed:', error);
      showNotice('تعذر حفظ الإجابة: ' + (error.message || 'خطأ غير معروف'));
    } finally {
      if (ownerUserId === getCurrentUserId() &&
          conversationId === currentConversationId &&
          conversationVersion === openConversationRequest &&
          page === 'chat') {
        isSending = false;
        render();
      }
    }
    return;
  }

  const prompt = userMessage.content || '';
  // أعد استخدام صف سؤال المستخدم المحفوظ؛ سيستبدل sendPrompt زوج
  // السؤال/الخطأ بعد اجتياز فحوص الاتصال والصلاحيات فقط.
  selectedFiles = retryFiles;
  sendPrompt(prompt, userMessage);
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
      <button class="sidebar-item-open" aria-current="${item.id === currentConversationId ? 'page' : 'false'}" aria-label="فتح المحادثة: ${escapeHtml(item.title || 'محادثة')}" title="${escapeHtml(item.title || 'محادثة')}" onclick="openSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">
        <span class="sidebar-conversation-glyph kelma-icon kelma-icon-chat" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="icon-line" d="M6 7.5h20v14H15l-6 5v-5H6z"/><path class="icon-line icon-detail" d="M11 13h10M11 17h7"/></svg></span>
        <span class="sidebar-item-copy"><span class="sidebar-item-title">${escapeHtml(item.title || 'محادثة')}${pinned && !archived ? ' <span class="conversation-pin-mark" aria-label="محادثة مثبتة" title="محادثة مثبتة">📌</span>' : ''}</span></span>
      </button>
      <details class="sidebar-item-menu"><summary aria-label="خيارات المحادثة" title="خيارات المحادثة">⋯</summary>
        <div class="sidebar-item-menu-popover">
          ${!archived ? `<button type="button" onclick="event.stopPropagation(); togglePinnedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">${pinned ? 'إلغاء تثبيت المحادثة' : 'تثبيت المحادثة'}</button><button type="button" onclick="event.preventDefault(); event.stopPropagation(); archiveCurrentConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">أرشفة المحادثة</button>` : `<button type="button" onclick="event.stopPropagation(); restoreArchivedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">استعادة إلى السجل</button>`}
          <button type="button" onclick="event.stopPropagation(); renameConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">إعادة تسمية</button>
          <button type="button" class="item-delete" onclick="event.stopPropagation(); deleteSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">حذف</button>
           <div class="sidebar-project-menu-group">
             <span class="sidebar-project-menu-label">نقل إلى مشروع</span>
             ${kelmaProjects.length ? kelmaProjects.map(project => `<button type="button" ${item.metadata?.project_id === project.id ? 'disabled aria-current="true"' : ''} onclick="event.stopPropagation(); assignConversationToProject(decodeURIComponent('${safeInlineValue(item.id)}'),decodeURIComponent('${safeInlineValue(project.id)}'))">${item.metadata?.project_id === project.id ? '✓ ' : ''}${escapeHtml(project.name)}</button>`).join('') : '<small>لا توجد مشاريع بعد</small>'}
             ${item.metadata?.project_id ? `<button type="button" class="sidebar-project-remove" onclick="event.stopPropagation(); assignConversationToProject(decodeURIComponent('${safeInlineValue(item.id)}'),null)">إزالة من المشروع</button>` : ''}
           </div>
        </div>
      </details>
    </div>`;
}
function renderSidebar() {
  const all = getFilteredConversations();
  const projectConversations = activeProjectId ? all.filter(item => item.metadata?.project_id === activeProjectId) : all;
  const pinned = projectConversations.filter(item => item.is_pinned);
  const regular = projectConversations.filter(item => !item.is_pinned);
  const visibleRegular = sidebarShowAll ? regular : regular.slice(0, Math.max(0, 8 - pinned.length));
  const items = [
    pinned.length ? `<div class="sidebar-section-label">المثبتة</div>${pinned.map(item => renderSidebarConversationItem(item)).join('')}` : '',
    regular.length ? `${pinned.length ? '<div class="sidebar-section-label">محادثات أخرى</div>' : ''}${visibleRegular.map(item => renderSidebarConversationItem(item)).join('')}` : ''
  ].filter(Boolean).join('') || (conversationSearch.trim() ? '<div class="sidebar-empty sidebar-search-empty">لا توجد نتائج مطابقة.<button type="button" onclick="setConversationSearch(&quot;&quot;)">مسح البحث</button></div>' : '<div class="sidebar-empty">لا توجد محادثات بعد.</div>');
  return `
    <div class="sidebar-backdrop ${sidebarOpen ? 'show' : ''}" onclick="closeSidebar()" aria-hidden="true"></div>
    <aside id="kelmaSidebar" class="sidebar ${sidebarOpen ? 'open' : ''}" aria-label="القائمة الرئيسية" aria-hidden="${!sidebarOpen && window.innerWidth < 1000}" ${!sidebarOpen && window.innerWidth < 1000 ? "inert" : ""}>
      <div class="sidebar-header">
        <div class="sidebar-brand" role="button" tabindex="0" aria-label="بدء محادثة جديدة" title="محادثة جديدة" onclick="startNewChat()" onkeydown="handleSidebarBrandKeydown(event)">
          <img class="kelma-emblem-image kelma-emblem-top sidebar-brand-mark" src="brain.svg" alt="" aria-hidden="true"><span class="sidebar-brand-name">كــلــمــة <b>AI</b></span>
        </div>
        <div class="sidebar-head-actions">
          <button class="sidebar-search-toggle" type="button" onclick="toggleSidebarSearch()" aria-label="بحث في المحادثات" aria-expanded="${sidebarSearchOpen}" aria-controls="conversationSearch" title="بحث"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 5 5"/></svg></button>
          
        </div>
      </div>
      ${sidebarSearchOpen ? `<div class="sidebar-search sidebar-search-active"><input id="conversationSearch" type="search" aria-label="البحث في المحادثات" placeholder="ابحث في محادثاتك..." value="${escapeHtml(conversationSearch)}" oninput="scheduleConversationSearch(this.value)" oncompositionstart="beginConversationSearchComposition()" oncompositionend="endConversationSearchComposition(this.value)" onkeydown="handleConversationSearchKeydown(event)" autocomplete="off"></div>` : ''}
      <nav class="sidebar-primary-nav" aria-label="التنقل الرئيسي">
        <button class="sidebar-nav-button ${page === 'agency' ? 'active' : ''}" type="button" aria-current="${page === 'agency' ? 'page' : 'false'}" onclick="go('agency')"><span class="sidebar-nav-icon" aria-hidden="true">✦</span><span>وكالة المساعدين</span></button>
        <button class="sidebar-nav-button ${page === 'trading' ? 'active' : ''}" type="button" aria-current="${page === 'trading' ? 'page' : 'false'}" onclick="go('trading')"><span class="sidebar-nav-icon kelma-icon" aria-hidden="true">↗</span><span>مركز التداول الذكي</span></button>
        <button class="sidebar-nav-button ${page === 'images' ? 'active' : ''}" type="button" aria-current="${page === 'images' ? 'page' : 'false'}" onclick="openLibraryPage('images')"><span class="sidebar-nav-icon kelma-icon kelma-icon-images" aria-hidden="true"><svg viewBox="0 0 32 32"><rect class="icon-line" x="5" y="6" width="22" height="20" rx="5"/><circle class="icon-line icon-detail" cx="12" cy="13" r="2.3"/><path class="icon-line" d="m7 23 6-6 4 4 3-3 5 5"/></svg></span><span>الصور</span></button>
        <button class="sidebar-nav-button ${page === 'library' ? 'active' : ''}" type="button" aria-current="${page === 'library' ? 'page' : 'false'}" onclick="openLibraryPage('library')"><span class="sidebar-nav-icon kelma-icon kelma-icon-library" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="icon-line" d="M5 9 16 4l11 5v14l-11 5L5 23z"/><path class="icon-line" d="m5 9 11 5 11-5M16 14v14"/><path class="icon-line icon-detail" d="m10 7 11 5"/></svg></span><span>المكتبة</span></button>
        <button class="sidebar-nav-button ${(page === 'customize' || (page === 'settings' && settingsSection === 'appearance')) ? 'active' : ''}" type="button" aria-current="${(page === 'customize' || (page === 'settings' && settingsSection === 'appearance')) ? 'page' : 'false'}" onclick="openSidebarAppearance()"><span class="sidebar-nav-icon kelma-icon kelma-icon-custom" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="icon-line" d="M6 9h20M6 16h20M6 23h20"/><circle class="icon-knob" cx="12" cy="9" r="3"/><circle class="icon-knob" cx="21" cy="16" r="3"/><circle class="icon-knob" cx="15" cy="23" r="3"/></svg></span><span>تخصيص</span></button>
        <button class="sidebar-archived-link ${page === 'archived' ? 'active' : ''}" type="button" onclick="openArchivedConversations()" aria-current="${page === 'archived' ? 'page' : 'false'}"><span class="sidebar-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7h18v13H3zM2 4h20v3H2zM9 11h6"/></svg></span><span>المحادثات المؤرشفة</span></button>
      </nav>
      <section class="sidebar-projects" aria-label="المشاريع">
        <div class="sidebar-projects-heading"><strong>المشاريع</strong><button type="button" onclick="createKelmaProject()" aria-label="إنشاء مشروع" title="إنشاء مشروع">＋</button></div>
        <button type="button" class="sidebar-project-item ${!activeProjectId ? 'active' : ''}" onclick="selectKelmaProject(null)"><span class="sidebar-project-dot all"></span><span>كل المحادثات</span></button>
        ${kelmaProjects.map(project => `<div class="sidebar-project-row"><button type="button" class="sidebar-project-item ${activeProjectId === project.id ? 'active' : ''}" onclick="selectKelmaProject(decodeURIComponent('${safeInlineValue(project.id)}'))"><span class="sidebar-project-dot tone-${escapeHtml(project.color || 'lime')}"></span><span>${escapeHtml(project.name)}</span></button><details class="sidebar-project-actions sidebar-item-menu"><summary aria-label="خيارات المشروع" title="خيارات المشروع">⋯</summary><div class="sidebar-item-menu-popover"><button type="button" onclick="event.stopPropagation(); renameKelmaProject(decodeURIComponent('${safeInlineValue(project.id)}'))">إعادة تسمية المشروع</button><button type="button" class="item-delete" onclick="event.stopPropagation(); deleteKelmaProject(decodeURIComponent('${safeInlineValue(project.id)}'))">حذف المشروع</button></div></details></div>`).join('')}
        ${!kelmaProjects.length && !projectsLoading ? '<small class="sidebar-projects-empty">أنشئ مشروعاً لتنظيم محادثاتك.</small>' : ''}
      </section>
      <div class="sidebar-divider" role="separator"></div>
      <div class="sidebar-conversations" aria-label="المحادثات المحفوظة">${items}</div>
      ${regular.length > visibleRegular.length ? `<button class="sidebar-more-button" onclick="toggleSidebarShowAll()" aria-expanded="${sidebarShowAll}">عرض المزيد</button>` : ''}
      <div class="sidebar-account-area">
        <button class="sidebar-account-card" type="button" onclick="openSettingsSection('main')" aria-label="فتح الإعدادات">
          <span class="sidebar-account-avatar" aria-hidden="true">${currentSession ? escapeHtml((currentSession.user?.email || 'ك').trim().charAt(0).toUpperCase()) : '👤'}</span>
          <span class="sidebar-account-copy"><strong>${currentSession ? escapeHtml(currentSession.user?.user_metadata?.full_name || currentSession.user?.user_metadata?.name || 'حسابي') : 'حساب زائر'}</strong><small>${currentSession ? escapeHtml(currentSession.user?.email || 'إدارة الحساب') : 'سجّل الدخول لحفظ محادثاتك'}</small></span>
        </button>
        ${!currentSession ? '<div class="sidebar-guest-actions"><button type="button" onclick="beginGuestAccountFlow(\'login\')">تسجيل الدخول</button><button type="button" onclick="beginGuestAccountFlow(\'register\')">إنشاء حساب مجاني</button></div>' : ''}
        <button class="sidebar-dock-chat" type="button" onclick="startNewChat()" aria-label="بدء دردشة جديدة"><span class="sidebar-dock-chat-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-4-.99L3 21l1.99-5.5A8.4 8.4 0 0 1 4 11.5 8.5 8.5 0 1 1 21 11.5Z"/></svg></span><span class="sidebar-dock-chat-label">الدردشة</span></button>
      </div>
    </aside>
  `;
}

/* ==========================================
   18. الشريط العلوي
========================================== */

// Close project and conversation menus through the shared popover manager.
// Project popovers are portaled to <html>, so removing [open] alone leaves them visible.
function closeAllProjectMenus() {
  closeSidebarConversationMenus();
}
document.addEventListener('pointerdown', event => {
  // A portaled menu is outside the sidebar in the DOM; clicks inside it are not outside clicks.
  if (event.target.closest('.sidebar-item-menu-popover')) return;
  if (event.target.closest('#kelmaSidebar .sidebar-project-actions')) return;
  closeAllProjectMenus();
}, true);

function renderTopbar() {
  const showTopbarBack = ['settings', 'account', 'customize', 'history', 'archived', 'library', 'images'].includes(page);
  return `
    <header class="topbar">
      <div class="topbar-right">
        ${showTopbarBack ? `
          <button class="menu-toggle menu-toggle-back" type="button" onclick="goBack()" aria-label="العودة إلى الصفحة السابقة" title="رجوع">
            <svg class="menu-toggle-back-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        ` : `
          <button class="menu-toggle" type="button" onclick="toggleSidebar()" aria-label="فتح القائمة" aria-expanded="${sidebarOpen}" aria-controls="kelmaSidebar" title="القائمة">
            <svg class="menu-toggle-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="25" height="25" aria-hidden="true" focusable="false" style="display:block!important;width:25px!important;height:25px!important;min-width:25px!important;max-width:25px!important;opacity:1!important;visibility:visible!important;overflow:visible!important;fill:none!important;stroke:#8FE2C4!important;stroke-width:2!important;stroke-linecap:round!important;stroke-linejoin:round!important"><path d="M4 7H24 M4 14H19 M4 21H15" fill="none" stroke="#8FE2C4" stroke-width="2" stroke-linecap="round"></path></svg>
          </button>
        `}
      </div>
      ${(page === 'home' || !currentSession || showTopbarBack || (page === 'chat' && (!currentConversationId || messages.length > 0))) ? `
        <div class="topbar-left">
        ${activeConversationSearch?.conversationId === currentConversationId && page === 'chat' ? `
          <div class="conversation-search-navigator" id="conversationSearchNavigator" role="search" aria-label="البحث داخل المحادثة">
            <svg class="conversation-search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 5 5"/></svg>
            <input id="currentConversationSearchInput" type="search" aria-label="كلمة البحث داخل المحادثة" placeholder="ابحث داخل المحادثة..." oninput="updateCurrentConversationSearch(this.value)" autocomplete="off">
            <span id="conversationSearchPosition" aria-live="polite">اكتب كلمة للبحث</span>
            <div class="conversation-search-navigator-actions">
              <button type="button" onclick="navigateConversationSearch(-1)" aria-label="النتيجة السابقة" title="النتيجة السابقة">↑</button>
              <button type="button" onclick="navigateConversationSearch(1)" aria-label="النتيجة التالية" title="النتيجة التالية">↓</button>
              <button type="button" onclick="clearActiveConversationSearch()" aria-label="إغلاق البحث" title="إغلاق البحث">×</button>
            </div>
          </div>` : ''}
        ${page === 'chat' && messages.length > 0 && !isTemporaryChat && activeConversationSearch?.conversationId !== currentConversationId ? `
          <div class="chat-header-menu-wrap">
            <button class="chat-more-button" type="button" onclick="toggleChatMenu()" aria-label="خيارات المحادثة" title="خيارات المحادثة" aria-haspopup="menu" aria-expanded="${chatMenuOpen}">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/></svg>
            </button>
            ${chatMenuOpen ? `
              <div class="chat-more-menu" role="menu" aria-label="خيارات المحادثة">
                <button type="button" role="menuitem" onclick="openCurrentConversationSearch()">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 5 5"/></svg><span>البحث داخل المحادثة</span>
                </button>
                <button type="button" role="menuitem" onclick="chatMenuOpen=false;startNewChat()">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>محادثة جديدة</span>
                </button>
                ${currentSession && currentConversationId ? `
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;renameConversation(decodeURIComponent('${safeInlineValue(currentConversationId)}'))">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.8 4.3 4.3-.8L19.8 7.7a2.1 2.1 0 0 0-3-3L4 16.5Z"/><path d="m14.8 6.7 3 3"/></svg><span>إعادة تسمية المحادثة</span>
                  </button>
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;render();shareCurrentConversation()">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.6 6.6-4.2M8.7 13.4l6.6 4.2"/></svg><span>مشاركة المحادثة</span>
                  </button>
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;render();showCurrentConversationAttachments()">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h6l5 5v13H5V3h3Z"/><path d="M14 3v6h5M8 14h8M8 18h6"/></svg><span>الملفات والمرفقات</span>
                  </button>
                  <div class="chat-more-menu-divider" role="separator"></div>
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;togglePinnedConversation(decodeURIComponent('${safeInlineValue(currentConversationId)}'))">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4 8 0 1 5 3 3v2H4v-2l3-3 1-5ZM12 14v7"/></svg><span>${isConversationPinned(currentConversationId) ? 'إلغاء التثبيت' : 'إضافة إلى المفضلة'}</span>
                  </button>
                  <button type="button" role="menuitem" onclick="chatMenuOpen=false;archiveCurrentConversation(decodeURIComponent('${safeInlineValue(currentConversationId)}'),true)">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v4H4zM6 9v10h12V9M9 13h6"/></svg><span>أرشفة المحادثة</span>
                  </button>
                  <div class="chat-more-menu-divider" role="separator"></div>
                  <button type="button" role="menuitem" class="is-danger" onclick="chatMenuOpen=false;deleteSavedConversation(decodeURIComponent('${safeInlineValue(currentConversationId)}'))">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg><span>حذف المحادثة</span>
                  </button>
                ` : ''}
              </div>
            ` : ''}
          </div>
        ` : ''}
          ${(page === 'home' || (page === 'chat' && !currentConversationId)) ? `
            <button class="topbar-temporary-button ${isTemporaryChat ? 'is-active' : ''}" type="button" onclick="toggleTemporaryChat()" aria-label="${isTemporaryChat ? 'إنهاء الدردشة المؤقتة والعودة إلى محادثة عادية' : 'تفعيل الدردشة المؤقتة'}" title="${isTemporaryChat ? 'إيقاف الدردشة المؤقتة' : 'دردشة مؤقتة'}" aria-pressed="${isTemporaryChat}">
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
        <div class="auth-brand-header" aria-label="كلمة AI"><img class="auth-brand-mark" src="brain.svg" alt="" aria-hidden="true"><span class="auth-brand-name">كــلــمــة <b>AI</b></span></div>
        <h1>${attachmentLogin ? 'افتح إمكانيات المرفقات' : 'لكل فكرة... كلمة تبدأ منها.'}</h1>
        <p>${attachmentLogin ? 'تسجيل الدخول مطلوب لرفع الصور والملفات واستخدام الكاميرا داخل محادثاتك.' : 'مساحتك الخاصة للتفكير، الاكتشاف وصناعة الأفكار.'}</p>
        ${attachmentLogin ? `
          <section class="auth-attachment-info" aria-label="مزايا المرفقات بعد تسجيل الدخول">
            <div><span aria-hidden="true">▧</span><span>رفع الصور واستخدام الكاميرا</span></div>
            <div><span aria-hidden="true">▤</span><span>إرفاق ملفات PDF وWord وExcel</span></div>
            <div><span aria-hidden="true">↗</span><span>تحليل المرفقات داخل المحادثة</span></div>
          </section>
          <p class="auth-attachment-hint">يمكنك إنشاء حساب مجاني للبدء، أو العودة للمتابعة كزائر دون مرفقات.</p>
        ` : ''}
        ${safeGetItem(GUEST_PENDING_IMPORT_KEY) ? '<div class="auth-guest-restore-note">ستتم محاولة حفظ محادثتك السابقة في حسابك بعد تسجيل الدخول.</div>' : ''}
        <button id="googleSignInButton" class="google-login-host google-oauth-button" type="button" onclick="signInWithGoogleOAuth(this)"><span class="google-brand-mark" aria-hidden="true">G</span><span>المتابعة باستخدام Google</span></button>
        <div class="auth-divider"><span>أو باستخدام البريد الإلكتروني</span></div>
        <form class="auth-form" onsubmit="event.preventDefault();signInWithEmail()">
          <label for="loginEmail">البريد الإلكتروني</label>
          <input id="loginEmail" type="email" autocomplete="email" inputmode="email" required maxlength="254" placeholder="name@example.com">
          <label for="loginPassword">كلمة المرور</label>
          <div class="auth-password-wrap">
            <input id="loginPassword" type="password" autocomplete="current-password" required placeholder="كلمة المرور">
            <button class="auth-password-toggle" type="button" onclick="toggleAuthPassword('loginPassword',this)" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
          </div>
          <button id="loginSubmit" class="primary-button auth-submit" type="submit">${attachmentLogin ? 'تسجيل الدخول' : 'ادخل إلى كلمة AI'}</button>
        </form>
        <p class="auth-switch"><button type="button" onclick="sendPasswordReset()">نسيت كلمة المرور؟</button></p>
        <p class="auth-switch">أول مرة هنا؟ <button type="button" onclick="go('register')">أنشئ حسابك</button></p>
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
        <div class="auth-brand-header" aria-label="كلمة AI"><img class="auth-brand-mark" src="brain.svg" alt="" aria-hidden="true"><span class="auth-brand-name">كــلــمــة <b>AI</b></span></div>
        <h1>أنشئ حسابك</h1>
        <p>ابدأ استخدام كلمة AI واحفظ محادثاتك.</p>
        ${safeGetItem(GUEST_PENDING_IMPORT_KEY) ? '<div class="auth-guest-restore-note">ستتم محاولة حفظ محادثتك السابقة في حسابك بعد إنشاء الحساب.</div>' : ''}
        <button id="googleSignInButton" class="google-login-host google-oauth-button" type="button" onclick="signInWithGoogleOAuth(this)"><span class="google-brand-mark" aria-hidden="true">G</span><span>المتابعة باستخدام Google</span></button>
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
  const hasQuery = getConversationSearchTerms(state.query || '').length > 0;
  const isCompactSearchCounter = window.matchMedia('(max-width: 600px)').matches;
  label.textContent = !hasQuery
    ? (isCompactSearchCounter ? '' : 'اكتب كلمة أو عبارة للبحث')
    : total
      ? (isCompactSearchCounter
          ? `${state.index + 1} / ${total}`
          : `الرسالة ${state.index + 1} من ${total} · ${currentCount} مواضع — ${termSummary}`)
      : (isCompactSearchCounter ? '0 نتائج' : 'لا توجد رسائل مطابقة');
  const buttons = document.querySelectorAll('.conversation-search-navigator-actions button');
  if (buttons.length >= 2) {
    buttons[0].disabled = total < 2;
    buttons[1].disabled = total < 2;
  }
}

function focusConversationSearchMatch(index, behavior = 'smooth', options = {}) {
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
  if (options.focusTarget !== false) target.focus({ preventScroll: true });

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
  if (options.scroll !== false) {
    (firstHighlight || target).scrollIntoView({
      behavior: reduceMotion ? 'auto' : behavior,
      block: 'center',
      inline: 'nearest'
    });
  }
  updateConversationSearchNavigator();
  updateChatScrollButton(area);
}

function openCurrentConversationSearch() {
  chatMenuOpen = false;
  if (!messages.length || isTemporaryChat) {
    showNotice('لا توجد رسائل قابلة للبحث في هذه المحادثة.');
    return;
  }
  activeConversationSearch = {
    conversationId: currentConversationId,
    query: '',
    matches: [],
    index: 0,
    occurrenceCounts: [],
    termOccurrenceCounts: []
  };
  render();
  requestAnimationFrame(() => document.getElementById('currentConversationSearchInput')?.focus());
}

function updateCurrentConversationSearch(value) {
  const state = activeConversationSearch;
  if (!state || state.conversationId !== currentConversationId) return;
  state.query = String(value || '');
  const terms = getConversationSearchTerms(state.query);
  const area = document.getElementById('chatMessages');
  if (area) {
    area.querySelectorAll('.message-search-term-highlight').forEach(mark => mark.replaceWith(...Array.from(mark.childNodes)));
    area.querySelectorAll('.message-search-highlight').forEach(node => node.classList.remove('message-search-highlight'));
  }
  state.occurrenceCounts = [];
  state.termOccurrenceCounts = [];
  state.matches = messages.reduce((matches, message, index) => {
    const occurrences = findAllArabicSearchMatches(message.content, terms);
    if (terms.length && terms.every(term => findArabicSearchMatch(message.content, term))) {
      matches.push(index);
      state.occurrenceCounts.push(occurrences.length);
      state.termOccurrenceCounts.push(terms.map(term =>
        occurrences.filter(occurrence => occurrence.term === term).length
      ));
    }
    return matches;
  }, []);
  state.totalOccurrences = state.occurrenceCounts.reduce((sum, count) => sum + count, 0);
  state.index = 0;
  updateConversationSearchNavigator();
  if (state.matches.length) focusConversationSearchMatch(0, 'auto', { focusTarget: false, scroll: false });
}

function navigateConversationSearch(direction) {
  const state = activeConversationSearch;
  if (!state || !state.matches.length) return;
  focusConversationSearchMatch(state.index + (Number(direction) < 0 ? -1 : 1));
}

function clearActiveConversationSearch() {
  activeConversationSearch = null;
  document.querySelectorAll('.message-search-term-highlight').forEach(mark => {
    mark.replaceWith(...Array.from(mark.childNodes));
  });
  document.querySelectorAll('.message-search-highlight').forEach(node => {
    node.classList.remove('message-search-highlight');
    node.removeAttribute('aria-label');
    node.removeAttribute('tabindex');
  });
  document.getElementById('conversationSearchNavigator')?.remove();
  // Re-render the top bar so the three-dot menu returns immediately after closing search.
  render();
}

function renderChatPage() {
  const title = savedConversations.find(
    item => item.id === currentConversationId
  )?.title || 'محادثة جديدة';

  return `
    <main class="chat-page">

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
            <button class="history-card-main" onclick="openSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))"><span class="history-icon">▤</span><span><strong>${escapeHtml(item.title || 'محادثة جديدة')}</strong><small class="history-card-date">${escapeHtml(formatConversationActivityDate(item.updated_at))}</small></span></button>
            <div class="archived-card-actions"><button type="button" onclick="restoreArchivedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">استعادة</button><button type="button" class="item-delete" onclick="deleteSavedConversation(decodeURIComponent('${safeInlineValue(item.id)}'))">حذف</button></div>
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
  const emailVerified = Boolean(user?.email_confirmed_at || user?.confirmed_at);
  const emailStatus = emailVerified ? 'موثّق' : 'بانتظار التحقق';
  return `
    <main class="standard-page account-page settings-subpage">
      <div class="page-heading settings-subpage-heading"><h1>حسابي</h1><p>بياناتك الشخصية ومعلومات تسجيل الدخول ونشاطك في كلمة AI.</p></div>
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
          <section class="account-meta-section" aria-label="تفاصيل الحساب">
            <h2 class="account-meta-heading">تفاصيل الحساب</h2>
            <div class="account-meta">
              <div><span>طريقة تسجيل الدخول</span><strong>${escapeHtml(provider)}</strong></div>
              <div><span>حالة البريد الإلكتروني</span><strong class="account-email-status ${emailVerified ? 'is-verified' : 'is-pending'}">${emailStatus}</strong></div>
              ${joined ? `<div><span>تاريخ الانضمام</span><strong>${escapeHtml(joined)}</strong></div>` : ''}
            </div>
          </section>
          <section class="account-meta-section account-activity-section" aria-label="نشاطك في كلمة AI">
            <h2 class="account-meta-heading">نشاطك في كلمة AI</h2>
            <div class="account-stat-card">
              <span>المحادثات المحفوظة</span>
              <strong>${savedConversations.length}</strong>
            </div>
          </section>
          <p class="account-profile-note">تُعرض بيانات الاسم والصورة من مزوّد تسجيل الدخول عند توفرها.</p>
        ` : `<button type="button" class="primary-button account-login-cta" onclick="go('login')">تسجيل الدخول</button>`}
      </section>
      ${currentSession ? `
        <section class="settings-danger-card settings-account-delete-card account-delete-section" aria-label="إجراءات الحساب">
          <div class="settings-danger-copy">
            <strong>حذف الحساب نهائياً</strong>
            <p>حذف الحساب وبياناته ومرفقاته بعد تأكيد إضافي والتحقق من تسجيل الدخول.</p>
          </div>
          <button type="button" class="danger-button" onclick="openAccountDeletionDialog()">حذف الحساب</button>
        </section>
      ` : ''}
      ${currentSession ? '<button type="button" class="account-signout-button" onclick="signOut()">تسجيل الخروج</button>' : ''}
    </main>
  `;
}

async function submitKelmaFeedback() {
  const category = document.getElementById('kelmaFeedbackCategory')?.value || '';
  const messageInput = document.getElementById('kelmaFeedbackMessage');
  const emailInput = document.getElementById('kelmaFeedbackEmail');
  const button = document.getElementById('kelmaFeedbackSubmit');
  const status = document.getElementById('kelmaFeedbackStatus');
  const message = String(messageInput?.value || '').trim();
  const contactEmail = String(emailInput?.value || '').trim();

  if (!['suggestion', 'issue'].includes(category)) {
    if (status) status.textContent = 'اختر نوع الرسالة أولاً.';
    return;
  }
  if (message.length < 10 || message.length > 3000) {
    if (status) status.textContent = 'اكتب تفاصيل واضحة تتراوح بين 10 و3000 حرف.';
    messageInput?.focus();
    return;
  }
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    if (status) status.textContent = 'تحقق من صحة البريد الإلكتروني.';
    emailInput?.focus();
    return;
  }
  if (button?.disabled) return;

  if (button) {
    button.disabled = true;
    button.textContent = 'جارٍ الإرسال…';
  }
  if (status) status.textContent = 'جارٍ إرسال رسالتك بشكل آمن…';

  try {
    const headers = await getApiAuthHeaders({ 'Content-Type': 'application/json' });
    const response = await fetch(API_URL + '/api/feedback', {
      method: 'POST',
      headers,
      cache: 'no-store',
      body: JSON.stringify({
        category,
        message,
        contactEmail,
        page: window.location.pathname
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'تعذر إرسال رسالتك. حاول مرة أخرى.');
    const form = document.getElementById('kelmaFeedbackForm');
    form?.reset();
    if (status) status.textContent = 'وصلتنا رسالتك، شكراً لمساهمتك في تحسين كلمة AI.';
    showNotice('تم إرسال رسالتك بنجاح. شكراً لك.');
  } catch (error) {
    if (status) status.textContent = error?.message || 'تعذر إرسال رسالتك حالياً.';
    showNotice(error?.message || 'تعذر إرسال رسالتك حالياً.');
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = 'إرسال الرسالة';
    }
  }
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
    const accountTitle = currentSession ? 'حسابك' : 'تجربة الزائر';
    const accountDescription = currentSession
      ? 'بياناتك الشخصية وبريدك الإلكتروني وإعدادات تسجيل الدخول.'
      : 'سجّل الدخول لحفظ محادثاتك ومتابعتها';
    const hubTile = (icon, title, desc, target, tone) =>
      '<button type="button" class="settings-control-tile tone-' + tone + (target === 'privacy' ? ' settings-tile-privacy' : '') + '" onclick="openSettingsSection(&quot;' + target + '&quot;)">' +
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
        '<span class="settings-account-action">' + (currentSession ? 'عرض الحساب' : 'تسجيل الدخول') + ' <b>‹</b></span>' +
      '</button>' +
      '<section class="settings-control-section"><div class="settings-control-heading"><div><span class="settings-section-kicker">PERSONALIZE</span><h2>تخصيص التجربة</h2></div><span class="settings-section-mark">' + kelmaActionIcon('sliders') + '</span></div>' +
        '<div class="settings-control-grid">' +
          hubTile('appearance','المظهر والألوان','خصّص ألوان الواجهة وطريقة عرض المحادثات.','appearance','mint') +
          hubTile('language','لغة التطبيق','اختر لغة التطبيق واتجاه العرض.','language','blue') +
          hubTile('memory','الذاكرة الذكية','أدر ملاحظاتك وتفضيلاتك لتحسين المحادثات القادمة.','memory','violet') +
          hubTile('privacy','مركز الخصوصية','تعرّف على سياسة الخصوصية وكيفية حماية بياناتك.','privacy','green') +
          hubTile('help','مركز المساعدة','اعثر على إجابات وإرشادات لاستخدام كلمة AI.','help','amber') +
          hubTile('about','حول كلمة AI','تعرّف على التطبيق وميزاته ومعلومات الإصدار.','about','cyan') +
        '</div>' +
      '</section>' +
      (isDeveloperAdmin ? '<section class="settings-control-section settings-admin-section"><div class="settings-control-heading"><div><span class="settings-section-kicker">ADMIN TOOLS</span><h2>إدارة التطبيق</h2></div><span class="settings-section-mark">' + kelmaActionIcon('developer') + '</span></div><button type="button" class="settings-admin-entry" onclick="go(&quot;developer&quot;)"><span class="settings-admin-icon">' + kelmaActionIcon('developer') + '</span><span><strong>لوحة المطوّر</strong><small>مراقبة الأداء والخدمات وتشخيص النسخة التجريبية</small></span><b>‹</b></button></section>' : '') +
      (currentSession
        ? '<section class="settings-control-section settings-account-actions"><div class="settings-control-heading"><div><span class="settings-section-kicker">ACCOUNT ACTIONS</span><h2>إدارة الحساب والبيانات</h2></div></div><div class="settings-data-export-card"><span class="settings-data-export-icon">' + kelmaActionIcon('download') + '</span><div class="settings-data-export-copy"><div class="settings-data-export-title"><strong>تصدير بياناتي</strong><span class="settings-data-export-format">نسختك من بياناتك</span></div><p>احتفظ بنسخة من مشاريعك ومحادثاتك ورسائلك، واختر الصيغة المناسبة لك.</p><small>JSON للبيانات التقنية · HTML للقراءة بسهولة</small></div><div class="settings-data-export-actions"><button type="button" id="kelmaExportJsonButton" onclick="exportKelmaAccountData(\'json\')">تصدير JSON <span>↓</span></button><button type="button" class="settings-export-html-button" id="kelmaExportHtmlButton" onclick="exportKelmaAccountData(\'html\')">تصدير HTML <span>↓</span></button></div></div><div class="settings-danger-card"><div class="settings-danger-copy"><strong>حذف جميع المحادثات</strong><p>حذف نهائي للمحادثات المحفوظة ومرفقاتها، ولا يمكن التراجع عنه.</p></div><button class="danger-button" onclick="deleteAllConversations()">حذف جميع المحادثات</button></div></section>'
        : '<section class="settings-login-feature"><span class="settings-login-feature-icon">' + kelmaActionIcon('account') + '</span><div><strong>احتفظ بمحادثاتك معك</strong><p>سجّل الدخول للوصول إلى محادثاتك المحفوظة من أجهزتك.</p></div><button type="button" onclick="go(&quot;login&quot;)">تسجيل الدخول</button></section>') +
      '<p class="settings-control-footer">كلمة AI <span>·</span> مساحة ذكية صُممت لتكون تجربتك أكثر سلاسة.</p>' +
      '</main>';
  }
  if (section === 'account') return renderAccountPage(true);
  if (section === 'memory') {
    const consent = safeGetItem(getSmartMemoryConsentStorageKey()) === 'true';
    const memory = escapeHtml(safeGetItem(getSmartMemoryStorageKey()) || '');
    return '<main class="standard-page settings-page settings-subpage kelma-memory-page">' + back +
      '<div class="page-heading"><h1>الذاكرة الذكية</h1><p>اجعل كلمة AI يتعرّف على تفضيلاتك ويقدّم لك إجابات أقرب إلى أسلوبك في المحادثات القادمة.</p></div>' +
      '<div class="settings-card memory-privacy-card"><strong>' + kelmaActionIcon('privacy') + ' الخصوصية أولاً</strong><p>الذاكرة اختيارية ومحفوظة محلياً على هذا الجهاز حالياً، ولا تتم مزامنتها بين أجهزتك. تجنّب حفظ كلمات المرور أو المعلومات شديدة الحساسية.</p></div>' +
      '<div class="settings-card settings-preference-row memory-consent-card"><div><strong>تفعيل الذاكرة الذكية</strong><p>أوافق على استخدام الملاحظات المحفوظة لتحسين الردود. لن تُستخدم ملاحظاتك ما لم تفعّل هذا الخيار.</p></div><label class="kelma-switch"><input id="kelmaMemoryConsent" type="checkbox" ' + (consent ? 'checked' : '') + '><span></span></label></div>' +
      '<div class="settings-card memory-editor-card"><label for="kelmaMemoryText"><strong>ملاحظاتك وتفضيلاتك</strong></label><textarea id="kelmaMemoryText" class="kelma-memory-input" maxlength="3000" placeholder="مثلاً: أفضل الإجابات المختصرة، والشرح بخطوات عملية، واستخدام اللغة العربية...">' + memory + '</textarea><p class="settings-note">الحد الأقصى 3000 حرف. لا تُحفظ التغييرات إلا بعد موافقتك وحفظها.</p><div class="memory-action-buttons"><button class="primary-button" onclick="saveSmartMemory()">حفظ إعدادات الذاكرة</button><button class="danger-button" onclick="clearSmartMemory()">مسح الذاكرة وإيقافها</button></div></div>' +
      '<section class="memory-voice-section"><div class="memory-voice-heading"><span class="memory-voice-icon">' + kelmaActionIcon('memory') + '</span><div><strong>قراءة الردود صوتياً</strong><p>استخدم نطق الجهاز لقراءة إجابات المساعد بصوت مسموع.</p></div></div><label class="kelma-switch"><input type="checkbox" ' + (voiceRepliesEnabled ? 'checked' : '') + ' onchange="toggleVoiceReplies()"><span></span></label></section></main>';
  }
  if (section === 'language') {
    const language = safeGetItem('kelma_language') || 'ar';
    return '<main class="standard-page settings-page settings-subpage"><div class="page-heading"><h1>اللغة</h1><p>اختر لغة واجهة كلمة AI وطريقة عرض النصوص والقوائم.</p></div>' +
      '<section class="settings-group"><div class="settings-group-heading"><strong>لغة التطبيق</strong><small>اللغة المتاحة حالياً لواجهة التطبيق.</small></div>' +
      '<button type="button" class="settings-card settings-choice-row" aria-pressed="true" onclick="selectAppLanguage(&quot;ar&quot;)"><div><strong>العربية</strong><p>واجهة عربية كاملة باتجاه الكتابة من اليمين إلى اليسار.</p></div><span class="settings-version">' + (language === 'ar' ? 'مفعّلة ✓' : 'تفعيل') + '</span></button>' +
      '<div class="settings-card settings-language-note"><strong>المزيد من اللغات</strong><p>نعمل على إتاحة لغات إضافية في تحديثات قادمة. ستبقى الواجهة بالعربية حتى تتوفر لغة أخرى.</p><span class="settings-version">قريباً</span></div></section></main>';
  }
  if (section === 'appearance') return '<main class="standard-page settings-page">' + back + '<div class="page-heading"><h1>المظهر</h1><p>خصّص ألوان الواجهة وطريقة عرض الرسائل لتكون القراءة أكثر راحة في مختلف الأوقات.</p></div>' + '<section class="settings-group"><div class="settings-group-heading"><strong>ألوان الواجهة</strong><small>اختر النمط الذي يناسب إضاءة المكان وتفضيلاتك.</small></div>' + '<button type="button" class="settings-card settings-choice-row" aria-pressed="' + (theme === 'dark') + '" onclick="applyAppTheme(&quot;dark&quot;)"><div><strong>الوضع الداكن الزمردي</strong><p>خلفية كحلية مريحة في الإضاءة المنخفضة، مع لمسات ليمونية متناسقة مع هوية كلمة AI.</p></div><span class="settings-version">' + (theme === 'dark' ? 'مفعّل ✓' : 'اختيار') + '</span></button>' + '<button type="button" class="settings-card settings-choice-row" aria-pressed="' + (theme === 'light') + '" onclick="applyAppTheme(&quot;light&quot;)"><div><strong>الوضع الفاتح</strong><p>خلفيات فاتحة وتباين واضح يساعد على قراءة النصوص في الأماكن المضيئة.</p></div><span class="settings-version">' + (theme === 'light' ? 'مفعّل ✓' : 'اختيار') + '</span></button></section>' + '<section class="settings-group"><div class="settings-group-heading"><strong>كثافة المحادثة</strong><small>تحكّم في المسافات وحجم المحتوى الظاهر أثناء القراءة.</small></div>' + '<button type="button" class="settings-card settings-choice-row" aria-pressed="' + (density === 'comfortable') + '" onclick="applyChatAppearance(&quot;comfortable&quot;)"><div><strong>العرض المريح</strong><p>مسافات أوسع بين الرسائل لتسهيل القراءة ومتابعة المحادثات الطويلة.</p></div><span class="settings-version">' + (density === 'comfortable' ? 'مفعّل ✓' : 'اختيار') + '</span></button>' + '<button type="button" class="settings-card settings-choice-row" aria-pressed="' + (density === 'compact') + '" onclick="applyChatAppearance(&quot;compact&quot;)"><div><strong>العرض المدمج</strong><p>مسافات أقل بين الرسائل لعرض محتوى أكثر على الشاشة وتقليل التمرير.</p></div><span class="settings-version">' + (density === 'compact' ? 'مفعّل ✓' : 'اختيار') + '</span></button></section></main>';
  if (section === 'privacy') {
    const privacyLink = (icon, title, description, target) =>
      '<button type="button" class="settings-card privacy-hub-link" onclick="openSettingsSection(&quot;' + target + '&quot;)"><span class="privacy-hub-icon">' + kelmaActionIcon(icon) + '</span><span><strong>' + title + '</strong><small>' + description + '</small></span><b aria-hidden="true">‹</b></button>';
    return '<main class="standard-page settings-page settings-subpage privacy-center-page privacy-center-hub"><div class="page-heading"><h1>مركز الخصوصية</h1><p>نؤمن أن التعامل الواضح مع بياناتك جزء أساسي من تجربتك مع كلمة AI.</p></div>' +
      '<section class="settings-group privacy-legal-group"><div class="settings-group-heading"><strong>الخصوصية والشفافية</strong><small>اطّلع على حقوقك وكيفية استخدام الخدمة.</small></div>' +
      privacyLink('privacy','سياسة الخصوصية','ما الذي يُحفظ وكيف تتم معالجة طلباتك.','policy') +
      privacyLink('about','شروط الاستخدام','إرشادات الاستخدام المسؤول للخدمة.','terms') +
      '</section>' +
      '<section class="settings-card privacy-approach-card" aria-label="نهجنا في الخصوصية">' +
        '<div class="privacy-approach-heading"><span class="privacy-approach-icon">' + kelmaActionIcon('privacy') + '</span><div><strong>نهجنا في الخصوصية</strong><p>نريد أن تعرف ما يحدث لبياناتك، ولماذا تُستخدم، وما الخيارات المتاحة لك.</p></div></div>' +
        '<div class="privacy-approach-points">' +
          '<div><strong>الشفافية</strong><small>نوضح ممارسات التعامل مع المعلومات بلغة مباشرة.</small></div>' +
          '<div><strong>التحكم</strong><small>نعرّفك بالخيارات المتاحة لإدارة محادثاتك وذاكرتك.</small></div>' +
          '<div><strong>المسؤولية</strong><small>نراجع تجربة الخصوصية مع تطور ميزات التطبيق وخدماته.</small></div>' +
        '</div>' +
      '</section></main>';
  }
  if (section === 'usage') {
    return '<main class="standard-page settings-page settings-subpage privacy-center-page"><div class="page-heading"><h1>حدود الاستخدام</h1><p>تفاصيل مختصرة حول استخدام كلمة AI.</p></div>' +
      '<section class="settings-group"><div class="settings-card"><strong>تجربة الزائر</strong><p>يمكنك إرسال ما يصل إلى 10 رسائل يومياً دون تسجيل الدخول. يُعاد احتساب الحد وفق التاريخ المحلي للجهاز.</p></div>' +
      '<div class="settings-card"><strong>الحساب المسجل</strong><p>لا يطبّق التطبيق حصة يومية لعدد الرسائل على الحساب المسجل وفق الإعداد الحالي، مع بقاء الاستخدام خاضعاً لتوفر الخدمة وضوابط الحماية والتشغيل.</p></div>' +
      '<div class="settings-card"><strong>المرفقات</strong><p>رفع الصور والملفات يتطلب تسجيل الدخول. وقد تختلف الملفات المدعومة وحدود أحجامها بحسب إعدادات الخدمة الحالية.</p></div></section>' +
      '<button type="button" class="privacy-inline-link" onclick="openSettingsSection(&quot;terms&quot;)">قراءة شروط الاستخدام <span>‹</span></button></main>';
  }
  if (section === 'policy') {
    return '<main class="standard-page settings-page settings-subpage privacy-center-page"><div class="page-heading"><h1>سياسة الخصوصية</h1><p>توضح هذه السياسة كيفية تعامل خدمة كلمة AI (Kelma AI) مع المعلومات عند استخدام الموقع وخدماته.</p></div>' +
      '<section class="settings-group">' +
      '<div class="settings-card"><strong>1. المعلومات التي نتعامل معها</strong><p><b>معلومات الحساب:</b> مثل عنوان البريد الإلكتروني ومعلومات تسجيل الدخول التي يوفرها مزود المصادقة عند إنشاء الحساب أو تسجيل الدخول.</p><p><b>المحادثات:</b> الرسائل والأسئلة والإجابات والعناوين والمشاريع والإعدادات المرتبطة باستخدامك، عندما تكون هذه الميزات متاحة.</p><p><b>الملفات والمرفقات:</b> الملفات التي تختار رفعها، وما يلزم لمعالجتها وعرضها أو تنزيلها.</p><p><b>معلومات تقنية:</b> معلومات أساسية عن الجهاز والمتصفح وطلبات الخدمة وبيانات الحماية والتشخيص اللازمة للتشغيل ومنع إساءة الاستخدام.</p><p><b>بيانات الاستخدام المحلي:</b> قد يستخدم الموقع مساحة التخزين المحلية أو تخزين الجلسة لحفظ تفضيلاتك ومسوداتك وحالة الاستخدام.</p></div>' +
      '<div class="settings-card"><strong>2. كيف نستخدم المعلومات</strong><p>نستخدم المعلومات لتقديم المحادثات والبحث ومعالجة الملفات، وحفظ سجلّك ومزامنته عند تسجيل الدخول، وإدارة الحساب، وتحسين أداء الخدمة وأمانها، ومعالجة الأعطال والرد على طلبات الدعم.</p></div>' +
      '<div class="settings-card"><strong>3. معالجة الذكاء الاصطناعي والخدمات الخارجية</strong><p>حتى نتمكن من إنشاء الإجابات أو تنفيذ البحث، قد تُرسل الرسائل أو أجزاء من الملفات التي تختار معالجتها إلى مزودي خدمات الذكاء الاصطناعي أو البحث الخارجيين الذين تعتمد عليهم الخدمة. كما نعتمد على مزودي استضافة وقاعدة بيانات ومصادقة وتخزين لتشغيل الموقع وحفظ الحسابات والمحادثات والمرفقات. تخضع معالجة هذه البيانات لدى كل مزود لشروطه وسياسة الخصوصية الخاصة به.</p><p>لا ترسل كلمات مرورك أو بيانات الدفع أو المعلومات شديدة الحساسية إلى المحادثة أو ضمن الملفات، إلا إذا كنت متأكداً من ضرورة ذلك ومناسبته.</p></div>' +
      '<div class="settings-card"><strong>4. مشاركة المعلومات</strong><p>لا نبيع المعلومات الشخصية. وقد تتم معالجتها أو مشاركتها بالقدر الضروري مع مزودي الخدمات المذكورين لتشغيل الميزات التي تطلبها، أو عند وجود التزام قانوني، أو لحماية الخدمة والمستخدمين من الاحتيال وإساءة الاستخدام.</p></div>' +
      '<div class="settings-card"><strong>5. التخزين والاحتفاظ</strong><p>تُحفظ بيانات الحساب والمحادثات والمرفقات لدى مزودي البنية التحتية المستخدمين لتشغيل الخدمة، وقد تبقى محفوظة ما دام الحساب أو المحتوى قائماً، أو للمدة اللازمة للأغراض الموضحة في هذه السياسة. حذف محادثة من واجهة الموقع يزيلها من سجل المحادثات وفق آلية التطبيق، وقد تستمر نسخ احتياطية أو سجلات تقنية لفترة محدودة لدى مزودي الخدمة.</p></div>' +
      '<div class="settings-card"><strong>6. الأمان</strong><p>نستخدم تدابير تقنية وتنظيمية معقولة لحماية الخدمة والبيانات، مثل التحقق من جلسات الدخول وتقييد الوصول إلى بيانات الحساب. ومع ذلك، لا توجد وسيلة نقل أو تخزين إلكترونية آمنة بصورة مطلقة، ولا يمكن ضمان الأمان الكامل.</p></div>' +
      '<div class="settings-card"><strong>7. خياراتك وحقوقك</strong><p>يمكنك إدارة محادثاتك ومرفقاتك من داخل حسابك حيثما توفرت أدوات الإدارة والحذف. وللاستفسار عن بياناتك أو طلب المساعدة في الوصول إليها أو حذفها، استخدم قنوات الدعم المتاحة في الخدمة، وقد نطلب التحقق من ملكية الحساب قبل اتخاذ الإجراء المناسب.</p></div>' +
      '<div class="settings-card"><strong>8. خصوصية الأطفال</strong><p>الخدمة ليست مصممة لاستهداف الأطفال، ولا نطلب منهم عمداً تقديم معلومات شخصية. إذا كنت تعتقد أن طفلاً قد زودنا بمعلومات شخصية، يرجى التواصل عبر قنوات الدعم المتاحة.</p></div>' +
      '<div class="settings-card"><strong>9. التغييرات على هذه السياسة</strong><p>قد نحدّث هذه السياسة من وقت لآخر. سننشر النسخة المحدّثة في هذه الصفحة مع تعديل تاريخ آخر تحديث.</p></div>' +
      '</section></main>';
  }
  if (section === 'terms') {
    return '<main class="standard-page settings-page settings-subpage privacy-center-page"><div class="page-heading"><h1>شروط الاستخدام</h1><p>مرحباً بك في <strong>كلمة AI (Kelma AI)</strong>. تنظم هذه الشروط استخدامك للموقع والميزات المرتبطة به. باستخدام الخدمة، فإنك توافق على هذه الشروط.</p></div>' +
      '<section class="settings-group">' +
      '<div class="settings-card"><strong>1. استخدام الخدمة والحساب</strong><p>أنت مسؤول عن صحة المعلومات التي تقدمها وعن الحفاظ على سرية بيانات تسجيل الدخول الخاصة بك، وعن جميع الأنشطة التي تتم من خلال حسابك. يجب استخدام الخدمة بما يتوافق مع القوانين والأنظمة المعمول بها.</p></div>' +
      '<div class="settings-card"><strong>2. الاستخدام المقبول</strong><p>تتعهد بعدم استخدام الخدمة من أجل:</p><ul><li>انتهاك حقوق الآخرين أو خصوصيتهم أو حقوق الملكية الفكرية.</li><li>نشر أو طلب محتوى غير قانوني أو احتيالي أو ضار.</li><li>محاولة اختراق الموقع أو تعطيله أو تجاوز حدود الاستخدام أو تدابير الحماية.</li><li>إرسال برمجيات خبيثة أو ملفات تهدف إلى الإضرار بالخدمة أو بالمستخدمين.</li><li>استخدام الخدمة بطريقة تخالف القوانين أو شروط مزودي الخدمات المتصلين بها.</li></ul></div>' +
      '<div class="settings-card"><strong>3. الذكاء الاصطناعي ودقة النتائج</strong><p>تُنشأ بعض الإجابات والملخصات والمخرجات آلياً، وقد تكون غير مكتملة أو غير دقيقة أو قديمة. يجب عليك التحقق من المعلومات المهمة بصورة مستقلة، خصوصاً في المسائل الطبية أو القانونية أو المالية أو المهنية. لا تُعد مخرجات الخدمة بديلاً عن استشارة مختص مؤهل، ولا ينبغي الاعتماد عليها وحدها لاتخاذ قرارات عالية الأثر.</p></div>' +
      '<div class="settings-card"><strong>4. الملفات والمحتوى الذي تقدمه</strong><p>تحتفظ بحقوقك في المحتوى الذي تملكه وترفعه. وتمنح الخدمة الإذن التقني المحدود اللازم لاستضافة هذا المحتوى ومعالجته وعرضه وتقديم النتائج المطلوبة. أنت مسؤول عن امتلاك الحق في رفع الملفات ومشاركة محتواها، وعن عدم تضمينها بيانات لا تملك صلاحية استخدامها.</p></div>' +
      '<div class="settings-card"><strong>5. حدود الاستخدام والتوفر</strong><p>قد تختلف حدود الاستخدام والميزات بحسب نوع الاستخدام وحالة الحساب، وقد تُطبق قيود مؤقتة لحماية الخدمة أو منع إساءة الاستخدام. قد تتغير الميزات أو تتوقف مؤقتاً لأعمال الصيانة أو لأسباب تقنية أو أمنية.</p></div>' +
      '<div class="settings-card"><strong>6. الملكية الفكرية</strong><p>تعود حقوق الموقع واسمه وتصميمه وعلاماته وعناصره البرمجية إلى مالكيها أو الجهات المرخصة لها. لا تمنحك هذه الشروط حق نسخ الموقع أو إعادة بيعه أو استخدام علامته التجارية دون إذن.</p></div>' +
      '<div class="settings-card"><strong>7. خدمات الأطراف الثالثة</strong><p>قد تعتمد بعض الميزات على خدمات خارجية مثل تسجيل الدخول أو الاستضافة أو تخزين الملفات أو مزودي الذكاء الاصطناعي والبحث. قد تخضع هذه الخدمات لشروط وسياسات مستقلة، ولا نتحكم بصورة كاملة في توافرها أو تغييراتها.</p></div>' +
      '<div class="settings-card"><strong>8. إيقاف الاستخدام</strong><p>يجوز تقييد الوصول إلى الخدمة أو إيقافه عند مخالفة هذه الشروط أو عند وجود تهديد أمني أو إساءة استخدام أو التزام قانوني. ويمكنك التوقف عن استخدام الخدمة في أي وقت.</p></div>' +
      '<div class="settings-card"><strong>9. إخلاء المسؤولية وحدودها</strong><p>تُقدم الخدمة على أساس التوفر الحالي، وبالقدر الذي يسمح به القانون، دون ضمان خلوها من الأخطاء أو انقطاعها أو ملاءمتها لغرض محدد. وبالقدر الذي يسمح به القانون، لا نتحمل المسؤولية عن الأضرار غير المباشرة الناتجة عن الاعتماد على مخرجات آلية أو تعطل خدمات الأطراف الثالثة أو عدم القدرة على استخدام الخدمة.</p></div>' +
      '<div class="settings-card"><strong>10. تحديث الشروط</strong><p>قد نحدّث هذه الشروط من وقت لآخر. استمرارك في استخدام الخدمة بعد نشر التعديلات يعني قبولك للنسخة المحدّثة، بالقدر الذي يسمح به القانون.</p></div>' +
      '</section></main>';
  }
  if (section === 'data') {
    return '<main class="standard-page settings-page settings-subpage privacy-center-page"><div class="page-heading"><h1>إدارة بياناتك</h1><p>الخيارات المتاحة حالياً للتحكم بمعلوماتك داخل التطبيق.</p></div>' +
      (currentSession
        ? '<section class="settings-group"><div class="settings-card"><strong>تصدير بياناتك</strong><p>نزّل نسخة JSON من محادثاتك ورسائلك ومشاريعك وبياناتها الأساسية، مع بيانات المرفقات الوصفية. لا يتضمن الملف كلمات المرور أو مفاتيح الدخول أو الملفات المرفقة نفسها.</p><button type="button" class="primary-button" id="kelmaExportDataButton" onclick="exportKelmaAccountData()">تصدير بياناتي</button></div><div class="settings-card"><strong>المحادثات المحفوظة</strong><p>يمكنك حذف جميع محادثات حسابك ومرفقاتها نهائياً. لن تتمكن من استعادتها بعد الحذف.</p><button type="button" class="danger-button" onclick="deleteAllConversations()">حذف جميع المحادثات</button></div><div class="settings-card"><strong>الذاكرة الذكية</strong><p>يمكنك مراجعة ملاحظات الذاكرة أو مسحها وإيقافها من صفحة الذاكرة الذكية.</p><button type="button" class="secondary-button" onclick="openSettingsSection(&quot;memory&quot;)">إدارة الذاكرة الذكية</button></div><div class="settings-card"><strong>جلسة الحساب</strong><p>يمكنك إنهاء جلسة الدخول على هذا الجهاز.</p><button type="button" class="secondary-button" onclick="signOut()">تسجيل الخروج</button></div></section>'
        : '<section class="settings-group"><div class="settings-card"><strong>حساب الزائر</strong><p>تُحفظ بعض تفضيلات الواجهة وحالة الاستخدام محلياً على هذا الجهاز. سجّل الدخول للوصول إلى أدوات إدارة المحادثات والبيانات المرتبطة بالحساب.</p><button type="button" class="primary-button" onclick="go(&quot;login&quot;)">تسجيل الدخول</button></div><div class="settings-card"><strong>الذاكرة الذكية</strong><p>يمكنك مراجعة الملاحظات المحلية ومسحها من صفحة الذاكرة الذكية.</p><button type="button" class="secondary-button" onclick="openSettingsSection(&quot;memory&quot;)">إدارة الذاكرة الذكية</button></div></section>') +
      '</main>';
  }
  if (section === 'help') return '<main class="standard-page settings-page settings-subpage kelma-help-page">' +
    '<div class="page-heading help-page-heading"><span class="help-page-eyebrow">KELMA AI · HELP CENTER</span><h1>كيف نقدر نساعدك؟</h1><p>اختر الموضوع الذي تريد معرفة المزيد عنه، وستجد إجابات تساعدك خطوة بخطوة.</p></div>' +
    '<label class="help-search-wrap"><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></span><input id="kelmaHelpSearch" type="search" class="settings-feedback-control" placeholder="ابحث في مواضيع المساعدة…" oninput="filterKelmaHelp(this.value)" autocomplete="off"></label>' +
    '<div class="help-topics" id="kelmaHelpTopics">' +
      '<details class="settings-card help-topic-card" open><summary><span class="help-topic-icon">' + kelmaActionIcon('help') + '</span><span class="help-topic-copy"><strong>البدء والاستخدام</strong><small>إنشاء المحادثات وإرفاق الملفات وإدارتها.</small></span><b class="help-topic-chevron">‹</b></summary><div class="help-topic-questions">' +
        '<details class="settings-card settings-help-item" data-help-item><summary>كيف أبدأ محادثة جديدة؟</summary><p>اختر «محادثة جديدة» من القائمة الجانبية، واكتب سؤالك في مربع الكتابة ثم اضغط إرسال.</p></details>' +
        '<details class="settings-card settings-help-item" data-help-item><summary>كيف أرفق ملفاً أو صورة؟</summary><p>اضغط زر الإضافة بجانب مربع الكتابة، ثم اختر المصدر المناسب مثل الكاميرا أو الصور أو الملفات. رفع المرفقات متاح للحسابات المسجلة.</p></details>' +
        '<details class="settings-card settings-help-item" data-help-item><summary>أين أجد محادثاتي السابقة؟</summary><p>افتح القائمة الجانبية للوصول إلى محادثاتك المحفوظة، ويمكنك استخدام البحث للعثور على محادثة.</p></details>' +
      '</div></details>' +
      '<details class="settings-card help-topic-card" open><summary><span class="help-topic-icon">' + kelmaActionIcon('sliders') + '</span><span class="help-topic-copy"><strong>التخصيص والحساب</strong><small>المظهر والذاكرة وأمان الحساب.</small></span><b class="help-topic-chevron">‹</b></summary><div class="help-topic-questions">' +
        '<details class="settings-card settings-help-item" data-help-item><summary>كيف أغيّر المظهر؟</summary><p>افتح الإعدادات ثم المظهر، واختر الوضع الداكن أو الفاتح، وحدد كثافة عرض الرسائل المناسبة لك.</p></details>' +
        '<details class="settings-card settings-help-item" data-help-item><summary>هل الذاكرة الذكية إلزامية؟</summary><p>لا، الذاكرة اختيارية. لا تُستخدم ملاحظاتك إلا بعد تفعيل الموافقة، ويمكنك إيقافها ومسحها في أي وقت من صفحة الذاكرة الذكية.</p></details>' +
        '<details class="settings-card settings-help-item" data-help-item><summary>كيف أحافظ على حسابي؟</summary><p>استخدم كلمة مرور قوية، وأكد بريدك الإلكتروني، ولا تشارك بيانات تسجيل الدخول أو روابط الاستعادة مع الآخرين.</p></details>' +
      '</div></details>' +
    '</div><p class="help-search-empty" id="kelmaHelpNoResults" hidden>لم نعثر على موضوع مطابق. جرّب كلمات بحث أخرى.</p>' +
    '<section class="settings-group settings-feedback-section help-contact-section"><div class="help-contact-heading"><span class="help-contact-icon">' + kelmaActionIcon('history') + '</span><div class="settings-group-heading"><strong>تحتاج إلى مساعدة مباشرة؟</strong><small>أرسل اقتراحاً أو أبلغنا عن مشكلة وسنراجع رسالتك.</small></div></div>' +
    '<form class="settings-card settings-feedback-card" id="kelmaFeedbackForm" onsubmit="event.preventDefault();submitKelmaFeedback();">' +
    '<label for="kelmaFeedbackCategory">نوع الرسالة</label><select id="kelmaFeedbackCategory" class="settings-feedback-control" required><option value="suggestion">إرسال اقتراح</option><option value="issue">الإبلاغ عن مشكلة</option></select>' +
    '<label for="kelmaFeedbackMessage">التفاصيل</label><textarea id="kelmaFeedbackMessage" class="settings-feedback-control settings-feedback-message" rows="5" minlength="10" maxlength="3000" required placeholder="اكتب اقتراحك أو اشرح المشكلة التي واجهتك…"></textarea>' +
    '<label for="kelmaFeedbackEmail">البريد الإلكتروني للتواصل (اختياري)</label><input id="kelmaFeedbackEmail" class="settings-feedback-control" type="email" maxlength="254" autocomplete="email" placeholder="name@example.com" value="' + escapeHtml(currentSession?.user?.email || '') + '">' +
    '<p class="settings-feedback-privacy">لن نطلب منك كلمة المرور أو أي رموز تحقق. أرسل فقط التفاصيل اللازمة لفهم الاقتراح أو المشكلة.</p>' +
    '<button type="submit" class="primary-button settings-feedback-submit" id="kelmaFeedbackSubmit">إرسال الرسالة</button><p class="settings-feedback-status" id="kelmaFeedbackStatus" role="status" aria-live="polite"></p></form></section></main>';
  return '<main class="standard-page settings-page settings-subpage settings-about-page">' +
    '<header class="settings-about-hero"><img src="brain.svg" alt="" aria-hidden="true"><span class="settings-about-eyebrow">KELMA AI</span><h1>حول كلمة AI</h1><p>مساحة ذكية، أقرب إلى أفكارك، وأسهل في إنجاز مهامك.</p><span class="settings-version">الإصدار ' + escapeHtml(APP_VERSION) + '</span></header>' +
    '<section class="settings-group settings-about-features"><div class="settings-group-heading"><strong>ماذا يقدّم لك كلمة AI؟</strong><small>كل ما تحتاجه للتفكير والإنجاز والتعلّم، في مساحة واحدة.</small></div>' +
      '<article class="settings-card settings-about-feature"><span class="settings-about-feature-icon">' + kelmaActionIcon('history') + '</span><div><strong>محادثات ذكية</strong><p>اسأل، اكتب، لخّص، تعلّم، واستكشف الأفكار من خلال محادثة واحدة.</p></div></article>' +
      '<article class="settings-card settings-about-feature"><span class="settings-about-feature-icon">' + kelmaActionIcon('about') + '</span><div><strong>فهم الملفات وتحليلها</strong><p>أرفق المستندات والصور المدعومة، ودع كلمة AI يساعدك على فهم محتواها واستخراج المعلومات منها.</p></div></article>' +
      '<article class="settings-card settings-about-feature"><span class="settings-about-feature-icon">' + kelmaActionIcon('help') + '</span><div><strong>بحث مباشر ومعلومات حديثة</strong><p>استكشف المعلومات الحديثة، وتعرّف على المصادر ذات الصلة بموضوعك.</p></div></article>' +
      '<article class="settings-card settings-about-feature"><span class="settings-about-feature-icon">' + kelmaActionIcon('sliders') + '</span><div><strong>تجربة تناسبك</strong><p>خصّص المظهر وطريقة عرض المحادثات، وأدر تفضيلاتك والذاكرة الذكية بسهولة.</p></div></article>' +
    '</section>' +
    '<p class="settings-note settings-about-footer">كلمة AI — شكراً لكونك جزءاً من رحلتنا.</p></main>';

}
function filterKelmaHelp(value) {
  const query = String(value || '').trim().toLocaleLowerCase('ar');
  const topics = document.querySelectorAll('#kelmaHelpTopics .help-topic-card');
  let visibleCount = 0;
  topics.forEach(topic => {
    const items = topic.querySelectorAll('[data-help-item]');
    let topicCount = 0;
    items.forEach(item => {
      const haystack = (item.querySelector('summary')?.textContent || '') + ' ' + (item.querySelector('p')?.textContent || '');
      const matches = !query || haystack.toLocaleLowerCase('ar').includes(query);
      item.hidden = !matches;
      if (matches) topicCount++;
    });
    topic.hidden = topicCount === 0;
    if (query && topicCount) topic.open = true;
    visibleCount += topicCount;
  });
  const empty = document.getElementById('kelmaHelpNoResults');
  if (empty) empty.hidden = visibleCount > 0;
}

/* ==========================================
   26. صفحة المطور
========================================== */

async function loadDeveloperFeedback() {
  if (!isDeveloperAdmin || !developerPanelToken || developerFeedbackLoading) return;
  developerFeedbackLoading = true;
  render();
  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const query = new URLSearchParams({ category: developerFeedbackCategory, status: developerFeedbackStatus });
    const response = await fetch(API_URL + '/api/developer/feedback?' + query.toString(), {
      method: 'GET', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerFeedback = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر تحميل صندوق الرسائل.');
    developerFeedback = { ok: true, items: Array.isArray(result.items) ? result.items : [] };
  } catch (error) {
    developerFeedback = { ok: false, error: error.message || 'تعذر الاتصال بالخادم.' };
  } finally {
    developerFeedbackLoading = false;
    render();
  }
}

async function updateDeveloperFeedbackStatus(id, status) {
  if (!isDeveloperAdmin || !developerPanelToken || developerFeedbackUpdating) return;
  developerFeedbackUpdating = id;
  render();
  try {
    const headers = await getApiAuthHeaders({
      'Content-Type': 'application/json',
      'X-Developer-Panel-Token': developerPanelToken
    });
    const response = await fetch(API_URL + '/api/developer/feedback/' + encodeURIComponent(id), {
      method: 'PATCH', headers, cache: 'no-store',
      body: JSON.stringify({ status })
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerFeedback = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر تحديث حالة الرسالة.');
    await loadDeveloperFeedback();
    showNotice('تم تحديث حالة الرسالة.');
  } catch (error) {
    showNotice(error.message || 'تعذر تحديث حالة الرسالة.');
  } finally {
    developerFeedbackUpdating = null;
    render();
  }
}

async function deleteDeveloperFeedback(id) {
  if (!isDeveloperAdmin || !developerPanelToken || developerFeedbackUpdating) return;
  const confirmed = await showKelmaDeleteConfirm({
    title: 'حذف الرسالة نهائياً؟',
    description: 'لن تظهر هذه الرسالة في صندوق الاقتراحات والبلاغات بعد حذفها، ولا يمكن استعادتها.',
    confirmText: 'حذف الرسالة'
  });
  if (!confirmed) return;

  developerFeedbackUpdating = id;
  render();
  try {
    const headers = await getApiAuthHeaders({
      'X-Developer-Panel-Token': developerPanelToken
    });
    const response = await fetch(API_URL + '/api/developer/feedback/' + encodeURIComponent(id), {
      method: 'DELETE', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerFeedback = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      return;
    }
    if (!response.ok) throw new Error(result.error || 'تعذر حذف الرسالة.');
    developerFeedback = {
      ok: true,
      items: (developerFeedback?.items || []).filter(item => item.id !== id)
    };
    await loadDeveloperFeedback();
    showNotice('تم حذف الرسالة نهائياً.');
  } catch (error) {
    showNotice(error.message || 'تعذر حذف الرسالة.');
  } finally {
    developerFeedbackUpdating = null;
    render();
  }
}

function renderDeveloperFeedbackBox() {
  const items = developerFeedback?.items || [];
  const resolvedCount = items.filter(item => item.status === 'resolved').length;
  const statusLabel = value => value === 'reviewing' ? 'قيد المراجعة' : value === 'resolved' ? 'تم الحل' : 'جديدة';
  return `
    <section class="settings-group developer-feedback-group" id="developer-feedback">
      <div class="settings-group-heading developer-feedback-heading">
        <div><strong>صندوق الاقتراحات والبلاغات</strong><small>إدارة ومتابعة رسائل المستخدمين الواردة إلى فريق كلمة AI.</small></div>
        <span class="developer-feedback-count">${developerFeedback?.ok ? items.length : '—'} رسالة</span>
      </div>
      <div class="settings-card developer-feedback-panel">
        <p class="developer-feedback-intro">تظهر هذه الرسائل لمسؤول التطبيق فقط من خلال لوحة المطوّر.</p>
        <div class="developer-feedback-stats">
          <div class="developer-feedback-stat">
            <span class="developer-feedback-stat-icon" aria-hidden="true">▤</span>
            <div><small>إجمالي الرسائل</small><strong>${developerFeedback?.ok ? items.length : '—'}</strong></div>
          </div>
          <div class="developer-feedback-stat is-resolved">
            <span class="developer-feedback-stat-icon" aria-hidden="true">✓</span>
            <div><small>تم الحل</small><strong>${developerFeedback?.ok ? resolvedCount : '—'}</strong></div>
          </div>
        </div>
        <div class="developer-feedback-filter-heading">تصفية الرسائل</div>
        <div class="developer-feedback-filters">
          <label><span>نوع الرسالة</span>
            <select class="settings-input" value="${escapeHtml(developerFeedbackCategory)}" onchange="developerFeedbackCategory=this.value;developerFeedback=null;loadDeveloperFeedback()">
              <option value="all" ${developerFeedbackCategory === 'all' ? 'selected' : ''}>كل الأنواع</option>
              <option value="suggestion" ${developerFeedbackCategory === 'suggestion' ? 'selected' : ''}>الاقتراحات</option>
              <option value="issue" ${developerFeedbackCategory === 'issue' ? 'selected' : ''}>البلاغات</option>
            </select>
          </label>
          <label><span>حالة الرسالة</span>
            <select class="settings-input" onchange="developerFeedbackStatus=this.value;developerFeedback=null;loadDeveloperFeedback()">
              <option value="all" ${developerFeedbackStatus === 'all' ? 'selected' : ''}>كل الحالات</option>
              <option value="new" ${developerFeedbackStatus === 'new' ? 'selected' : ''}>جديدة</option>
              <option value="reviewing" ${developerFeedbackStatus === 'reviewing' ? 'selected' : ''}>قيد المراجعة</option>
              <option value="resolved" ${developerFeedbackStatus === 'resolved' ? 'selected' : ''}>تم الحل</option>
            </select>
          </label>
          <button type="button" class="secondary-button developer-feedback-refresh" onclick="developerFeedback=null;loadDeveloperFeedback()" ${developerFeedbackLoading ? 'disabled' : ''}>
            <span aria-hidden="true">↻</span> تحديث القائمة
          </button>
        </div>
        ${developerFeedbackLoading ? '<p class="developer-feedback-loading">جارٍ تحميل الرسائل…</p>' : ''}
        ${developerFeedback?.ok ? (items.length ? '<div class="developer-feedback-list">' + items.map(item => `
          <article class="developer-feedback-item">
            <div class="developer-feedback-item-head">
              <span class="developer-feedback-type ${item.category === 'suggestion' ? 'is-suggestion' : 'is-issue'}">${item.category === 'suggestion' ? 'اقتراح' : 'الإبلاغ عن مشكلة'}</span>
              <time datetime="${escapeHtml(item.created_at || '')}">${escapeHtml(new Date(item.created_at).toLocaleString('ar-JO'))}</time>
            </div>
            <div class="developer-feedback-message">
              <span>محتوى الرسالة</span>
              <p>${escapeHtml(item.message)}</p>
            </div>
            <div class="developer-feedback-meta">
              <div><span>البريد الإلكتروني</span><strong>${item.contact_email ? escapeHtml(item.contact_email) : 'غير مرفق'}</strong></div>
              <div><span>الصفحة</span><strong>${item.page ? escapeHtml(item.page) : 'غير محددة'}</strong></div>
            </div>
            <div class="developer-feedback-item-actions">
              <span class="developer-feedback-status is-${escapeHtml(item.status)}">${statusLabel(item.status)}</span>
              <label><span>تحديث الحالة</span>
                <select class="settings-input" aria-label="تحديث حالة الرسالة" onchange="updateDeveloperFeedbackStatus('${escapeHtml(item.id)}',this.value)" ${developerFeedbackUpdating === item.id ? 'disabled' : ''}>
                  <option value="new" ${item.status === 'new' ? 'selected' : ''}>جديدة</option>
                  <option value="reviewing" ${item.status === 'reviewing' ? 'selected' : ''}>قيد المراجعة</option>
                  <option value="resolved" ${item.status === 'resolved' ? 'selected' : ''}>تم الحل</option>
                </select>
              </label>
              <button type="button" class="developer-feedback-delete" onclick="deleteDeveloperFeedback(decodeURIComponent('${safeInlineValue(item.id)}'))" ${developerFeedbackUpdating ? 'disabled' : ''} aria-label="حذف الرسالة">حذف الرسالة</button>
            </div>
          </article>`).join('') + '</div>' : '<div class="developer-feedback-empty">لا توجد رسائل تطابق عوامل التصفية الحالية.</div>') : (developerFeedback?.error ? '<p class="developer-feedback-error" role="alert">' + escapeHtml(developerFeedback.error) + '</p>' : '')}
      </div>
    </section>
  `;
}

function renderDeveloperUnlockPage() {
  return `
    <main class="standard-page developer-page is-immersive">
      <div class="page-heading developer-lock-heading">
        <button type="button" class="developer-page-back menu-toggle menu-toggle-back" onclick="returnFromDeveloperAccess()" aria-label="العودة إلى الصفحة السابقة" title="رجوع"><svg class="menu-toggle-back-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <div class="developer-lock-heading-copy developer-page-heading-copy"><h1>حماية لوحة المطوّر</h1><p>أدخل الرقم السري الخاص بك للمتابعة</p></div>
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
    loadDeveloperFeedback();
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

let developerActiveSection = 'overview';

function toggleCopilotRepairReview(button) {
  const card = button?.closest?.('.developer-copilot-repair');
  const panel = card?.querySelector?.('.developer-copilot-repair-review');
  if (!panel) return;
  const opening = panel.hidden;
  panel.hidden = !opening;
  button.setAttribute('aria-expanded', opening ? 'true' : 'false');
  const label = button.querySelector('span');
  if (label) label.textContent = opening ? '⌃' : '⌄';
}

function setDeveloperSection(section) {
  const sections = {
    overview: ['developer-command-overview', 'developer-copilot', 'developer-early-warning', 'developer-alerts', 'developer-patterns'],
    feedback: ['developer-feedback'],
    system: ['developer-system', 'developer-stability', 'developer-server'],
    ai: ['developer-search'],
    diagnostics: ['developer-errors', 'developer-performance', 'developer-time-machine', 'developer-history', 'developer-events'],
    limits: ['developer-limits']
  };
  const selected = Object.prototype.hasOwnProperty.call(sections, section) ? section : 'overview';
  developerActiveSection = selected;
  const root = document.querySelector('#view .developer-page');
  if (!root) return;
  Object.values(sections).flat().forEach(id => {
    const node = document.getElementById(id);
    if (node) node.hidden = !sections[selected].includes(id);
  });
  root.querySelectorAll('[data-developer-section]').forEach(button => {
    const active = button.dataset.developerSection === selected;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  root.dataset.activeSection = selected;
  const titles = { overview: 'نظرة عامة', feedback: 'الاقتراحات والبلاغات', system: 'النظام والخادم', ai: 'الذكاء الاصطناعي والبحث', diagnostics: 'التشخيص والسجلات', limits: 'حدود الاستخدام' };
  root.querySelectorAll('[data-developer-section-title]').forEach(node => node.textContent = titles[selected]);
}


document.addEventListener('click', event => {
  const link = event.target?.closest?.('.developer-overview-metric[href^="#developer-"]');
  if (!link) return;
  const targetId = link.getAttribute('href')?.slice(1);
  if (!targetId) return;
  const sectionByTarget = {
    'developer-system': 'system', 'developer-stability': 'system', 'developer-server': 'system',
    'developer-search': 'ai', 'developer-errors': 'diagnostics', 'developer-performance': 'diagnostics',
    'developer-history': 'diagnostics', 'developer-events': 'diagnostics',
    'developer-alerts': 'overview', 'developer-copilot': 'overview',
    'developer-early-warning': 'overview', 'developer-patterns': 'overview'
  };
  const section = sectionByTarget[targetId];
  const root = document.querySelector('#view .developer-page');
  const target = document.getElementById(targetId);
  if (!section || !root || !target) return;
  event.preventDefault();
  setDeveloperSection(section);
  requestAnimationFrame(() => {
    const currentTarget = document.getElementById(targetId);
    if (currentTarget) {
      const rootRect = root.getBoundingClientRect();
      const targetRect = currentTarget.getBoundingClientRect();
      root.scrollTo({ top: root.scrollTop + targetRect.top - rootRect.top - 18, behavior: 'smooth' });
    }
  });
});

function filterDeveloperTimeline(section) {
  if (!section?.matches?.('#developer-time-machine')) return;
  const query = String(section.querySelector('[data-dev-history-search]')?.value || '').trim().toLocaleLowerCase();
  const kind = section.querySelector('[data-dev-history-kind]')?.value || 'all';
  const from = section.querySelector('[data-dev-history-from]')?.value || '';
  const to = section.querySelector('[data-dev-history-to]')?.value || '';
  const rows = Array.from(section.querySelectorAll('[data-dev-history-row]'));
  let visible = 0;
  rows.forEach(row => {
    const day = String(row.dataset.devHistoryDay || '');
    const matches = (!query || String(row.dataset.devHistorySearch || '').toLocaleLowerCase().includes(query))
      && (kind === 'all' || row.dataset.devHistoryKind === kind)
      && (!from || day >= from) && (!to || day <= to);
    row.hidden = !matches;
    if (matches) visible++;
  });
  const count = section.querySelector('[data-dev-history-count]');
  const empty = section.querySelector('[data-dev-history-empty]');
  if (count) count.textContent = visible + ' سجل معروض من ' + rows.length;
  if (empty) empty.hidden = visible > 0;
}

function exportDeveloperTimeline() {
  const section = document.querySelector('#developer-time-machine');
  if (!section) return;
  const rows = Array.isArray(developerDiagnostics?.data?.history) ? developerDiagnostics.data.history : [];
  if (!rows.length) {
    showNotice('لا توجد سجلات محفوظة لتصديرها.');
    return;
  }
  const payload = {
    product: 'Kelma AI',
    report: 'Developer System Timeline',
    exportedAt: new Date().toISOString(),
    exportedCount: rows.length,
    note: 'يشمل هذا التقرير السجلات التشغيلية المعروضة من آخر 500 سجل كحد أقصى، ولا يتضمن محادثات المستخدمين أو كلمات المرور أو مفاتيح الخدمات.',
    records: rows.map(item => ({
      id: item.id,
      type: item.kind,
      level: item.level,
      category: item.category,
      message: item.message,
      metadata: item.metadata || {},
      occurredAt: item.occurred_at
    }))
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'kelma-ai-developer-history-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showNotice('تم تجهيز تقرير السجل الزمني بصيغة JSON.');
}

document.addEventListener('input', event => {
  if (event.target?.closest?.('#developer-time-machine')) filterDeveloperTimeline(event.target.closest('#developer-time-machine'));
});
document.addEventListener('change', event => {
  if (event.target?.closest?.('#developer-time-machine')) filterDeveloperTimeline(event.target.closest('#developer-time-machine'));
});

function renderDeveloperPage() {
  const data = developerDiagnostics?.data || {};
  const persistentHistory = Array.isArray(data.history) ? data.history : [];
  const timelineItems = (persistentHistory.length
    ? persistentHistory.map(item => {
        const metadata = item.metadata && typeof item.metadata === 'object' ? item.metadata : {};
        const kind = ['event', 'check', 'error'].includes(item.kind) ? item.kind : 'event';
        const detail = kind === 'check'
          ? String(item.message || '') + ' · ' + String(metadata.responseTimeMs ?? 0) + ' مللي ثانية'
          : kind === 'error'
            ? String(item.message || '') + ' · ' + String(metadata.endpoint || 'مسار غير محدد')
            : String(item.message || '') + (item.category === 'بدء التشغيل' ? ' · سبب التشغيل: ' + String(metadata.renderStartupCause || 'سبب التشغيل غير محدد') : '');
        return { kind, at: item.occurred_at, level: item.level, title: item.category || 'حدث النظام', detail };
      })
    : [
        ...(Array.isArray(data.events) ? data.events.map(item => ({ kind:'event', at:item.at, level:item.level, title:item.category || 'حدث النظام', detail:item.message || '' })) : []),
        ...(Array.isArray(data.checks) ? data.checks.map(item => ({ kind:'check', at:item.at, level:item.success ? 'info' : 'warning', title:item.type || 'فحص النظام', detail:(item.success ? 'اكتمل بنجاح' : 'لم يجتز الفحص') + ' · ' + String(item.responseTimeMs ?? 0) + ' مللي ثانية' })) : []),
        ...(Array.isArray(data.errors?.recent) ? data.errors.recent.map(item => ({ kind:'error', at:item.at, level:'error', title:item.category || 'خطأ في الخادم', detail:String(item.endpoint || 'مسار غير محدد') + ' · HTTP ' + String(item.status || 500) })) : [])
      ])
    .filter(item => Number.isFinite(Date.parse(item.at || '')))
    .sort((left, right) => Date.parse(right.at) - Date.parse(left.at)).slice(0, 40);
  const timelineMarkup = timelineItems.length ? timelineItems.map(item => {
    const level = ['info','warning','error'].includes(item.level) ? item.level : 'info';
    const isHealthTransition = item.title === 'تغيّر صحة النظام';
    const label = isHealthTransition ? 'تغيّر حالة' : item.kind === 'check' ? 'فحص' : item.kind === 'error' ? 'خطأ' : level === 'warning' ? 'تحذير' : level === 'error' ? 'خطأ' : 'حدث';
    const icon = isHealthTransition ? '↻' : item.kind === 'check' ? '✓' : item.kind === 'error' ? '!' : '◈';
    const searchable = [item.title, item.detail, label, item.at].join(' ');
    return '<article class="developer-timeline-item is-' + level + '" data-dev-history-row data-dev-history-kind="' + escapeHtml(item.kind) + '" data-dev-history-day="' + escapeHtml(String(item.at).slice(0, 10)) + '" data-dev-history-search="' + escapeHtml(searchable) + '"><span class="developer-timeline-marker" aria-hidden="true">' + icon + '</span><div class="developer-timeline-content"><div class="developer-timeline-top"><strong>' + escapeHtml(item.title) + '</strong><span class="developer-timeline-type">' + label + '</span></div><p>' + escapeHtml(item.detail) + '</p><time datetime="' + escapeHtml(item.at) + '">' + escapeHtml(new Date(item.at).toLocaleString('ar-JO')) + '</time></div></article>';
  }).join('') : '<p class="settings-note">لا توجد أحداث زمنية مسجلة حالياً. ستظهر هنا الفحوصات والأحداث والأخطاء بعد تسجيلها.</p>';
  const server = data.server || {};
  const frontendVersion = APP_VERSION;
  const backendVersion = String(server.version || '').trim();
  const versionComparisonAvailable = Boolean(backendVersion);
  const versionsMatch = versionComparisonAvailable && frontendVersion === backendVersion;
  const versionStatusLabel = !versionComparisonAvailable ? 'بانتظار فحص الخادم' : versionsMatch ? 'رقما الإصدار متطابقان' : 'الواجهة والخادم يستخدمان رقمَي إصدار مستقلين';
  const ai = data.ai || {};
  const limits = data.limits || {};
  const liveSearch = data.search || {};
  const durableSearchRuns = Array.isArray(data.searchHistory) ? data.searchHistory : [];
  const latestDurableSearch = durableSearchRuns
    .slice()
    .sort((a, b) => Date.parse(b.completed_at || b.started_at || '') - Date.parse(a.completed_at || a.started_at || ''))[0] || null;
  const durableSearchAt = latestDurableSearch?.completed_at || latestDurableSearch?.started_at || null;
  const liveSearchAt = liveSearch.recordedAt || liveSearch.completedAt || liveSearch.startedAt || null;
  const useDurableSearch = Boolean(latestDurableSearch &&
    (!liveSearchAt || (Number.isFinite(Date.parse(durableSearchAt || '')) &&
      Date.parse(durableSearchAt) >= Date.parse(liveSearchAt))));
  const search = useDurableSearch ? {
    ...liveSearch,
    status: latestDurableSearch.status || liveSearch.status || 'unknown',
    stage: latestDurableSearch.status === 'completed' ? 'completed' : latestDurableSearch.status === 'failed' ? 'failed' : (liveSearch.stage || ''),
    startedAt: latestDurableSearch.started_at || liveSearch.startedAt || null,
    completedAt: latestDurableSearch.completed_at || null,
    recordedAt: durableSearchAt,
    durationMs: latestDurableSearch.duration_ms ?? liveSearch.durationMs ?? null,
    received: Number.isFinite(Number(latestDurableSearch.received_count)) ? Number(latestDurableSearch.received_count) : null,
    matchedAndRanked: Number.isFinite(Number(latestDurableSearch.metrics?.matchedAndRanked ?? latestDurableSearch.candidate_count)) ? Number(latestDurableSearch.metrics?.matchedAndRanked ?? latestDurableSearch.candidate_count) : null,
    uniqueReturned: Number.isFinite(Number(latestDurableSearch.metrics?.uniqueReturned ?? latestDurableSearch.validated_count)) ? Number(latestDurableSearch.metrics?.uniqueReturned ?? latestDurableSearch.validated_count) : null,
    finalResultCount: Number.isFinite(Number(latestDurableSearch.final_result_count)) ? Number(latestDurableSearch.final_result_count) : null,
    candidateCount: Number.isFinite(Number(latestDurableSearch.candidate_count)) ? Number(latestDurableSearch.candidate_count) : null,
    validatedCount: Number.isFinite(Number(latestDurableSearch.validated_count)) ? Number(latestDurableSearch.validated_count) : null,
    searchQueryCount: Number.isFinite(Number(latestDurableSearch.search_query_count)) ? Number(latestDurableSearch.search_query_count) : null,
    searchQueryFailures: Number.isFinite(Number(latestDurableSearch.failed_query_count)) ? Number(latestDurableSearch.failed_query_count) : null,
    dateGateRejected: Number.isFinite(Number(latestDurableSearch.metrics?.dateGateRejected)) ? Number(latestDurableSearch.metrics.dateGateRejected) : null,
    failureType: latestDurableSearch.failure_type || null,
    searchLanes: Array.isArray(latestDurableSearch.metrics?.searchLanes) ? latestDurableSearch.metrics.searchLanes : (liveSearch.searchLanes || [])
  } : liveSearch;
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
  const formatSearchCount = value => typeof value === 'number' && Number.isFinite(value) ? String(value) : '—';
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

  // تحليل وصفي لمسارات آخر عملية بحث فقط؛ لا يغيّر ترتيب النتائج أو سلوك البحث.
  const analyzableSearchLanes = searchMetricsAvailable ? searchLanes.filter(item => item && typeof item === 'object') : [];
  const selectedSearchLanes = analyzableSearchLanes.filter(item => Number(item.selected || 0) > 0).sort((left, right) => Number(right.selected || 0) - Number(left.selected || 0));
  const validatedOnlySearchLanes = analyzableSearchLanes.filter(item => !item.failed && Number(item.validated || 0) > 0 && Number(item.selected || 0) === 0).sort((left, right) => Number(right.validated || 0) - Number(left.validated || 0));
  const timedSearchLanes = analyzableSearchLanes.filter(item => Number.isFinite(Number(item.duration_ms ?? item.durationMs)) && Number(item.duration_ms ?? item.durationMs) >= 0);
  const slowestSearchLane = timedSearchLanes.slice().sort((left, right) => Number(right.duration_ms ?? right.durationMs) - Number(left.duration_ms ?? left.durationMs))[0] || null;
  const searchRouteInsights = [];
  if (searchMetricsAvailable && search.status === 'completed' && analyzableSearchLanes.length) {
    if (selectedSearchLanes.length) {
      const bestLane = selectedSearchLanes[0];
      const bestLaneName = searchLaneLabels[String(bestLane.lane || 'general')] || String(bestLane.lane || 'بحث عام');
      searchRouteInsights.push({ level: 'good', title: 'المسار الأكثر مساهمة: ' + bestLaneName, evidence: 'ساهم بـ ' + formatSearchCount(bestLane.selected) + ' من النتائج النهائية المختارة في آخر عملية مسجلة.', action: 'احتفظ به ضمن المسارات الفعالة، وراقب ثبات مساهمته عبر عمليات بحث متعددة قبل أي قرار tuning.' });
    } else {
      searchRouteInsights.push({ level: 'info', title: 'لم تُسجّل مساهمة نهائية لأي مسار', evidence: 'اكتملت المسارات المسجلة، لكن لا يوجد مسار بقيمة مختارة أكبر من صفر.', action: 'راجع قواعد الاختيار والتحقق وموضوع البحث؛ لا تغيّر إعدادات المسارات اعتماداً على عملية واحدة.' });
    }
    if (validatedOnlySearchLanes.length) {
      const names = validatedOnlySearchLanes.slice(0, 3).map(item => searchLaneLabels[String(item.lane || 'general')] || String(item.lane || 'مسار غير محدد')).join('، ');
      searchRouteInsights.push({ level: 'medium', title: 'نتائج اجتازت التحقق ولم تدخل الاختيار النهائي', evidence: validatedOnlySearchLanes.length + ' مسارات لديها نتائج متحققة دون نتائج مختارة. أبرزها: ' + names + '.', action: 'قارن درجات الصلة والتكرار وحدود عدد المصادر النهائية؛ عدم الاختيار لا يعني أن المسار معطّل.' });
    }
    if (slowestSearchLane) {
      const slowLaneName = searchLaneLabels[String(slowestSearchLane.lane || 'general')] || String(slowestSearchLane.lane || 'مسار غير محدد');
      const slowLaneDuration = Number(slowestSearchLane.duration_ms ?? slowestSearchLane.durationMs);
      const slowLaneContribution = Number(slowestSearchLane.selected || 0);
      searchRouteInsights.push({
        level: slowLaneContribution > 0 ? 'info' : 'medium',
        title: 'أطول مسار تنفيذاً: ' + slowLaneName,
        evidence: 'استغرق ' + (slowLaneDuration / 1000).toFixed(1) + ' ثانية' + (slowLaneContribution > 0 ? ' وساهم بـ ' + slowLaneContribution + ' نتائج نهائية.' : ' ولم يساهم بنتائج نهائية في هذه العملية.'),
        action: 'هذه مدة الطلب كاملة للمسار وليست زمناً صافياً لمزود واحد؛ قارنها بنتائج عمليات متعددة قبل اعتبارها هدراً أو تعطيل المسار.'
      });
    }
    const failedLanes = analyzableSearchLanes.filter(item => item.failed === true);
    if (failedLanes.length) {
      searchRouteInsights.push({ level: 'medium', title: 'مسارات تعثرت أثناء التنفيذ', evidence: failedLanes.length + ' من المسارات المسجلة لم تكتمل بنجاح.', action: 'راجع سجلات الخادم وتفاصيل أخطاء مزودي البحث قبل تعديل إعدادات أي مسار.' });
    } else if (!validatedOnlySearchLanes.length) {
      searchRouteInsights.push({ level: 'good', title: 'لا توجد مسارات متعثرة أو نتائج متحققة مستبعدة', evidence: 'وفق سجل هذه العملية، لم تُسجّل حالات تعثر أو نتائج متحققة بلا اختيار.', action: 'استمر في جمع عينات من موضوعات مختلفة للتأكد من ثبات هذا النمط.' });
    }
  }
  const searchRouteAnalysisMarkup = !searchMetricsAvailable
    ? '<div class="developer-copilot-insight is-info"><span class="developer-copilot-dot" aria-hidden="true"></span><div><strong>بانتظار بيانات عملية بحث</strong><p>نفّذ بحثاً مباشراً ثم حدّث الفحص لإظهار تحليل المسارات.</p></div></div>'
    : search.status !== 'completed'
      ? '<div class="developer-copilot-insight is-info"><span class="developer-copilot-dot" aria-hidden="true"></span><div><strong>التحليل غير متاح لهذه الحالة</strong><p>يظهر تحليل الكفاءة بعد اكتمال عملية بحث تحتوي على مقاييس المسارات.</p></div></div>'
      : !analyzableSearchLanes.length
        ? '<div class="developer-copilot-insight is-info"><span class="developer-copilot-dot" aria-hidden="true"></span><div><strong>لا تتوفر تفاصيل المسارات</strong><p>سجل البحث الحالي لا يحتوي على بيانات كافية للمقارنة.</p></div></div>'
        : searchRouteInsights.map(item => '<article class="developer-copilot-insight is-' + item.level + '"><span class="developer-copilot-dot" aria-hidden="true"></span><div><strong>' + escapeHtml(item.title) + '</strong><p>' + escapeHtml(item.evidence) + '</p><small><b>التوصية:</b> ' + escapeHtml(item.action) + '</small></div></article>').join('');

  const developerSearchHistory = Array.isArray(data.searchHistory) ? data.searchHistory : [];
  const recentDeveloperSearchRuns = developerSearchHistory.slice(0, 10);
  const completedDeveloperSearchRuns = recentDeveloperSearchRuns.filter(item => item.status === "completed");
  const averageSearchDurationMs = completedDeveloperSearchRuns.length
    ? Math.round(completedDeveloperSearchRuns.reduce((sum, item) => sum + Number(item.duration_ms || 0), 0) / completedDeveloperSearchRuns.length) : null;
  const averageFinalSearchResults = completedDeveloperSearchRuns.length
    ? Math.round(completedDeveloperSearchRuns.reduce((sum, item) => sum + Number(item.final_result_count || 0), 0) / completedDeveloperSearchRuns.length * 10) / 10 : null;
  const historicalLaneTotals = {};
  completedDeveloperSearchRuns.forEach(run => {
    const lanes = Array.isArray(run.metrics?.searchLanes) ? run.metrics.searchLanes : [];
    lanes.forEach(lane => {
      const key = String(lane.lane || "general");
      historicalLaneTotals[key] = (historicalLaneTotals[key] || 0) + Number(lane.selected || 0);
    });
  });
  const bestHistoricalLane = Object.entries(historicalLaneTotals).sort((a, b) => b[1] - a[1])[0] || null;
  const evolutionRuns = completedDeveloperSearchRuns.filter(run => Number.isFinite(Number(run.duration_ms)) && Number(run.duration_ms) > 0 && Number.isFinite(Number(run.final_result_count)));
  const evolutionHalf = Math.floor(evolutionRuns.length / 2);
  const newerEvolutionRuns = evolutionRuns.slice(0, evolutionHalf);
  const olderEvolutionRuns = evolutionRuns.slice(evolutionHalf);
  const evolutionAverage = (runs, field) => runs.length ? runs.reduce((sum, run) => sum + Number(run[field] || 0), 0) / runs.length : null;
  const newerDurationAvg = evolutionAverage(newerEvolutionRuns, 'duration_ms');
  const olderDurationAvg = evolutionAverage(olderEvolutionRuns, 'duration_ms');
  const newerResultsAvg = evolutionAverage(newerEvolutionRuns, 'final_result_count');
  const olderResultsAvg = evolutionAverage(olderEvolutionRuns, 'final_result_count');
  const durationChangePct = olderDurationAvg > 0 ? Math.round((newerDurationAvg - olderDurationAvg) / olderDurationAvg * 100) : null;
  const resultsChangePct = olderResultsAvg > 0 ? Math.round((newerResultsAvg - olderResultsAvg) / olderResultsAvg * 100) : null;
  const evolutionLaneLeader = runs => {
    const totals = {};
    runs.forEach(run => (Array.isArray(run.metrics?.searchLanes) ? run.metrics.searchLanes : []).forEach(lane => {
      const key = String(lane.lane || 'general');
      totals[key] = (totals[key] || 0) + Number(lane.selected || 0);
    }));
    return Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  };
  const olderEvolutionLane = evolutionLaneLeader(olderEvolutionRuns);
  const newerEvolutionLane = evolutionLaneLeader(newerEvolutionRuns);
  const evolutionAlerts = [];
  if (durationChangePct !== null && durationChangePct >= 15) evolutionAlerts.push('ارتفع متوسط زمن التنفيذ بنحو ' + durationChangePct + '% مقارنة بالفترة الأقدم.');
  if (resultsChangePct !== null && resultsChangePct <= -20) evolutionAlerts.push('انخفض متوسط النتائج النهائية بنحو ' + Math.abs(resultsChangePct) + '%.');
  const evolutionTrendLabel = value => value === null ? 'غير كافٍ' : value <= -10 ? 'تحسّن' : value >= 10 ? 'تراجع' : 'مستقر';
  const searchEvolutionMarkup = evolutionRuns.length < 4
    ? '<section class="developer-search-evolution"><div class="developer-search-evolution-heading"><strong>تحليل تطوّر جودة البحث</strong><span>قيد جمع البيانات</span></div><p>نحتاج إلى 4 عمليات بحث مكتملة على الأقل لبدء مقارنة عادلة بين الفترتين. المتاح حالياً: ' + evolutionRuns.length + '.</p></section>'
    : '<section class="developer-search-evolution"><div class="developer-search-evolution-heading"><strong>تحليل تطوّر جودة البحث</strong><span>مقارنة أحدث ' + evolutionRuns.length + ' عمليات</span></div><div class="developer-search-evolution-grid"><article><small>زمن التنفيذ</small><b>' + (newerDurationAvg / 1000).toFixed(1) + ' ث</b><span class="' + (durationChangePct >= 10 ? 'is-worse' : durationChangePct <= -10 ? 'is-better' : '') + '">' + evolutionTrendLabel(durationChangePct) + (durationChangePct === null ? '' : ' · ' + (durationChangePct > 0 ? '+' : '') + durationChangePct + '%') + '</span></article><article><small>النتائج النهائية</small><b>' + newerResultsAvg.toFixed(1) + '</b><span class="' + (resultsChangePct <= -15 ? 'is-worse' : resultsChangePct >= 15 ? 'is-better' : '') + '">' + evolutionTrendLabel(resultsChangePct) + (resultsChangePct === null ? '' : ' · ' + (resultsChangePct > 0 ? '+' : '') + resultsChangePct + '%') + '</span></article></div><p class="developer-search-evolution-lane">المسار الأكثر مساهمة: <b>' + escapeHtml(searchLaneLabels[newerEvolutionLane] || newerEvolutionLane || 'غير محدد') + '</b>' + (olderEvolutionLane && newerEvolutionLane && olderEvolutionLane !== newerEvolutionLane ? ' · تغيّر عن الفترة الأقدم من ' + escapeHtml(searchLaneLabels[olderEvolutionLane] || olderEvolutionLane) : '') + '</p>' + (evolutionAlerts.length ? '<div class="developer-search-evolution-alert"><b>مؤشرات تستحق المراجعة</b><ul>' + evolutionAlerts.map(item => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul></div>' : '<p class="developer-search-evolution-ok">لم يظهر تراجع واضح وفق حدود المقارنة الحالية.</p>') + '<small class="developer-search-evolution-note">المقارنة بين نصف أحدث ونصف أقدم من العمليات المكتملة المتاحة؛ المؤشرات وصفية ولا تثبت سبب التغيّر.</small></section>';
  const historicalLaneStats = {};
  completedDeveloperSearchRuns.forEach(run => {
    const lanes = Array.isArray(run.metrics?.searchLanes) ? run.metrics.searchLanes : [];
    const perRunLaneStats = {};
    lanes.forEach(lane => {
      const key = String(lane.lane || 'general');
      const stat = perRunLaneStats[key] || (perRunLaneStats[key] = { durationTotal: 0, timedEntries: 0, selected: 0, validated: 0 });
      stat.selected += Number(lane.selected || 0);
      stat.validated += Number(lane.validated || 0);
      const laneDuration = Number(lane.duration_ms ?? lane.durationMs);
      if (Number.isFinite(laneDuration) && laneDuration >= 0) {
        stat.durationTotal += laneDuration;
        stat.timedEntries += 1;
      }
    });
    Object.entries(perRunLaneStats).forEach(([key, runStat]) => {
      const total = historicalLaneStats[key] || (historicalLaneStats[key] = { runs: 0, timedRuns: 0, durationTotal: 0, selectedTotal: 0, validatedTotal: 0 });
      total.runs += 1;
      total.selectedTotal += runStat.selected;
      total.validatedTotal += runStat.validated;
      if (runStat.timedEntries) {
        total.timedRuns += 1;
        total.durationTotal += runStat.durationTotal;
      }
    });
  });
  const reliableLaneStats = Object.values(historicalLaneStats).filter(stat => stat.runs >= 3 && stat.timedRuns > 0);
  const laneDurations = reliableLaneStats.map(stat => stat.durationTotal / stat.timedRuns).sort((a, b) => a - b);
  const medianLaneDuration = laneDurations.length
    ? laneDurations.length % 2
      ? laneDurations[Math.floor(laneDurations.length / 2)]
      : (laneDurations[laneDurations.length / 2 - 1] + laneDurations[laneDurations.length / 2]) / 2
    : null;
  const historicalLaneReviewItems = [];
  const historicalLaneRows = Object.entries(historicalLaneStats)
    .sort((a, b) => b[1].selectedTotal - a[1].selectedTotal || b[1].runs - a[1].runs)
    .map(([key, stat]) => {
      const label = searchLaneLabels[key] || key;
      const averageDurationMs = stat.timedRuns ? stat.durationTotal / stat.timedRuns : null;
      const averageDuration = averageDurationMs !== null ? (averageDurationMs / 1000).toFixed(1) + ' ث' : 'غير متاحة';
      const averageSelected = stat.runs ? stat.selectedTotal / stat.runs : 0;
      const selectionRate = stat.validatedTotal > 0 ? (stat.selectedTotal / stat.validatedTotal) * 100 : null;
      const selectionRateLabel = selectionRate === null ? 'لا توجد نتائج متحققة' : selectionRate.toFixed(1) + '%';
      const sampleLabel = stat.runs < 3 ? 'عينة محدودة؛ نحتاج 3 عمليات أو أكثر للمقارنة بثقة' : stat.runs + ' عمليات';
      let assessment = stat.runs < 3 ? 'عينة محدودة' : 'ضمن النطاق المرصود';
      const slowLane = stat.runs >= 3 && averageDurationMs !== null && medianLaneDuration !== null &&
        averageDurationMs >= medianLaneDuration * 1.2;
      const lowConversion = stat.runs >= 3 && stat.validatedTotal >= 5 && selectionRate !== null && selectionRate <= 10;
      if (slowLane && lowConversion) {
        assessment = 'مرشح للمراجعة';
        historicalLaneReviewItems.push(label + ': زمنه أعلى من وسيط المسارات، ونسبة اختيار النتائج المتحققة منخفضة (' + selectionRateLabel + ').');
      } else if (slowLane) {
        assessment = 'أبطأ من الوسيط';
        historicalLaneReviewItems.push(label + ': زمنه أعلى من وسيط المسارات؛ راقب عينة إضافية قبل أي قرار.');
      } else if (lowConversion) {
        assessment = 'تحويل منخفض';
        historicalLaneReviewItems.push(label + ': اجتاز التحقق عدد من نتائجه، لكن نسبة ما اختير منها منخفضة (' + selectionRateLabel + ')؛ راجع اختلاف الموضوع ودرجات الصلة.');
      } else if (stat.runs >= 3 && stat.validatedTotal === 0) {
        assessment = 'لا نتائج اجتازت التحقق';
      }
      return '<article class="developer-search-run-row"><div class="developer-search-run-main"><strong>' + escapeHtml(label) + '</strong><small>' + sampleLabel + ' · متوسط المدة: ' + averageDuration + ' · متوسط النتائج المختارة لكل عملية: ' + averageSelected.toFixed(2) + ' · نسبة اختيار المتحقق: ' + selectionRateLabel + '</small></div><span>' + stat.selectedTotal + ' نتائج مختارة</span><span>' + stat.validatedTotal + ' متحققة</span><span>' + stat.runs + ' ظهور</span><span>' + assessment + '</span></article>';
    }).join('');
  const historicalLaneReviewMarkup = historicalLaneReviewItems.length
    ? '<div class="developer-copilot-insight is-info"><span class="developer-copilot-dot" aria-hidden="true"></span><div><strong>مسارات تستحق المراقبة</strong><p>' + historicalLaneReviewItems.map(item => escapeHtml(item)).join('<br>') + '</p><small>هذه إشارات للمراجعة فقط؛ لا يتم تعطيل المسارات أو تغيير أوزانها تلقائياً.</small></div></div>'
    : '<p class="developer-search-evolution-ok">لا توجد حالياً مسارات تستوفي شروط المراجعة الإحصائية، أو أن العينة غير كافية.</p>';
  const historicalLaneComparisonMarkup = completedDeveloperSearchRuns.length < 2
    ? '<section class="developer-search-evolution"><div class="developer-search-evolution-heading"><strong>مقارنة كفاءة المسارات عبر آخر 10 عمليات</strong><span>قيد جمع البيانات</span></div><p>نحتاج إلى عمليتي بحث مكتملتين على الأقل لبدء مقارنة المسارات. المتاح حالياً: ' + completedDeveloperSearchRuns.length + '.</p></section>'
    : '<section class="developer-search-evolution"><div class="developer-search-evolution-heading"><strong>مقارنة كفاءة المسارات عبر آخر 10 عمليات</strong><span>' + completedDeveloperSearchRuns.length + ' عمليات مكتملة</span></div><p>لكل مسار: متوسط مدة التنفيذ، متوسط النتائج المختارة لكل عملية، ونسبة اختيار النتائج المتحققة. لا تُعدّ العينة كافية للحكم على مسار إلا بعد 3 عمليات على الأقل.</p>' + (historicalLaneRows ? '<div class="developer-search-run-list">' + historicalLaneRows + '</div>' : '<p>لا تتوفر تفاصيل مسارات محفوظة في هذه العمليات.</p>') + historicalLaneReviewMarkup + '<small class="developer-search-evolution-note">وسيط المدة ونسبة التحويل مؤشرات وصفية للمسارات ذات 3 عمليات على الأقل؛ تتطلب نسبة التحويل 5 نتائج متحققة على الأقل. اختلاف موضوع البحث قد يغيّر المساهمة، ولا تعني النسبة المنخفضة أن المسار غير مفيد.</small></section>';
  const searchHistoryMarkup = data.searchHistoryAvailable !== true
    ? '<div class="developer-copilot-insight is-info"><span class="developer-copilot-dot" aria-hidden="true"></span><div><strong>السجل الدائم غير متاح حالياً</strong><p>تحقق من اتصال قاعدة البيانات وصلاحيات سجل عمليات البحث.</p></div></div>'
    : !recentDeveloperSearchRuns.length
      ? '<div class="developer-copilot-insight is-info"><span class="developer-copilot-dot" aria-hidden="true"></span><div><strong>لم تُحفظ عمليات بحث بعد</strong><p>ستُسجّل العمليات الجديدة تلقائياً. لا يمكن استرجاع العمليات السابقة التي كانت محفوظة في ذاكرة الخادم فقط.</p></div></div>'
      : '<div class="developer-error-categories">' +
        '<div><span>عمليات محفوظة</span><strong>' + formatSearchCount(developerSearchHistory.length) + '</strong></div>' +
        '<div><span>متوسط المدة (آخر ' + completedDeveloperSearchRuns.length + ' مكتملة)</span><strong>' + (averageSearchDurationMs === null ? '—' : (averageSearchDurationMs / 1000).toFixed(1) + ' ث') + '</strong></div>' +
        '<div><span>متوسط النتائج النهائية</span><strong>' + (averageFinalSearchResults === null ? '—' : averageFinalSearchResults) + '</strong></div>' +
        '<div><span>المسار الأكثر مساهمة</span><strong>' + (bestHistoricalLane ? escapeHtml(searchLaneLabels[bestHistoricalLane[0]] || bestHistoricalLane[0]) : '—') + '</strong></div>' +
        '</div>' +
        searchEvolutionMarkup +
        historicalLaneComparisonMarkup +
        '<div class="developer-search-run-list">' + recentDeveloperSearchRuns.map(run => {
          const runDate = run.completed_at ? new Date(run.completed_at) : null;
          const dateLabel = runDate && Number.isFinite(runDate.getTime()) ? runDate.toLocaleString('ar-JO') : 'وقت غير محدد';
          const statusLabel = run.status === 'completed' ? 'مكتمل' : 'فشل';
          const statusClass = run.status === 'completed' ? 'is-success' : 'is-warning';
          const runLanes = Array.isArray(run.metrics?.searchLanes) ? run.metrics.searchLanes : [];
          const runTopLane = runLanes.slice().sort((a, b) => Number(b.selected || 0) - Number(a.selected || 0))[0];
          const runTopLaneLabel = runTopLane && Number(runTopLane.selected || 0) > 0
            ? (searchLaneLabels[String(runTopLane.lane || 'general')] || String(runTopLane.lane || 'مسار غير محدد')) : 'لا توجد مساهمة نهائية';
          return '<article class="developer-search-run-row"><div class="developer-search-run-main"><strong>' + escapeHtml(dateLabel) + '</strong><small>' + escapeHtml(runTopLaneLabel) + '</small></div><span class="developer-search-run-status ' + statusClass + '">' + statusLabel + '</span><span>' + (run.duration_ms == null ? '—' : (Number(run.duration_ms) / 1000).toFixed(1) + ' ث') + '</span><span>' + formatSearchCount(run.final_result_count) + ' نتائج</span></article>';
        }).join('') + '</div>';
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
  const persistedChecks = persistentHistory
    .filter(item => item.kind === 'check' && item.metadata && Number.isFinite(Number(item.metadata.responseTimeMs)))
    .map(item => ({ type: item.category, success: item.metadata.success === true, responseTimeMs: Number(item.metadata.responseTimeMs), at: item.occurred_at }));
  const displayChecks = persistedChecks.length ? persistedChecks.slice(0, 30) : (Array.isArray(data.checks) ? data.checks.slice(0, 10) : []);
  const performanceChecks = (persistedChecks.length ? persistedChecks : (Array.isArray(data.checks) ? data.checks : []))
    .filter(item => Number.isFinite(Number(item.responseTimeMs)));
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
  const uptimeText = uptime < 1 ? 'أقل من ثانية' : uptime < 60 ? uptime + ' ثانية' : uptime < 3600 ? Math.floor(uptime / 60) + ' دقيقة، ' + (uptime % 60) + ' ثانية' : Math.floor(uptime / 86400) + ' يوم، ' + Math.floor((uptime % 86400) / 3600) + ' ساعة، ' + Math.floor((uptime % 3600) / 60) + ' دقيقة';
  const statusPill = (ok, yes, no) => '<span class="settings-version">' + (ok ? yes : no) + '</span>';
  const overviewReady = Boolean(developerDiagnostics?.ok && data.server && data.supabase && data.ai);
  // Unified service health: prefer the latest in-memory result, then recover the latest persisted AI test after refresh/reload.
  const persistedAiTest = (Array.isArray(data.history) ? data.history : [])
    .filter(item => item?.kind === 'check' && item?.category === 'اختبار الذكاء الاصطناعي' &&
      typeof item?.metadata?.success === 'boolean')
    .sort((a, b) => Date.parse(b.occurred_at || '') - Date.parse(a.occurred_at || ''))[0] || null;
  const effectiveAiTest = developerAiTestResult || (persistedAiTest ? {
    success: persistedAiTest.metadata.success,
    testedAt: persistedAiTest.occurred_at,
    responseTimeMs: persistedAiTest.metadata.responseTimeMs,
    error: persistedAiTest.metadata.success ? null : 'فشل آخر اختبار استجابة مسجل؛ أعد الاختبار للتحقق من المزود.'
  } : null);
  const aiResponseState = effectiveAiTest
    ? (effectiveAiTest.success ? 'good' : 'warning')
    : 'unknown';
  const formatHealthAge = timestamp => {
    if (!timestamp) return 'لم يُختبر بعد';
    const time = Date.parse(timestamp);
    if (!Number.isFinite(time)) return 'وقت التحقق غير متاح';
    const elapsed = Math.max(0, Date.now() - time);
    const minutes = Math.floor(elapsed / 60000);
    if (minutes < 1) return 'قبل أقل من دقيقة';
    if (minutes < 60) return 'قبل ' + minutes + ' دقيقة';
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return 'قبل ' + hours + ' ساعة';
    const days = Math.floor(hours / 24);
    return 'قبل ' + days + ' يوم';
  };
  const serviceHealthItems = [
    { key:'server', title:'خادم التطبيق', state:server.status === 'running' ? 'good' : server.status ? 'warning' : 'unknown',
      status:server.status === 'running' ? 'يعمل ويستجيب' : server.status ? 'غير متاح' : 'لم يُختبر',
      reason:server.status === 'running' ? 'استجاب فحص التشخيص للخادم بنجاح.' : 'لا تتوفر استجابة مؤكدة من الخادم في آخر فحص.', at:checked, age:formatHealthAge(data.checkedAt) },
    { key:'auth', title:'المصادقة', state:data.supabase?.authStatus === 'connected' ? 'good' : data.supabase?.authStatus === 'unavailable' ? 'warning' : 'unknown',
      status:data.supabase?.authStatus === 'connected' ? 'متصلة' : data.supabase?.authStatus === 'unavailable' ? 'تعذر الاتصال' : 'لم تُختبر',
      reason:data.supabase?.authStatus === 'connected' ? 'نجح طلب التحقق من خدمة المصادقة.' : 'لم ينجح التحقق من اتصال خدمة المصادقة.', at:checked, age:formatHealthAge(data.checkedAt) },
    { key:'ai', title:'مزود الذكاء الاصطناعي', state:aiResponseState,
      status:aiResponseState === 'good' ? 'استجابة ناجحة' : aiResponseState === 'warning' ? 'فشل اختبار الاستجابة' : ai.status === 'configured' ? 'مهيأ · يحتاج اختباراً' : ai.status === 'not_configured' ? 'غير مهيأ' : 'غير مختبر',
      reason:aiResponseState === 'good' ? 'نجح آخر اختبار فعلي للحصول على رد من المزود.' : aiResponseState === 'warning' ? (effectiveAiTest.error || 'لم يُرجع المزود استجابة صالحة في آخر اختبار.') : ai.status === 'configured' ? 'وجود إعداد المزود لا يثبت قدرته على الرد؛ شغّل اختبار الاستجابة.' : 'لا تتوفر بيانات كافية لتأكيد جاهزية المزود.',
      at:effectiveAiTest?.testedAt ? new Date(effectiveAiTest.testedAt).toLocaleString('ar-JO') : 'لم يُختبر بعد', age:formatHealthAge(effectiveAiTest?.testedAt) },
    { key:'search', title:'البحث المباشر', state:search.status === 'completed' ? 'good' : search.status === 'failed' ? 'warning' : 'unknown',
      status:search.status === 'completed' ? 'آخر عملية مكتملة' : search.status === 'failed' ? 'آخر عملية فاشلة' : 'لا توجد عملية حديثة',
      reason:search.status === 'completed' ? 'اكتملت آخر عملية بحث مسجلة.' : search.status === 'failed' ? (searchFailureLabel || 'فشلت آخر عملية بحث مسجلة؛ راجع تفاصيل مراقبة البحث.') : 'لا توجد نتيجة بحث مكتملة حديثاً للحكم على الخدمة.',
      at:search.recordedAt ? new Date(search.recordedAt).toLocaleString('ar-JO') : 'لا يوجد وقت مسجل', age:formatHealthAge(search.recordedAt) }
  ];
  // Freshness is informational and does not change the underlying service health state.
  const healthNow = Date.now();
  serviceHealthItems.forEach(item => {
    const stamp = item.key === 'server' || item.key === 'auth' ? data.checkedAt
      : item.key === 'ai' ? effectiveAiTest?.testedAt : search.recordedAt;
    const parsed = stamp ? Date.parse(stamp) : NaN;
    item.freshnessState = !Number.isFinite(parsed) ? 'unknown' : healthNow - parsed <= 5 * 60 * 1000 ? 'fresh' : 'stale';
    item.freshnessLabel = item.freshnessState === 'fresh' ? 'حديث' : item.freshnessState === 'stale' ? 'يحتاج تحديثاً' : 'غير مختبر';
  });
  const serviceHealthCounts = {
    good:serviceHealthItems.filter(item => item.state === 'good').length,
    warning:serviceHealthItems.filter(item => item.state === 'warning').length,
    unknown:serviceHealthItems.filter(item => item.state === 'unknown').length
  };
  const serviceFreshnessCounts = {
    fresh:serviceHealthItems.filter(item => item.freshnessState === 'fresh').length,
    stale:serviceHealthItems.filter(item => item.freshnessState === 'stale').length,
    unknown:serviceHealthItems.filter(item => item.freshnessState === 'unknown').length
  };
  const serviceHealthState = serviceHealthCounts.warning ? 'warning' : serviceHealthCounts.unknown ? 'unknown' : serviceFreshnessCounts.stale ? 'warning' : 'good';
  const serviceHealthTitle = serviceHealthCounts.warning ? 'توجد خدمة تحتاج إلى مراجعة'
    : serviceFreshnessCounts.stale ? 'بعض الفحوصات قديمة وتحتاج إلى تحديث'
    : serviceHealthCounts.unknown || serviceFreshnessCounts.unknown ? 'توجد خدمات لم يكتمل اختبارها'
    : 'جميع الخدمات المختبرة سليمة وفحوصاتها حديثة';
  const overviewWarningCount = serviceHealthItems.filter(item => item.state === 'warning').length;
  const overviewUnknownCount = serviceHealthItems.filter(item => item.state === 'unknown').length;
  const overviewStaleCount = serviceHealthItems.filter(item => item.freshnessState === 'stale').length;
  const overviewHealthy = overviewReady && serviceHealthItems.length === 4 &&
    serviceHealthItems.every(item => item.state === 'good' && item.freshnessState === 'fresh');
  const overviewState = !overviewReady || overviewUnknownCount > 0 && overviewWarningCount === 0
    ? 'unknown'
    : overviewWarningCount > 0 || overviewStaleCount > 0 ? 'warning' : overviewHealthy ? 'good' : 'unknown';
  const overviewLabel = !overviewReady ? 'بانتظار بيانات التشخيص'
    : overviewWarningCount > 0 ? 'توجد خدمة تحتاج إلى مراجعة'
    : overviewUnknownCount > 0 ? 'توجد خدمات لم تُختبر بعد'
    : overviewStaleCount > 0 ? 'الفحوصات متاحة لكنها تحتاج إلى تحديث'
    : overviewHealthy ? 'جميع الخدمات الأربع سليمة وفحوصاتها حديثة'
    : 'بانتظار اكتمال التحقق من الخدمات';
  const recentErrorCount = Array.isArray(data.errors?.recent) ? data.errors.recent.length : 0;
  const totalChecksCount = persistedChecks.length || (Array.isArray(data.checks) ? data.checks.length : 0);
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
  // Early-warning indicators are directional, not predictions.
  const earlyWarningSignals = [];
  if (developerDiagnostics?.ok) {
    if (performanceTrendPercent !== null && performanceTrendPercent >= 10 && performanceTrendPercent < 25) earlyWarningSignals.push({ title: 'ارتفاع تدريجي في زمن الاستجابة', detail: 'متوسط آخر الفحوصات أعلى بنسبة ' + performanceTrendPercent + '% من المجموعة السابقة، لكنه لم يصل إلى عتبة التنبيه المرتفع.', action: 'قارن الفحوصات القادمة وتحقق مما إذا كان الارتفاع مستمراً.' });
    if (heapPercent !== null && heapPercent >= 55 && heapPercent < 65) earlyWarningSignals.push({ title: 'اقتراب استهلاك الذاكرة من عتبة المتابعة', detail: 'استخدام الذاكرة عند ' + heapPercent + '% من الحد التقريبي.', action: 'راقب القياس في الفحوصات التالية قبل اتخاذ أي إجراء.' });
    if (performanceSuccessRate !== null && performanceSuccessRate >= 80 && performanceSuccessRate < 100) earlyWarningSignals.push({ title: 'ظهور إخفاقات محدودة في الفحوصات', detail: 'نسبة النجاح الحالية ' + performanceSuccessRate + '%؛ لم تصل بعد إلى مستوى التنبيه الحرج.', action: 'راجع الفحوصات غير الناجحة وتابع النسبة بعد التحديث القادم.' });
    if (search.status === 'failed' && search.recordedAt) earlyWarningSignals.push({ title: 'آخر عملية بحث لم تكتمل', detail: searchFailureLabel || 'سجل البحث يحدد آخر عملية على أنها فاشلة.', action: 'تحقق من تفاصيل المرحلة ومسارات البحث قبل تغيير الإعدادات.' });
  }
  const latestStartupForCorrelation = persistentHistory
    .filter(item => item?.category === 'بدء التشغيل' && item?.occurred_at)
    .map(item => ({ item, at: Date.parse(item.occurred_at) }))
    .filter(entry => Number.isFinite(entry.at))
    .sort((left, right) => right.at - left.at)[0] || null;
  const diagnosticsSnapshotAt = Date.parse(data.checkedAt || '');
  const startupCorrelation = latestStartupForCorrelation && Number.isFinite(diagnosticsSnapshotAt)
    && diagnosticsSnapshotAt >= latestStartupForCorrelation.at
    && diagnosticsSnapshotAt - latestStartupForCorrelation.at <= 60 * 60 * 1000
    ? {
        cause: String(latestStartupForCorrelation.item.metadata?.renderStartupCause || 'سبب التشغيل غير محدد'),
        minutes: Math.max(0, Math.round((diagnosticsSnapshotAt - latestStartupForCorrelation.at) / 60000))
      }
    : null;
  const earlyWarningMarkup = (!developerDiagnostics?.ok
    ? '<div class="developer-early-empty"><strong>بانتظار بيانات التشخيص</strong><p>حدّث الفحص لتقييم المؤشرات المبكرة.</p></div>'
    : earlyWarningSignals.length
      ? earlyWarningSignals.map(item => '<article class="developer-early-item"><span aria-hidden="true">↗</span><div><strong>' + escapeHtml(item.title) + '</strong><p>' + escapeHtml(item.detail) + '</p><small><b>المتابعة المقترحة:</b> ' + escapeHtml(item.action) + '</small></div></article>').join('')
      : '<div class="developer-early-empty is-clear"><strong>لا توجد إشارات مبكرة حالياً</strong><p>لم تظهر المؤشرات المتاحة اتجاهاً يستدعي تنبيهاً استباقياً.</p></div>')
    + (startupCorrelation ? '<div class="developer-early-correlation"><strong>حدث تشغيل قريب زمنياً</strong><p>آخر فحص تشخيصي جاء بعد ' + startupCorrelation.minutes + ' دقيقة من حدث تشغيل، وكان سببه المسجل: ' + escapeHtml(startupCorrelation.cause) + '.</p><small>هذا تزامن زمني للمراجعة فقط، ولا يثبت أن حدث التشغيل تسبب في المؤشر.</small></div>' : '');
  if (developerDiagnostics?.ok) syncDeveloperEarlyWarningHistory(earlyWarningSignals, data.checkedAt);
  const earlyStats = developerEarlyWarningHistoryStats || {};
  const earlyTotal = Math.max(0, Number(earlyStats.totalCount) || 0);
  const earlyActive = Math.max(0, Number(earlyStats.activeCount) || 0);
  const earlyDisappeared = Math.max(0, Number(earlyStats.disappearedCount) || 0);
  const earlyReappeared = Math.max(0, Number(earlyStats.reappearedCount) || 0);
  const earlyReturnRate = earlyTotal ? Math.round(earlyReappeared / earlyTotal * 100) : 0;
  const earlyStatsMarkup = '<div class="developer-early-stats-grid">' +
    '<article><span>إجمالي الإشارات</span><strong>' + earlyTotal.toLocaleString('ar-JO') + '</strong><small>سجلات فريدة محفوظة</small></article>' +
    '<article class="is-active"><span>الإشارات النشطة</span><strong>' + earlyActive.toLocaleString('ar-JO') + '</strong><small>مرصودة في آخر فحص</small></article>' +
    '<article class="is-disappeared"><span>الإشارات المختفية</span><strong>' + earlyDisappeared.toLocaleString('ar-JO') + '</strong><small>لم تظهر في آخر فحص</small></article>' +
    '<article class="is-returned"><span>نسبة عودة الإشارات</span><strong>' + earlyReturnRate.toLocaleString('ar-JO') + '٪</strong><small>' + earlyReappeared.toLocaleString('ar-JO') + ' إشارة عادت بعد اختفائها</small></article>' +
    '</div>';
  const earlyWarningHistoryMarkup = '<div class="developer-early-history"><div class="developer-early-history-heading"><strong>السجل التاريخي للإشارات</strong><small>' + (developerEarlyWarningHistoryLoaded ? earlyTotal.toLocaleString('ar-JO') + ' سجل' : 'بانتظار تحميل السجل') + '</small></div>' +
    '<div class="developer-early-test-panel"><div class="developer-early-test-copy"><strong>اختبار دورة الإشارة</strong><span>اختبار معزول لا يغيّر السجل الحقيقي</span></div><button type="button" class="primary-button developer-early-test-button" onclick="runDeveloperEarlyWarningLifecycleTest()" aria-live="polite">▶ بدء الاختبار</button></div>' +
    '<div class="developer-early-test-result" data-early-warning-test-result hidden></div>' +
    (developerEarlyWarningHistoryLoaded ? earlyStatsMarkup : '') +
    (!developerEarlyWarningHistoryLoaded
      ? '<p class="developer-early-history-empty">سيظهر هنا تاريخ الإشارات بعد مزامنة الفحص.</p>'
      : developerEarlyWarningHistory.length
        ? '<div class="developer-early-history-list">' + developerEarlyWarningHistory.map(item => {
            const firstSeen = item.first_seen ? new Date(item.first_seen).toLocaleString('ar-JO') : 'غير متاح';
            const lastSeen = item.last_seen ? new Date(item.last_seen).toLocaleString('ar-JO') : 'غير متاح';
            const disappearedAt = item.disappeared_at ? new Date(item.disappeared_at).toLocaleString('ar-JO') : '';
            return '<article class="developer-early-history-item ' + (item.is_active ? 'is-active' : 'is-disappeared') + '"><div><strong>' + escapeHtml(item.title) + '</strong><span>' + (item.is_active ? 'مرصودة حالياً' : 'اختفت من الفحص') + '</span></div><p>' + escapeHtml(item.detail || '') + '</p><small>أول ظهور: ' + escapeHtml(firstSeen) + ' · آخر ظهور: ' + escapeHtml(lastSeen) + (disappearedAt ? ' · اختفت: ' + escapeHtml(disappearedAt) : '') + '</small><small>مرات الظهور: ' + Math.max(1, Number(item.occurrence_count) || 1).toLocaleString('ar-JO') + ' · مرات العودة: ' + Math.max(0, Number(item.reappearance_count) || 0).toLocaleString('ar-JO') + '</small><small><b>التوصية عند الرصد:</b> ' + escapeHtml(item.recommendation || 'لا توجد توصية مسجلة.') + '</small></article>';
          }).join('') + '</div>'
        : '<p class="developer-early-history-empty">لا توجد إشارات مسجلة حتى الآن. سيُحفظ أول مؤشر عند ظهوره فعلياً.</p>') +
    '<p class="developer-early-history-note">اختفاء الإشارة يعني أنها لم تعد ظاهرة في آخر فحص فقط، ولا يعني تأكيد معالجتها.</p></div>';
  const developerAlerts = [];
  const addDeveloperAlert = (priority, title, detail, recommendation, metric = '') => developerAlerts.push({ priority, title, detail, recommendation, metric });
  if (developerDiagnostics?.ok) {
    if (stabilityState === 'critical') addDeveloperAlert('high', 'تكرار أخطاء الخادم', stabilityMessage, 'راجع سجل أخطاء الخادم وحدد المسارات المتأثرة قبل إجراء أي تغيير.', serverErrorCount + ' خطأ خادم خلال 15 دقيقة');
    else if (stabilityState === 'warning') addDeveloperAlert('medium', 'مؤشر استقرار يحتاج متابعة', stabilityMessage, 'راقب تكرار الأخطاء وافحص تفاصيلها في قسم سجل الأخطاء.', serverErrorCount + ' خطأ خادم خلال 15 دقيقة');
    if (memoryState === 'high') addDeveloperAlert('high', 'استهلاك ذاكرة JavaScript مرتفع', 'بلغ استخدام الذاكرة ' + heapPercent + '% من حد V8 التقريبي.', 'راقب تغير الاستهلاك مع تكرار الفحوصات وافحص السجلات إذا استمر الارتفاع.', heapPercent + '%');
    else if (memoryState === 'moderate') addDeveloperAlert('medium', 'استهلاك الذاكرة أعلى من المعتاد', 'استخدام الذاكرة عند ' + heapPercent + '% من الحد التقريبي.', 'تابع المؤشر في الفحوصات القادمة للتأكد من عدم استمرار الارتفاع.', heapPercent + '%');
    if (performanceState === 'slow') addDeveloperAlert('high', 'مدة تنفيذ الفحوصات مرتفعة', 'متوسط مدة تنفيذ الفحوصات المسجلة ' + performanceAverage + ' مللي ثانية.', 'قارن الفحوصات الأخيرة بسجل الأداء وافحص حالة الخادم والمزوّد.', performanceAverage + ' ms');
    else if (performanceState === 'moderate') addDeveloperAlert('medium', 'مدة تنفيذ الفحوصات متوسطة', 'متوسط مدة تنفيذ الفحوصات المسجلة ' + performanceAverage + ' مللي ثانية.', 'تابع متوسط الاستجابة في الفحوصات التالية.', performanceAverage + ' ms');
    if (performanceTrendState === 'slower') addDeveloperAlert('high', 'ارتفاع حديث في مدة التنفيذ', 'ارتفع متوسط آخر ' + latestPerformanceTimes.length + ' فحوصات إلى ' + latestPerformanceAverage + ' ms مقابل ' + previousPerformanceAverage + ' ms في ' + previousPerformanceTimes.length + ' فحوصات سابقة (' + performanceTrendPercent + '%).', 'قارن العينتين؛ حجم كل عينة محدود ولا يكفي وحده لإثبات عطل أو تحديد سببه.', '+' + performanceTrendPercent + '%');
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
  // مساعد المطوّر: تحليل محلي قائم على بيانات التشخيص الحالية فقط.
  const copilotInsights = [];
  if (developerDiagnostics?.ok) {
    const recentErrorsForCopilot = Array.isArray(data.errors?.recent) ? data.errors.recent : [];
    const failedChecksForCopilot = (Array.isArray(data.checks) ? data.checks : []).filter(item => item && item.success === false);
    const criticalEventsForCopilot = (Array.isArray(data.events) ? data.events : []).filter(item => item && (item.level === 'error' || item.level === 'warning'));
    const slowChecksForCopilot = (Array.isArray(data.checks) ? data.checks : []).filter(item => Number(item?.responseTimeMs) >= 5000);
    const authUnavailableForCopilot = data.supabase?.authStatus === 'unavailable';
    const aiUnavailableForCopilot = ai.status === 'not_configured';
    const repeatedErrorForCopilot = diagnosticErrorGroups.find(item => item.count >= 2);
    const latestSearchFailed = search.status === 'failed';
    const staleServicesForCopilot = serviceHealthItems.filter(item => item.freshnessState === 'stale');
    const unknownServicesForCopilot = serviceHealthItems.filter(item => item.freshnessState === 'unknown');
    const copilotMemory = data.stability?.memory || {};
    const copilotHeapUsed = Number(copilotMemory.heapUsedMb);
    const copilotHeapLimit = Number(copilotMemory.heapLimitMb);
    const memoryPercentForCopilot = Number.isFinite(copilotHeapUsed) && Number.isFinite(copilotHeapLimit) && copilotHeapLimit > 0
      ? Math.min(100, Math.round(copilotHeapUsed / copilotHeapLimit * 100))
      : null;
    if (serverErrorCount > 0) copilotInsights.push({ level: serverErrorCount >= 3 ? 'high' : 'medium', title: 'أخطاء خادم ضمن آخر 15 دقيقة', evidence: serverErrorCount + ' خطأ مسجل في نافذة الاستقرار.', action: 'افتح سجل الأخطاء، وابدأ بأحدث خطأ ثم قارن المسار ورمز HTTP ومعرّف الطلب.' });
    if (providerErrorCount > 0) copilotInsights.push({ level: providerErrorCount >= 3 ? 'high' : 'medium', title: 'إخفاقات في مزوّد الذكاء الاصطناعي', evidence: providerErrorCount + ' إخفاق مسجل خلال آخر 15 دقيقة.', action: 'راجع سجل المزود، ثم نفّذ اختبار استجابة مستقل عند الحاجة قبل تغيير إعدادات المزود.' });
    if (repeatedErrorForCopilot) copilotInsights.push({ level: 'medium', title: 'نمط خطأ متكرر', evidence: repeatedErrorForCopilot.category + ' · ' + repeatedErrorForCopilot.count + ' مرات على المسار ' + repeatedErrorForCopilot.endpoint + '.', action: 'تحقق مما إذا كانت الحالات المتكررة مرتبطة بالمسار نفسه أو بدأت بعد تحديث محدد.' });
    if (failedChecksForCopilot.length) copilotInsights.push({ level: 'medium', title: 'فحوصات سابقة لم تنجح', evidence: failedChecksForCopilot.length + ' من الفحوصات المعروضة تحمل نتيجة فشل.', action: 'افتح سجل الفحوصات وقارن وقت الفشل بوقت الأحداث والأخطاء القريبة.' });
    if (criticalEventsForCopilot.length) copilotInsights.push({ level: criticalEventsForCopilot.some(item => item.level === 'error') ? 'high' : 'medium', title: 'أحداث تستحق المراجعة', evidence: criticalEventsForCopilot.length + ' حدثاً تحذيرياً أو خطأ ضمن السجل المتاح.', action: 'راجع قسم الأحداث، وابدأ بالأحدث ثم اربط توقيته بالأخطاء والفحوصات ذات الصلة.' });
    if (slowChecksForCopilot.length) copilotInsights.push({ level: 'medium', title: 'استجابات فحص بطيئة', evidence: slowChecksForCopilot.length + ' فحصاً استغرق 5 ثوانٍ أو أكثر ضمن السجلات المعروضة.', action: 'قارن أزمنة الاستجابة بين الفحوصات المتتالية قبل تحديد الخدمة الأبطأ أو تغيير إعداداتها.' });
    if (authUnavailableForCopilot) copilotInsights.push({ level: 'high', title: 'خدمة المصادقة غير متاحة في آخر فحص', evidence: 'لم يتمكن فحص التشخيص من تأكيد اتصال Supabase Auth.', action: 'أعد فحص النظام، ثم تحقق من حالة مشروع Supabase والاتصال قبل تعديل إعدادات المصادقة.' });
    if (aiUnavailableForCopilot) copilotInsights.push({ level: 'high', title: 'مزود الذكاء الاصطناعي غير مهيأ', evidence: 'لم يرصد الخادم مفاتيح مزود ذكاء اصطناعي متاحة.', action: 'راجع إعدادات متغيرات البيئة على خادم الاختبار دون مشاركة المفاتيح أو عرضها في الواجهة.' });
    if (latestSearchFailed) copilotInsights.push({ level: 'medium', title: 'آخر عملية بحث مباشر فشلت', evidence: searchFailureLabel || 'سجل البحث يحدد آخر عملية على أنها فاشلة.', action: 'راجع مرحلة البحث ونوع الإخفاق ومسارات البحث قبل تعديل إعدادات البحث.' });
    if (unknownServicesForCopilot.length) copilotInsights.push({
      level: 'info',
      title: 'خدمات لم يكتمل اختبارها',
      evidence: unknownServicesForCopilot.map(item => item.title).join('، ') + '. لا تتوفر قراءة حديثة كافية للحكم على جاهزيتها.',
      action: 'نفّذ اختباراً فعلياً للخدمات غير المختبرة ثم حدّث لوحة التشخيص.'
    });
    if (memoryPercentForCopilot !== null && memoryPercentForCopilot >= 65) copilotInsights.push({ level: memoryPercentForCopilot >= 85 ? 'high' : 'medium', title: 'استهلاك الذاكرة يستحق المتابعة', evidence: 'استخدام heap عند ' + memoryPercentForCopilot + '% من الحد التقريبي.', action: 'قارن القياس بالفحوصات القادمة؛ لا تعتبر قراءة واحدة دليلاً كافياً على تسرب ذاكرة.' });
    if (!copilotInsights.length && !staleServicesForCopilot.length && !unknownServicesForCopilot.length && (recentErrorsForCopilot.length || data.checks?.length)) copilotInsights.push({ level: 'good', title: 'لا توجد مشكلة بارزة في البيانات الحالية', evidence: 'لم تتجاوز المؤشرات المتاحة قواعد التنبيه المحلية، وجميع الخدمات التي عُرضت كناجحة اجتازت فحصاً حديثاً.', action: 'استمر في تحديث الفحص دورياً؛ السجلات محدودة بآخر تشغيل ولا تمثل مراقبة دائمة.' });
    if (!recentErrorsForCopilot.length && !data.checks?.length) copilotInsights.push({ level: 'info', title: 'البيانات التاريخية محدودة', evidence: 'لا توجد أخطاء أو فحوصات كافية لإنتاج تحليل أعمق.', action: 'نفّذ فحوصات الخدمات عند الحاجة ثم أعد تحديث بيانات التشخيص.' });
  }
  // Bring distinct early-warning signals into Copilot without duplicating an existing diagnosis.
  if (developerDiagnostics?.ok && earlyWarningSignals.length) {
    earlyWarningSignals.forEach(signal => {
      const alreadyCovered = /بحث/.test(signal.title) && copilotInsights.some(item => /بحث/.test(item.title));
      if (alreadyCovered) return;
      copilotInsights.push({
        level: 'medium',
        title: 'إشارة استباقية · ' + signal.title,
        evidence: signal.detail + ' هذه الإشارة واردة من مركز اكتشاف المشكلات الاستباقي.',
        action: signal.action
      });
    });
  }
  const copilotSeverityRank = { high: 0, medium: 1, info: 2, good: 3 };
  copilotInsights.sort((left, right) => copilotSeverityRank[left.level] - copilotSeverityRank[right.level]);
  const copilotInsightCounts = {
    high: copilotInsights.filter(item => item.level === 'high').length,
    medium: copilotInsights.filter(item => item.level === 'medium').length,
    info: copilotInsights.filter(item => item.level === 'info').length,
    good: copilotInsights.filter(item => item.level === 'good').length
  };
  const getCopilotContext = item => {
    const title = String(item.title || '');
    if (/مصادقة|Supabase Auth/i.test(title)) return { service: 'المصادقة', cause: 'تعذّر اتصال فحص التشخيص بخدمة المصادقة وقت القياس.', impact: 'قد تتأثر عمليات تسجيل الدخول والتحقق من الجلسات.', confidence: 'مرتفعة' };
    if (/مزوّد الذكاء|مزود الذكاء/i.test(title)) return { service: 'مزود الذكاء الاصطناعي', cause: 'مؤشرات الفحص رصدت إخفاقاً أو عدم تهيئة لدى مزود الذكاء الاصطناعي.', impact: 'قد تتأثر طلبات توليد الإجابات أو استمرارية التحويل بين المزودين.', confidence: 'متوسطة' };
    if (/بحث مباشر|عملية بحث/i.test(title)) return { service: 'البحث المباشر', cause: 'آخر لقطة متاحة للبحث مسجلة كعملية فاشلة.', impact: 'قد تتأثر نتائج البحث المباشر فقط؛ لا يعني ذلك تعطل المحادثات العادية.', confidence: 'مرتفعة' };
    if (/ذاكرة/i.test(title)) return { service: 'ذاكرة الخادم', cause: 'استهلاك الذاكرة اقترب من عتبة المتابعة المحددة.', impact: 'إذا استمر الارتفاع فقد يتراجع الأداء أو يعاد تشغيل الخدمة.', confidence: 'متوسطة' };
    if (/خادم|خطأ متكرر/i.test(title)) return { service: 'خادم التطبيق', cause: 'سجلات الخادم أو تكرار الأخطاء تشير إلى مشكلة تشغيلية تحتاج ربطها بالمسار والوقت.', impact: 'قد تتأثر الطلبات المرتبطة بالمسار المتأثر.', confidence: 'متوسطة' };
    if (/فحوصات|استجابات فحص|أحداث/i.test(title)) return { service: 'فحوصات النظام', cause: 'توجد نتائج فحص أو أحداث تحذيرية تستحق المقارنة زمنياً.', impact: 'الأثر غير محسوم قبل مراجعة السجلات المرتبطة.', confidence: 'محدودة' };
    return { service: 'عدة خدمات', cause: 'المؤشرات الحالية لا تكفي لتحديد سبب جذري مؤكد.', impact: 'يحتاج الأثر إلى مراجعة السجلات ذات الصلة.', confidence: 'محدودة' };
  };
  const getCopilotTargetSection = item => {
    const title = String(item.title || '');
    if (/مصادقة|Supabase Auth|مزوّد الذكاء|مزود الذكاء|ذكاء اصطناعي|بحث مباشر|عملية بحث/i.test(title)) return 'ai';
    if (/استباقية/.test(title)) return 'overview';
    if (/فحوصات سابقة|استجابات فحص|استهلاك الذاكرة|خدمة المصادقة|أخطاء خادم|خطأ متكرر|أحداث تستحق/i.test(title)) return 'diagnostics';
    return 'system';
  };
  const copilotTargetLabels = { overview: 'مركز التنبيهات الاستباقية', system: 'النظام والخادم', ai: 'الذكاء الاصطناعي والبحث', diagnostics: 'التشخيص والسجلات' };
  const getCopilotRepairPlan = item => {
    const title = String(item?.title || '');
    if (/مصادقة|Supabase Auth/i.test(title)) return {
      files: ['app.js', 'server.js'], settings: ['إعدادات Supabase Auth واتصال المشروع'],
      change: 'تحديد سبب فشل الاتصال أولاً، ثم مراجعة طلبات الجلسة والتحقق من إعدادات المصادقة ذات الصلة دون تغيير مزود تسجيل الدخول.',
      verify: 'إعادة فحص المصادقة وتجربة تسجيل الدخول والتحقق من استمرار الجلسة.',
      caution: 'لا تعرض مفاتيح Supabase أو رموز الجلسات، ولا تغيّر إعدادات Redirect أو مفاتيح المشروع دون دليل.'
    };
    if (/مزوّد الذكاء|مزود الذكاء|ذكاء اصطناعي/i.test(title)) return {
      files: ['server.js'], settings: ['متغيرات البيئة على Render لخادم الاختبار'],
      change: 'مراجعة تهيئة المزود وآلية اختيار المفاتيح والتحويل الاحتياطي، بعد تحديد رسالة الإخفاق الفعلية.',
      verify: 'تنفيذ اختبار استجابة للمزود الأساسي ثم اختبار المزود الاحتياطي عند الحاجة.',
      caution: 'لا تطبع المفاتيح ولا تطلب من المستخدم مشاركتها؛ لا تغيّرها لمجرد ظهور إخفاق عابر.'
    };
    if (/بحث مباشر|عملية بحث|مسارات البحث/i.test(title)) return {
      files: ['server.js', 'app.js'], settings: ['إعدادات مزودي البحث الخارجي إن أظهر السجل ارتباط الإخفاق بها'],
      change: 'تحديد مرحلة الإخفاق من سجل العملية، ثم مراجعة المسار المسؤول ومعالجة السبب المحدد بدلاً من تعديل جميع مزودي البحث.',
      verify: 'تنفيذ عملية بحث اختبارية ومراجعة عدد الاستعلامات الناجحة والنتائج النهائية والأخطاء.',
      caution: 'لا تغيّر مفاتيح البحث أو حدود الاستخدام قبل معرفة نوع الإخفاق.'
    };
    if (/ذاكرة/i.test(title)) return {
      files: ['server.js'], settings: ['خطة موارد خدمة Render وإعدادات التشغيل عند الحاجة'],
      change: 'مقارنة عدة قراءات للذاكرة وتحديد العمليات أو البيانات التي تحتفظ بها الخدمة قبل اقتراح تحسين محدد.',
      verify: 'مراقبة قراءات متتابعة بعد إعادة الاختبار والتأكد من عدم استمرار الارتفاع.',
      caution: 'قراءة واحدة لا تثبت وجود تسرب ذاكرة؛ لا تحذف بيانات أو تقلّص حدود الخدمة اعتماداً عليها.'
    };
    if (/أخطاء خادم|خطأ متكرر|أحداث تستحق|فحوصات سابقة|استجابات فحص|استجابات فحص بطيئة/i.test(title)) return {
      files: ['server.js'], settings: [],
      change: 'ربط وقت الخطأ بالمسار ورمز HTTP ومعرّف الطلب، ثم مراجعة معالج المسار المحدد وإضافة معالجة أو تحقق مناسب للسبب المثبت.',
      verify: 'إعادة تنفيذ الطلب أو الفحص المتأثر، والتأكد من اختفاء الخطأ وعدم ظهور أخطاء جانبية في السجل.',
      caution: 'لا يمكن تحديد السطر أو التعديل النهائي من ملخص التشخيص وحده؛ يلزم فحص السجل والكود المرتبطين.'
    };
    if (/استباقية/i.test(title)) return {
      files: ['server.js', 'app.js'], settings: [],
      change: 'مقارنة الإشارة مع القياسات السابقة وتحديد مصدرها قبل تعديل عتبة التنبيه أو سلوك الخدمة.',
      verify: 'تحديث الفحص ومقارنة القياسات اللاحقة للتأكد من أن الإشارة لم تعد تظهر دون إخفاء المشكلة.',
      caution: 'الإشارة الاستباقية اتجاهية وليست دليلاً على عطل مؤكد.'
    };
    return {
      files: [], settings: [],
      change: 'جمع سجل الخطأ الكامل واسم الخدمة والمسار والوقت أولاً، ثم تحديد الملف المسؤول قبل اقتراح تعديل.',
      verify: 'إعادة الفحص بعد تحديد السبب والتعديل المقترح.',
      caution: 'لا تتوفر أدلة كافية لتسمية ملف بعينه في هذه الحالة.'
    };
  };
  const copilotInsightsMarkup = copilotInsights.map(item => {
    const context = getCopilotContext(item);
    const levelLabel = item.level === 'high' ? 'أولوية عالية' : item.level === 'medium' ? 'تحتاج متابعة' : item.level === 'good' ? 'مطمئن' : 'معلومات محدودة';
    const healthyServices = serviceHealthItems.filter(service => service.state === 'good' && service.freshnessState === 'fresh').map(service => service.title);
    const pendingServices = serviceHealthItems.filter(service => service.state === 'unknown' || service.freshnessState === 'stale').map(service => service.title + (service.freshnessState === 'stale' ? ' (يحتاج تحديثاً)' : ' (غير مختبر)'));
    const targetSection = getCopilotTargetSection(item);
    const targetLabel = copilotTargetLabels[targetSection] || 'القسم المرتبط';
    const reviewLinkMarkup = item.level === 'high' || item.level === 'medium'
      ? '<button type="button" class="developer-copilot-review" onclick="setDeveloperSection(' + "'" + targetSection + "'" + ')">فتح ' + escapeHtml(targetLabel) + ' <span aria-hidden="true">←</span></button>'
      : '';
    const goodStateMarkup = item.level === 'good'
      ? '<div class="developer-copilot-facts"><span><b>نطاق الفحص:</b> المؤشرات والسجلات المتاحة في آخر تحديث.</span><span><b>الخدمات التي اجتازت الفحص:</b> ' + escapeHtml(healthyServices.length ? healthyServices.join('، ') : 'لم تتوفر خدمة مؤكدة الحالة في هذا التحديث') + '</span>' + (pendingServices.length ? '<span><b>خدمات لم يكتمل اختبارها:</b> ' + escapeHtml(pendingServices.join('، ')) + '</span>' : '') + '<span><b>النتيجة:</b> لم ترصد قواعد التنبيه المحلية مشكلة بارزة ضمن البيانات المتاحة.</span></div>'
      : '<div class="developer-copilot-facts"><span><b>الخدمة:</b> ' + escapeHtml(context.service) + '</span><span><b>السبب المحتمل:</b> ' + escapeHtml(context.cause) + '</span><span><b>الأثر المحتمل:</b> ' + escapeHtml(context.impact) + '</span><span><b>قوة الاستدلال:</b> ' + escapeHtml(context.confidence) + '</span></div>';
    const nextStep = item.level === 'good'
      ? 'استمر في تحديث الفحص دورياً، وأعد اختبار الخدمات التي لم يكتمل فحصها إن وجدت.'
      : item.action;
    const repairPlan = item.level === 'high' || item.level === 'medium' ? getCopilotRepairPlan(item) : null;
    const repairPlanMarkup = repairPlan
      ? '<div class="developer-copilot-repair"><div class="developer-copilot-repair-heading"><strong>خطة الإصلاح المقترحة</strong><span>اقتراح أولي · لا تنفيذ</span></div>'
        + '<div class="developer-copilot-repair-row"><b>الملفات المرشحة:</b> ' + escapeHtml(repairPlan.files.length ? repairPlan.files.join('، ') : 'لم يُحدّد ملف بعد؛ يلزم جمع تفاصيل إضافية') + '</div>'
        + (repairPlan.settings.length ? '<div class="developer-copilot-repair-row"><b>الإعدادات ذات الصلة:</b> ' + escapeHtml(repairPlan.settings.join('، ')) + '</div>' : '')
        + '<div class="developer-copilot-repair-row"><b>التعديل المقترح:</b> ' + escapeHtml(repairPlan.change) + '</div>'
        + '<div class="developer-copilot-repair-row"><b>التحقق بعد الإصلاح:</b> ' + escapeHtml(repairPlan.verify) + '</div>'
        + '<div class="developer-copilot-repair-row"><b>مستوى المخاطر:</b> متوسط مبدئياً؛ قد يتأثر الجزء المرتبط بالخدمة إذا طُبّق تعديل غير مناسب. لا يُنفّذ قبل مراجعة الكود واختباره.</div>'
        + '<p>' + escapeHtml(repairPlan.caution) + '</p><small>الملفات المذكورة مرشّحة وليست مؤكدة. لم يُفحص محتوى ملفات المصدر أو أرقام الأسطر في هذه المرحلة؛ يلزم فحصها قبل اعتماد أي تعديل.</small>'
        + '<button type="button" class="developer-copilot-repair-open" aria-expanded="false" onclick="toggleCopilotRepairReview(this)">مراجعة الإصلاح <span aria-hidden="true">⌄</span></button>'
        + '<div class="developer-copilot-repair-review" hidden><div class="developer-copilot-repair-row"><b>ماذا سيحدث؟</b> ستتم مراجعة الكود الفعلي ومقارنة التعديل المقترح بالنسخة الحالية قبل أي كتابة.</div>'
        + '<div class="developer-copilot-repair-row"><b>نطاق العمل:</b> فرع auth-integration فقط، مع الاحتفاظ بنسخة سابقة وإجراء فحص بعد التعديل.</div>'
        + '<div class="developer-copilot-repair-row"><b>حالة التنفيذ:</b> متوقف حتى اكتمال فحص المصدر وتجهيز تعديل محدد قابل للمراجعة.</div>'
        + '<button type="button" class="developer-copilot-repair-approve" disabled title="يتطلب فحص المصدر وتجهيز فرق محدد أولاً">اعتماد الإصلاح — غير متاح حالياً</button>'
        + '<small>لن يتغير أي ملف عند فتح هذه المراجعة. سيُتاح الاعتماد فقط عندما يكون هناك تعديل محدد ونتيجة فحص يمكن التحقق منها.</small></div></div>'
      : '';
    return '<article class="developer-copilot-insight is-' + item.level + '"><span class="developer-copilot-dot" aria-hidden="true"></span><div class="developer-copilot-content"><div class="developer-copilot-insight-top"><strong>' + escapeHtml(item.title) + '</strong><span class="developer-copilot-priority">' + levelLabel + '</span></div><p>' + escapeHtml(item.evidence) + '</p>' + goodStateMarkup + '<small><b>الخطوة المقترحة:</b> ' + escapeHtml(nextStep) + '</small>' + repairPlanMarkup + reviewLinkMarkup + '</div></article>';
  }).join('');
  const copilotSummaryMarkup = developerDiagnostics?.ok
    ? '<div class="developer-copilot-summary"><div><strong>' + copilotInsights.length + '</strong><span>مؤشر محلل</span></div><div class="is-high"><strong>' + copilotInsightCounts.high + '</strong><span>أولوية عالية</span></div><div class="is-medium"><strong>' + copilotInsightCounts.medium + '</strong><span>للمتابعة</span></div><div class="is-good"><strong>' + (copilotInsightCounts.good + copilotInsightCounts.info) + '</strong><span>مطمئن</span></div></div>'
    : '';
  const developerAlertsMarkup = developerAlerts.map(item => {
    const title = String(item.title || '');
    const service = /ذكاء اصطناعي|المزوّد/i.test(title) ? 'مزوّد الذكاء الاصطناعي'
      : /ذاكرة/i.test(title) ? 'ذاكرة الخادم'
      : /بحث/i.test(title) ? 'البحث المباشر'
      : /فحص|تنفيذ|نجاح/i.test(title) ? 'فحوصات النظام'
      : 'خادم التطبيق';
    const targetSection = /ذكاء اصطناعي|المزوّد|ذاكرة|خادم|فحص|تنفيذ/i.test(title) ? 'system' : 'diagnostics';
    const priorityLabel = item.priority === 'high' ? 'أولوية عالية' : item.priority === 'medium' ? 'تحتاج متابعة' : 'معلومة';
    return '<article class="developer-alert-item is-' + item.priority + '"><span class="developer-alert-symbol" aria-hidden="true">' + (item.priority === 'high' ? '!' : item.priority === 'medium' ? '•' : 'i') + '</span><div class="developer-alert-copy"><div class="developer-alert-title"><strong>' + escapeHtml(item.title) + '</strong><span>' + priorityLabel + '</span></div><p>' + escapeHtml(item.detail) + '</p><div class="developer-alert-meta"><span>الخدمة: ' + escapeHtml(service) + '</span><span>وقت الرصد: ' + escapeHtml(checked || 'وقت الفحص غير متاح') + '</span></div><small class="developer-alert-recommendation"><b>التوصية:</b> ' + escapeHtml(item.recommendation) + '</small><button type="button" class="developer-alert-review" onclick="setDeveloperSection(\'' + targetSection + '\')">مراجعة التفاصيل والسجلات <span aria-hidden="true">←</span></button></div>' + (item.metric ? '<span class="developer-alert-metric">' + escapeHtml(item.metric) + '</span>' : '') + '</article>';
  }).join('');
  syncDeveloperAlertRecords(developerAlerts);
  const activeNewAlertCount = developerAlertRecords.filter(item => item.is_active && getEffectiveDeveloperAlertStatus(item) === 'new').length;
  const alertStatusLabels = { new: 'جديد', reviewing: 'قيد المتابعة', resolved: 'تمت المعالجة' };
  const alertStats = {
    total: developerAlertRecords.length,
    new: developerAlertRecords.filter(item => getEffectiveDeveloperAlertStatus(item) === 'new').length,
    reviewing: developerAlertRecords.filter(item => getEffectiveDeveloperAlertStatus(item) === 'reviewing').length,
    resolved: developerAlertRecords.filter(item => getEffectiveDeveloperAlertStatus(item) === 'resolved').length
  };
  const alertResolutionRate = alertStats.total ? Math.round(alertStats.resolved / alertStats.total * 100) : 0;
  const alertTrendDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    const count = developerAlertRecords.filter(item => {
      const at = Date.parse(item.first_seen || '');
      if (!Number.isFinite(at)) return false;
      const seen = new Date(at);
      const seenKey = seen.getFullYear() + '-' + String(seen.getMonth() + 1).padStart(2, '0') + '-' + String(seen.getDate()).padStart(2, '0');
      return seenKey === key;
    }).length;
    return { key, label: date.toLocaleDateString('ar-JO', { weekday: 'short' }), count };
  });
  const alertTrendMax = Math.max(1, ...alertTrendDays.map(day => day.count));
  const activeAlertAnalysisRecords = developerAlertRecords
    .filter(item => item.is_active === true)
    .sort((left, right) => {
      const rank = { high: 0, medium: 1, info: 2 };
      return (rank[left.priority] ?? 3) - (rank[right.priority] ?? 3)
        || (Date.parse(left.first_seen || '') || 0) - (Date.parse(right.first_seen || '') || 0);
    });
  const alertServiceCounts = activeAlertAnalysisRecords.reduce((counts, item) => {
    const service = String(item.service || 'خدمة غير محددة');
    counts[service] = (counts[service] || 0) + 1;
    return counts;
  }, {});
  const mostAffectedAlertService = Object.entries(alertServiceCounts)
    .sort((left, right) => right[1] - left[1])[0] || null;
  const alertAnalysisPriorityLabel = priority => priority === 'high' ? 'عالية · عالجها أولاً'
    : priority === 'medium' ? 'متوسطة · ضعها في خطة المتابعة' : 'معلوماتية · راقبها';
  const alertAnalysisPriorityReason = item => {
    const priority = ['high', 'medium', 'info'].includes(item.priority) ? item.priority : 'info';
    const title = String(item.title || '');
    const metric = String(item.metric || '');
    const percent = Number((metric.match(/(\\d+(?:\\.\\d+)?)\\s*%/) || [])[1]);
    if (title.includes('الذاكرة') && Number.isFinite(percent)) {
      return percent >= 85 ? 'تجاوز استهلاك الذاكرة عتبة التنبيه المرتفع (85%)؛ الأولوية مبنية على نسبة الاستخدام المسجلة.'
        : percent >= 65 ? 'وصل استهلاك الذاكرة إلى نطاق المتابعة (65%–84%)؛ راقب اتجاهه قبل أي تدخل.'
        : 'نسبة الذاكرة المسجلة لا تتجاوز عتبة المتابعة المعتادة؛ أبقِها تحت المراقبة.';
    }
    if (title.includes('مدة') || title.includes('التنفيذ')) {
      const ms = Number((metric.match(/(\\d+(?:\\.\\d+)?)\\s*ms/i) || [])[1]);
      if (Number.isFinite(ms)) return ms > 2000 ? 'متوسط التنفيذ تجاوز 2000 مللي ثانية، لذلك رُفع إلى أولوية عالية.'
        : ms > 800 ? 'متوسط التنفيذ بين 801 و2000 مللي ثانية؛ يحتاج متابعة دون اعتباره حرجاً.'
        : 'متوسط التنفيذ ضمن نطاق الاستجابة السريعة؛ راجع الاتجاه إذا تكرر التنبيه.';
    }
    if (title.includes('ارتفاع حديث')) return 'يعتمد التقييم على ارتفاع حديث لا يقل عن 25% مقارنة بمجموعة الفحوصات السابقة.';
    if (title.includes('نجاح الفحوصات') || title.includes('فحوصات لم تنجح')) return 'تعكس الأولوية نسبة نجاح الفحوصات المسجلة؛ راجع نتائج الفشل لمعرفة نطاق التأثير.';
    if (title.includes('أخطاء الخادم') || title.includes('أخطاء خادم')) return 'الأولوية مستمدة من حالة الاستقرار وعدد أخطاء الخادم ضمن نافذة آخر 15 دقيقة.';
    if (title.includes('مزوّد الذكاء')) return 'التقييم مبني على عدد إخفاقات المزوّد خلال آخر 15 دقيقة، وليس على افتراض سبب الإخفاق.';
    return priority === 'high'
      ? 'صُنّف السجل بأولوية عالية وفق مؤشر التشخيص المحفوظ؛ ابدأ بمراجعته قبل بقية الحالات.'
      : priority === 'medium'
        ? 'المؤشر يستحق المتابعة وفق بيانات التشخيص المحفوظة، دون تصنيفه كحالة عالية.'
        : 'هذه ملاحظة للمراقبة ولا تتقدم على التنبيهات الأعلى أولوية.';
  };
  const developerAlertAnalysisMarkup = '<div class="developer-alert-analysis">'
    + '<div class="developer-alert-analysis-heading"><div><strong>التحليل الذكي للتنبيهات</strong><span>تفسير الأولويات وأسباب الرصد والتوصيات العملية</span></div>'
    + (developerAlertRecordsLoaded ? '<b>' + activeAlertAnalysisRecords.length + ' نشط</b>' : '<b>قيد التحميل</b>') + '</div>'
    + (!developerAlertRecordsLoaded
      ? '<div class="developer-alert-analysis-empty">جارٍ تحميل السجلات اللازمة للتحليل…</div>'
      : activeAlertAnalysisRecords.length
        ? (mostAffectedAlertService ? '<p class="developer-alert-analysis-summary">الخدمة الأكثر ظهوراً في التنبيهات النشطة: <strong>' + escapeHtml(mostAffectedAlertService[0]) + '</strong> · ' + mostAffectedAlertService[1] + ' سجل. هذا تجمّع للمؤشرات وليس إثباتاً لسبب جذري.</p>' : '')
          + '<div class="developer-alert-analysis-list">' + activeAlertAnalysisRecords.slice(0, 3).map((item, index) => {
              const priority = ['high', 'medium', 'info'].includes(item.priority) ? item.priority : 'info';
              return '<article class="developer-alert-analysis-item is-' + priority + '"><div class="developer-alert-analysis-top"><strong>' + (index + 1) + '. ' + escapeHtml(item.title || 'تنبيه دون عنوان') + '</strong><span>' + alertAnalysisPriorityLabel(priority) + '</span></div><p><b>سبب الرصد المسجل:</b> ' + escapeHtml(item.detail || 'لا يتوفر وصف تفصيلي في السجل.') + '</p><small>' + escapeHtml(alertAnalysisPriorityReason(item)) + '</small>' + (item.metric ? '<p class="developer-alert-analysis-metric"><b>المؤشر المقاس:</b> ' + escapeHtml(item.metric) + '</p>' : '') + '<p class="developer-alert-analysis-action"><b>الإجراء المقترح:</b> ' + escapeHtml(item.recommendation || 'راجع سجل الخدمة واجمع تفاصيل إضافية قبل اتخاذ إجراء.') + '</p></article>';
            }).join('') + '</div>'
          + (activeAlertAnalysisRecords.length > 3 ? '<p class="developer-alert-analysis-more">يعرض التحليل أعلى 3 حالات أولوية؛ توجد ' + (activeAlertAnalysisRecords.length - 3) + ' حالات نشطة أخرى في السجل.</p>' : '')
          + '<p class="developer-alert-analysis-note">التحليل مبني على الأولوية والوصف والتوصية المحفوظة، ولا يشخّص السبب الجذري تلقائياً ولا ينفّذ تغييرات على الخادم.</p>'
        : '<div class="developer-alert-analysis is-clear"><strong>لا توجد تنبيهات نشطة غير معالجة</strong><p>التحليل جاهز، وسيعرض أسباب الرصد والأولويات والتوصيات هنا عند ظهور تنبيهات نشطة.</p></div>')
    + '</div>';
  const developerAlertStatsMarkup = !developerAlertRecordsLoaded
    ? '<div class="developer-alert-stats-loading">بانتظار تحميل السجلات لحساب الإحصائيات…</div>'
    : '<div class="developer-alert-insights"><div class="developer-alert-insights-heading"><div><strong>تحليلات التنبيهات</strong><span>ملخص مباشر للسجلات المحفوظة</span></div><span class="developer-alert-insights-period">آخر 7 أيام</span></div><div class="developer-alert-stat-grid"><article><span>إجمالي التنبيهات</span><strong>' + alertStats.total + '</strong></article><article class="is-new"><span>جديدة</span><strong>' + alertStats.new + '</strong></article><article class="is-reviewing"><span>قيد المعالجة</span><strong>' + alertStats.reviewing + '</strong></article><article class="is-resolved"><span>تمت معالجتها</span><strong>' + alertStats.resolved + '</strong></article></div><div class="developer-alert-resolution"><div><span>نسبة المعالجة</span><strong>' + alertResolutionRate + '%</strong></div><div class="developer-alert-resolution-track"><span style="width:' + alertResolutionRate + '%"></span></div></div><div class="developer-alert-trend"><div class="developer-alert-trend-heading"><strong>التنبيهات المرصودة يومياً</strong><span>حسب تاريخ أول رصد</span></div><div class="developer-alert-trend-bars">' + alertTrendDays.map(day => '<div class="developer-alert-trend-day"><strong>' + day.count + '</strong><span class="developer-alert-trend-bar" style="height:' + Math.max(day.count ? 10 : 3, Math.round(day.count / alertTrendMax * 72)) + 'px"></span><small>' + escapeHtml(day.label) + '</small></div>').join('') + '</div></div><p class="developer-alert-stats-note">تعتمد الأرقام على السجلات المحفوظة المحمّلة حالياً. يوضح المخطط تاريخ أول رصد لكل تنبيه، وليس عدد مرات تكراره.</p>' + developerAlertAnalysisMarkup + '</div>';
  const developerAlertManagementMarkup = developerAlertRecords.length
    ? developerAlertRecords.slice(0, 30).map(record => {
        const status = getEffectiveDeveloperAlertStatus(record);
        const wasReopenedInView = record.is_active === true && record.status === 'resolved';
        const relatedHistory = developerAlertHistory.filter(entry => entry.alert_key === record.alert_key).slice(0, 8);
        const historyMarkup = relatedHistory.length
          ? '<ol class="developer-alert-history-list">' + relatedHistory.map(entry => '<li><span>' + escapeHtml(alertStatusLabels[entry.previous_status] || 'بداية المتابعة') + ' ← ' + escapeHtml(alertStatusLabels[entry.new_status] || entry.new_status) + '</span><time>' + escapeHtml(new Date(entry.changed_at).toLocaleString('ar-JO')) + '</time></li>').join('') + '</ol>'
          : '<p class="developer-alert-history-empty">لا توجد تغييرات مسجلة بعد.</p>';
        return '<article class="developer-alert-record is-' + escapeHtml(record.priority) + '" data-developer-alert-record data-alert-key="' + escapeHtml(record.alert_key) + '" data-status="' + escapeHtml(status) + '" data-priority="' + escapeHtml(record.priority || 'info') + '" data-last-seen="' + escapeHtml(record.last_seen || record.first_seen || '') + '" data-search="' + escapeHtml((String(record.title || '') + ' ' + String(record.service || '') + ' ' + String(record.detail || '')).toLocaleLowerCase('ar')) + '"><div class="developer-alert-record-main"><div><strong>' + escapeHtml(record.title) + '</strong><p>' + escapeHtml(record.service) + ' · أول رصد: ' + escapeHtml(new Date(record.first_seen).toLocaleString('ar-JO')) + ' · آخر رصد: ' + escapeHtml(new Date(record.last_seen).toLocaleString('ar-JO')) + (record.resolved_at ? ' · تمت المعالجة: ' + escapeHtml(new Date(record.resolved_at).toLocaleString('ar-JO')) : '') + '</p></div><div class="developer-alert-record-tags"><span class="developer-alert-status is-' + status + '">' + alertStatusLabels[status] + '</span><span class="developer-alert-activity ' + (record.is_active ? 'is-active' : '') + '">' + (record.is_active ? (wasReopenedInView ? 'عاد للظهور · يحتاج معالجة' : 'نشط في آخر فحص') : 'لم يظهر في آخر فحص') + '</span></div></div><p class="developer-alert-record-detail">' + escapeHtml(record.detail || '') + '</p><label class="developer-alert-status-control"><span>حالة المعالجة</span><select aria-label="تحديث حالة التنبيه" onchange="updateDeveloperAlertStatus(\'' + escapeHtml(record.alert_key) + '\',this.value)" ' + (developerAlertUpdatingKey ? 'disabled' : '') + '><option value="new" ' + (status === 'new' ? 'selected' : '') + '>جديد</option><option value="reviewing" ' + (status === 'reviewing' ? 'selected' : '') + '>قيد المتابعة</option><option value="resolved" ' + (status === 'resolved' ? 'selected' : '') + '>تمت المعالجة</option></select></label><details class="developer-alert-history"><summary>سجل تغيّر الحالة (' + relatedHistory.length + ')</summary>' + historyMarkup + '</details>' + (record.service === 'اختبار نظام التنبيهات' && record.title === 'اختبار نظام التنبيهات' ? '<button type="button" class="developer-alert-test-delete" onclick="deleteDeveloperTestAlert(\'' + escapeHtml(record.alert_key) + '\')" ' + (developerAlertUpdatingKey ? 'disabled' : '') + '>حذف التنبيه التجريبي</button>' : '') + '</article>';
      }).join('')
    : '<div class="developer-alerts-empty"><strong>لا توجد تنبيهات محفوظة بعد</strong><p>ستُحفظ التنبيهات تلقائياً بعد اكتمال أول مزامنة للتشخيص.</p></div>';
  return `
    <main class="standard-page developer-page">
      <div class="page-heading developer-page-heading"><button type="button" class="developer-page-back menu-toggle menu-toggle-back" onclick="goBack()" aria-label="العودة إلى الصفحة السابقة" title="رجوع"><svg class="menu-toggle-back-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="developer-page-heading-copy"><h1>لوحة المطوّر</h1><p>مركز مراقبة صحة الخدمات، وتشخيص الأعطال، وتحليل أداء النسخة التجريبية من كلمة AI.</p></div><button type="button" class="primary-button" onclick="downloadDeveloperDiagnostics()" ${developerDiagnostics?.ok ? "" : "disabled"}>تصدير تقرير</button></div>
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
        <p class="settings-note">هذا الملخص يعتمد على نتائج الخدمات الأربع: الخادم والمصادقة ومزود الذكاء الاصطناعي والبحث المباشر. لا تُعد الخدمة سليمة دون دليل فحص فعلي، وتظهر الفحوصات الأقدم من خمس دقائق على أنها تحتاج إلى تحديث. لا تُشغّل هذه اللوحة اختبارات تلقائياً.</p>
        <div class="developer-overview-grid">
          <a class="developer-overview-metric" href="#developer-system"><small>الخدمات الأساسية</small><strong>${overviewReady ? (overviewHealthy ? '3 / 3' : ((server.status === 'running' ? 1 : 0) + (data.supabase?.authStatus === 'connected' ? 1 : 0) + (ai.status === 'configured' ? 1 : 0)) + ' / 3') : '—'}</strong></a>
          <a class="developer-overview-metric" href="#developer-errors"><small>الأخطاء المعروضة</small><strong>${overviewReady ? recentErrorCount : '—'}</strong></a>
          <a class="developer-overview-metric" href="#developer-history"><small>الفحوصات المسجلة</small><strong>${overviewReady ? totalChecksCount : '—'}</strong></a>
          <a class="developer-overview-metric" href="#developer-stability"><small>أخطاء آخر 15 دقيقة</small><strong>${overviewReady ? Number(stability.serverErrorsLast15Minutes || 0) + Number(stability.providerFailuresLast15Minutes || 0) : '—'}</strong></a>
          <a class="developer-overview-metric" href="#developer-alerts"><small>تنبيهات جديدة</small><strong>${developerAlertRecordsLoaded ? activeNewAlertCount : '—'}</strong></a>
        </div>
              </section>
      <nav class="developer-command-nav" aria-label="أقسام لوحة المطور">
        <div class="developer-command-nav-heading"><div><strong>مركز القيادة</strong><small>اختر القسم الذي تريد إدارته</small></div><span class="developer-command-live"><i></i> لوحة التحكم</span></div>
        <div class="developer-command-grid">
          <button type="button" data-developer-section="overview" class="is-active" aria-pressed="true" onclick="setDeveloperSection('overview')"><span class="developer-command-icon">⌂</span><span><strong>نظرة عامة</strong><small>التنبيهات والأنماط</small></span></button>
          <button type="button" data-developer-section="system" aria-pressed="false" onclick="setDeveloperSection('system')"><span class="developer-command-icon">◈</span><span><strong>النظام والخادم</strong><small>الحالة والاستقرار</small></span></button>
          <button type="button" data-developer-section="ai" aria-pressed="false" onclick="setDeveloperSection('ai')"><span class="developer-command-icon">✧</span><span><strong>الذكاء الاصطناعي والبحث</strong><small>المزوّد والبحث المباشر</small></span></button>
          <button type="button" data-developer-section="diagnostics" aria-pressed="false" onclick="setDeveloperSection('diagnostics')"><span class="developer-command-icon">⌁</span><span><strong>التشخيص والسجلات</strong><small>الأخطاء والأداء والأحداث</small></span></button>
          <button type="button" data-developer-section="feedback" aria-pressed="false" onclick="setDeveloperSection('feedback')"><span class="developer-command-icon">✉</span><span><strong>الاقتراحات والبلاغات</strong><small>رسائل المستخدمين</small></span></button>
          <button type="button" data-developer-section="limits" aria-pressed="false" onclick="setDeveloperSection('limits')"><span class="developer-command-icon">▤</span><span><strong>حدود الاستخدام</strong><small>الملفات ورسائل الزوار</small></span></button>
        </div>
      </nav>
      
      <section class="developer-command-overview" id="developer-command-overview">
        <div class="developer-command-hero">
          <div class="developer-command-hero-copy">
            <span class="developer-command-kicker">KELMA AI · SYSTEM INTELLIGENCE</span>
            <h2>${overviewLabel}</h2>
            <p>${developerDiagnostics?.ok ? 'آخر قراءة فعلية من خدمات التطبيق · ' + escapeHtml(checked) : 'تظهر مؤشرات النظام بعد نجاح جلب بيانات التشخيص.'}</p>
          </div>
          <div class="developer-command-orbit" aria-hidden="true"><i></i><b></b><span>AI</span></div>
        </div>
        <div class="developer-command-metrics">
          <article><span>مدة تشغيل الخادم</span><strong>${escapeHtml(uptimeText)}</strong><small>منذ آخر إعادة تشغيل</small></article>
          <article><span>أخطاء الخادم</span><strong>${developerDiagnostics?.ok ? serverErrorCount : '—'}</strong><small>آخر 15 دقيقة</small></article>
          <article><span>إخفاقات مزوّد AI</span><strong>${developerDiagnostics?.ok ? providerErrorCount : '—'}</strong><small>آخر 15 دقيقة</small></article>
          <article><span>فحوصات مسجلة</span><strong>${developerDiagnostics?.ok ? totalChecksCount : '—'}</strong><small>ضمن السجل المتاح</small></article>
        </div>
        <div class="developer-service-map">
          <div class="developer-service-map-heading"><div><strong>خريطة خدمات كلمة AI</strong><small>حالة الاتصالات التي أبلغ عنها آخر فحص</small></div><span>LIVE STATUS</span></div>
          <div class="developer-service-nodes">
            <div class="developer-service-node ${server.status === 'running' ? 'is-ok' : server.status ? 'is-down' : 'is-unknown'}"><i></i><strong>خادم التطبيق</strong><small>${server.status === 'running' ? 'يعمل' : server.status ? 'غير متاح' : 'غير مختبر'}</small></div>
            <div class="developer-service-node ${ai.status === 'configured' ? 'is-ok' : ai.status === 'not_configured' ? 'is-down' : 'is-unknown'}"><i></i><strong>مزود الذكاء الاصطناعي</strong><small>${ai.status === 'configured' ? 'الإعداد متاح · يحتاج اختبار استجابة' : ai.status === 'not_configured' ? 'غير مهيأ' : 'غير مختبر'}</small></div>
            <div class="developer-service-node ${data.supabase?.authStatus === 'connected' ? 'is-ok' : data.supabase?.authStatus === 'unavailable' ? 'is-down' : 'is-unknown'}"><i></i><strong>المصادقة</strong><small>${data.supabase?.authStatus === 'connected' ? 'متصلة' : data.supabase?.authStatus === 'unavailable' ? 'غير متاحة' : 'غير مختبرة'}</small></div>
            <div class="developer-service-node ${search.status === 'completed' ? 'is-ok' : search.status === 'failed' ? 'is-down' : 'is-unknown'}"><i></i><strong>البحث المباشر</strong><small>${search.status === 'completed' ? 'آخر عملية اكتملت' : search.status === 'failed' ? 'آخر عملية تعثرت' : 'لا توجد حالة مكتملة حديثاً'}</small></div>
          </div>
          <p class="developer-service-map-note">هذه الخريطة تلخص بيانات التشخيص المتاحة، ولا تعني أن كل خدمة تخضع لمراقبة مستمرة في الوقت الحقيقي.</p>
        </div>
        <div class="developer-health-card" data-health-state="${serviceHealthState}">
          <div class="developer-health-heading"><div><strong>مركز صحة النظام</strong><small>${escapeHtml(serviceHealthTitle)} · آخر قراءة: ${escapeHtml(checked)}</small></div>
            <div class="developer-health-actions"><span class="developer-health-total">${serviceHealthCounts.good} ناجحة سابقاً · ${serviceHealthCounts.warning} للمراجعة · ${serviceFreshnessCounts.fresh} حديثة · ${serviceFreshnessCounts.stale} تحتاج تحديثاً · ${serviceFreshnessCounts.unknown} غير مختبرة</span><button type="button" class="primary-button developer-health-refresh" onclick="loadDeveloperDiagnostics()" ${developerDiagnosticsLoading ? 'disabled aria-busy="true"' : ''}>${developerDiagnosticsLoading ? 'جارٍ فحص صحة النظام…' : 'تحديث الفحص'}</button></div></div>
          <div class="developer-health-list">
            ${serviceHealthItems.map(item => '<article class="developer-health-item is-' + item.state + '"><div class="developer-health-item-top"><strong>' + escapeHtml(item.title) + '</strong><span>' + escapeHtml(item.status) + '</span></div><p>' + escapeHtml(item.reason) + '</p><small>آخر تحقق: ' + escapeHtml(item.at) + '</small><small>عمر آخر تحقق: ' + escapeHtml(item.age) + '</small><small class="developer-health-freshness is-' + item.freshnessState + '">حداثة الفحص: ' + escapeHtml(item.freshnessLabel) + '</small></article>').join('')}
          </div>
          <p class="developer-health-note">النجاح السابق يصف نتيجة آخر اختبار ولا يعني أن الفحص حديث. تُعدّ الفحوصات أقدم من 5 دقائق بحاجة إلى تحديث، دون تحويل نجاحها السابق إلى فشل. مزود AI لا يُصنّف ناجحاً إلا بعد اختبار استجابة فعلي.</p>
        </div>
      </section>
      <section class="developer-copilot" id="developer-copilot">
        <div class="developer-copilot-heading"><div><span class="developer-copilot-kicker">SMART DIAGNOSTIC ASSISTANT · PHASE 1</span><h3>المساعد الذكي</h3><p>يفرز الأخطاء والتنبيهات، ويشرح الخدمة المتأثرة والسبب والأثر المحتمل قبل اقتراح الخطوة التالية.</p></div><span class="developer-copilot-mark" aria-hidden="true">✦</span></div>
        ${copilotSummaryMarkup}
        <div class="developer-copilot-body">
          ${!developerDiagnostics?.ok ? '<div class="developer-copilot-empty"><strong>بانتظار بيانات التشخيص</strong><p>حدّث فحص النظام أولاً حتى يتمكن المساعد من تحليل المؤشرات.</p></div>' : copilotInsightsMarkup || '<div class="developer-copilot-empty"><strong>لا توجد مؤشرات كافية للتحليل</strong><p>لم تتوفر بيانات تسمح باستخلاص توصيات موثوقة حالياً.</p></div>'}
        </div>
        <div class="developer-copilot-footer"><span>تحليل نتائج المصدر وتجهيز تقرير الإصلاح · لا كتابة على GitHub في الوضع الحالي.</span><div class="developer-copilot-actions"><button type="button" class="primary-button" onclick="loadDeveloperDiagnostics()" ${developerDiagnosticsLoading ? 'disabled aria-busy="true"' : ''}>${developerDiagnosticsLoading ? 'جارٍ تحديث التحليل…' : 'تحديث التحليل'}</button></div></div>${renderDeveloperRepairTokenCheckMarkup()}${renderDeveloperRepairWriteCheckMarkup()}${renderDeveloperCodeScanMarkup()}${renderDeveloperRepairReportMarkup()}
      </section>
      ${renderDeveloperFeedbackBox()}
      <section class="settings-group developer-early-group" id="developer-early-warning">
        <div class="settings-group-heading"><strong>مركز اكتشاف المشكلات الاستباقي</strong><small>${developerDiagnostics?.ok ? earlyWarningSignals.length + ' إشارات للمتابعة' : 'بانتظار الفحص'}</small></div>
        <div class="developer-search-refresh-row">
          <button type="button" class="primary-button" onclick="loadDeveloperDiagnostics()" ${developerDiagnosticsLoading ? 'disabled' : ''}>${developerDiagnosticsLoading ? 'جارٍ تحديث الفحص…' : 'تحديث الفحص'}</button>
        </div>
        <div class="developer-early-panel">${earlyWarningMarkup}</div>
        ${earlyWarningHistoryMarkup}
        <p class="developer-early-note">هذه مؤشرات اتجاهية مبنية على آخر الفحوصات المتاحة، وليست تنبؤاً مؤكداً أو مراقبة مستمرة. قد تتغير بعد تحديث التشخيص.</p>
      </section>
      <section class="settings-group developer-alerts-group" id="developer-alerts">
        <div class="settings-group-heading"><strong>مركز التنبيهات الذكي</strong><small>${developerDiagnostics?.ok ? "آخر تحديث: " + escapeHtml(checked) : "بانتظار بيانات التشخيص"}</small></div>
        <div class="developer-alerts-panel">
          <div class="developer-alerts-summary">
            <div><strong>${developerDiagnostics?.ok ? developerAlerts.length : "—"}</strong><span>إجمالي التنبيهات</span></div>
            <div class="is-high"><strong>${developerDiagnostics?.ok ? developerAlertCounts.high : "—"}</strong><span>عالية</span></div>
            <div class="is-medium"><strong>${developerDiagnostics?.ok ? developerAlertCounts.medium : "—"}</strong><span>تحتاج متابعة</span></div>
            <div class="is-info"><strong>${developerDiagnostics?.ok ? developerAlertCounts.info : "—"}</strong><span>معلوماتية</span></div>
            <div class="is-new"><strong>${developerAlertRecordsLoaded ? activeNewAlertCount : "—"}</strong><span>جديدة غير معالجة</span></div>
          </div>
          <div class="developer-alerts-list">
            ${!developerDiagnostics?.ok ? '<div class="developer-alerts-empty"><strong>لا توجد بيانات كافية حتى الآن</strong><p>حدّث فحص النظام لعرض التنبيهات المبنية على المؤشرات الفعلية.</p></div>' : developerAlerts.length ? developerAlertsMarkup : '<div class="developer-alerts-empty is-clear"><span aria-hidden="true">✓</span><strong>لا توجد تنبيهات حالياً</strong><p>لم ترصد المؤشرات المتاحة حالات تتجاوز عتبات التنبيه المحددة.</p></div>'}
          </div>
          ${developerAlertStatsMarkup}
          <div class="developer-alert-management">
            <div class="developer-alert-management-heading"><div><strong>متابعة التنبيهات المحفوظة</strong><span>${developerAlertRecordsLoaded ? developerAlertRecords.length + ' سجل محفوظ' : 'جارٍ تحميل السجل…'}</span></div><button type="button" class="developer-alert-test-create" onclick="createDeveloperTestAlert()" ${developerAlertUpdatingKey ? 'disabled' : ''}>＋ إنشاء تنبيه تجريبي</button></div>
            ${developerAlertSyncError ? '<p class="developer-alert-sync-error">' + escapeHtml(developerAlertSyncError) + '</p>' : ''}
            <div class="developer-alert-records-toolbar">
              <input type="search" data-alert-search placeholder="ابحث في التنبيهات المحفوظة…" aria-label="البحث في التنبيهات المحفوظة" oninput="filterDeveloperAlertRecords()">
              <select data-alert-status-filter aria-label="تصفية حسب حالة التنبيه" onchange="filterDeveloperAlertRecords()"><option value="all">كل الحالات</option><option value="new">جديدة</option><option value="reviewing">قيد المتابعة</option><option value="resolved">تمت المعالجة</option></select>
              <select data-alert-priority-filter aria-label="تصفية حسب أولوية التنبيه" onchange="filterDeveloperAlertRecords()"><option value="all">كل الأولويات</option><option value="high">عالية</option><option value="medium">متوسطة</option><option value="info">معلوماتية</option></select>
              <select data-alert-sort aria-label="ترتيب التنبيهات" onchange="sortDeveloperAlertRecords()"><option value="newest">الأحدث أولاً</option><option value="oldest">الأقدم أولاً</option><option value="priority">الأولوية الأعلى</option><option value="unresolved">غير المعالجة أولاً</option></select>
              <span data-alert-filter-count>${developerAlertRecords.length} سجل</span>
              <button type="button" class="developer-alert-filter-reset" onclick="exportDeveloperAlertRecords()">تصدير النتائج JSON</button><button type="button" class="developer-alert-filter-reset" onclick="resetDeveloperAlertFilters()">مسح الفلاتر</button>
            </div>
            <div class="developer-alert-records">${developerAlertManagementMarkup}</div>
            <div class="developer-alert-filter-empty" data-alert-filter-empty hidden>
              <strong>لا توجد تنبيهات مطابقة</strong>
              <span>جرّب تغيير كلمات البحث أو حالة التنبيه أو أولويته.</span>
              <button type="button" onclick="resetDeveloperAlertFilters()">عرض جميع التنبيهات</button>
            </div>
          </div>
          <p class="developer-alerts-footnote">تُحفظ الحالات وتغييراتها في قاعدة البيانات. التنبيهات للقراءة والتوجيه فقط؛ لا تنفّذ تغييرات تلقائية على الخادم ولا تعرض بيانات المستخدمين أو أسرار الخدمات.</p>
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
        <div class="settings-group-heading developer-system-heading"><div><strong>حالة النظام</strong><small>آخر فحص: ${escapeHtml(checked)}</small></div><button type="button" class="primary-button developer-health-refresh" onclick="loadDeveloperDiagnostics()" ${developerDiagnosticsLoading ? 'disabled aria-busy="true"' : ''}>${developerDiagnosticsLoading ? 'جارٍ تحديث الفحص…' : '<span aria-hidden="true">↻</span> تحديث الفحص'}</button></div>
        <div class="settings-card">
          <div class="settings-preference-row"><div><strong>خادم التطبيق</strong><p>${escapeHtml(server.status === 'running' ? 'الخادم يعمل ويستجيب' : (server.status ? 'الخادم غير متاح' : 'لم يتم اختباره بعد'))}</p></div>${statusPill(server.status === 'running','يعمل',server.status ? 'متعطل' : 'غير مختبر')}</div>
          <div class="settings-preference-row"><div><strong>خدمة الذكاء الاصطناعي</strong><p>${escapeHtml(ai.status === 'configured' ? 'تم إعداد مزود ذكاء اصطناعي؛ الإعداد لا يثبت نجاح الاستجابة' : (ai.status === 'not_configured' ? 'لم يتم إعداد مزود ذكاء اصطناعي' : 'لم يتم التحقق بعد'))}</p></div>${statusPill(ai.status === 'configured', 'الإعداد مكتمل', ai.status === 'not_configured' ? 'غير مهيأة' : 'غير مختبرة')}</div>
          <div class="settings-preference-row"><div><strong>خدمة الحسابات وقاعدة المصادقة</strong><p>${escapeHtml(data.supabase?.authStatus === 'connected' ? 'اتصال خدمة المصادقة ناجح' : (data.supabase?.authStatus === 'unavailable' ? 'تعذر الاتصال بخدمة المصادقة' : 'لم يتم التحقق بعد'))}</p></div>${statusPill(data.supabase?.authStatus === 'connected', 'متصلة', data.supabase?.authStatus === 'unavailable' ? 'متعذرة' : 'غير مختبرة')}</div>
          ${developerDiagnostics?.ok === false ? '<p class="settings-note">' + escapeHtml(developerDiagnostics.error || 'حدث خطأ أثناء الفحص.') + '</p>' : ''}
          ${developerDiagnosticsLoading ? '<p class="settings-note">جارٍ تحديث بيانات التشخيص…</p>' : ''}

        </div>
      </section>
      <section class="settings-group" id="developer-search">
        <div class="settings-group-heading"><strong>اختبارات مزوّدي الذكاء الاصطناعي</strong><small>اختبارات الاستجابة والانتقال والاستعادة للمزوّد الأساسي والاحتياطي</small></div>
        <div class="settings-card developer-provider-test-card">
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
            <div class="developer-ai-test-copy"><strong>اختبار العودة من Groq إلى Gemini</strong><small>يحاكي تعذّر Gemini ثم يختبر نجاح Groq، وبعدها يحاكي استعادة Gemini في الطلب التالي. لا يغيّر إعدادات المزوّدين أو محادثات المستخدمين، ويستهلك طلباً تجريبياً واحداً من Groq.</small></div>
            <button type="button" class="primary-button" onclick="runDeveloperProviderRecoveryTest()" ${developerProviderRecoveryTestLoading ? 'disabled' : ''}>${developerProviderRecoveryTestLoading ? 'جارٍ اختبار الاستعادة…' : 'اختبار العودة إلى Gemini'}</button>
            ${developerProviderRecoveryTestResult ? (developerProviderRecoveryTestResult.success ? '<p class="developer-ai-test-result is-success">نجح الاختبار · Groq: ' + escapeHtml(developerProviderRecoveryTestResult.fallbackModel || 'غير محدد') + ' ثم عودة Gemini: ' + escapeHtml(developerProviderRecoveryTestResult.recoveryModel || 'غير محدد') + ' · ' + escapeHtml(String(developerProviderRecoveryTestResult.responseTimeMs)) + ' مللي ثانية · ' + escapeHtml(new Date(developerProviderRecoveryTestResult.testedAt).toLocaleString('ar-JO')) + '</p>' : '<p class="developer-ai-test-result is-error">' + escapeHtml(developerProviderRecoveryTestResult.error || 'فشل اختبار الاستعادة') + '</p>') : ''}
          </div>
          <div class="developer-ai-test">
            <div class="developer-ai-test-copy"><strong>اختبار سلسلة Gemini إلى Groq</strong><small>يشغّل محرك الاحتياط نفسه المستخدم في المحادثات، مع محاكاة فشل نموذجي Gemini داخل الاختبار فقط ثم التحقق من الانتقال إلى Groq. لا يستدعي Gemini أو OpenRouter ولا يغيّر مسار المستخدمين. يستهلك طلباً واحداً من Groq.</small></div>
            <button type="button" class="primary-button" onclick="runDeveloperGroqFallbackTest()" ${developerGroqFallbackTestLoading ? 'disabled' : ''}>${developerGroqFallbackTestLoading ? 'جارٍ اختبار الانتقال…' : 'اختبار الانتقال إلى Groq'}</button>
            ${developerGroqFallbackTestResult ? (developerGroqFallbackTestResult.success ? '<p class="developer-ai-test-result is-success">نجح اختبار الانتقال بعد محاكاة تعذّر Gemini · Groq: ' + escapeHtml(developerGroqFallbackTestResult.model || 'غير محدد') + ' · ' + escapeHtml(String(developerGroqFallbackTestResult.responseTimeMs)) + ' مللي ثانية · ' + escapeHtml(new Date(developerGroqFallbackTestResult.testedAt).toLocaleString('ar-JO')) + '</p>' : '<p class="developer-ai-test-result is-error">' + escapeHtml(developerGroqFallbackTestResult.error || 'فشل اختبار الانتقال') + '</p>') : ''}
          </div>
        </div>
        <div class="settings-group-heading"><strong>لقطة المراقبة اللحظية للبحث</strong><small>تعرض آخر عملية من ذاكرة الخادم؛ وقد تُصفّر عند إعادة تشغيله.</small></div>
        <div class="settings-card">
          <div class="developer-search-refresh-row">
            <button type="button" class="primary-button" onclick="loadDeveloperDiagnostics()" ${developerDiagnosticsLoading ? 'disabled' : ''}>${developerDiagnosticsLoading ? 'جارٍ تحديث الفحص…' : 'تحديث الفحص'}</button>
          </div>
          <div class="settings-preference-row"><div><strong>آخر بحث ناجح في الذاكرة</strong><p>${search.lastSuccessfulAt ? escapeHtml(new Date(search.lastSuccessfulAt).toLocaleString('ar-JO')) : 'لا توجد لقطة بحث ناجح متاحة حالياً في ذاكرة الخادم'}</p></div>${statusPill(Boolean(search.lastSuccessfulAt), 'مسجل', 'غير متاح')}</div>
          <div class="settings-preference-row"><div><strong>آخر بحث فاشل في الذاكرة</strong><p>${search.failedAt ? escapeHtml(new Date(search.failedAt).toLocaleString('ar-JO')) : 'لا توجد لقطة إخفاق متاحة حالياً في ذاكرة الخادم'}${search.failedAt && search.failureType ? ' · ' + escapeHtml(searchFailureLabel || 'سبب الإخفاق غير محدد') : ''}</p></div>${statusPill(Boolean(search.failedAt), 'إخفاق مسجل', 'لا يوجد إخفاق')}</div>
          <div class="settings-preference-row"><div><strong>حالة بيانات البحث</strong><p>${escapeHtml(searchStatusLabel)}${searchAvailable ? ' · آخر تحديث: ' + escapeHtml(new Date(search.recordedAt).toLocaleString('ar-JO')) : ' · لا يعني ذلك أن خدمة البحث متعطلة؛ تظهر المقاييس بعد اكتمال مرحلة جمع النتائج.'}</p></div>${statusPill(search.status === 'completed', 'مكتملة', search.status === 'failed' ? 'فشلت' : (search.status === 'running' || search.status === 'processing' ? 'قيد التنفيذ' : 'غير مختبرة'))}</div>
          <div class="settings-preference-row"><div><strong>مرحلة البحث</strong><p>${escapeHtml(searchStageLabel)}</p></div>${statusPill(search.status === 'completed', 'اكتملت', search.status === 'failed' ? 'متوقفة' : (search.status === 'running' || search.status === 'processing' ? 'تعمل' : 'غير متاحة'))}</div>
          ${useDurableSearch ? '<p class="settings-note">المقاييس المعروضة أدناه مسترجعة من آخر عملية محفوظة في قاعدة البيانات؛ لقطة الذاكرة اللحظية غير متاحة حالياً.</p>' : ''}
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
            const stageCounts = 'مرتبة ' + formatSearchCount(item.ranked) + ' · متحققة ' + formatSearchCount(item.validated) + ' · مختارة ' + formatSearchCount(item.selected) + ' · المدة ' + (Number.isFinite(Number(item.duration_ms ?? item.durationMs)) ? (Number(item.duration_ms ?? item.durationMs) / 1000).toFixed(1) + ' ث' : 'غير متاحة');
            const dropStage = item.failed ? 'تعذّر تنفيذ المسار' : Number(item.returned || 0) === 0 ? 'لم يستلم نتائج' : typeof item.ranked !== 'number' || typeof item.validated !== 'number' || typeof item.selected !== 'number' ? 'تفاصيل المراحل غير متاحة' : Number(item.selected) > 0 ? 'ساهم في النتائج النهائية' : Number(item.ranked) === 0 ? 'توقّف قبل الترتيب' : Number(item.validated) === 0 ? 'لم يجتز التحقق' : 'اجتاز التحقق ولم يدخل الاختيار النهائي';
            return '<div><span>' + escapeHtml(searchLaneLabels[laneName] || laneName) + ' · ' + laneStatus + '<small class="settings-help-text">' + stageCounts + '</small><small class="settings-help-text">' + dropStage + '</small></span><strong>' + Number(item.returned || 0) + '</strong></div>';
          }).join('') + '</div>' : ''}
          <div class="settings-preference-row"><div><strong>محلل كفاءة مسارات البحث</strong><p>قراءة تفسيرية لنتائج آخر عملية مكتملة؛ لا تغيّر إعدادات البحث أو ترتيب النتائج.</p></div></div>
          <div class="developer-copilot-insights">${searchRouteAnalysisMarkup}</div>
          <p class="settings-note">تُقاس مدة كل مسار من بداية طلبه حتى اكتماله. تظهر هذه البيانات في عمليات البحث الجديدة فقط؛ السجلات الأقدم لا تحتوي على توقيت منفصل للمسارات. المدة تشمل انتظار مزودي البحث ولا تعني وحدها وجود هدر.</p>
          <div class="settings-preference-row"><div><strong>السجل الدائم لعمليات البحث</strong><p>مصدر مستقل عن ذاكرة الخادم: تُسترجع العمليات المحفوظة من قاعدة البيانات وتبقى بعد إعادة التشغيل. تعرض المقارنة آخر 10 عمليات، دون حفظ أسئلة البحث أو الروابط أو محتوى الصفحات.</p></div></div>
          <div class="developer-copilot-insights">${searchHistoryMarkup}</div>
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
          <p class="settings-note">المقاييس والناشرون والاستبعادات أعلاه تخص لقطة آخر عملية بحث في ذاكرة الخادم فقط، وليست جزءاً من السجل الدائم. قد تختفي هذه اللقطة عند إعادة التشغيل؛ أما سجل العمليات المحفوظ في قاعدة البيانات فيبقى متاحاً بصورة مستقلة. لا تعرض هذه اللوحة أسئلة البحث أو روابط المصادر أو محتوى الصفحات.</p>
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
        <div class="settings-group-heading"><strong>ملخص الأداء</strong><small>تحليل مدة تنفيذ الفحوصات المحفوظة تاريخياً</small></div>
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

      <section class="settings-group" id="developer-time-machine">\n        <div class="settings-group-heading"><strong>السجل الزمني الذكي</strong><small>سجل دائم للأحداث والفحوصات والأخطاء</small><p class="settings-note">${data.historyAvailable ? 'تُحفظ السجلات في قاعدة البيانات وتبقى بعد إعادة تشغيل الخادم. المعروض أحدث 40 سجلاً من أصل ' + escapeHtml(String(data.historyCount || 0)) + ' سجل مسترجع (بحد أقصى 500 سجل).' : 'التخزين الدائم غير متاح حالياً؛ يعرض النظام البيانات المؤقتة إن وجدت. تحقق من إعداد مفتاح قاعدة البيانات على الخادم.'}</p><p class="settings-note">${data.renderIntegration?.status === 'connected' ? 'ربط Render API نشط · تمت مطابقة ' + escapeHtml(String(data.renderIntegration.matchedCount || 0)) + ' حدث بدء تشغيل مع أحداث المنصة.' : data.renderIntegration?.status === 'not_configured' ? 'تصنيف أسباب التشغيل ينتظر إضافة RENDER_API_KEY إلى متغيرات الخادم السرية في Render.' : 'تعذر التحقق من أحداث Render حالياً؛ ستبقى أسباب التشغيل غير محددة بدلاً من التخمين.'}</p></div>\n        <div class="developer-diagnostic-tools developer-history-toolbar">
          <label class="developer-diagnostic-search"><span class="sr-only">البحث في السجل الزمني</span><input type="search" data-dev-history-search placeholder="ابحث في الأحداث والفحوصات والأخطاء…" autocomplete="off"></label>
          <select data-dev-history-kind aria-label="نوع السجل"><option value="all">كل الأنواع</option><option value="event">الأحداث</option><option value="check">الفحوصات</option><option value="error">الأخطاء</option></select>
          <label class="developer-history-date"><span>من</span><input type="date" data-dev-history-from aria-label="من تاريخ"></label>
          <label class="developer-history-date"><span>إلى</span><input type="date" data-dev-history-to aria-label="إلى تاريخ"></label>
          <button type="button" class="developer-history-export" onclick="exportDeveloperTimeline()">تصدير السجل JSON</button>
        </div>\n        <p class="developer-diagnostic-count" data-dev-history-count>${timelineItems.length} سجل معروض</p>\n        <div class="developer-timeline">${timelineMarkup}</div>\n        <p class="settings-note developer-diagnostic-empty" data-dev-history-empty hidden>لا توجد نتائج تطابق البحث.</p>\n      </section>\n      <section class="settings-group" id="developer-history">
        <div class="settings-group-heading"><strong>سجل الفحوصات</strong><small>الفحوصات المحفوظة تاريخياً</small><p class="settings-note">«جاهزية الخدمات الأساسية» تتحقق من اتصال Supabase Auth ووجود إعداد لمزوّد AI فقط. لا تعني أن المزوّد أجاب بنجاح؛ لذلك يُعرض اختبار الذكاء الاصطناعي الفعلي كسجل مستقل.</p></div>
        <div class="settings-card developer-check-history">
          ${displayChecks.length ? displayChecks.map(item => '<div class="developer-check-row"><div class="developer-check-copy"><strong>' + escapeHtml(item.type || 'فحص النظام') + '</strong><small>' + escapeHtml(item.at ? new Date(item.at).toLocaleString('ar-JO') : 'وقت غير متاح') + '</small></div><div class="developer-check-meta"><span class="developer-check-status ' + (item.success ? 'is-success' : 'is-error') + '">' + (item.success ? 'ناجح' : 'فشل') + '</span><small>' + escapeHtml(String(item.responseTimeMs ?? 0)) + ' مللي ثانية</small></div></div>').join('') : '<p class="settings-note">لا توجد فحوصات محفوظة بعد. شغّل فحص جاهزية الخدمات أو اختبار الذكاء الاصطناعي لبدء السجل.</p>'}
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

function openAgency() { go('agency'); }

function agencyStatusLabel(value) {
  const labels = { completed: 'مكتملة', partial: 'مكتملة جزئياً', failed: 'فشلت', blocked: 'متوقفة' };
  return labels[String(value || '').toLowerCase()] || String(value || 'غير محدد');
}

function renderAgencyPage() {
  const specialists = [
    { id: 'researcher', name: 'باحث المعلومات', detail: 'جمع المعرفة وترتيب المصادر والمفاهيم.' },
    { id: 'analyst', name: 'محلل البيانات والأعمال', detail: 'تحليل المعطيات واستخلاص النتائج.' },
    { id: 'developer', name: 'مهندس البرمجيات', detail: 'حل المشكلات التقنية وتصميم الحلول البرمجية.' },
    { id: 'designer', name: 'المصمم الإبداعي', detail: 'اقتراح التجارب والأفكار والاتجاهات البصرية.' },
    { id: 'writer', name: 'كاتب المحتوى', detail: 'صياغة النصوص والخطط والمحتوى.' },
    { id: 'finance', name: 'المحلل المالي', detail: 'تنظيم الحسابات والتقديرات والسيناريوهات.' },
    { id: 'teacher', name: 'المعلم الذكي', detail: 'شرح المفاهيم وبناء خطوات تعلم واضحة.' },
    { id: 'security_reviewer', name: 'مراجع الأمان', detail: 'مراجعة المخاطر والضوابط الأمنية.' },
    { id: 'project_manager', name: 'مدير المشاريع', detail: 'تقسيم العمل ومتابعة المهام والنتائج.' }
  ];
  const cards = specialists.map(agent => '<article class="agency-agent-card"><span class="agency-agent-mark">✦</span><div><strong>' + escapeHtml(agent.name) + '</strong><p>' + escapeHtml(agent.detail) + '</p></div></article>').join('');
  const result = agencyResult;
  const resultItems = Array.isArray(result?.results) ? result.results : [];
  const counts = result?.summary && typeof result.summary === 'object' ? result.summary : {};
  const summaryText = result?.summary ? (Number(counts.completed || 0) + ' من ' + Number(counts.total || resultItems.length) + ' مهام اكتملت · ' + Number(counts.failed || 0) + ' فشلت · ' + Number(counts.blocked || 0) + ' متوقفة') : '';
  const resultMarkup = result ? '<section class="agency-result-panel" aria-live="polite"><div class="agency-result-heading"><div><span class="agency-eyebrow">تقرير الفريق</span><h2>نتيجة تنفيذ الوكالة</h2></div><span class="agency-status-pill">' + escapeHtml(agencyStatusLabel(result.status || 'completed')) + '</span></div>'
    + (result.finalAnswer ? '<div class="agency-final-answer"><h3>الخلاصة النهائية</h3><div class="agency-output-text">' + escapeHtml(result.finalAnswer) + '</div></div>' : '')
    + (summaryText ? '<p class="agency-summary-text">' + escapeHtml(summaryText) + '</p>' : '')
    + '<div class="agency-task-results">' + resultItems.map(item => '<article class="agency-task-result"><div><strong>' + escapeHtml(item.title || item.agentId || 'مهمة') + '</strong><span>' + escapeHtml(agencyStatusLabel(item.status || '')) + '</span></div>' + (item.output ? '<p class="agency-output-text">' + escapeHtml(item.output) + '</p>' : item.errorCode ? '<p>' + escapeHtml(item.errorCode) + '</p>' : '') + '</article>').join('') + '</div></section>' : '';
  return '<main class="standard-page agency-page" dir="rtl"><header class="agency-page-heading"><button class="agency-back-button" type="button" onclick="goBack()" aria-label="رجوع">←</button><div><span class="agency-eyebrow">KELMA AI · TEAM WORKSPACE</span><h1>وكالة المساعدين الذكية</h1><p>مدير عام يوزّع المهمة على مساعدين متخصصين ثم يجمع النتائج في إجابة واحدة.</p></div></header>'
    + '<section class="agency-intro-panel"><div class="agency-intro-symbol">✦</div><div><strong>فريق واحد، تخصصات متعددة</strong><p>اكتب هدفك بوضوح، وسيضع المدير خطة عمل ويختار المساعدين المناسبين وينسّق مخرجاتهم.</p></div></section>'
    + '<section class="agency-compose-panel"><label for="agencyGoalInput">ما المهمة التي تريد من الوكالة إنجازها؟</label><textarea id="agencyGoalInput" maxlength="3000" rows="5" oninput="agencyGoal=this.value" placeholder="مثال: أعد خطة إطلاق منتج رقمي، حلّل الجمهور والتكاليف، واقترح مراحل التنفيذ...">' + escapeHtml(agencyGoal) + '</textarea><div class="agency-compose-footer"><span>حتى 3000 حرف · قد يستغرق التنفيذ بعض الوقت</span><div>'
    + (agencyBusy ? '<button type="button" class="agency-cancel-button" onclick="cancelAgentAgency()">إيقاف التنفيذ</button>' : '')
    + '<button type="button" class="primary-button agency-run-button" onclick="runAgentAgency()" ' + (agencyBusy ? 'disabled' : '') + '>' + (agencyBusy ? 'جارٍ تنسيق الفريق…' : 'تشغيل الوكالة') + '</button></div></div>'
    + (agencyBusy ? '<div class="agency-progress" role="status"><span></span><p>المدير العام يخطط للمهمة، ثم يوزعها على المساعدين ويجمع النتائج. لا تغلق الصفحة أثناء التنفيذ.</p></div>' : '')
    + (agencyError ? '<p class="agency-error" role="alert">' + escapeHtml(agencyError) + '</p>' : '') + '</section>'
    + '<section class="agency-team-section"><div class="agency-section-heading"><div><span class="agency-eyebrow">SPECIALIST TEAM</span><h2>أعضاء الوكالة</h2></div><span>9 تخصصات</span></div><div class="agency-agent-grid">' + cards + '</div></section>'
    + resultMarkup + '<p class="agency-safety-note">حدود التشغيل الحالية: حتى 3 مهام متخصصة في الطلب، وبحد أقصى مساعدَين يعملان بالتوازي. الوكالة حالياً تنشئ مخرجات نصية فقط؛ لا تتصفح المواقع ولا ترسل رسائل ولا تنفذ تغييرات خارجية.</p></main>';
}

async function runAgentAgency() {
  if (agencyBusy) return;
  const field = document.getElementById('agencyGoalInput');
  agencyGoal = String(field?.value ?? agencyGoal).trim();
  if (!agencyGoal) { showNotice('اكتب المهمة التي تريد من الوكالة إنجازها أولاً.'); return; }
  if (agencyGoal.length > 3000) { showNotice('يجب ألا يتجاوز وصف المهمة 3000 حرف.'); return; }
  agencyBusy = true; agencyError = ''; agencyResult = null;
  const controller = new AbortController(); agencyController = controller;
  render();
  const deadline = setTimeout(() => controller.abort(), 155000);
  try {
    const headers = await getApiAuthHeaders({ 'Content-Type': 'application/json' });
    const response = await fetch(window.location.origin + '/api/agency/execute', {
      method: 'POST', headers, cache: 'no-store', signal: controller.signal,
      body: JSON.stringify({ goal: agencyGoal })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'تعذر تشغيل الوكالة.');
    agencyResult = payload.agency || null;
    if (!agencyResult) throw new Error('وصل رد غير مكتمل من خدمة الوكالة.');
    syncGuestQuotaFromResponse(response);
  } catch (error) {
    agencyError = error?.name === 'AbortError' ? 'تم إيقاف التنفيذ أو تجاوز الحد الزمني. يمكنك المحاولة مجدداً.' : (error.message || 'تعذر الاتصال بوكالة المساعدين.');
  } finally {
    clearTimeout(deadline); agencyBusy = false; agencyController = null;
    if (page === 'agency') render();
  }
}

function cancelAgentAgency() {
  if (agencyController) agencyController.abort();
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

    case 'agency':
      content = renderAgencyPage();
      break;

    case 'trading':
      if (typeof window.renderTradingPage !== 'function') {
        throw new Error('تعذر تحميل واجهة مركز التداول: الدالة window.renderTradingPage غير متاحة. تحقق من تحميل trading/trading-center.js.');
      }
      content = window.renderTradingPage();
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
  if (page === 'trading') {
    updateTradingQuote();
    if (typeof window.loadTradingAccount === 'function') window.loadTradingAccount();
  }
  if (page === 'developer') setDeveloperSection(developerActiveSection);
  if (page === 'developer' && isDeveloperAdmin && !developerDiagnostics && !developerDiagnosticsLoading) loadDeveloperDiagnostics();
  if (page === 'developer' && isDeveloperAdmin && developerPanelToken && !developerFeedback && !developerFeedbackLoading) loadDeveloperFeedback();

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
              <strong>حدث خطأ أثناء عرض ${page === 'trading' ? 'مركز التداول' : 'التطبيق'}</strong>
              <p>${page === 'trading' ? 'تفاصيل الخطأ التشخيصية:' : 'اضغط الزر لإعادة تحميل التطبيق.'}</p>
              ${page === 'trading' ? '<pre id="trading-render-error" dir="ltr" style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;color:var(--muted)"></pre>' : ''}
            </div>
            <button class="primary-button"
              onclick="location.reload()">
              إعادة التحميل
            </button>
          </div>
        </main>
      `;
      if (page === 'trading') {
        const detail = document.getElementById('trading-render-error');
        if (detail) detail.textContent = String(error && error.message || error || 'Unknown rendering error');
      }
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
function restoreSidebarConversationPopover(menu) {
  if (!(menu instanceof HTMLDetailsElement)) return;
  const popover = menu._kelmaPopover || menu.querySelector('.sidebar-item-menu-popover');
  const marker = menu._kelmaPopoverHome;
  if (popover && marker && marker.parentNode) {
    marker.parentNode.insertBefore(popover, marker);
    marker.remove();
  } else if (popover && !marker?.parentNode) {
    popover.remove();
  }
  if (popover) popover.removeAttribute('style');
  menu._kelmaPopoverHome = null;
  menu._kelmaPopover = null;
}

function closeSidebarConversationMenus(except = null) {
  document.querySelectorAll('.sidebar-item-menu[open]').forEach(menu => {
    if (menu === except) return;
    menu.open = false;
    restoreSidebarConversationPopover(menu);
  });
}

function openSidebarConversationMenu(menu) {
  const popover = menu.querySelector(':scope > .sidebar-item-menu-popover');
  const summary = menu.querySelector(':scope > summary');
  if (!popover || !summary) return;
  const marker = document.createComment('kelma-menu-position');
  popover.parentNode.insertBefore(marker, popover);
  menu._kelmaPopoverHome = marker;
  menu._kelmaPopover = popover;
  menu.open = true;
  // Place the menu at the document root, outside every transformed/scrolling
  // app and sidebar stacking context.
  document.documentElement.appendChild(popover);

  requestAnimationFrame(() => {
    if (!menu.isConnected || !menu.open || !popover.isConnected) return;
    const rect = summary.getBoundingClientRect();
    const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const style = getComputedStyle(menu);
    const gap = 7;

    Object.assign(popover.style, {
      position: 'fixed',
      display: 'flex',
      visibility: 'hidden',
      zIndex: '2147483647',
      direction: style.direction,
      fontFamily: style.fontFamily,
      boxSizing: 'border-box',
      maxWidth: Math.max(160, viewportWidth - 16) + 'px',
      maxHeight: Math.max(120, Math.min(viewportHeight - 16, 440)) + 'px',
      overflowY: 'auto',
      overscrollBehavior: 'contain',
      top: '8px',
      bottom: 'auto',
      right: '8px',
      left: 'auto'
    });

    const bounds = popover.getBoundingClientRect();
    const height = Math.min(bounds.height, viewportHeight - 16);
    const width = Math.min(bounds.width, viewportWidth - 16);
    const below = viewportHeight - rect.bottom;
    const above = rect.top;
    const openUp = below < height + gap && above > below;
    const top = Math.max(8, Math.min(
      openUp ? rect.top - height - gap : rect.bottom + gap,
      viewportHeight - height - 8
    ));
    const right = Math.max(8, Math.min(
      viewportWidth - rect.right,
      viewportWidth - width - 8
    ));
    popover.style.top = top + 'px';
    popover.style.right = right + 'px';
    popover.style.visibility = 'visible';
  });
}

// Manage the native <details> menu ourselves to avoid delayed/coalesced toggle
// events leaving multiple portaled menus open at once.
document.addEventListener('click', event => {
  const summary = event.target.closest('.sidebar-item-menu > summary');
  if (summary) {
    event.preventDefault();
    const selectedMenu = summary.parentElement;
    const wasOpen = selectedMenu.open;
    closeSidebarConversationMenus();
    if (!wasOpen) openSidebarConversationMenu(selectedMenu);
    return;
  }

  const actionButton = event.target.closest('.sidebar-item-menu-popover button');
  if (actionButton) {
    const popover = actionButton.closest('.sidebar-item-menu-popover');
    const owner = Array.from(document.querySelectorAll('.sidebar-item-menu'))
      .find(menu => menu._kelmaPopover === popover);
    if (owner) {
      owner.open = false;
      restoreSidebarConversationPopover(owner);
    }
  }
}, true);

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

// ==========================================
async function runDeveloperEarlyWarningLifecycleTest() {
  if (developerEarlyWarningTestLoading) return;
  if (!isDeveloperAdmin || !developerPanelToken) {
    showNotice('افتح لوحة المطوّر وأدخل رمز الحماية أولاً.');
    return;
  }

  developerEarlyWarningTestLoading = true;
  developerEarlyWarningTestResult = null;
  const button = document.querySelector('.developer-early-test-button');
  const resultBox = document.querySelector('[data-early-warning-test-result]');
  if (button) {
    button.disabled = true;
    button.classList.add('is-loading');
    button.textContent = 'جارٍ الاختبار…';
    button.setAttribute('aria-busy', 'true');
  }
  if (resultBox) {
    resultBox.hidden = true;
    resultBox.textContent = '';
  }

  try {
    const headers = await getApiAuthHeaders({ 'X-Developer-Panel-Token': developerPanelToken });
    const response = await fetch(API_URL + '/api/developer/early-warnings/test', {
      method: 'POST', headers, cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 423) {
      developerPanelToken = null;
      developerUnlockError = result.error || 'تم قفل لوحة المطوّر. أدخل الرقم السري مجدداً.';
      page = 'developer-lock';
      developerDiagnostics = null;
      throw new Error(developerUnlockError);
    }
    if (!response.ok) throw new Error(result.error || ('تعذر تنفيذ الاختبار (HTTP ' + response.status + ').'));
    if (result.success !== true || result.cleaned !== true || !Array.isArray(result.stages)) {
      throw new Error('لم يؤكد الخادم اكتمال الاختبار وتنظيف بياناته.');
    }
    developerEarlyWarningTestResult = result;
  } catch (error) {
    developerEarlyWarningTestResult = { success: false, error: error?.message || 'تعذر تنفيذ الاختبار.' };
  } finally {
    developerEarlyWarningTestLoading = false;
    if (button) {
      button.disabled = false;
      button.classList.remove('is-loading');
      button.removeAttribute('aria-busy');
      button.textContent = '▶ بدء الاختبار';
    }
    if (resultBox && page === 'developer' && developerEarlyWarningTestResult) {
      const result = developerEarlyWarningTestResult;
      resultBox.className = 'developer-early-test-result ' + (result.success ? 'is-success' : 'is-error');
      if (result.success) {
        const stages = result.stages.map(stage => '<small>✓ ' + escapeHtml(stage.label) + '</small>').join('');
        resultBox.innerHTML = '<strong>✓ اكتمل الاختبار بنجاح</strong><span>مرات الظهور: ' + Number(result.occurrenceCount || 0) + ' · مرات العودة: ' + Number(result.reappearanceCount || 0) + '</span>' + stages + '<small>تم تنظيف بيانات الاختبار بعد التحقق.</small>';
      } else {
        resultBox.innerHTML = '<strong>تعذر إكمال الاختبار</strong><small>' + escapeHtml(result.error || 'حدث خطأ أثناء الاختبار.') + '</small>';
      }
      resultBox.hidden = false;
    }
    if (page !== 'developer') render();
  }
}

// 28. ربط الأحداث
// ==========================================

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
    restoreSidebarConversationPopover(openItemMenu);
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
    const portaledPopover = menu._kelmaPopover;
    if (!menu.contains(event.target) && !(portaledPopover && portaledPopover.contains(event.target))) {
      menu.open = false;
      restoreSidebarConversationPopover(menu);
    }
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

if (galleryPicker) {
  galleryPicker.addEventListener('change', event => {
    addSelectedFiles(event.target.files);
    galleryPicker.value = '';
  });
}

if (cameraPicker) {
  cameraPicker.addEventListener('change', event => {
    addSelectedFiles(event.target.files);
    cameraPicker.value = '';
  });
}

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
    cleanupExpiredPendingGuestImport();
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
    // If the page was refreshed or the Auth session expired during deletion,
    // continue the already-confirmed operation using its session-scoped capability.
    try {
      const pendingDeletion = window.sessionStorage?.getItem('kelma.accountDeletion.pending.v1');
      if (pendingDeletion) await requestAccountDeletion(null, null);
    } catch (error) {
      console.warn('Pending account deletion resume could not finish:', error);
    }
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
