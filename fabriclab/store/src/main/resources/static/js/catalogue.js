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
    catalogue.addEventListener('fl:catalogue', reveal);
    reveal();
})();
