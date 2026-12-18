-- =============================================================================
-- Skills - Sistem Informasi Inventaris Infrastruktur TI Universitas Andalas
-- Database: db_inventaris_tkiti
-- Engine  : MySQL 8.0+ / MariaDB 10.4+ (InnoDB, utf8mb4)
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `db_inventaris_tkiti`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `db_inventaris_tkiti`;

-- 1. Tabel users
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `nama_lengkap` VARCHAR(120) NOT NULL,
  `email` VARCHAR(120) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'user') NOT NULL DEFAULT 'user',
  `failed_login_attempts` INT NOT NULL DEFAULT 0,
  `locked_until` DATETIME NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel fakultas
CREATE TABLE IF NOT EXISTS `fakultas` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode` VARCHAR(20) NOT NULL UNIQUE,
  `nama` VARCHAR(150) NOT NULL UNIQUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel jenis_ruangan
CREATE TABLE IF NOT EXISTS `jenis_ruangan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode` VARCHAR(20) NOT NULL UNIQUE,
  `nama` VARCHAR(100) NOT NULL UNIQUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel departemen
CREATE TABLE IF NOT EXISTS `departemen` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode` VARCHAR(20) NOT NULL UNIQUE,
  `nama` VARCHAR(150) NOT NULL UNIQUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel lantai
CREATE TABLE IF NOT EXISTS `lantai` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama` VARCHAR(50) NOT NULL UNIQUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabel kategori_perangkat
CREATE TABLE IF NOT EXISTS `kategori_perangkat` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode` VARCHAR(20) NOT NULL UNIQUE,
  `nama` VARCHAR(100) NOT NULL UNIQUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tabel ruangan
CREATE TABLE IF NOT EXISTS `ruangan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode_ruangan` VARCHAR(50) NOT NULL UNIQUE,
  `nama_ruangan` VARCHAR(150) NOT NULL,
  `fakultas_id` INT NOT NULL,
  `jenis_ruangan_id` INT NOT NULL,
  `departemen_id` INT NOT NULL,
  `lantai_id` INT NOT NULL,
  `penanggung_jawab` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_ruangan_fakultas` FOREIGN KEY (`fakultas_id`) REFERENCES `fakultas`(`id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_ruangan_jenis` FOREIGN KEY (`jenis_ruangan_id`) REFERENCES `jenis_ruangan`(`id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_ruangan_departemen` FOREIGN KEY (`departemen_id`) REFERENCES `departemen`(`id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_ruangan_lantai` FOREIGN KEY (`lantai_id`) REFERENCES `lantai`(`id`) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Tabel perangkat
CREATE TABLE IF NOT EXISTS `perangkat` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode_aset` VARCHAR(50) NOT NULL UNIQUE,
  `nama_perangkat` VARCHAR(150) NOT NULL,
  `kategori_id` INT NOT NULL,
  `spesifikasi` TEXT NOT NULL,
  `kondisi` ENUM('Baik', 'Rusak Ringan', 'Rusak Berat', 'Dalam Perbaikan') NOT NULL DEFAULT 'Baik',
  `kuota` INT NOT NULL DEFAULT 1,
  `harga_per_hari` INT NOT NULL DEFAULT 0,
  `ruangan_id` INT NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_perangkat_kategori` FOREIGN KEY (`kategori_id`) REFERENCES `kategori_perangkat`(`id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_perangkat_ruangan` FOREIGN KEY (`ruangan_id`) REFERENCES `ruangan`(`id`) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Tabel transaksi
CREATE TABLE IF NOT EXISTS `transaksi` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `perangkat_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `nama_peminjam_teknisi` VARCHAR(120) NOT NULL,
  `jenis_aktivitas` ENUM('Peminjaman', 'Pemeliharaan') NOT NULL,
  `jumlah` INT NOT NULL DEFAULT 1,
  `tanggal_mulai` DATE NOT NULL,
  `tanggal_selesai` DATE NULL,
  `lama_hari` INT NOT NULL DEFAULT 1,
  `harga_per_hari` INT NOT NULL DEFAULT 0,
  `total_biaya` INT NOT NULL DEFAULT 0,
  `status` ENUM('Diajukan', 'Berlangsung', 'Selesai', 'Dibatalkan', 'Ditolak') NOT NULL DEFAULT 'Diajukan',
  `keterangan` TEXT NULL,
  `hidden_by_user` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_transaksi_perangkat` FOREIGN KEY (`perangkat_id`) REFERENCES `perangkat`(`id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_transaksi_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- Data Awal (Seed Data Universitas Andalas)
