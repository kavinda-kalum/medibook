/* MediBook – views shared by several pages (booking widget, bookings table, prescriptions, records, settings). */

/* ================= Booking widget =================
   mode: 'patient' (logged-in patient), 'public' (visitor: guest form or login), 'staff' (reception/admin: walk-in or registered patient)
*/
async function bookingWidget(el, { doctorId = null, mode = 'public', onBooked } = {}) {
  const doctors = await api('/doctors');
  if (!doctors.length) { el.innerHTML = emptyState('No doctors are available for booking yet.', 'person-badge'); return; }
  const st = { doctor: doctors.find(d => d._id === doctorId) || null, date: '', time: '', tab: 'guest', patient: null };
  const specialties = [...new Set(doctors.map(d => d.specialty))].sort();

  el.innerHTML = `
  <div class="stack">
    ${doctorId ? '' : `<div class="grid-2">
      <div><label>Department</label><select class="input" id="bwSpec"><option value="">All departments</option>${specialties.map(s => `<option>${esc(s)}</option>`).join('')}</select></div>
      <div><label>Doctor</label><select class="input" id="bwDoc"></select></div></div>`}
    <div><div class="row between"><h4>Select Date</h4><span class="muted small" id="bwDays"></span></div><div class="date-chips" id="bwDates" style="margin-top:12px"></div></div>
    <div><h4>Select Time</h4><div id="bwSlots" style="margin-top:12px" class="muted">Choose a date first.</div></div>
    <div><label>Reason for visit <span class="muted small">(optional)</span></label><textarea class="input" id="bwReason" rows="2" maxlength="500" placeholder="e.g. Chest pain follow-up"></textarea></div>
    <div id="bwWho"></div>
    <div class="summary" id="bwSummary"></div>
    <button class="btn btn-primary btn-block" id="bwSubmit"><i class="bi bi-check2-circle"></i>Confirm Booking</button>
  </div>`;

  const fillDoctors = () => {
    const spec = $('#bwSpec')?.value;
    const list = doctors.filter(d => !spec || d.specialty === spec);
    $('#bwDoc').innerHTML = '<option value="">Choose a doctor…</option>' + list.map(d => `<option value="${d._id}" ${st.doctor?._id === d._id ? 'selected' : ''}>${esc(d.name)} — ${esc(d.specialty)}</option>`).join('');
  };
  if (!doctorId) {
    fillDoctors();
    $('#bwSpec').onchange = () => { st.doctor = null; fillDoctors(); drawDates(); };
    $('#bwDoc').onchange = e => { st.doctor = doctors.find(d => d._id === e.target.value) || null; st.date = st.time = ''; drawDates(); };
  }

  function drawDates() {
    const box = $('#bwDates');
    st.date = st.date || ''; st.time = '';
    if (!st.doctor) { box.innerHTML = '<span class="muted">Choose a doctor first.</span>'; $('#bwDays').textContent = ''; drawSlots(); return; }
    $('#bwDays').textContent = 'Available: ' + daysText(st.doctor.days) + ` · ${fmtTime(st.doctor.startTime)} – ${fmtTime(st.doctor.endTime)}`;
    const days = Array.from({ length: 21 }, (_, i) => addDays(todayISO(), i));
    if (!st.date) st.date = days.find(d => st.doctor.days.includes(new Date(d + 'T00:00:00').getDay())) || '';
    box.innerHTML = days.map(d => {
      const dt = new Date(d + 'T00:00:00'), ok = st.doctor.days.includes(dt.getDay());
      return `<button type="button" class="date-chip ${d === st.date ? 'active' : ''}" data-d="${d}" ${ok ? '' : 'disabled'}><small>${DAYS[dt.getDay()]}</small><b>${dt.getDate()}</b><small>${dt.toLocaleDateString('en-GB', { month: 'short' })}</small></button>`;
    }).join('');
    $$('.date-chip', box).forEach(b => b.onclick = () => { st.date = b.dataset.d; st.time = ''; $$('.date-chip', box).forEach(x => x.classList.toggle('active', x === b)); drawSlots(); });
    drawSlots();
  }

  async function drawSlots() {
    const box = $('#bwSlots');
    if (!st.doctor || !st.date) { box.innerHTML = '<span class="muted">Choose a date first.</span>'; summary(); return; }
    box.innerHTML = spinner();
    try {
      const r = await api(`/doctors/${st.doctor._id}/slots?date=${st.date}`);
      if (!r.available) { box.innerHTML = `<div class="alert warn">${esc(r.reason)}</div>`; summary(); return; }
      const free = r.slots.filter(s => !s.taken && !s.past);
      box.innerHTML = (free.length ? '' : '<div class="alert warn" style="margin-bottom:10px">All slots on this day are booked. Please choose another date.</div>') +
        `<div class="slots">${r.slots.map(s => `<button type="button" class="slot" data-t="${s.time}" ${s.taken || s.past ? 'disabled' : ''} title="${s.taken ? 'Already booked' : s.past ? 'Time has passed' : ''}">${fmtTime(s.time)}</button>`).join('')}</div>`;
      $$('.slot', box).forEach(b => b.onclick = () => { st.time = b.dataset.t; $$('.slot', box).forEach(x => x.classList.toggle('active', x === b)); summary(); });
    } catch (e) { box.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
    summary();
  }

  function drawWho() {
    const box = $('#bwWho');
    const guestForm = `<div class="grid-2" style="margin-top:14px">
      <div class="field"><label>Full name *</label><input class="input" name="name" maxlength="100" placeholder="Patient's full name"></div>
      <div class="field"><label>Phone number *</label><input class="input" name="phone" maxlength="20" placeholder="077 123 4567"></div>
      <div class="field"><label>Email <span class="muted small">(optional)</span></label><input class="input" name="email" type="email" placeholder="you@example.com"></div>
      <div class="grid-2"><div class="field"><label>Age</label><input class="input" name="age" type="number" min="0" max="120"></div>
      <div class="field"><label>Gender</label><select class="input" name="gender"><option value="">—</option><option>Male</option><option>Female</option><option>Other</option></select></div></div></div>`;
    if (mode === 'patient') { box.innerHTML = `<div class="alert info"><i class="bi bi-person-check"></i> Booking for <b>${esc(Auth.user?.name)}</b></div>`; return; }
    if (mode === 'public') {
      box.innerHTML = `<h4>Your details</h4><div class="tabs" style="margin-top:10px"><button type="button" class="active">Continue as guest</button><button type="button" data-login>I have an account</button></div>
        <form id="bwGuest">${guestForm}</form><p class="small muted">Booking as a guest is fine — you'll get a <b>Booking ID</b> to check or cancel your booking. <a href="register.html">Create an account</a> to keep your prescriptions and history.</p>`;
      $('[data-login]', box).onclick = () => { location.href = 'login.html?next=' + encodeURIComponent('book.html' + (st.doctor ? '?doctor=' + st.doctor._id : '')); };
      return;
    }
    // staff
    box.innerHTML = `<h4>Patient</h4><div class="tabs" style="margin-top:10px"><button type="button" data-tab="guest" class="${st.tab === 'guest' ? 'active' : ''}">Walk-in / guest</button><button type="button" data-tab="reg" class="${st.tab === 'reg' ? 'active' : ''}">Registered patient</button></div>
      <div id="bwTab"></div>`;
    $$('[data-tab]', box).forEach(b => b.onclick = () => { st.tab = b.dataset.tab; st.patient = null; drawWho(); summary(); });
    const tab = $('#bwTab', box);
    if (st.tab === 'guest') { tab.innerHTML = `<form id="bwGuest">${guestForm}</form>`; return; }
    tab.innerHTML = `<div class="input-icon" style="margin-top:14px"><i class="bi bi-search"></i><input class="input" id="bwFind" placeholder="Search by name, phone or email"></div><div id="bwFound" class="stack" style="gap:8px;margin-top:10px"></div>`;
    let timer;
    $('#bwFind', tab).oninput = e => { clearTimeout(timer); timer = setTimeout(async () => {
      const q = e.target.value.trim(); const found = $('#bwFound', tab);
      if (q.length < 2) { found.innerHTML = ''; return; }
      const list = await api('/users/patients?q=' + encodeURIComponent(q));
      found.innerHTML = list.slice(0, 6).map(p => `<label class="list-item" style="cursor:pointer;margin:0"><input type="radio" name="pp" value="${p._id}"> ${avatar(p.name, '', 'sm')}<div><b>${esc(p.name)}</b><div class="small muted">${esc(p.phone || '')} · ${esc(p.email)}</div></div></label>`).join('') || '<span class="muted small">No patients found. Use "Walk-in / guest" instead.</span>';
      $$('input[name=pp]', found).forEach(r => r.onchange = () => { st.patient = list.find(p => p._id === r.value); summary(); });
    }, 300); };
  }

  function summary() {
    const d = st.doctor;
    $('#bwSummary').innerHTML = `<b>Appointment Summary</b>
      <div><span>Doctor</span><b>${d ? esc(d.name) + ' (' + esc(d.specialty) + ')' : '—'}</b></div>
      <div><span>Date & Time</span><b>${st.date ? fmtDate(st.date) : '—'}${st.time ? ' · ' + fmtTime(st.time) : ''}</b></div>
      <div><span>Consultation fee</span><b>${d ? money(d.fee) : '—'}</b></div>
      ${mode === 'staff' && st.tab === 'reg' ? `<div><span>Patient</span><b>${st.patient ? esc(st.patient.name) : '—'}</b></div>` : ''}`;
  }

  $('#bwSubmit').onclick = e => busy(e.currentTarget, async () => {
    if (!st.doctor) throw new Error('Please choose a doctor.');
    if (!st.date || !st.time) throw new Error('Please choose a date and a time slot.');
    const body = { doctorId: st.doctor._id, date: st.date, time: st.time, reason: $('#bwReason').value };
    if (mode === 'public' || (mode === 'staff' && st.tab === 'guest')) {
      const g = formData($('#bwGuest'));
      if (!g.name || !g.phone) throw new Error('Please enter the patient name and phone number.');
      body.guest = g;
    }
    if (mode === 'staff' && st.tab === 'reg') { if (!st.patient) throw new Error('Please select a patient.'); body.patientId = st.patient._id; }
    const appt = await api('/appointments', { method: 'POST', body });
    showBookingSuccess(appt, mode);
    onBooked?.(appt);
  });

  drawWho();
  drawDates();
}

function showBookingSuccess(a, mode) {
  const c = customerOf(a);
  const m = modal('', `
    <div class="printable" style="text-align:center">
      <div style="width:84px;height:84px;border-radius:50%;background:var(--ok-bg);display:grid;place-items:center;margin:0 auto 14px"><i class="bi bi-check-circle-fill" style="font-size:44px;color:var(--ok)"></i></div>
      <h2>Appointment Booked!</h2>
      <p class="muted" style="margin:8px 0 18px">${a.status === 'Confirmed' ? 'The appointment is confirmed.' : 'Your request has been sent. You will be notified once it is confirmed.'}</p>
      <div class="summary" style="text-align:left">
        <div><span>Booking ID</span><b style="font-size:18px;color:var(--navy)">${esc(a.ref)}</b></div>
        <div><span>Patient</span><b>${esc(c.name)}</b></div>
        <div><span>Doctor</span><b>${esc(a.doctor?.name)}</b></div>
        <div><span>Date & Time</span><b>${fmtDate(a.date)} · ${fmtTime(a.time)}</b></div>
        <div><span>Status</span><b>${statusBadge(a.status)}</b></div>
      </div>
      ${mode === 'public' ? `<div class="alert info" style="margin-top:14px;text-align:left"><b>Save your Booking ID.</b> Use it with your phone number on the <a href="track.html">Track Booking</a> page to check or cancel this booking.</div>` : ''}
    </div>
    <div class="row no-print" style="margin-top:18px">
      <button class="btn btn-outline" style="flex:1" onclick="window.print()"><i class="bi bi-printer"></i>Print</button>
      <button class="btn btn-primary" style="flex:1" data-close>Done</button>
    </div>`);
  $('[data-close]', m.el).onclick = () => { m.close(); if (mode === 'patient') location.hash = '#appointments'; };
}

/* ================= Bookings table for staff (doctor / reception / admin) ================= */
async function bookingsView(el, { role, defaultDate = todayISO(), title = '' } = {}) {
  const doctors = role === 'doctor' ? [] : await api('/doctors?all=1');
  const f = { date: defaultDate, status: '', doctor: '', q: '' };
  el.innerHTML = `
    <div class="toolbar">
      <div class="left">
        <div class="tabs" id="bvRange"><button data-r="today" class="${f.date ? 'active' : ''}">Today</button><button data-r="upcoming">Upcoming</button><button data-r="all" class="${f.date ? '' : 'active'}">All</button></div>
        <input type="date" class="input" id="bvDate" value="${f.date}">
        <select class="input" id="bvStatus"><option value="">All statuses</option><option>Pending</option><option>Confirmed</option><option value="CheckedIn">Checked in</option><option>Completed</option><option>Cancelled</option></select>
        ${role === 'doctor' ? '' : `<select class="input" id="bvDoctor"><option value="">All doctors</option>${doctors.map(d => `<option value="${d._id}">${esc(d.name)}</option>`).join('')}</select>`}
      </div>
      <div class="input-icon"><i class="bi bi-search"></i><input class="input" id="bvQ" placeholder="Name, phone or booking ID"></div>
    </div>
    <div id="bvTable">${spinner()}</div>`;
  let range = f.date ? 'today' : 'all';
  const load = async () => {
    const p = new URLSearchParams();
    if (range === 'upcoming') { p.set('from', todayISO()); p.set('status', 'Pending,Confirmed,CheckedIn'); }
    else if (f.date) p.set('date', f.date);
    if (f.status) p.set('status', f.status);
    if (f.doctor) p.set('doctor', f.doctor);
    if (f.q) p.set('q', f.q);
    if (range === 'all' && !f.date) p.set('sort', 'desc');
    const box = $('#bvTable'); box.innerHTML = spinner();
    const list = await api('/appointments?' + p);
    box.innerHTML = list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Booking</th><th>Patient / Customer</th>${role === 'doctor' ? '' : '<th>Doctor</th>'}<th>Date & Time</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      ${list.map(a => { const c = customerOf(a); return `<tr class="${a.date === todayISO() ? 'today' : ''}">
        <td><b>${esc(a.ref)}</b><div class="small muted">${esc(a.bookedBy)}</div></td>
        <td><div class="person">${avatar(c.name, '', 'sm')}<div><b>${esc(c.name)} ${c.guest ? '<span class="tag guest">Guest</span>' : ''}</b><span>${esc(c.phone || '')}${c.age !== '' && c.age != null ? ' · ' + esc(c.age) + ' yrs' : ''}${c.gender ? ' · ' + esc(c.gender) : ''}</span></div></div></td>
        ${role === 'doctor' ? '' : `<td>${esc(a.doctor?.name)}<div class="small muted">${esc(a.doctor?.specialty)}</div></td>`}
        <td>${fmtDate(a.date)}<div class="small muted">${fmtTime(a.time)}</div></td>
        <td class="small" style="max-width:180px">${esc(a.reason || '—')}</td>
        <td>${statusBadge(a.status)}</td>
        <td><div class="actions">${bookingActions(a, role)}</div></td></tr>`; }).join('')}
      </tbody></table></div><p class="small muted" style="margin-top:10px">${list.length} booking(s)</p>` : emptyState('No bookings match these filters.', 'calendar-x');
    $$('[data-act]', box).forEach(b => b.onclick = () => bookingAction(b.dataset.act, list.find(a => a._id === b.dataset.id), role, load));
  };
  $$('#bvRange button').forEach(b => b.onclick = () => {
    range = b.dataset.r; $$('#bvRange button').forEach(x => x.classList.toggle('active', x === b));
    f.date = range === 'today' ? todayISO() : ''; $('#bvDate').value = f.date; load();
  });
  $('#bvDate').onchange = e => { f.date = e.target.value; range = f.date ? 'date' : 'all'; $$('#bvRange button').forEach(x => x.classList.toggle('active', (x.dataset.r === 'today' && f.date === todayISO()) || (x.dataset.r === 'all' && !f.date))); load(); };
  $('#bvStatus').onchange = e => { f.status = e.target.value; load(); };
  if ($('#bvDoctor')) $('#bvDoctor').onchange = e => { f.doctor = e.target.value; load(); };
  let t; $('#bvQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { f.q = e.target.value.trim(); load(); }, 350); };
  await load();
}

function bookingActions(a, role) {
  const b = (act, label, cls = '') => `<button class="link-btn ${cls}" data-act="${act}" data-id="${a._id}">${label}</button>`;
  let out = b('view', 'Details');
  if (a.status === 'Pending') out += b('Confirmed', 'Confirm', 'ok');
  if (role !== 'doctor' && ['Pending', 'Confirmed'].includes(a.status)) out += b('CheckedIn', 'Check in');
  if (role === 'doctor' && ['Confirmed', 'CheckedIn'].includes(a.status)) out += b('prescribe', 'Prescribe', 'ok');
  if (['Pending', 'Confirmed', 'CheckedIn'].includes(a.status)) out += b('Cancelled', 'Cancel', 'danger');
  return out;
}

async function bookingAction(act, a, role, reload) {
  if (act === 'view') return bookingDetails(a, role, reload);
  if (act === 'prescribe') return prescribeModal(a, reload);
  if (act === 'Cancelled' && !(await confirmBox(`Cancel booking <b>${esc(a.ref)}</b> for ${esc(customerOf(a).name)}?`, { ok: 'Cancel booking', danger: true }))) return;
  try { await api(`/appointments/${a._id}/status`, { method: 'PATCH', body: { status: act } }); toast('Booking updated.', 'success'); reload(); }
  catch (e) { toast(e.message, 'error'); }
}

function bookingDetails(a, role, reload) {
  const c = customerOf(a);
  const m = modal('Booking ' + esc(a.ref), `
    <div class="printable stack">
      <div class="row between"><div>${statusBadge(a.status)} <span class="tag ${c.guest ? 'guest' : ''}">${c.guest ? 'Guest booking' : 'Registered patient'}</span></div><span class="small muted">Booked by ${esc(a.bookedBy)} · ${fmtWhen(a.createdAt)}</span></div>
      <h4>Customer details</h4>
      <div class="kv">
        <div><span>Name</span><b>${esc(c.name)}</b></div><div><span>Phone</span><b>${esc(c.phone || '—')}</b></div>
        <div><span>Email</span><b>${esc(c.email || '—')}</b></div><div><span>Age / Gender</span><b>${esc(c.age !== '' && c.age != null ? c.age + ' yrs' : '—')} · ${esc(c.gender || '—')}</b></div>
        ${c.guest ? '' : `<div><span>Blood group</span><b>${esc(c.blood || '—')}</b></div><div><span>Allergies</span><b>${esc(c.allergies || 'None recorded')}</b></div>`}
      </div>
      <h4>Appointment</h4>
      <div class="kv">
        <div><span>Doctor</span><b>${esc(a.doctor?.name)}</b></div><div><span>Department</span><b>${esc(a.doctor?.specialty)}</b></div>
        <div><span>Date</span><b>${fmtDate(a.date)}</b></div><div><span>Time</span><b>${fmtTime(a.time)}</b></div>
        <div><span>Fee</span><b>${money(a.doctor?.fee)}</b></div><div><span>Reason</span><b>${esc(a.reason || '—')}</b></div>
      </div>
      ${a.staffNote ? `<div class="note"><span class="small muted">Staff note</span><br>${esc(a.staffNote)}</div>` : ''}
    </div>
    <div class="row wrap no-print" style="margin-top:18px;justify-content:flex-end">
      <button class="btn btn-outline btn-sm" onclick="window.print()"><i class="bi bi-printer"></i>Print slip</button>
      ${!c.guest && role !== 'patient' ? `<button class="btn btn-ghost btn-sm" data-rec>Patient record</button>` : ''}
      <div class="actions" style="align-items:center">${bookingActions(a, role).replace(/<button class="link-btn[^"]*" data-act="view"[^>]*>Details<\/button>/, '')}</div>
    </div>`, { size: 'lg' });
  $('[data-rec]', m.el)?.addEventListener('click', () => { m.close(); patientRecord(a.patient._id); });
  $$('[data-act]', m.el).forEach(b => b.onclick = () => { m.close(); bookingAction(b.dataset.act, a, role, reload); });
}

/* ================= Prescriptions ================= */
function prescribeModal(a, reload) {
  const c = customerOf(a);
  const row = (m = {}) => `<div class="grid-3 rx-row" style="grid-template-columns:1.6fr 1.3fr .8fr auto;margin-bottom:10px">
    <input class="input" placeholder="Medicine" value="${esc(m.medicine || '')}" data-f="medicine"><input class="input" placeholder="Dosage e.g. 1 tablet × 3 daily" data-f="dosage"><input class="input" placeholder="Duration" data-f="duration"><button type="button" class="btn btn-danger btn-sm" data-del>&times;</button></div>`;
  const m = modal('Write Prescription', `
    <div class="list-item" style="margin-bottom:14px">${avatar(c.name)}<div><b>${esc(c.name)}</b><div class="small muted">${esc(a.ref)} · ${fmtDate(a.date)} ${fmtTime(a.time)} · ${esc(a.reason || 'No reason given')}</div></div></div>
    ${c.allergies ? `<div class="alert" style="margin-bottom:14px"><i class="bi bi-exclamation-triangle"></i> Allergy: <b>${esc(c.allergies)}</b></div>` : ''}
    <div class="field"><label>Diagnosis</label><input class="input" id="rxDiag" placeholder="e.g. Viral fever"></div>
    <div class="row between"><label>Medicines</label><button type="button" class="link-btn" id="rxAdd">+ Add medicine</button></div>
    <div id="rxRows">${row()}</div>
    <div class="field"><label>Doctor's notes / advice</label><textarea class="input" id="rxNotes" rows="2"></textarea></div>
    <div class="grid-2"><div class="field"><label>Follow-up date</label><input type="date" class="input" id="rxFollow" min="${todayISO()}"></div></div>
    <button class="btn btn-primary btn-block" id="rxSave">Save & Complete Appointment</button>`, { size: 'lg' });
  const bindDel = () => $$('[data-del]', m.el).forEach(b => b.onclick = () => { if ($$('.rx-row', m.el).length > 1) b.closest('.rx-row').remove(); });
  bindDel();
  $('#rxAdd', m.el).onclick = () => { $('#rxRows', m.el).insertAdjacentHTML('beforeend', row()); bindDel(); };
  $('#rxSave', m.el).onclick = e => busy(e.currentTarget, async () => {
    const items = $$('.rx-row', m.el).map(r => Object.fromEntries($$('[data-f]', r).map(i => [i.dataset.f, i.value.trim()]))).filter(i => i.medicine);
    await api('/prescriptions', { method: 'POST', body: { appointmentId: a._id, diagnosis: $('#rxDiag', m.el).value, items, notes: $('#rxNotes', m.el).value, followUp: $('#rxFollow', m.el).value } });
    m.close(); toast('Prescription saved and appointment completed.', 'success'); reload?.();
  });
}

function prescriptionCard(rx, { forDoctor = false } = {}) {
  const who = forDoctor ? (rx.patient?.name || rx.patientName || 'Patient') : rx.doctor?.name;
  const sub = forDoctor ? (rx.patient?.phone || 'Guest patient') : rx.doctor?.specialty;
  return `<div class="card stack rx-card">
    <div class="row between"><div class="person">${avatar(who, '', '')}<div><b>${esc(who)}</b><span>${esc(sub || '')}</span></div></div>
      <div style="text-align:right"><b style="color:var(--blue)">RX-${esc(String(rx._id).slice(-5).toUpperCase())}</b><div class="small muted">${new Date(rx.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div></div></div>
    ${rx.diagnosis ? `<div><span class="small muted">Diagnosis</span><br><b>${esc(rx.diagnosis)}</b></div>` : ''}
    ${rx.items?.length ? `<table class="rx-table"><thead><tr><th>Medicine</th><th>Dosage</th><th>Duration</th></tr></thead><tbody>${rx.items.map(i => `<tr><td><i class="bi bi-capsule" style="color:var(--blue)"></i> ${esc(i.medicine)}</td><td>${esc(i.dosage)}</td><td>${esc(i.duration)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${rx.notes ? `<div class="note"><span class="small muted">Doctor's notes</span><br>${esc(rx.notes)}</div>` : ''}
    ${rx.followUp ? `<div class="small"><i class="bi bi-calendar-event"></i> Follow-up: <b>${fmtDate(rx.followUp)}</b></div>` : ''}
    <div class="row no-print" style="justify-content:flex-end"><button class="btn btn-outline btn-sm" data-print><i class="bi bi-printer"></i>Print</button></div>
  </div>`;
}

function bindPrint(el) {
  $$('[data-print]', el).forEach(b => b.onclick = () => {
    const card = b.closest('.rx-card'); card.classList.add('printable'); window.print(); card.classList.remove('printable');
  });
}

/* ================= Patient record (staff) ================= */
async function patientRecord(id) {
  const m = modal('Patient Record', spinner(), { size: 'lg' });
  try {
    const { patient: p, appointments, prescriptions } = await api('/users/patients/' + id);
    m.el.innerHTML = `
      <div class="row" style="margin-bottom:16px">${avatar(p.name, '', 'lg')}<div><h3>${esc(p.name)}</h3><p class="muted">${esc(p.email)} · ${esc(p.phone || 'No phone')}</p></div></div>
      ${p.allergies ? `<div class="alert" style="margin-bottom:14px"><i class="bi bi-exclamation-triangle"></i> Allergies: <b>${esc(p.allergies)}</b></div>` : ''}
      <div class="kv"><div><span>Age</span><b>${age(p.dob) || '—'}</b></div><div><span>Gender</span><b>${esc(p.gender || '—')}</b></div>
        <div><span>Blood group</span><b>${esc(p.bloodGroup || '—')}</b></div><div><span>Date of birth</span><b>${p.dob ? fmtDate(p.dob) : '—'}</b></div>
        <div><span>Medical history</span><b>${esc(p.history || '—')}</b></div><div><span>Emergency contact</span><b>${esc(p.emergencyContact || '—')}</b></div></div>
      <h4 style="margin:22px 0 10px">Appointments (${appointments.length})</h4>
      ${appointments.length ? `<div class="stack" style="gap:8px">${appointments.slice(0, 8).map(a => `<div class="list-item"><div style="flex:1"><b>${esc(a.doctor?.name)}</b><div class="small muted">${fmtDate(a.date)} · ${fmtTime(a.time)} · ${esc(a.reason || '')}</div></div>${statusBadge(a.status)}</div>`).join('')}</div>` : '<p class="muted">No appointments.</p>'}
      <h4 style="margin:22px 0 10px">Prescriptions (${prescriptions.length})</h4>
      <div class="stack">${prescriptions.map(rx => prescriptionCard(rx)).join('') || '<p class="muted">No prescriptions.</p>'}</div>`;
    bindPrint(m.el);
  } catch (e) { m.el.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
}

/* ================= Patients list (doctor / reception / admin) ================= */
async function patientsView(el, { role }) {
  el.innerHTML = `<div class="toolbar"><div class="input-icon"><i class="bi bi-search"></i><input class="input" id="pvQ" placeholder="Search by name, phone or email" style="min-width:300px"></div>
    ${role !== 'doctor' ? '<button class="btn btn-primary" id="pvAdd"><i class="bi bi-person-plus"></i>Register Patient</button>' : ''}</div><div id="pvList"></div>`;
  const load = async q => {
    const list = await api('/users/patients' + (q ? '?q=' + encodeURIComponent(q) : ''));
    $('#pvList').innerHTML = list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Patient</th><th>Age / Gender</th><th>Blood</th><th>Phone</th><th>Registered</th><th>Visits</th><th>Last visit</th><th>Actions</th></tr></thead><tbody>
      ${list.map(p => `<tr><td><div class="person">${avatar(p.name, '', 'sm')}<div><b>${esc(p.name)}</b><span>${esc(p.email)}</span></div></div></td>
        <td>${age(p.dob) || '—'} · ${esc(p.gender || '—')}</td><td>${esc(p.bloodGroup || '—')}</td><td>${esc(p.phone || '—')}</td>
        <td>${new Date(p.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${p.visits}</td><td>${p.lastVisit ? fmtShort(p.lastVisit) : '—'}</td>
        <td><div class="actions"><button class="link-btn" data-view="${p._id}">View record</button>${role === 'admin' ? `<button class="link-btn danger" data-del="${p._id}">Delete</button>` : ''}</div></td></tr>`).join('')}
      </tbody></table></div><p class="small muted" style="margin-top:10px">${list.length} patient(s)</p>` : emptyState('No patients found.', 'people');
    $$('[data-view]').forEach(b => b.onclick = () => patientRecord(b.dataset.view));
    $$('[data-del]').forEach(b => b.onclick = async () => {
      const p = list.find(x => x._id === b.dataset.del);
      if (!(await confirmBox(`Delete the account of <b>${esc(p.name)}</b>? Their booking history is kept as guest bookings.`, { ok: 'Delete', danger: true }))) return;
      try { await api('/users/' + p._id, { method: 'DELETE' }); toast('Account deleted.', 'success'); load($('#pvQ').value); } catch (e) { toast(e.message, 'error'); }
    });
  };
  let t; $('#pvQ').oninput = e => { clearTimeout(t); t = setTimeout(() => load(e.target.value.trim()), 350); };
  $('#pvAdd')?.addEventListener('click', () => {
    const m = modal('Register Patient', `<form id="npForm">${profileFields({}, true)}<button class="btn btn-primary btn-block">Create account</button></form>`, { size: 'lg' });
    $('#npForm', m.el).onsubmit = e => { e.preventDefault(); busy($('button', e.target), async () => {
      const r = await api('/users/patients', { method: 'POST', body: formData(e.target) });
      m.close(); load();
      modal('Account created', `<p><b>${esc(r.user.name)}</b> can now log in with <b>${esc(r.user.email)}</b>.</p>${r.tempPassword ? `<div class="alert info" style="margin-top:12px">Temporary password: <b style="font-size:18px">${esc(r.tempPassword)}</b><br>Give this to the patient. They can change it in Settings.</div>` : ''}`);
    }); };
  });
  await load();
}

/* ================= Profile & settings ================= */
const BLOOD = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
function profileFields(u = {}, withEmail = false) {
  const opt = (arr, v) => arr.map(o => `<option ${o === v ? 'selected' : ''} value="${o}">${o || '—'}</option>`).join('');
  return `<div class="grid-2">
    <div class="field"><label>Full name *</label><input class="input" name="name" required value="${esc(u.name || '')}"></div>
    ${withEmail ? `<div class="field"><label>Email *</label><input class="input" type="email" name="email" required value="${esc(u.email || '')}"></div>` : ''}
    <div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(u.phone || '')}"></div>
    <div class="field"><label>Date of birth</label><input class="input" type="date" name="dob" value="${esc(u.dob || '')}"></div>
    <div class="field"><label>Gender</label><select class="input" name="gender">${opt(['', 'Male', 'Female', 'Other'], u.gender || '')}</select></div>
    <div class="field"><label>Blood group</label><select class="input" name="bloodGroup">${opt(BLOOD, u.bloodGroup || '')}</select></div>
    <div class="field"><label>Allergies</label><input class="input" name="allergies" value="${esc(u.allergies || '')}" placeholder="e.g. Penicillin"></div>
    <div class="field"><label>Emergency contact</label><input class="input" name="emergencyContact" value="${esc(u.emergencyContact || '')}" placeholder="Name · phone"></div>
  </div>
  <div class="field"><label>Medical history</label><textarea class="input" name="history" rows="2">${esc(u.history || '')}</textarea></div>`;
}

function settingsView(el, { medical = false } = {}) {
  const u = Auth.user;
  el.innerHTML = `<div class="two-col" style="grid-template-columns:1fr 1fr">
    <form class="card" id="profForm"><h4 style="margin-bottom:16px">My Profile</h4>
      ${medical ? profileFields(u) : `<div class="field"><label>Full name</label><input class="input" name="name" value="${esc(u.name)}" required></div><div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(u.phone || '')}"></div>`}
      <p class="small muted" style="margin-bottom:14px">Email: ${esc(u.email)}</p>
      <button class="btn btn-primary">Save changes</button></form>
    <form class="card" id="pwForm"><h4 style="margin-bottom:16px">Change Password</h4>
      <div class="field"><label>Current password</label><input class="input" type="password" name="currentPassword" required></div>
      <div class="field"><label>New password</label><input class="input" type="password" name="newPassword" minlength="6" required></div>
      <button class="btn btn-primary">Update password</button></form></div>`;
  $('#profForm').onsubmit = e => { e.preventDefault(); busy($('button', e.target), async () => { const r = await api('/auth/me', { method: 'PUT', body: formData(e.target) }); Auth.setUser(r.user); toast('Profile saved.', 'success'); }); };
  $('#pwForm').onsubmit = e => { e.preventDefault(); busy($('button', e.target), async () => { await api('/auth/password', { method: 'PUT', body: formData(e.target) }); e.target.reset(); toast('Password changed.', 'success'); }); };
}

async function notificationsView(el) {
  const list = await api('/notifications');
  el.innerHTML = `<div class="card" style="padding:12px 0"><div class="row between" style="padding:6px 20px 12px"><b>${list.filter(n => !n.read).length} unread</b><button class="link-btn" id="nvRead">✓ Mark all as read</button></div>${notifList(list)}</div>`;
  $('#nvRead').onclick = async () => { await api('/notifications/read-all', { method: 'POST' }); Panel.pollNotifications(); notificationsView(el); };
}

/* Doctors read-only list for reception */
async function doctorsDirectory(el) {
  const list = await api('/doctors');
  el.innerHTML = `<div class="doctor-grid">${list.map(d => doctorCard(d, { staff: true })).join('') || emptyState('No doctors yet.')}</div>`;
}

function doctorCard(d, { staff = false } = {}) {
  return `<div class="card doctor-card">
    <div class="photo" style="${d.photo ? `background-image:url('${esc(photoSrc(d.photo))}')` : ''}">${d.photo ? '' : esc(initials(d.name))}</div>
    <div class="body"><h4>${esc(d.name)}</h4><span style="color:var(--blue)">${esc(d.specialty)}${d.qualifications ? ' · <span class="muted small">' + esc(d.qualifications) + '</span>' : ''}</span>
      <div class="meta"><span><i class="bi bi-briefcase"></i> ${d.experience || 0}+ yrs exp</span><span><i class="bi bi-calendar3"></i> ${daysText(d.days)}</span><span><i class="bi bi-clock"></i> ${fmtTime(d.startTime)} – ${fmtTime(d.endTime)}</span></div>
      <div class="foot"><div><span class="small muted">Consultation</span><br><b>${money(d.fee)}</b></div>
        ${staff ? `<a class="btn btn-primary btn-sm" href="#new?doctor=${d._id}">Book</a>` : `<a class="btn btn-primary btn-sm" href="book.html?doctor=${d._id}">Book Now</a>`}</div></div></div>`;
}
