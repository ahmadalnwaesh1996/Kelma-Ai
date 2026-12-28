/* Kelma AI — standalone Agent Agency screen.
   Additive UI module: does not modify existing app controls or navigation logic. */
(() => {
  'use strict';
  const API_URL = 'https://kelma-ai-test.onrender.com';
  const STYLE_ID = 'kelma-agency-ui-styles';
  const NAV_ID = 'kelma-agency-nav-entry';
  const MODAL_ID = 'kelma-agency-dialog';

  const css = `
    #${MODAL_ID}[hidden]{display:none!important}\n    #${MODAL_ID}{position:fixed;inset:0;z-index:10050;background:rgba(3,8,15,.78);display:grid;place-items:center;padding:16px}
    #${MODAL_ID} .ka-panel{width:min(100%,760px);max-height:min(88dvh,850px);overflow:auto;background:var(--panel,#121a28);border:1px solid var(--line,rgba(166,185,215,.12));border-radius:22px;padding:20px;box-shadow:0 24px 80px #0008}
    #${MODAL_ID} .ka-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}
    #${MODAL_ID} .ka-close{width:40px;height:40px;border-radius:12px;background:var(--panel2,#182235);color:var(--text,#f4f6fc);font-size:22px}
    #${MODAL_ID} .ka-intro{color:var(--muted,#8996ad);line-height:1.8;margin:0 0 16px}
    #${MODAL_ID} .ka-field{width:100%;min-height:120px;resize:vertical;background:#0d1421;border:1px solid var(--line);border-radius:14px;padding:13px;color:var(--text);font:inherit}
    #${MODAL_ID} .ka-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px}
    #${MODAL_ID} .ka-run{background:var(--lime,#c4f52b);color:#10130a;font-weight:800;border-radius:13px;padding:12px 20px;min-height:46px}
    #${MODAL_ID} .ka-run:disabled{opacity:.5}
    #${MODAL_ID} .ka-status{color:var(--muted);font-size:13px}
    #${MODAL_ID} .ka-results{margin-top:18px;display:grid;gap:10px}
    #${MODAL_ID} .ka-task{border:1px solid var(--line);border-radius:14px;padding:12px;background:rgba(255,255,255,.025)}
    #${MODAL_ID} .ka-task strong{display:block;color:var(--text);margin-bottom:5px}
    #${MODAL_ID} .ka-task p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
    #${MODAL_ID} .ka-final{margin-top:16px;padding:15px;border:1px solid rgba(196,245,43,.25);border-radius:15px;background:rgba(196,245,43,.055)}
    #${MODAL_ID} .ka-final h3{margin:0 0 8px;color:var(--lime)}
    #${MODAL_ID} .ka-final p{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}
    #${MODAL_ID} .ka-error{color:#ffaaa3}
    @media(max-width:560px){#${MODAL_ID}{padding:8px}#${MODAL_ID} .ka-panel{padding:15px;border-radius:17px;max-height:94dvh}}
  `;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    })[ch]);
  }

  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }

  function addNavigationEntry() {
    const nav = document.querySelector('#kelmaSidebar .sidebar-primary-nav');
    if (!nav || document.getElementById(NAV_ID)) return;
    const button = document.createElement('button');
    button.id = NAV_ID;
    button.type = 'button';
    button.className = 'sidebar-nav-button';
    button.setAttribute('aria-label', 'وكالة المساعدين');
    button.innerHTML = '<span class="sidebar-nav-icon" aria-hidden="true">✦</span><span>وكالة المساعدين</span>';
    button.addEventListener('click', openDialog);
    nav.appendChild(button);
  }

  function ensureDialog() {
    let dialog = document.getElementById(MODAL_ID);
    if (dialog) return dialog;
    dialog = document.createElement('div');
    dialog.id = MODAL_ID;
    dialog.hidden = true;
    dialog.setAttribute('role', 'presentation');
    dialog.innerHTML = `
      <section class="ka-panel" role="dialog" aria-modal="true" aria-labelledby="ka-title">
        <div class="ka-head"><h2 id="ka-title">وكالة المساعدين الذكية</h2><button class="ka-close" type="button" aria-label="إغلاق">×</button></div>
        <p class="ka-intro">اكتب هدفك، وسيتولى المنسّق تقسيمه إلى مهام وتوجيهها إلى المساعدين المتخصصين ثم جمع النتائج في إجابة واحدة.</p>
        <label for="ka-goal">ما المهمة التي تريد من الوكالة إنجازها؟</label>
        <textarea id="ka-goal" class="ka-field" maxlength="3000" placeholder="مثال: أعد خطة إطلاق منتج رقمي، مع تحليل السوق والمخاطر والتسويق والجدول الزمني."></textarea>
        <div class="ka-actions"><button class="ka-run" type="button">بدء عمل الوكالة</button><span class="ka-status" role="status" aria-live="polite">النتائج مؤقتة ولا تُحفظ في سجل مستقل.</span></div>
        <div class="ka-results" aria-live="polite"></div>
      </section>`;
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('.ka-close')) closeDialog();
    });
    dialog.querySelector('.ka-run').addEventListener('click', runAgency);
    dialog.querySelector('#ka-goal').addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') runAgency();
    });
    document.body.appendChild(dialog);
    return dialog;
  }

  function openDialog() {
    const dialog = ensureDialog();
    dialog.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => dialog.querySelector('#ka-goal')?.focus(), 0);
  }

  function closeDialog() {
    const dialog = document.getElementById(MODAL_ID);
    if (dialog) dialog.hidden = true;
    document.body.style.overflow = '';
  }

  function renderResults(host, agency) {
    const results = Array.isArray(agency.results) ? agency.results : [];
    const taskMarkup = results.map(item => {
      const status = item.status || 'unknown';
      const statusText = status === 'completed' ? 'مكتملة' : status === 'failed' ? 'تعذرت' : status === 'blocked' ? 'متوقفة بسبب اعتماد سابق' : status;
      const detail = item.output || item.error || (item.errorCode ? 'رمز الحالة: ' + item.errorCode : 'لا توجد تفاصيل إضافية.');\n      return '<article class="ka-task"><strong>' + escapeHtml(item.title || item.agent || 'مهمة') + ' · ' + escapeHtml(statusText) + '</strong><p>' + escapeHtml(detail) + '</p></article>';
    }).join('');
    const summary = agency.summary && typeof agency.summary === 'object' ? agency.summary : null;\n    const summaryText = summary ? 'إجمالي المهام: ' + Number(summary.total || 0) + ' · مكتملة: ' + Number(summary.completed || 0) + ' · متعثرة: ' + Number(summary.failed || 0) + ' · متوقفة: ' + Number(summary.blocked || 0) : '';\n    const finalText = typeof agency.finalAnswer === 'string' && agency.finalAnswer.trim() ? agency.finalAnswer : summaryText;
    host.innerHTML = taskMarkup + (finalText ? '<section class="ka-final"><h3>الخلاصة النهائية</h3><p>' + escapeHtml(finalText) + '</p></section>' : '');
    if (!taskMarkup && !finalText) host.innerHTML = '<p>اكتمل الطلب دون محتوى قابل للعرض.</p>';
  }

  async function runAgency() {
    const dialog = ensureDialog();
    const goal = dialog.querySelector('#ka-goal').value.trim();
    const button = dialog.querySelector('.ka-run');
    const status = dialog.querySelector('.ka-status');
    const results = dialog.querySelector('.ka-results');
    if (!goal) { status.textContent = 'اكتب وصف المهمة أولاً.'; return; }
    button.disabled = true;
    status.textContent = 'الوكالة تخطط وتوزّع المهام وتجمع النتائج…';
    results.innerHTML = '';
    try {
      const response = await fetch(API_URL + '/api/agency/execute', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ goal })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'تعذر تنفيذ طلب الوكالة. رمز الاستجابة: ' + response.status);
      const agency = payload.agency || payload;
      renderResults(results, agency);
      status.textContent = 'انتهى التنفيذ. راجع النتائج والخلاصة أدناه.';
    } catch (error) {
      status.innerHTML = '<span class="ka-error">' + escapeHtml(error.message || 'حدث خطأ غير متوقع.') + '</span>';
    } finally {
      button.disabled = false;
    }
  }

  function boot() {
    installStyle();
    addNavigationEntry();
    const observer = new MutationObserver(() => addNavigationEntry());
    observer.observe(document.getElementById('view') || document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
