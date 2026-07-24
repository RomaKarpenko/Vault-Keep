const express = require('express');
const { list, getSecret, create, update, remove } = require('../controllers/vault.controller');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.get('/', list);
router.get('/:id/secret', getSecret);
router.post('/', create);
router.put('/:id', update);
router.delete('/:id', remove);

module.exports = router;
