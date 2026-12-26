const Message = require('../models/Message');
const mongoose = require('mongoose');
const { verifyMeetingAccess } = require('../utils/meetingAccess');

// @desc    Save a new chat message
// @route   POST /api/messages
// @access  Private
const saveMessage = async (req, res) => {
  try {
    const meetingId = typeof req.body.meetingId === 'string' ? req.body.meetingId.trim() : '';
    const message = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';

    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.status(201).json({
        success: true,
        message: {
          _id: new mongoose.Types.ObjectId().toString(),
          sender: {
            _id: req.user?._id || new mongoose.Types.ObjectId().toString(),
            fullName: req.user?.fullName || 'Demo User',
            profileImage: req.user?.profileImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          },
          meetingId,
          message,
          timestamp: new Date(),
        }
      });
    }

    if (!meetingId || !message) {
      return res.status(400).json({ success: false, message: 'Please provide meetingId and message content' });
    }

    const access = await verifyMeetingAccess(meetingId, req.user._id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const newMessage = await Message.create({
      sender: req.user._id,
      meetingId,
      message,
      timestamp: new Date(),
    });

    const populatedMessage = await Message.findById(newMessage._id)
      .populate('sender', 'fullName profileImage');

    res.status(201).json({
      success: true,
      message: populatedMessage,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error saving message' });
  }
};

// @desc    Get all chat messages for a meeting
// @route   GET /api/messages/:meetingId
// @access  Private
const getMessagesByMeeting = async (req, res) => {
  try {
    // Fail closed in production if MongoDB is offline
    if (mongoose.connection.readyState !== 1) {
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
      }
      return res.json({
        success: true,
        messages: [
          {
            _id: new mongoose.Types.ObjectId().toString(),
            sender: {
              _id: new mongoose.Types.ObjectId().toString(),
              fullName: 'Demo Colleague',
              profileImage: 'https://ui-avatars.com/api/?name=Demo+Colleague',
            },
            meetingId: req.params.meetingId,
            message: 'Hello! Welcome to the offline room demo.',
            timestamp: new Date(),
          }
        ],
      });
    }

    const access = await verifyMeetingAccess(req.params.meetingId, req.user._id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const messages = await Message.find({ meetingId: req.params.meetingId })
      .populate('sender', 'fullName profileImage')
      .sort({ timestamp: 1 })
      .limit(500);

    res.json({
      success: true,
      messages,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error retrieving messages' });
  }
};

module.exports = {
  saveMessage,
  getMessagesByMeeting,
};