-- Akun demo: admin / admin123 | user / user123
-- =============================================================================

INSERT INTO `users` (`id`, `username`, `nama_lengkap`, `email`, `password_hash`, `role`) VALUES
  (1, 'admin', 'Administrator DTI Unand', 'admin@unand.ac.id', '$2b$10$pQtShceTWENERVRXnqjmSOSatd.s9IfbW5aR/fvCpoCbYt6ZMKpXi', 'admin'),
  (2, 'user', 'Budi Santoso', 'budi.santoso@student.unand.ac.id', '$2b$10$/auUPlLY1uhVhhklMbZgluRnphL58nDUMvotnHm6n2wgAxiDr7VZ.', 'user');

INSERT INTO `fakultas` (`id`, `kode`, `nama`) VALUES
  (1, 'DTI', 'Direktorat Teknologi Informasi (DTI)'),
  (2, 'FTI', 'Fakultas Teknologi Informasi'),
  (3, 'FT', 'Fakultas Teknik'),
  (4, 'FMIPA', 'Fakultas Matematika dan Ilmu Pengetahuan Alam'),
  (5, 'FEB', 'Fakultas Ekonomi dan Bisnis');

INSERT INTO `jenis_ruangan` (`id`, `kode`, `nama`) VALUES
  (1, 'SRV', 'Ruang Server'),
  (2, 'NOC', 'Ruang NOC'),
  (3, 'LAB', 'Laboratorium'),
  (4, 'RKM', 'Ruang Komputasi');

INSERT INTO `departemen` (`id`, `kode`, `nama`) VALUES
  (1, 'INFRA', 'Infrastruktur TI & Jaringan (DTI)'),
  (2, 'SI', 'Sistem Informasi'),
  (3, 'TK', 'Teknik Komputer'),
  (4, 'IF', 'Informatika'),
  (5, 'TE', 'Teknik Elektro');

INSERT INTO `lantai` (`id`, `nama`) VALUES
  (1, 'Lantai 1'),
  (2, 'Lantai 2'),
  (3, 'Lantai 3'),
  (4, 'Lantai 4');

INSERT INTO `kategori_perangkat` (`id`, `kode`, `nama`) VALUES
  (1, 'SRV', 'Server'),
  (2, 'SWT', 'Switch'),
  (3, 'RTR', 'Router'),
  (4, 'PCL', 'PC Lab'),
  (5, 'AP', 'Access Point'),
  (6, 'UPS', 'UPS'),
  (7, 'FWL', 'Firewall');

INSERT INTO `ruangan` (`id`, `kode_ruangan`, `nama_ruangan`, `fakultas_id`, `jenis_ruangan_id`, `departemen_id`, `lantai_id`, `penanggung_jawab`) VALUES
  (1, 'DTI-SRV-INFRA-01', 'Ruang Server Data Center Unand', 1, 1, 1, 1, 'Ir. Hendra Wijaya, M.Kom.'),
  (2, 'DTI-NOC-INFRA-01', 'Ruang NOC & Jaringan Kampus', 1, 2, 1, 2, 'Andi Pratama, S.Kom.'),
  (3, 'FTI-LAB-SI-01', 'Lab Enterprise & Basis Data SI', 2, 3, 2, 2, 'Dr. Siti Aminah, M.T.'),
  (4, 'FTI-LAB-TK-01', 'Lab Jaringan & Sistem Tertanam', 2, 3, 3, 3, 'Rizky Ramadhan, M.Kom.'),
  (5, 'FT-LAB-TE-01', 'Lab Telekomunikasi & Jaringan', 3, 3, 5, 2, 'Dewi Lestari, M.Sc.');

