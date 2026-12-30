const File = require('../models/File');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const {
  isCloudinaryActive,
  verifyBufferMagicBytes,
  verifyFileMagicBytes,
  uploadBufferToCloudinary,
} = require('../middleware/uploadMiddleware');
const cloudinary = require('../config/cloudinary');
const { verifyMeetingAccess } = require('../utils/meetingAccess');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

// Normalize legacy disk paths (e.g. /Users/.../backend/uploads/file.pdf -> /uploads/file.pdf)
const normalizeFileUrl = (rawUrl) => {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  const uploadsMarker = `${path.sep}uploads${path.sep}`;
  const idx = rawUrl.lastIndexOf(uploadsMarker);
  if (idx !== -1) {
    return `/uploads/${path.basename(rawUrl)}`;
  }
  if (rawUrl.startsWith('/uploads/')) {
    return rawUrl;
  }
  return `/uploads/${path.basename(rawUrl)}`;
};

const inferResourceType = (rawUrl = '') => {
  if (/\/video\//i.test(rawUrl)) return 'video';
  if (/\/raw\//i.test(rawUrl)) return 'raw';
  return 'image';
};

const cleanupUploadedFile = async (file) => {
  if (!file) return;
  if (!isCloudinaryActive && file.path && fs.existsSync(file.path)) {
    try { fs.unlinkSync(file.path); } catch {}
  } else if (isCloudinaryActive && file.filename) {
    const rt = file.resource_type || inferResourceType(file.path || '');
    try { await cloudinary.uploader.destroy(file.filename, { resource_type: rt, type: 'authenticated' }); } catch {}
    try { await cloudinary.uploader.destroy(file.filename, { resource_type: 'auto', type: 'authenticated' }); } catch {}
  }
};

const buildSignedCloudinaryUrl = (fileRecord) => {
  const publicId = fileRecord.cloudinaryPublicId || '';
  if (!publicId) return null;
  const resourceType = fileRecord.cloudinaryResourceType || inferResourceType(fileRecord.fileUrl || '');
  const extFromName = path.extname(String(fileRecord.fileName || '')).replace(/^\./, '').toLowerCase();
  const format = resourceType === 'raw' ? '' : extFromName;
  const expiresAt = Math.floor(Date.now() / 1000) + 60; // 60-second signed link
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: resourceType,
    type: 'authenticated',
    expires_at: expiresAt,
    attachment: true,
  });
};

