// 章节位置反馈独立于动画；不接管原生锚点或键盘滚动。
(() => {
    const root = document.querySelector('.lookbook');
    if (!root) return;
    const chapters = Array.from(root.querySelectorAll('.lookbook-chapter'));
    const links = Array.from(root.querySelectorAll('.lookbook-chapters a'));
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    const rail = root.querySelector('.lookbook-chapters');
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
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            if (motion.matches) entry.target.animate?.(
                [{opacity:.5, transform:'translateY(18px)'}, {opacity:1, transform:'none'}],
                {duration:470, easing:'cubic-bezier(.22,.61,.36,1)'}
            );
            observer.unobserve(entry.target);
        }
        schedule();
    }, {threshold:.12});
    chapters.forEach(el => observer.observe(el));
    schedule();
})();
