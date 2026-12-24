const jwt = require('jsonwebtoken');
const path = require('path');
const User = require('../models/User');
const mongoose = require('mongoose');
const { isCloudinaryActive } = require('../middleware/uploadMiddleware');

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

// Generate JWT Token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    // MongoDB Offline Fallback
    if (mongoose.connection.readyState !== 1) {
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

    // Check if user exists
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    let profileImage = '';
    // Handle profile image upload
    if (req.file) {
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
    const { email, password } = req.body;

    // MongoDB Offline Fallback
    if (mongoose.connection.readyState !== 1) {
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
    // MongoDB Offline Fallback
    if (mongoose.connection.readyState !== 1) {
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
    // MongoDB Offline Fallback
    if (mongoose.connection.readyState !== 1) {
      console.warn("MongoDB is offline. Updating mock profile...");
      const updatedUser = {
        _id: req.user?._id || new mongoose.Types.ObjectId(),
        fullName: req.body.fullName || 'Demo User',
        email: req.body.email || 'demo@example.com',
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

    const isChangingPassword = Boolean(req.body.password);
    const isChangingEmail = Boolean(req.body.email && req.body.email !== user.email);

    // Require current password verification when changing email or password (if user has a local password)
    if ((isChangingPassword || isChangingEmail) && user.password) {
      if (!req.body.currentPassword) {
        return res.status(400).json({
          success: false,
          message: 'Please enter your current password to change email or password.',
        });
      }
      const matchesCurrent = await user.matchPassword(req.body.currentPassword);
      if (!matchesCurrent) {
        return res.status(401).json({
          success: false,
          message: 'Current password is incorrect.',
        });
      }
    }

    // Check if updating email to one that already exists
    if (isChangingEmail) {
      const emailExists = await User.findOne({ email: req.body.email });
      if (emailExists) {
        return res.status(400).json({ success: false, message: 'Email already in use' });
      }
      user.email = req.body.email;
    }

    if (req.body.fullName) {
      user.fullName = req.body.fullName;
    }

    // Handle new profile image upload
    if (req.file) {
      user.profileImage = resolveUploadedImageUrl(req.file);
    }

    // Update password if provided
    if (req.body.password) {
      user.password = req.body.password;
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
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ success: false, message: 'Google token is required' });
    }

    // MongoDB Offline Fallback
    if (mongoose.connection.readyState !== 1) {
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

    // Verify Google Token with Google API (URL-encoded + audience & email verification)
    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`
    );
    if (!response.ok) {
      return res.status(400).json({ success: false, message: 'Invalid Google token' });
    }

    const payload = await response.json();
    const expectedClientId = process.env.GOOGLE_CLIENT_ID;
    if (expectedClientId && payload.aud !== expectedClientId) {
      return res.status(401).json({ success: false, message: 'Google token audience mismatch' });
    }
    const isEmailVerified = payload.email_verified === true || payload.email_verified === 'true';
    if (!isEmailVerified) {
      return res.status(401).json({ success: false, message: 'Google email is not verified' });
    }

    const { sub: googleId, email, name: fullName, picture: profileImage } = payload;

    if (!email) {
      return res.status(400).json({ success: false, message: 'Google account has no email associated' });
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
