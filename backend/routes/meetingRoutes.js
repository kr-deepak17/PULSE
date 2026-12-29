const express = require('express');
const multer = require('multer');
const { createMeeting, getMeetings, getMeetingById, deleteMeeting } = require('../controllers/meetingController');
const {
  generateMeetingNotes,
  transcribeAndSummarizeAudio,
  getMeetingRecaps,
  deleteMeetingRecap,
  askMeetingRecap,
} = require('../controllers/aiNotesController');
const { getIceServers } = require('../controllers/iceController');
const { protect } = require('../middleware/authMiddleware');

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/x-m4a',
  'video/webm',
]);

const audioMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB max voice clip (prevents OOM on free-tier RAM)
  fileFilter: (req, file, cb) => {
    const rawName = String(file.originalname || '');
    if (rawName.includes('\0') || rawName.includes('..')) {
      return cb(new Error('Invalid filename.'), false);
    }
    const baseMime = String(file.mimetype || '').toLowerCase().split(';')[0].trim();
    if (ALLOWED_AUDIO_MIMES.has(baseMime)) {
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
router.get('/:id/recaps', protect, getMeetingRecaps);
router.delete('/:id/recaps/:recapId', protect, deleteMeetingRecap);
router.post('/:id/ask-recap', protect, askMeetingRecap);
router.route('/:id').get(protect, getMeetingById).delete(protect, deleteMeeting);

module.exports = router;
