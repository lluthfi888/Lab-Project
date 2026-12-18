const db = require('../config/db');
const { generateKodeRuangan } = require('../utils/codeGenerator');

function cleanKode(str) {
  return String(str || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

async function createKategori(req, res) {
  try {
    const nama = (req.body.nama || '').trim();
    const kode = cleanKode(req.body.kode);

    if (!nama || !kode) {
      return res.status(400).json({ error: 'Nama kategori dan singkatan/kode wajib diisi.' });
    }
    if (nama.toLowerCase() === 'lainnya') {
      return res.status(400).json({ error: 'Nama kategori "Lainnya" tidak diperbolehkan.' });
    }

    const [result] = await db.execute(
      'INSERT INTO kategori_perangkat (kode, nama) VALUES (?, ?)',
      [kode, nama]
    );
    return res.status(201).json({
      data: { id: result.insertId, kode, nama },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Nama atau kode kategori sudah terdaftar.' });
    }
    console.error('[MASTER KATEGORI]', err);
    return res.status(500).json({ error: 'Gagal menyimpan kategori baru.' });
  }
}

async function createFakultas(req, res) {
  try {
    const nama = (req.body.nama || '').trim();
    const kode = cleanKode(req.body.kode);

    if (!nama || !kode) {
      return res.status(400).json({ error: 'Nama fakultas/unit dan singkatan wajib diisi.' });
    }

    const [result] = await db.execute('INSERT INTO fakultas (kode, nama) VALUES (?, ?)', [kode, nama]);
    return res.status(201).json({
      data: { id: result.insertId, kode, nama },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Fakultas atau singkatan sudah terdaftar.' });
    }
    console.error('[MASTER FAKULTAS]', err);
    return res.status(500).json({ error: 'Gagal menyimpan fakultas baru.' });
  }
}

async function createJenisRuangan(req, res) {
  try {
    const nama = (req.body.nama || '').trim();
    const kode = cleanKode(req.body.kode);

    if (!nama || !kode) {
      return res.status(400).json({ error: 'Nama jenis ruangan dan singkatan wajib diisi.' });
    }

    const [result] = await db.execute('INSERT INTO jenis_ruangan (kode, nama) VALUES (?, ?)', [kode, nama]);
    return res.status(201).json({
      data: { id: result.insertId, kode, nama },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Jenis ruangan atau singkatan sudah terdaftar.' });
    }
    console.error('[MASTER JENIS RUANGAN]', err);
    return res.status(500).json({ error: 'Gagal menyimpan jenis ruangan baru.' });
  }
}

async function createDepartemen(req, res) {
  try {
    const nama = (req.body.nama || '').trim();
    const kode = cleanKode(req.body.kode);

    if (!nama || !kode) {
      return res.status(400).json({ error: 'Nama departemen/unit dan singkatan wajib diisi.' });
    }

    const [result] = await db.execute('INSERT INTO departemen (kode, nama) VALUES (?, ?)', [kode, nama]);
    return res.status(201).json({
      data: { id: result.insertId, kode, nama },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Departemen atau singkatan sudah terdaftar.' });
    }
    console.error('[MASTER DEPARTEMEN]', err);
    return res.status(500).json({ error: 'Gagal menyimpan departemen baru.' });
  }
}

async function createLantai(req, res) {
  try {
    const nama = (req.body.nama || '').trim();
    if (!nama) {
      return res.status(400).json({ error: 'Nama lantai wajib diisi.' });
    }
    if (nama.toLowerCase() === 'lainnya') {
      return res.status(400).json({ error: 'Opsi lantai "Lainnya" tidak diperbolehkan.' });
    }

    const [result] = await db.execute('INSERT INTO lantai (nama) VALUES (?)', [nama]);
    return res.status(201).json({
      data: { id: result.insertId, nama },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Lantai tersebut sudah terdaftar.' });
    }
    console.error('[MASTER LANTAI]', err);
    return res.status(500).json({ error: 'Gagal menyimpan lantai baru.' });
  }
}

async function createRuanganApi(req, res) {
  try {
    const nama_ruangan = (req.body.nama_ruangan || '').trim();
    const fakultas_id = Number(req.body.fakultas_id);
    const jenis_ruangan_id = Number(req.body.jenis_ruangan_id);
    const departemen_id = Number(req.body.departemen_id);
    const lantai_id = Number(req.body.lantai_id);
    const penanggung_jawab = (req.body.penanggung_jawab || '').trim();

    if (!nama_ruangan || !fakultas_id || !jenis_ruangan_id || !departemen_id || !lantai_id || !penanggung_jawab) {
      return res.status(400).json({ error: 'Semua kolom lokasi ruangan wajib diisi.' });
    }

    const kode_ruangan = await generateKodeRuangan(db, fakultas_id, jenis_ruangan_id, departemen_id);

    const [result] = await db.execute(
      `INSERT INTO ruangan (kode_ruangan, nama_ruangan, fakultas_id, jenis_ruangan_id, departemen_id, lantai_id, penanggung_jawab)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [kode_ruangan, nama_ruangan, fakultas_id, jenis_ruangan_id, departemen_id, lantai_id, penanggung_jawab]
    );

    const [[fak]] = await db.execute('SELECT kode, nama FROM fakultas WHERE id = ?', [fakultas_id]);

    return res.status(201).json({
      data: {
        id: result.insertId,
        kode_ruangan,
        nama_ruangan,
        fakultas_kode: fak ? fak.kode : '',
        fakultas_nama: fak ? fak.nama : '',
      },
    });
  } catch (err) {
    console.error('[MASTER RUANGAN]', err);
    return res.status(500).json({ error: 'Gagal menambahkan lokasi ruangan baru.' });
  }
}

module.exports = {
  createKategori,
  createFakultas,
  createJenisRuangan,
  createDepartemen,
  createLantai,
  createRuanganApi,
};
