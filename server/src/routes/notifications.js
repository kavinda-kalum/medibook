const router = require('express').Router();
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');

const mine = user => ({ $or: [{ user: user._id }, { role: user.role }] });

router.get('/', protect, async (req, res) => {
  const list = await Notification.find(mine(req.user)).sort({ createdAt: -1 }).limit(40);
  res.json(list.map(n => ({ _id: n._id, text: n.text, type: n.type, createdAt: n.createdAt, read: n.readBy.some(id => String(id) === String(req.user._id)) })));
});

router.post('/read-all', protect, async (req, res) => {
  await Notification.updateMany(mine(req.user), { $addToSet: { readBy: req.user._id } });
  res.json({ message: 'All marked as read.' });
});

module.exports = router;
