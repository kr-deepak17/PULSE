const express = require('express');
const { registerUser, loginUser, getUserProfile, updateUserProfile, googleAuthUser } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { upload, avatarUpload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.post('/register', avatarUpload.single('profileImage'), registerUser);
router.post('/login', loginUser);
router.post('/google', googleAuthUser);
router.get('/profile', protect, getUserProfile);
router.put('/profile', protect, avatarUpload.single('profileImage'), updateUserProfile);

module.exports = router;
