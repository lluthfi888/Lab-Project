function isAuthenticated(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  req.setFlash('warning', 'Silakan login terlebih dahulu untuk mengakses sistem Skills.');
  return res.redirect('/login');
}

function isGuest(req, res, next) {
  if (req.session && req.session.user) {
    return res.redirect('/dashboard');
  }
  return next();
}

function isAdmin(req, res, next) {
  if (!req.session || !req.session.user) {
    req.setFlash('warning', 'Silakan login terlebih dahulu.');
    return res.redirect('/login');
  }

  if (req.session.user.role !== 'admin') {
    return res.status(403).render('errors/403', {
      title: 'Akses Ditolak (403) - Skills',
      message: 'Anda tidak memiliki hak akses Administrator untuk melakukan tindakan ini.',
    });
  }

  return next();
}

function isAdminApi(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Sesi habis. Silakan login kembali.' });
  }
  if (req.session.user.role !== 'admin') {
    return res.status(403).json({ error: 'Hanya Administrator yang dapat menambah data master.' });
  }
  return next();
}

module.exports = {
  isAuthenticated,
  isGuest,
  isAdmin,
  isAdminApi,
};
