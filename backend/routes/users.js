const express = require('express');
const auth = require('../middleware/auth');
const { adminOnly } = require('../middleware/role');
const upload = require('../middleware/upload');
const {
  listUsers,
  createUser,
  updateUser,
  uploadLicensePhoto,
} = require('../controllers/userController');

const router = express.Router();

router.post('/me/license-photo', auth, upload.single('photo'), uploadLicensePhoto);

router.get('/', auth, adminOnly, listUsers);
router.post('/', auth, adminOnly, createUser);
router.patch('/:id', auth, adminOnly, updateUser);

module.exports = router;
