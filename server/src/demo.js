// Demo data that the admin can load or delete from the Admin panel (every record is marked isDemo: true).
const User = require('./models/User');
const Doctor = require('./models/Doctor');
const Appointment = require('./models/Appointment');
const Prescription = require('./models/Prescription');
const Notification = require('./models/Notification');
const { now, addDays, dayOfWeek, uniqueRef } = require('./utils/helpers');

const DEMO_DOCTORS = [
  { key: 'nimal', name: 'Dr. Nimal Perera', specialty: 'Cardiology', qualifications: 'MBBS, MD (Col)', experience: 15, fee: 3500, days: [1, 3, 5], startTime: '09:00', endTime: '12:00', about: 'Senior consultant cardiologist with 15 years of experience in heart disease prevention, ECG and echocardiography.' },
  { key: 'shalini', name: 'Dr. Shalini Fernando', specialty: 'Paediatrics', qualifications: 'MBBS, DCH, MD (Paed)', experience: 8, fee: 2500, days: [1, 2, 3, 4, 5], startTime: '14:00', endTime: '17:00', about: 'Caring paediatrician for newborns, children and teenagers, with a special interest in childhood asthma.' },
  { key: 'ruwan', name: 'Dr. Ruwan Jayasinghe', specialty: 'Orthopaedics', qualifications: 'MBBS, MS (Ortho)', experience: 10, fee: 3000, days: [2, 4, 6], startTime: '09:00', endTime: '12:00', about: 'Orthopaedic surgeon treating sports injuries, joint pain and fractures.' },
  { key: 'amaya', name: 'Dr. Amaya Wickramasinghe', specialty: 'Dermatology', qualifications: 'MBBS, MD (Derm)', experience: 12, fee: 2800, days: [1, 4], startTime: '16:00', endTime: '19:00', about: 'Consultant dermatologist for skin, hair and nail conditions.' },
  { key: 'kasun', name: 'Dr. Kasun Bandara', specialty: 'General Medicine', qualifications: 'MBBS', experience: 5, fee: 1500, days: [1, 2, 3, 4, 5, 6], startTime: '08:00', endTime: '12:00', about: 'General physician for everyday illnesses, check-ups and family health.' },
  { key: 'dilani', name: 'Dr. Dilani Gunasekara', specialty: 'ENT', qualifications: 'MBBS, MS (ENT)', experience: 9, fee: 2700, days: [3, 5, 6], startTime: '10:00', endTime: '13:00', about: 'ENT specialist for ear, nose and throat problems in adults and children.' }
];

const DEMO_PATIENTS = [
  { key: 'kamal', name: 'Kamal Silva', email: 'kamal@example.com', phone: '0771234567', dob: '1981-03-14', gender: 'Male', bloodGroup: 'O+', allergies: 'Penicillin', history: 'Hypertension (since 2020)', emergencyContact: 'Nimali Silva (Wife) · 0777654321' },
  { key: 'ayesha', name: 'Ayesha Nazeer', email: 'ayesha@example.com', phone: '0719876543', dob: '1997-07-02', gender: 'Female', bloodGroup: 'B+' }
];

async function demoExists() {
  return (await Doctor.countDocuments({ isDemo: true })) + (await User.countDocuments({ isDemo: true })) > 0;
}

function nextWorkday(from, days) {
  let d = from;
  for (let i = 0; i < 14; i++) { if (days.includes(dayOfWeek(d))) return d; d = addDays(d, 1); }
  return from;
}

