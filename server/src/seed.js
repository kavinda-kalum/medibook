// Run with: npm run seed  — creates the admin account and loads demo data.
require('dotenv').config();
const mongoose = require('mongoose');
const { ensureAdmin, loadDemo } = require('./demo');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await ensureAdmin();
  const r = await loadDemo();
  console.log(r.message);
  if (r.created) {
    console.log('\nDemo logins:');
    console.log('  Admin      ', process.env.ADMIN_EMAIL || 'admin@medibook.lk', '/', process.env.ADMIN_PASSWORD ? '(your ADMIN_PASSWORD)' : 'admin123');
    console.log('  Reception   reception@medibook.lk / reception123');
    console.log('  Doctor      nimal@medibook.lk / doctor123');
    console.log('  Patient     kamal@example.com / patient123');
  }
  await mongoose.disconnect();
})().catch(e => { console.error(e); process.exit(1); });
