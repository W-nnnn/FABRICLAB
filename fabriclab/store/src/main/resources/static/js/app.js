/* FABRICLAB 用户端交互：页面切换动效、按钮反馈、滚动入场 */
/* 切换动效方向语义：fwd=系列间向前（内容左移、新页自右入）
   bwd=回退（内容右移、新页自左入） up=深入一层（旧页上移、新页自下升起）
   dn=退出层级（旧页下沉、上层自顶落回） fade=无向流程流转 */
(function () {
  'use strict';
  if (window.__flApp) return;
  window.__flApp = 1;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var page = document.querySelector('.page');
  var KEY = 'fl:nav';
  var OUT = { fwd: 'pg-out-fwd', bwd: 'pg-out-bwd', up: 'pg-out-up', dn: 'pg-out-dn', fade: 'pg-out-fade' };
  var IN = { fwd: 'pg-in-fwd', bwd: 'pg-in-bwd', up: 'pg-in-up', dn: 'pg-in-dn', fade: 'pg-in-fade' };
  /* 退出动画时长（毫秒），与 CSS 对齐后跳转 */
  var OUT_MS = { fwd: 220, bwd: 220, up: 230, dn: 210, fade: 190 };

  function sameOrigin(href) {
    try { return new URL(href, location.href).origin === location.origin; }
    catch (e) { return false; }
  }

  /* ---- 进入动画：读取上一页留下的方向 ---- */
  if (page && !reduce) {
    var dirIn = null;
    try { dirIn = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch (e) {}
    if (dirIn && IN[dirIn]) {
      page.classList.add(IN[dirIn]);
      setTimeout(function () { page.classList.remove(IN[dirIn]); }, 900);
    }
  }
  /* bfcache 返回：清洗残留的退出态（含前进后退恢复） */
  window.addEventListener('pageshow', function (e) {
    leaving = false;
    if (e.persisted && page) {
      Object.keys(OUT).forEach(function (k) { page.classList.remove(OUT[k]); });
    }
  });

  /* ---- 由被点击的链接推断方向 ---- */
  function dirOf(a) {
    var mark = a.getAttribute('data-nav');
    if (mark === 'back') return 'dn';
    if (mark === 'next') return 'fwd';
    if (mark === 'prev') return 'bwd';
    if (a.closest('.crumb')) return 'dn'; /* 面包屑：退出当前层级 */
    var nav = a.closest('.hnav');
    if (nav && a.classList.contains('hn')) {
      var items = Array.prototype.slice.call(nav.querySelectorAll('.hn'));
      var i = items.indexOf(a);
      var curEl = nav.querySelector('.hn.on');
      var ci = curEl ? items.indexOf(curEl) : -1;
      if (i >= 0 && ci >= 0 && i !== ci) return i > ci ? 'fwd' : 'bwd';
      return 'fade';
    }
    if (a.classList.contains('card')) return 'up'; /* 商品卡：深入详情 */
    return 'fade';
  }

  /* ---- 播放退出动画并延迟跳转（双击防抖） ---- */
  var leaving = false;
  function run(dir, done) {
    if (leaving) return;
    leaving = true;
    try { sessionStorage.setItem(KEY, dir); } catch (e) {}
    if (page) page.classList.add(OUT[dir]);
    setTimeout(done, OUT_MS[dir] || 220);
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#') return;
    if (a.target === '_blank' || a.hasAttribute('download')) return;
    if (!sameOrigin(a.href)) return;
    if (a.href === location.href || a.href === location.href + '#') return;
    if (reduce || document.startViewTransition) return; /* 原生跨文档转场与手动退出不叠加 */
    e.preventDefault();
    var target = a.href;
    run(dirOf(a), function () { window.location.href = target; });
  });

  /* ---- 表单提交：无向淡出，再接新页淡入 ---- */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || !f.tagName || f.tagName !== 'FORM') return;
    if (f.hasAttribute('data-pjax')) return; /* 局部刷新表单由账户中心处理 */
    if (e.defaultPrevented) return; /* 已有脚本阻止（校验失败），不接管 */
    if (reduce || !page || document.startViewTransition) return;
    var action = f.getAttribute('action') || location.href;
    if (!sameOrigin(action)) return;
    e.preventDefault();
    run('fade', function () { f.submit(); });
  });

  /* ---- 头部搜索：首次点击展开并聚焦，空关键字不提交 ---- */
  var sform = document.querySelector('.hdr form.inline');
  if (sform) {
    var sinput = sform.querySelector('input[type="text"]');
    var sbtn = sform.querySelector('button');
    if (sinput) {
      if (sbtn) sbtn.addEventListener('click', function (e) {
        if (!sform.classList.contains('open')) {
          e.preventDefault(); /* 首击只展开，不提交 */
          sform.classList.add('open');
        }
        sinput.focus();
      });
      sform.addEventListener('submit', function (e) {
        if (!sinput.value.trim()) { /* 空关键字：保持展开，不跳转 */
          e.preventDefault();
          sform.classList.add('open');
          sinput.focus();
        }
      });
      sinput.addEventListener('focus', function () { sform.classList.add('open'); });
      sform.addEventListener('focusout', function (e) {
        if (sform.contains(e.relatedTarget)) return;
        sform.classList.remove('open');
      });
      sinput.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { sinput.value = ''; sform.classList.remove('open'); sbtn.focus(); }
      });
    }
  }
})();