// @desc    Upload a file in a meeting
// @route   POST /api/files/upload
// @access  Private
const uploadFile = async (req, res) => {
  try {
    const meetingId = typeof req.body.meetingId === 'string' ? req.body.meetingId.trim() : '';

    if (!meetingId || meetingId.length > 64) {
      await cleanupUploadedFile(req.file);
      return res.status(400).json({ success: false, message: 'Please specify a valid meeting ID' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const access = await verifyMeetingAccess(meetingId, req.user._id);
    if (!access.allowed) {
      await cleanupUploadedFile(req.file);
      return res.status(access.status).json({ success: false, message: access.message });
    }

    // Verify real file magic bytes BEFORE persisting to Cloudinary or disk
    const isValidMagic = isCloudinaryActive && req.file.buffer
      ? verifyBufferMagicBytes(req.file.buffer, path.extname(String(req.file.originalname || '')).toLowerCase())
      : (req.file.path ? verifyFileMagicBytes(req.file.path, req.file.originalname) : false);

    if (!isValidMagic) {
      await cleanupUploadedFile(req.file);
      return res.status(400).json({ success: false, message: 'Uploaded file content does not match its file type.' });
    }

    let fileUrl = '';
    let cloudinaryPublicId = '';
    let cloudinaryResourceType = '';
    let cloudinaryDeliveryType = '';
    let uploadedCloudRef = null;
    if (isCloudinaryActive && req.file.buffer) {
      const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
        folder: 'pulse',
        resource_type: 'auto',
        type: 'authenticated', // Private storage; served only via short-lived signed download URLs
        allowed_formats: ['jpg', 'png', 'jpeg', 'gif', 'webp', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'zip', 'mp4', 'mp3', 'webm'],
      });
      fileUrl = uploaded.secure_url || uploaded.url || '';
      cloudinaryPublicId = String(uploaded.public_id || '');
      cloudinaryResourceType = String(uploaded.resource_type || inferResourceType(fileUrl));
      cloudinaryDeliveryType = 'authenticated';
      uploadedCloudRef = { filename: cloudinaryPublicId, resource_type: cloudinaryResourceType, path: fileUrl };
    } else if (isCloudinaryActive && req.file.path && /^https?:\/\//i.test(req.file.path)) {
      fileUrl = req.file.path;
      cloudinaryPublicId = String(req.file.filename || '');
      cloudinaryResourceType = String(req.file.resource_type || inferResourceType(req.file.path));
      cloudinaryDeliveryType = 'authenticated';
    } else {
      // Local disk storage web path (relative so it works across ports/proxies)
      fileUrl = `/uploads/${req.file.filename}`;
    }

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (process.env.NODE_ENV === 'production') {
        await cleanupUploadedFile(uploadedCloudRef || req.file);
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.status(201).json({
        success: true,
        file: {
          _id: new mongoose.Types.ObjectId().toString(),
          meetingId,
          uploadedBy: {
            _id: req.user?._id || new mongoose.Types.ObjectId().toString(),
            fullName: req.user?.fullName || 'Demo User',
            profileImage: req.user?.profileImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          },
          fileName: path.basename(String(req.file.originalname || 'file')).replace(/[\r\n"]/g, '_'),
          fileUrl,
          uploadedAt: new Date(),
        }
      });
    }

    const safeOriginalName = path.basename(String(req.file.originalname || 'file')).replace(/[\r\n"\0]/g, '_').slice(0, 180);

    const fileRecord = await File.create({
      meetingId,
      uploadedBy: req.user._id,
      fileName: safeOriginalName,
      fileUrl,
      cloudinaryPublicId,
      cloudinaryResourceType,
      cloudinaryDeliveryType,
      uploadedAt: new Date(),
    });

    const populatedFile = await File.findById(fileRecord._id)
      .populate('uploadedBy', 'fullName profileImage');

    const safeFileObj = populatedFile.toObject();
    if (safeFileObj.cloudinaryDeliveryType === 'authenticated') {
      safeFileObj.fileUrl = `/api/files/download/${safeFileObj._id}`;
    }

    res.status(201).json({
      success: true,
      file: safeFileObj,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error uploading file' });
  }
};

// @desc    Get files shared in a meeting
// @route   GET /api/files/:meetingId
// @access  Private
const getFilesByMeeting = async (req, res) => {
  try {
    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.json({
        success: true,
        files: [],
      });
    }
    const access = await verifyMeetingAccess(req.params.meetingId, req.user._id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const files = await File.find({ meetingId: req.params.meetingId })
      .populate('uploadedBy', 'fullName profileImage')
      .sort({ uploadedAt: -1 })
      .limit(100);

    const normalizedFiles = files.map((f) => {
      const obj = f.toObject();
      // Never expose raw Cloudinary URLs for private authenticated meeting files
      if (obj.cloudinaryDeliveryType === 'authenticated' || /\/authenticated\//i.test(obj.fileUrl || '')) {
        obj.fileUrl = `/api/files/download/${obj._id}`;
      } else {
        obj.fileUrl = normalizeFileUrl(obj.fileUrl);
      }
      return obj;
    });

    res.json({
      success: true,
      files: normalizedFiles,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error loading files' });
  }
};

// @desc    Download a shared file with its original filename and MIME type
// @route   GET /api/files/download/:id
// @access  Private (approved meeting members only)
const downloadFile = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid file ID' });
    }

    const fileRecord = await File.findById(req.params.id);
    if (!fileRecord) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    const access = await verifyMeetingAccess(fileRecord.meetingId, req.user._id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const fileUrl = normalizeFileUrl(fileRecord.fileUrl);

    // Private authenticated Cloudinary file -> generate 60-second signed download URL
    if (
      fileRecord.cloudinaryDeliveryType === 'authenticated' ||
      /\/authenticated\//i.test(fileUrl)
    ) {
      if (!isCloudinaryActive) {
        return res.status(503).json({ success: false, message: 'Cloud file storage is not configured.' });
      }
      const signedUrl = buildSignedCloudinaryUrl(fileRecord);
      if (signedUrl) {
        return res.redirect(signedUrl);
      }
      return res.status(404).json({ success: false, message: 'Private file link unavailable.' });
    }

    // Legacy remote Cloudinary file (validate trusted host to prevent open redirect)
    if (/^https?:\/\//i.test(fileUrl)) {
      try {
        const parsed = new URL(fileUrl);
        if (parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com') {
          return res.redirect(parsed.toString());
        }
        return res.status(400).json({ success: false, message: 'Untrusted file storage URL' });
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid file URL' });
      }
    }

    // Local disk file (strictly confined inside backend/uploads)
    const safeFilename = path.basename(fileUrl);
    const resolvedUploads = path.resolve(UPLOADS_DIR);
    const localPath = path.resolve(UPLOADS_DIR, safeFilename);
    if (!localPath.startsWith(resolvedUploads + path.sep)) {
      return res.status(403).json({ success: false, message: 'Invalid file path' });
    }
    if (!fs.existsSync(localPath)) {
      return res.status(404).json({ success: false, message: 'File missing on server' });
    }

    const downloadName = path.basename(String(fileRecord.fileName || safeFilename)).replace(/[\r\n"\0]/g, '_');
    return res.download(localPath, downloadName);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error downloading file' });
  }
};

module.exports = {
  uploadFile,
  getFilesByMeeting,
  downloadFile,
};
