/* 三个版面有各自的构图，换页保留相邻照片，等待新素材解码。 */
(() => {
  const cover = document.querySelector('.cover');
  if (!cover) return;
  const masthead = document.querySelector('.hdw');
  if (masthead) {
    const updateBar = () => masthead.classList.toggle('at-cover', scrollY < 44);
    addEventListener('scroll', updateBar, {passive:true});
    addEventListener('pageshow', updateBar);
    updateBar();
  }
  const controls = cover.querySelector('.cover-tabs');
  const tabs = [...controls.querySelectorAll('[data-page]')];
  const text = [...cover.querySelectorAll('h1 > *')];
  const pictures = [...cover.querySelectorAll('.plate')];
  const motion = matchMedia('(prefers-reduced-motion:no-preference)');
  const short = matchMedia('(max-width: 760px)');
  const captions = text.map(t => [t.textContent, t.dataset.second, t.dataset.third]);
  let page = 0, revision = 0;
  async function show(index) {
    const current = ++revision;
    const next = (index + tabs.length) % tabs.length;
    const visible = short.matches ? [next] : [next, (next + 1) % tabs.length];
    try {
      await Promise.all(visible.map(i => pictures[i].decode?.()));
    } catch (_) { return; }
    if (current !== revision) return;
    const changed = next !== page;
    page = next;
    cover.dataset.frame = String(page);
    tabs.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === page)));
    pictures.forEach((pic, i) => pic.setAttribute('aria-hidden', String(!visible.includes(i))));
    if (!changed) return;
    text.forEach((label,i) => {
      label.textContent = captions[i][page];
      if (motion.matches) label.animate?.([{opacity:0,transform:'translateY(18%)'},{opacity:1,transform:'none'}],{duration:510,delay:i*55,fill:'backwards',easing:'cubic-bezier(.22,.61,.36,1)'});
    });
  }
  controls.hidden = false;
  tabs.forEach((btn,i) => btn.addEventListener('click', () => show(i)));
  controls.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = (tabs.indexOf(e.target) + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
    tabs[i].focus(); show(i);
  });
  let start;
  cover.addEventListener('touchstart', e => { start = e.touches.length === 1 ? e.touches[0] : null; }, {passive:true});
  cover.addEventListener('touchend', e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(56, Math.abs(dy)*1.6)) show(page + (dx > 0 ? -1 : 1));
  });
  short.addEventListener('change', () => show(page));
  show(0);

  // 目录由真实链接驱动；触屏浏览到一行时同步展示相应造型。
  const rows = [...document.querySelectorAll('.wardrobe-index > a:not(.caption-link)')];
  const looks = [...document.querySelectorAll('.wardrobe-stage img')];
  const number = document.querySelector('[data-look-number]');
  let lookRevision = 0;
  async function choose(i) {
    if (!looks[i]) return;
    const id = ++lookRevision;
    looks[i].loading = 'eager';
    try { await looks[i].decode?.(); } catch (_) { return; }
    if (id !== lookRevision) return;
    rows.forEach((row,k) => row.classList.toggle('selected', k === i));
    looks.forEach((photo,k) => photo.classList.toggle('selected', k === i));
    number.textContent = String(i+1).padStart(2,'0');
  }
  rows.forEach((row,i) => {
    row.addEventListener('pointerenter', () => choose(i));
    row.addEventListener('focus', () => choose(i));
  });
  choose(0);
  if ('IntersectionObserver' in window) {
    const press = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        if (motion.matches) entry.target.animate?.([{opacity:.25,transform:'translateY(22px)'},{opacity:1,transform:'none'}],{duration:630,easing:'cubic-bezier(.22,.61,.36,1)'});
        press.unobserve(entry.target);
      }
    }, {rootMargin:'0px 0px -4%'});
    document.querySelectorAll('[data-print]').forEach(el => press.observe(el));
    const study = document.querySelector('.study-image img');
    const paragraphs = [...document.querySelectorAll('.study-notes article')];
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && motion.matches) {
          const pos = paragraphs.indexOf(entry.target);
          study.style.objectPosition = `50% ${[16,51,86][pos]}%`;
          study.style.scale = String([1,1.08,1.16][pos]);
        }
      });
    }, {rootMargin:'-30% 0px -36%'});
    paragraphs.forEach(el => observer.observe(el));
  }
})();
