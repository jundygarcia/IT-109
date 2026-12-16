const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'reports');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_MB = Number(process.env.MAX_UPLOAD_MB) || 5;
const ALLOWED = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  // Random file names: the user's original file name is never used on disk
  filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + ALLOWED[file.mimetype])
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1, fields: 20 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED[file.mimetype]) {
      const err = new Error('Only JPG, PNG or WEBP images are allowed');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  }
});

// Checks the first bytes of the saved file so a renamed .exe/.html cannot
// pass as an image just by lying about its content type.
function looksLikeImage(filePath) {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP';
  return isJpg || isPng || isWebp;
}

// Wraps multer so its errors become friendly JSON responses.
function singlePhoto(field) {
  const handler = upload.single(field);
  return (req, res, next) => {
    handler(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ message: `Photo must be ${MAX_MB} MB or smaller` });
        }
        if (err instanceof multer.MulterError) {
          return res.status(400).json({ message: 'Invalid upload: ' + err.message });
        }
        return res.status(err.status || 400).json({ message: err.message });
      }
      if (req.file && !looksLikeImage(req.file.path)) {
        removeFile(req.file.filename);
        return res.status(400).json({ message: 'The file is not a valid image' });
      }
      next();
    });
  };
}

function removeFile(fileName) {
  if (!fileName) return;
  const safe = path.basename(fileName);
  fs.promises.unlink(path.join(UPLOAD_DIR, safe)).catch(() => {});
}

module.exports = { singlePhoto, removeFile, UPLOAD_DIR };
