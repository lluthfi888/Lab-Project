const db = require('../config/db');
const { generateKodePerangkat } = require('../utils/codeGenerator');

const KONDISI_LIST = ['Baik', 'Rusak Ringan', 'Rusak Berat', 'Dalam Perbaikan'];

async function loadFormMaster() {
  const [kategoriList] = await db.execute(
    'SELECT id, kode, nama FROM kategori_perangkat ORDER BY nama ASC'
  );
  const [ruanganList] = await db.execute(
    `SELECT r.id, r.kode_ruangan, r.nama_ruangan, f.kode AS fakultas_kode, f.nama AS fakultas_nama
     FROM ruangan r
     INNER JOIN fakultas f ON r.fakultas_id = f.id
     ORDER BY r.kode_ruangan ASC`
  );
  const [fakultasList] = await db.execute('SELECT id, kode, nama FROM fakultas ORDER BY nama ASC');
  const [jenisRuanganList] = await db.execute('SELECT id, kode, nama FROM jenis_ruangan ORDER BY nama ASC');
  const [departemenList] = await db.execute('SELECT id, kode, nama FROM departemen ORDER BY nama ASC');
  const [lantaiList] = await db.execute('SELECT id, nama FROM lantai ORDER BY id ASC');

  return {
    kategoriList,
    ruanganList,
    fakultasList,
    jenisRuanganList,
    departemenList,
    lantaiList,
  };
}

async function index(req, res, next) {
  try {
    const q = (req.query.q || '').trim();
    const kategoriId = (req.query.kategori_id || '').trim();
    const kondisi = (req.query.kondisi || '').trim();
    const ruanganId = (req.query.ruangan_id || '').trim();

    let sql = `
      SELECT
        p.id,
        p.kode_aset,
        p.nama_perangkat,
        p.spesifikasi,
        p.kondisi,
        p.kuota,
        p.harga_per_hari,
        p.ruangan_id,
        k.kode AS kategori_kode,
        k.nama AS kategori_nama,
        r.kode_ruangan,
        r.nama_ruangan,
        f.kode AS fakultas_kode,
        f.nama AS fakultas_nama,
        l.nama AS lantai_nama,
        COALESCE(SUM(CASE WHEN t.status IN ('Diajukan', 'Berlangsung') THEN t.jumlah ELSE 0 END), 0) AS sedang_dipakai,
        GREATEST(p.kuota - COALESCE(SUM(CASE WHEN t.status IN ('Diajukan', 'Berlangsung') THEN t.jumlah ELSE 0 END), 0), 0) AS kuota_tersedia
      FROM perangkat p
      INNER JOIN kategori_perangkat k ON p.kategori_id = k.id
      INNER JOIN ruangan r ON p.ruangan_id = r.id
      INNER JOIN fakultas f ON r.fakultas_id = f.id
      INNER JOIN lantai l ON r.lantai_id = l.id
      LEFT JOIN transaksi t ON t.perangkat_id = p.id
      WHERE 1 = 1
    `;
    const params = [];

    if (q) {
      sql += ' AND (p.kode_aset LIKE ? OR p.nama_perangkat LIKE ? OR p.spesifikasi LIKE ?)';
      const likeQ = `%${q}%`;
      params.push(likeQ, likeQ, likeQ);
    }

    if (kategoriId && !Number.isNaN(Number(kategoriId))) {
      sql += ' AND p.kategori_id = ?';
      params.push(Number(kategoriId));
    }

    if (kondisi && KONDISI_LIST.includes(kondisi)) {
      sql += ' AND p.kondisi = ?';
      params.push(kondisi);
    }

    if (ruanganId && !Number.isNaN(Number(ruanganId))) {
      sql += ' AND p.ruangan_id = ?';
      params.push(Number(ruanganId));
    }

    sql += ' GROUP BY p.id ORDER BY p.kode_aset ASC';

    const [perangkatList] = await db.execute(sql, params);
    const [kategoriList] = await db.execute('SELECT id, kode, nama FROM kategori_perangkat ORDER BY nama ASC');
    const [ruanganList] = await db.execute(
      'SELECT id, kode_ruangan, nama_ruangan FROM ruangan ORDER BY kode_ruangan ASC'
    );

    return res.render('perangkat/index', {
      title: 'Perangkat Infrastruktur TI - Skills | Universitas Andalas',
      perangkatList,
      kategoriList,
      ruanganList,
      kondisiList: KONDISI_LIST,
      filters: { q, kategori_id: kategoriId, kondisi, ruangan_id: ruanganId },
    });
  } catch (err) {
    return next(err);
  }
}

