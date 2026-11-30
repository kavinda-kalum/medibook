/* MediBook – shared helpers: API calls, login session, UI helpers, website header/footer and dashboard layout. */
const API = (window.MEDIBOOK_CONFIG?.API_BASE || '').replace(/\/$/, '');
const H = window.MEDIBOOK_CONFIG?.HOSPITAL || {};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Session ---------- */
const Auth = {
  get token() { return localStorage.getItem('mb_token'); },
  get user() { try { return JSON.parse(localStorage.getItem('mb_user')); } catch { return null; } },
  set(token, user) { localStorage.setItem('mb_token', token); localStorage.setItem('mb_user', JSON.stringify(user)); },
  setUser(user) { localStorage.setItem('mb_user', JSON.stringify(user)); },
  clear() { localStorage.removeItem('mb_token'); localStorage.removeItem('mb_user'); },
  home(role) { return { patient: 'patient.html', doctor: 'doctor.html', reception: 'reception.html', admin: 'admin.html' }[role] || 'index.html'; },
  logout() { Auth.clear(); location.href = 'login.html'; }
};

/* ---------- API ---------- */
async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (Auth.token) headers.Authorization = 'Bearer ' + Auth.token;
  let res;
  try {
    res = await fetch(API + '/api' + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Cannot reach the server. If it was sleeping (free hosting), wait about a minute and try again.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.status === 401 && Auth.token && !path.startsWith('/auth/')) { Auth.clear(); location.href = 'login.html?expired=1'; }
  if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
  return data;
}

/* ---------- Formatting ---------- */
const pad = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => toISO(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return toISO(d); };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fmtShort = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const fmtTime = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`; };
const fmtWhen = ts => { const d = new Date(ts), s = (Date.now() - d) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
const money = n => 'Rs. ' + Number(n || 0).toLocaleString('en-LK');
const age = dob => { if (!dob) return ''; const d = new Date(dob), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
const initials = name => String(name || '?').replace(/^Dr\.?\s*/i, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const photoSrc = p => !p ? '' : p.startsWith('/api') ? API + p : p;
const avatar = (name, photo, cls = '') => photo ? `<img class="avatar ${cls}" src="${esc(photoSrc(photo))}" alt="${esc(name)}">` : `<div class="avatar ${cls}">${esc(initials(name))}</div>`;
const statusBadge = s => `<span class="badge ${esc(s)}">${s === 'CheckedIn' ? 'Checked in' : esc(s)}</span>`;
const daysText = days => (days || []).map(d => DAYS[d]).join(', ');

/** Who the booking is for (registered patient or guest). */
function customerOf(a) {
  if (a.patient) return { name: a.patient.name, phone: a.patient.phone, email: a.patient.email, gender: a.patient.gender, age: age(a.patient.dob), blood: a.patient.bloodGroup, allergies: a.patient.allergies, guest: false };
  const g = a.guest || {};
  return { name: g.name || 'Guest', phone: g.phone, email: g.email, gender: g.gender, age: g.age, guest: true };
}

/* ---------- UI helpers ---------- */
function toast(msg, type = '') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.className = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), 4200);
}

function modal(title, html, { size = '' } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${size}" role="dialog"><div class="modal-head"><h3>${title}</h3><button aria-label="Close">&times;</button></div><div class="modal-body">${html}</div></div>`;
  // close with a short fade/scale-out (150ms), see motion.css
  const close = () => {
    if (back.classList.contains('closing')) return;
    back.classList.add('closing');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => back.remove(), 150);
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('click', e => { if (e.target === back) close(); });
  $('.modal-head button', back).onclick = close;
  document.body.appendChild(back);
  return { el: $('.modal-body', back), close };
}

function confirmBox(text, { ok = 'Yes, continue', danger = false } = {}) {
  return new Promise(resolve => {
    const m = modal('Please confirm', `<p>${text}</p><div class="row" style="justify-content:flex-end;margin-top:22px"><button class="btn btn-outline" data-no>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${ok}</button></div>`);
    $('[data-no]', m.el).onclick = () => { m.close(); resolve(false); };
    $('[data-yes]', m.el).onclick = () => { m.close(); resolve(true); };
  });
}

/** Disables a button while an async action runs, shows errors as toasts. */
async function busy(btn, fn) {
  const label = btn?.innerHTML;
  if (btn) { btn.disabled = true; btn.innerHTML = 'Please wait…'; }
  try { return await fn(); }
  catch (e) { toast(e.message, 'error'); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = label; } }
}

const spinner = () => '<div class="spinner"></div>';
const emptyState = (text, icon = 'inbox') => `<div class="empty"><i class="bi bi-${icon}"></i>${esc(text)}</div>`;
const formData = form => Object.fromEntries(new FormData(form).entries());

