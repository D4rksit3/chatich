const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { uploadImage, uploadAudio, uploadVideo, uploadFile } = require('../middleware/upload');
const { compressImage } = require('../middleware/imageProcessor');
const {
  getMessages, sendMessage, editMessage, deleteMessage,
  reactToMessage, markAsRead, getMessageReaders, getLinkPreview,
} = require('../controllers/messageController');

const uploadAny = (req, res, next) => {
  const type = req.query.type || req.body?.type;
  if (type === 'image') {
    return uploadImage.single('file')(req, res, (err) => {
      if (err) return next(err);
      compressImage(req, res, next);
    });
  }
  if (type === 'audio') return uploadAudio.single('file')(req, res, next);
  if (type === 'video') return uploadVideo.single('file')(req, res, next);
  if (type === 'file') return uploadFile.single('file')(req, res, next);
  next();
};

router.use(protect);
router.get('/link-preview', getLinkPreview);
router.get('/conversation/:id', getMessages);
router.post('/conversation/:id', uploadAny, sendMessage);
router.put('/:msgId', editMessage);
router.delete('/:msgId', deleteMessage);
router.post('/:msgId/react', reactToMessage);
router.post('/conversation/:id/read', markAsRead);
router.get('/:msgId/readers', getMessageReaders);

module.exports = router;
