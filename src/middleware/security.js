const crypto = require('crypto');

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 menit

const unknownAttemptsByIp = new Map();

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
}

function validateNumericId(req, res, next, val) {
  if (!/^[1-9]\d*$/.test(String(val || ''))) {
    return res.status(404).render('errors/404', {
      title: 'Data Tidak Ditemukan (404) - Skills',
    });
  }
  return next();
}

function getIpUnknownLockout(ip) {
  const entry = unknownAttemptsByIp.get(ip);
  if (!entry) return null;
  if (entry.lockedUntil && entry.lockedUntil > Date.now()) {
    return entry.lockedUntil;
  }
  if (entry.lockedUntil && entry.lockedUntil <= Date.now()) {
    unknownAttemptsByIp.delete(ip);
  }
  return null;
}

function recordUnknownFailure(ip) {
  const now = Date.now();
  const entry = unknownAttemptsByIp.get(ip) || { count: 0, lockedUntil: null };
  if (entry.lockedUntil && entry.lockedUntil <= now) {
    entry.count = 0;
    entry.lockedUntil = null;
  }
  entry.count += 1;
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_DURATION_MS;
  }
  unknownAttemptsByIp.set(ip, entry);
  return { count: entry.count, lockedUntil: entry.lockedUntil };
}

function clearIpUnknownAttempts(ip) {
  unknownAttemptsByIp.delete(ip);
}

function formatSisaWaktu(ms) {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  const menit = Math.floor(totalSec / 60);
  const detik = totalSec % 60;
  if (menit > 0 && detik > 0) return `${menit} menit ${detik} detik`;
  if (menit > 0) return `${menit} menit`;
  return `${detik} detik`;
}

function csrfProtection(req, res, next) {
  if (!req.session) {
    return next();
  }

  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  res.locals.csrfToken = req.session.csrfToken;

  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const submitted = (req.body && req.body._csrf) || req.get('x-csrf-token') || '';
  const submittedBuf = Buffer.from(String(submitted));
  const sessionBuf = Buffer.from(String(req.session.csrfToken));

  const isValid =
    submittedBuf.length > 0 &&
    submittedBuf.length === sessionBuf.length &&
    crypto.timingSafeEqual(submittedBuf, sessionBuf);

  if (!isValid) {
    if (req.path.startsWith('/api/') || req.xhr) {
      return res.status(403).json({
        error: 'Token keamanan (CSRF) tidak valid. Muat ulang halaman.',
      });
    }
    if (req.path === '/login') {
      req.setFlash('danger', 'Sesi halaman login telah kedaluwarsa. Silakan coba lagi.');
      return res.redirect('/login');
    }
    return res.status(403).render('errors/403', {
      title: 'Akses Ditolak (403) - Skills',
      message:
        'Token keamanan (CSRF) tidak valid atau sesi telah kedaluwarsa. Silakan kembali dan muat ulang halaman.',
    });
  }

  return next();
}

module.exports = {
  MAX_LOGIN_ATTEMPTS,
  LOCKOUT_DURATION_MS,
  securityHeaders,
  validateNumericId,
  getIpUnknownLockout,
  recordUnknownFailure,
  clearIpUnknownAttempts,
  formatSisaWaktu,
  csrfProtection,
};
