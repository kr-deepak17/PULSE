const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const User = require('../models/User');
const Meeting = require('../models/Meeting');
const Message = require('../models/Message');
const File = require('../models/File');
const Notification = require('../models/Notification');
const cloudinary = require('../config/cloudinary');
const mongoose = require('mongoose');
const {
  isCloudinaryActive,
  verifyBufferMagicBytes,
  verifyFileMagicBytes,
  uploadBufferToCloudinary,
} = require('../middleware/uploadMiddleware');
const { verifyTurnstile } = require('../utils/turnstile');
const { logSecurityEvent } = require('../utils/auditLog');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

const cleanupLocalAvatar = (file) => {
  if (!isCloudinaryActive && file?.path && fs.existsSync(file.path)) {
    try { fs.unlinkSync(file.path); } catch {}
  }
};

const resolveUploadedImageUrl = async (file) => {
  if (!file) return '';
  if (isCloudinaryActive && file.buffer) {
    const uploaded = await uploadBufferToCloudinary(file.buffer, {
      folder: 'pulse/avatars',
      resource_type: 'image',
      allowed_formats: ['jpg', 'png', 'jpeg', 'gif', 'webp'],
    });
    return uploaded.secure_url || uploaded.url || '';
  }
  if (isCloudinaryActive && file.path && /^https?:\/\//i.test(file.path)) {
    return file.path;
  }
  return `/uploads/${file.filename}`;
};

const isUploadedImageValid = (file) => {
  if (!file) return true;
  if (isCloudinaryActive && file.buffer) {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    return verifyBufferMagicBytes(file.buffer, ext);
  }
  if (!isCloudinaryActive && file.path) {
    return verifyFileMagicBytes(file.path, file.originalname);
  }
  return true;
};

const normalizeProfileImageUrl = (rawUrl) => {
  if (!rawUrl) return '';
  if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('data:')) {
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
  return rawUrl;
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,24}$/;
const asCleanString = (v) => (typeof v === 'string' ? v.trim() : '');
const isOfflineAllowed = () => mongoose.connection.readyState !== 1 && process.env.NODE_ENV !== 'production';

// Generate JWT Token (24h expiry + tokenVersion for real server-side revocation)
const generateToken = (userOrId, tokenVersion = 0) => {
  const id = typeof userOrId === 'object' && userOrId !== null && userOrId._id ? userOrId._id : userOrId;
  const tv =
    typeof userOrId === 'object' && userOrId !== null && typeof userOrId.tokenVersion === 'number'
      ? userOrId.tokenVersion
      : tokenVersion;
  return jwt.sign({ id: String(id), tv }, process.env.JWT_SECRET, {
    expiresIn: '24h',
  });
};

