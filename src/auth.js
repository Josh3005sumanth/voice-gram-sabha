'use strict';
/*
 * Sign-in: villager OTP and staff passwords.
 * Sessions are httpOnly cookies. The Secure flag is set on HTTPS
 * (and when COOKIE_SECURE=true). Localhost HTTP omits it so the cookie is stored.
 *
 * SMS is pluggable. With SMS_WEBHOOK_URL unset, demo mode logs the code
 * and returns it to the phone so the loop can be shown with no provider.
 */
const crypto = require('crypto');

const DEMO_STAFF = [
  { role: 'sarpanch', username: 'padma', password: 'padma-demo', name: 'Padma', initials: 'PS', title: 'Sarpanch · Kondapur', phone: '9800001001' },
  { role: 'secretary', username: 'anil', password: 'anil-demo', name: 'Anil Kumar', initials: 'AK', title: 'Panchayat secretary', phone: '9800001002' },
];

const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function hashPassword(password, salt = crypto.randomBytes(16)) {
  const hash = crypto.scryptSync(String(password), salt, 32);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'base64');
  const expected = Buffer.from(parts[2], 'base64');
  const got = crypto.scryptSync(String(password), salt, expected.length);
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}

function cookieSecure(req) {
  return req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === 'true';
}

function sessionCookie(req, name, value, maxAge) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'HttpOnly', 'Path=/', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (cookieSecure(req)) parts.push('Secure');
  return parts.join('; ');
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

/** POST {to, body, from} to SMS_WEBHOOK_URL. Returns {sent:false} when no provider is set. */
async function sendSms(to, body) {
  const url = (process.env.SMS_WEBHOOK_URL || '').trim();
  if (!url) return { sent: false, demo: true };
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.SMS_API_KEY) headers.Authorization = `Bearer ${process.env.SMS_API_KEY}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ to, body, from: process.env.SMS_SENDER_ID || 'VGS' }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`SMS provider HTTP ${res.status}`);
    return { sent: true, demo: false };
  } finally {
    clearTimeout(timer);
  }
}

function mobileDigits(phone) {
  const raw = String(phone || '').replace(/\D/g, '');
  const digits = raw.length === 12 && raw.startsWith('91') ? raw.slice(2) : raw;
  if (!/^[6-9]\d{9}$/.test(digits)) {
    const e = new Error('Use a 10-digit mobile number starting with 6, 7, 8 or 9.');
    e.status = 400;
    e.code = 'BAD_PHONE';
    throw e;
  }
  return digits;
}

function requestOtp(store, phone) {
  const digits = mobileDigits(phone);
  const list = store.data.otps || (store.data.otps = []);
  const recent = list.filter((o) => o.phone === digits && o.createdAt > Date.now() - 10 * 60 * 1000);
  if (recent.length >= 5) {
    const e = new Error('OTP_LIMIT');
    e.status = 429;
    e.code = 'OTP_LIMIT';
    throw e;
  }
  const code = String(crypto.randomInt(100000, 999999));
  list.push({ phone: digits, codeHash: hashToken(code), exp: Date.now() + 5 * 60 * 1000, tries: 0, createdAt: Date.now() });
  if (list.length > 500) list.splice(0, list.length - 200);
  store.touch();
  return { digits, code };
}

function checkOtp(store, phone, otp) {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  const code = String(otp || '').replace(/\D/g, '');
  const list = store.data.otps || [];
  const row = [...list].reverse().find((o) => o.phone === digits && o.exp > Date.now() && o.tries < 5);
  if (row && hashToken(code) === row.codeHash) {
    row.exp = 0;
    store.touch();
    return digits;
  }
  if (row) row.tries += 1;
  const expired = [...list].reverse().find((o) => o.phone === digits && o.exp !== 0 && o.exp <= Date.now());
  if (expired && hashToken(code) === expired.codeHash) {
    store.touch();
    const e = new Error('That code expired. Ask for a new one.');
    e.status = 401;
    e.code = 'OTP_EXPIRED';
    throw e;
  }
  if (row) store.touch();
  return null;
}

module.exports = {
  DEMO_STAFF, hashPassword, verifyPassword, hashToken, sessionCookie, readCookie, sendSms, requestOtp, checkOtp, mobileDigits,
};
