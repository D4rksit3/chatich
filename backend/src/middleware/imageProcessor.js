const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const compressImage = async (req, res, next) => {
  if (!req.file) return next();

  const file = req.file;
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (!['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) {
    return next();
  }

  try {
    const originalPath = file.path;
    const filename = path.basename(originalPath);
    const dir = path.dirname(originalPath);

    const image = sharp(originalPath);
    const metadata = await image.metadata();

    let processed = image;

    if (metadata.width > 1920 || metadata.height > 1080) {
      processed = processed.resize(1920, 1080, {
        fit: 'inside',
        withoutEnlargement: true,
      });
    }

    if (ext === '.png') {
      processed = processed.png({ quality: 80, compressionLevel: 9 });
    } else if (ext === '.webp') {
      processed = processed.webp({ quality: 80 });
    } else {
      processed = processed.jpeg({ quality: 80, progressive: true });
    }

    const compressedFilename = `${path.parse(filename).name}.webp`;
    const compressedPath = path.join(dir, compressedFilename);

    await processed.toFile(compressedPath);

    fs.unlinkSync(originalPath);

    file.path = compressedPath;
    file.filename = compressedFilename;
    file.mimetype = 'image/webp';
    file.size = fs.statSync(compressedPath).size;

    next();
  } catch (error) {
    console.error('Error compressImage:', error);
    next(error);
  }
};

const compressVideo = async (req, res, next) => {
  if (!req.file) return next();
  next();
};

module.exports = { compressImage, compressVideo };