async function detail(req, res, next) {
  try {
    const id = Number(req.params.id);
    const currentUser = req.session.user;

    const [rows] = await db.execute(
      `SELECT
        p.*,
        k.kode AS kategori_kode,
        k.nama AS kategori_nama,
        r.kode_ruangan,
        r.nama_ruangan,
        r.penanggung_jawab,
        f.kode AS fakultas_kode,
        f.nama AS fakultas_nama,
        d.nama AS departemen_nama,
        l.nama AS lantai_nama,
        COALESCE(SUM(CASE WHEN t.status IN ('Diajukan', 'Berlangsung') THEN t.jumlah ELSE 0 END), 0) AS sedang_dipakai,
        GREATEST(p.kuota - COALESCE(SUM(CASE WHEN t.status IN ('Diajukan', 'Berlangsung') THEN t.jumlah ELSE 0 END), 0), 0) AS kuota_tersedia
       FROM perangkat p
       INNER JOIN kategori_perangkat k ON p.kategori_id = k.id
       INNER JOIN ruangan r ON p.ruangan_id = r.id
       INNER JOIN fakultas f ON r.fakultas_id = f.id
       INNER JOIN departemen d ON r.departemen_id = d.id
       INNER JOIN lantai l ON r.lantai_id = l.id
       LEFT JOIN transaksi t ON t.perangkat_id = p.id
       WHERE p.id = ?
       GROUP BY p.id`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).render('errors/404', { title: 'Perangkat Tidak Ditemukan - Skills' });
    }

    let trxSql = `
      SELECT t.*, u.nama_lengkap AS nama_akun
      FROM transaksi t
      INNER JOIN users u ON t.user_id = u.id
      WHERE t.perangkat_id = ?
    `;
    const trxParams = [id];

    if (currentUser.role !== 'admin') {
      trxSql += ' AND t.user_id = ? AND t.hidden_by_user = 0';
      trxParams.push(currentUser.id);
    }

    trxSql += ' ORDER BY t.tanggal_mulai DESC, t.id DESC';
    const [riwayatTransaksi] = await db.execute(trxSql, trxParams);

    return res.render('perangkat/detail', {
      title: `Detail Perangkat ${rows[0].kode_aset} - Skills`,
      perangkat: rows[0],
      riwayatTransaksi,
    });
  } catch (err) {
    return next(err);
  }
}

