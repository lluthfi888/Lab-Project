const db = require('../config/db');
const { generateKodeRuangan } = require('../utils/codeGenerator');

async function loadMasterRuangan() {
  const [fakultasList] = await db.execute('SELECT id, kode, nama FROM fakultas ORDER BY nama ASC');
  const [jenisRuanganList] = await db.execute('SELECT id, kode, nama FROM jenis_ruangan ORDER BY nama ASC');
  const [departemenList] = await db.execute('SELECT id, kode, nama FROM departemen ORDER BY nama ASC');
  const [lantaiList] = await db.execute('SELECT id, nama FROM lantai ORDER BY id ASC');
  return { fakultasList, jenisRuanganList, departemenList, lantaiList };
}

async function index(req, res, next) {
  try {
    const q = (req.query.q || '').trim();
    const fakultasId = (req.query.fakultas_id || '').trim();

    let sql = `
      SELECT
        r.id,
        r.kode_ruangan,
        r.nama_ruangan,
        r.penanggung_jawab,
        f.kode AS fakultas_kode,
        f.nama AS fakultas_nama,
        jr.kode AS jenis_kode,
        jr.nama AS jenis_nama,
        d.kode AS departemen_kode,
        d.nama AS departemen_nama,
        l.nama AS lantai_nama,
        COUNT(p.id) AS jumlah_perangkat
      FROM ruangan r
      INNER JOIN fakultas f ON r.fakultas_id = f.id
      INNER JOIN jenis_ruangan jr ON r.jenis_ruangan_id = jr.id
      INNER JOIN departemen d ON r.departemen_id = d.id
      INNER JOIN lantai l ON r.lantai_id = l.id
      LEFT JOIN perangkat p ON p.ruangan_id = r.id
      WHERE 1 = 1
    `;
    const params = [];

    if (q) {
      sql +=
        ' AND (r.kode_ruangan LIKE ? OR r.nama_ruangan LIKE ? OR f.nama LIKE ? OR d.nama LIKE ? OR r.penanggung_jawab LIKE ?)';
      const likeQ = `%${q}%`;
      params.push(likeQ, likeQ, likeQ, likeQ, likeQ);
    }

    if (fakultasId && !Number.isNaN(Number(fakultasId))) {
      sql += ' AND r.fakultas_id = ?';
      params.push(Number(fakultasId));
    }

    sql += ' GROUP BY r.id ORDER BY r.kode_ruangan ASC';

    const [ruanganList] = await db.execute(sql, params);
    const [fakultasList] = await db.execute('SELECT id, kode, nama FROM fakultas ORDER BY nama ASC');

    return res.render('ruangan/index', {
      title: 'Lokasi & Ruangan TI - Skills | Universitas Andalas',
      ruanganList,
      fakultasList,
      filters: { q, fakultas_id: fakultasId },
    });
  } catch (err) {
    return next(err);
  }
}

async function detail(req, res, next) {
  try {
    const id = Number(req.params.id);
    const [rows] = await db.execute(
      `SELECT
        r.*,
        f.kode AS fakultas_kode,
        f.nama AS fakultas_nama,
        jr.nama AS jenis_nama,
        d.kode AS departemen_kode,
        d.nama AS departemen_nama,
        l.nama AS lantai_nama
       FROM ruangan r
       INNER JOIN fakultas f ON r.fakultas_id = f.id
       INNER JOIN jenis_ruangan jr ON r.jenis_ruangan_id = jr.id
       INNER JOIN departemen d ON r.departemen_id = d.id
       INNER JOIN lantai l ON r.lantai_id = l.id
       WHERE r.id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).render('errors/404', { title: 'Ruangan Tidak Ditemukan - Skills' });
    }

    const [perangkatList] = await db.execute(
      `SELECT
        p.id,
        p.kode_aset,
        p.nama_perangkat,
        k.nama AS kategori_nama,
        p.kondisi,
        p.kuota,
        p.harga_per_hari,
        GREATEST(p.kuota - COALESCE(SUM(CASE WHEN t.status IN ('Diajukan', 'Berlangsung') THEN t.jumlah ELSE 0 END), 0), 0) AS kuota_tersedia
       FROM perangkat p
       INNER JOIN kategori_perangkat k ON p.kategori_id = k.id
       LEFT JOIN transaksi t ON t.perangkat_id = p.id
       WHERE p.ruangan_id = ?
       GROUP BY p.id
       ORDER BY p.kode_aset ASC`,
      [id]
    );

    return res.render('ruangan/detail', {
      title: `Detail Ruangan ${rows[0].kode_ruangan} - Skills`,
      ruangan: rows[0],
      perangkatList,
    });
  } catch (err) {
    return next(err);
  }
}

async function showCreate(req, res, next) {
  try {
    const master = await loadMasterRuangan();
    return res.render('ruangan/form', {
      title: 'Tambah Lokasi & Ruangan TI - Skills',
      mode: 'create',
      ruangan: {
        kode_ruangan: '',
        nama_ruangan: '',
        fakultas_id: '',
        jenis_ruangan_id: '',
        departemen_id: '',
        lantai_id: '',
        penanggung_jawab: '',
      },
      ...master,
    });
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const nama_ruangan = (req.body.nama_ruangan || '').trim();
    const fakultas_id = Number(req.body.fakultas_id);
    const jenis_ruangan_id = Number(req.body.jenis_ruangan_id);
    const departemen_id = Number(req.body.departemen_id);
    const lantai_id = Number(req.body.lantai_id);
    const penanggung_jawab = (req.body.penanggung_jawab || '').trim();

    if (!nama_ruangan || !fakultas_id || !jenis_ruangan_id || !departemen_id || !lantai_id || !penanggung_jawab) {
      req.setFlash('danger', 'Semua kolom lokasi & ruangan wajib diisi.');
      return res.redirect('/ruangan/tambah');
    }

    const kode_ruangan = await generateKodeRuangan(db, fakultas_id, jenis_ruangan_id, departemen_id);

    await db.execute(
      `INSERT INTO ruangan (kode_ruangan, nama_ruangan, fakultas_id, jenis_ruangan_id, departemen_id, lantai_id, penanggung_jawab)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [kode_ruangan, nama_ruangan, fakultas_id, jenis_ruangan_id, departemen_id, lantai_id, penanggung_jawab]
    );

    req.setFlash('success', `Ruangan "${nama_ruangan}" berhasil ditambahkan dengan kode otomatis ${kode_ruangan}.`);
    return res.redirect('/ruangan');
  } catch (err) {
    return next(err);
  }
}

