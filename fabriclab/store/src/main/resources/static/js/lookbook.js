// 页内锚点独立滚动，不触发换页动效。
(() => {
    const root = document.querySelector('.lookbook');
    if (!root) return;
    const chapters = Array.from(root.querySelectorAll('.lookbook-chapter'));
    const links = Array.from(root.querySelectorAll('.lookbook-chapters a'));
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    const rail = root.querySelector('.lookbook-chapters');
    root.addEventListener('click', event => {
        if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest('.lookbook-cta, .lookbook-chapters a');
        const target = link && document.getElementById(link.hash.slice(1));
        if (!target) return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
        target.focus({preventScroll: true});
        target.scrollIntoView({behavior: motion.matches ? 'smooth' : 'instant', block: 'start'});
    });
    if (!rail || !chapters.length || !('IntersectionObserver' in window)) return;
    let frame = 0;
    const paint = () => {
        frame = 0;
        const line = rail.getBoundingClientRect().bottom + 36;
        const visible = chapters.filter(el => el.getBoundingClientRect().bottom > line && el.getBoundingClientRect().top < innerHeight * .78);
        const chapter = visible.find(el => el.id === location.hash.slice(1)) || visible[0];
        links.forEach(link => {
            const selected = chapter && link.hash === '#' + chapter.id;
            if (selected) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
    window.addEventListener('scroll', schedule, {passive:true});
    window.addEventListener('resize', schedule);
    window.addEventListener('hashchange', schedule);
    window.addEventListener('popstate', schedule);
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer.unobserve(entry.target);
        }
        schedule();
    }, {threshold:.12});
    chapters.forEach(el => observer.observe(el));
    schedule();
})();
