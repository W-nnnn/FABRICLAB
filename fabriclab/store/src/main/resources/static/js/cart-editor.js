/* 只替换已确认的数值；整袋串行，金额摘要不会被旧响应覆盖。 */
(() => {
  'use strict';
  const bag = document.querySelector('.cart-layout');
  if (!bag || !window.fetch || !window.FormData) return;
  const rows = new Map();
  const checkout = bag.querySelector('a.cart-checkout');
  const checkoutUrl = checkout?.getAttribute('href');
  const pendingNote = bag.querySelector('.cart-pending');
  let invalid = !checkout;
  let stale = false;
  let active = null;
  let timer;

  for (const form of bag.querySelectorAll('.bag-update')) {
    const row = form.closest('.cart-row');
    const input = form.querySelector('.qty-input');
    rows.set(row, { row, form, input, saved: input.value, due: 0, error: '' });
  }

  const dirty = state => state.input.value !== state.saved;
  const ready = state => state.input.validity.valid && dirty(state);
  const busy = () => Boolean(active) || [...rows.values()].some(dirty);
  function render() {
    for (const state of rows.values()) {
      state.row.classList.toggle('cart-save-failed', Boolean(state.error));
      state.row.classList.toggle('is-dirty', dirty(state));
      state.form.querySelector('.cart-save-state').textContent = state.error;
      const retry = state.form.querySelector('.bag-save');
      retry.hidden = !state.error || stale || !ready(state);
      state.form.querySelector('.cart-save-manual').hidden = true;
      state.form.querySelector('.cart-save-retry').hidden = false;
    }
    if (pendingNote) pendingNote.hidden = ![...rows.values()].some(x => x.error || (dirty(x) && !ready(x)));
    if (checkout) {
      const blocked = invalid || stale || busy();
      checkout.setAttribute('aria-disabled', String(blocked));
      if (blocked) checkout.removeAttribute('href');
      else checkout.setAttribute('href', checkoutUrl);
    }
  }
  function setText(root, selector, value) {
    for (const el of root.querySelectorAll(selector)) if (el.textContent !== String(value)) el.textContent = value;
  }
  function confirmLine(state, quantity, version, subtotal) {
    const draft = state.input.value;
    state.saved = String(quantity);
    state.input.defaultValue = state.saved;
    if (state.input.value !== draft) state.input.value = draft;
    state.row.querySelectorAll('input[name="version"]').forEach(el => { el.value = version; });
    setText(state.row, '[data-cart-subtotal]', subtotal);
  }
  function totals(quantity, payable, hasInvalid) {
    setText(bag, '[data-cart-total-quantity]', quantity);
    setText(bag, '[data-cart-payable-total]', payable);
    setText(document, '.nav-cart__badge', quantity);
    invalid = hasInvalid;
  }
  async function sync(state) {
    const response = await fetch(location.pathname + location.search, { credentials: 'same-origin', cache: 'no-store' });
    if (response.redirected) throw new Error('SESSION');
    if (!response.ok) throw new Error('NETWORK');
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const row = doc.getElementById(state.row.id);
    const input = row?.querySelector('.qty-input');
    const version = row?.querySelector('input[name="version"]');
    const amount = row?.querySelector('[data-cart-subtotal]');
    const count = doc.querySelector('[data-cart-total-quantity]');
    const total = doc.querySelector('[data-cart-payable-total]');
    if (count && total) totals(count.textContent, total.textContent, !doc.querySelector('a.cart-checkout'));
    if (!input || !version || !amount || !count || !total) {
      stale = true;
      throw new Error('STALE');
    }
    confirmLine(state, input.value, version.value, amount.textContent);
  }
  async function save(state) {
    active = state;
    state.due = 0;
    const sent = state.input.value;
    const body = new URLSearchParams(new FormData(state.form));
    try {
      const response = await fetch(state.form.action, {
        method: 'POST', credentials: 'same-origin', body,
        headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' }
      });
      if (response.redirected || response.status === 401 || response.status === 403) throw new Error('SESSION');
      const data = await response.json();
      if (response.status === 409) {
        await sync(state);
        state.error = dirty(state) ? (data.message || bag.dataset.saveFailed) : '';
        state.due = 0;
      } else if (!response.ok || !data.ok) {
        throw new Error('NETWORK');
      } else {
        confirmLine(state, data.quantity, data.version, `¥ ${data.subtotal}`);
        totals(data.totalQuantity, `¥ ${data.payableTotal}`, data.hasInvalid);
        state.error = '';
        if (state.input.value !== sent && ready(state) && !state.due) state.due = Date.now();
      }
    } catch (error) {
      state.error = error.message === 'SESSION' ? bag.dataset.sessionExpired
        : error.message === 'STALE' ? bag.dataset.stale : bag.dataset.saveFailed;
      state.due = 0;
    } finally {
      active = null;
      render();
      drain();
    }
  }
  function drain() {
    clearTimeout(timer);
    if (active || stale) return;
    const state = [...rows.values()].filter(x => x.due && !x.error && ready(x)).sort((a, b) => a.due - b.due)[0];
    if (!state) return;
    const delay = state.due - Date.now();
    if (delay > 0) timer = setTimeout(drain, delay);
    else void save(state);
  }
  function queue(state, delay = 220) {
    state.error = '';
    state.due = ready(state) ? Date.now() + delay : 0;
    render();
    drain();
  }

  document.documentElement.classList.add('cart-js');
  bag.addEventListener('click', event => {
    const button = event.target.closest('[data-minus], [data-plus]');
    const state = rows.get(button?.closest('.cart-row'));
    if (!state) return;
    event.preventDefault();
    event.stopPropagation();
    const from = Number(state.input.value) || Number(state.saved);
    state.input.value = String(Math.min(99, Math.max(1, from + (button.hasAttribute('data-plus') ? 1 : -1))));
    queue(state, 100);
  }, true);
  for (const type of ['input', 'change']) bag.addEventListener(type, event => {
    const state = rows.get(event.target.closest('.cart-row'));
    if (state?.input !== event.target || event.isComposing) return;
    queue(state);
  });
  bag.addEventListener('submit', event => {
    if (event.target.matches('.bag-update')) {
      event.preventDefault();
      queue(rows.get(event.target.closest('.cart-row')), 0);
    } else if (event.target.matches('.bag-remove') && busy()) {
      event.preventDefault();
      (active || [...rows.values()].find(dirty))?.input.focus({ preventScroll: true });
    }
  }, true);
  bag.querySelector('[data-reset-bag]')?.addEventListener('click', () => {
    for (const state of rows.values()) {
      state.input.value = state.saved;
      state.error = '';
      state.due = 0;
    }
    render();
  });
  render();
})();