/* ---------- Website header & footer ---------- */
const LOGO_ICON = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>';
const logoHtml = () => `<a class="logo" href="index.html"><span style="color:var(--blue);display:flex">${LOGO_ICON}</span><div><b>MediBook</b><small>HOSPITAL</small></div></a>`;

function mountSite(active) {
  const u = Auth.user;
  const link = (href, label, key) => `<a href="${href}" class="${active === key ? 'active' : ''}">${label}</a>`;
  document.body.insertAdjacentHTML('afterbegin', `
  <div class="topbar"><div class="container">
    <div><span><i class="bi bi-clock"></i>${esc(H.hours)}</span><span><i class="bi bi-telephone"></i>Emergency: ${esc(H.phone)}</span></div>
    <div><span><i class="bi bi-geo-alt"></i>${esc(H.address)}</span><span><i class="bi bi-facebook"></i></span><span><i class="bi bi-twitter-x"></i></span><span><i class="bi bi-instagram"></i></span></div>
  </div></div>
  <nav class="navbar"><div class="container">
    ${logoHtml()}
    <div class="nav-links" id="navLinks">
      ${link('index.html', 'Home', 'home')}${link('index.html#services', 'Services', 'services')}${link('doctors.html', 'Doctors', 'doctors')}
      ${link('index.html#about', 'About Us', 'about')}${link('track.html', 'Track Booking', 'track')}${link('#contact', 'Contact Us', 'contact')}
      ${u ? `<a class="btn btn-outline btn-sm" href="${Auth.home(u.role)}"><i class="bi bi-person-circle"></i>My Dashboard</a>` : link('login.html', 'Login', 'login')}
      <a class="btn btn-primary btn-sm" href="doctors.html"><i class="bi bi-calendar-plus"></i>Book Appointment</a>
    </div>
    <button class="nav-toggle" aria-label="Menu"><i class="bi bi-list"></i></button>
  </div></nav>`);
  $('.nav-toggle').onclick = () => $('#navLinks').classList.toggle('open');
  document.body.insertAdjacentHTML('beforeend', `
  <footer class="footer" id="contact"><div class="container">
    <div class="footer-cols">
      <div><div class="row" style="color:#fff;margin-bottom:14px">${LOGO_ICON}<h4 style="margin:0">${esc(H.name)}</h4></div>
        <p>A multi-specialty hospital in Kandy providing compassionate, patient-first care with modern technology.</p></div>
      <div><h4>Quick Links</h4><a href="index.html#about">About Us</a><a href="doctors.html">Our Doctors</a><a href="doctors.html">Book Appointment</a><a href="track.html">Track a Booking</a><a href="login.html">Patient / Staff Login</a></div>
      <div><h4>Departments</h4><a href="doctors.html?specialty=Cardiology">Cardiology</a><a href="doctors.html?specialty=Paediatrics">Paediatrics</a><a href="doctors.html?specialty=Orthopaedics">Orthopaedics</a><a href="doctors.html?specialty=ENT">ENT</a></div>
      <div><h4>Contact</h4><p><i class="bi bi-geo-alt"></i> ${esc(H.address)}</p><p><i class="bi bi-telephone"></i> ${esc(H.phone)}</p><p><i class="bi bi-envelope"></i> ${esc(H.email)}</p><p><i class="bi bi-clock"></i> ${esc(H.hours)}</p></div>
    </div>
    <div class="footer-bottom"><span>© ${new Date().getFullYear()} ${esc(H.name)}. All rights reserved.</span><span>Privacy Policy · Terms of Service</span></div>
  </div></footer>`);
}

/* ---------- Dashboard layout (sidebar + top bar + views) ---------- */
const NAV = {
  patient: [['dashboard', 'Dashboard', 'grid-1x2'], ['book', 'Book Appointment', 'calendar-plus'], ['appointments', 'My Appointments', 'calendar3'], ['prescriptions', 'Prescriptions', 'capsule'], ['record', 'Medical Record', 'file-earmark-medical'], ['notifications', 'Notifications', 'bell'], ['settings', 'Settings', 'gear']],
  doctor: [['dashboard', 'Dashboard', 'grid-1x2'], ['appointments', 'Appointments', 'calendar3'], ['patients', 'My Patients', 'people'], ['prescriptions', 'Prescriptions', 'capsule'], ['notifications', 'Notifications', 'bell'], ['settings', 'Settings', 'gear']],
  reception: [['bookings', 'Bookings', 'calendar-check'], ['new', 'New Booking', 'calendar-plus'], ['patients', 'Patients', 'people'], ['doctors', 'Doctors', 'person-badge'], ['notifications', 'Notifications', 'bell'], ['settings', 'Settings', 'gear']],
  admin: [['dashboard', 'Dashboard', 'grid-1x2'], ['doctors', 'Doctors', 'person-badge'], ['appointments', 'Appointments', 'calendar3'], ['patients', 'Patients', 'people'], ['staff', 'Staff Accounts', 'person-gear'], ['notifications', 'Notifications', 'bell'], ['settings', 'Settings', 'gear']]
};

