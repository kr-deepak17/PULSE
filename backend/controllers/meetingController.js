const Meeting = require('../models/Meeting');
const mongoose = require('mongoose');
const crypto = require('crypto');

// Helper to generate cryptographically secure hard-to-guess room IDs (14 alphanumeric chars ≈ 70 bits entropy)
const generateMeetingId = () => {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const part = (len) => Array.from({ length: len }, () => chars[crypto.randomInt(0, chars.length)]).join('');
  return `${part(4)}-${part(6)}-${part(4)}`;
};

// @desc    Create a new meeting
// @route   POST /api/meetings/create
// @access  Private
const createMeeting = async (req, res) => {
  try {
    const meetingId = generateMeetingId();

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.status(201).json({
        success: true,
        meeting: {
          meetingId,
          host: req.user?._id || new mongoose.Types.ObjectId(),
          participants: [req.user?._id || new mongoose.Types.ObjectId()],
          startTime: new Date(),
        },
      });
    }
    const meeting = await Meeting.create({
      meetingId,
      host: req.user._id,
      participants: [req.user._id],
      startTime: new Date(),
    });

    res.status(201).json({
      success: true,
      meeting,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error creating meeting' });
  }
};

// @desc    Get user's meetings list (history)
// @route   GET /api/meetings
// @access  Private
const getMeetings = async (req, res) => {
  try {
    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.json({
        success: true,
        meetings: [
          {
            _id: new mongoose.Types.ObjectId(),
            meetingId: 'mock-sprint-planning',
            host: {
              _id: req.user?._id || new mongoose.Types.ObjectId(),
              fullName: req.user?.fullName || 'Demo User',
              profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
            },
            participants: [],
            startTime: new Date(Date.now() - 3600000),
            endTime: new Date(),
          }
        ],
      });
    }
    // Find meetings where the user was the host or an approved participant
    const rawMeetings = await Meeting.find({
      $or: [{ host: req.user._id }, { participants: req.user._id }],
    })
      .select('meetingId host participants startTime endTime createdAt savedRecaps._id savedRecaps.label savedRecaps.createdAt transcript._id')
      .populate('host', 'fullName profileImage')
      .populate('participants', 'fullName profileImage')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const meetings = rawMeetings.map((m) => ({
      ...m,
      recapCount: Array.isArray(m.savedRecaps) ? m.savedRecaps.length : 0,
      hasTranscript: Array.isArray(m.transcript) && m.transcript.length > 0,
      savedRecaps: undefined,
      transcript: undefined,
    }));

    res.json({
      success: true,
      meetings,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error retrieving history' });
  }
};

// @desc    Get details of a specific meeting by meetingId string (e.g. abc-defg-hij)
// @route   GET /api/meetings/:id
// @access  Private
const getMeetingById = async (req, res) => {
  try {
    const meetingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!meetingId || meetingId.length > 64) {
      return res.status(400).json({ success: false, message: 'Invalid meeting ID' });
    }

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.json({
        success: true,
        meeting: {
          _id: new mongoose.Types.ObjectId(),
          meetingId,
          host: {
            _id: req.user?._id || new mongoose.Types.ObjectId(),
            fullName: 'Demo Organizer',
            profileImage: 'https://ui-avatars.com/api/?name=Demo+Organizer',
          },
          participants: [
            {
              _id: req.user?._id || new mongoose.Types.ObjectId(),
              fullName: req.user?.fullName || 'Demo User',
              profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
            }
          ],
          startTime: new Date(),
        },
      });
    }
    const meeting = await Meeting.findOne({ meetingId })
      .populate('host', 'fullName email profileImage')
      .populate('participants', 'fullName email profileImage')
      .populate('blockedUsers', 'fullName email profileImage');

    if (!meeting) {
      return res.status(404).json({ success: false, message: 'Meeting not found' });
    }

    const REJOIN_GRACE_MS = 30 * 1000; // 30 seconds after End for Everyone
    const userIdStr = req.user._id.toString();
    const isHost = meeting.host._id.toString() === userIdStr;

    if (meeting.endTime) {
      const elapsedSinceEnd = Date.now() - new Date(meeting.endTime).getTime();
      if (elapsedSinceEnd > REJOIN_GRACE_MS) {
        return res.status(410).json({
          success: false,
          ended: true,
          message: 'This meeting has ended and can no longer be joined.',
        });
      }

      // If the host rejoins within the grace window, clear endTime so the room reopens for others too
      if (isHost) {
        meeting.endTime = undefined;
        await Meeting.updateOne({ _id: meeting._id }, { $unset: { endTime: 1 } });
      }
    }

    // Check if meeting has expired (started more than 24 hours ago)
    const MAX_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours
    const startTimeMs = new Date(meeting.startTime || meeting.createdAt).getTime();
    if (Date.now() - startTimeMs > MAX_DURATION_MS) {
      if (!meeting.endTime) {
        meeting.endTime = new Date();
        await meeting.save();
      }
      return res.status(400).json({ success: false, message: 'This meeting has expired after 24 hours.' });
    }

    const isBlocked = (meeting.blockedUsers || []).some((u) => u._id.toString() === userIdStr);

    if (!isHost && isBlocked) {
      return res.status(403).json({
        success: false,
        blocked: true,
        message: 'You have been blocked from joining this meeting by the host.',
      });
    }

    const isApproved =
      isHost || (meeting.approvedUsers || []).some((id) => id.toString() === userIdStr);

    // Only enroll approved users into meeting.participants (never unapproved waiting-room callers!)
    if (isApproved && !meeting.participants.some((p) => p._id.toString() === userIdStr)) {
      meeting.participants.push(req.user._id);
      await Meeting.updateOne(
        { _id: meeting._id },
        { $addToSet: { participants: req.user._id } }
      );
    }

    // Strip private details for non-hosts; hide ALL participant identities from unapproved waiting-room callers
    let safeMeeting = meeting;
    if (!isApproved) {
      safeMeeting = {
        _id: meeting._id,
        meetingId: meeting.meetingId,
        host: meeting.host ? { fullName: meeting.host.fullName } : null,
        participants: [],
        approvedUsers: [],
        blockedUsers: [],
        startTime: meeting.startTime,
      };
    } else if (!isHost) {
      const obj = meeting.toObject();
      obj.blockedUsers = [];
      obj.approvedUsers = [];
      obj.savedRecaps = undefined;
      obj.transcript = undefined;
      if (obj.host) {
        obj.host = {
          _id: obj.host._id,
          fullName: obj.host.fullName,
          profileImage: obj.host.profileImage,
        };
      }
      obj.participants = (obj.participants || []).map((p) => ({
        _id: p._id,
        fullName: p.fullName,
        profileImage: p.profileImage,
      }));
      safeMeeting = obj;
    }

    res.json({
      success: true,
      isApproved,
      meeting: safeMeeting,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error fetching meeting' });
  }
};

// @desc    Delete/End a meeting
// @route   DELETE /api/meetings/:id
// @access  Private
const deleteMeeting = async (req, res) => {
  try {
    const meetingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!meetingId || meetingId.length > 64) {
      return res.status(400).json({ success: false, message: 'Invalid meeting ID' });
    }
    if (mongoose.connection.readyState !== 1 && process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
    }
    const meeting = await Meeting.findOne({ meetingId });

    if (!meeting) {
      return res.status(404).json({ success: false, message: 'Meeting not found' });
    }

    // Only host can delete/end a meeting record
    if (meeting.host.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to close this meeting' });
    }

    meeting.endTime = new Date();
    await meeting.save();

    res.json({
      success: true,
      message: 'Meeting ended successfully',
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error closing meeting' });
  }
};

module.exports = {
  createMeeting,
  getMeetings,
  getMeetingById,
  deleteMeeting,
};
