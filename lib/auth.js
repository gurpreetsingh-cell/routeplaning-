const crypto = require('crypto');

const DAYS = 30;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error('AUTH_SECRET not set (min 16 chars)');
  return s;
}

function hmac(payload) {
  return crypto.createHmac('sha256', secret()).update(payload).digest('hex');
}

function safeEq(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function makeToken() {
  const exp = String(Date.now() + DAYS * 864e5);
  return exp + '.' + hmac(exp);
}

function authed(req) {
  const t = req.headers['x-auth'];
  if (!t || typeof t !== 'string') return false;
  const i = t.indexOf('.');
  if (i < 1) return false;
  const exp = t.slice(0, i);
  if (!(Number(exp) > Date.now())) return false;
  return safeEq(t.slice(i + 1), hmac(exp));
}

function checkPassword(p) {
  const real = process.env.APP_PASSWORD;
  if (!real) throw new Error('APP_PASSWORD not set');
  return typeof p === 'string' && safeEq(p, real);
}

module.exports = { makeToken, authed, checkPassword };
