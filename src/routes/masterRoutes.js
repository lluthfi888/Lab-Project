const express = require('express');
const router = express.Router();
const masterController = require('../controllers/masterController');
const { isAdminApi } = require('../middleware/auth');

router.use(isAdminApi);

router.post('/kategori', masterController.createKategori);
router.put('/kategori/:id', masterController.updateKategori);
router.post('/fakultas', masterController.createFakultas);
router.put('/fakultas/:id', masterController.updateFakultas);
router.post('/jenis-ruangan', masterController.createJenisRuangan);
router.put('/jenis-ruangan/:id', masterController.updateJenisRuangan);
router.post('/departemen', masterController.createDepartemen);
router.put('/departemen/:id', masterController.updateDepartemen);
router.post('/lantai', masterController.createLantai);
router.put('/lantai/:id', masterController.updateLantai);
router.post('/ruangan', masterController.createRuanganApi);

module.exports = router;
