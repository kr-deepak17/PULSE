const mongoose = require('mongoose');
const Meeting = require('../models/Meeting');

const verifyMeetingAccess = async (meetingId, userId, { requireHost = false } = {}) => {
  if (typeof meetingId !== 'string' || !meetingId.trim() || !userId) {
    return { allowed: false, status: 400, message: 'Invalid meeting or user' };
  }

  // Fail closed in production if database is unavailable
  if (mongoose.connection.readyState !== 1) {
    if (process.env.NODE_ENV === 'production') {
      return { allowed: false, status: 503, message: 'Service temporarily unavailable' };
    }
    return { allowed: true, isHost: true, meeting: null };
  }

  const meeting = await Meeting.findOne({ meetingId }).select('host approvedUsers blockedUsers endTime');
  if (!meeting) {
    return { allowed: false, status: 404, message: 'Meeting not found' };
  }

  const userIdStr = String(userId);
  const isHost = meeting.host.toString() === userIdStr;
  const isBlocked = (meeting.blockedUsers || []).some((id) => id.toString() === userIdStr);
  const isApproved = (meeting.approvedUsers || []).some((id) => id.toString() === userIdStr);

  if (!isHost && isBlocked) {
    return { allowed: false, status: 403, message: 'You have been blocked from this meeting.' };
  }

  if (requireHost && !isHost) {
    return { allowed: false, status: 403, message: 'Only the meeting host can perform this action.' };
  }

  // Only the host or host-approved users may access meeting chat, files, canvas, or polls
  if (!isHost && !isApproved) {
    return { allowed: false, status: 403, message: 'Waiting for host approval to access this meeting.' };
  }

  return { allowed: true, isHost, meeting };
};

module.exports = { verifyMeetingAccess };
