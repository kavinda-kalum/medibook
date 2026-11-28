const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function readUser(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    return await User.findById(payload.id);
  } catch {
    return null;
  }
}

// Attaches req.user if a valid token is sent, but never blocks (used for guest-friendly routes).
exports.optionalAuth = async (req, res, next) => {
  req.user = await readUser(req);
  next();
};

// Requires a valid token.
exports.protect = async (req, res, next) => {
  const user = await readUser(req);
  if (!user) return res.status(401).json({ message: 'Please log in to continue.' });
  req.user = user;
  next();
};

// Restricts a route to some roles, e.g. allow('admin', 'reception').
exports.allow = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to do this.' });
  }
  next();
};

exports.signToken = user =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '7d' });
