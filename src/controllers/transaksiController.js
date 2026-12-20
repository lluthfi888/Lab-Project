const db = require('../config/db');
const { hitungLamaHari, getTodayDate } = require('../utils/codeGenerator');

const JENIS_LIST = ['Peminjaman', 'Pemeliharaan'];
const ALL_STATUS_LIST = ['Diajukan', 'Berlangsung', 'Selesai', 'Dibatalkan', 'Ditolak'];
const ADMIN_FORM_STATUS_LIST = ['Berlangsung', 'Selesai', 'Dibatalkan'];
const UNBORROWABLE_KONDISI = ['Rusak Berat', 'Dalam Perbaikan'];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

async function getPerangkatWithQuota(excludeTrxId = null) {
  const hasExclude = Number.isInteger(excludeTrxId) && excludeTrxId > 0;
  const excludeClause = hasExclude ? ' AND t.id <> ?' : '';
  const params = hasExclude ? [excludeTrxId] : [];

  const [rows] = await db.execute(
    `SELECT
      p.id,
      p.kode_aset,
      p.nama_perangkat,
      p.kondisi,
      p.kuota,
      p.harga_per_hari,
      r.kode_ruangan,
      r.nama_ruangan,
      f.kode AS fakultas_kode,
      f.nama AS fakultas_nama,
      GREATEST(p.kuota - COALESCE(SUM(CASE WHEN t.status IN ('Diajukan', 'Berlangsung')${excludeClause} THEN t.jumlah ELSE 0 END), 0), 0) AS kuota_tersedia
     FROM perangkat p
     INNER JOIN ruangan r ON p.ruangan_id = r.id
     INNER JOIN fakultas f ON r.fakultas_id = f.id
     LEFT JOIN transaksi t ON t.perangkat_id = p.id
     GROUP BY p.id
     ORDER BY p.kode_aset ASC`,
    params
  );
  return rows;
}

