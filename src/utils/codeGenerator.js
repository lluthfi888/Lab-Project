function extractNextSequence(rows, column, prefix, padLength) {
  let maxNum = 0;
  for (const row of rows) {
    const val = String(row[column] || '');
    if (val.startsWith(prefix)) {
      const suffix = val.slice(prefix.length);
      const parsed = parseInt(suffix, 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(padLength, '0')}`;
}

async function generateKodeRuangan(conn, fakultasId, jenisRuanganId, departemenId) {
  const [[fak]] = await conn.execute('SELECT kode FROM fakultas WHERE id = ?', [fakultasId]);
  const [[jenis]] = await conn.execute('SELECT kode FROM jenis_ruangan WHERE id = ?', [jenisRuanganId]);
  const [[dept]] = await conn.execute('SELECT kode FROM departemen WHERE id = ?', [departemenId]);

  if (!fak || !jenis || !dept) {
    throw new Error('Data Fakultas, Jenis Ruangan, atau Departemen tidak valid.');
  }

  const prefix = `${fak.kode}-${jenis.kode}-${dept.kode}-`;
  const [rows] = await conn.execute('SELECT kode_ruangan FROM ruangan WHERE kode_ruangan LIKE ?', [`${prefix}%`]);
  return extractNextSequence(rows, 'kode_ruangan', prefix, 2);
}

async function generateKodePerangkat(conn, ruanganId, kategoriId) {
  const [[ruangan]] = await conn.execute(
    `SELECT f.kode AS fakultas_kode
     FROM ruangan r
     INNER JOIN fakultas f ON r.fakultas_id = f.id
     WHERE r.id = ?`,
    [ruanganId]
  );
  const [[kat]] = await conn.execute('SELECT kode FROM kategori_perangkat WHERE id = ?', [kategoriId]);

  if (!ruangan || !kat) {
    throw new Error('Data Ruangan atau Kategori Perangkat tidak valid.');
  }

  const prefix = `${ruangan.fakultas_kode}-${kat.kode}-`;
  const [rows] = await conn.execute('SELECT kode_aset FROM perangkat WHERE kode_aset LIKE ?', [`${prefix}%`]);
  return extractNextSequence(rows, 'kode_aset', prefix, 3);
}

function hitungLamaHari(tanggalMulai, tanggalSelesai) {
  if (!tanggalMulai || !tanggalSelesai) return 1;
  const start = new Date(`${String(tanggalMulai).split('T')[0]}T00:00:00`);
  const end = new Date(`${String(tanggalSelesai).split('T')[0]}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diffMs = end.getTime() - start.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
  return days < 1 ? 1 : days;
}

function getTodayDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

module.exports = {
  generateKodeRuangan,
  generateKodePerangkat,
  hitungLamaHari,
  getTodayDate,
};
