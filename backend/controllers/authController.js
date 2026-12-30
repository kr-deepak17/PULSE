const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const User = require('../models/User');
const mongoose = require('mongoose');
const { isCloudinaryActive, verifyFileMagicBytes } = require('../middleware/uploadMiddleware');

const cleanupLocalAvatar = (file) => {
  if (!isCloudinaryActive && file?.path && fs.existsSync(file.path)) {
    try { fs.unlinkSync(file.path); } catch {}
  }
};

const resolveUploadedImageUrl = (file) => {
  if (!file) return '';
  if (isCloudinaryActive && file.path && /^https?:\/\//i.test(file.path)) {
    return file.path;
  }
  return `/uploads/${file.filename}`;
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

// Generate JWT Token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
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
      return res.status(400).json({ success: false, message: 'Please enter all fields' });
    }
    if (!EMAIL_REGEX.test(email) || email.length > 254) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ success: false, message: 'Password must be between 6 and 128 characters' });
    }

    // Check if user exists
    const userExists = await User.findOne({ email });
    if (userExists) {
      cleanupLocalAvatar(req.file);
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    let profileImage = '';
    // Handle profile image upload
    if (req.file) {
      if (!isCloudinaryActive && req.file.path && !verifyFileMagicBytes(req.file.path, req.file.originalname)) {
        cleanupLocalAvatar(req.file);
        return res.status(400).json({ success: false, message: 'Uploaded image content does not match its file type.' });
      }
      profileImage = resolveUploadedImageUrl(req.file);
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
        token: generateToken(user._id),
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
    if (!EMAIL_REGEX.test(email)) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Check for user email
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Check password match
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    res.json({
      success: true,
      token: generateToken(user._id),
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
          ? resolveUploadedImageUrl(req.file)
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

    // Handle new profile image upload
    if (req.file) {
      if (!isCloudinaryActive && req.file.path && !verifyFileMagicBytes(req.file.path, req.file.originalname)) {
        cleanupLocalAvatar(req.file);
        return res.status(400).json({ success: false, message: 'Uploaded image content does not match its file type.' });
      }
      user.profileImage = resolveUploadedImageUrl(req.file);
    }

    // Update password if provided
    if (nextPassword) {
      user.password = nextPassword;
    }

    await user.save();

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
      token: generateToken(user._id),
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

module.exports = {
  registerUser,
  loginUser,
  getUserProfile,
  updateUserProfile,
  googleAuthUser,
};
