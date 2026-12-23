// Sidebar button that opens the portfolio admin.
(() => {
  const add = () => {
    const nav = document.querySelector('#sidebar nav');
    if (!nav || nav.querySelector('[data-admin]')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav-btn';
    b.dataset.admin = '1';
    b.title = 'Portfolio admin';
    b.setAttribute('aria-label', 'Portfolio admin');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>';
    b.onclick = (e) => { e.stopPropagation(); location.href = 'https://admin.itsnazmul.cv'; };
    nav.append(b);
  };
  add();
  new MutationObserver(add).observe(document.body, { childList: true, subtree: true });
})();
