require('dotenv').config();
require('dns').setServers(['8.8.8.8', '1.1.1.1']);   // ← add this line
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { ensureAdmin } = require('./demo');

if (!process.env.JWT_SECRET) {
  console.error('✖ JWT_SECRET is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy (needed for rate limiting)

// Allow the GitHub Pages site (and localhost while developing) to call the API
const origins = (process.env.CLIENT_ORIGIN || '*').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.includes('*') ? true : origins }));
app.use(express.json({ limit: '3mb' })); // doctor photos are uploaded as base64

app.get('/api/health', (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/doctors', require('./routes/doctors'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/prescriptions', require('./routes/prescriptions'));
app.use('/api/users', require('./routes/users'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));
app.get('/', (req, res) => res.send('MediBook API is running. Try /api/health'));

app.use((req, res) => res.status(404).json({ message: 'Not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.status && err.status < 500) return res.status(err.status).json({ message: err.message });
  if (err.name === 'ValidationError') return res.status(400).json({ message: Object.values(err.errors).map(e => e.message).join(' ') });
  if (err.name === 'CastError') return res.status(404).json({ message: 'Not found.' });
  if (err.code === 11000) return res.status(409).json({ message: 'This record already exists.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'The upload is too large.' });
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 5000;
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('✔ Connected to MongoDB');
    await ensureAdmin();
    app.listen(PORT, () => console.log(`✔ API running on http://localhost:${PORT}`));
  })
  .catch(err => {
    console.error('✖ Could not connect to MongoDB:', err.message);
    process.exit(1);
  });

module.exports = app;
