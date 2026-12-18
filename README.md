# Skills — Sistem Informasi Inventaris Infrastruktur TI Universitas Andalas

**Skills** adalah aplikasi web pengelolaan inventaris infrastruktur TI lintas fakultas dan **Direktorat Teknologi Informasi (DTI) Universitas Andalas**. Dibangun menggunakan **Node.js**, **Express.js**, **EJS**, **Bootstrap 5** (tema hijau Universitas Andalas), dan database **MySQL** (`mysql2/promise`).

---

## 1. Fitur Utama & Aturan Bisnis

1. **Identitas Kampus "Skills"**:
   - Tema warna hijau Universitas Andalas beserta turunannya dan logo resmi Universitas Andalas (`public/images/logo-unand.png`).
2. **Autentikasi & Otorisasi Berbasis Peran (`Admin` & `User`)**:
   - Password di-hash menggunakan `bcrypt`, sesi dikelola oleh `express-session`.
   - **Admin**: akses penuh CRUD Perangkat TI, Lokasi & Ruangan, Master Data Dinamis, serta persetujuan transaksi.
   - **User**: melihat Dashboard, Perangkat TI, Lokasi & Ruangan, mengajukan peminjaman, membatalkan pengajuan yang belum disetujui, dan menyembunyikan riwayat selesai.
3. **Kode Otomatis & Master Data Dinamis (Tanpa Opsi "Lainnya")**:
   - **Kode Ruangan** ter-generate otomatis: `FAKULTAS-JENIS-DEPARTEMEN-NOMOR` (contoh: `FTI-LAB-SI-01`, `DTI-SRV-INFRA-01`).
   - **Kode Perangkat** ter-generate otomatis: `FAKULTAS-KATEGORI-NOMOR` (contoh: `FTI-PCL-001`, `DTI-SRV-001`).
   - Admin dapat menambahkan **Kategori Perangkat**, **Fakultas/Unit**, **Jenis Ruangan**, **Departemen**, **Lantai**, dan **Lokasi Ruangan** langsung dari dropdown pada form tanpa mengubah kode program.
4. **Kuota Perangkat & Tarif Peminjaman Harian**:
   - Setiap perangkat memiliki **kuota unit** dan **harga peminjaman per hari**.
   - Jika kuota habis, User tidak dapat meminjam perangkat tersebut.
   - Total biaya peminjaman dihitung otomatis berdasarkan jumlah hari & jumlah unit; pembayaran dilakukan langsung saat pengambilan barang di Fakultas terkait atau unit **DTI Universitas Andalas**.
5. **Integritas Audit Transaksi**:
   - User **tidak dapat mengedit** pengajuan/peminjaman; hanya dapat melihat status dan membatalkan jika masih `Diajukan`.
   - Saat User menghapus riwayat peminjamannya (`hidden_by_user = 1`), data **tetap tersimpan di akun Admin** untuk keperluan audit.
   - Admin **tidak dapat mengedit/menghapus** pengajuan buatan User (hanya dapat **Setujui**, **Tolak**, atau tandai **Selesai**). Admin hanya dapat mengedit/menghapus transaksi buatan Admin sendiri.
   - Input transaksi oleh Admin langsung berstatus `Berlangsung` / `Selesai` / `Dibatalkan` (tanpa status `Diajukan`).
6. **Keamanan Aplikasi (Anti SQL Injection & Brute Force)**:
   - Seluruh query runtime menggunakan *server-side Prepared Statements* (`db.execute`), `multipleStatements: false`, serta validasi parameter `:id` numerik ketat (`validateNumericId`).
   - Header keamanan HTTP (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), cookie `httpOnly` + `sameSite: 'lax'`, serta regenerasi sesi saat login.
   - **Proteksi Brute Force**: apabila akun `user` salah login 5 kali berturut-turut, akun dikunci di database dan form login dinonaktifkan selama **5 menit** dengan penghitung mundur *real-time*. Aturan lockout ini **tidak diterapkan pada akun `admin`**.

---

## 2. Skema Database (`db_inventaris_tkiti`)

Terdiri dari **9 tabel relasional InnoDB (`utf8mb4`)**:
- `users` — akun Admin & User (`bcrypt`).
- `fakultas`, `jenis_ruangan`, `departemen`, `lantai`, `kategori_perangkat` — tabel master data dinamis untuk dropdown & pengkodean otomatis.
- `ruangan` — lokasi & laboratorium TI (relasi FK ke `fakultas`, `jenis_ruangan`, `departemen`, `lantai`).
- `perangkat` — aset perangkat TI dengan `kuota`, `harga_per_hari`, dan relasi FK ke `kategori_perangkat` & `ruangan`.
- `transaksi` — peminjaman & pemeliharaan dengan `jumlah`, `lama_hari`, `harga_per_hari`, `total_biaya`, `status` (`Diajukan`, `Berlangsung`, `Selesai`, `Dibatalkan`, `Ditolak`), dan `hidden_by_user`.

---

## 3. Kredensial Akun Uji Coba

| Peran | Username | Email | Password |
| --- | --- | --- | --- |
| **Admin** | `admin` | `admin@unand.ac.id` | `admin123` |
| **User** | `user` | `budi.santoso@student.unand.ac.id` | `user123` |

---

## 4. Menjalankan di Lokal

1. Pastikan layanan **MySQL** (Laragon/XAMPP/MySQL Server) aktif di `127.0.0.1:3306`.
2. Pasang dependensi:
   ```bash
   npm install
   ```
3. Jalankan aplikasi (database & data awal otomatis dibuat jika belum ada):
   ```bash
   npm start
   ```
4. Buka browser ke `http://127.0.0.1:3000`.

*(Opsional)* Import manual via CLI MySQL:
```bash
mysql -h 127.0.0.1 -P 3306 -u root < database.sql
```

---

## 5. Deployment ke Server Linux VM Proxmox

1. Siapkan VM Ubuntu 22.04/24.04 LTS, pasang Node.js 20 LTS, MySQL Server, Nginx, dan PM2.
2. Buat database `db_inventaris_tkiti` dan user MySQL khusus produksi, lalu sesuaikan file `.env`.
3. Jalankan `npm install --omit=dev` dan `npm run db:init`.
4. Jalankan aplikasi dengan PM2: `pm2 start server.js --name skills-unand && pm2 save && pm2 startup`.
5. Arahkan Nginx Reverse Proxy port `80`/`443` ke `http://127.0.0.1:3000` dan aktifkan UFW (`OpenSSH`, `Nginx Full`).
