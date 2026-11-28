const router = require('express').Router();
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const { protect, allow } = require('../middleware/auth');
const { now, addDays, dayOfWeek } = require('../utils/helpers');
const { loadDemo, deleteDemo, demoExists } = require('../demo');

router.use(protect, allow('admin'));

router.get('/stats', async (req, res) => {
  const today = now().date;
  const monday = addDays(today, -((dayOfWeek(today) + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const [doctors, patients, todayCount, pending, byStatus, weekAppts, recent] = await Promise.all([
    Doctor.countDocuments({ active: true }),
    User.countDocuments({ role: 'patient' }),
    Appointment.countDocuments({ date: today, status: { $ne: 'Cancelled' } }),
    Appointment.countDocuments({ status: 'Pending' }),
    Appointment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Appointment.find({ date: { $gte: week[0], $lte: week[6] }, status: { $ne: 'Cancelled' } }).select('date'),
    Appointment.find().sort({ createdAt: -1 }).limit(6).populate('patient', 'name phone').populate('doctor', 'name specialty')
  ]);
  res.json({
    doctors, patients, today: todayCount, pending,
    byStatus: Object.fromEntries(byStatus.map(s => [s._id, s.count])),
    week: week.map(d => ({ date: d, count: weekAppts.filter(a => a.date === d).length })),
    recent,
    demoLoaded: await demoExists()
  });
});

router.post('/demo-data', async (req, res) => res.json(await loadDemo()));

router.delete('/demo-data', async (req, res) => {
  const deleted = await deleteDemo();
  res.json({ message: 'All demo data deleted. You can now add your real doctors and staff.', deleted });
});

module.exports = router;
