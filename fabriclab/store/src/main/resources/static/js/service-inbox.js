(() => {
  'use strict';
  const inbox = document.querySelector('[data-service-inbox]');
  if (!inbox || !window.fetch || !window.AbortController || !history.pushState) return;

  const serviceUrl = new URL(inbox.dataset.serviceUrl, location.href);
  const sameService = url => url.origin === serviceUrl.origin &&
    url.pathname.replace(/\/$/, '') === serviceUrl.pathname;
  const linkSelector = 'a[data-inbox-link]';
  const count = inbox.querySelector('.care-inbox-count');
  const openCount = inbox.querySelector('.care-open');
  const results = inbox.querySelector('.care-inbox-results');
  const error = inbox.querySelector('.care-inbox-error');
  const languageLink = document.querySelector('#masthead a.lang');
  const addressKey = url => url.pathname + url.search;
  let rendered = addressKey(new URL(location.href));
  let pending;

  function updateLanguageLink(url) {
    if (!languageLink) return;
    const target = new URL(url);
    target.searchParams.set('lang', inbox.dataset.serviceInbox === 'en' ? 'zh' : 'en');
    languageLink.href = target.pathname + target.search + target.hash;
  }

  async function load(url, push) {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    error.hidden = true;
    inbox.setAttribute('aria-busy', 'true');
    try {
      const target = new URL(url);
      target.hash = '';
      target.searchParams.delete('lang');
      if (!target.searchParams.has('thread')) target.searchParams.set('thread', inbox.dataset.thread);
      const response = await fetch(target, {
        credentials: 'same-origin',
        headers: { 'X-Service-View': 'inbox' },
        signal: request.signal
      });
      if (!response.ok || response.redirected) throw new Error();
      const html = await response.text();
      if (request.signal.aborted) return;
      const next = new DOMParser().parseFromString(html, 'text/html').querySelector('[data-service-inbox]');
      if (!next || next.dataset.serviceInbox !== inbox.dataset.serviceInbox) throw new Error();
      const nextResults = next.querySelector('.care-inbox-results');
      const nextCount = next.querySelector('.care-inbox-count');
      const nextOpenCount = next.querySelector('.care-open');
      const nextTabs = [...next.querySelectorAll('.svc-tabs a')];
      const tabs = [...inbox.querySelectorAll('.svc-tabs a')];
      if (!nextResults || !nextCount || !nextOpenCount || nextTabs.length !== tabs.length) throw new Error();

      // 表单校验失败会从 POST 路径渲染本页；用等价的 GET 地址记录原筛选状态。
      if (push && !sameService(new URL(location.href))) {
        const previous = new URL(inbox.querySelector('.svc-tabs [aria-current]').href);
        history.replaceState(history.state, '', previous);
        rendered = addressKey(previous);
      }
      // 只提交最新且完整的响应；筛选历史不重新创建对话或表单节点。
      if (push) history.pushState(null, '', url);
      const active = document.activeElement;
      const restoreFocus = results.contains(active);
      const listScroll = results.querySelector('.svc-list')?.scrollTop || 0;
      tabs.forEach((tab, i) => {
        const selected = nextTabs[i].hasAttribute('aria-current');
        tab.classList.toggle('on', selected);
        if (selected) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
        tab.href = nextTabs[i].getAttribute('href');
      });
      if (count.textContent !== nextCount.textContent) count.textContent = nextCount.textContent;
      if (openCount.textContent !== nextOpenCount.textContent) openCount.textContent = nextOpenCount.textContent;
      results.replaceChildren(...nextResults.childNodes);
      const list = results.querySelector('.svc-list');
      if (list) list.scrollTop = listScroll;
      if (restoreFocus) {
        const counterpart = [...results.querySelectorAll(linkSelector)]
          .find(link => link.dataset.inboxLink === active.dataset.inboxLink);
        (counterpart || inbox.querySelector('.svc-tabs [aria-current]'))?.focus({ preventScroll: true });
      }
      rendered = addressKey(url);
      updateLanguageLink(url);
    } catch {
      if (request.signal.aborted) return;
      error.querySelector('a').href = url.href;
      error.hidden = false;
    } finally {
      if (pending === request) {
        pending = null;
        inbox.removeAttribute('aria-busy');
      }
    }
  }

  inbox.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest(linkSelector);
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (!sameService(url)) return;
    event.preventDefault();
    url.hash = location.hash;
    const push = addressKey(url) !== addressKey(new URL(location.href));
    load(url, push);
  });

  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (!sameService(url)) return;
    if (addressKey(url) !== rendered) {
      load(url, false);
    } else {
      pending?.abort();
      error.hidden = true;
      updateLanguageLink(url);
    }
  });
})();
