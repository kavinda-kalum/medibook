const Notification = require('../models/Notification');
const Appointment = require('../models/Appointment');

const TZ = process.env.APP_TIMEZONE || 'Asia/Colombo';

/** Throw this inside a route to send a clean error response. */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Current date (YYYY-MM-DD) and time (HH:MM) in the hospital's time zone. */
function now() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date());
  const get = type => parts.find(p => p.type === type).value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

function addDays(isoDate, n) {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const dayOfWeek = isoDate => new Date(isoDate + 'T00:00:00Z').getUTCDay();
const isISODate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T00:00:00Z'));
const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');

/** "09:00", "12:00", 30 -> ["09:00", "09:30", ... "11:30"] */
function makeSlots(start, end, step = 30) {
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const out = [];
  for (let t = toMin(start); t + step <= toMin(end); t += step) {
    out.push(String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'));
  }
  return out;
}

const digits = s => String(s || '').replace(/\D/g, '');
/** Compares phone numbers ignoring spaces, dashes and a leading +94 / 0. */
function samePhone(a, b) {
  const norm = s => digits(s).replace(/^94/, '').replace(/^0/, '');
  return norm(a).length >= 7 && norm(a) === norm(b);
}

async function uniqueRef() {
  for (let i = 0; i < 10; i++) {
    const ref = 'APT-' + Math.floor(10000 + Math.random() * 90000);
    if (!(await Appointment.exists({ ref }))) return ref;
  }
  return 'APT-' + Date.now().toString().slice(-8);
}

/** Send an in-app notification to a user (userId) or to everyone with a role. */
async function notify({ user = null, role = null, text, type = 'info', isDemo = false }) {
  if (!user && !role) return;
  await Notification.create({ user, role, text, type, isDemo });
}

const escapeRegex = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const fmtDate = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fmtTime = t => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

module.exports = { HttpError, now, addDays, dayOfWeek, isISODate, isTime, makeSlots, samePhone, uniqueRef, notify, escapeRegex, fmtDate, fmtTime, TZ };