const sendResetEmail = async ({ toEmail, resetUrl }) => {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.EMAIL_FROM || '').trim();
  if (!resendKey || !fromEmail) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[DEV ONLY] Email provider not configured. Reset link generated for testing.');
      console.warn(`[DEV ONLY] ${resetUrl}`);
    }
    return false;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject: 'Reset your PULSE password',
      text: `You requested a password reset for PULSE.\n\nOpen this link within 15 minutes:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  return res.ok;
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  try {
    const fullName = asCleanString(req.body.fullName).slice(0, 80);
    const email = asCleanString(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (!isOfflineAllowed()) {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      console.warn("MongoDB is offline. Activating mock registration session...");
      const mockId = new mongoose.Types.ObjectId();
      return res.status(201).json({
        success: true,
        token: generateToken(mockId),
        user: {
          _id: mockId,
          fullName: fullName || 'Demo User',
          email: email || 'demo@example.com',
          profileImage: `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName || 'Demo User')}&background=7c3aed&color=fff&size=200`,
          role: 'user',
        },
      });
    }

    if (!fullName || !email || !password) {
      cleanupLocalAvatar(req.file);
      return res.status(400).json({ success: false, message: 'Please enter all fields' });
    }
    if (!EMAIL_REGEX.test(email) || email.length > 254) {
      cleanupLocalAvatar(req.file);
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }
    if (password.length < 6 || password.length > 128) {
      cleanupLocalAvatar(req.file);
      return res.status(400).json({ success: false, message: 'Password must be between 6 and 128 characters' });
    }

    const botCheck = await verifyTurnstile(req.body.turnstileToken, req.ip);
    if (!botCheck.ok) {
      cleanupLocalAvatar(req.file);
      return res.status(400).json({ success: false, message: botCheck.message });
    }

    // Check if user exists (uniform message avoids confirming registered emails)
    const userExists = await User.findOne({ email });
    if (userExists) {
      cleanupLocalAvatar(req.file);
      return res.status(400).json({
        success: false,
        message: 'Could not create account with these details. Please sign in or reset your password.',
      });
    }

    let profileImage = '';
    // Handle profile image upload (magic-byte check runs before Cloudinary/disk persist)
    if (req.file) {
      if (!isUploadedImageValid(req.file)) {
        cleanupLocalAvatar(req.file);
        return res.status(400).json({ success: false, message: 'Uploaded image content does not match its file type.' });
      }
      profileImage = await resolveUploadedImageUrl(req.file);
    } else {
      // Set a premium placeholder image based on name initials
      profileImage = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=7c3aed&color=fff&size=200`;
    }

    // Create user
    const user = await User.create({
      fullName,
      email,
      password,
      profileImage,
    });

    if (user) {
      res.status(201).json({
        success: true,
        token: generateToken(user),
        user: {
          _id: user._id,
          fullName: user.fullName,
          email: user.email,
          profileImage: normalizeProfileImageUrl(user.profileImage),
          role: user.role,
        },
      });
    } else {
      res.status(400).json({ success: false, message: 'Invalid user data' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  try {
    const email = asCleanString(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (!isOfflineAllowed()) {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      console.warn("MongoDB is offline. Activating mock login session...");
      const mockId = new mongoose.Types.ObjectId();
      return res.json({
        success: true,
        token: generateToken(mockId),
        user: {
          _id: mockId,
          fullName: email ? email.split('@')[0].toUpperCase() : 'Demo User',
          email: email || 'demo@example.com',
          profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          role: 'user',
        },
      });
    }

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please enter all fields' });
    }
    const botCheck = await verifyTurnstile(req.body.turnstileToken, req.ip);
    if (!botCheck.ok) {
      return res.status(400).json({ success: false, message: botCheck.message });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Check for user email
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      logSecurityEvent('auth.login_failed', { ip: req.ip, outcome: 'denied', reason: 'unknown_user' });
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Check password match
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      logSecurityEvent('auth.login_failed', { actorId: user._id, ip: req.ip, outcome: 'denied', reason: 'bad_password' });
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    logSecurityEvent('auth.login_success', { actorId: user._id, ip: req.ip });
    res.json({
      success: true,
      token: generateToken(user),
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        profileImage: normalizeProfileImageUrl(user.profileImage),
        role: user.role,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get user profile
// @route   GET /api/auth/profile
// @access  Private
const getUserProfile = async (req, res) => {
  try {
    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (!isOfflineAllowed()) {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.json({
        success: true,
        user: {
          _id: req.user?._id || new mongoose.Types.ObjectId(),
          fullName: 'Demo User',
          email: 'demo@example.com',
          profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          role: 'user',
          createdAt: new Date(),
        },
      });
    }

    const user = await User.findById(req.user._id);

    if (user) {
      res.json({
        success: true,
        user: {
          _id: user._id,
          fullName: user.fullName,
          email: user.email,
          profileImage: normalizeProfileImageUrl(user.profileImage),
          role: user.role,
          createdAt: user.createdAt,
        },
      });
    } else {
      res.status(404).json({ success: false, message: 'User not found' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update user profile details
// @route   PUT /api/auth/profile
// @access  Private
const updateUserProfile = async (req, res) => {
  try {
    const nextFullName = asCleanString(req.body.fullName).slice(0, 80);
    const nextEmail = asCleanString(req.body.email).toLowerCase();
    const nextPassword = typeof req.body.password === 'string' ? req.body.password : '';
    const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (!isOfflineAllowed()) {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      console.warn("MongoDB is offline. Updating mock profile...");
      const updatedUser = {
        _id: req.user?._id || new mongoose.Types.ObjectId(),
        fullName: nextFullName || 'Demo User',
        email: nextEmail || 'demo@example.com',
        profileImage: req.file
          ? (isUploadedImageValid(req.file) ? await resolveUploadedImageUrl(req.file) : '')
          : (normalizeProfileImageUrl(req.user?.profileImage) || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'),
        role: 'user',
        createdAt: new Date(),
      };
      return res.json({ success: true, user: updatedUser });
    }

    const user = await User.findById(req.user._id).select('+password');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isChangingPassword = Boolean(nextPassword);
    const isChangingEmail = Boolean(nextEmail && nextEmail !== user.email);

    if (isChangingPassword && (nextPassword.length < 6 || nextPassword.length > 128)) {
      return res.status(400).json({ success: false, message: 'Password must be between 6 and 128 characters' });
    }

    // Require password verification when changing email/password; prevent unverified email change on Google-only accounts
    if ((isChangingPassword || isChangingEmail) && user.password) {
      if (!currentPassword) {
        return res.status(400).json({
          success: false,
          message: 'Please enter your current password to change email or password.',
        });
      }
      const matchesCurrent = await user.matchPassword(currentPassword);
      if (!matchesCurrent) {
        return res.status(401).json({
          success: false,
          message: 'Current password is incorrect.',
        });
      }
    } else if (isChangingEmail && !user.password) {
      return res.status(403).json({
        success: false,
        message: 'Email cannot be changed on a Google-linked account.',
      });
    }

    // Check if updating email to one that already exists
    if (isChangingEmail) {
      if (!EMAIL_REGEX.test(nextEmail) || nextEmail.length > 254) {
        return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
      }
      const emailExists = await User.findOne({ email: nextEmail });
      if (emailExists) {
        return res.status(400).json({ success: false, message: 'Email already in use' });
      }
      user.email = nextEmail;
    }

    if (nextFullName) {
      user.fullName = nextFullName;
    }

    // Handle new profile image upload (magic-byte check runs before Cloudinary/disk persist)
    if (req.file) {
      if (!isUploadedImageValid(req.file)) {
        cleanupLocalAvatar(req.file);
        return res.status(400).json({ success: false, message: 'Uploaded image content does not match its file type.' });
      }
      user.profileImage = await resolveUploadedImageUrl(req.file);
    }

    // Update password if provided (bump tokenVersion to revoke all other sessions)
    if (nextPassword) {
      user.password = nextPassword;
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      logSecurityEvent('auth.password_changed', { actorId: user._id, ip: req.ip });
    }

    await user.save();

    res.json({
      success: true,
      token: isChangingPassword ? generateToken(user) : undefined,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        profileImage: normalizeProfileImageUrl(user.profileImage),
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Google login / registration
// @route   POST /api/auth/google
// @access  Public
const googleAuthUser = async (req, res) => {
  try {
    const token = asCleanString(req.body.token);

    if (!token) {
      return res.status(400).json({ success: false, message: 'Google token is required' });
    }

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (!isOfflineAllowed()) {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      console.warn("MongoDB is offline. Activating mock Google login session...");
      const mockId = new mongoose.Types.ObjectId();
      return res.json({
        success: true,
        token: generateToken(mockId),
        user: {
          _id: mockId,
          fullName: 'Demo Google User',
          email: 'demo_google@example.com',
          profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          role: 'user',
        },
      });
    }

    // Fail closed if GOOGLE_CLIENT_ID is not configured
    const expectedClientId = asCleanString(process.env.GOOGLE_CLIENT_ID);
    if (!expectedClientId) {
      return res.status(500).json({ success: false, message: 'Google Sign-In is not configured on the server' });
    }

    // Verify Google Token with Google API (URL-encoded + audience & email verification)
    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!response.ok) {
      return res.status(400).json({ success: false, message: 'Invalid Google token' });
    }

    const payload = await response.json();
    if (payload.aud !== expectedClientId) {
      return res.status(401).json({ success: false, message: 'Google token audience mismatch' });
    }
    const isEmailVerified = payload.email_verified === true || payload.email_verified === 'true';
    if (!isEmailVerified) {
      return res.status(401).json({ success: false, message: 'Google email is not verified' });
    }

    const googleId = asCleanString(payload.sub);
    const email = asCleanString(payload.email).toLowerCase();
    const fullName = asCleanString(payload.name).slice(0, 80) || email.split('@')[0];
    const rawPicture = asCleanString(payload.picture);
    const profileImage = /^https:\/\//i.test(rawPicture) ? rawPicture : '';

    if (!googleId || !email) {
      return res.status(400).json({ success: false, message: 'Google account verification incomplete' });
    }

    // Find user
    let user = await User.findOne({ email });

    if (user) {
      // If user exists but doesn't have googleId, update it
      if (!user.googleId) {
        user.googleId = googleId;
        if (!user.profileImage) {
          user.profileImage = profileImage;
        }
        await user.save();
      }
    } else {
      // Create new user for Google Sign-in
      user = await User.create({
        fullName,
        email,
        googleId,
        profileImage: profileImage || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=7c3aed&color=fff&size=200`,
      });
    }

    res.json({
      success: true,
      token: generateToken(user),
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        profileImage: normalizeProfileImageUrl(user.profileImage),
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Google Auth Error:', error);
    res.status(500).json({ success: false, message: 'Server Error during Google Login' });
  }
};

// @desc    Revoke current JWT session server-side
// @route   POST /api/auth/logout
// @access  Private
const logoutUser = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1 && req.user?._id) {
      await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
      logSecurityEvent('auth.logout', { actorId: req.user._id, ip: req.ip });
    }
    return res.json({ success: true, message: 'Logged out successfully.' });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({ success: false, message: 'Server Error during logout' });
  }
};

// @desc    Request password reset link (always returns uniform response)
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res) => {
  const UNIFORM_MSG = 'If an account exists for that email, a password reset link has been sent.';
  try {
    const email = asCleanString(req.body.email).toLowerCase();
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.json({ success: true, message: UNIFORM_MSG });
    }

    const botCheck = await verifyTurnstile(req.body.turnstileToken, req.ip);
    if (!botCheck.ok) {
      return res.status(400).json({ success: false, message: botCheck.message });
    }

    if (mongoose.connection.readyState !== 1) {
      if (!isOfflineAllowed()) {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.json({ success: true, message: UNIFORM_MSG });
    }

    const user = await User.findOne({ email }).select('+password +resetPasswordTokenHash +resetPasswordExpires');
    if (!user || !user.password) {
      // Do not reveal whether account exists or uses Google-only login
      return res.json({ success: true, message: UNIFORM_MSG });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.resetPasswordTokenHash = tokenHash;
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 min single-use
    await user.save({ validateBeforeSave: false });

    const clientBase = (process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '');
    const resetUrl = `${clientBase}/reset-password?token=${encodeURIComponent(rawToken)}`;

    await sendResetEmail({ toEmail: user.email, resetUrl }).catch((err) => {
      console.error('Reset email send error:', err?.message);
    });

    return res.json({ success: true, message: UNIFORM_MSG });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ success: false, message: 'Could not process reset request.' });
  }
};

// @desc    Reset password using single-use expiring token
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res) => {
  try {
    const rawToken = asCleanString(req.body.token);
    const nextPassword = typeof req.body.password === 'string' ? req.body.password : '';

    if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
      return res.status(400).json({ success: false, message: 'Reset link is invalid or has expired.' });
    }
    if (nextPassword.length < 6 || nextPassword.length > 128) {
      return res.status(400).json({ success: false, message: 'Password must be between 6 and 128 characters.' });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+resetPasswordTokenHash +resetPasswordExpires +password');

    if (!user) {
      return res.status(400).json({ success: false, message: 'Reset link is invalid or has expired.' });
    }

    user.password = nextPassword;
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpires = null;
    user.tokenVersion = (user.tokenVersion || 0) + 1; // Revoke all old JWT sessions
    await user.save();

    logSecurityEvent('auth.password_reset_completed', { actorId: user._id, ip: req.ip });

    return res.json({
      success: true,
      message: 'Password updated successfully. Please sign in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ success: false, message: 'Could not reset password.' });
  }
};

// Helper to best-effort delete a stored local or Cloudinary file during account deletion
const purgeStoredFileRecord = async (fileRec) => {
  if (!fileRec) return;
  const rawUrl = String(fileRec.fileUrl || '');
  if (fileRec.cloudinaryPublicId && isCloudinaryActive) {
    const rt = fileRec.cloudinaryResourceType || 'image';
    const dt = fileRec.cloudinaryDeliveryType || 'authenticated';
    try { await cloudinary.uploader.destroy(fileRec.cloudinaryPublicId, { resource_type: rt, type: dt }); } catch {}
    return;
  }
  if (rawUrl.startsWith('/uploads/')) {
    const safeName = path.basename(rawUrl);
    const localPath = path.resolve(UPLOADS_DIR, safeName);
    if (localPath.startsWith(path.resolve(UPLOADS_DIR) + path.sep) && fs.existsSync(localPath)) {
      try { fs.unlinkSync(localPath); } catch {}
    }
  }
};

// @desc    Permanently delete the authenticated user's account and associated data
// @route   DELETE /api/auth/profile
// @access  Private
const deleteAccount = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const confirmEmail = asCleanString(req.body?.confirmEmail).toLowerCase();
    const confirmDelete = req.body?.confirmDelete === true;

    if (!confirmDelete) {
      return res.status(400).json({ success: false, message: 'Please confirm permanent account deletion.' });
    }

    if (user.password) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: 'Please enter your current password to delete your account.' });
      }
      const matches = await user.matchPassword(currentPassword);
      if (!matches) {
        return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
      }
    } else if (!confirmEmail || confirmEmail !== user.email.toLowerCase()) {
      return res.status(400).json({ success: false, message: 'Please type your account email exactly to confirm deletion.' });
    }

    const userId = user._id;

    // 1. Delete hosted meetings (and messages/files inside them)
    const hostedMeetings = await Meeting.find({ host: userId }).select('meetingId').lean();
    const hostedMeetingIds = hostedMeetings.map((m) => m.meetingId);

    const fileQuery = hostedMeetingIds.length > 0
      ? { $or: [{ uploadedBy: userId }, { meetingId: { $in: hostedMeetingIds } }] }
      : { uploadedBy: userId };

    const filesToPurge = await File.find(fileQuery).lean();
    await Promise.allSettled(filesToPurge.map(purgeStoredFileRecord));

    await Promise.all([
      File.deleteMany(fileQuery),
      Message.deleteMany(
        hostedMeetingIds.length > 0
          ? { $or: [{ sender: userId }, { meetingId: { $in: hostedMeetingIds } }] }
          : { sender: userId }
      ),
      Notification.deleteMany({ $or: [{ receiver: userId }, { sender: userId }] }),
      Meeting.deleteMany({ host: userId }),
      Meeting.updateMany(
        {},
        { $pull: { participants: userId, approvedUsers: userId, blockedUsers: userId } }
      ),
    ]);

    // 2. Remove local avatar file if stored on disk
    if (user.profileImage && user.profileImage.startsWith('/uploads/')) {
      const safeAvatar = path.basename(user.profileImage);
      const localAvatarPath = path.resolve(UPLOADS_DIR, safeAvatar);
      if (localAvatarPath.startsWith(path.resolve(UPLOADS_DIR) + path.sep) && fs.existsSync(localAvatarPath)) {
        try { fs.unlinkSync(localAvatarPath); } catch {}
      }
    }

    // 3. Delete user record itself
    await User.deleteOne({ _id: userId });

    logSecurityEvent('auth.account_deleted', { actorId: userId, ip: req.ip });
    return res.json({ success: true, message: 'Account and associated data permanently deleted.' });
  } catch (error) {
    console.error('Delete account error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete account.' });
  }
};

module.exports = {
  registerUser,
  loginUser,
  logoutUser,
  forgotPassword,
  resetPassword,
  getUserProfile,
  updateUserProfile,
  deleteAccount,
  googleAuthUser,
};
