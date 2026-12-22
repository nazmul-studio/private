// Admin panel: texts, fonts, colours and sizes of the portfolio. An empty field means the site's default.
(async () => {
  const GROUPS = {
    'লেখা': [['site.name', 'নাম'], ['site.role', 'পদবি'], ['site.company', 'কোম্পানি'], ['site.city', 'শহর'], ['site.timeZone', 'টাইম জোন (Asia/Dhaka)'], ['site.intro', 'পরিচিতি', 'area']],
    'About পেজ': [['about.title', 'শিরোনাম'], ['about.lead', 'প্রথম লাইন', 'area'], ['about.body', 'বিবরণ (প্যারার মাঝে ফাঁকা লাইন)', 'area'], ['about.services', 'সার্ভিস (প্রতি লাইনে একটি)', 'area']],
    'অন্য যেকোনো লেখা': [['replace', 'প্রতি লাইনে: সাইটের লেখা => নতুন লেখা (যেমন Selected work => My work)', 'area']],
    'ফন্ট (Google Fonts-এর নাম)': [['font.body', 'সাধারণ লেখা (Inter)'], ['font.display', 'শিরোনাম (DM Serif Display)'], ['font.script', 'হোমের নাম (Great Vibes)']],
    'রং (যেমন #ff8800)': [['color.background', 'ব্যাকগ্রাউন্ড'], ['color.foreground', 'লেখা'], ['color.muted', 'হালকা লেখা'], ['color.line', 'হোমের আঁকা রেখা']],
    'সাইজ (১০০ = স্বাভাবিক)': [['size.base', 'পুরো সাইট %'], ['size.name', 'হোমের নাম %'], ['size.heading', 'শিরোনাম %']],
    'অতিরিক্ত': [['css', 'Custom CSS (বাকি যেকোনো ডিজাইন)', 'area']],
  };
  const root = document.getElementById('content');
  const make = (tag, props) => Object.assign(document.createElement(tag), props);
  const me = await (await fetch('/api/auth/me')).json();
  const res = await fetch('/api/portfolio/content');
  if (!res.ok) { root.textContent = 'লোড হয়নি, পেজ রিফ্রেশ করুন।'; return; }
  const data = await res.json();
  const inputs = {};
  const status = make('div', { className: 'nc-sub' });
  for (const [group, fields] of Object.entries(GROUPS)) {
    const card = make('div', { className: 'nc-card nc-item' });
    card.append(make('div', { className: 'nc-name', textContent: group }));
    for (const [key, label, kind] of fields) {
      const input = make(kind ? 'textarea' : 'input', { className: 'nc-in' });
      if (kind) input.rows = 4;
      const [a, b] = key.split('.');
      input.value = (b ? data[a]?.[b] : data[a]) || '';
      inputs[key] = input;
      const l = make('label', { className: 'nc-lbl', textContent: label });
      l.append(input);
      card.append(l);
    }
    root.append(card);
  }
  const save = make('button', { className: 'nc-btn pri', textContent: 'সব Save করুন' });
  save.onclick = async () => {
    const out = {};
    for (const [key, input] of Object.entries(inputs)) {
      const v = input.value.trim();
      if (!v) continue;
      const [a, b] = key.split('.');
      if (b) (out[a] ||= {})[b] = v; else out[a] = v;
    }
    const r = await fetch('/api/portfolio/content', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF': me.csrf }, body: JSON.stringify(out) });
    status.textContent = r.ok ? 'Save হয়েছে। সাইট রিফ্রেশ করুন।' : 'Save হয়নি (' + r.status + ')';
  };
  const bar = make('div', { className: 'nc-card nc-item' });
  bar.append(save, make('a', { className: 'nc-btn', href: 'https://itsnazmul.cv', target: '_blank', rel: 'noopener', textContent: 'সাইট দেখুন' }), status);
  root.append(bar);
})();