async function index(req, res, next) {
  try {
    const currentUser = req.session.user;
    const q = (req.query.q || '').trim();
    const jenis = (req.query.jenis_aktivitas || '').trim();
    const status = (req.query.status || '').trim();

    let sql = `
      SELECT
        t.*,
        p.kode_aset,
        p.nama_perangkat,
        r.kode_ruangan,
        r.nama_ruangan,
        f.kode AS fakultas_kode,
        f.nama AS fakultas_nama,
        u.username AS pemilik_username,
        u.role AS pembuat_role
      FROM transaksi t
      INNER JOIN perangkat p ON t.perangkat_id = p.id
      INNER JOIN ruangan r ON p.ruangan_id = r.id
      INNER JOIN fakultas f ON r.fakultas_id = f.id
      INNER JOIN users u ON t.user_id = u.id
      WHERE 1 = 1
    `;
    const params = [];

    if (currentUser.role !== 'admin') {
      sql += ' AND t.user_id = ? AND t.hidden_by_user = 0';
      params.push(currentUser.id);
    }

    if (q) {
      sql +=
        ' AND (p.kode_aset LIKE ? OR p.nama_perangkat LIKE ? OR t.nama_peminjam_teknisi LIKE ? OR t.keterangan LIKE ?)';
      const likeQ = `%${q}%`;
      params.push(likeQ, likeQ, likeQ, likeQ);
    }

    if (jenis && JENIS_LIST.includes(jenis)) {
      sql += ' AND t.jenis_aktivitas = ?';
      params.push(jenis);
    }

    if (status && ALL_STATUS_LIST.includes(status)) {
      sql += ' AND t.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY t.created_at DESC, t.id DESC';

    const [transaksiList] = await db.execute(sql, params);

    return res.render('transaksi/index', {
      title:
        currentUser.role === 'admin'
          ? 'Peminjaman & Pemeliharaan - Skills | Universitas Andalas'
          : 'Peminjaman Saya - Skills | Universitas Andalas',
      transaksiList,
      jenisList: JENIS_LIST,
      statusList: ALL_STATUS_LIST,
      filters: { q, jenis_aktivitas: jenis, status },
    });
  } catch (err) {
    return next(err);
  }
}

async function showCreate(req, res, next) {
  try {
    const currentUser = req.session.user;
    const perangkatList = await getPerangkatWithQuota();
    const today = getTodayDate();

    return res.render('transaksi/form', {
      title:
        currentUser.role === 'admin'
          ? 'Tambah Transaksi - Skills'
          : 'Ajukan Peminjaman Perangkat - Skills',
      mode: 'create',
      transaksi: {
        perangkat_id: req.query.perangkat_id || '',
        nama_peminjam_teknisi: currentUser.role === 'admin' ? '' : currentUser.nama_lengkap,
        jenis_aktivitas: 'Peminjaman',
        jumlah: 1,
        tanggal_mulai: today,
        tanggal_selesai: today,
        status: currentUser.role === 'admin' ? 'Berlangsung' : 'Diajukan',
        keterangan: '',
      },
      perangkatList,
      jenisList: JENIS_LIST,
      adminStatusList: ADMIN_FORM_STATUS_LIST,
    });
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  let conn;
  try {
    const currentUser = req.session.user;
    const perangkat_id = Number(req.body.perangkat_id);
    const nama_peminjam_teknisi =
      (req.body.nama_peminjam_teknisi || '').trim() ||
      (currentUser.role === 'user' ? currentUser.nama_lengkap : '');
    const jumlah = Number(req.body.jumlah || 1);
    const tanggal_mulai = (req.body.tanggal_mulai || '').trim();
    const tanggal_selesai = (req.body.tanggal_selesai || '').trim() || null;
    const keterangan = (req.body.keterangan || '').trim() || null;

    const isAdminUser = currentUser.role === 'admin';
    const jenis_aktivitas =
      isAdminUser && JENIS_LIST.includes(req.body.jenis_aktivitas)
        ? req.body.jenis_aktivitas
        : 'Peminjaman';

    // Poin 11: Admin tidak pernah memiliki status 'Diajukan' saat menginput sendiri
    const status =
      isAdminUser && ADMIN_FORM_STATUS_LIST.includes(req.body.status)
        ? req.body.status
        : isAdminUser
          ? 'Berlangsung'
          : 'Diajukan';

    // Poin 3: Semua kolom wajib diisi oleh User (termasuk tanggal_selesai & keterangan)
    if (
      !Number.isInteger(perangkat_id) ||
      perangkat_id < 1 ||
      !nama_peminjam_teknisi ||
      !tanggal_mulai ||
      !DATE_REGEX.test(tanggal_mulai) ||
      !Number.isInteger(jumlah) ||
      jumlah < 1
    ) {
      req.setFlash(
        'danger',
        'Perangkat, nama peminjam/teknisi, jumlah unit (bilangan bulat minimal 1), dan tanggal mulai wajib diisi dengan benar.'
      );
      return res.redirect('/transaksi/tambah');
    }

    if (!isAdminUser && (!tanggal_selesai || !keterangan)) {
      req.setFlash('danger', 'Semua kolom form peminjaman wajib diisi, termasuk tanggal pengembalian dan keperluan.');
      return res.redirect('/transaksi/tambah');
    }

    if (tanggal_selesai && !DATE_REGEX.test(tanggal_selesai)) {
      req.setFlash('danger', 'Format tanggal pengembalian/selesai tidak valid.');
      return res.redirect('/transaksi/tambah');
    }

    if (tanggal_selesai && tanggal_selesai < tanggal_mulai) {
      req.setFlash('danger', 'Tanggal pengembalian/selesai tidak boleh lebih awal dari tanggal mulai.');
      return res.redirect('/transaksi/tambah');
    }

    if (!isAdminUser && tanggal_mulai < getTodayDate()) {
      req.setFlash('danger', 'Tanggal mulai peminjaman tidak boleh lebih awal dari hari ini.');
      return res.redirect('/transaksi/tambah');
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    const [[perangkat]] = await conn.execute(
      'SELECT id, nama_perangkat, kondisi, kuota, harga_per_hari FROM perangkat WHERE id = ? FOR UPDATE',
      [perangkat_id]
    );

    if (!perangkat) {
      await conn.rollback();
      req.setFlash('danger', 'Perangkat yang dipilih tidak ditemukan.');
      return res.redirect('/transaksi/tambah');
    }

    const consumesQuota = status === 'Diajukan' || status === 'Berlangsung';

    if (
      jenis_aktivitas === 'Peminjaman' &&
      consumesQuota &&
      UNBORROWABLE_KONDISI.includes(perangkat.kondisi)
    ) {
      await conn.rollback();
      req.setFlash(
        'danger',
        `Perangkat "${perangkat.nama_perangkat}" berstatus "${perangkat.kondisi}" sehingga tidak dapat dipinjam.`
      );
      return res.redirect('/transaksi/tambah');
    }

    if (consumesQuota) {
      const [[usageRow]] = await conn.execute(
        `SELECT COALESCE(SUM(jumlah), 0) AS dipakai
         FROM transaksi
         WHERE perangkat_id = ? AND status IN ('Diajukan', 'Berlangsung')`,
        [perangkat_id]
      );
      const kuotaTersedia = Math.max(Number(perangkat.kuota) - Number(usageRow.dipakai), 0);

      if (kuotaTersedia <= 0 || jumlah > kuotaTersedia) {
        await conn.rollback();
        req.setFlash(
          'danger',
          `Kuota perangkat "${perangkat.nama_perangkat}" tidak mencukupi (tersedia: ${kuotaTersedia} unit).`
        );
        return res.redirect('/transaksi/tambah');
      }
    }

    // Poin 4: Hitung lama hari & total biaya peminjaman per hari
    const lama_hari = hitungLamaHari(tanggal_mulai, tanggal_selesai);
    const harga_per_hari = jenis_aktivitas === 'Peminjaman' ? Number(perangkat.harga_per_hari) || 0 : 0;
    const total_biaya = jenis_aktivitas === 'Peminjaman' ? harga_per_hari * lama_hari * jumlah : 0;

    await conn.execute(
      `INSERT INTO transaksi
        (perangkat_id, user_id, nama_peminjam_teknisi, jenis_aktivitas, jumlah, tanggal_mulai, tanggal_selesai, lama_hari, harga_per_hari, total_biaya, status, keterangan, hidden_by_user)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        perangkat_id,
        currentUser.id,
        nama_peminjam_teknisi,
        jenis_aktivitas,
        jumlah,
        tanggal_mulai,
        tanggal_selesai,
        lama_hari,
        harga_per_hari,
        total_biaya,
        status,
        keterangan,
      ]
    );

    if (isAdminUser && jenis_aktivitas === 'Pemeliharaan' && req.body.sync_kondisi === '1') {
      if (status === 'Berlangsung') {
        await conn.execute(`UPDATE perangkat SET kondisi = 'Dalam Perbaikan' WHERE id = ?`, [perangkat_id]);
      } else if (status === 'Selesai') {
        await conn.execute(`UPDATE perangkat SET kondisi = 'Baik' WHERE id = ?`, [perangkat_id]);
      }
    }

    await conn.commit();

    req.setFlash(
      'success',
      isAdminUser
        ? 'Transaksi baru berhasil dicatat.'
        : 'Pengajuan peminjaman berhasil dikirim. Silakan tunggu persetujuan Admin.'
    );
    return res.redirect('/transaksi');
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
}

// Poin 2 & Poin 9: Hanya Admin yang boleh edit, dan HANYA untuk transaksi buatan Admin sendiri
async function showEdit(req, res, next) {
  try {
    const id = Number(req.params.id);
    const [rows] = await db.execute(
      `SELECT t.*, u.role AS pembuat_role
       FROM transaksi t
       INNER JOIN users u ON t.user_id = u.id
       WHERE t.id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).render('errors/404', { title: 'Transaksi Tidak Ditemukan - Skills' });
    }

    const transaksi = rows[0];
    if (transaksi.pembuat_role !== 'admin') {
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak (403) - Skills',
        message:
          'Untuk kepentingan audit, Admin tidak diperbolehkan mengedit pengajuan yang dibuat oleh User. Gunakan tombol Setujui, Tolak, atau Selesai.',
      });
    }

    if (transaksi.status !== 'Berlangsung') {
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak (403) - Skills',
        message:
          'Untuk kepentingan audit, transaksi yang sudah selesai atau dibatalkan terkunci dan tidak dapat diedit.',
      });
    }

    const perangkatList = await getPerangkatWithQuota(id);

    return res.render('transaksi/form', {
      title: `Edit Transaksi #${transaksi.id} - Skills`,
      mode: 'edit',
      transaksi,
      perangkatList,
      jenisList: JENIS_LIST,
      adminStatusList: ADMIN_FORM_STATUS_LIST,
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  const id = Number(req.params.id);
  let conn;
  try {
    const perangkat_id = Number(req.body.perangkat_id);
    const nama_peminjam_teknisi = (req.body.nama_peminjam_teknisi || '').trim();
    const jumlah = Number(req.body.jumlah || 1);
    const tanggal_mulai = (req.body.tanggal_mulai || '').trim();
    const tanggal_selesai = (req.body.tanggal_selesai || '').trim() || null;
    const keterangan = (req.body.keterangan || '').trim() || null;

    if (
      !Number.isInteger(perangkat_id) ||
      perangkat_id < 1 ||
      !nama_peminjam_teknisi ||
      !tanggal_mulai ||
      !DATE_REGEX.test(tanggal_mulai) ||
      !Number.isInteger(jumlah) ||
      jumlah < 1
    ) {
      req.setFlash(
        'danger',
        'Perangkat, nama peminjam/teknisi, jumlah (bilangan bulat minimal 1), dan tanggal mulai wajib diisi dengan benar.'
      );
      return res.redirect(`/transaksi/${id}/edit`);
    }

    if (tanggal_selesai && !DATE_REGEX.test(tanggal_selesai)) {
      req.setFlash('danger', 'Format tanggal selesai tidak valid.');
      return res.redirect(`/transaksi/${id}/edit`);
    }

    if (tanggal_selesai && tanggal_selesai < tanggal_mulai) {
      req.setFlash('danger', 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return res.redirect(`/transaksi/${id}/edit`);
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT t.*, u.role AS pembuat_role
       FROM transaksi t
       INNER JOIN users u ON t.user_id = u.id
       WHERE t.id = ?
       FOR UPDATE`,
      [id]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).render('errors/404', { title: 'Transaksi Tidak Ditemukan - Skills' });
    }

    const existing = rows[0];
    if (existing.pembuat_role !== 'admin') {
      await conn.rollback();
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak (403) - Skills',
        message: 'Untuk kepentingan audit, transaksi buatan User tidak dapat diedit oleh Admin.',
      });
    }

    if (existing.status !== 'Berlangsung') {
      await conn.rollback();
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak (403) - Skills',
        message:
          'Untuk kepentingan audit, transaksi yang sudah selesai atau dibatalkan terkunci dan tidak dapat diedit.',
      });
    }

    const jenis_aktivitas = JENIS_LIST.includes(req.body.jenis_aktivitas)
      ? req.body.jenis_aktivitas
      : existing.jenis_aktivitas;
    const status = ADMIN_FORM_STATUS_LIST.includes(req.body.status)
      ? req.body.status
      : existing.status;

    const [[perangkat]] = await conn.execute(
      'SELECT id, nama_perangkat, kondisi, kuota, harga_per_hari FROM perangkat WHERE id = ? FOR UPDATE',
      [perangkat_id]
    );

    if (!perangkat) {
      await conn.rollback();
      req.setFlash('danger', 'Perangkat yang dipilih tidak ditemukan.');
      return res.redirect(`/transaksi/${id}/edit`);
    }

    if (
      jenis_aktivitas === 'Peminjaman' &&
      status === 'Berlangsung' &&
      UNBORROWABLE_KONDISI.includes(perangkat.kondisi)
    ) {
      await conn.rollback();
      req.setFlash(
        'danger',
        `Perangkat "${perangkat.nama_perangkat}" berstatus "${perangkat.kondisi}" sehingga tidak dapat dipinjam.`
      );
      return res.redirect(`/transaksi/${id}/edit`);
    }

    if (status === 'Berlangsung') {
      const [[usageRow]] = await conn.execute(
        `SELECT COALESCE(SUM(jumlah), 0) AS dipakai
         FROM transaksi
         WHERE perangkat_id = ? AND status IN ('Diajukan', 'Berlangsung') AND id <> ?`,
        [perangkat_id, id]
      );
      const kuotaTersedia = Math.max(Number(perangkat.kuota) - Number(usageRow.dipakai), 0);
      if (kuotaTersedia <= 0 || jumlah > kuotaTersedia) {
        await conn.rollback();
        req.setFlash(
          'danger',
          `Kuota perangkat "${perangkat.nama_perangkat}" tidak mencukupi (tersedia: ${kuotaTersedia} unit).`
        );
        return res.redirect(`/transaksi/${id}/edit`);
      }
    }

    const lama_hari = hitungLamaHari(tanggal_mulai, tanggal_selesai);
    const harga_per_hari =
      jenis_aktivitas === 'Peminjaman' ? Number(perangkat.harga_per_hari) || 0 : 0;
    const total_biaya = jenis_aktivitas === 'Peminjaman' ? harga_per_hari * lama_hari * jumlah : 0;

    await conn.execute(
      `UPDATE transaksi
       SET perangkat_id = ?, nama_peminjam_teknisi = ?, jenis_aktivitas = ?, jumlah = ?, tanggal_mulai = ?, tanggal_selesai = ?, lama_hari = ?, harga_per_hari = ?, total_biaya = ?, status = ?, keterangan = ?
       WHERE id = ?`,
      [
        perangkat_id,
        nama_peminjam_teknisi,
        jenis_aktivitas,
        jumlah,
        tanggal_mulai,
        tanggal_selesai,
        lama_hari,
        harga_per_hari,
        total_biaya,
        status,
        keterangan,
        id,
      ]
    );

    if (jenis_aktivitas === 'Pemeliharaan' && req.body.sync_kondisi === '1') {
      if (status === 'Berlangsung') {
        await conn.execute(`UPDATE perangkat SET kondisi = 'Dalam Perbaikan' WHERE id = ?`, [perangkat_id]);
      } else if (status === 'Selesai') {
        await conn.execute(`UPDATE perangkat SET kondisi = 'Baik' WHERE id = ?`, [perangkat_id]);
      }
    }

    await conn.commit();

    req.setFlash('success', 'Data transaksi berhasil diperbarui.');
    return res.redirect('/transaksi');
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
}

// Poin 2: User membatalkan pengajuan miliknya yang masih berstatus 'Diajukan'
async function batalkan(req, res, next) {
  try {
    const id = Number(req.params.id);
    const currentUser = req.session.user;

    const [[trx]] = await db.execute('SELECT * FROM transaksi WHERE id = ?', [id]);
    if (!trx) {
      req.setFlash('warning', 'Transaksi tidak ditemukan.');
      return res.redirect('/transaksi');
    }

    if (trx.user_id !== currentUser.id) {
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak (403) - Skills',
        message: 'Anda hanya dapat membatalkan pengajuan milik Anda sendiri.',
      });
    }

    if (trx.status !== 'Diajukan') {
      req.setFlash('warning', 'Hanya pengajuan yang masih menunggu persetujuan Admin yang dapat dibatalkan.');
      return res.redirect('/transaksi');
    }

    await db.execute(`UPDATE transaksi SET status = 'Dibatalkan' WHERE id = ?`, [id]);
    req.setFlash('success', 'Pengajuan peminjaman berhasil dibatalkan.');
    return res.redirect('/transaksi');
  } catch (err) {
    return next(err);
  }
}

// Poin 1: User menghapus riwayat dari tampilannya (hidden_by_user = 1), TIDAK hilang di Admin
async function hapusRiwayatUser(req, res, next) {
  try {
    const id = Number(req.params.id);
    const currentUser = req.session.user;

    const [[trx]] = await db.execute('SELECT * FROM transaksi WHERE id = ?', [id]);
    if (!trx) {
      req.setFlash('warning', 'Riwayat transaksi tidak ditemukan.');
      return res.redirect('/transaksi');
    }

    if (trx.user_id !== currentUser.id) {
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak (403) - Skills',
        message: 'Anda tidak berhak menghapus riwayat transaksi pengguna lain.',
      });
    }

    if (trx.status === 'Diajukan' || trx.status === 'Berlangsung') {
      req.setFlash('warning', 'Transaksi yang masih aktif atau menunggu persetujuan tidak dapat dihapus dari riwayat.');
      return res.redirect('/transaksi');
    }

    await db.execute('UPDATE transaksi SET hidden_by_user = 1 WHERE id = ? AND user_id = ?', [id, currentUser.id]);
    req.setFlash('success', 'Riwayat peminjaman dihapus dari daftar Anda (arsip audit kampus tetap tersimpan).');
    return res.redirect('/transaksi');
  } catch (err) {
    return next(err);
  }
}

// Poin 9: Admin menyetujui pengajuan User ('Diajukan' -> 'Berlangsung')
async function setujui(req, res, next) {
  try {
    const id = Number(req.params.id);
    const [[trx]] = await db.execute(
      `SELECT t.*, p.kondisi AS perangkat_kondisi, p.nama_perangkat
       FROM transaksi t
       INNER JOIN perangkat p ON t.perangkat_id = p.id
       WHERE t.id = ?`,
      [id]
    );
    if (!trx || trx.status !== 'Diajukan') {
      req.setFlash('warning', 'Pengajuan tidak ditemukan atau sudah diproses.');
      return res.redirect('/transaksi');
    }

    if (trx.jenis_aktivitas === 'Peminjaman' && UNBORROWABLE_KONDISI.includes(trx.perangkat_kondisi)) {
      req.setFlash(
        'danger',
        `Pengajuan #${id} tidak dapat disetujui karena perangkat "${trx.nama_perangkat}" berstatus "${trx.perangkat_kondisi}".`
      );
      return res.redirect('/transaksi');
    }

    await db.execute(`UPDATE transaksi SET status = 'Berlangsung' WHERE id = ?`, [id]);
    req.setFlash('success', `Pengajuan #${id} telah disetujui dan berstatus Berlangsung.`);
    return res.redirect('/transaksi');
  } catch (err) {
    return next(err);
  }
}

// Poin 9: Admin menolak pengajuan User ('Diajukan' -> 'Ditolak')
async function tolak(req, res, next) {
  try {
    const id = Number(req.params.id);
    const alasan = (req.body.alasan_penolakan || '').trim();
    if (!alasan || alasan.length > 500) {
      req.setFlash('danger', 'Alasan penolakan wajib diisi (maksimal 500 karakter).');
      return res.redirect('/transaksi');
    }

    const [[trx]] = await db.execute('SELECT * FROM transaksi WHERE id = ?', [id]);
    if (!trx || trx.status !== 'Diajukan') {
      req.setFlash('warning', 'Pengajuan tidak ditemukan atau sudah diproses.');
      return res.redirect('/transaksi');
    }

    const catatanBaru = trx.keterangan
      ? `${trx.keterangan}\n[Alasan Penolakan]: ${alasan}`
      : `[Alasan Penolakan]: ${alasan}`;

    await db.execute(`UPDATE transaksi SET status = 'Ditolak', keterangan = ? WHERE id = ?`, [
      catatanBaru,
      id,
    ]);
    req.setFlash('info', `Pengajuan #${id} telah ditolak. Kuota perangkat kembali tersedia.`);
    return res.redirect('/transaksi');
  } catch (err) {
    return next(err);
  }
}

// Poin 9: Admin menyelesaikan transaksi ('Berlangsung' -> 'Selesai')
async function selesai(req, res, next) {
  let conn;
  try {
    const id = Number(req.params.id);
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [[trx]] = await conn.execute('SELECT * FROM transaksi WHERE id = ? FOR UPDATE', [id]);
    if (!trx || trx.status !== 'Berlangsung') {
      await conn.rollback();
      req.setFlash('warning', 'Transaksi tidak ditemukan atau tidak sedang berlangsung.');
      return res.redirect('/transaksi');
    }

    await conn.execute(`UPDATE transaksi SET status = 'Selesai' WHERE id = ?`, [id]);

    let kondisiUpdated = false;
    if (trx.jenis_aktivitas === 'Pemeliharaan' && req.body.sync_kondisi === '1') {
      await conn.execute(`UPDATE perangkat SET kondisi = 'Baik' WHERE id = ?`, [trx.perangkat_id]);
      kondisiUpdated = true;
    }

    await conn.commit();

    req.setFlash(
      'success',
      kondisiUpdated
        ? `Transaksi #${id} ditandai Selesai dan kondisi perangkat dikembalikan menjadi Baik.`
        : `Transaksi #${id} ditandai Selesai. Kuota perangkat kembali tersedia.`
    );
    return res.redirect('/transaksi');
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
}

// Poin 9: Admin HANYA boleh menghapus transaksi yang dibuat oleh Admin sendiri
async function destroy(req, res, next) {
  try {
    const id = Number(req.params.id);
    const [rows] = await db.execute(
      `SELECT t.*, u.role AS pembuat_role
       FROM transaksi t
       INNER JOIN users u ON t.user_id = u.id
       WHERE t.id = ?`,
      [id]
    );

    if (rows.length === 0) {
      req.setFlash('warning', 'Transaksi tidak ditemukan.');
      return res.redirect('/transaksi');
    }

    if (rows[0].pembuat_role !== 'admin') {
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak (403) - Skills',
        message:
          'Untuk kepentingan audit, Admin tidak diperbolehkan menghapus pengajuan atau riwayat peminjaman yang dibuat oleh User.',
      });
    }

    if (rows[0].status !== 'Berlangsung') {
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak (403) - Skills',
        message:
          'Untuk kepentingan audit, transaksi yang sudah selesai atau dibatalkan terkunci dan tidak dapat dihapus.',
      });
    }

    await db.execute('DELETE FROM transaksi WHERE id = ?', [id]);
    req.setFlash('success', 'Data transaksi buatan Admin berhasil dihapus.');
    return res.redirect('/transaksi');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  index,
  showCreate,
  create,
  showEdit,
  update,
  batalkan,
  hapusRiwayatUser,
  setujui,
  tolak,
  selesai,
  destroy,
};
