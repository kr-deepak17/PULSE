const express = require('express');
const {
  registerUser,
  loginUser,
  logoutUser,
  forgotPassword,
  resetPassword,
  getUserProfile,
  updateUserProfile,
  deleteAccount,
  googleAuthUser,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { avatarUpload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.post('/register', avatarUpload.single('profileImage'), registerUser);
router.post('/login', loginUser);
router.post('/google', googleAuthUser);
router.post('/logout', protect, logoutUser);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/profile', protect, getUserProfile);
router.put('/profile', protect, avatarUpload.single('profileImage'), updateUserProfile);
router.delete('/profile', protect, deleteAccount);

module.exports = router;
