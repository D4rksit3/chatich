const express = require('express');
const router = express.Router();
const { protect, requirePermission } = require('../middleware/auth');
const { uploadAvatar } = require('../middleware/upload');
const { compressImage } = require('../middleware/imageProcessor');
const { PERMISSIONS } = require('../config/permissions');
const {
  login, logout, refreshToken, getMe,
  updateProfile, updateAvatar, changePassword, savePushToken,
  generateQRCode, qrLogin, linkQRCode, getDevices, deleteDevice,
  saveWebPushSubscription, deleteWebPushSubscription,
} = require('../controllers/authController');

router.post('/login', login);
router.post('/refresh', refreshToken);
router.post('/qr-generate', generateQRCode);
router.post('/qr-login', qrLogin);
router.post('/qr-link', protect, linkQRCode);
router.use(protect);
router.post('/logout', logout);
router.get('/me', getMe);
router.put('/profile', updateProfile);
router.post('/avatar', requirePermission(PERMISSIONS.CHANGE_AVATAR), (req, res, next) => {
  uploadAvatar.single('avatar')(req, res, (err) => {
    if (err) return next(err);
    compressImage(req, res, next);
  });
}, updateAvatar);
router.put('/password', changePassword);
router.put('/push-token', savePushToken);
router.post('/web-push', saveWebPushSubscription);
router.delete('/web-push', deleteWebPushSubscription);
router.get('/devices', getDevices);
router.delete('/devices/:deviceId', deleteDevice);

module.exports = router;
