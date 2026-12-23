// Keep the current chapter in view after a partial catalogue update on narrow screens.
(() => {
    const catalogue = document.getElementById('catalog');
    if (!catalogue) return;
    const reveal = () => {
        const rail = catalogue.querySelector('.catalogue-index');
        const current = rail?.querySelector('[aria-current="page"]');
        if (!current || rail.scrollWidth <= rail.clientWidth) return;
        const offset = current.getBoundingClientRect().left - rail.getBoundingClientRect().left;
        rail.scrollLeft += offset - (rail.clientWidth - current.offsetWidth) / 2;
    };
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    // 商品网格边缘由浏览器原生滚动链路接力，脚本只负责页内按钮。
    catalogue.addEventListener('click', event => {
        if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest('.catalogue-cover__browse');
        const target = catalogue.querySelector('#catalogue-results');
        if (!link || !target) return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
        target.focus({preventScroll: true});
        target.scrollIntoView({behavior: motion.matches ? 'smooth' : 'instant', block: 'start'});
    });
    catalogue.addEventListener('fl:catalogue', reveal);
    reveal();
})();
