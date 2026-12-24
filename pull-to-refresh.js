/* Pull to refresh: works across application screens and their scroll containers,
   while preserving normal scrolling whenever the active area is not at its top. */
(function installKelmaPullToRefresh() {
  if (!('ontouchstart' in window) && !navigator.maxTouchPoints) return;

  const threshold = 92;
  let startX = 0;
  let startY = 0;
  let pulling = false;
  let tracking = false;
  let activeScrollContext = null;
  let indicator = null;

  function getIndicator() {
    if (indicator?.isConnected) return indicator;
    indicator = document.createElement('div');
    indicator.className = 'kelma-pull-refresh';
    indicator.setAttribute('role', 'status');
    indicator.setAttribute('aria-live', 'polite');
    indicator.innerHTML = '<span class="kelma-pull-refresh-spinner" aria-hidden="true"></span><span class="kelma-pull-refresh-label">اسحب للأسفل للتحديث</span>';
    document.body.appendChild(indicator);
    return indicator;
  }

  function getScrollContext(target) {
    for (let node = target; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      if (!(node instanceof HTMLElement)) continue;
      const style = getComputedStyle(node);
      const scrollable = /(auto|scroll|overlay)/.test(style.overflowY);
      if (scrollable && node.scrollHeight > node.clientHeight + 2) return node;
    }
    return document.scrollingElement || document.documentElement;
  }

  function contextIsAtTop(context) {
    if (!context) return false;
    return context === document.scrollingElement || context === document.documentElement
      ? (window.scrollY || context.scrollTop || 0) <= 2
      : context.scrollTop <= 2;
  }

  function reset() {
    tracking = false;
    pulling = false;
    activeScrollContext = null;
    if (indicator) {
      indicator.classList.remove('is-visible', 'is-ready', 'is-refreshing');
      indicator.style.setProperty('--pull-distance', '0px');
    }
  }

  document.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) {
      reset();
      return;
    }
    const target = event.target;
    if (!(target instanceof Element) ||
        target.closest('input, textarea, select, button, a, [contenteditable="true"], #kelmaSidebar, .sidebar-item-menu-popover, .chat-more-menu, .attachment-menu')) {
      reset();
      return;
    }

    const context = getScrollContext(target);
    if (!contextIsAtTop(context)) {
      reset();
      return;
    }

    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
    activeScrollContext = context;
    tracking = true;
    pulling = false;
  }, { passive: true });

  document.addEventListener('touchmove', event => {
    if (!tracking || event.touches.length !== 1 || !contextIsAtTop(activeScrollContext)) return;
    const touch = event.touches[0];
    const deltaX = touch.clientX - startX;
    const deltaY = touch.clientY - startY;
    if (Math.abs(deltaX) > Math.abs(deltaY) * 0.8) {
      reset();
      return;
    }
    if (deltaY <= 0) {
      if (pulling) reset();
      return;
    }
    if (deltaY < 8) return;

    if (event.cancelable) event.preventDefault();
    pulling = true;
    const distance = Math.min(deltaY * 0.55, threshold + 24);
    const host = getIndicator();
    host.style.setProperty('--pull-distance', distance + 'px');
    host.classList.add('is-visible');
    const ready = deltaY >= threshold;
    host.classList.toggle('is-ready', ready);
    const label = host.querySelector('.kelma-pull-refresh-label');
    if (label) label.textContent = ready ? 'حرّر للتحديث' : 'اسحب للأسفل للتحديث';
  }, { passive: false });

  document.addEventListener('touchend', () => {
    if (!tracking) return;
    const shouldRefresh = pulling && indicator?.classList.contains('is-ready');
    if (shouldRefresh) {
      const host = getIndicator();
      host.classList.add('is-refreshing');
      const label = host.querySelector('.kelma-pull-refresh-label');
      if (label) label.textContent = 'جارٍ تحديث كــلــمــة AI…';
      tracking = false;
      window.setTimeout(() => window.location.reload(), 220);
      return;
    }
    reset();
  }, { passive: true });

  document.addEventListener('touchcancel', reset, { passive: true });
})();
