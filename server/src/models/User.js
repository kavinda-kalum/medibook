const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['patient', 'doctor', 'reception', 'admin'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ROLES, default: 'patient' },
    phone: { type: String, trim: true, default: '' },
    dob: { type: String, default: '' }, // YYYY-MM-DD
    gender: { type: String, enum: ['', 'Male', 'Female', 'Other'], default: '' },
    bloodGroup: { type: String, default: '' },
    allergies: { type: String, default: '' },
    history: { type: String, default: '' },
    emergencyContact: { type: String, default: '' },
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.checkPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.methods.toSafeJSON = function () {
  const o = this.toObject();
  delete o.password;
  delete o.__v;
  return o;
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
