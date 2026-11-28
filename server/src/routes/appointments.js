const router = require('express').Router();
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const User = require('../models/User');
const { protect, optionalAuth, allow } = require('../middleware/auth');
const { HttpError, now, dayOfWeek, isISODate, makeSlots, samePhone, uniqueRef, notify, escapeRegex, fmtDate, fmtTime } = require('../utils/helpers');

const PATIENT_FIELDS = 'name email phone dob gender bloodGroup allergies history emergencyContact';
const populateAll = q => q.populate('patient', PATIENT_FIELDS).populate('doctor', 'name specialty fee user');
const customerName = a => a.patient?.name || a.guest?.name || 'Patient';
const ACTIVE = ['Pending', 'Confirmed', 'CheckedIn'];

function cleanGuest(g = {}) {
  const guest = {
    name: String(g.name || '').trim().slice(0, 100),
    phone: String(g.phone || '').trim().slice(0, 20),
    email: String(g.email || '').trim().toLowerCase().slice(0, 120),
    age: g.age ? Math.max(0, Math.min(120, Number(g.age) || 0)) : null,
    gender: ['Male', 'Female', 'Other'].includes(g.gender) ? g.gender : ''
  };
  if (guest.name.length < 2) throw new HttpError(400, 'Please enter the patient name.');
  if (!/^[0-9+\-\s]{7,20}$/.test(guest.phone)) throw new HttpError(400, 'Please enter a valid phone number.');
  if (guest.email && !/^\S+@\S+\.\S+$/.test(guest.email)) throw new HttpError(400, 'Please enter a valid email address.');
  return guest;
}

async function doctorProfileOf(user) {
  const d = await Doctor.findOne({ user: user._id });
  if (!d) throw new HttpError(403, 'No doctor profile is linked to this account.');
  return d;
}

async function canSee(user, appt) {
  if (['admin', 'reception'].includes(user.role)) return true;
  if (user.role === 'patient') return String(appt.patient?._id || appt.patient) === String(user._id);
  if (user.role === 'doctor') { const d = await Doctor.findOne({ user: user._id }); return d && String(d._id) === String(appt.doctor?._id || appt.doctor); }
  return false;
}

// ---------- Create a booking (patient, guest, reception or admin) ----------
router.post('/', optionalAuth, async (req, res) => {
  const { doctorId, date, time, reason = '', patientId, guest } = req.body;
  const doctor = await Doctor.findById(doctorId).catch(() => null);
  if (!doctor || !doctor.active) throw new HttpError(404, 'Doctor not found.');
  if (!isISODate(date)) throw new HttpError(400, 'Please choose a valid date.');
  const today = now();
  if (date < today.date || (date === today.date && time <= today.time)) throw new HttpError(400, 'Please choose a time in the future.');
  if (!doctor.days.includes(dayOfWeek(date))) throw new HttpError(400, `${doctor.name} is not available on this day.`);
  if (!makeSlots(doctor.startTime, doctor.endTime, doctor.slotMinutes).includes(time)) throw new HttpError(400, 'Please choose one of the available time slots.');
  if (await Appointment.exists({ doctor: doctor._id, date, time, status: { $ne: 'Cancelled' } })) throw new HttpError(409, 'Sorry, this time slot was just booked. Please pick another one.');

  const data = { doctor: doctor._id, date, time, reason: String(reason).trim().slice(0, 500) };
  const role = req.user?.role;
  if (role === 'patient') {
    data.patient = req.user._id; data.bookedBy = 'patient';
  } else if (role === 'reception' || role === 'admin') {
    if (patientId) {
      const p = await User.findOne({ _id: patientId, role: 'patient' }).catch(() => null);
      if (!p) throw new HttpError(404, 'Patient not found.');
      data.patient = p._id;
    } else data.guest = cleanGuest(guest);
    data.bookedBy = role;
    data.status = 'Confirmed'; // bookings made at the front desk are confirmed straight away
  } else if (!req.user) {
    data.guest = cleanGuest(guest); data.bookedBy = 'guest';
  } else throw new HttpError(403, 'Doctors cannot book appointments from this account.');

  data.ref = await uniqueRef();
  const created = await Appointment.create(data);
  const appt = await populateAll(Appointment.findById(created._id));
  const when = `${fmtDate(date)} at ${fmtTime(time)}`;
  const who = customerName(appt);
  if (doctor.user) await notify({ user: doctor.user, text: `New booking: ${who} on ${when}.` });
  await notify({ role: 'reception', type: 'info', text: `New ${data.bookedBy === 'guest' ? 'guest ' : ''}booking ${appt.ref}: ${who} with ${doctor.name} on ${when}.` });
  if (appt.patient) await notify({ user: appt.patient._id || appt.patient, type: data.status === 'Confirmed' ? 'success' : 'info', text: `Your appointment with ${doctor.name} on ${when} is ${data.status === 'Confirmed' ? 'confirmed' : 'waiting for confirmation'}. Booking ID: ${appt.ref}.` });
  res.status(201).json(appt);
});

