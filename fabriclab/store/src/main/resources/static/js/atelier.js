/* 版面增强：不接管交易请求，关闭脚本时继续使用普通链接与表单。 */
(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const directory = $('#directory');
  const toggle = $('.directory-toggle');
  if (directory?.showModal && toggle) {
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      directory.showModal();
      document.documentElement.classList.add('directory-open');
      toggle.setAttribute('aria-expanded', 'true');
    });
    function close() { if (directory.open) directory.close(); }
    $('[data-directory-close]', directory).addEventListener('click', close);
    directory.addEventListener('close', () => {
      document.documentElement.classList.remove('directory-open');
      toggle.setAttribute('aria-expanded', 'false');
    });
    directory.addEventListener('click', event => {
      if (event.target === directory || event.target.closest('a')) close();
    });
    document.addEventListener('submit', e => { if (directory.contains(e.target)) close(); }, true);
    const photo = $('.directory-print img', directory);
    const defaultPhoto = photo.getAttribute('src');
    const selection = ['lb-04', 'lb-02', 'lb-10', 'lb-07', 'lb-03'];
    let version = 0;
    function preview(link) {
      const number = Number(link.dataset.line);
      const src = number ? '/images/look/' + selection[number - 1] + '.jpg' : defaultPhoto;
      const serial = ++version;
      const pending = new Image();
      pending.onload = () => {
        if (serial !== version) return;
        photo.src = src;
        if (motion.matches) photo.animate?.([{opacity:.45},{opacity:1}],{duration:320});
      };
      pending.src = src;
    }
    directory.querySelectorAll('nav a').forEach(link => {
      link.addEventListener('pointerenter', () => preview(link));
      link.addEventListener('focus', () => preview(link));
    });
    const top = $('[data-top]');
    if (top) {
      top.hidden = false;
      top.addEventListener('click', () => {
        scrollTo({top:0,behavior: motion.matches ? 'smooth' : 'instant'});
        toggle.focus({preventScroll:true});
      });
    }
  }

  // 大图及紧凑视图使用同一商品集合，筛选替换节点后恢复原选择。
  const catalogue = $('#catalog');
  if (catalogue) {
    let mode = 'compact';
    try { if (sessionStorage.getItem('fl:density') === 'large') mode = 'large'; } catch (_) {}
    function layout() {
      const switcher = $('.density', catalogue);
      if (!switcher) return;
      switcher.hidden = false;
      catalogue.dataset.density = mode;
      switcher.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(mode === btn.dataset.grid)));
      catalogue.dispatchEvent(new Event('fl:measure'));
    }
    catalogue.addEventListener('click', e => {
      const btn = e.target.closest('[data-grid]');
      if (!btn || mode === btn.dataset.grid) return;
      mode = btn.dataset.grid;
      try { sessionStorage.setItem('fl:density', mode); } catch (_) {}
      const grid = $('.catgrid', catalogue);
      if (grid) grid.scrollTop = 0;
      layout();
      if (grid && motion.matches) grid.animate?.([{opacity:.55, transform:'translateY(7px)'},{opacity:1, transform:'none'}], {duration:300,easing:'ease-out'});
    });
    catalogue.addEventListener('fl:catalogue', layout);
    document.addEventListener('click', event => {
      const panel = $('details.catpanel[open]', catalogue);
      if (panel && !panel.contains(event.target)) panel.open = false;
    });
    catalogue.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const panel = $('details.catpanel[open]', catalogue);
      if (panel) { panel.open = false; $('summary',panel).focus(); }
    });
    layout();
  }

  // 只放大实际相册，不以其他款式或渲染图补足相册。
  const gallery = $('[data-gallery]');
  const modal = $('.loupe');
  if (gallery && modal?.showModal) {
    const trigger = $('.inspect-trigger', gallery);
    const surface = $('.loupe__surface', modal);
    const frame = $('img', surface);
    const zoom = $('[data-zoom]', modal);
    const slides = Array.from(gallery.querySelectorAll('.gstage img'));
    let at = 0;
    function magnify(on, x = .5, y = .5) {
      surface.classList.toggle('magnified', on);
      zoom.setAttribute('aria-pressed', String(on));
      zoom.textContent = on ? '−' : '+';
      surface.scrollLeft = (surface.scrollWidth - surface.clientWidth) * x;
      surface.scrollTop = (surface.scrollHeight - surface.clientHeight) * y;
    }
    function display(i) {
      at = (i + slides.length) % slides.length;
      frame.src = slides[at].currentSrc || slides[at].src;
      frame.alt = slides[at].alt;
      magnify(false);
    }
    const measurements = $('#measurements');
    $('a[href="#measurements"]')?.addEventListener('click', () => {
      const sheet = measurements?.closest('details');
      if (sheet) sheet.open = true;
    });
    trigger.hidden = false;
    trigger.addEventListener('click', () => {
      display(Math.max(0, slides.findIndex(im => im.classList.contains('on'))));
      modal.showModal();
      document.documentElement.classList.add('inspecting');
    });
    $('.loupe__close', modal).addEventListener('click', () => modal.close());
    modal.addEventListener('close', () => {
      document.documentElement.classList.remove('inspecting');
      gallery.querySelectorAll('.gthumb')[at]?.click();
      trigger.focus({preventScroll:true});
    });
    modal.querySelectorAll('[data-move]').forEach(b => {
      b.hidden = slides.length < 2;
      b.addEventListener('click', () => display(at + Number(b.dataset.move)));
    });
    modal.addEventListener('keydown', e => {
      if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.stopPropagation(); e.preventDefault(); display(at + (e.key === 'ArrowRight' ? 1 : -1));
    });
    zoom.setAttribute('aria-label', trigger.getAttribute('aria-label'));
    // 查看原图时按自然像素展示，避免将低分辨率图片二次插值。
    zoom.addEventListener('click', () => magnify(!surface.classList.contains('magnified')));
    frame.addEventListener('click', e => {
      const bounds = frame.getBoundingClientRect();
      magnify(!surface.classList.contains('magnified'), (e.clientX - bounds.left)/bounds.width, (e.clientY - bounds.top)/bounds.height);
    });
    surface.addEventListener('click', e => { if (e.target === surface) modal.close(); });
  }

  // 购物袋的价格和合计仍以服务器为准，尚未保存的修改不得被结算静默丢弃。
  const bag = $('.cart-layout');
  if (bag) {
    const quantities = Array.from(bag.querySelectorAll('.qty-input'));
    const note = $('.cart-pending', bag);
    const checkout = $('a.cart-checkout', bag);
    const target = checkout?.getAttribute('href');
    function pending() {
      let dirty = false;
      quantities.forEach(input => {
        const changed = input.value !== input.defaultValue;
        input.closest('.cart-row').classList.toggle('is-dirty', changed);
        dirty = dirty || changed;
      });
      note.hidden = !dirty;
      if (checkout) {
        checkout.setAttribute('aria-disabled', String(dirty));
        if (dirty) checkout.removeAttribute('href'); else checkout.setAttribute('href', target);
      }
    }
    function guardEdit(event) {
      const input = event.target.closest('.bag-update')?.querySelector('input.qty-input');
      const other = quantities.find(item => item !== input && item.value !== item.defaultValue);
      if (!input || !other) return;
      event.preventDefault();
      event.stopPropagation();
      other.focus();
    }
    const liveCart = document.documentElement.classList.contains('cart-js');
    if (!liveCart) {
      bag.addEventListener('click', guardEdit, true);
      bag.addEventListener('beforeinput', guardEdit, true);
      bag.addEventListener('input', pending);
      bag.addEventListener('change', pending);
      bag.addEventListener('click', e => { if (e.target.closest('[data-qty]')) pending(); });
      $('[data-reset-bag]', bag).addEventListener('click', () => { quantities.forEach(el => { el.value = el.defaultValue; }); pending(); });
    }
    // 每个更新表单使用自己的版本号，编辑中的其他行不应因一次提交被静默覆盖。
    const removal = $('.confirm-removal');
    let intent;
    if (removal?.showModal && typeof HTMLFormElement.prototype.requestSubmit === 'function') {
      bag.addEventListener('submit', event => {
        const form = event.target;
        if (event.defaultPrevented || !form.matches('.bag-remove') || form === intent && !removal.open) return;
        event.preventDefault();
        intent = form;
        const image = $('.bag-photo img', form.closest('article'));
        $('img', removal).src = image.src;
        $('h2', removal).textContent = image.alt;
        removal.showModal();
      });
      $('[data-accept]', removal).addEventListener('click', () => {
        const form = intent;
        removal.close();
        if (form) form.requestSubmit();
        intent = null;
      });
      $('[data-dismiss]', removal).addEventListener('click', () => removal.close());
      removal.addEventListener('close', () => { intent = null; });
    }
    if (!liveCart) {
      bag.addEventListener('submit', e => {
        const other = quantities.find(input => input.form !== e.target && input.value !== input.defaultValue);
        if (!other) return;
        e.preventDefault();
        other.focus();
      }, true);
      addEventListener('pageshow', pending);
      pending();
    }
  }
  const faq = $('.faq-search');
  if (faq) {
    faq.hidden = false;
    const rows = Array.from(document.querySelectorAll('.svc-faq'));
    faq.addEventListener('input', () => {
      const term = faq.value.trim().toLowerCase();
      rows.forEach(row => { row.hidden = !row.textContent.toLowerCase().includes(term); });
      $('#no-faq').hidden = rows.some(row => !row.hidden);
    });
  }
  const conversation = $('.svc-thread');
  if (conversation) conversation.scrollTop = conversation.scrollHeight;
  document.querySelectorAll('.svc-page textarea[maxlength]').forEach(field => {
    const counter = document.createElement('span');
    counter.className = 'care-length';
    counter.setAttribute('aria-hidden', 'true');
    field.after(counter);
    const update = () => { counter.textContent = `${field.value.length} / ${field.maxLength}`; };
    field.addEventListener('input', update);
    update();
  });
  const entry = $('.account-form');
  if (entry) {
    entry.querySelectorAll('input[type="password"]').forEach(input => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'reveal-pass'; button.textContent = entry.dataset.show;
      button.setAttribute('aria-controls',input.id);
      button.addEventListener('click', () => {
        const wasHidden = input.type === 'password';
        input.type = wasHidden ? 'text' : 'password';
        button.textContent = wasHidden ? entry.dataset.hide : entry.dataset.show;
        input.focus({preventScroll:true});
      });
      input.after(button);
    });
  }
})();
