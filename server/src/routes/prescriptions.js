const router = require('express').Router();
const Prescription = require('../models/Prescription');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const { protect, allow } = require('../middleware/auth');
const { HttpError, notify, isISODate } = require('../utils/helpers');

const populate = q => q.populate('doctor', 'name specialty').populate('patient', 'name phone');

router.post('/', protect, allow('doctor'), async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) throw new HttpError(403, 'No doctor profile is linked to this account.');
  const appt = await Appointment.findById(req.body.appointmentId).catch(() => null);
  if (!appt || String(appt.doctor) !== String(doctor._id)) throw new HttpError(404, 'Appointment not found.');
  if (appt.status === 'Cancelled') throw new HttpError(400, 'This appointment was cancelled.');
  const items = (Array.isArray(req.body.items) ? req.body.items : [])
    .map(i => ({ medicine: String(i.medicine || '').trim(), dosage: String(i.dosage || '').trim(), duration: String(i.duration || '').trim() }))
    .filter(i => i.medicine);
  const diagnosis = String(req.body.diagnosis || '').trim();
  const notes = String(req.body.notes || '').trim();
  if (!items.length && !notes && !diagnosis) throw new HttpError(400, 'Add at least one medicine, a diagnosis or a note.');
  const followUp = isISODate(req.body.followUp) ? req.body.followUp : '';

  const rx = await Prescription.create({
    appointment: appt._id, patient: appt.patient, patientName: appt.guest?.name || '', doctor: doctor._id, diagnosis, items, notes, followUp, isDemo: appt.isDemo
  });
  appt.status = 'Completed';
  await appt.save();
  if (appt.patient) await notify({ user: appt.patient, type: 'success', text: `${doctor.name} added a new prescription for you.` });
  res.status(201).json(await populate(Prescription.findById(rx._id)));
});

router.get('/mine', protect, allow('patient'), async (req, res) => {
  res.json(await populate(Prescription.find({ patient: req.user._id }).sort({ createdAt: -1 })));
});

router.get('/', protect, allow('doctor', 'admin'), async (req, res) => {
  const filter = {};
  if (req.user.role === 'doctor') {
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) throw new HttpError(403, 'No doctor profile is linked to this account.');
    filter.doctor = doctor._id;
  }
  res.json(await populate(Prescription.find(filter).sort({ createdAt: -1 }).limit(300)));
});

router.get('/appointment/:id', protect, allow('doctor', 'reception', 'admin', 'patient'), async (req, res) => {
  const rx = await populate(Prescription.findOne({ appointment: req.params.id })).catch(() => null);
  if (!rx) throw new HttpError(404, 'No prescription for this appointment yet.');
  if (req.user.role === 'patient' && String(rx.patient?._id) !== String(req.user._id)) throw new HttpError(404, 'Not found.');
  res.json(rx);
});

module.exports = router;
