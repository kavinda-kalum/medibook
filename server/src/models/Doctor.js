const mongoose = require('mongoose');

const doctorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // login account (optional)
    name: { type: String, required: true, trim: true, maxlength: 100 },
    specialty: { type: String, required: true, trim: true },
    qualifications: { type: String, default: '' },
    about: { type: String, default: '', maxlength: 1000 },
    experience: { type: Number, default: 0, min: 0 },
    fee: { type: Number, required: true, min: 0 },
    days: { type: [Number], default: [1, 2, 3, 4, 5] }, // 0 = Sunday ... 6 = Saturday
    startTime: { type: String, default: '09:00' }, // HH:MM
    endTime: { type: String, default: '12:00' },
    slotMinutes: { type: Number, default: 30, min: 10, max: 120 },
    photo: { type: String, default: '' }, // image URL or base64 data URL (uploaded by admin)
    active: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Doctor', doctorSchema);
