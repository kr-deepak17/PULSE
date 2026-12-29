const mongoose = require('mongoose');
const Meeting = require('../models/Meeting');

const verifyMeetingAccess = async (meetingId, userId, { requireHost = false, allowEnded = false } = {}) => {
  if (typeof meetingId !== 'string' || !meetingId.trim() || meetingId.length > 64 || !userId) {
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

  // Only the host or host-approved users may access meeting chat, files, canvas, polls, AI, or TURN creds
  if (!isHost && !isApproved) {
    return { allowed: false, status: 403, message: 'Waiting for host approval to access this meeting.' };
  }

  // Reject ended meetings (after 30s grace window) for non-hosts on live endpoints to stop post-meeting abuse
  const REJOIN_GRACE_MS = 30 * 1000;
  if (!allowEnded && !isHost && meeting.endTime && Date.now() - new Date(meeting.endTime).getTime() > REJOIN_GRACE_MS) {
    return { allowed: false, status: 410, message: 'This meeting has ended.' };
  }

  return { allowed: true, isHost, meeting };
};

module.exports = { verifyMeetingAccess };
