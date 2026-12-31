"use strict";

(function () {
  const money = value => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Number(value) || 0);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  let serverAccount = null;
  let serverSummary = null;
  let serverUserId = null;
  let serverLoading = false;
  let serverError = "سجّل الدخول أولاً لفتح محفظة التداول التجريبية الخاصة بحسابك.";
  let serverNotice = "";
  let marketQuotes = [];
  let marketDataMeta = null;
  let marketDataError = "";
  let marketRefreshing = false;
  let marketFetchedAt = null;
  let orderSubmitting = false;
  let modeSaving = false;
  let modeRequestId = 0;
  function loadAccount() { return serverAccount || KelmaPaperPortfolio.createAccount(); }
  function saveAccount(account) { serverAccount = account; }
  function showTradingPage() { ensureTradingAlertPolling(); if (typeof render === "function" && typeof page !== "undefined" && page === "trading") render(); }
  function tradingLocalKey(kind) {
    const userId = currentSession?.user?.id;
    return userId ? "kelma-ai-trading:" + userId + ":" + kind + ":v1" : null;
  }
  function readTradingLocal(kind) {
    try {
      const key = tradingLocalKey(kind);
      if (!key) return [];
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
  }
  function writeTradingLocal(kind, value) {
    try {
      const key = tradingLocalKey(kind);
      if (!key) throw new Error("يجب تسجيل الدخول أولاً.");
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      serverNotice = error?.name === "QuotaExceededError" ? "مساحة التخزين المحلية ممتلئة؛ تعذر حفظ التغيير." : (error.message || "تعذر حفظ البيانات محلياً.");
      return false;
    }
  }
  window.toggleTradingFavorite = function (symbol) {
    const quote = marketQuotes.find(item => item.symbol === symbol);
    if (!quote) return;
    const items = readTradingLocal("favorites");
    const exists = items.some(item => item.symbol === symbol);
    const next = exists ? items.filter(item => item.symbol !== symbol) : [...items, { symbol, name: quote.name, assetClass: quote.assetClass }];
    if (writeTradingLocal("favorites", next)) serverNotice = exists ? "تمت إزالة " + symbol + " من المفضلة." : "تمت إضافة " + symbol + " إلى المفضلة على هذا المتصفح.";
    showTradingPage();
  };
  window.addTradingPriceAlert = function (event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const symbol = String(data.get("symbol") || "");
    const direction = String(data.get("direction") || "");
    const targetPrice = Number(data.get("targetPrice"));
    if (!marketQuotes.some(item => item.symbol === symbol) || !["above", "below"].includes(direction) || !Number.isFinite(targetPrice) || targetPrice <= 0) {
      serverNotice = "تحقق من الأصل واتجاه التنبيه والسعر المستهدف.";
      showTradingPage(); return;
    }
    const items = readTradingLocal("alerts");
    if (items.length >= 30) { serverNotice = "وصلت إلى الحد المؤقت: 30 تنبيهاً سعرياً."; showTradingPage(); return; }
    const id = window.crypto?.randomUUID?.() || ("alert-" + Date.now() + "-" + Math.random().toString(36).slice(2));
    items.unshift({ id, symbol, direction, targetPrice, createdAt: Date.now(), triggeredAt: null });
    if (writeTradingLocal("alerts", items)) {
      serverNotice = "تم حفظ التنبيه محلياً. سيُفحص عند تحديث الأسعار أثناء فتح المركز.";
      form.reset();
    }
    showTradingPage();
  };
  window.removeTradingPriceAlert = function (id) {
    if (writeTradingLocal("alerts", readTradingLocal("alerts").filter(item => item.id !== id))) {
      serverNotice = "تم حذف التنبيه.";
    }
    showTradingPage();
  };
  function checkTradingPriceAlerts() {
    if (!marketFetchedAt || Date.now() - marketFetchedAt > 180000 || !marketQuotes.length) return;
    const alerts = readTradingLocal("alerts");
    let changed = false;
    const triggered = [];
    for (const item of alerts) {
      if (item.triggeredAt) continue;
      const quote = marketQuotes.find(value => value.symbol === item.symbol);
      const price = Number(quote?.price);
      if (!quote || !Number.isFinite(price) || price <= 0) continue;
      if ((item.direction === "above" && price >= Number(item.targetPrice)) ||
          (item.direction === "below" && price <= Number(item.targetPrice))) {
        item.triggeredAt = Date.now();
        item.triggerPrice = price;
        item.triggerSource = quote.isDemo ? "demo" : "market";
        triggered.push(item.symbol + " عند " + money(price));
        changed = true;
      }
    }
    if (changed) {
      writeTradingLocal("alerts", alerts);
      serverNotice = "تحقق تنبيه سعري: " + triggered.join("، ") + ". هذا إشعار فقط ولا ينفذ أوامر.";
    }
  }
  function ensureTradingAlertPolling() {
    if (window.__kelmaTradingAlertPoll) return;
    window.__kelmaTradingAlertPoll = window.setInterval(() => {
      if (document.querySelector(".ktr-page") && document.visibilityState === "visible" && serverAccount && !marketRefreshing) {
        window.refreshTradingMarket?.();
      }
    }, 60000);
  }

  async function tradingApi(path, method = "GET", body = null, extraHeaders = {}) {
    const headers = await getApiAuthHeaders({ ...extraHeaders, ...(body ? { "Content-Type": "application/json" } : {}) });
    if (!headers.Authorization) throw new Error("يتطلب مركز التداول تسجيل الدخول بحساب Kelma AI.");
    const response = await fetch(API_URL + path, {
      method, headers, cache: "no-store",
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "تعذر الاتصال بخادم التداول التجريبي.");
    return result;
  }
  window.loadTradingAccount = async function (force = false) {
    const userId = currentSession?.user?.id || null;
    if (!userId) {
      const changed = serverAccount !== null || serverUserId !== null || !serverError;
      serverAccount = null; serverSummary = null; serverUserId = null;
      serverError = "سجّل الدخول أولاً لفتح محفظة التداول التجريبية الخاصة بحسابك.";
      if (changed) showTradingPage();
      return;
    }
    if (serverLoading || (!force && serverUserId === userId && (serverAccount || serverError))) return;
    serverLoading = true; serverError = ""; serverNotice = "";
    showTradingPage();
    try {
      const result = await tradingApi("/api/trading/paper");
      if (currentSession?.user?.id !== userId) return;
      serverAccount = result.account;
      serverSummary = result.summary;
      serverUserId = userId;
      serverError = "";
      try {
        const market = await tradingApi("/api/trading/paper/market");
        if (currentSession?.user?.id === userId) {
          marketQuotes = Array.isArray(market.quotes) ? market.quotes : [];
          marketDataMeta = market;
          marketFetchedAt = Date.now();
          marketDataError = "";
          checkTradingPriceAlerts();
        }
      } catch (marketError) {
        marketQuotes = [];
        marketDataMeta = null;
        marketDataError = marketError.message || "تعذر تحميل بيانات السوق التجريبية.";
      }
    } catch (error) {
      serverAccount = null; serverSummary = null; serverUserId = userId;
      serverError = error.message || "تعذر تحميل المحفظة التجريبية.";
    } finally {
      serverLoading = false;
      showTradingPage();
    }
  };
  function fmtChange(value) { return (value > 0 ? "+" : "") + Number(value).toFixed(2) + "%"; }
  function renderTradingPage() {
    const account = loadAccount();
    const hasAccount = Boolean(serverAccount);
    const summary = serverSummary || KelmaPaperPortfolio.snapshot(account);
    const totalPnl = Number(summary.realizedPnl || 0) + Number(summary.unrealizedPnl || 0);
    const exposure = (summary.positions || []).reduce((sum, item) => sum + Number(item.marketValue || 0), 0);
    const equityValue = Number(summary.equity || 0);
    const exposurePct = equityValue > 0 ? exposure / equityValue * 100 : 0;
    const portfolioReturn = Number(account.initialCash || 10000) > 0 ? totalPnl / Number(account.initialCash || 10000) * 100 : 0;
    const favoriteSymbols = readTradingLocal("favorites").map(item => item.symbol);
    const quoteRows = marketQuotes.map(item => `
      <div class="ktr-market-row">
        <button class="ktr-market-main" type="button" onclick="selectTradingAsset('${escapeHtml(item.symbol)}')">
          <span><b>${escapeHtml(item.symbol)}</b><small>${escapeHtml(item.name)} · ${escapeHtml(item.assetClass)}</small></span>
          <span class="ktr-market-price">${money(item.price)}<small>${item.isDemo ? "سعر تجريبي" : "سوق مباشر"} · ${escapeHtml(item.quoteCurrency || "USD")} · ${escapeHtml(item.source)}</small></span>
        </button>
        <button class="ktr-fav-toggle ${favoriteSymbols.includes(item.symbol) ? "is-favorite" : ""}" type="button" onclick="toggleTradingFavorite('${escapeHtml(item.symbol)}')" aria-label="${favoriteSymbols.includes(item.symbol) ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}">${favoriteSymbols.includes(item.symbol) ? "★" : "☆"}</button>
      </div>`).join("") || '<div class="ktr-empty">لا توجد أسعار متاحة من الخادم حالياً.</div>';
    const favoriteRows = readTradingLocal("favorites").map(item => `
      <div class="ktr-local-row"><span><b>${escapeHtml(item.symbol)}</b><small>${escapeHtml(item.name || item.assetClass || "أصل مفضل")}</small></span><button type="button" onclick="selectTradingAsset('${escapeHtml(item.symbol)}')">عرض</button><button type="button" class="ktr-local-remove" onclick="toggleTradingFavorite('${escapeHtml(item.symbol)}')">إزالة</button></div>`).join("") || '<div class="ktr-empty">لم تضف أصولاً إلى المفضلة بعد. اضغط ☆ بجانب أي أصل.</div>';
    const alertRows = readTradingLocal("alerts").map(item => `
      <div class="ktr-local-row"><span><b>${escapeHtml(item.symbol)} · ${item.direction === "above" ? "عند الارتفاع إلى" : "عند الانخفاض إلى"} ${money(item.targetPrice)}</b><small>${item.triggeredAt ? "تم التفعيل · " + new Date(item.triggeredAt).toLocaleString("ar-JO") : "بانتظار تحقق السعر · تنبيه لمرة واحدة"}</small></span><span class="ktr-alert-state ${item.triggeredAt ? "is-triggered" : ""}">${item.triggeredAt ? "مُفعّل" : "نشط"}</span><button type="button" class="ktr-local-remove" onclick="removeTradingPriceAlert('${escapeHtml(item.id)}')">حذف</button></div>`).join("") || '<div class="ktr-empty">لا توجد تنبيهات سعرية. أضف تنبيهاً من النموذج.</div>';
    const providerStatusText = (marketDataMeta?.providers || [])
      .map(provider => provider.label + ": " + provider.status)
      .join(" · ");
    const initialQuote = marketQuotes[0] || null;
    const initialQuoteMarkup = initialQuote
      ? '<span>' + escapeHtml(initialQuote.name) + ' · ' + escapeHtml(initialQuote.assetClass) + '</span><strong>' + money(initialQuote.price) + '</strong><small>شراء ' + money(initialQuote.ask) + ' · بيع ' + money(initialQuote.bid) + ' · ' + (initialQuote.isDemo ? "سعر تجريبي" : "سوق مباشر") + ' · ' + escapeHtml(initialQuote.quoteCurrency || "USD") + '</small>'
      : '<span>بانتظار بيانات الأسعار من الخادم</span>';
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
        <div class="ktr-notice"><b>${serverLoading ? "جارٍ تحميل الحساب..." : serverError ? "الحساب غير متاح" : "محاكاة فقط · لا يوجد تداول حقيقي"}</b><span>${escapeHtml(serverError || (marketDataError ? marketDataError + " " : "") + (marketDataMeta?.label || "أسعار اصطناعية تجريبية") + ". " + (marketDataMeta?.isLive ? "مصدر مباشر لبعض العملات الرقمية، وبقية الأصول تجريبية. وقت السعر المباشر هو وقت استلام الخادم للاستجابة وليس توقيتاً مؤكداً من البورصة. " : "جميع الأسعار المعروضة اصطناعية وتجريبية وليست بيانات سوق. ") + (providerStatusText ? "حالة المصادر: " + providerStatusText + ". " : "") + "المحفظة محفوظة مؤقتاً في ذاكرة الخادم وقد تُصفّر عند إعادة تشغيله. لا يوجد اتصال بوسيط.")}</span>${serverError || marketDataError ? '<button type="button" class="ktr-reset" onclick="loadTradingAccount(true)">إعادة المحاولة</button>' : ""}</div>
        <section class="ktr-metrics">
          <article><small>قيمة المحفظة</small><strong>${hasAccount ? money(summary.equity) : "—"}</strong><em>${hasAccount ? "الرصيد الافتتاحي " + money(10000) : "بانتظار تحميل الحساب"}</em></article>
          <article><small>الرصيد النقدي</small><strong>${hasAccount ? money(summary.cash) : "—"}</strong><em>${hasAccount ? "متاح للأوامر التجريبية" : "غير متاح حالياً"}</em></article>
          <article><small>الأداء الإجمالي</small><strong class="${totalPnl >= 0 ? "positive" : "negative"}">${hasAccount ? money(totalPnl) : "—"}</strong><em>${hasAccount ? (portfolioReturn >= 0 ? "+" : "") + portfolioReturn.toFixed(2) + "% من الرصيد الافتتاحي" : "بانتظار تحميل الحساب"}</em></article>
          <article><small>المراكز المفتوحة</small><strong>${hasAccount ? summary.positions.length : "—"}</strong><em>من أصل 7 فئات أصول</em></article>
        </section>
        <section class="ktr-performance-panel">
          <div class="ktr-panel-head"><div><h2>ملخص الأداء والمخاطر</h2><p>قراءة مبسطة لحالة المحفظة التجريبية</p></div><span class="ktr-market-tag">تحليل المحفظة</span></div>
          <div class="ktr-performance-grid">
            <div><small>الربح المحقق</small><strong class="${Number(summary.realizedPnl || 0) >= 0 ? "positive" : "negative"}">${hasAccount ? money(summary.realizedPnl || 0) : "—"}</strong></div>
            <div><small>الربح غير المحقق</small><strong class="${Number(summary.unrealizedPnl || 0) >= 0 ? "positive" : "negative"}">${hasAccount ? money(summary.unrealizedPnl || 0) : "—"}</strong></div>
            <div><small>قيمة المراكز المفتوحة</small><strong>${hasAccount ? money(exposure) : "—"}</strong></div>
            <div><small>نسبة رأس المال المستثمر</small><strong>${hasAccount ? exposurePct.toFixed(1) + "%" : "—"}</strong></div>
          </div>
          <div class="ktr-exposure-line"><span>التعرض الحالي للمحفظة</span><b>${hasAccount ? money(exposure) + " من " + money(equityValue) : "—"}</b></div>
          <div class="ktr-exposure-track"><i style="width:${Math.max(0,Math.min(100,exposurePct)).toFixed(1)}%"></i></div>
          <p class="ktr-performance-hint">حد المركز الواحد 20% من قيمة المحفظة، وحد الأمر الواحد 5%. هذه النسب توضح حجم الاستثمار ولا تمثل توقعاً للربح أو ضماناً لتقليل الخسارة.</p>
        </section>
        <div class="ktr-grid">
          <section class="ktr-panel ktr-order-panel">
            <div class="ktr-panel-head"><div><h2>تنفيذ أمر تجريبي</h2><p>الموافقة اليدوية هي الوضع الافتراضي</p></div><span class="ktr-pill">PAPER</span></div>
            <div class="ktr-mode-switch">
              <button type="button" class="${account.mode === "manual" ? "active" : ""}" onclick="setTradingMode('manual')" ${!hasAccount || serverLoading || modeSaving ? "disabled" : ""}>مساعد ذكي · موافقة يدوية</button>
              <button type="button" class="${account.mode === "auto_paper" ? "active" : ""}" onclick="setTradingMode('auto_paper')" ${!serverAccount || serverLoading || modeSaving ? "disabled" : ""}>${modeSaving ? "جارٍ حفظ الوضع..." : "تلقائي تجريبي"}</button>
            </div>
            <form class="ktr-order-form" onsubmit="submitPaperTradingOrder(event)">
              <label>الأصل<select id="ktr-symbol" name="symbol" onchange="updateTradingQuote()">${marketQuotes.map(q => `<option value="${escapeHtml(q.symbol)}">${escapeHtml(q.symbol)} — ${escapeHtml(q.name)}</option>`).join("")}</select></label>
              <div class="ktr-order-quote" id="ktr-selected-quote">${initialQuoteMarkup}</div>
              <div class="ktr-side-toggle"><label><input type="radio" name="side" value="buy" checked onchange="updateTradingOrderEstimate()"><span>شراء</span></label><label><input type="radio" name="side" value="sell" onchange="updateTradingOrderEstimate()"><span>بيع</span></label></div>
              <label>الكمية<input type="number" name="quantity" min="0.0001" step="any" value="1" oninput="updateTradingOrderEstimate()" required><small class="ktr-quantity-help">الكمية تعني عدد وحدات الأصل، وليست مبلغاً بالدولار. مثال: 0.01 وحدة × 50,000$ = 500$ تقريباً قبل الرسوم.</small></label>
              <div class="ktr-order-estimate" id="ktr-order-estimate" aria-live="polite"><b>تقدير قيمة الأمر</b><span>أدخل الكمية أو غيّر اتجاه الأمر لعرض القيمة والحد المسموح.</span></div>
              ${account.mode === "manual" ? '<label class="ktr-approve-check"><input type="checkbox" name="approved"><span>أوافق على تنفيذ هذا الأمر التجريبي</span></label>' : '<div class="ktr-auto-note">التنفيذ التلقائي التجريبي مفعّل؛ لن تحتاج إلى الموافقة على كل أمر. تظل حدود المخاطر وإيقاف الطوارئ سارية.</div>'}
              <button class="ktr-submit" type="submit" ${account.emergencyStop || !serverAccount || serverLoading || orderSubmitting ? "disabled" : ""}>${orderSubmitting ? "جارٍ التنفيذ..." : "تنفيذ في المحاكاة فقط"}</button>
              <p class="ktr-form-feedback" id="ktr-feedback" role="status">${escapeHtml(serverNotice || serverError || (serverLoading ? "جارٍ الاتصال بالخادم..." : ""))}</p>
            </form>
            <div class="ktr-risk-note"><b>ضوابط المخاطر في المحاكاة</b><span>الأمر الواحد: حتى 5% من قيمة المحفظة (500$ عند رصيد 10,000$). المركز الواحد: حتى 20% (2,000$ عند الرصيد الافتتاحي). تُحتسب الرسوم والانزلاق، والبيع على المكشوف معطّل.</span></div>
          </section>
          <section class="ktr-panel">
            <div class="ktr-panel-head"><div><h2>مراقبة الأسواق</h2><p>قائمة رموز من فئات متعددة</p><small class="ktr-market-updated">${marketFetchedAt ? "آخر جلب من الخادم: " + new Date(marketFetchedAt).toLocaleTimeString("ar-JO") : "لم يتم تحديث الأسعار بعد"}</small></div><button class="ktr-reset" type="button" onclick="refreshTradingMarket()" ${marketRefreshing || !hasAccount ? "disabled" : ""}>${marketRefreshing ? "جارٍ التحديث..." : "تحديث الأسعار ↻"}</button></div>
            <div class="ktr-market-list">${quoteRows}</div>
          </section>
        </div>
        <div class="ktr-grid ktr-watch-alert-grid">
          <section class="ktr-panel">
            <div class="ktr-panel-head"><div><h2>قائمة المفضلة</h2><p>محفوظة على هذا المتصفح لهذا الحساب فقط</p></div><span class="ktr-market-tag">${readTradingLocal("favorites").length} أصول</span></div>
            <div class="ktr-local-list">${favoriteRows}</div>
          </section>
          <section class="ktr-panel">
            <div class="ktr-panel-head"><div><h2>التنبيهات السعرية</h2><p>تنبيه محلي لمرة واحدة عند تحقق السعر</p></div><span class="ktr-market-tag">${readTradingLocal("alerts").filter(item => !item.triggeredAt).length} نشط</span></div>
            <form class="ktr-alert-form" onsubmit="addTradingPriceAlert(event)">
              <label>الأصل<select name="symbol" required>${marketQuotes.map(q => `<option value="${escapeHtml(q.symbol)}">${escapeHtml(q.symbol)} — ${escapeHtml(q.name)}</option>`).join("")}</select></label>
              <label>شرط التنبيه<select name="direction"><option value="above">عندما يصل السعر إلى الهدف أو يتجاوزه</option><option value="below">عندما يصل السعر إلى الهدف أو ينخفض دونه</option></select></label>
              <label>السعر المستهدف (USD)<input name="targetPrice" type="number" min="0.00000001" step="any" placeholder="مثال: 65000" required></label>
              <button class="ktr-alert-submit" type="submit" ${!hasAccount || !marketQuotes.length ? "disabled" : ""}>إضافة تنبيه</button>
              <p class="ktr-local-disclaimer">مجاني ومؤقت: تُحفظ البيانات في متصفحك، وقد لا تظهر على جهاز آخر أو بعد مسح بيانات المتصفح. فحص التنبيهات يتم أثناء فتح المركز وتحديث الأسعار فقط؛ لا توجد مراقبة خلفية أو إشعارات عند إغلاق الموقع.</p>
            </form>
            <div class="ktr-local-list ktr-alert-list">${alertRows}</div>
          </section>
        </div>
        <div class="ktr-grid ktr-lower-grid">
          <section class="ktr-panel"><div class="ktr-panel-head"><div><h2>المراكز المفتوحة</h2><p>المحفظة التجريبية الحالية</p></div></div><div class="ktr-data-list">${positionRows}</div></section>
          <section class="ktr-panel"><div class="ktr-panel-head"><div><h2>سجل الأوامر</h2><p>آخر العمليات التجريبية</p></div><button class="ktr-reset" type="button" onclick="resetPaperTrading()" ${!hasAccount || serverLoading ? "disabled" : ""}>إعادة ضبط المحاكاة</button></div><div class="ktr-data-list">${orderRows}</div></section>
        </div>
        <footer class="ktr-footer"><span>الحساب التجريبي منفصل عن أي حساب وساطة.</span><button type="button" onclick="toggleTradingEmergencyStop()" ${!hasAccount || serverLoading ? "disabled" : ""}>${account.emergencyStop ? "إلغاء إيقاف الطوارئ" : "إيقاف طوارئ"}</button></footer>
      </main>`;
  }
  window.renderTradingPage = renderTradingPage;
  window.refreshTradingMarket = async function () {
    if (marketRefreshing || !serverAccount) return;
    marketRefreshing = true;
    marketDataError = "";
    showTradingPage();
    try {
      const market = await tradingApi("/api/trading/paper/market");
      marketQuotes = Array.isArray(market.quotes) ? market.quotes : [];
      marketDataMeta = market;
      marketFetchedAt = Date.now();
      marketDataError = "";
      checkTradingPriceAlerts();
      serverNotice = serverNotice.startsWith("تحقق تنبيه سعري:") ? serverNotice : "تم جلب أحدث الأسعار المتاحة من الخادم.";
    } catch (error) {
      marketDataError = error.message || "تعذر تحديث بيانات السوق.";
      serverNotice = marketDataError;
    } finally {
      marketRefreshing = false;
      showTradingPage();
    }
  };
  window.selectTradingAsset = function (symbol) {
    const select = document.getElementById("ktr-symbol");
    if (select) { select.value = symbol; updateTradingQuote(); }
    document.getElementById("ktr-symbol")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  window.updateTradingQuote = function () {
    const symbol = document.getElementById("ktr-symbol")?.value;
    const quote = marketQuotes.find(item => item.symbol === symbol);
    const host = document.getElementById("ktr-selected-quote");
    if (host && quote) host.innerHTML = '<span>' + escapeHtml(quote.name) + ' · ' + escapeHtml(quote.assetClass) + '</span><strong>' + money(quote.price) + '</strong><small>شراء ' + money(quote.ask) + ' · بيع ' + money(quote.bid) + ' · ' + (quote.isDemo ? "سعر تجريبي" : "سوق مباشر") + ' · ' + escapeHtml(quote.quoteCurrency || "USD") + '</small>';
    updateTradingOrderEstimate();
  };
  window.updateTradingOrderEstimate = function () {
    const host = document.getElementById("ktr-order-estimate");
    const form = document.querySelector(".ktr-order-form");
    if (!host || !form) return;
    const data = new FormData(form);
    const quantity = Number(data.get("quantity"));
    const symbol = data.get("symbol");
    const side = data.get("side") || "buy";
    const quote = marketQuotes.find(item => item.symbol === symbol);
    const submit = form.querySelector(".ktr-submit");
    const equity = Number(serverSummary?.equity ?? serverAccount?.initialBalance ?? 10000);
    const maxOrder = Math.max(0, equity * 0.05);
    const quoteCurrency = String(quote?.quoteCurrency || "USD").toUpperCase();
    if (!quote || !Number.isFinite(quantity) || quantity <= 0) {
      host.className = "ktr-order-estimate is-warning";
      host.innerHTML = "<b>تقدير قيمة الأمر</b><span>أدخل كمية صحيحة واختر أصلاً لاحتساب القيمة.</span>";
      if (submit) submit.disabled = true;
      return;
    }
    if (quoteCurrency !== "USD") {
      host.className = "ktr-order-estimate is-warning";
      host.innerHTML = "<b>لا يمكن تقدير التنفيذ بالدولار</b><span>سعر هذا الأصل بعملة " + escapeHtml(quoteCurrency) + "، ولا يتوفر حالياً تحويل موثوق إلى عملة المحفظة USD؛ لذلك سيُرفض التنفيذ لحماية الرصيد.</span>";
      if (submit) submit.disabled = true;
      return;
    }
    const basePrice = Number(side === "buy" ? quote.ask : quote.bid);
    if (!Number.isFinite(basePrice) || basePrice <= 0) {
      host.className = "ktr-order-estimate is-warning";
      host.innerHTML = "<b>السعر غير متاح</b><span>لا يمكن احتساب قيمة الأمر قبل وصول سعر صالح.</span>";
      if (submit) submit.disabled = true;
      return;
    }
    const estimatedPrice = basePrice * (side === "buy" ? 1.0005 : 0.9995);
    const notional = estimatedPrice * quantity;
    const fee = notional * 0.0005;
    const total = side === "buy" ? notional + fee : notional - fee;
    const exceeds = notional > maxOrder + 1e-8;
    const ratio = maxOrder > 0 ? Math.min(100, notional / maxOrder * 100) : 0;
    host.className = "ktr-order-estimate" + (exceeds ? " is-danger" : " is-ok");
    host.innerHTML = "<b>تقدير قيمة الأمر بالدولار</b>" +
      "<div class=\"ktr-estimate-values\"><span>قيمة الأمر <strong>" + money(notional) + "</strong></span><span>الرسوم التقديرية <strong>" + money(fee) + "</strong></span><span>" + (side === "buy" ? "إجمالي التكلفة" : "صافي المتحصل") + " <strong>" + money(total) + "</strong></span></div>" +
      "<div class=\"ktr-estimate-limit\"><span>الحد الأقصى للأمر (5%)</span><strong>" + money(maxOrder) + "</strong></div>" +
      "<div class=\"ktr-estimate-track\"><i style=\"width:" + ratio.toFixed(1) + "%\"></i></div>" +
      "<span>" + (exceeds ? "الكمية تتجاوز الحد بمقدار " + money(notional - maxOrder) + "؛ خفّض الكمية للمتابعة." : "الكمية ضمن حد الأمر. المتبقي من الحد " + money(maxOrder - notional) + ".") + "</span>" +
      "<small>الحساب تقديري باستخدام سعر الشراء/البيع مع انزلاق 0.05% ورسوم 0.05%. يعتمد القبول النهائي على فحص الخادم وحدود المركز أيضاً.</small>";
    if (submit) submit.disabled = !serverAccount || serverLoading || orderSubmitting || serverAccount.emergencyStop || exceeds;
  };
  window.setTradingMode = async function (mode) {
    if (!serverAccount || modeSaving || !["manual", "auto_paper"].includes(mode) || serverAccount.mode === mode) return;
    const previousMode = serverAccount.mode;
    const requestId = ++modeRequestId;
    modeSaving = true;
    serverAccount = { ...serverAccount, mode };
    serverNotice = mode === "manual" ? "تم اختيار الموافقة اليدوية؛ جارٍ حفظ التغيير..." : "تم اختيار التلقائي التجريبي؛ جارٍ حفظ التغيير...";
    serverError = "";
    showTradingPage();
    try {
      const result = await tradingApi("/api/trading/paper/mode", "PATCH", { mode });
      if (requestId !== modeRequestId) return;
      serverAccount = result.account; serverSummary = result.summary;
      serverNotice = mode === "manual" ? "تم تفعيل الموافقة اليدوية." : "تم تفعيل المحاكاة التلقائية ضمن حدود المخاطر.";
    } catch (error) {
      if (requestId === modeRequestId) {
        serverAccount = { ...serverAccount, mode: previousMode };
        serverNotice = error.message || "تعذر حفظ وضع التداول؛ أُعيد الوضع السابق.";
      }
    } finally {
      if (requestId === modeRequestId) {
        modeSaving = false;
        showTradingPage();
      }
    }
  };
  window.submitPaperTradingOrder = async function (event) {
    event.preventDefault();
    if (!serverAccount || orderSubmitting) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    orderSubmitting = true; serverNotice = ""; showTradingPage();
    try {
      const key = (window.crypto?.randomUUID?.() || ("paper-" + Date.now() + "-" + Math.random().toString(36).slice(2)));
      const result = await tradingApi("/api/trading/paper/orders", "POST", {
        symbol: data.get("symbol"), side: data.get("side"),
        quantity: data.get("quantity"), approved: data.get("approved") === "on"
      }, { "Idempotency-Key": key });
      serverAccount = result.account; serverSummary = result.summary;
      serverNotice = result.duplicate ? "تم التعرف على طلب مكرر ولم تتم إعادة تنفيذه." :
        "تم تنفيذ أمر تجريبي فقط: " + result.order.side + " " + result.order.quantity + " " + result.order.symbol + " بسعر " + money(result.order.price) + ".";
      serverError = "";
    } catch (error) { serverNotice = error.message || "تعذر تنفيذ المحاكاة."; }
    finally { orderSubmitting = false; showTradingPage(); }
  };
  window.resetPaperTrading = async function () {
    if (!serverAccount || !window.confirm("سيتم حذف سجل ومراكز المحاكاة وإعادة الرصيد إلى 10,000 دولار. هل تريد المتابعة؟")) return;
    try {
      const result = await tradingApi("/api/trading/paper/reset", "POST", {});
      serverAccount = result.account; serverSummary = result.summary;
      serverNotice = "تمت إعادة ضبط المحفظة التجريبية على الخادم.";
    } catch (error) { serverNotice = error.message; }
    showTradingPage();
  };
  window.toggleTradingEmergencyStop = async function () {
    if (!serverAccount) return;
    try {
      const result = await tradingApi("/api/trading/paper/emergency-stop", "PATCH", { enabled: !serverAccount.emergencyStop });
      serverAccount = result.account; serverSummary = result.summary;
      serverNotice = serverAccount.emergencyStop ? "تم تفعيل إيقاف الطوارئ." : "تم إلغاء إيقاف الطوارئ.";
    } catch (error) { serverNotice = error.message; }
    showTradingPage();
  };
  document.addEventListener("DOMContentLoaded", function () {
    ensureTradingAlertPolling();
    if (window.page === "trading") { updateTradingQuote(); updateTradingOrderEstimate(); }
  });
})();
