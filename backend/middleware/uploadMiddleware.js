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
      type: 'authenticated', // Private storage; served only via short-lived signed download URLs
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

const verifyBufferMagicBytes = (buf, ext) => {
  if (!buf || buf.length < 4) return false;
  const e = String(ext || '').toLowerCase();
  const hex = (n) => buf.subarray(0, n).toString('hex').toLowerCase();

  // Reject HTML / SVG / XML / PHP / JS disguised under any extension
  const headText = buf.subarray(0, Math.min(256, buf.length)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script') ||
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<?php')
  ) {
    return false;
  }

  if (e === '.jpg' || e === '.jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (e === '.png') return hex(8) === '89504e470d0a1a0a';
  if (e === '.gif') return headText.startsWith('gif87a') || headText.startsWith('gif89a');
  if (e === '.webp') return buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  if (e === '.pdf') return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  if (e === '.zip' || e === '.docx' || e === '.xlsx' || e === '.pptx') return buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07);
  if (e === '.doc' || e === '.xls' || e === '.ppt') return hex(4) === 'd0cf11e0';
  if (e === '.mp4') return buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
  if (e === '.webm') return hex(4) === '1a45dfa3';
  if (e === '.mp3') return buf.subarray(0, 3).toString('ascii') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  if (e === '.txt' || e === '.csv') return !buf.subarray(0, Math.min(512, buf.length)).includes(0x00);
  return true;
};

const verifyFileMagicBytes = (filePath, originalName) => {
  try {
    const ext = path.extname(String(originalName || '')).toLowerCase();
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(512);
    const bytesRead = fs.readSync(fd, buf, 0, 512, 0);
    fs.closeSync(fd);
    return verifyBufferMagicBytes(buf.subarray(0, bytesRead), ext);
  } catch {
    return false;
  }
};

const verifyAudioBufferMagicBytes = (buf) => {
  if (!buf || buf.length < 12) return false;
  const h4 = buf.subarray(0, 4).toString('hex').toLowerCase();
  const ascii4 = buf.subarray(0, 4).toString('ascii');
  if (h4 === '1a45dfa3') return true; // webm/mkv
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return true; // mp4/m4a
  if (ascii4 === 'RIFF') return true; // wav
  if (ascii4 === 'OggS') return true; // ogg
  if (buf.subarray(0, 3).toString('ascii') === 'ID3') return true; // mp3 ID3
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true; // raw mp3 frame
  return false;
};

module.exports = { upload, avatarUpload, isCloudinaryActive, verifyFileMagicBytes, verifyAudioBufferMagicBytes };
