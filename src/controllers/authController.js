const bcrypt = require('bcrypt');
const db = require('../config/db');
const {
  MAX_LOGIN_ATTEMPTS,
  LOCKOUT_DURATION_MS,
  getIpUnknownLockout,
  recordUnknownFailure,
  clearIpUnknownAttempts,
  formatSisaWaktu,
} = require('../middleware/security');

function showLogin(req, res) {
  let lockoutRemainingSeconds = 0;
  if (req.session && req.session.loginLockoutUntil) {
    const remainingMs = req.session.loginLockoutUntil - Date.now();
    if (remainingMs > 0) {
      lockoutRemainingSeconds = Math.ceil(remainingMs / 1000);
    } else {
      delete req.session.loginLockoutUntil;
    }
  }

  return res.render('auth/login', {
    title: 'Login - Skills | Universitas Andalas',
    lockoutRemainingSeconds,
  });
}

function establishSessionAndRedirect(req, res, user, next) {
  const userPayload = {
    id: user.id,
    username: user.username,
    nama_lengkap: user.nama_lengkap,
    email: user.email,
    role: user.role,
    loginAt: new Date().toISOString(),
  };

  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.user = userPayload;
    req.session.flash = {
      type: 'success',
      message: `Selamat datang di Skills, ${user.nama_lengkap}!`,
    };
    return res.redirect('/dashboard');
  });
}

async function login(req, res, next) {
  try {
    if (typeof req.body.username !== 'string' || typeof req.body.password !== 'string') {
      req.setFlash('danger', 'Format input login tidak valid.');
      return res.redirect('/login');
    }

    const username = req.body.username.trim();
    const password = req.body.password;

    if (!username || !password || username.length > 150 || password.length > 150) {
      req.setFlash('danger', 'Username/Email dan password wajib diisi dengan benar.');
      return res.redirect('/login');
    }

    const [rows] = await db.execute(
      `SELECT
        id,
        username,
        nama_lengkap,
        email,
        password_hash,
        role,
        failed_login_attempts,
        locked_until,
        TIMESTAMPDIFF(SECOND, NOW(), locked_until) AS remaining_lock_seconds
       FROM users
       WHERE username = ? OR email = ?
       LIMIT 1`,
      [username, username]
    );

    // 1. Jika akun ditemukan dan berperan ADMIN -> BEBAS dari aturan lockout brute force
    if (rows.length > 0 && rows[0].role === 'admin') {
      const adminUser = rows[0];
      const isMatch = await bcrypt.compare(password, adminUser.password_hash);
      if (!isMatch) {
        req.setFlash('danger', 'Username atau password tidak valid.');
        return res.redirect('/login');
      }
      delete req.session.loginLockoutUntil;
      clearIpUnknownAttempts(req.ip);
      return establishSessionAndRedirect(req, res, adminUser, next);
    }

    // 2. Jika akun ditemukan dan berperan USER -> terapkan aturan lockout 5x gagal = 5 menit
    if (rows.length > 0 && rows[0].role === 'user') {
      const user = rows[0];

      // Cek apakah akun masih dalam masa lockout di database
      if (user.locked_until && Number(user.remaining_lock_seconds) > 0) {
        const remainingMs = Number(user.remaining_lock_seconds) * 1000;
        req.session.loginLockoutUntil = Date.now() + remainingMs;
        req.setFlash(
          'danger',
          `Akun terkunci sementara karena terlalu banyak percobaan login gagal. Silakan tunggu ${formatSisaWaktu(remainingMs)}.`
        );
        return res.redirect('/login');
      }

      // Jika lockout sebelumnya sudah berakhir, reset hitungan terlebih dahulu
      let currentAttempts = Number(user.failed_login_attempts) || 0;
      if (user.locked_until && Number(user.remaining_lock_seconds) <= 0) {
        await db.execute(
          'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
          [user.id]
        );
        currentAttempts = 0;
      }

      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (isMatch) {
        await db.execute(
          'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
          [user.id]
        );
        delete req.session.loginLockoutUntil;
        clearIpUnknownAttempts(req.ip);
        return establishSessionAndRedirect(req, res, user, next);
      }

      // Password salah untuk User
      const nextAttempts = currentAttempts + 1;
      if (nextAttempts >= MAX_LOGIN_ATTEMPTS) {
        await db.execute(
          'UPDATE users SET failed_login_attempts = ?, locked_until = DATE_ADD(NOW(), INTERVAL 5 MINUTE) WHERE id = ?',
          [nextAttempts, user.id]
        );
        req.session.loginLockoutUntil = Date.now() + LOCKOUT_DURATION_MS;
        req.setFlash(
          'danger',
          'Anda telah 5 kali salah login. Silakan tunggu 5 menit sebelum dapat menginputkan username dan password kembali.'
        );
        return res.redirect('/login');
      }

      await db.execute('UPDATE users SET failed_login_attempts = ? WHERE id = ?', [
        nextAttempts,
        user.id,
      ]);
      const sisa = MAX_LOGIN_ATTEMPTS - nextAttempts;
      req.setFlash(
        'danger',
        `Username atau password tidak valid. Sisa percobaan: ${sisa} kali lagi.`
      );
      return res.redirect('/login');
    }

    // 3. Akun tidak ditemukan -> proteksi brute force username acak berbasis IP
    const ipLockedUntil = getIpUnknownLockout(req.ip);
    if (ipLockedUntil) {
      const remainingMs = ipLockedUntil - Date.now();
      req.session.loginLockoutUntil = ipLockedUntil;
      req.setFlash(
        'danger',
        `Terlalu banyak percobaan login gagal. Silakan tunggu ${formatSisaWaktu(remainingMs)}.`
      );
      return res.redirect('/login');
    }

    const result = recordUnknownFailure(req.ip);
    if (result.lockedUntil) {
      req.session.loginLockoutUntil = result.lockedUntil;
      req.setFlash(
        'danger',
        'Terlalu banyak percobaan login gagal. Silakan tunggu 5 menit sebelum mencoba kembali.'
      );
      return res.redirect('/login');
    }

    req.setFlash('danger', 'Username atau password tidak valid.');
    return res.redirect('/login');
  } catch (err) {
    return next(err);
  }
}

function logout(req, res) {
  req.session.destroy((err) => {
    if (err) {
      console.error('Gagal menghapus sesi logout:', err);
    }
    res.clearCookie('connect.sid');
    return res.redirect('/login');
  });
}

module.exports = {
  showLogin,
  login,
  logout,
};
