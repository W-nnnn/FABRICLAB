/* 章节采用原生锚点，保留键盘焦点、地址栏和前进后退。 */
(() => {
  'use strict';
  const index = document.querySelector('.journal-index');
  if (!index) return;
  const links = [...index.querySelectorAll('.fa-index__item')];
  const chapters = links.map(link => document.getElementById(link.hash.slice(1)));
  const progress = document.querySelector('.fa-progress');
  const root = document.documentElement;

  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.animate?.([{opacity: .8, transform: 'translateY(4px)'}, {opacity: 1, transform: 'none'}],
          {duration: 180, easing: 'ease-out'});
        observer.unobserve(entry.target);
      }
    });
    document.querySelectorAll('.fa-reveal').forEach(el => {
      if (el.getBoundingClientRect().top >= innerHeight) observer.observe(el);
    });
  }

  let current = -1;
  let scheduled = false;
  function update() {
    scheduled = false;
    const edge = index.getBoundingClientRect().bottom + 2;
    let active = 0;
    chapters.forEach((chapter, i) => {
      if (chapter.getBoundingClientRect().top <= edge) active = i;
    });
    if (active !== current) {
      current = active;
      links.forEach((link, i) => {
        if (i === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
        chapters[i].classList.toggle('is-current', i === current);
      });
    }
    const range = root.scrollHeight - innerHeight;
    progress.value = range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 0;
  }
  function requestUpdate() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }
  addEventListener('scroll', requestUpdate, {passive: true});
  addEventListener('resize', requestUpdate);
  addEventListener('load', requestUpdate);
  document.querySelectorAll('.journal-traits').forEach(el => el.addEventListener('toggle', requestUpdate));
  update();
})();
