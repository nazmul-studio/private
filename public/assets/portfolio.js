const $ = (id) => document.getElementById(id);
const say = (t) => { $('status').textContent = t; };
let csrf = '', st = { projects: [], media: [], settings: {}, contacts: [] }, editing = '';

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json', 'X-CSRF': csrf } : method === 'GET' ? {} : { 'X-CSRF': csrf }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || r.status);
  return d;
}

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const options = (select, value, empty) => {
  select.replaceChildren(new Option(empty, ''), ...st.media.map((m) => new Option(m.name, m.id)));
  select.value = st.media.some((m) => m.id === value) ? value : '';
};

function resetForm() {
  editing = '';
  $('formTitle').textContent = 'নতুন প্রজেক্ট';
  $('title').value = $('category').value = $('description').value = $('link').value = '';
  $('year').value = String(new Date().getFullYear());
  $('order').value = '0';
  $('published').checked = true;
  options($('image'), '', '(ছবি নেই)');
  $('cancel').hidden = true;
}

function edit(p) {
  editing = p.id;
  $('formTitle').textContent = 'সম্পাদনা';
  $('title').value = p.title; $('category').value = p.category; $('year').value = p.year; $('description').value = p.description;
  $('link').value = p.link_url || ''; $('order').value = p.sort_order; $('published').checked = !!p.published;
  options($('image'), p.image_media_id || '', '(ছবি নেই)');
  $('cancel').hidden = false;
  scrollTo({ top: 0, behavior: 'smooth' });
}

function render() {
  $('projects').replaceChildren(...(st.projects.length ? st.projects.map((p) => el('div', { className: 'nc-row' },
    el('div', { className: 'nc-sub' }, `${p.published ? '' : '[লুকানো] '}${p.title} · ${p.category} ${p.year}`),
    Object.assign(el('button', { className: 'nc-btn' }, 'Edit'), { onclick: () => edit(p) }),
    Object.assign(el('button', { className: 'nc-btn' }, 'Delete'), { onclick: async () => {
      if (!confirm(`"${p.title}" মুছবেন?`)) return;
      try { await api('/api/portfolio/projects/' + p.id, 'DELETE'); await load(); } catch (e) { say('Failed: ' + e.message); }
    } }),
  )) : [el('div', { className: 'nc-sub' }, 'এখনো কোনো প্রজেক্ট নেই। সাইটে "New projects are being prepared" দেখাচ্ছে।')]));

  $('media').replaceChildren(...(st.media.length ? st.media.map((m) => {
    const box = el('input', { type: 'checkbox', checked: !!m.is_public });
    box.onchange = async () => {
      try { await api('/api/portfolio/media/' + m.id, 'PUT', { public: box.checked }); await load(); } catch (e) { box.checked = !box.checked; say('Failed: ' + e.message); }
    };
    return el('label', { className: 'nc-lbl' }, box, ` ${m.name}`);
  }) : [el('div', { className: 'nc-sub' }, 'ভল্টে কোনো সাধারণ (এনক্রিপ্ট না করা) ছবি নেই।')]));

  $('contacts').replaceChildren(...(st.contacts.length ? st.contacts.map((c) => el('div', { className: 'nc-item' },
    el('div', { className: 'nc-name' }, `${c.name} · ${c.email}`),
    el('div', { className: 'nc-sub' }, `${new Date(c.created_at).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' })}${c.company ? ' · ' + c.company : ''}${c.budget ? ' · ' + c.budget : ''}`),
    el('div', { className: 'nc-sub', style: 'white-space:pre-wrap' }, c.message),
    Object.assign(el('button', { className: 'nc-btn' }, 'Delete'), { onclick: async () => {
      if (!confirm('বার্তাটি মুছবেন?')) return;
      try { await api('/api/portfolio/contacts/' + c.id, 'DELETE'); await load(); } catch (e) { say('Failed: ' + e.message); }
    } }),
  )) : [el('div', { className: 'nc-sub' }, 'কোনো বার্তা নেই।')]));
}

async function load() {
  st = await api('/api/portfolio/state');
  options($('hero'), st.settings.hero_media, '(সাইটের সঙ্গে দেওয়া ছবি)');
  options($('about'), st.settings.about_media, '(সাইটের সঙ্গে দেওয়া ছবি)');
  if (!editing) options($('image'), '', '(ছবি নেই)');
  render();
}

$('save').addEventListener('click', async () => {
  $('save').disabled = true;
  const body = { title: $('title').value, category: $('category').value, year: $('year').value, description: $('description').value, image_media_id: $('image').value, link_url: $('link').value, sort_order: Number($('order').value), published: $('published').checked };
  try {
    if (editing) await api('/api/portfolio/projects/' + editing, 'PUT', body); else await api('/api/portfolio/projects', 'POST', body);
    resetForm();
    await load();
    say('Saved.');
  } catch (e) { say({ title_required: 'নাম দিতে হবে।', bad_link: 'লিংক https:// দিয়ে শুরু হতে হবে।', bad_image: 'এই ছবি ব্যবহার করা যাবে না।' }[e.message] || 'Save failed: ' + e.message); }
  $('save').disabled = false;
});
$('cancel').addEventListener('click', () => { resetForm(); say(''); });
$('saveImages').addEventListener('click', async () => {
  try { await api('/api/portfolio/settings', 'PUT', { hero_media: $('hero').value, about_media: $('about').value }); await load(); say('Saved.'); } catch (e) { say('Save failed: ' + e.message); }
});

(async () => {
  const me = await api('/api/auth/me');
  csrf = me.csrf;
  resetForm();
  await load();
})().catch(() => { location.href = '/'; });
