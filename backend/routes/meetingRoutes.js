const express = require('express');
const { createMeeting, getMeetings, getMeetingById, deleteMeeting } = require('../controllers/meetingController');
const { generateMeetingNotes } = require('../controllers/aiNotesController');
const { getIceServers } = require('../controllers/iceController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/create').post(protect, createMeeting);
router.route('/').get(protect, getMeetings);
router.get('/:id/ice-servers', protect, getIceServers);
router.post('/:id/ai-notes', protect, generateMeetingNotes);
router.route('/:id').get(protect, getMeetingById).delete(protect, deleteMeeting);

module.exports = router;
