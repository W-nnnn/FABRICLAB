/* 型录只在用户翻页时换片，图片就绪前保留当前画面。 */
(function () {
  'use strict';
  var cover = document.querySelector('[data-campaign]');
  if (!cover) return;
  var photos = Array.from(cover.querySelectorAll('.campaign__photos img'));
  var controls = cover.querySelector('.campaign__controls');
  var requested = 0;
  var single = window.matchMedia('(max-width: 760px)');
  function turn(step) {
    requested = (requested + step + photos.length) % photos.length;
    var index = requested, facing = (index + 1) % photos.length;
    var visible = single.matches ? [photos[index]] : [photos[index], photos[facing]];
    Promise.all(visible.map(function (img) {
      return img.decode ? img.decode() : Promise.resolve();
    })).then(function () {
      if (requested !== index) return;
      photos.forEach(function (img, i) {
        img.classList.toggle('is-current', i === index);
        img.classList.toggle('is-facing', i === facing);
        img.setAttribute('aria-hidden', String(i !== index && (single.matches || i !== facing)));
      });
      controls.querySelector('b').textContent = String(index + 1).padStart(2, '0');
    }).catch(function () {
      if (requested === index) requested = photos.findIndex(function (img) { return img.classList.contains('is-current'); });
    });
  }
  single.addEventListener('change', function () { turn(0); });
  turn(0);
  if (controls && photos.length > 1) {
    controls.hidden = false;
    controls.querySelector('.folio span').textContent = String(photos.length).padStart(2, '0');
    controls.addEventListener('click', function (event) {
      var button = event.target.closest('[data-step]');
      if (button) turn(Number(button.dataset.step));
    });
    controls.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      turn(event.key === 'ArrowRight' ? 1 : -1);
    });
  }

  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('revealed');
      observer.unobserve(entry.target);
    });
  }, {rootMargin: '0px 0px 32px'});
  document.querySelectorAll('[data-hm], [data-hm-group] > *').forEach(function (el) {
    observer.observe(el);
  });
})();
