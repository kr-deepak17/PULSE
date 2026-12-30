const File = require('../models/File');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const { isCloudinaryActive, verifyFileMagicBytes } = require('../middleware/uploadMiddleware');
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

const cleanupUploadedFile = async (file) => {
  if (!file) return;
  if (!isCloudinaryActive && file.path && fs.existsSync(file.path)) {
    try { fs.unlinkSync(file.path); } catch {}
  } else if (isCloudinaryActive && file.filename) {
    try { await cloudinary.uploader.destroy(file.filename, { resource_type: 'auto' }); } catch {}
  }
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

    if (!isCloudinaryActive && req.file.path && !verifyFileMagicBytes(req.file.path, req.file.originalname)) {
      await cleanupUploadedFile(req.file);
      return res.status(400).json({ success: false, message: 'Uploaded file content does not match its file type.' });
    }

    let fileUrl = '';
    if (isCloudinaryActive && req.file.path && /^https?:\/\//i.test(req.file.path)) {
      // Cloudinary URL
      fileUrl = req.file.path;
    } else {
      // Local disk storage web path (relative so it works across ports/proxies)
      fileUrl = `/uploads/${req.file.filename}`;
    }

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (process.env.NODE_ENV === 'production') {
        await cleanupUploadedFile(req.file);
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
      uploadedAt: new Date(),
    });

    const populatedFile = await File.findById(fileRecord._id)
      .populate('uploadedBy', 'fullName profileImage');

    res.status(201).json({
      success: true,
      file: populatedFile,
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
      obj.fileUrl = normalizeFileUrl(obj.fileUrl);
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

    // Remote Cloudinary file (validate trusted host to prevent open redirect)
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
