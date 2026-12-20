const { getTodayDate } = require('../utils/codeGenerator');

function hitungHariTerlambat(tanggalSelesai, status) {
  if (status !== 'Berlangsung' || !tanggalSelesai) return 0;
  const endStr = String(tanggalSelesai).split('T')[0];
  const end = new Date(`${endStr}T00:00:00`);
  const today = new Date(`${getTodayDate()}T00:00:00`);
  if (Number.isNaN(end.getTime()) || Number.isNaN(today.getTime())) return 0;
  const diffDays = Math.floor((today.getTime() - end.getTime()) / 86400000);
  return Math.max(0, diffDays);
}

function formatTanggal(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  const bulan = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const monthIdx = parseInt(month, 10) - 1;
  return `${parseInt(day, 10)} ${bulan[monthIdx] || month} ${year}`;
}

function formatTanggalWaktu(isoStr) {
  if (!isoStr) return '-';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRupiah(nominal) {
  const num = Number(nominal) || 0;
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(num);
}

function flashMiddleware(req, res, next) {
  req.setFlash = (type, message) => {
    req.session.flash = { type, message };
  };

  res.locals.flash = req.session.flash || null;
  delete req.session.flash;

  res.locals.currentUser = req.session.user || null;
  res.locals.currentPath = req.path;
  res.locals.formatTanggal = formatTanggal;
  res.locals.formatTanggalWaktu = formatTanggalWaktu;
  res.locals.formatRupiah = formatRupiah;
  res.locals.todayDate = getTodayDate();
  res.locals.hitungHariTerlambat = hitungHariTerlambat;

  next();
}

module.exports = flashMiddleware;