async function showCreate(req, res, next) {
  try {
    const master = await loadFormMaster();
    return res.render('perangkat/form', {
      title: 'Tambah Perangkat TI - Skills',
      mode: 'create',
      perangkat: {
        kode_aset: '',
        nama_perangkat: '',
        kategori_id: '',
        spesifikasi: '',
        kondisi: 'Baik',
        kuota: 1,
        harga_per_hari: 25000,
        ruangan_id: '',
      },
      kondisiList: KONDISI_LIST,
      ...master,
    });
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const nama_perangkat = (req.body.nama_perangkat || '').trim();
    const kategori_id = Number(req.body.kategori_id);
    const spesifikasi = (req.body.spesifikasi || '').trim();
    const kondisi = (req.body.kondisi || '').trim();
    const kuota = Number(req.body.kuota);
    const harga_per_hari = Number(req.body.harga_per_hari);
    const ruangan_id = Number(req.body.ruangan_id);

    if (
      !nama_perangkat ||
      !Number.isInteger(kategori_id) ||
      kategori_id < 1 ||
      !spesifikasi ||
      !KONDISI_LIST.includes(kondisi) ||
      !Number.isInteger(ruangan_id) ||
      ruangan_id < 1 ||
      !Number.isInteger(kuota) ||
      kuota < 1 ||
      !Number.isInteger(harga_per_hari) ||
      harga_per_hari < 0
    ) {
      req.setFlash(
        'danger',
        'Semua kolom perangkat wajib diisi dengan data yang valid (kuota & harga harus bilangan bulat, kuota minimal 1).'
      );
      return res.redirect('/perangkat/tambah');
    }

    const kode_aset = await generateKodePerangkat(db, ruangan_id, kategori_id);

    await db.execute(
      `INSERT INTO perangkat (kode_aset, nama_perangkat, kategori_id, spesifikasi, kondisi, kuota, harga_per_hari, ruangan_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [kode_aset, nama_perangkat, kategori_id, spesifikasi, kondisi, kuota, harga_per_hari, ruangan_id]
    );

    req.setFlash('success', `Perangkat "${nama_perangkat}" berhasil ditambahkan dengan kode otomatis ${kode_aset}.`);
    return res.redirect('/perangkat');
  } catch (err) {
    return next(err);
  }
}

async function showEdit(req, res, next) {
  try {
    const id = Number(req.params.id);
    const [rows] = await db.execute('SELECT * FROM perangkat WHERE id = ?', [id]);

    if (rows.length === 0) {
      return res.status(404).render('errors/404', { title: 'Perangkat Tidak Ditemukan - Skills' });
    }

    const master = await loadFormMaster();
    return res.render('perangkat/form', {
      title: `Edit Perangkat ${rows[0].kode_aset} - Skills`,
      mode: 'edit',
      perangkat: rows[0],
      kondisiList: KONDISI_LIST,
      ...master,
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  const id = Number(req.params.id);
  try {
    const [existingRows] = await db.execute(
      `SELECT p.*, r.fakultas_id
       FROM perangkat p
       INNER JOIN ruangan r ON p.ruangan_id = r.id
       WHERE p.id = ?`,
      [id]
    );

    if (existingRows.length === 0) {
      return res.status(404).render('errors/404', { title: 'Perangkat Tidak Ditemukan - Skills' });
    }
    const existing = existingRows[0];

    const nama_perangkat = (req.body.nama_perangkat || '').trim();
    const kategori_id = Number(req.body.kategori_id);
    const spesifikasi = (req.body.spesifikasi || '').trim();
    const kondisi = (req.body.kondisi || '').trim();
    const kuota = Number(req.body.kuota);
    const harga_per_hari = Number(req.body.harga_per_hari);
    const ruangan_id = Number(req.body.ruangan_id);

    if (
      !nama_perangkat ||
      !Number.isInteger(kategori_id) ||
      kategori_id < 1 ||
      !spesifikasi ||
      !KONDISI_LIST.includes(kondisi) ||
      !Number.isInteger(ruangan_id) ||
      ruangan_id < 1 ||
      !Number.isInteger(kuota) ||
      kuota < 1 ||
      !Number.isInteger(harga_per_hari) ||
      harga_per_hari < 0
    ) {
      req.setFlash(
        'danger',
        'Semua kolom perangkat wajib diisi dengan data yang valid (kuota & harga harus bilangan bulat, kuota minimal 1).'
      );
      return res.redirect(`/perangkat/${id}/edit`);
    }

    const [[usageRow]] = await db.execute(
      `SELECT COALESCE(SUM(jumlah), 0) AS dipakai FROM transaksi WHERE perangkat_id = ? AND status IN ('Diajukan', 'Berlangsung')`,
      [id]
    );
    if (kuota < usageRow.dipakai) {
      req.setFlash(
        'danger',
        `Kuota tidak boleh kurang dari jumlah unit yang sedang dipinjam/diajukan (${usageRow.dipakai} unit).`
      );
      return res.redirect(`/perangkat/${id}/edit`);
    }

    const [[newRuang]] = await db.execute('SELECT fakultas_id FROM ruangan WHERE id = ?', [ruangan_id]);
    let kode_aset = existing.kode_aset;
    if (
      (newRuang && newRuang.fakultas_id !== existing.fakultas_id) ||
      kategori_id !== existing.kategori_id
    ) {
      kode_aset = await generateKodePerangkat(db, ruangan_id, kategori_id);
    }

    await db.execute(
      `UPDATE perangkat
       SET kode_aset = ?, nama_perangkat = ?, kategori_id = ?, spesifikasi = ?, kondisi = ?, kuota = ?, harga_per_hari = ?, ruangan_id = ?
       WHERE id = ?`,
      [kode_aset, nama_perangkat, kategori_id, spesifikasi, kondisi, kuota, harga_per_hari, ruangan_id, id]
    );

    req.setFlash('success', `Data perangkat "${nama_perangkat}" (${kode_aset}) berhasil diperbarui.`);
    return res.redirect('/perangkat');
  } catch (err) {
    return next(err);
  }
}

async function destroy(req, res, next) {
  try {
    const id = Number(req.params.id);
    const [result] = await db.execute('DELETE FROM perangkat WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      req.setFlash('warning', 'Perangkat tidak ditemukan.');
      return res.redirect('/perangkat');
    }

    req.setFlash('success', 'Data perangkat berhasil dihapus.');
    return res.redirect('/perangkat');
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      req.setFlash(
        'danger',
        'Perangkat tidak dapat dihapus karena masih memiliki riwayat transaksi peminjaman atau pemeliharaan.'
      );
      return res.redirect('/perangkat');
    }
    return next(err);
  }
}

module.exports = {
  index,
  detail,
  showCreate,
  create,
  showEdit,
  update,
  destroy,
};
