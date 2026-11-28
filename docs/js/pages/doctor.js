/* Doctor dashboard */
Panel.init('doctor', {
  dashboard: {
    title: () => `Good day, ${Auth.user.name.replace(/^Dr\.?\s*/i, 'Dr. ').split(' ').slice(0, 2).join(' ')} 👋`, subtitle: "Here is today's schedule",
    async render(el) {
      const [today, pending, patients, month] = await Promise.all([
        api('/appointments?date=' + todayISO()), api('/appointments?status=Pending'), api('/users/patients'),
        api(`/appointments?from=${todayISO().slice(0, 8)}01&to=${todayISO().slice(0, 8)}31&status=Completed`)
      ]);
      const active = today.filter(a => a.status !== 'Cancelled');
      el.innerHTML = `<div class="stats">
        ${[['calendar3', active.length, "Today's appointments"], ['hourglass-split', pending.length, 'Pending requests'], ['people', patients.length, 'My patients'], ['check-circle', month.length, 'Completed this month']]
          .map(([i, v, l]) => `<div class="card stat"><div class="icon-box"><i class="bi bi-${i}"></i></div><div><b>${v}</b><span>${l}</span></div></div>`).join('')}</div>
        <div id="todayList"></div>`;
      await bookingsView($('#todayList'), { role: 'doctor', defaultDate: todayISO() });
    }
  },
  appointments: { title: 'Appointments', subtitle: 'Confirm, cancel or write prescriptions', render: el => bookingsView(el, { role: 'doctor', defaultDate: '' }) },
  patients: { title: 'My Patients', subtitle: 'Patients who booked with you', render: el => patientsView(el, { role: 'doctor' }) },
  prescriptions: {
    title: 'Prescriptions', subtitle: 'Prescriptions you have issued',
    async render(el) {
      const list = await api('/prescriptions');
      el.innerHTML = list.length ? `<div class="grid-2" style="gap:24px;align-items:start">${list.map(rx => prescriptionCard(rx, { forDoctor: true })).join('')}</div>`
        : `<div class="card">${emptyState('No prescriptions yet. Open an appointment and click "Prescribe".', 'capsule')}</div>`;
      bindPrint(el);
    }
  },
  notifications: { title: 'Notifications', render: notificationsView },
  settings: { title: 'Settings', subtitle: 'Profile and password', render: el => settingsView(el) }
});
