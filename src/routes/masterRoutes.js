const express = require('express');
const router = express.Router();
const masterController = require('../controllers/masterController');
const { isAdminApi } = require('../middleware/auth');

router.use(isAdminApi);

router.post('/kategori', masterController.createKategori);
router.post('/fakultas', masterController.createFakultas);
router.post('/jenis-ruangan', masterController.createJenisRuangan);
router.post('/departemen', masterController.createDepartemen);
router.post('/lantai', masterController.createLantai);
router.post('/ruangan', masterController.createRuanganApi);

module.exports = router;