/* ============================================================ 商品图集 */
/* 主图切换：方向感知的横向对接位移——向后翻（下一张/缩略图/→）新图自右入、旧图向左出，
   向前翻反向。两张图不透明且首尾相接，全程无叠影、无闪白，也不会出现「像刷新」的闪跳。
   取消自动轮播：图集只跟随用户操作，阅读时画面不自行跳动。 */
(function () {
  'use strict';
  var root = document.querySelector('[data-gallery]');
  if (!root) return;
  var imgs = Array.prototype.slice.call(root.querySelectorAll('.gstage img'));
  var thumbs = Array.prototype.slice.call(root.querySelectorAll('.gthumb'));
  var counter = root.querySelector('.gcount');
  var n = imgs.length;
  if (!n) return;
  var idx = 0, cleanTimer = null;

  function pad(x) { return (x < 10 ? '0' : '') + x; }

  function paint() {
    thumbs.forEach(function (t, k) { t.classList.toggle('on', k === idx); t.setAttribute('aria-pressed', String(k === idx)); });
    imgs.forEach(function (im, k) { im.setAttribute('aria-hidden', String(k !== idx)); });
    if (counter) counter.textContent = pad(idx + 1) + ' / ' + pad(n);
  }

  function show(i, dir) {
    i = ((i % n) + n) % n;
    if (i === idx) return;
    dir = dir < 0 ? -1 : 1;
    var incoming = imgs[i], outgoing = imgs[idx];

    /* 1. 入场图先以无过渡状态移到画面外侧（右入 / 左入） */
    incoming.classList.remove('on', 'off', 'l', 'r');
    incoming.classList.add(dir > 0 ? 'pre-r' : 'pre-l');
    void incoming.offsetWidth;
    /* 2. 解除起点后入场：位移回 0，与出场图首尾相接 */
    incoming.classList.remove('pre-r', 'pre-l');
    incoming.classList.add('on');
    /* 3. 出场图保持不透明反向滑出（不淡出，避免中途半透明叠成重影） */
    outgoing.classList.remove('on', 'pre-r', 'pre-l');
    outgoing.classList.add('off', dir > 0 ? 'l' : 'r');

    idx = i;
    paint();

    /* 过渡结束后清理离场标记：此刻该图已不可见，不会引起视觉变化 */
    clearTimeout(cleanTimer);
    cleanTimer = setTimeout(function () {
      imgs.forEach(function (im) {
        if (!im.classList.contains('on')) im.classList.remove('off', 'l', 'r');
      });
    }, 480);
  }

  thumbs.forEach(function (t, k) {
    t.addEventListener('click', function () { show(k, k >= idx ? 1 : -1); });
  });
  var prev = root.querySelector('.garrow.prev'), next = root.querySelector('.garrow.next');
  if (prev) prev.addEventListener('click', function () { show(idx - 1, -1); });
  if (next) next.addEventListener('click', function () { show(idx + 1, 1); });

  /* 键盘左右方向键：仅当图集在视口内且焦点不在输入框时生效 */
  document.addEventListener('keydown', function (e) {
    if (document.querySelector('dialog[open]') || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    var r = root.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    var step = e.key === 'ArrowLeft' ? -1 : 1;
    show(idx + step, step);
  });

  /* 详情区图集联动：切换到对应主图并回到图集位置 */
  Array.prototype.forEach.call(document.querySelectorAll('[data-jump]'), function (b) {
    b.addEventListener('click', function () {
      var i = parseInt(b.getAttribute('data-jump'), 10);
      if (isNaN(i)) i = 0;
      show(i, i >= idx ? 1 : -1);
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  /* 初始图直接呈现，不播放过渡 */
  imgs.forEach(function (im, k) { im.classList.toggle('on', k === 0); });
  paint();
})();

/* ============================================================ 数量步进器 */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 数字微跳：值变化时给输入框一个短促的上跳回弹 */
  function tick(input) {
    if (reduce) return;
    input.classList.remove('tick');
    void input.offsetWidth; /* 强制重排以重放动画 */
    input.classList.add('tick');
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-qty]'), function (box) {
    var input = box.querySelector('input');
    if (!input || input.disabled) return;
    var minus = box.querySelector('[data-minus]');
    var plus = box.querySelector('[data-plus]');

    function set(v) {
      v = parseInt(v, 10);
      if (isNaN(v)) v = 1;
      v = Math.min(99, Math.max(1, v));
      if (v !== (parseInt(input.value, 10) || 1)) tick(input);
      input.value = v;
    }
    if (minus) minus.addEventListener('click', function () {
      set((parseInt(input.value, 10) || 1) - 1);
    });
    if (plus) plus.addEventListener('click', function () {
      set((parseInt(input.value, 10) || 1) + 1);
    });
    input.addEventListener('change', function () { set(input.value); });
  });

  /* 无按钮的裸数量框（购物袋页）：直接改数也微跳 */
  Array.prototype.forEach.call(document.querySelectorAll('.qbox input'), function (input) {
    if (input.closest('[data-qty]')) return;
    input.addEventListener('change', function () { tick(input); });
  });
})();

/* ============================================================ 账户中心 */
/* 左侧板块在当前页内切换；订单面板的筛选/搜索/分页走局部刷新，不整页跳转 */
(function () {
  'use strict';
  var pane = document.getElementById('opanel');
  if (!pane) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- 板块切换（hash 记忆，前进后退可用；新板块上浮进场） ---- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.anav [data-pane]'));
  function showPane(name) {
    tabs.forEach(function (t) {
      t.classList.toggle('on', t.dataset.pane === name);
      if (t.dataset.pane === name) t.setAttribute('aria-current','page'); else t.removeAttribute('aria-current');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.apane'), function (p) {
      var on = p.id === 'pane-' + name;
      p.hidden = !on;
      if (on && !reduce) {
        p.classList.remove('pane-in');
        void p.offsetWidth;
        p.classList.add('pane-in');
      }
    });
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function (e) {
      e.preventDefault();
      var name = t.getAttribute('data-pane');
      showPane(name);
      if (location.hash !== '#' + name) history.pushState(null, '', '#' + name);
    });
  });
  /* 快捷卡「账户设置」同页切换 */
  Array.prototype.forEach.call(document.querySelectorAll('[data-pane-link]'), function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var name = a.getAttribute('data-pane-link');
      showPane(name);
      if (location.hash !== '#' + name) history.pushState(null, '', '#' + name);
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  });
  var initial = (location.hash || '#orders').slice(1);
  showPane(document.getElementById('pane-' + initial) ? initial : 'orders');

  /* ---- 订单面板局部刷新：轻暗 → 换内容 → 上浮入场 ---- */
  var busy = false;
  function load(url, push) {
    if (busy) return;
    busy = true;
    var t0 = Date.now();
    pane.classList.add('loading');
    fetch(url, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (text) {
        var doc = new DOMParser().parseFromString(text, 'text/html');
        var next = doc.getElementById('opanel');
        /* 最快路径下也保留一小段暗场，让「换页」被感知到 */
        var wait = Math.max(0, 170 - (Date.now() - t0));
        setTimeout(function () {
          if (!next) { window.location.assign(url); return; }
          pane.innerHTML = next.innerHTML;
          ['.mband .mstat .n', '#pane-orders > div:first-child .tiny'].forEach(function (selector) {
            var old = document.querySelector(selector), fresh = doc.querySelector(selector);
            if (old && fresh) old.textContent = fresh.textContent;
          });
          if (push && history.pushState) history.pushState(null, '', url);
          pane.classList.remove('loading');
          if (!reduce) {
            pane.classList.remove('swapped');
            void pane.offsetWidth;
            pane.classList.add('swapped');
          }
          busy = false;
        }, wait);
      })
      .catch(function () { window.location.href = url; });
  }
  pane.addEventListener('click', function (e) {
    var a = e.target.closest('a.ptab, a.pglink');
    if (!a) return;
    e.preventDefault();
    load(a.href, true);
  });
  pane.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-pjax]');
    if (!f) return;
    e.preventDefault();
    var qs = new URLSearchParams(new FormData(f)).toString();
    load(f.getAttribute('action') + (qs ? '?' + qs : ''), true);
  });
  window.addEventListener('popstate', function () {
    var key = location.hash.slice(1);
    showPane(document.getElementById('pane-' + key) ? key : 'orders');
    if (!key || key === 'orders') load(location.href, false);
  });
})();

