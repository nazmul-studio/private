/* Theme helper: turns plain-text buttons (Delete, Remove, Add, Select ...) into small icon buttons with tooltips and keeps the sidebar count
   badges tidy. It only changes the look of buttons; every click handler and id is untouched. Runs again whenever the page re-renders. */
(() => {
  const S = (d) => `<svg data-ic="1" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    check: '<path d="M5 13l4 4L19 7"/>',
    selectall: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4z"/>',
    rotate: '<path d="M3 12a9 9 0 109-9 9 9 0 00-6.7 3L3 8"/><path d="M3 3v5h5"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 017.5-2"/>',
    logout: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
    minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
    folderplus: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M12 11v6M9 14h6"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    play: '<path d="M8 5v14l11-7z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4.1M6.6 6.6A17 17 0 002 12s3.6 7 10 7a9.7 9.7 0 004.4-1"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>',
    sparkle: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  };
  // exact button text (lower case) -> [icon, tooltip]
  const D = {
    select: ['selectall', 'Select'], done: ['check', 'Done'], all: ['selectall', 'Select all'], clear: ['x', 'Clear'], favorite: ['star', 'Favorite'], 'add to…': ['folderplus', 'Add to…'],
    remove: ['minus', 'Remove'], restore: ['rotate', 'Restore'], 'restore all': ['rotate', 'Restore all'], 'empty trash': ['trash', 'Empty Trash'], trash: ['trash', 'Move to Trash'],
    delete: ['trash', 'Delete'], 'delete forever': ['trash', 'Delete forever'], rename: ['edit', 'Rename'], edit: ['edit', 'Edit'], archive: ['archive', 'Archive'],
    'sign out': ['logout', 'Sign out'], unlock: ['unlock', 'Unlock'], 'lock vault': ['lock', 'Lock vault'], cancel: ['x', 'Cancel'], close: ['x', 'Close'],
    block: ['ban', 'Block'], allow: ['check', 'Allow'], add: ['plus', 'Add'], apply: ['check', 'Apply'], resume: ['play', 'Resume'], discard: ['x', 'Discard'],
    'start stream': ['play', 'Start stream'], 'stop stream': ['stop', 'Stop stream'], 'download logs': ['download', 'Download logs'], 'clear all logs': ['trash', 'Clear all logs'],
    'hide details': ['eyeoff', 'Hide details'], 'reveal sensitive details': ['eye', 'Reveal details'], 'analyse photos': ['sparkle', 'Analyse photos'], 'retry failed': ['rotate', 'Retry failed'],
    'new album': ['plus', 'New album'], 'new folder': ['plus', 'New folder'],
  };
  const SKIP = '[data-ff],[data-tab],[data-a="nav"],[data-a="acc"],[data-a="tf"],[data-act="tab"],.nav-btn,.pv-sw,.vx-chk';
  const scan = () => {
    document.querySelectorAll('button, a.pv-icon').forEach((b) => {
      if (b.matches(SKIP)) return;
      const hasIc = b.querySelector('svg[data-ic]');
      if (hasIc && !b.textContent.trim()) return; // already an icon button
      const label = b.textContent.trim().replace(/\s+/g, ' ').toLowerCase(), m = D[label]; if (!m) return;
      const own = b.querySelector('svg:not([data-ic])');
      if (own) { [...b.childNodes].forEach((n) => { if (n !== own && !(n.nodeType === 1 && n.tagName === 'svg')) n.remove(); }); } else b.innerHTML = S(I[m[0]]);
      if (!b.title) b.title = m[1]; b.setAttribute('aria-label', m[1]); b.classList.add('pv-ib');
    });
    // navigation buttons with a text label keep it as a tooltip too
    document.querySelectorAll('[data-a="nav"],[data-act="tab"]').forEach((b) => { if (!b.title) { const t = b.textContent.trim(); if (t) b.title = t; } });
    document.querySelectorAll('.nb').forEach((e) => { const z = e.textContent.trim() === '' || e.textContent.trim() === '0'; if (e.hidden !== z) e.hidden = z; });
  };
  let q = false;
  const later = () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; scan(); }); };
  new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
