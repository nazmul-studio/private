const $ = (id) => document.getElementById(id);
const say = (t) => { $('status').textContent = t; };
let csrf = '', customers = [], speeds = [];

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json', 'X-CSRF': csrf } : {}, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || r.status);
  return d;
}

function show() {
  const id = Number($('who').value), c = customers.find((x) => x.id === id), s = speeds.find((x) => x.customer_id === id);
  $('new').hidden = !!id;
  $('down').value = s ? s.down : 0;
  $('up').value = s ? s.up : 0;
  $('days').value = '';
  $('clear').checked = false;
  say(c && c.off_at ? 'বন্ধ হবে: ' + new Date(c.off_at).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' }) : '');
}

async function load(selected = 0) {
  const st = await api('/api/net/state');
  customers = st.customers;
  speeds = (await api('/api/net/limits')).speeds;
  $('who').replaceChildren(new Option('+ নতুন কাস্টমার', '0'), ...customers.map((c) => new Option(c.name, c.id)));
  $('seen').replaceChildren(...st.seen.filter((x) => !x.owner).map((x) => new Option(x.host || x.ip, x.mac)));
  $('who').value = String(selected);
  show();
}

$('who').addEventListener('change', show);
$('save').addEventListener('click', async () => {
  $('save').disabled = true;
  try {
    let id = Number($('who').value);
    if (!id) {
      const month = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 7);
      id = (await api('/api/net/customers', 'POST', { name: $('name').value, fee: Number($('fee').value), paid_through: month, devices: [{ mac: $('mac').value }] })).id;
      await load(0).catch(() => {});
      $('who').value = String(id);
      $('new').hidden = true;
    }
    const body = { down: Number($('down').dataset.keep || $('down').value), up: Number($('up').value), hours: Number($('days').value) * 24, clear: $('clear').checked };
    await api('/api/net/limits/' + id, 'PUT', body);
    await load(id);
    say('Saved. প্রায় আধা মিনিটে রাউটারে লাগবে।');
  } catch (e) { say('Save failed: ' + e.message); }
  $('save').disabled = false;
});

(async () => {
  const me = await api('/api/auth/me');
  csrf = me.csrf;
  await load();
})().catch(() => { location.href = '/'; });