INSERT INTO `perangkat` (`id`, `kode_aset`, `nama_perangkat`, `kategori_id`, `spesifikasi`, `kondisi`, `kuota`, `harga_per_hari`, `ruangan_id`) VALUES
  (1, 'DTI-SRV-001', 'Dell PowerEdge R750 Rack Server', 1, 'Dual Intel Xeon Silver 4314, RAM 128GB DDR4 ECC, 4x 1.92TB NVMe SSD RAID 10', 'Baik', 2, 150000, 1),
  (2, 'DTI-SRV-002', 'HPE ProLiant DL380 Gen10', 1, 'Intel Xeon Gold 5218, RAM 64GB DDR4 ECC, 4x 2.4TB SAS 10K HDD, iLO 5', 'Baik', 2, 125000, 1),
  (3, 'DTI-SWT-001', 'Cisco Catalyst 2960-X 48-Port', 2, '48x Gigabit Ethernet RJ45, 4x 1G SFP Uplink, Managed Layer 2 Switch', 'Baik', 4, 35000, 2),
  (4, 'DTI-RTR-001', 'MikroTik Cloud Core Router CCR1036', 3, '36-Core Tilera CPU, RAM 4GB, 8x Gigabit Ethernet, 2x SFP+ 10G, RouterOS v7', 'Dalam Perbaikan', 2, 45000, 2),
  (5, 'FTI-PCL-001', 'Lenovo ThinkCentre M70q Workstation', 4, 'Intel Core i7-12700T, RAM 16GB DDR4, SSD 512GB NVMe, Monitor 24 Inch FHD', 'Baik', 10, 25000, 3),
  (6, 'FTI-AP-001', 'Ubiquiti UniFi U6 Pro Access Point', 5, 'Wi-Fi 6 Dual-Band (2.4GHz & 5GHz), 5.3 Gbps Aggregate Throughput, PoE+', 'Rusak Ringan', 3, 20000, 4),
  (7, 'FT-FWL-001', 'Fortinet FortiGate 100F', 7, '20 Gbps Firewall Throughput, 1 Gbps Threat Protection, 18x GE RJ45, 4x GE SFP', 'Baik', 1, 75000, 5),
  (8, 'DTI-UPS-001', 'APC Smart-UPS 3000VA Rackmount', 6, '3000VA / 2700W, Output 230V Pure Sine Wave, LCD Status, NMC', 'Baik', 3, 50000, 1);

INSERT INTO `transaksi` (`id`, `perangkat_id`, `user_id`, `nama_peminjam_teknisi`, `jenis_aktivitas`, `jumlah`, `tanggal_mulai`, `tanggal_selesai`, `lama_hari`, `harga_per_hari`, `total_biaya`, `status`, `keterangan`, `hidden_by_user`) VALUES
  (1, 5, 2, 'Budi Santoso', 'Peminjaman', 2, '2026-12-16', '2026-12-19', 4, 25000, 200000, 'Berlangsung', 'Praktikum pemodelan basis data di Lab SI.', 0),
  (2, 6, 2, 'Budi Santoso', 'Peminjaman', 1, '2026-12-19', '2026-12-21', 3, 20000, 60000, 'Diajukan', 'Uji coba jaringan nirkabel untuk kegiatan seminar FTI.', 0),
  (3, 3, 2, 'Budi Santoso', 'Peminjaman', 1, '2026-12-01', '2026-12-05', 5, 35000, 175000, 'Selesai', 'Simulasi konfigurasi VLAN untuk tugas akhir.', 0),
  (4, 4, 1, 'Andi Pratama (Teknisi DTI)', 'Pemeliharaan', 1, '2026-12-17', '2026-12-20', 4, 0, 0, 'Berlangsung', 'Penggantian modul SFP+ dan pembaruan firmware RouterOS.', 0),
  (5, 1, 1, 'Hendra Wijaya (Admin DTI)', 'Pemeliharaan', 1, '2026-12-10', '2026-12-11', 2, 0, 0, 'Selesai', 'Pembersihan berkala, pengecekan status RAID, dan update BIOS.', 0);
