const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const { protect, signToken } = require('../middleware/auth');
const { HttpError, notify } = require('../utils/helpers');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, message: { message: 'Too many attempts. Try again in 15 minutes.' } });

const PROFILE_FIELDS = ['name', 'phone', 'dob', 'gender', 'bloodGroup', 'allergies', 'history', 'emergencyContact'];
const pick = (obj, keys) => Object.fromEntries(keys.filter(k => obj[k] !== undefined).map(k => [k, typeof obj[k] === 'string' ? obj[k].trim() : obj[k]]));

// Patients create their own account
router.post('/register', loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (!req.body.name || !email || !password) throw new HttpError(400, 'Name, email and password are required.');
  if (String(password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters.');
  if (await User.exists({ email: String(email).toLowerCase().trim() })) throw new HttpError(409, 'An account with this email already exists.');
  const user = await User.create({ ...pick(req.body, PROFILE_FIELDS), email, password, role: 'patient' });
  await notify({ role: 'admin', text: `New patient registered: ${user.name}.` });
  res.status(201).json({ token: signToken(user), user: user.toSafeJSON() });
});

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new HttpError(400, 'Email and password are required.');
  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  if (!user || !(await user.checkPassword(password))) throw new HttpError(401, 'Incorrect email or password.');
  res.json({ token: signToken(user), user: user.toSafeJSON() });
});

router.get('/me', protect, (req, res) => res.json({ user: req.user.toSafeJSON() }));

router.put('/me', protect, async (req, res) => {
  Object.assign(req.user, pick(req.body, PROFILE_FIELDS));
  await req.user.save();
  res.json({ user: req.user.toSafeJSON() });
});

router.put('/password', protect, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || String(newPassword).length < 6) throw new HttpError(400, 'New password must be at least 6 characters.');
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.checkPassword(currentPassword || ''))) throw new HttpError(401, 'Current password is incorrect.');
  user.password = newPassword;
  await user.save();
  res.json({ message: 'Password changed.' });
});

module.exports = router;
