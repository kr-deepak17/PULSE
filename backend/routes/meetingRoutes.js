const express = require('express');
const multer = require('multer');
const { createMeeting, getMeetings, getMeetingById, deleteMeeting } = require('../controllers/meetingController');
const { generateMeetingNotes, transcribeAndSummarizeAudio } = require('../controllers/aiNotesController');
const { getIceServers } = require('../controllers/iceController');
const { protect } = require('../middleware/authMiddleware');

const audioMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB max voice recording clip
  fileFilter: (req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    if (mime.startsWith('audio/') || mime === 'video/webm') {
      return cb(null, true);
    }
    return cb(new Error('Only audio recordings (webm, mp3, wav, m4a, ogg) are allowed.'), false);
  },
});

const router = express.Router();

router.route('/create').post(protect, createMeeting);
router.route('/').get(protect, getMeetings);
router.get('/:id/ice-servers', protect, getIceServers);
router.post('/:id/ai-notes', protect, generateMeetingNotes);
router.post('/:id/transcribe-summarize', protect, audioMemoryUpload.single('audio'), transcribeAndSummarizeAudio);
router.route('/:id').get(protect, getMeetingById).delete(protect, deleteMeeting);

module.exports = router;
