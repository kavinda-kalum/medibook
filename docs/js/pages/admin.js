/* Admin panel: stats, demo data, doctors (with photo upload), appointments, patients, staff */

/** Resize an uploaded image in the browser (max 600px, JPEG) so it stays small in the database. */
function readPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return reject(new Error('Please choose a JPG, PNG or WebP image.'));
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('Could not read this image.'));
    img.src = URL.createObjectURL(file);
  });
}

function doctorForm(d = {}) {
  const isNew = !d._id;
  const m = modal(isNew ? 'Add New Doctor' : 'Edit Doctor', `
    <form id="docForm">
      <div class="photo-upload" style="margin-bottom:18px">
        <div class="preview" id="pv" style="${d.photo ? `background-image:url('${esc(photoSrc(d.photo))}')` : ''}">${d.photo ? '' : '<i class="bi bi-person"></i>'}</div>
        <div><label class="btn btn-ghost btn-sm" style="margin:0"><i class="bi bi-upload"></i>Upload photo<input type="file" id="photoIn" accept="image/png,image/jpeg,image/webp" hidden></label>
          ${d.photo ? '<button type="button" class="link-btn danger" id="photoRm" style="margin-left:10px">Remove</button>' : ''}
          <div class="small muted" style="margin-top:6px">JPG, PNG or WebP. It is resized automatically.</div></div>
      </div>
      <div class="grid-2">
        <div class="field"><label>Full name *</label><input class="input" name="name" required value="${esc(d.name || '')}" placeholder="Dr. ..."></div>
        <div class="field"><label>Specialty / department *</label><input class="input" name="specialty" required value="${esc(d.specialty || '')}" list="specList" placeholder="e.g. Cardiology">
          <datalist id="specList">${['Cardiology', 'Paediatrics', 'Orthopaedics', 'Dermatology', 'General Medicine', 'ENT', 'Gynaecology', 'Neurology', 'Psychiatry', 'Eye Care', 'Dental'].map(s => `<option>${s}</option>`).join('')}</datalist></div>
        <div class="field"><label>Qualifications</label><input class="input" name="qualifications" value="${esc(d.qualifications || '')}" placeholder="MBBS, MD"></div>
        <div class="grid-2"><div class="field"><label>Experience (yrs)</label><input class="input" type="number" min="0" name="experience" value="${d.experience ?? ''}"></div>
          <div class="field"><label>Fee (Rs.) *</label><input class="input" type="number" min="0" name="fee" required value="${d.fee ?? ''}"></div></div>
      </div>
      <div class="field"><label>About</label><textarea class="input" name="about" rows="2" maxlength="1000">${esc(d.about || '')}</textarea></div>
      <div class="field"><label>Available days *</label><div class="days">${DAYS.map((n, i) => `<label><input type="checkbox" name="days" value="${i}" ${(d.days || [1, 2, 3, 4, 5]).includes(i) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></div>
      <div class="grid-3">
        <div class="field"><label>Start time</label><input class="input" type="time" name="startTime" value="${d.startTime || '09:00'}" required></div>
        <div class="field"><label>End time</label><input class="input" type="time" name="endTime" value="${d.endTime || '12:00'}" required></div>
        <div class="field"><label>Slot length</label><select class="input" name="slotMinutes">${[10, 15, 20, 30, 45, 60].map(n => `<option value="${n}" ${(d.slotMinutes || 30) === n ? 'selected' : ''}>${n} min</option>`).join('')}</select></div>
      </div>
      <h4 style="margin:6px 0 4px">Doctor login</h4><p class="small muted" style="margin-bottom:12px">Optional — lets the doctor log in to see bookings and write prescriptions.</p>
      <div class="grid-2">
        <div class="field"><label>Login email</label><input class="input" type="email" name="email" value="${esc(d.user?.email || '')}" placeholder="doctor@medibook.lk"></div>
        <div class="field"><label>${d.user ? 'New password (leave empty to keep)' : 'Password'}</label><input class="input" type="password" name="password" minlength="6" placeholder="Min 6 characters"></div>
      </div>
      <label class="switch" style="margin-bottom:18px"><input type="checkbox" name="active" ${d.active === false ? '' : 'checked'}> Show on website and accept bookings</label>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn btn-outline" data-cancel>Cancel</button><button class="btn btn-primary">${isNew ? 'Save Doctor' : 'Save Changes'}</button></div>
    </form>`, { size: 'lg' });
  let photo; // undefined = unchanged, '' = removed, data URL = new
  $('#photoIn', m.el).onchange = async e => {
    try { photo = await readPhoto(e.target.files[0]); $('#pv', m.el).style.backgroundImage = `url('${photo}')`; $('#pv', m.el).innerHTML = ''; }
    catch (err) { toast(err.message, 'error'); }
  };
  $('#photoRm', m.el)?.addEventListener('click', () => { photo = ''; $('#pv', m.el).style.backgroundImage = ''; $('#pv', m.el).innerHTML = '<i class="bi bi-person"></i>'; });
  $('[data-cancel]', m.el).onclick = m.close;
  $('#docForm', m.el).onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries([...fd.entries()].filter(([k]) => k !== 'days' && k !== 'active'));
    body.days = fd.getAll('days').map(Number);
    body.active = e.target.active.checked;
    if (!body.email) delete body.email;
    if (!body.password) delete body.password;
    if (photo !== undefined) body.photo = photo;
    busy($('button[type=submit], button:not([type])', e.target), async () => {
      await api(isNew ? '/doctors' : '/doctors/' + d._id, { method: isNew ? 'POST' : 'PUT', body });
      m.close(); toast(isNew ? 'Doctor added.' : 'Doctor updated.', 'success'); Panel.refresh();
    });
  };
}

function staffForm() {
  const m = modal('Add Staff Account', `<form id="stForm">
    <div class="field"><label>Role</label><select class="input" name="role"><option value="reception">Reception (front desk)</option><option value="admin">Admin</option></select></div>
    <div class="grid-2"><div class="field"><label>Full name *</label><input class="input" name="name" required></div><div class="field"><label>Phone</label><input class="input" name="phone"></div>
    <div class="field"><label>Email *</label><input class="input" type="email" name="email" required></div><div class="field"><label>Password *</label><input class="input" type="password" name="password" minlength="6" required></div></div>
    <p class="small muted" style="margin-bottom:14px">To add a doctor, use the Doctors page.</p>
    <button class="btn btn-primary btn-block">Create account</button></form>`);
  $('#stForm', m.el).onsubmit = e => { e.preventDefault(); busy($('button', e.target), async () => { await api('/users/staff', { method: 'POST', body: formData(e.target) }); m.close(); toast('Staff account created.', 'success'); Panel.refresh(); }); };
}

Panel.init('admin', {
  dashboard: {
    title: 'Admin Dashboard', subtitle: 'Hospital overview',
    async render(el) {
      const s = await api('/admin/stats');
      const max = Math.max(1, ...s.week.map(w => w.count));
      const total = Object.values(s.byStatus).reduce((a, b) => a + b, 0) || 1;
      const colors = { Completed: 'var(--ok)', Confirmed: 'var(--info)', CheckedIn: '#8b5cf6', Pending: 'var(--warn)', Cancelled: 'var(--bad)' };
      el.innerHTML = `
        ${s.demoLoaded ? `<div class="card row wrap" style="border:1px solid var(--warn);background:#fffbeb">
            <i class="bi bi-database-exclamation" style="font-size:28px;color:#b45309"></i><div style="flex:1;min-width:240px"><b>Demo data is loaded</b><div class="small muted">Sample doctors, patients and bookings are in the system. Delete them when you are ready to add your real hospital data.</div></div>
            <button class="btn btn-danger" id="delDemo"><i class="bi bi-trash"></i>Delete all demo data</button></div>`
          : `<div class="card row wrap"><i class="bi bi-database" style="font-size:28px;color:var(--blue)"></i><div style="flex:1;min-width:240px"><b>Using real data</b><div class="small muted">Want to try the system first? Load sample doctors, patients and bookings — you can delete them again with one click.</div></div>
            <button class="btn btn-outline" id="loadDemo"><i class="bi bi-download"></i>Load demo data</button></div>`}
        <div class="stats">
          ${[['person-badge', s.doctors, 'Active doctors'], ['people', s.patients, 'Registered patients'], ['calendar3', s.today, "Today's appointments"], ['hourglass-split', s.pending, 'Pending approval']]
            .map(([i, v, l]) => `<div class="card stat"><div class="icon-box"><i class="bi bi-${i}"></i></div><div><b>${v}</b><span>${l}</span></div></div>`).join('')}
        </div>
        <div class="two-col" style="grid-template-columns:1fr 360px">
          <div class="card"><div class="row between" style="margin-bottom:18px"><div><h4>Appointments this week</h4><span class="small muted">${s.week.reduce((a, w) => a + w.count, 0)} bookings</span></div></div>
            <div class="bars">${s.week.map(w => `<div class="${w.date === todayISO() ? 'today' : ''}"><b style="color:var(--text)">${w.count}</b><span class="bar" style="height:${Math.max(4, (w.count / max) * 150)}px"></span>${DAYS[new Date(w.date + 'T00:00:00').getDay()]}</div>`).join('')}</div></div>
          <div class="card stack"><h4>Appointments by status</h4>
            ${['Completed', 'Confirmed', 'CheckedIn', 'Pending', 'Cancelled'].map(k => `<div><div class="row between"><span>${k === 'CheckedIn' ? 'Checked in' : k}</span><b>${s.byStatus[k] || 0}</b></div><div class="progress"><span style="width:${((s.byStatus[k] || 0) / total) * 100}%;background:${colors[k]}"></span></div></div>`).join('')}</div>
        </div>
        <div class="table-wrap"><div class="row between" style="padding:16px 20px"><h4>Recent Bookings</h4><a href="#appointments">View all</a></div>
          ${s.recent.length ? `<table class="table"><thead><tr><th>Booking</th><th>Customer</th><th>Doctor</th><th>Date & Time</th><th>Status</th></tr></thead><tbody>
          ${s.recent.map(a => { const c = customerOf(a); return `<tr><td>${esc(a.ref)}</td><td>${esc(c.name)} ${c.guest ? '<span class="tag guest">Guest</span>' : ''}</td><td>${esc(a.doctor?.name)}</td><td>${fmtDate(a.date)} · ${fmtTime(a.time)}</td><td>${statusBadge(a.status)}</td></tr>`; }).join('')}</tbody></table>` : emptyState('No bookings yet.')}</div>`;
      $('#delDemo')?.addEventListener('click', async e => {
        if (!(await confirmBox('Delete <b>all demo data</b>? This removes the sample doctors, patients, staff, bookings and prescriptions (and any bookings made with demo doctors). Your own real data is kept.', { ok: 'Delete demo data', danger: true }))) return;
        busy(e.target, async () => { const r = await api('/admin/demo-data', { method: 'DELETE' }); toast(r.message, 'success'); Panel.refresh(); });
      });
      $('#loadDemo')?.addEventListener('click', e => busy(e.target, async () => { const r = await api('/admin/demo-data', { method: 'POST' }); toast(r.message, 'success'); Panel.refresh(); }));
    }
  },
  doctors: {
    title: 'Manage Doctors', subtitle: 'Add, edit or remove doctors, photos and schedules',
    async render(el) {
      const list = await api('/doctors?all=1');
      el.innerHTML = `<div class="toolbar"><span class="muted">${list.length} doctor(s)</span><button class="btn btn-primary" id="addDoc"><i class="bi bi-plus-lg"></i>Add Doctor</button></div>
        ${list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Doctor</th><th>Specialty</th><th>Days</th><th>Hours</th><th>Fee</th><th>Login</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        ${list.map(d => `<tr><td><div class="person">${avatar(d.name, d.photo, 'sm')}<div><b>${esc(d.name)}</b><span>${esc(d.qualifications || '')}</span></div></div></td>
          <td>${esc(d.specialty)}</td><td>${daysText(d.days)}</td><td>${fmtTime(d.startTime)} – ${fmtTime(d.endTime)}</td><td>${money(d.fee)}</td>
          <td class="small">${esc(d.user?.email || '—')}</td>
          <td>${d.active ? '<span class="tag" style="background:var(--ok-bg);color:#15803d">Active</span>' : '<span class="tag off">Hidden</span>'} ${d.isDemo ? '<span class="tag guest">Demo</span>' : ''}</td>
          <td><div class="actions"><button class="link-btn" data-edit="${d._id}">Edit</button><button class="link-btn danger" data-del="${d._id}">Delete</button></div></td></tr>`).join('')}
        </tbody></table></div>` : `<div class="card">${emptyState('No doctors yet. Click "Add Doctor" to add your first doctor.', 'person-badge')}</div>`}`;
      $('#addDoc').onclick = () => doctorForm();
      $$('[data-edit]', el).forEach(b => b.onclick = () => doctorForm(list.find(d => d._id === b.dataset.edit)));
      $$('[data-del]', el).forEach(b => b.onclick = async () => {
        const d = list.find(x => x._id === b.dataset.del);
        if (!(await confirmBox(`Delete <b>${esc(d.name)}</b>? Their login account will also be removed.`, { ok: 'Delete doctor', danger: true }))) return;
        busy(b, async () => { await api('/doctors/' + d._id, { method: 'DELETE' }); toast('Doctor deleted.', 'success'); Panel.refresh(); });
      });
    }
  },
  appointments: { title: 'All Appointments', subtitle: 'Every booking with customer details', render: el => bookingsView(el, { role: 'admin', defaultDate: '' }) },
  patients: { title: 'Patients', subtitle: 'Registered patient accounts', render: el => patientsView(el, { role: 'admin' }) },
  staff: {
    title: 'Staff Accounts', subtitle: 'Reception, admin and doctor logins',
    async render(el) {
      const list = await api('/users/staff');
      el.innerHTML = `<div class="toolbar"><span class="muted">${list.length} account(s)</span><button class="btn btn-primary" id="addStaff"><i class="bi bi-person-plus"></i>Add Staff</button></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Phone</th><th>Created</th><th>Actions</th></tr></thead><tbody>
        ${list.map(u => `<tr><td><div class="person">${avatar(u.name, '', 'sm')}<b>${esc(u.name)}</b></div></td><td><span class="tag">${esc(u.role)}</span> ${u.isDemo ? '<span class="tag guest">Demo</span>' : ''}</td><td>${esc(u.email)}</td><td>${esc(u.phone || '—')}</td>
          <td>${new Date(u.createdAt).toLocaleDateString('en-GB')}</td>
          <td>${u.role === 'doctor' ? '<a class="link-btn" href="#doctors">Manage in Doctors</a>' : u._id === Auth.user._id ? '<span class="small muted">You</span>' : `<button class="link-btn danger" data-del="${u._id}">Delete</button>`}</td></tr>`).join('')}
        </tbody></table></div>`;
      $('#addStaff').onclick = staffForm;
      $$('[data-del]', el).forEach(b => b.onclick = async () => {
        const u = list.find(x => x._id === b.dataset.del);
        if (!(await confirmBox(`Delete the account of <b>${esc(u.name)}</b>?`, { ok: 'Delete', danger: true }))) return;
        busy(b, async () => { await api('/users/' + u._id, { method: 'DELETE' }); toast('Account deleted.', 'success'); Panel.refresh(); });
      });
    }
  },
  notifications: { title: 'Notifications', render: notificationsView },
  settings: { title: 'Settings', subtitle: 'Your profile and password — change the default admin password!', render: el => settingsView(el) }
});
