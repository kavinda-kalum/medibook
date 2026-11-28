const router = require('express').Router();
const crypto = require('crypto');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const { protect, allow } = require('../middleware/auth');
const { HttpError, escapeRegex, notify } = require('../utils/helpers');

const PROFILE = ['name', 'phone', 'dob', 'gender', 'bloodGroup', 'allergies', 'history', 'emergencyContact'];
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, typeof o[k] === 'string' ? o[k].trim() : o[k]]));

// ---------- Patients ----------
router.get('/patients', protect, allow('doctor', 'reception', 'admin'), async (req, res) => {
  const filter = { role: 'patient' };
  let apptFilter = {};
  if (req.user.role === 'doctor') {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) throw new HttpError(403, 'No doctor profile is linked to this account.');
    apptFilter = { doctor: doctor._id };
    filter._id = { $in: await Appointment.distinct('patient', { doctor: doctor._id, patient: { $ne: null } }) };
  }
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const patients = await User.find(filter).sort({ createdAt: -1 }).limit(500);
  const appts = await Appointment.find({ ...apptFilter, patient: { $in: patients.map(p => p._id) }, status: { $ne: 'Cancelled' } }).select('patient date');
  const stats = {};
  for (const a of appts) {
    const s = (stats[a.patient] ||= { visits: 0, lastVisit: '' });
    s.visits++; if (a.date > s.lastVisit) s.lastVisit = a.date;
  }
  res.json(patients.map(p => ({ ...p.toSafeJSON(), ...(stats[p._id] || { visits: 0, lastVisit: '' }) })));
});

// Reception / admin register a walk-in patient account
router.post('/patients', protect, allow('reception', 'admin'), async (req, res) => {
  const { email } = req.body;
  if (!req.body.name || !email) throw new HttpError(400, 'Name and email are required.');
  if (await User.exists({ email: String(email).toLowerCase().trim() })) throw new HttpError(409, 'An account with this email already exists.');
  const password = req.body.password || crypto.randomBytes(4).toString('hex');
  const user = await User.create({ ...pick(req.body, PROFILE), email, password, role: 'patient' });
  res.status(201).json({ user: user.toSafeJSON(), tempPassword: req.body.password ? undefined : password });
});

router.get('/patients/:id', protect, allow('doctor', 'reception', 'admin'), async (req, res) => {
  const patient = await User.findOne({ _id: req.params.id, role: 'patient' }).catch(() => null);
  if (!patient) throw new HttpError(404, 'Patient not found.');
  const [appointments, prescriptions] = await Promise.all([
    Appointment.find({ patient: patient._id }).populate('doctor', 'name specialty').sort({ date: -1, time: -1 }),
    Prescription.find({ patient: patient._id }).populate('doctor', 'name specialty').sort({ createdAt: -1 })
  ]);
  res.json({ patient: patient.toSafeJSON(), appointments, prescriptions });
});

router.put('/patients/:id', protect, allow('reception', 'admin'), async (req, res) => {
  const patient = await User.findOne({ _id: req.params.id, role: 'patient' }).catch(() => null);
  if (!patient) throw new HttpError(404, 'Patient not found.');
  Object.assign(patient, pick(req.body, PROFILE));
  await patient.save();
  res.json(patient.toSafeJSON());
});

// ---------- Staff (admin only) ----------
router.get('/staff', protect, allow('admin'), async (req, res) => {
  res.json((await User.find({ role: { $in: ['reception', 'admin', 'doctor'] } }).sort({ role: 1, name: 1 })).map(u => u.toSafeJSON()));
});

router.post('/staff', protect, allow('admin'), async (req, res) => {
  const { name, email, password, role, phone } = req.body;
  if (!['reception', 'admin'].includes(role)) throw new HttpError(400, 'Role must be reception or admin. Add doctors from the Doctors page.');
  if (!name || !email || !password || String(password).length < 6) throw new HttpError(400, 'Name, email and a password (min 6 characters) are required.');
  if (await User.exists({ email: String(email).toLowerCase().trim() })) throw new HttpError(409, 'An account with this email already exists.');
  const user = await User.create({ name, email, password, role, phone });
  await notify({ user: user._id, type: 'success', text: `Welcome to MediBook, ${user.name}! Your ${role} account is ready.` });
  res.status(201).json(user.toSafeJSON());
});

// Delete any user account (patients, reception, admins). Doctors are removed from the Doctors page.
router.delete('/:id', protect, allow('admin'), async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new HttpError(400, "You can't delete your own account.");
  const user = await User.findById(req.params.id).catch(() => null);
  if (!user) throw new HttpError(404, 'User not found.');
  if (user.role === 'doctor') throw new HttpError(400, 'Remove doctors from the Doctors page.');
  if (user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) <= 1) throw new HttpError(400, 'You need at least one admin account.');
  if (user.role === 'patient') {
    // keep the hospital's booking history: turn the patient's bookings into guest bookings
    const appts = await Appointment.find({ patient: user._id });
    for (const a of appts) { a.guest = { name: user.name, phone: user.phone, email: user.email }; a.patient = null; await a.save(); }
    await Prescription.updateMany({ patient: user._id }, { $set: { patient: null, patientName: user.name } });
  }
  await user.deleteOne();
  res.json({ message: 'Account deleted.' });
});

module.exports = router;