/* ============================================================ 选购列表局部刷新 */
/* 左侧系列线、类型、排序、筛选标签、关键字查询、翻页：只替换 #catalog 里的内容，
   不整页跳转——整页切走再切回会有一帧空白，看起来就是「一闪」。
   商品卡仍走整页过渡（深入详情，属层级变化）。 */
(function () {
  'use strict';
  var region = document.getElementById('catalog');
  if (!region) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var busy = false, seq = 0, pending = null, fitTimer = null;

  /* ---- 商品网格内滚（有意设计的功能）：网格锁定整 3 行，鼠标在商品上滚轮滚商品；
     网格到边界后滚轮整格接力给整页，不留「半格被网格吞掉、页面停一拍」的顿挫；
     上下渐隐标示「还有货 / 已滚过」。图片加载会改行高，ResizeObserver 自动重算。 */
  var gridBox = null, gridTimer = null, gridObs = null, gridObserved = null;

  function currentGrid() {
    if (!gridBox || !gridBox.isConnected) gridBox = region.querySelector('.catgrid');
    return gridBox;
  }
  function updateFades() {
    var box = currentGrid();
    if (!box) return;
    if (getComputedStyle(box).overflowY !== 'auto') { box.classList.remove('fade-t', 'fade-b'); return; }
    var max = box.scrollHeight - box.clientHeight;
    box.classList.toggle('fade-t', box.scrollTop > 4);
    box.classList.toggle('fade-b', max > 4 && box.scrollTop < max - 4);
  }
  function fitGrid() {
    var box = currentGrid();
    if (!box) return;
    if (window.matchMedia && window.matchMedia('(max-width: 1024px)').matches) {
      box.style.height = ''; /* 窄屏恢复单层滚动 */
      updateFades();
      return;
    }
    var grid = box.querySelector('.g4');
    var card = grid && grid.querySelector('.card');
    if (!card) { box.style.height = ''; updateFades(); return; }
    /* 中英文商品名换行会改变各行高度；按实际行轨计算，短列表不留空行。 */
    var tracks = getComputedStyle(grid);
    var limit = region.dataset.density === 'large' ? 2 : 3;
    var rows = tracks.gridTemplateRows.split(' ').slice(0, limit).map(parseFloat);
    if (!rows.every(Number.isFinite)) { box.style.height = ''; return; }
    var h = rows.reduce(function (total, row) { return total + row; }, 0);
    box.style.height = Math.ceil(h + (rows.length - 1) * (parseFloat(tracks.rowGap) || 0)) + 2 + 'px';
    updateFades();
    if (window.ResizeObserver && grid !== gridObserved) {
      if (gridObs) gridObs.disconnect();
      gridObs = new ResizeObserver(function () { fitGrid(); });
      gridObs.observe(grid);
      gridObserved = grid;
    }
  }
  function refitGrid() { clearTimeout(gridTimer); gridTimer = setTimeout(fitGrid, 120); }
  fitGrid();
  region.addEventListener('fl:measure', fitGrid);
  window.addEventListener('load', fitGrid);
  window.addEventListener('resize', refitGrid);
  /* 网格内滚动位置变化（含图片加载后的高度重算）都刷新渐隐 */
  region.addEventListener('scroll', function () { updateFades(); }, true);

  /* 边界无缝接力：网格已到边界再朝同方向滚时，把整格滚轮交给页面
     （preventDefault 后手动滚页）。交给浏览器默认链会出现「网格吞半格、
     页面慢一拍」的两段式顿挫，这里显式接管，一次滚轮事件动线不断。 */
  region.addEventListener('wheel', function (e) {
    if (e.deltaMode !== 0 || !e.deltaY) return;
    var box = e.target && e.target.closest ? e.target.closest('.catgrid') : null;
    if (!box) return;
    if (getComputedStyle(box).overflowY !== 'auto') return;
    var max = box.scrollHeight - box.clientHeight;
    if (max <= 4) return; /* 内容不满三行：无需内滚，页面自然接管 */
    var down = e.deltaY > 0;
    var atEdge = down ? box.scrollTop >= max - 1 : box.scrollTop <= 1;
    if (atEdge) {
      e.preventDefault();
      window.scrollBy(0, e.deltaY);
    }
  }, { passive: false });

  /* 首次访问（还没有会话 Cookie）时 Thymeleaf 会把会话号写进路径：
     /category;STORESESSION=xxx。它不是真实路径，不剥掉就会被当成「换页」，
     排序与筛选全部退回整页跳转，即时反馈也就永远不会出现。 */
  function cleanPath(path) {
    return String(path).replace(/;[A-Za-z]+SESSION=[^/?]*/i, '');
  }

  /* 同一路径才算「换筛选」；/product 等属于换页，交给页面过渡 */
  function samePath(url) {
    try { return cleanPath(new URL(url, location.href).pathname) === cleanPath(location.pathname); }
    catch (e) { return false; }
  }

  /* 服务端会把未选条件渲染成空参数，地址栏里去掉它们，保持可读 */
  function tidy(url) {
    try {
      var u = new URL(url, location.href);
      Array.from(u.searchParams.keys()).forEach(function (k) {
        if (!u.searchParams.get(k)) u.searchParams.delete(k);
      });
      return cleanPath(u.pathname) + u.search;
    } catch (e) { return url; }
  }

  function topOf() {
    var hdr = document.querySelector('.hdw');
    var off = hdr ? hdr.getBoundingClientRect().height : 0;
    return Math.max(0, region.getBoundingClientRect().top + window.pageYOffset - off - 10);
  }

  function load(url, mode, force, quiet, hold) {
    url = tidy(url);
    if (busy) { pending = { url: url, mode: mode, quiet: quiet, hold: hold }; return; } /* 连点：记住最后一击，结束后再来 */
    if (!force && url === location.pathname + location.search) return;
    busy = true;
    var mine = ++seq;
    var t0 = Date.now();
    region.classList.remove('swapped');
    /* 即时搜索不暗整块（连续输入会闪），只在输入框与顶部进度线上给反馈 */
    if (!reduce) region.classList.add(quiet ? 'searching' : 'busy');
    fetch(url, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) {
        if (mine !== seq) return;
        var next = new DOMParser().parseFromString(html, 'text/html').getElementById('catalog');
        /* 最快路径下也留住一小段暗场；排序留得更久，让「正在应用」看得见 */
        var wait = Math.max(0, (hold || 130) - (Date.now() - t0));
        setTimeout(function () {
          /* 局部取的内容可能与当前节点数不同：内容在暗场期间换掉，看不出跳变 */
          var keepFocus = document.activeElement
            && document.activeElement.closest
            && document.activeElement.closest('form[data-search]');
          if (!next) { window.location.assign(url); return; }
          // 快速连输时不能用较早响应覆盖尚未提交的新文字。
          if (quiet && keepFocus && tidy(formUrl(keepFocus)) !== url) {
            busy = false;
            region.classList.remove('busy', 'searching');
            var newer = pending;
            pending = null;
            if (newer) load(newer.url, newer.mode, true, newer.quiet, newer.hold);
            return;
          }
          if (next) {
            region.innerHTML = next.innerHTML;
            region.dispatchEvent(new Event('fl:catalogue'));
            /* 换页/换筛选后网格是新节点：滚回顶部，再按新内容重算高度与渐隐 */
            var gb = region.querySelector('.catgrid');
            if (gb) gb.scrollTop = 0;
            fitGrid();
          }
          /* 即时搜索会重建输入框，把焦点与光标接回去，用户能连续输入 */
          if (keepFocus) {
            var ni = region.querySelector('form[data-search] input[name=keyword]');
            if (ni) {
              ni.focus({ preventScroll: true });
              try { ni.setSelectionRange(ni.value.length, ni.value.length); } catch (err) {}
            }
          }
          if (mode === 'push' && history.pushState) history.pushState(null, '', url);
          else if (mode === 'replace' && history.replaceState) history.replaceState(null, '', url);
          region.classList.remove('busy', 'searching');
          if (!reduce && !quiet) {
            void region.offsetWidth;
            region.classList.add('swapped');
            clearTimeout(fitTimer);
            fitTimer = setTimeout(function () { region.classList.remove('swapped'); }, 320);
          }
          busy = false;
          var nx = pending; /* 等待期间的点击只在最后生效，不丢操作 */
          pending = null;
          if (nx) load(nx.url, nx.mode, true, nx.quiet, nx.hold);
        }, wait);
      })
      .catch(function () {
        busy = false;
        pending = null;
        region.classList.remove('busy', 'searching');
        window.location.href = url; /* 取不到就退回整页跳转 */
      });
  }

  /* ---- 接管：同一路径的跳转都改成换这一块 ---- */
  function formUrl(f) {
    var qs = new URLSearchParams();
    new FormData(f).forEach(function (v, k) {
      if (String(v).trim() !== '') qs.append(k, v);
    });
    /* 首次访问时 Thymeleaf 会在 action 上挂 ;SESSION= 路径参数，地址栏不该出现它 */
    var action = (f.getAttribute('action') || location.pathname)
      .replace(/;[A-Za-z]+SESSION=[^?/]*/i, '');
    return action + (qs.toString() ? '?' + qs.toString() : '');
  }

  /* 该链接是否由本模块处理：同路径、非新窗口、非切语言 */
  function takeable(a) {
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#') return false;
    if (a.target === '_blank' || a.hasAttribute('download')) return false;
    if (a.classList.contains('lang')) return false; /* 切语言要整页重建，头部也得换 */
    try {
      if (new URL(a.href, location.href).searchParams.has('lang')) return false;
    } catch (err) {}
    return samePath(a.href);
  }

  function onClick(e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a');
    if (!a || !takeable(a)) return;
    /* 置位 defaultPrevented 后，document 上的页面退出动画会自动跳过 */
    e.preventDefault();
    if (a.href === location.href) return;
    var isSort = a.classList.contains('sortlink');
    if (isSort) {
      if (tidy(a.href) === location.pathname + location.search) return; /* 条件没变，不给假反馈 */
      /* 按下的这一刻就反馈：按钮进入待应用态，状态行显示「正在应用排序…」 */
      a.classList.add('sortlink--pending');
      region.classList.add('busy');
    }
    load(a.href, 'push', false, false, isSort ? 260 : 0);
    if (a.classList.contains('pglink') || a.classList.contains('ln') || a.classList.contains('ls')) {
      /* 换页与换系列线（含系列大块目录）：内容整块更换，视口回到这块的顶部 */
      window.scrollTo({ top: topOf(), behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  region.addEventListener('click', onClick);

  var searchTimer = null;
  function submitSearch(f) {
    if (f.requestSubmit) f.requestSubmit();
    else f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  region.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.tagName !== 'FORM') return;
    e.preventDefault();
    clearTimeout(searchTimer);
    /* 即时搜索用 replace，避免每个字都往浏览器历史里塞一条 */
    var quiet = f.hasAttribute('data-search');
    load(formUrl(f), quiet ? 'replace' : 'push', false, quiet);
  });

  /* 顶部搜索：停止输入 420ms 即筛选，局部换内容、不整页跳 */
  region.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || t.name !== 'keyword' || !t.form || !t.form.hasAttribute('data-search')) return;
    if (e.isComposing) return; /* 中文输入法组词期间不打断 */
    clearTimeout(searchTimer);
    var f = t.form;
    searchTimer = setTimeout(function () { submitSearch(f); }, 420);
  });

  /* 清除按钮只清关键字，保留系列线、类型与排序 */
  region.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('.csearch__clear');
    if (!c) return;
    var f = c.closest('form[data-search]');
    var inp = f && f.querySelector('input[name=keyword]');
    if (!inp) return;
    inp.value = '';
    inp.focus({ preventScroll: true });
    submitSearch(f);
  });

  /* 顶部系列条与头部搜索不在 #catalog 内：在选购页换系列同样只换这一块，
     否则整页淡出淡入又是一次闪白。其余页面没有 #catalog，照旧整页过渡。
     用捕获阶段，先于 document 上的页面过渡接管。 */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a');
    if (!a || a.closest('#catalog') || !takeable(a) || a.href === location.href) return;
    e.preventDefault();
    load(a.href, 'push');
    if (a.classList.contains('hn') || a.classList.contains('ln')) {
      window.scrollTo({ top: topOf(), behavior: reduce ? 'auto' : 'smooth' });
    }
  }, true);

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.tagName !== 'FORM' || f.closest('#catalog')) return;
    if (e.defaultPrevented || !samePath(f.action || location.pathname)) return;
    var kw = f.querySelector('input[name="keyword"]');
    if (kw && !kw.value.trim()) return; /* 空搜索不提交，交给头部展开逻辑 */
    e.preventDefault();
    load(formUrl(f), 'push');
  }, true);

  /* 前进 / 后退回到某个筛选状态：按地址重取这一块 */
  window.addEventListener('popstate', function () {
    if (samePath(location.href)) load(location.href, 'none', true);
  });
})();

