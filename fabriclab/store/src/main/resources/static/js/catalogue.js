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
    const ease = 'cubic-bezier(.22,.61,.36,1)';
    catalogue.addEventListener('fl:catalogue', event => {
        reveal();
        if (!motion.matches || event.detail?.quiet) return;
        if (event.detail?.coverChanged) {
            const picture = catalogue.querySelector('.catalogue-cover__picture img');
            const copy = catalogue.querySelector('.catalogue-cover__copy');
            picture?.animate?.([{opacity:.38, transform:'scale(1.045)'},{opacity:1, transform:'none'}], {duration:480,easing:ease});
            copy?.animate?.([{opacity:.5, transform:'translateY(12px)'},{opacity:1, transform:'none'}], {duration:340,easing:ease});
        }
        const grid = catalogue.querySelector('.catgrid');
        if (!grid || grid.getBoundingClientRect().top >= innerHeight) return;
        Array.from(grid.querySelectorAll('.card')).slice(0, 8).forEach((card, index) => {
            card.animate?.([{opacity:.55,transform:'translateY(12px)'},{opacity:1,transform:'none'}], {duration:280,delay:Math.min(index, 4)*26,easing:ease,fill:'backwards'});
        });
    });
    reveal();
})();
