const mongoose = require('mongoose');

// A notification goes either to one user (user) or to everyone with a role (role, e.g. "reception").
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    role: { type: String, default: null },
    type: { type: String, enum: ['info', 'success', 'warning', 'danger'], default: 'info' },
    text: { type: String, required: true },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ role: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