// ---------- Guest look-up & cancel (booking ID + phone) ----------
async function findByRefAndPhone(ref, phone) {
  const appt = await populateAll(Appointment.findOne({ ref: String(ref || '').trim().toUpperCase() }));
  if (!appt || !samePhone(phone, appt.guest?.phone || appt.patient?.phone)) throw new HttpError(404, 'No booking found with this booking ID and phone number.');
  return appt;
}
const guestView = a => ({ _id: a._id, ref: a.ref, date: a.date, time: a.time, status: a.status, reason: a.reason, doctor: { name: a.doctor?.name, specialty: a.doctor?.specialty, fee: a.doctor?.fee }, patientName: customerName(a) });

router.get('/lookup', async (req, res) => {
  res.json(guestView(await findByRefAndPhone(req.query.ref, req.query.phone)));
});

router.post('/lookup/cancel', async (req, res) => {
  const appt = await findByRefAndPhone(req.body.ref, req.body.phone);
  if (!['Pending', 'Confirmed'].includes(appt.status)) throw new HttpError(400, 'This booking can no longer be cancelled online.');
  appt.status = 'Cancelled'; await appt.save();
  const when = `${fmtDate(appt.date)} at ${fmtTime(appt.time)}`;
  await notify({ role: 'reception', type: 'warning', text: `${customerName(appt)} cancelled booking ${appt.ref} (${when}).` });
  if (appt.doctor?.user) await notify({ user: appt.doctor.user, type: 'warning', text: `${customerName(appt)} cancelled the appointment on ${when}.` });
  res.json(guestView(appt));
});

// ---------- Patient: my bookings ----------
router.get('/mine', protect, allow('patient'), async (req, res) => {
  res.json(await populateAll(Appointment.find({ patient: req.user._id }).sort({ date: -1, time: -1 })));
});

// ---------- Staff list (doctor: own; reception/admin: all) ----------
router.get('/', protect, allow('doctor', 'reception', 'admin'), async (req, res) => {
  const { date, from, to, status, doctor, q } = req.query;
  const filter = {};
  if (req.user.role === 'doctor') filter.doctor = (await doctorProfileOf(req.user))._id;
  else if (doctor) filter.doctor = doctor;
  if (date) filter.date = date;
  else if (from || to) filter.date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  if (status) filter.status = { $in: String(status).split(',') };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const users = await User.find({ role: 'patient', $or: [{ name: rx }, { phone: rx }, { email: rx }] }).select('_id');
    filter.$or = [{ ref: rx }, { 'guest.name': rx }, { 'guest.phone': rx }, { patient: { $in: users.map(u => u._id) } }];
  }
  const sort = req.query.sort === 'desc' ? { date: -1, time: -1 } : { date: 1, time: 1 };
  res.json(await populateAll(Appointment.find(filter).sort(sort).limit(500)));
});

router.get('/:id', protect, async (req, res) => {
  const appt = await populateAll(Appointment.findById(req.params.id)).catch(() => null);
  if (!appt || !(await canSee(req.user, appt))) throw new HttpError(404, 'Appointment not found.');
  res.json(appt);
});

// ---------- Change status ----------
router.patch('/:id/status', protect, async (req, res) => {
  const { status, note } = req.body;
  if (!Appointment.STATUSES.includes(status)) throw new HttpError(400, 'Unknown status.');
  const appt = await populateAll(Appointment.findById(req.params.id)).catch(() => null);
  if (!appt || !(await canSee(req.user, appt))) throw new HttpError(404, 'Appointment not found.');
  if (req.user.role === 'patient' && !(status === 'Cancelled' && ['Pending', 'Confirmed'].includes(appt.status))) {
    throw new HttpError(400, 'You can only cancel pending or confirmed appointments.');
  }
  appt.status = status;
  if (note !== undefined && req.user.role !== 'patient') appt.staffNote = String(note).slice(0, 500);
  await appt.save();

  const when = `${fmtDate(appt.date)} at ${fmtTime(appt.time)}`;
  const doctorName = appt.doctor?.name || 'your doctor';
  const msgs = {
    Confirmed: ['success', `Your appointment with ${doctorName} on ${when} is confirmed.`],
    Cancelled: ['danger', `Your appointment with ${doctorName} on ${when} was cancelled.`],
    CheckedIn: ['info', `You are checked in for your appointment with ${doctorName}.`],
    Completed: ['success', `Your visit with ${doctorName} on ${when} is completed.`]
  };
  if (appt.patient && req.user.role !== 'patient' && msgs[status]) await notify({ user: appt.patient._id, type: msgs[status][0], text: msgs[status][1] });
  if (status === 'Cancelled' && req.user.role !== 'doctor' && appt.doctor?.user) await notify({ user: appt.doctor.user, type: 'warning', text: `Appointment with ${customerName(appt)} on ${when} was cancelled.` });
  if (status === 'Cancelled' && req.user.role === 'patient') await notify({ role: 'reception', type: 'warning', text: `${customerName(appt)} cancelled booking ${appt.ref} (${when}).` });
  if (status === 'CheckedIn' && appt.doctor?.user) await notify({ user: appt.doctor.user, text: `${customerName(appt)} has arrived (checked in) for ${fmtTime(appt.time)}.` });
  res.json(appt);
});

module.exports = router;
module.exports.ACTIVE = ACTIVE;
