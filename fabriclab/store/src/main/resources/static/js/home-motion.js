/* 型录只在用户翻页时换片，图片就绪前保留当前画面。 */
(function () {
  'use strict';
  var cover = document.querySelector('[data-campaign]');
  if (!cover) return;
  var photos = Array.from(cover.querySelectorAll('.campaign__photos img'));
  var controls = cover.querySelector('.campaign__controls');
  var current = 0, requested = 0;
  function turn(step) {
    requested = (requested + step + photos.length) % photos.length;
    var index = requested, photo = photos[index];
    function show() {
      if (requested !== index) return;
      photos[current].classList.remove('is-current');
      photos[current].setAttribute('aria-hidden', 'true');
      photo.removeAttribute('aria-hidden');
      photo.classList.add('is-current');
      current = index;
      controls.querySelector('b').textContent = String(index + 1).padStart(2, '0');
    }
    if (photo.complete && photo.naturalWidth) return show();
    photo.onload = show;
    photo.onerror = function () { if (requested === index) requested = current; };
    if (photo.dataset.src) photo.src = photo.dataset.src;
  }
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
