const multer = require('multer');
const path = require('path');
const fs = require('fs');

const getStorage = (dest) => multer.diskStorage({
  destination: (req, file, cb) => {
    const fullPath = path.join(__dirname, '../../uploads', dest);
    fs.mkdirSync(fullPath, { recursive: true });
    cb(null, fullPath);
  },
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const fileFilter = (allowed) => (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.includes(ext)) cb(null, true);
  else cb(new Error(`Tipo de archivo no permitido: ${ext}`), false);
};

const maxSize = (process.env.UPLOAD_MAX_SIZE || 50) * 1024 * 1024;

const uploadAvatar = multer({
  storage: getStorage('avatars'),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: fileFilter(['.jpg', '.jpeg', '.png', '.webp']),
});

const uploadGroupAvatar = multer({
  storage: getStorage('groups'),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: fileFilter(['.jpg', '.jpeg', '.png', '.webp']),
});

const uploadImage = multer({
  storage: getStorage('images'),
  limits: { fileSize: maxSize },
  fileFilter: fileFilter(['.jpg', '.jpeg', '.png', '.gif', '.webp']),
});

const uploadAudio = multer({
  storage: getStorage('audio'),
  limits: { fileSize: maxSize },
  fileFilter: fileFilter(['.mp3', '.wav', '.ogg', '.m4a', '.webm', '.oga', '.mp4']),
});

const uploadVideo = multer({
  storage: getStorage('videos'),
  limits: { fileSize: maxSize },
  fileFilter: fileFilter(['.mp4', '.webm', '.mov', '.avi']),
});

const uploadFile = multer({
  storage: getStorage('files'),
  limits: { fileSize: maxSize },
});

module.exports = { uploadAvatar, uploadGroupAvatar, uploadImage, uploadAudio, uploadVideo, uploadFile };