async function showEdit(req, res, next) {
  try {
    const id = Number(req.params.id);
    const [rows] = await db.execute('SELECT * FROM ruangan WHERE id = ?', [id]);

    if (rows.length === 0) {
      return res.status(404).render('errors/404', { title: 'Ruangan Tidak Ditemukan - Skills' });
    }

    const master = await loadMasterRuangan();
    return res.render('ruangan/form', {
      title: `Edit Ruangan ${rows[0].kode_ruangan} - Skills`,
      mode: 'edit',
      ruangan: rows[0],
      ...master,
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  const id = Number(req.params.id);
  try {
    const [existingRows] = await db.execute('SELECT * FROM ruangan WHERE id = ?', [id]);
    if (existingRows.length === 0) {
      return res.status(404).render('errors/404', { title: 'Ruangan Tidak Ditemukan - Skills' });
    }
    const existing = existingRows[0];

    const nama_ruangan = (req.body.nama_ruangan || '').trim();
    const fakultas_id = Number(req.body.fakultas_id);
    const jenis_ruangan_id = Number(req.body.jenis_ruangan_id);
    const departemen_id = Number(req.body.departemen_id);
    const lantai_id = Number(req.body.lantai_id);
    const penanggung_jawab = (req.body.penanggung_jawab || '').trim();

    if (!nama_ruangan || !fakultas_id || !jenis_ruangan_id || !departemen_id || !lantai_id || !penanggung_jawab) {
      req.setFlash('danger', 'Semua kolom lokasi & ruangan wajib diisi.');
      return res.redirect(`/ruangan/${id}/edit`);
    }

    let kode_ruangan = existing.kode_ruangan;
    const prefixChanged =
      existing.fakultas_id !== fakultas_id ||
      existing.jenis_ruangan_id !== jenis_ruangan_id ||
      existing.departemen_id !== departemen_id;

    if (prefixChanged) {
      kode_ruangan = await generateKodeRuangan(db, fakultas_id, jenis_ruangan_id, departemen_id);
    }

    await db.execute(
      `UPDATE ruangan
       SET kode_ruangan = ?, nama_ruangan = ?, fakultas_id = ?, jenis_ruangan_id = ?, departemen_id = ?, lantai_id = ?, penanggung_jawab = ?
       WHERE id = ?`,
      [kode_ruangan, nama_ruangan, fakultas_id, jenis_ruangan_id, departemen_id, lantai_id, penanggung_jawab, id]
    );

    req.setFlash('success', `Data ruangan "${nama_ruangan}" (${kode_ruangan}) berhasil diperbarui.`);
    return res.redirect('/ruangan');
  } catch (err) {
    return next(err);
  }
}

async function destroy(req, res, next) {
  try {
    const id = Number(req.params.id);
    const [result] = await db.execute('DELETE FROM ruangan WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      req.setFlash('warning', 'Ruangan tidak ditemukan.');
      return res.redirect('/ruangan');
    }

    req.setFlash('success', 'Data ruangan berhasil dihapus.');
    return res.redirect('/ruangan');
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      req.setFlash(
        'danger',
        'Ruangan tidak dapat dihapus karena masih terdapat perangkat TI yang terdaftar di ruangan ini.'
      );
      return res.redirect('/ruangan');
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