/* ============================================================ 面料档案章节侧轨 */
(function () {
  'use strict';
  var rail = document.querySelector('.fa-rail');
  if (!rail) return;
  var stops = Array.prototype.slice.call(rail.querySelectorAll('.fa-rail__stop'));
  var chapters = stops.map(function (s) { return document.querySelector(s.getAttribute('href')); })
                      .filter(Boolean);
  if (!chapters.length) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 点击平滑跳章：目标停在双层吸顶头部之下 */
  stops.forEach(function (s) {
    s.addEventListener('click', function (e) {
      var t = document.querySelector(s.getAttribute('href'));
      if (!t) return;
      e.preventDefault();
      var hdr = document.querySelector('.hdw');
      var off = hdr ? hdr.getBoundingClientRect().height : 0;
      window.scrollTo({ top: t.getBoundingClientRect().top + window.pageYOffset - off - 16,
                        behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  /* 滚动点亮：视口 35% 高度线压过哪一章的顶端，就点亮哪一刻度 */
  function paint() {
    var line = window.innerHeight * 0.35, cur = 0;
    chapters.forEach(function (c, i) {
      if (c.getBoundingClientRect().top <= line) cur = i;
    });
    stops.forEach(function (s, i) { s.classList.toggle('on', i === cur); });
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { paint(); ticking = false; });
  }, { passive: true });
  paint();
})();