async function loadDemo() {
  if (await demoExists()) return { created: false, message: 'Demo data is already loaded.' };
  const t = now().date;
  const isDemo = true;

  const doctors = {};
  for (const d of DEMO_DOCTORS) {
    const user = await User.create({ name: d.name, email: `${d.key}@medibook.lk`, password: 'doctor123', role: 'doctor', isDemo });
    doctors[d.key] = await Doctor.create({ ...d, user: user._id, photo: `assets/img/dr-${d.key}.jpg`, isDemo });
  }
  await User.create({ name: 'Front Desk', email: 'reception@medibook.lk', password: 'reception123', role: 'reception', phone: '0812223344', isDemo });
  const patients = {};
  for (const p of DEMO_PATIENTS) patients[p.key] = await User.create({ ...p, password: 'patient123', role: 'patient', isDemo });

  const mk = async (doc, data) => Appointment.create({ ref: await uniqueRef(), doctor: doc._id, isDemo, ...data });
  const nimalNext = nextWorkday(addDays(t, 1), doctors.nimal.days);
  const a1 = await mk(doctors.nimal, { patient: patients.kamal._id, date: nimalNext, time: '09:30', reason: 'Chest pain follow-up', status: 'Confirmed', bookedBy: 'patient' });
  await mk(doctors.amaya, { patient: patients.ayesha._id, date: nextWorkday(addDays(t, 1), doctors.amaya.days), time: '16:30', reason: 'Skin rash', status: 'Pending', bookedBy: 'patient' });
  await mk(doctors.ruwan, { guest: { name: 'Sunil Jayawardena', phone: '0771112233', email: 'sunil@example.com', age: 58, gender: 'Male' }, date: nextWorkday(addDays(t, 1), doctors.ruwan.days), time: '10:00', reason: 'Knee pain', status: 'Pending', bookedBy: 'guest' });
  await mk(doctors.nimal, { guest: { name: 'Mohamed Rizwan', phone: '0775551212', age: 52, gender: 'Male' }, date: nimalNext, time: '10:30', reason: 'BP check', status: 'Pending', bookedBy: 'guest' });
  await mk(doctors.shalini, { guest: { name: 'Sanduni Peris', phone: '0762345678', age: 8, gender: 'Female' }, date: nextWorkday(addDays(t, 2), doctors.shalini.days), time: '15:00', reason: 'Routine check-up', status: 'Confirmed', bookedBy: 'reception' });
  const past1 = await mk(doctors.kasun, { patient: patients.kamal._id, date: addDays(t, -7), time: '08:30', reason: 'Fever and cough', status: 'Completed', bookedBy: 'patient' });
  const past2 = await mk(doctors.nimal, { patient: patients.kamal._id, date: addDays(t, -26), time: '10:00', reason: 'Blood pressure review', status: 'Completed', bookedBy: 'patient' });
  await mk(doctors.dilani, { patient: patients.ayesha._id, date: addDays(t, -12), time: '11:00', reason: 'Ear pain', status: 'Cancelled', bookedBy: 'patient' });

  await Prescription.create({ appointment: past1._id, patient: patients.kamal._id, doctor: doctors.kasun._id, diagnosis: 'Viral fever', isDemo,
    items: [{ medicine: 'Paracetamol 500mg', dosage: '1 tablet × 3 daily', duration: '5 days' }, { medicine: 'Cough syrup', dosage: '10 ml × 3 daily', duration: '5 days' }],
    notes: 'Drink plenty of water and get enough rest.' });
  await Prescription.create({ appointment: past2._id, patient: patients.kamal._id, doctor: doctors.nimal._id, diagnosis: 'Hypertension – controlled', isDemo,
    items: [{ medicine: 'Amlodipine 5mg', dosage: '1 tablet daily', duration: '30 days' }, { medicine: 'Aspirin 75mg', dosage: '1 after dinner', duration: '30 days' }],
    notes: 'Reduce salt intake. Review in 4 weeks.' });

  await Notification.create([
    { user: patients.kamal._id, type: 'success', text: `${doctors.nimal.name} confirmed your appointment. Booking ID: ${a1.ref}.`, isDemo },
    { user: patients.kamal._id, type: 'info', text: `${doctors.kasun.name} added a new prescription for you.`, isDemo },
    { role: 'reception', type: 'info', text: 'Demo data loaded: 3 guest bookings are waiting at the front desk.', isDemo },
    { role: 'admin', type: 'info', text: 'Demo data loaded. Delete it from the Dashboard when you are ready to use real data.', isDemo }
  ]);
  return { created: true, message: 'Demo data loaded.' };
}

async function deleteDemo() {
  const demoDoctors = await Doctor.find({ isDemo: true }).select('_id');
  const demoUsers = await User.find({ isDemo: true }).select('_id');
  const dIds = demoDoctors.map(d => d._id), uIds = demoUsers.map(u => u._id);
  const apptFilter = { $or: [{ isDemo: true }, { doctor: { $in: dIds } }, { patient: { $in: uIds } }] };
  const apptIds = (await Appointment.find(apptFilter).select('_id')).map(a => a._id);
  const result = {
    prescriptions: (await Prescription.deleteMany({ $or: [{ isDemo: true }, { appointment: { $in: apptIds } }, { doctor: { $in: dIds } }] })).deletedCount,
    appointments: (await Appointment.deleteMany({ _id: { $in: apptIds } })).deletedCount,
    notifications: (await Notification.deleteMany({ $or: [{ isDemo: true }, { user: { $in: uIds } }] })).deletedCount,
    doctors: (await Doctor.deleteMany({ _id: { $in: dIds } })).deletedCount,
    users: (await User.deleteMany({ _id: { $in: uIds } })).deletedCount
  };
  return result;
}

/** Creates the first admin account from .env if there is no admin yet. */
async function ensureAdmin() {
  if (await User.exists({ role: 'admin' })) return;
  const email = process.env.ADMIN_EMAIL || 'admin@medibook.lk';
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  await User.create({ name: 'Hospital Admin', email, password, role: 'admin' });
  console.log(`✔ Admin account created: ${email} — change the password after the first login.`);
}

module.exports = { loadDemo, deleteDemo, demoExists, ensureAdmin };
