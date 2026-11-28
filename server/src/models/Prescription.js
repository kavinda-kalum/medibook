const mongoose = require('mongoose');

const prescriptionSchema = new mongoose.Schema(
  {
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    patientName: { type: String, default: '' }, // kept for guest patients
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    diagnosis: { type: String, default: '' },
    items: [
      {
        medicine: { type: String, required: true },
        dosage: { type: String, default: '' },
        duration: { type: String, default: '' }
      }
    ],
    notes: { type: String, default: '' },
    followUp: { type: String, default: '' }, // YYYY-MM-DD
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Prescription', prescriptionSchema);
