const db = require('../config/db');

async function index(req, res, next) {
  try {
    const currentUser = req.session.user;

    const [[perangkatRow]] = await db.execute(
      'SELECT COUNT(*) AS total, COALESCE(SUM(kuota), 0) AS total_unit FROM perangkat'
    );
    const [[ruanganRow]] = await db.execute('SELECT COUNT(*) AS total FROM ruangan');
    const [[dipinjamRow]] = await db.execute(
      `SELECT COALESCE(SUM(jumlah), 0) AS total FROM transaksi WHERE jenis_aktivitas = 'Peminjaman' AND status = 'Berlangsung'`
    );
    const [[diperbaikiRow]] = await db.execute(
      `SELECT COALESCE(SUM(jumlah), 0) AS total FROM transaksi WHERE jenis_aktivitas = 'Pemeliharaan' AND status = 'Berlangsung'`
    );
    const [[perangkatAktifRow]] = await db.execute(
      `SELECT COUNT(DISTINCT perangkat_id) AS total FROM transaksi WHERE status = 'Berlangsung'`
    );
    const [[pengajuanRow]] =
      currentUser.role === 'admin'
        ? await db.execute(`SELECT COUNT(*) AS total FROM transaksi WHERE status = 'Diajukan'`)
        : await db.execute(
            `SELECT COUNT(*) AS total FROM transaksi WHERE status = 'Diajukan' AND user_id = ?`,
            [currentUser.id]
          );

    const [kondisiRows] = await db.execute(
      `SELECT kondisi, COUNT(*) AS jumlah FROM perangkat GROUP BY kondisi`
    );

    const kondisiMap = {
      Baik: 0,
      'Rusak Ringan': 0,
      'Rusak Berat': 0,
      'Dalam Perbaikan': 0,
    };
    for (const row of kondisiRows) {
      kondisiMap[row.kondisi] = row.jumlah;
    }

    let recentQuery = `
      SELECT
        t.id,
        t.nama_peminjam_teknisi,
        t.jenis_aktivitas,
        t.jumlah,
        t.tanggal_mulai,
        t.tanggal_selesai,
        t.lama_hari,
        t.total_biaya,
        t.status,
        t.hidden_by_user,
        p.kode_aset,
        p.nama_perangkat,
        r.nama_ruangan,
        f.kode AS fakultas_kode
      FROM transaksi t
      INNER JOIN perangkat p ON t.perangkat_id = p.id
      INNER JOIN ruangan r ON p.ruangan_id = r.id
      INNER JOIN fakultas f ON r.fakultas_id = f.id
    `;
    const params = [];

    if (currentUser.role !== 'admin') {
      recentQuery += ' WHERE t.user_id = ? AND t.hidden_by_user = 0';
      params.push(currentUser.id);
    }

    recentQuery += ' ORDER BY t.created_at DESC, t.id DESC LIMIT 5';

    const [recentTransaksi] = await db.execute(recentQuery, params);

    return res.render('dashboard/index', {
      title: 'Dashboard - Skills | Universitas Andalas',
      stats: {
        totalPerangkat: perangkatRow.total,
        totalUnitPerangkat: perangkatRow.total_unit,
        totalRuangan: ruanganRow.total,
        sedangDipinjam: dipinjamRow.total,
        sedangDiperbaiki: diperbaikiRow.total,
        perangkatAktifTransaksi: perangkatAktifRow.total,
        pengajuanMenunggu: pengajuanRow.total,
      },
      kondisiMap,
      recentTransaksi,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { index };
