const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('../config/cloudinary');
const path = require('path');
const fs = require('fs');

const ALLOWED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.txt', '.csv', '.zip', '.mp4', '.mp3', '.webm',
]);

const BLOCKED_MIMES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-httpd-php',
  'application/x-sh',
  'application/x-msdownload',
]);

const fileFilter = (req, file, cb) => {
  const rawName = String(file.originalname || '');
  if (rawName.includes('\0') || rawName.includes('..')) {
    return cb(new Error('Invalid filename.'), false);
  }
  const ext = path.extname(rawName).toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (!ext || !ALLOWED_EXTENSIONS.has(ext) || BLOCKED_MIMES.has(mime)) {
    return cb(new Error(`File type "${ext || mime}" is not allowed for security reasons.`), false);
  }
  return cb(null, true);
};

let storage;

const isCloudinaryActive =
  process.env.USE_LOCAL_UPLOADS !== 'true' &&
  !!(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );

if (isCloudinaryActive) {
  storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
      folder: 'pulse',
      resource_type: 'auto',
      allowed_formats: ['jpg', 'png', 'jpeg', 'gif', 'webp', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'zip', 'mp4', 'mp3', 'webm'],
    },
  });
} else {
  // Ensure the local uploads folder exists
  const uploadDir = path.join(__dirname, '../uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  storage = multer.diskStorage({
    destination: function (req, file, cb) {
      cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      cb(null, file.fieldname + '-' + uniqueSuffix + safeExt);
    },
  });
}

const AVATAR_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);

const avatarFileFilter = (req, file, cb) => {
  const rawName = String(file.originalname || '');
  if (rawName.includes('\0') || rawName.includes('..')) {
    return cb(new Error('Invalid filename.'), false);
  }
  const ext = path.extname(rawName).toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (!ext || !AVATAR_EXTENSIONS.has(ext) || !mime.startsWith('image/') || mime === 'image/svg+xml') {
    return cb(new Error('Only JPG, PNG, GIF, or WebP images are allowed for profile photos.'), false);
  }
  return cb(null, true);
};

let avatarStorage;
if (isCloudinaryActive) {
  avatarStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
      folder: 'pulse/avatars',
      resource_type: 'image',
      allowed_formats: ['jpg', 'png', 'jpeg', 'gif', 'webp'],
    },
  });
} else {
  avatarStorage = storage;
}

const upload = multer({
  storage: storage,
  fileFilter,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max meeting file size
});

const avatarUpload = multer({
  storage: avatarStorage,
  fileFilter: avatarFileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max avatar size
});

module.exports = { upload, avatarUpload, isCloudinaryActive };
