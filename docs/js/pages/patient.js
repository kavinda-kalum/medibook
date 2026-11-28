/* Patient dashboard */
const u = () => Auth.user;
const upcoming = list => list.filter(a => ['Pending', 'Confirmed', 'CheckedIn'].includes(a.status) && a.date >= todayISO()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

function apptCard(a) {
  return `<div class="card row" style="padding:16px">${avatar(a.doctor?.name, '', '')}
    <div style="flex:1"><b>${esc(a.doctor?.name)}</b><div class="small muted">${esc(a.doctor?.specialty)}</div>
    <div class="small" style="color:var(--blue);margin-top:2px"><i class="bi bi-calendar3"></i> ${fmtDate(a.date)} &nbsp;<i class="bi bi-clock"></i> ${fmtTime(a.time)} &nbsp;· ${esc(a.ref)}</div></div>${statusBadge(a.status)}</div>`;
}

Panel.init('patient', {
  dashboard: {
    title: () => `Hello, ${u().name.split(' ')[0]} 👋`, subtitle: 'How are you feeling today?',
    async render(el) {
      const [appts, rx, doctors] = await Promise.all([api('/appointments/mine'), api('/prescriptions/mine'), api('/doctors')]);
      const up = upcoming(appts);
      el.innerHTML = `
        <div class="banner"><div><h3>Book your next appointment in minutes</h3><p>Choose from our specialists and pick a time that works for you.</p><a class="btn btn-outline" href="#book">Find a Doctor</a></div>
          <img src="assets/img/hero-doctor.jpg" alt="" style="height:150px;border-radius:16px;object-fit:cover;width:220px"></div>
        <div class="stats">
          ${[['calendar3', up.length, 'Upcoming'], ['check-circle', appts.filter(a => a.status === 'Completed').length, 'Completed visits'], ['capsule', rx.length, 'Prescriptions'], ['x-circle', appts.filter(a => a.status === 'Cancelled').length, 'Cancelled']]
            .map(([i, v, l]) => `<div class="card stat"><div class="icon-box"><i class="bi bi-${i}"></i></div><div><b>${v}</b><span>${l}</span></div></div>`).join('')}
        </div>
        <div class="two-col">
          <div class="stack">
            <div class="row between"><h4>Upcoming Appointments</h4><a href="#appointments">View all</a></div>
            ${up.slice(0, 3).map(apptCard).join('') || `<div class="card">${emptyState('No upcoming appointments.', 'calendar')}</div>`}
            ${rx[0] ? `<div class="row between"><h4>Latest Prescription</h4><a href="#prescriptions">View all</a></div>${prescriptionCard(rx[0])}` : ''}
          </div>
          <div class="card stack"><div class="row between"><h4>Our Doctors</h4><a href="#book">Book</a></div>
            ${doctors.slice(0, 5).map(d => `<a class="row" href="#book?doctor=${d._id}" style="color:inherit">${avatar(d.name, d.photo, 'sm')}<div style="flex:1"><b style="font-weight:500">${esc(d.name)}</b><div class="small muted">${esc(d.specialty)}</div></div><i class="bi bi-chevron-right muted"></i></a>`).join('') || '<p class="muted">No doctors yet.</p>'}
          </div>
        </div>`;
      bindPrint(el);
    }
  },
  book: {
    title: 'Book Appointment', subtitle: 'Choose a doctor, date and time',
    async render(el, params) {
      el.innerHTML = '<div class="card" id="bw" style="max-width:860px"></div>';
      await bookingWidget($('#bw'), { doctorId: params.get('doctor'), mode: 'patient' });
    }
  },
  appointments: {
    title: 'My Appointments', subtitle: 'View or cancel your bookings',
    async render(el) {
      const list = await api('/appointments/mine');
      el.innerHTML = `<div class="toolbar"><span class="muted">${list.length} appointment(s)</span><a class="btn btn-primary" href="#book"><i class="bi bi-plus-lg"></i>Book New Appointment</a></div>` +
        (list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Doctor</th><th>Date</th><th>Time</th><th>Booking ID</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        ${list.map(a => `<tr><td><div class="person">${avatar(a.doctor?.name, '', 'sm')}<div><b>${esc(a.doctor?.name)}</b><span>${esc(a.doctor?.specialty)}</span></div></div></td>
          <td>${fmtDate(a.date)}</td><td>${fmtTime(a.time)}</td><td>${esc(a.ref)}</td><td class="small">${esc(a.reason || '—')}</td><td>${statusBadge(a.status)}</td>
          <td><div class="actions">${['Pending', 'Confirmed'].includes(a.status) && a.date >= todayISO() ? `<button class="link-btn danger" data-cancel="${a._id}">Cancel</button>` : ''}
          ${a.status === 'Completed' ? '<a class="link-btn" href="#prescriptions">Prescription</a>' : ''}${a.status === 'Cancelled' ? `<a class="link-btn" href="#book?doctor=${a.doctor?._id}">Book again</a>` : ''}</div></td></tr>`).join('')}
        </tbody></table></div>` : `<div class="card">${emptyState('You have no appointments yet.', 'calendar')}</div>`);
      $$('[data-cancel]', el).forEach(b => b.onclick = async () => {
        if (!(await confirmBox('Cancel this appointment?', { ok: 'Cancel appointment', danger: true }))) return;
        busy(b, async () => { await api(`/appointments/${b.dataset.cancel}/status`, { method: 'PATCH', body: { status: 'Cancelled' } }); toast('Appointment cancelled.', 'success'); Panel.refresh(); });
      });
    }
  },
  prescriptions: {
    title: 'My Prescriptions', subtitle: 'Prescriptions issued by your doctors',
    async render(el) {
      const list = await api('/prescriptions/mine');
      el.innerHTML = list.length ? `<div class="grid-2" style="gap:24px;align-items:start">${list.map(rx => prescriptionCard(rx)).join('')}</div>` : `<div class="card">${emptyState('No prescriptions yet.', 'capsule')}</div>`;
      bindPrint(el);
    }
  },
  record: {
    title: 'Medical Record', subtitle: 'Keep your health information up to date',
    async render(el) {
      const [{ user }, appts] = await Promise.all([api('/auth/me'), api('/appointments/mine')]);
      Auth.setUser(user);
      const visits = appts.filter(a => a.status === 'Completed');
      el.innerHTML = `<div class="two-col" style="grid-template-columns:1fr 360px">
        <form class="card" id="recForm"><div class="row" style="margin-bottom:18px">${avatar(user.name, '', 'lg')}<div><h3>${esc(user.name)}</h3><p class="muted">${esc(user.email)} · Patient ID: PT-${esc(user._id.slice(-5).toUpperCase())}</p></div></div>
          ${profileFields(user)}<button class="btn btn-primary">Save changes</button></form>
        <div class="card stack"><h4>Visit History</h4>${visits.map(a => `<div class="row"><span style="width:10px;height:10px;border-radius:50%;background:var(--navy);flex-shrink:0"></span><div style="flex:1"><b style="font-weight:500">${esc(a.doctor?.name)}</b><div class="small muted">${esc(a.reason || a.doctor?.specialty)}</div></div><span class="small muted">${fmtShort(a.date)}</span></div>`).join('') || '<p class="muted">No completed visits yet.</p>'}</div></div>`;
      $('#recForm').onsubmit = e => { e.preventDefault(); busy($('button', e.target), async () => { const r = await api('/auth/me', { method: 'PUT', body: formData(e.target) }); Auth.setUser(r.user); toast('Medical record saved.', 'success'); }); };
    }
  },
  notifications: { title: 'Notifications', subtitle: 'Updates about your appointments', render: notificationsView },
  settings: { title: 'Settings', subtitle: 'Profile and password', render: el => settingsView(el) }
});
