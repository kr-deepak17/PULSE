const mongoose = require('mongoose');
const Meeting = require('../models/Meeting');

const verifyMeetingAccess = async (meetingId, userId, { requireHost = false } = {}) => {
  if (!meetingId || !userId) {
    return { allowed: false, status: 400, message: 'Invalid meeting or user' };
  }

  // Offline demo mode fallback
  if (mongoose.connection.readyState !== 1) {
    return { allowed: true, isHost: true, meeting: null };
  }

  const meeting = await Meeting.findOne({ meetingId }).select('host participants approvedUsers blockedUsers endTime');
  if (!meeting) {
    return { allowed: false, status: 404, message: 'Meeting not found' };
  }

  const userIdStr = String(userId);
  const isHost = meeting.host.toString() === userIdStr;
  const isBlocked = (meeting.blockedUsers || []).some((id) => id.toString() === userIdStr);
  const isParticipant = (meeting.participants || []).some((id) => id.toString() === userIdStr);
  const isApproved = (meeting.approvedUsers || []).some((id) => id.toString() === userIdStr);

  if (!isHost && isBlocked) {
    return { allowed: false, status: 403, message: 'You have been blocked from this meeting.' };
  }

  if (requireHost && !isHost) {
    return { allowed: false, status: 403, message: 'Only the meeting host can perform this action.' };
  }

  if (!isHost && !isParticipant && !isApproved) {
    return { allowed: false, status: 403, message: 'Not authorized to access this meeting.' };
  }

  return { allowed: true, isHost, meeting };
};

module.exports = { verifyMeetingAccess };