const Panel = {
  views: {}, role: '', lastUnread: -1,
  init(role, views) {
    const user = Auth.user;
    if (!user || !Auth.token) { location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop()); return; }
    if (user.role !== role) { location.href = Auth.home(user.role); return; }
    this.role = role; this.views = views;
    document.body.innerHTML = `
    <div class="panel">
      <aside class="sidebar" id="sidebar">
        ${logoHtml()}
        ${NAV[role].map(([k, label, icon]) => `<a class="nav-item" href="#${k}" data-nav="${k}"><i class="bi bi-${icon}"></i>${label}</a>`).join('')}
        <div class="help"><b>Need help?</b><br><small>Call our hotline ${esc(H.phone)}</small></div>
        <a class="nav-item" href="index.html"><i class="bi bi-globe"></i>Hospital website</a>
        <a class="nav-item" href="#" id="logout"><i class="bi bi-box-arrow-left"></i>Logout</a>
      </aside>
      <main class="main">
        <div class="topbar-panel">
          <button class="menu-btn" id="menuBtn" aria-label="Menu"><i class="bi bi-list"></i></button>
          <div class="title"><h3 id="pTitle"></h3><p class="muted" id="pSub"></p></div>
          <div class="bell" id="bell"><i class="bi bi-bell"></i><span class="dot hidden" id="bellDot"></span></div>
          <div class="me">${avatar(user.name, '', 'sm')}<div><b>${esc(user.name)}</b><span>${esc(user.role)}</span></div></div>
        </div>
        <div id="view" class="stack" style="gap:24px"></div>
      </main>
    </div>`;
    $('#logout').onclick = e => { e.preventDefault(); Auth.logout(); };
    $('#menuBtn').onclick = () => $('#sidebar').classList.toggle('open');
    $('#bell').onclick = e => { if (!e.target.closest('.notif-pop')) this.toggleBell(); };
    window.addEventListener('hashchange', () => this.show());
    api('/auth/me').then(r => Auth.setUser(r.user)).catch(() => {});
    this.show();
    this.pollNotifications();
    setInterval(() => this.pollNotifications(), 30000);
  },
  setTitle(title, sub = '') { $('#pTitle').textContent = title; $('#pSub').textContent = sub; document.title = `${title} · MediBook`; },
  async show() {
    const keys = Object.keys(this.views);
    const [key, query] = location.hash.slice(1).split('?');
    const k = this.views[key] ? key : keys[0];
    this.params = new URLSearchParams(query || '');
    $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === k));
    $('#sidebar').classList.remove('open');
    const v = this.views[k];
    this.setTitle(typeof v.title === 'function' ? v.title() : v.title, v.subtitle || '');
    const el = $('#view');
    el.innerHTML = spinner();
    try { await v.render(el, this.params); }
    catch (e) { el.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
    // slide the new view in (see motion.css)
    el.classList.remove('view-enter'); void el.offsetWidth; el.classList.add('view-enter');
  },
  refresh() { this.show(); },
  async pollNotifications() {
    try {
      const list = await api('/notifications');
      const unread = list.filter(n => !n.read);
      const dot = $('#bellDot');
      dot.textContent = unread.length; dot.classList.toggle('hidden', !unread.length);
      if (this.lastUnread >= 0 && unread.length > this.lastUnread) toast('🔔 ' + unread[0].text);
      this.lastUnread = unread.length;
      this.notifs = list;
    } catch { /* ignore */ }
  },
  toggleBell() {
    const old = $('.notif-pop'); if (old) { old.remove(); return; }
    const pop = document.createElement('div'); pop.className = 'notif-pop';
    pop.innerHTML = `<div class="row between" style="padding:14px 16px;border-bottom:1px solid var(--border)"><b>Notifications</b><button class="link-btn" id="readAll">Mark all read</button></div>${notifList(this.notifs || [], 8)}<a href="#notifications" style="display:block;text-align:center;padding:12px">View all</a>`;
    $('#bell').appendChild(pop);
    $('#readAll', pop).onclick = async () => { await api('/notifications/read-all', { method: 'POST' }); pop.remove(); this.pollNotifications(); };
  }
};

const NOTIF_ICON = { success: 'check-circle', warning: 'exclamation-triangle', danger: 'x-circle', info: 'bell' };
const notifList = (list, max = 100) => list.length ? list.slice(0, max).map(n => `
  <div class="notif ${n.read ? '' : 'unread'} ${n.type}"><i class="bi bi-${NOTIF_ICON[n.type] || 'bell'}"></i><div><div>${esc(n.text)}</div><div class="small muted">${fmtWhen(n.createdAt)}</div></div></div>`).join('') : emptyState('No notifications yet.', 'bell');
