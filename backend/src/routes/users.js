const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getUsers, getUserById } = require('../controllers/userController');

router.use(protect);
router.get('/', getUsers);
router.get('/:id', getUserById);

module.exports = router;
