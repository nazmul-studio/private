// Adds an "Online" tab to Network Control. network.js redraws its whole panel, so the tab is put back after every redraw.
import { mountOnline } from './online.js';

function addTab() {
  const tabs = document.querySelector('.nc-tabs');
  if (!tabs || tabs.querySelector('[data-online]')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nc-tab';
  button.dataset.online = '';
  button.textContent = 'Online';
  button.addEventListener('click', () => {
    const body = tabs.parentElement.querySelector('#nc-body');
    if (!body) return;
    for (const t of tabs.children) t.classList.toggle('on', t === button);
    const view = document.createElement('div');
    body.replaceChildren(view);
    mountOnline(view);
  });
  tabs.insertBefore(button, tabs.children[2] || null); // after "Devices"
}

new MutationObserver(addTab).observe(document.body, { childList: true, subtree: true });
addTab();
