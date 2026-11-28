const router = require('express').Router();
const Doctor = require('../models/Doctor');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const { protect, optionalAuth, allow } = require('../middleware/auth');
const { HttpError, now, dayOfWeek, isISODate, isTime, makeSlots, escapeRegex } = require('../utils/helpers');

const MAX_PHOTO_CHARS = 1_500_000; // ~1.1 MB image
const FIELDS = ['name', 'specialty', 'qualifications', 'about', 'experience', 'fee', 'days', 'startTime', 'endTime', 'slotMinutes', 'active'];

/** Uploaded photos are stored as data URLs; the API serves them from /api/doctors/:id/photo instead of sending them in every list. */
function toPublic(doc) {
  const o = doc.toObject ? doc.toObject() : { ...doc };
  if (o.photo && o.photo.startsWith('data:')) o.photo = `/api/doctors/${o._id}/photo?v=${new Date(o.updatedAt).getTime()}`;
  delete o.__v;
  return o;
}

function validate(body, partial = false) {
  const data = {};
  for (const k of FIELDS) if (body[k] !== undefined) data[k] = typeof body[k] === 'string' ? body[k].trim() : body[k];
  if (!partial || data.name !== undefined) if (!data.name) throw new HttpError(400, 'Doctor name is required.');
  if (!partial || data.specialty !== undefined) if (!data.specialty) throw new HttpError(400, 'Specialty is required.');
  if (data.fee !== undefined) { data.fee = Number(data.fee); if (!(data.fee >= 0)) throw new HttpError(400, 'Fee must be a positive number.'); }
  if (data.experience !== undefined) data.experience = Number(data.experience) || 0;
  if (data.slotMinutes !== undefined) data.slotMinutes = Number(data.slotMinutes) || 30;
  if (data.days !== undefined) {
    data.days = [...new Set((Array.isArray(data.days) ? data.days : []).map(Number).filter(d => d >= 0 && d <= 6))].sort();
    if (!data.days.length) throw new HttpError(400, 'Choose at least one working day.');
  }
  for (const t of ['startTime', 'endTime']) if (data[t] !== undefined && !isTime(data[t])) throw new HttpError(400, 'Times must be in HH:MM format.');
  if (data.startTime && data.endTime && makeSlots(data.startTime, data.endTime, data.slotMinutes || 30).length === 0) throw new HttpError(400, 'End time must be after start time.');
  if (body.photo !== undefined) {
    if (body.photo === '' || body.photo === null) data.photo = '';
    else if (/^data:image\/(png|jpe?g|webp);base64,/.test(body.photo)) {
      if (body.photo.length > MAX_PHOTO_CHARS) throw new HttpError(400, 'Photo is too large. Please use an image under 1 MB.');
      data.photo = body.photo;
    } else if (/^(https?:\/\/|assets\/)/.test(body.photo)) data.photo = body.photo;
    else throw new HttpError(400, 'Photo must be a PNG, JPG or WebP image.');
  }
  return data;
}

// Create / update the doctor's login account when email (and password) are given.
async function syncAccount(doctor, { email, password }) {
  if (!email) return;
  email = String(email).toLowerCase().trim();
  let user = doctor.user ? await User.findById(doctor.user) : null;
  const taken = await User.findOne({ email, _id: { $ne: user?._id } });
  if (taken) throw new HttpError(409, 'That email is already used by another account.');
  if (!user) {
    if (!password || String(password).length < 6) throw new HttpError(400, 'Set a login password (min 6 characters) for the doctor.');
    user = await User.create({ name: doctor.name, email, password, role: 'doctor', isDemo: doctor.isDemo });
    doctor.user = user._id;
  } else {
    user.email = email;
    user.name = doctor.name;
    if (password) user.password = password;
    await user.save();
  }
}

// ---------- Public ----------
router.get('/', optionalAuth, async (req, res) => {
  const filter = {};
  const isAdmin = req.user?.role === 'admin';
  if (!(isAdmin && req.query.all)) filter.active = true;
  if (req.query.specialty) filter.specialty = req.query.specialty;
  if (req.query.q) filter.name = new RegExp(escapeRegex(req.query.q), 'i');
  const query = Doctor.find(filter).sort({ name: 1 });
  if (isAdmin) query.populate('user', 'email'); // login emails are only shown to admins
  const docs = await query;
  res.json(docs.map(toPublic));
});

router.get('/specialties', async (req, res) => {
  res.json((await Doctor.distinct('specialty', { active: true })).sort());
});

router.get('/:id', async (req, res) => {
  const doc = await Doctor.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Doctor not found.');
  res.json(toPublic(doc));
});

router.get('/:id/photo', async (req, res) => {
  const doc = await Doctor.findById(req.params.id).select('photo');
  const m = doc?.photo?.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (!m) return res.status(404).end();
  res.set('Content-Type', m[1]).set('Cache-Control', 'public, max-age=86400').send(Buffer.from(m[2], 'base64'));
});

// Time slots for a date, with taken/past flags
router.get('/:id/slots', async (req, res) => {
  const { date } = req.query;
  if (!isISODate(date)) throw new HttpError(400, 'Use a date like 2026-12-01.');
  const doc = await Doctor.findById(req.params.id);
  if (!doc || !doc.active) throw new HttpError(404, 'Doctor not found.');
  const today = now();
  if (date < today.date) return res.json({ available: false, reason: 'This date is in the past.', slots: [] });
  if (!doc.days.includes(dayOfWeek(date))) return res.json({ available: false, reason: 'The doctor is not available on this day.', slots: [] });
  const booked = await Appointment.find({ doctor: doc._id, date, status: { $ne: 'Cancelled' } }).select('time');
  const takenSet = new Set(booked.map(a => a.time));
  const slots = makeSlots(doc.startTime, doc.endTime, doc.slotMinutes).map(time => ({
    time, taken: takenSet.has(time), past: date === today.date && time <= today.time
  }));
  res.json({ available: true, slots });
});

// ---------- Admin ----------
router.post('/', protect, allow('admin'), async (req, res) => {
  const doctor = new Doctor(validate(req.body));
  await syncAccount(doctor, req.body);
  await doctor.save();
  await doctor.populate('user', 'email');
  res.status(201).json(toPublic(doctor));
});

router.put('/:id', protect, allow('admin'), async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new HttpError(404, 'Doctor not found.');
  Object.assign(doctor, validate(req.body, true));
  await syncAccount(doctor, req.body);
  await doctor.save();
  await doctor.populate('user', 'email');
  res.json(toPublic(doctor));
});

router.delete('/:id', protect, allow('admin'), async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new HttpError(404, 'Doctor not found.');
  const upcoming = await Appointment.countDocuments({ doctor: doctor._id, date: { $gte: now().date }, status: { $in: ['Pending', 'Confirmed', 'CheckedIn'] } });
  if (upcoming) throw new HttpError(409, `This doctor has ${upcoming} upcoming booking(s). Cancel them first, or mark the doctor as inactive instead.`);
  if (doctor.user) await User.deleteOne({ _id: doctor.user });
  await doctor.deleteOne();
  res.json({ message: 'Doctor deleted.' });
});

module.exports = router;
module.exports.toPublic = toPublic;
