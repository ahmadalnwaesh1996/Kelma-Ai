"use strict";

(function () {
  const STORAGE_PREFIX = "kelma_trading_paper_v1:";
  const money = value => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Number(value) || 0);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const userKey = () => {
    const id = window.currentSession?.user?.id || window.currentSession?.id || "signed-in";
    return STORAGE_PREFIX + String(id).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  };
  function loadAccount() {
    try {
      const raw = localStorage.getItem(userKey());
      if (!raw) return KelmaPaperPortfolio.createAccount();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || parsed.initialCash !== 10000 || !Array.isArray(parsed.positions) || !Array.isArray(parsed.orders)) return KelmaPaperPortfolio.createAccount();
      return parsed;
    } catch (_) { return KelmaPaperPortfolio.createAccount(); }
  }
  function saveAccount(account) { localStorage.setItem(userKey(), JSON.stringify(account)); }
  function fmtChange(value) { return (value > 0 ? "+" : "") + Number(value).toFixed(2) + "%"; }
  function renderTradingPage() {
    const account = loadAccount();
    const summary = KelmaPaperPortfolio.snapshot(account);
    const quoteRows = KelmaPaperPortfolio.QUOTES.map(item => `
      <button class="ktr-market-row" type="button" onclick="selectTradingAsset('${item.symbol}')">
        <span><b>${escapeHtml(item.symbol)}</b><small>${escapeHtml(item.name)} · ${escapeHtml(item.assetClass)}</small></span>
        <span class="ktr-market-price">${money(item.price)}<small class="${item.changePct >= 0 ? "positive" : "negative"}">${fmtChange(item.changePct)}</small></span>
      </button>`).join("");
    const positionRows = summary.positions.length ? summary.positions.map(item => `
      <div class="ktr-data-row"><span><b>${escapeHtml(item.symbol)}</b><small>${item.quantity} وحدة · متوسط ${money(item.averagePrice)}</small></span><span>${money(item.marketValue)}<small class="${item.unrealizedPnl >= 0 ? "positive" : "negative"}">${money(item.unrealizedPnl)}</small></span></div>`).join("") : '<div class="ktr-empty">لا توجد مراكز مفتوحة بعد. اختر أصلاً وابدأ بمحاكاة أول أمر.</div>';
    const orderRows = summary.orders.length ? summary.orders.slice(0, 8).map(item => `
      <div class="ktr-data-row"><span><b class="${item.side === "buy" ? "positive" : "negative"}">${item.side === "buy" ? "شراء" : "بيع"} · ${escapeHtml(item.symbol)}</b><small>${new Date(item.createdAt).toLocaleString("ar-JO")} · تجريبي</small></span><span>${item.quantity} × ${money(item.price)}<small>رسوم ${money(item.fee)}</small></span></div>`).join("") : '<div class="ktr-empty">سجل الأوامر فارغ.</div>';
    return `
      <main class="standard-page ktr-page" dir="rtl">
        <header class="ktr-heading">
          <button class="ktr-back" type="button" onclick="goBack()" aria-label="رجوع">←</button>
          <div><span class="ktr-eyebrow">KELMA AI · PAPER MARKETS</span><h1>Kelma AI Trading</h1><p>مركز التداول الذكي · بيئة محاكاة تعليمية</p></div>
          <span class="ktr-live-state"><i></i> محاكاة فقط</span>
        </header>
        <div class="ktr-notice"><b>وضع تجريبي محلي</b><span>الأسعار المعروضة افتراضية للعرض وليست أسعار سوق مباشرة. لا يوجد اتصال بوسيط أو تداول حقيقي.</span></div>
        <section class="ktr-metrics">
          <article><small>قيمة المحفظة</small><strong>${money(summary.equity)}</strong><em>الرصيد الافتتاحي ${money(10000)}</em></article>
          <article><small>الرصيد النقدي</small><strong>${money(summary.cash)}</strong><em>متاح للأوامر التجريبية</em></article>
          <article><small>الربح / الخسارة غير المحققة</small><strong class="${summary.unrealizedPnl >= 0 ? "positive" : "negative"}">${money(summary.unrealizedPnl)}</strong><em>تقديري حسب أسعار العرض</em></article>
          <article><small>المراكز المفتوحة</small><strong>${summary.positions.length}</strong><em>من أصل 7 فئات أصول</em></article>
        </section>
        <div class="ktr-grid">
          <section class="ktr-panel ktr-order-panel">
            <div class="ktr-panel-head"><div><h2>تنفيذ أمر تجريبي</h2><p>الموافقة اليدوية هي الوضع الافتراضي</p></div><span class="ktr-pill">PAPER</span></div>
            <div class="ktr-mode-switch">
              <button type="button" class="${account.mode === "manual" ? "active" : ""}" onclick="setTradingMode('manual')">مساعد ذكي · موافقة يدوية</button>
              <button type="button" class="${account.mode === "auto_paper" ? "active" : ""}" onclick="setTradingMode('auto_paper')">تلقائي تجريبي</button>
            </div>
            <form class="ktr-order-form" onsubmit="submitPaperTradingOrder(event)">
              <label>الأصل<select id="ktr-symbol" name="symbol" onchange="updateTradingQuote()">${KelmaPaperPortfolio.QUOTES.map(q => `<option value="${q.symbol}">${q.symbol} — ${q.name}</option>`).join("")}</select></label>
              <div class="ktr-order-quote" id="ktr-selected-quote"></div>
              <div class="ktr-side-toggle"><label><input type="radio" name="side" value="buy" checked><span>شراء</span></label><label><input type="radio" name="side" value="sell"><span>بيع</span></label></div>
              <label>الكمية<input type="number" name="quantity" min="0.0001" step="any" value="1" required></label>
              <label class="ktr-approve-check"><input type="checkbox" name="approved" ${account.mode === "manual" ? "checked" : ""}><span>${account.mode === "manual" ? "أوافق على تنفيذ هذا الأمر التجريبي" : "تأكيد تشغيل المحاكاة التلقائية"}</span></label>
              <button class="ktr-submit" type="submit" ${account.emergencyStop ? "disabled" : ""}>تنفيذ في المحاكاة فقط</button>
              <p class="ktr-form-feedback" id="ktr-feedback" role="status"></p>
            </form>
            <div class="ktr-risk-note"><b>ضوابط النموذج</b><span>حد الأمر 5% من المحفظة · حد المركز 20% · رسوم وانزلاق افتراضيان · البيع على المكشوف معطّل.</span></div>
          </section>
          <section class="ktr-panel">
            <div class="ktr-panel-head"><div><h2>مراقبة الأسواق</h2><p>قائمة رموز تجريبية من فئات متعددة</p></div><span class="ktr-market-tag">بيانات وهمية</span></div>
            <div class="ktr-market-list">${quoteRows}</div>
          </section>
        </div>
        <div class="ktr-grid ktr-lower-grid">
          <section class="ktr-panel"><div class="ktr-panel-head"><div><h2>المراكز المفتوحة</h2><p>المحفظة التجريبية الحالية</p></div></div><div class="ktr-data-list">${positionRows}</div></section>
          <section class="ktr-panel"><div class="ktr-panel-head"><div><h2>سجل الأوامر</h2><p>آخر العمليات التجريبية</p></div><button class="ktr-reset" type="button" onclick="resetPaperTrading()">إعادة ضبط المحاكاة</button></div><div class="ktr-data-list">${orderRows}</div></section>
        </div>
        <footer class="ktr-footer"><span>الحساب التجريبي منفصل عن أي حساب وساطة.</span><button type="button" onclick="toggleTradingEmergencyStop()">${account.emergencyStop ? "إلغاء إيقاف الطوارئ" : "إيقاف طوارئ"}</button></footer>
      </main>`;
  }
  window.renderTradingPage = renderTradingPage;
  window.selectTradingAsset = function (symbol) {
    const select = document.getElementById("ktr-symbol");
    if (select) { select.value = symbol; updateTradingQuote(); }
    document.getElementById("ktr-symbol")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  window.updateTradingQuote = function () {
    const symbol = document.getElementById("ktr-symbol")?.value;
    const quote = KelmaPaperPortfolio.QUOTES.find(item => item.symbol === symbol);
    const host = document.getElementById("ktr-selected-quote");
    if (host && quote) host.innerHTML = '<span>' + escapeHtml(quote.name) + ' · ' + escapeHtml(quote.assetClass) + '</span><strong>' + money(quote.price) + '</strong><small class="' + (quote.changePct >= 0 ? "positive" : "negative") + '">' + fmtChange(quote.changePct) + ' · سعر عرض افتراضي</small>';
  };
  window.setTradingMode = function (mode) {
    const account = loadAccount();
    if (!["manual", "auto_paper"].includes(mode)) return;
    account.mode = mode; saveAccount(account); render();
  };
  window.submitPaperTradingOrder = function (event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const account = loadAccount();
    try {
      const result = KelmaPaperPortfolio.placeOrder(account, {
        symbol: data.get("symbol"), side: data.get("side"),
        quantity: data.get("quantity"), approved: data.get("approved") === "on"
      });
      saveAccount(result.account);
      render();
      const feedback = document.getElementById("ktr-feedback");
      if (feedback) feedback.textContent = "تم تسجيل أمر تجريبي فقط: " + result.order.side + " " + result.order.quantity + " " + result.order.symbol + " بسعر " + money(result.order.price) + ".";
    } catch (error) {
      const feedback = document.getElementById("ktr-feedback");
      if (feedback) feedback.textContent = error.message || "تعذر تنفيذ المحاكاة.";
    }
  };
  window.resetPaperTrading = function () {
    if (!window.confirm("سيتم حذف سجل ومراكز المحاكاة المحلية وإعادة الرصيد إلى 10,000 دولار. هل تريد المتابعة؟")) return;
    saveAccount(KelmaPaperPortfolio.createAccount()); render();
  };
  window.toggleTradingEmergencyStop = function () {
    const account = loadAccount(); account.emergencyStop = !account.emergencyStop;
    saveAccount(account); render();
  };
  document.addEventListener("DOMContentLoaded", function () {
    if (window.page === "trading") updateTradingQuote();
  });
})();
