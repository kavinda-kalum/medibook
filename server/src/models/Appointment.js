const mongoose = require('mongoose');

const STATUSES = ['Pending', 'Confirmed', 'CheckedIn', 'Completed', 'Cancelled'];

const appointmentSchema = new mongoose.Schema(
  {
    ref: { type: String, unique: true, index: true }, // e.g. APT-48213 (shown to customers)
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null for guest bookings
    guest: {
      name: { type: String, default: '' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      age: { type: Number, default: null },
      gender: { type: String, default: '' }
    },
    date: { type: String, required: true }, // YYYY-MM-DD
    time: { type: String, required: true }, // HH:MM
    reason: { type: String, default: '', maxlength: 500 },
    status: { type: String, enum: STATUSES, default: 'Pending' },
    bookedBy: { type: String, enum: ['patient', 'guest', 'reception', 'admin'], default: 'patient' },
    staffNote: { type: String, default: '' },
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

appointmentSchema.index({ doctor: 1, date: 1, time: 1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
module.exports.STATUSES = STATUSES;
