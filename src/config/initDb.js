const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
require('dotenv').config();

const DB_NAME = process.env.DB_NAME || 'db_inventaris_tkiti';
if (!/^[a-zA-Z0-9_]+$/.test(DB_NAME)) {
  throw new Error('Nama database tidak valid.');
}

async function initDatabase() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: false,
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${DB_NAME}\``);

    // 1. users
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL UNIQUE,
        nama_lengkap VARCHAR(120) NOT NULL,
        email VARCHAR(120) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role ENUM('admin', 'user') NOT NULL DEFAULT 'user',
        failed_login_attempts INT NOT NULL DEFAULT 0,
        locked_until DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Migrasi otomatis kolom brute-force lockout bila database sudah ada sebelumnya
    const [colAttempts] = await connection.query("SHOW COLUMNS FROM users LIKE 'failed_login_attempts'");
    if (colAttempts.length === 0) {
      await connection.query(
        'ALTER TABLE users ADD COLUMN failed_login_attempts INT NOT NULL DEFAULT 0 AFTER role'
      );
    }
    const [colLocked] = await connection.query("SHOW COLUMNS FROM users LIKE 'locked_until'");
    if (colLocked.length === 0) {
      await connection.query(
        'ALTER TABLE users ADD COLUMN locked_until DATETIME NULL AFTER failed_login_attempts'
      );
    }

    // 2. fakultas
    await connection.query(`
      CREATE TABLE IF NOT EXISTS fakultas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode VARCHAR(20) NOT NULL UNIQUE,
        nama VARCHAR(150) NOT NULL UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 3. jenis_ruangan
    await connection.query(`
      CREATE TABLE IF NOT EXISTS jenis_ruangan (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode VARCHAR(20) NOT NULL UNIQUE,
        nama VARCHAR(100) NOT NULL UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 4. departemen
    await connection.query(`
      CREATE TABLE IF NOT EXISTS departemen (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode VARCHAR(20) NOT NULL UNIQUE,
        nama VARCHAR(150) NOT NULL UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 5. lantai
    await connection.query(`
      CREATE TABLE IF NOT EXISTS lantai (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama VARCHAR(50) NOT NULL UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 6. kategori_perangkat
    await connection.query(`
      CREATE TABLE IF NOT EXISTS kategori_perangkat (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode VARCHAR(20) NOT NULL UNIQUE,
        nama VARCHAR(100) NOT NULL UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 7. ruangan
    await connection.query(`
      CREATE TABLE IF NOT EXISTS ruangan (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode_ruangan VARCHAR(50) NOT NULL UNIQUE,
        nama_ruangan VARCHAR(150) NOT NULL,
        fakultas_id INT NOT NULL,
        jenis_ruangan_id INT NOT NULL,
        departemen_id INT NOT NULL,
        lantai_id INT NOT NULL,
        penanggung_jawab VARCHAR(120) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_ruangan_fakultas FOREIGN KEY (fakultas_id) REFERENCES fakultas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT fk_ruangan_jenis FOREIGN KEY (jenis_ruangan_id) REFERENCES jenis_ruangan(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT fk_ruangan_departemen FOREIGN KEY (departemen_id) REFERENCES departemen(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT fk_ruangan_lantai FOREIGN KEY (lantai_id) REFERENCES lantai(id) ON UPDATE CASCADE ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 8. perangkat
    await connection.query(`
      CREATE TABLE IF NOT EXISTS perangkat (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode_aset VARCHAR(50) NOT NULL UNIQUE,
        nama_perangkat VARCHAR(150) NOT NULL,
        kategori_id INT NOT NULL,
        spesifikasi TEXT NOT NULL,
        kondisi ENUM('Baik', 'Rusak Ringan', 'Rusak Berat', 'Dalam Perbaikan') NOT NULL DEFAULT 'Baik',
        kuota INT NOT NULL DEFAULT 1,
        harga_per_hari INT NOT NULL DEFAULT 0,
        ruangan_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_perangkat_kategori FOREIGN KEY (kategori_id) REFERENCES kategori_perangkat(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT fk_perangkat_ruangan FOREIGN KEY (ruangan_id) REFERENCES ruangan(id) ON UPDATE CASCADE ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 9. transaksi
    await connection.query(`
      CREATE TABLE IF NOT EXISTS transaksi (
        id INT AUTO_INCREMENT PRIMARY KEY,
        perangkat_id INT NOT NULL,
        user_id INT NOT NULL,
        nama_peminjam_teknisi VARCHAR(120) NOT NULL,
        jenis_aktivitas ENUM('Peminjaman', 'Pemeliharaan') NOT NULL,
        jumlah INT NOT NULL DEFAULT 1,
        tanggal_mulai DATE NOT NULL,
        tanggal_selesai DATE NULL,
        lama_hari INT NOT NULL DEFAULT 1,
        harga_per_hari INT NOT NULL DEFAULT 0,
        total_biaya INT NOT NULL DEFAULT 0,
        status ENUM('Diajukan', 'Berlangsung', 'Selesai', 'Dibatalkan', 'Ditolak') NOT NULL DEFAULT 'Diajukan',
        keterangan TEXT NULL,
        hidden_by_user TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_transaksi_perangkat FOREIGN KEY (perangkat_id) REFERENCES perangkat(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT fk_transaksi_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Seed users
    const [[{ total: userTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM users');
    if (userTotal === 0) {
      const adminHash = await bcrypt.hash('admin123', 10);
      const userHash = await bcrypt.hash('user123', 10);
      await connection.query(
        `INSERT INTO users (username, nama_lengkap, email, password_hash, role) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)`,
        [
          'admin',
          'Administrator DTI Unand',
          'admin@unand.ac.id',
          adminHash,
          'admin',
          'user',
          'Budi Santoso',
          'budi.santoso@student.unand.ac.id',
          userHash,
          'user',
        ]
      );
    }

    // Seed fakultas
    const [[{ total: fakTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM fakultas');
    if (fakTotal === 0) {
      await connection.query(`INSERT INTO fakultas (kode, nama) VALUES ?`, [[
        ['DTI', 'Direktorat Teknologi Informasi (DTI)'],
        ['FTI', 'Fakultas Teknologi Informasi'],
        ['FT', 'Fakultas Teknik'],
        ['FMIPA', 'Fakultas Matematika dan Ilmu Pengetahuan Alam'],
        ['FEB', 'Fakultas Ekonomi dan Bisnis'],
      ]]);
    }

    // Seed jenis_ruangan
    const [[{ total: jenisTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM jenis_ruangan');
    if (jenisTotal === 0) {
      await connection.query(`INSERT INTO jenis_ruangan (kode, nama) VALUES ?`, [[
        ['SRV', 'Ruang Server'],
        ['NOC', 'Ruang NOC'],
        ['LAB', 'Laboratorium'],
        ['RKM', 'Ruang Komputasi'],
      ]]);
    }

    // Seed departemen
    const [[{ total: deptTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM departemen');
    if (deptTotal === 0) {
      await connection.query(`INSERT INTO departemen (kode, nama) VALUES ?`, [[
        ['INFRA', 'Infrastruktur TI & Jaringan (DTI)'],
        ['SI', 'Sistem Informasi'],
        ['TK', 'Teknik Komputer'],
        ['IF', 'Informatika'],
        ['TE', 'Teknik Elektro'],
      ]]);
    }

    // Seed lantai
    const [[{ total: lantaiTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM lantai');
    if (lantaiTotal === 0) {
      await connection.query(`INSERT INTO lantai (nama) VALUES ?`, [[
        ['Lantai 1'],
        ['Lantai 2'],
        ['Lantai 3'],
        ['Lantai 4'],
      ]]);
    }

    // Seed kategori_perangkat (tanpa 'Lainnya')
    const [[{ total: katTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM kategori_perangkat');
    if (katTotal === 0) {
      await connection.query(`INSERT INTO kategori_perangkat (kode, nama) VALUES ?`, [[
        ['SRV', 'Server'],
        ['SWT', 'Switch'],
        ['RTR', 'Router'],
        ['PCL', 'PC Lab'],
        ['AP', 'Access Point'],
        ['UPS', 'UPS'],
        ['FWL', 'Firewall'],
      ]]);
    }

    // Seed ruangan
    const [[{ total: ruangTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM ruangan');
    if (ruangTotal === 0) {
      const [fakRows] = await connection.query('SELECT id, kode FROM fakultas');
      const [jenisRows] = await connection.query('SELECT id, kode FROM jenis_ruangan');
      const [deptRows] = await connection.query('SELECT id, kode FROM departemen');
      const [lantaiRows] = await connection.query('SELECT id, nama FROM lantai');

      const fakMap = Object.fromEntries(fakRows.map((r) => [r.kode, r.id]));
      const jenisMap = Object.fromEntries(jenisRows.map((r) => [r.kode, r.id]));
      const deptMap = Object.fromEntries(deptRows.map((r) => [r.kode, r.id]));
      const lantaiMap = Object.fromEntries(lantaiRows.map((r) => [r.nama, r.id]));

      await connection.query(
        `INSERT INTO ruangan (kode_ruangan, nama_ruangan, fakultas_id, jenis_ruangan_id, departemen_id, lantai_id, penanggung_jawab) VALUES ?`,
        [[
          ['DTI-SRV-INFRA-01', 'Ruang Server Data Center Unand', fakMap['DTI'], jenisMap['SRV'], deptMap['INFRA'], lantaiMap['Lantai 1'], 'Ir. Hendra Wijaya, M.Kom.'],
          ['DTI-NOC-INFRA-01', 'Ruang NOC & Jaringan Kampus', fakMap['DTI'], jenisMap['NOC'], deptMap['INFRA'], lantaiMap['Lantai 2'], 'Andi Pratama, S.Kom.'],
          ['FTI-LAB-SI-01', 'Lab Enterprise & Basis Data SI', fakMap['FTI'], jenisMap['LAB'], deptMap['SI'], lantaiMap['Lantai 2'], 'Dr. Siti Aminah, M.T.'],
          ['FTI-LAB-TK-01', 'Lab Jaringan & Sistem Tertanam', fakMap['FTI'], jenisMap['LAB'], deptMap['TK'], lantaiMap['Lantai 3'], 'Rizky Ramadhan, M.Kom.'],
          ['FT-LAB-TE-01', 'Lab Telekomunikasi & Jaringan', fakMap['FT'], jenisMap['LAB'], deptMap['TE'], lantaiMap['Lantai 2'], 'Dewi Lestari, M.Sc.'],
        ]]
      );
    }

    // Seed perangkat
    const [[{ total: perangkatTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM perangkat');
    if (perangkatTotal === 0) {
      const [ruangRows] = await connection.query('SELECT id, kode_ruangan FROM ruangan');
      const [katRows] = await connection.query('SELECT id, kode FROM kategori_perangkat');
      const ruangMap = Object.fromEntries(ruangRows.map((r) => [r.kode_ruangan, r.id]));
      const katMap = Object.fromEntries(katRows.map((k) => [k.kode, k.id]));

      await connection.query(
        `INSERT INTO perangkat (kode_aset, nama_perangkat, kategori_id, spesifikasi, kondisi, kuota, harga_per_hari, ruangan_id) VALUES ?`,
        [[
          ['DTI-SRV-001', 'Dell PowerEdge R750 Rack Server', katMap['SRV'], 'Dual Intel Xeon Silver 4314, RAM 128GB DDR4 ECC, 4x 1.92TB NVMe SSD RAID 10', 'Baik', 2, 150000, ruangMap['DTI-SRV-INFRA-01']],
          ['DTI-SRV-002', 'HPE ProLiant DL380 Gen10', katMap['SRV'], 'Intel Xeon Gold 5218, RAM 64GB DDR4 ECC, 4x 2.4TB SAS 10K HDD, iLO 5', 'Baik', 2, 125000, ruangMap['DTI-SRV-INFRA-01']],
          ['DTI-SWT-001', 'Cisco Catalyst 2960-X 48-Port', katMap['SWT'], '48x Gigabit Ethernet RJ45, 4x 1G SFP Uplink, Managed Layer 2 Switch', 'Baik', 4, 35000, ruangMap['DTI-NOC-INFRA-01']],
          ['DTI-RTR-001', 'MikroTik Cloud Core Router CCR1036', katMap['RTR'], '36-Core Tilera CPU, RAM 4GB, 8x Gigabit Ethernet, 2x SFP+ 10G, RouterOS v7', 'Dalam Perbaikan', 2, 45000, ruangMap['DTI-NOC-INFRA-01']],
          ['FTI-PCL-001', 'Lenovo ThinkCentre M70q Workstation', katMap['PCL'], 'Intel Core i7-12700T, RAM 16GB DDR4, SSD 512GB NVMe, Monitor 24 Inch FHD', 'Baik', 10, 25000, ruangMap['FTI-LAB-SI-01']],
          ['FTI-AP-001', 'Ubiquiti UniFi U6 Pro Access Point', katMap['AP'], 'Wi-Fi 6 Dual-Band (2.4GHz & 5GHz), 5.3 Gbps Aggregate Throughput, PoE+', 'Rusak Ringan', 3, 20000, ruangMap['FTI-LAB-TK-01']],
          ['FT-FWL-001', 'Fortinet FortiGate 100F', katMap['FWL'], '20 Gbps Firewall Throughput, 1 Gbps Threat Protection, 18x GE RJ45, 4x GE SFP', 'Baik', 1, 75000, ruangMap['FT-LAB-TE-01']],
          ['DTI-UPS-001', 'APC Smart-UPS 3000VA Rackmount', katMap['UPS'], '3000VA / 2700W, Output 230V Pure Sine Wave, LCD Status, NMC', 'Baik', 3, 50000, ruangMap['DTI-SRV-INFRA-01']],
        ]]
      );
    }

    // Seed transaksi
    const [[{ total: trxTotal }]] = await connection.query('SELECT COUNT(*) AS total FROM transaksi');
    if (trxTotal === 0) {
      const [userRows] = await connection.query('SELECT id, username FROM users');
      const [perangkatRows] = await connection.query('SELECT id, kode_aset, harga_per_hari FROM perangkat');
      const userMap = Object.fromEntries(userRows.map((u) => [u.username, u.id]));
      const perangkatMap = Object.fromEntries(perangkatRows.map((p) => [p.kode_aset, p]));

      await connection.query(
        `INSERT INTO transaksi
          (perangkat_id, user_id, nama_peminjam_teknisi, jenis_aktivitas, jumlah, tanggal_mulai, tanggal_selesai, lama_hari, harga_per_hari, total_biaya, status, keterangan, hidden_by_user)
         VALUES ?`,
        [[
          [perangkatMap['FTI-PCL-001'].id, userMap['user'], 'Budi Santoso', 'Peminjaman', 2, '2026-12-16', '2026-12-19', 4, 25000, 200000, 'Berlangsung', 'Praktikum pemodelan basis data di Lab SI.', 0],
          [perangkatMap['FTI-AP-001'].id, userMap['user'], 'Budi Santoso', 'Peminjaman', 1, '2026-12-19', '2026-12-21', 3, 20000, 60000, 'Diajukan', 'Uji coba jaringan nirkabel untuk kegiatan seminar FTI.', 0],
          [perangkatMap['DTI-SWT-001'].id, userMap['user'], 'Budi Santoso', 'Peminjaman', 1, '2026-12-01', '2026-12-05', 5, 35000, 175000, 'Selesai', 'Simulasi konfigurasi VLAN untuk tugas akhir.', 0],
          [perangkatMap['DTI-RTR-001'].id, userMap['admin'], 'Andi Pratama (Teknisi DTI)', 'Pemeliharaan', 1, '2026-12-17', '2026-12-20', 4, 0, 0, 'Berlangsung', 'Penggantian modul SFP+ dan pembaruan firmware RouterOS.', 0],
          [perangkatMap['DTI-SRV-001'].id, userMap['admin'], 'Hendra Wijaya (Admin DTI)', 'Pemeliharaan', 1, '2026-12-10', '2026-12-11', 2, 0, 0, 'Selesai', 'Pembersihan berkala, pengecekan status RAID, dan update BIOS.', 0],
        ]]
      );
    }

    console.log(`[DB] Inisialisasi database Skills ("${DB_NAME}") selesai.`);
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  initDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB] Gagal menginisialisasi database:', err);
      process.exit(1);
    });
}

module.exports = { initDatabase };
