/* 版面增强：不接管交易请求，关闭脚本时继续使用普通链接与表单。 */
(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const cover = $('.campaign');
  const book = $('.hm-lines');

  // 以每个跨页自身的位置驱动照片和书脊，保留浏览器原生滚动与键盘导航。
  if (cover) {
    let scheduled = false;
    function compose() {
      scheduled = false;
      const rect = cover.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, -rect.top / rect.height));
      cover.style.setProperty('--turn', motion.matches ? progress : 0);
    }
    function request() {
      if (!scheduled) { scheduled = true; requestAnimationFrame(compose); }
    }
    addEventListener('scroll', request, {passive:true});
    addEventListener('resize', request);
    motion.addEventListener('change', request);
    compose();
    let start;
    cover.addEventListener('touchstart', e => { start = e.touches.length === 1 ? e.touches[0] : null; }, {passive:true});
    cover.addEventListener('touchend', e => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > Math.max(60, Math.abs(dy) * 1.6)) $(dx < 0 ? '[data-step="1"]' : '[data-step="-1"]', cover)?.click();
    });
  }
  if (book) {
    const intro = $('.folio-intro');
    const number = $('.folio-mark', intro);
    const links = Array.from(book.querySelectorAll('a'));
    function index(el) {
      number.textContent = el ? $('i', el).textContent : 'VII';
      intro.classList.toggle('is-reading', Boolean(el));
    }
    for (const link of links) {
      link.addEventListener('pointerenter', () => index(link));
      link.addEventListener('focus', () => index(link));
    }
    book.addEventListener('pointerleave', () => index(null));
    book.addEventListener('focusout', e => { if (!book.contains(e.relatedTarget)) index(null); });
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
    bag.addEventListener('input', pending);
    bag.addEventListener('change', pending);
    bag.addEventListener('click', e => { if (e.target.closest('[data-qty]')) pending(); });
    $('[data-reset-bag]', bag).addEventListener('click', () => { quantities.forEach(el => { el.value = el.defaultValue; }); pending(); });
    addEventListener('pageshow', pending);
    pending();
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
