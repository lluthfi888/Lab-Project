const express = require('express');
const router = express.Router();
const transaksiController = require('../controllers/transaksiController');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const { validateNumericId } = require('../middleware/security');

router.param('id', validateNumericId);

router.use(isAuthenticated);

router.get('/', transaksiController.index);
router.get('/tambah', transaksiController.showCreate);
router.post('/tambah', transaksiController.create);

// Aksi khusus User (pemilik transaksi)
router.post('/:id/batalkan', transaksiController.batalkan);
router.post('/:id/hapus-riwayat', transaksiController.hapusRiwayatUser);

// Aksi khusus Admin
router.get('/:id/edit', isAdmin, transaksiController.showEdit);
router.post('/:id/edit', isAdmin, transaksiController.update);
router.post('/:id/setujui', isAdmin, transaksiController.setujui);
router.post('/:id/tolak', isAdmin, transaksiController.tolak);
router.post('/:id/selesai', isAdmin, transaksiController.selesai);
router.post('/:id/hapus', isAdmin, transaksiController.destroy);

module.exports = router;
