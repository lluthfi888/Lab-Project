const express = require('express');
const router = express.Router();
const perangkatController = require('../controllers/perangkatController');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const { validateNumericId } = require('../middleware/security');

router.param('id', validateNumericId);

router.get('/', isAuthenticated, perangkatController.index);
router.get('/tambah', isAdmin, perangkatController.showCreate);
router.post('/tambah', isAdmin, perangkatController.create);
router.get('/:id', isAuthenticated, perangkatController.detail);
router.get('/:id/edit', isAdmin, perangkatController.showEdit);
router.post('/:id/edit', isAdmin, perangkatController.update);
router.post('/:id/hapus', isAdmin, perangkatController.destroy);

module.exports = router;
