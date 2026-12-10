const $ = (id) => document.getElementById(id);
const FIELDS = ['title', 'message', 'note'];
const say = (t) => { $('status').textContent = t; };
let csrf = '';

async function init() {
  const me = await fetch('/api/auth/me', { credentials: 'same-origin' });
  const d = await me.json().catch(() => ({}));
  if (!me.ok || !d.csrf) { location.href = '/'; return; }
  csrf = d.csrf;
  const r = await fetch('/api/net/offline', { credentials: 'same-origin' });
  if (!r.ok) { say('Could not load.'); return; }
  const o = await r.json();
  for (const f of FIELDS) $(f).value = o[f] || '';
  $('save').disabled = false;
  say('');
}

$('save').addEventListener('click', async () => {
  $('save').disabled = true;
  try {
    const body = Object.fromEntries(FIELDS.map((f) => [f, $(f).value]));
    const r = await fetch('/api/net/offline', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': csrf }, body: JSON.stringify(body) });
    say(r.ok ? 'Saved. রাউটার অনলাইনে থাকলে প্রায় আধা মিনিটে রাউটারে বদলে যাবে।' : 'Save failed. শিরোনাম ও বার্তা খালি রাখা যাবে না।');
  } catch { say('Save failed. Check your connection.'); }
  $('save').disabled = false;
});

init().catch(() => say('Could not load.'));
