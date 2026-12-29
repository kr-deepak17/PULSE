const mongoose = require('mongoose');

const MeetingSchema = new mongoose.Schema({
  meetingId: {
    type: String,
    required: [true, 'Please add a meeting ID'],
    unique: true,
    trim: true,
  },
  host: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  participants: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],
  approvedUsers: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],
  blockedUsers: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],
  transcript: [
    {
      speaker: { type: String, trim: true, maxlength: 80 },
      text: { type: String, trim: true, maxlength: 500 },
      timestamp: { type: Date, default: Date.now },
    },
  ],
  savedRecaps: [
    {
      label: { type: String, trim: true, maxlength: 80, default: 'Voice AI Recap' },
      summary: { type: String, maxlength: 20000, default: '' },
      transcript: { type: String, maxlength: 60000, default: '' },
      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      createdAt: { type: Date, default: Date.now },
    },
  ],
  startTime: {
    type: Date,
    default: Date.now,
  },
  endTime: {
    type: Date,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Meeting', MeetingSchema);
