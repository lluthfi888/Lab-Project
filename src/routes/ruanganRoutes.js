const express = require('express');
const router = express.Router();
const ruanganController = require('../controllers/ruanganController');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const { validateNumericId } = require('../middleware/security');

router.param('id', validateNumericId);

router.get('/', isAuthenticated, ruanganController.index);
router.get('/tambah', isAdmin, ruanganController.showCreate);
router.post('/tambah', isAdmin, ruanganController.create);
router.get('/:id', isAuthenticated, ruanganController.detail);
router.get('/:id/edit', isAdmin, ruanganController.showEdit);
router.post('/:id/edit', isAdmin, ruanganController.update);
router.post('/:id/hapus', isAdmin, ruanganController.destroy);

module.exports = router;
