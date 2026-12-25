const File = require('../models/File');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const { isCloudinaryActive } = require('../middleware/uploadMiddleware');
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

// @desc    Upload a file in a meeting
// @route   POST /api/files/upload
// @access  Private
const uploadFile = async (req, res) => {
  try {
    const { meetingId } = req.body;

    if (!meetingId) {
      return res.status(400).json({ success: false, message: 'Please specify a meeting ID' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const access = await verifyMeetingAccess(meetingId, req.user._id);
    if (!access.allowed) {
      // Remove uploaded file if user isn't allowed in this meeting (local disk OR Cloudinary)
      if (!isCloudinaryActive && req.file.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch {}
      } else if (isCloudinaryActive && req.file.filename) {
        try { await cloudinary.uploader.destroy(req.file.filename, { resource_type: 'auto' }); } catch {}
      }
      return res.status(access.status).json({ success: false, message: access.message });
    }

    let fileUrl = '';
    if (isCloudinaryActive && req.file.path && /^https?:\/\//i.test(req.file.path)) {
      // Cloudinary URL
      fileUrl = req.file.path;
    } else {
      // Local disk storage web path (relative so it works across ports/proxies)
      fileUrl = `/uploads/${req.file.filename}`;
    }

    // MongoDB Offline Fallback
    if (mongoose.connection.readyState !== 1) {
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
          fileName: req.file.originalname,
          fileUrl,
          uploadedAt: new Date(),
        }
      });
    }

    const fileRecord = await File.create({
      meetingId,
      uploadedBy: req.user._id,
      fileName: req.file.originalname,
      fileUrl,
      uploadedAt: new Date(),
    });

    const populatedFile = await File.findById(fileRecord._id)
      .populate('uploadedBy', 'fullName email profileImage');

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
    // MongoDB Offline Fallback
    if (mongoose.connection.readyState !== 1) {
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
      .populate('uploadedBy', 'fullName email profileImage')
      .sort({ uploadedAt: -1 });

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
// @access  Public (unguessable ObjectId; direct browser download link)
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

    // Remote Cloudinary file
    if (/^https?:\/\//i.test(fileUrl)) {
      return res.redirect(fileUrl);
    }

    // Local disk file (safe path inside backend/uploads)
    const safeFilename = path.basename(fileUrl);
    const localPath = path.join(UPLOADS_DIR, safeFilename);
    if (!fs.existsSync(localPath)) {
      return res.status(404).json({ success: false, message: 'File missing on server' });
    }

    return res.download(localPath, fileRecord.fileName || safeFilename);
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
