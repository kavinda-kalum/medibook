/* Reception desk: sees all bookings with customer details, confirms / checks in / cancels, adds walk-in bookings */
Panel.init('reception', {
  bookings: {
    title: 'Bookings', subtitle: 'All appointments with customer details',
    async render(el) {
      const today = await api('/appointments?date=' + todayISO());
      const count = s => today.filter(a => a.status === s).length;
      el.innerHTML = `<div class="stats">
        ${[['calendar3', today.filter(a => a.status !== 'Cancelled').length, "Today's bookings"], ['hourglass-split', count('Pending'), 'Waiting to confirm'], ['person-check', count('CheckedIn'), 'Checked in now'], ['check-circle', count('Completed'), 'Completed today']]
          .map(([i, v, l]) => `<div class="card stat"><div class="icon-box"><i class="bi bi-${i}"></i></div><div><b>${v}</b><span>${l}</span></div></div>`).join('')}</div>
        <div class="row between"><h4>Booking list</h4><a class="btn btn-primary" href="#new"><i class="bi bi-plus-lg"></i>New Booking</a></div>
        <div id="bookList"></div>`;
      await bookingsView($('#bookList'), { role: 'reception', defaultDate: todayISO() });
    }
  },
  new: {
    title: 'New Booking', subtitle: 'Book for a walk-in customer or a registered patient',
    async render(el, params) {
      el.innerHTML = '<div class="card" id="bw" style="max-width:900px"></div>';
      await bookingWidget($('#bw'), { doctorId: params.get('doctor'), mode: 'staff', onBooked: () => setTimeout(() => { location.hash = '#bookings'; }, 50) });
    }
  },
  patients: { title: 'Patients', subtitle: 'Registered patients and their records', render: el => patientsView(el, { role: 'reception' }) },
  doctors: { title: 'Doctors', subtitle: 'Doctors, working days and fees', render: doctorsDirectory },
  notifications: { title: 'Notifications', subtitle: 'New bookings and cancellations', render: notificationsView },
  settings: { title: 'Settings', subtitle: 'Profile and password', render: el => settingsView(el) }
});
