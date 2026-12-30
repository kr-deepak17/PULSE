const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Meeting = require('../models/Meeting');
const User = require('../models/User');
const { logSecurityEvent } = require('../utils/auditLog');
const File = require('../models/File');
const { verifyMeetingAccess } = require('../utils/meetingAccess');

const toPublicUser = (u) => {
  if (!u) return null;
  return {
    _id: String(u._id),
    fullName: u.fullName,
    profileImage: u.profileImage,
    role: u.role,
  };
};

const isSocketJoined = (s) => Boolean(s && s.meetingId && s.rooms && s.rooms.has(s.meetingId));

const isValidObjectId = (id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);

module.exports = (io) => {
  // Store active polls in memory per meeting
  const activePolls = {};

  // Store users waiting for admittance
  const waitingRooms = {};

  // Store whiteboard stroke history + per-user undo snapshots in memory per meeting
  const whiteboardState = {};

  // Store live spoken voice transcripts in memory per meeting (also persisted in MongoDB)
  const transcriptLogs = {};

  // Auto-end timers for empty rooms (ends meeting after 1 minute with no participants)
  const emptyRoomTimers = {};
  const EMPTY_ROOM_END_MS = 60 * 1000;
  const REJOIN_GRACE_MS = 30 * 1000;

  // Per-socket sliding-window rate limiter (prevents flooding RAM/DB/broadcasts)
  const allowSocketEvent = (s, bucket, max, windowMs) => {
    if (!s._rateBuckets) s._rateBuckets = {};
    const now = Date.now();
    const entry = s._rateBuckets[bucket];
    if (!entry || now - entry.start >= windowMs) {
      s._rateBuckets[bucket] = { start: now, count: 1 };
      return true;
    }
    if (entry.count >= max) return false;
    entry.count += 1;
    return true;
  };

  // Force-eject a socket from a room server-side so a modified client cannot stay connected
  const forceEjectSocket = (targetSocketId, roomId) => {
    const targetSocket = io.sockets.sockets.get(targetSocketId);
    if (!targetSocket || targetSocket.meetingId !== roomId) return;
    targetSocket.leave(roomId);
    targetSocket.meetingId = null;
    io.to(roomId).emit('user-left', {
      socketId: targetSocketId,
      user: toPublicUser(targetSocket.authUser),
    });
  };

  // Authenticate every Socket.io connection via JWT (HS256 pinned + ObjectId validated)
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) {
        return next(new Error('Authentication error: token required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (!decoded || typeof decoded.id !== 'string' || !mongoose.Types.ObjectId.isValid(decoded.id)) {
        return next(new Error('Authentication error: invalid token payload'));
      }

      if (mongoose.connection.readyState !== 1) {
        if (process.env.NODE_ENV === 'production') {
          return next(new Error('Service temporarily unavailable'));
        }
        socket.authUser = {
          _id: String(decoded.id),
          fullName: 'Demo User',
          email: 'demo@example.com',
          profileImage: 'https://ui-avatars.com/api/?name=Demo+User&background=7c3aed&color=fff&size=200',
          role: 'user',
        };
        return next();
      }

      const dbUser = await User.findById(decoded.id).select('_id fullName email profileImage role tokenVersion');
      if (!dbUser) {
        return next(new Error('Authentication error: user not found'));
      }

      const tokenVersion = typeof decoded.tv === 'number' ? decoded.tv : 0;
      const currentVersion = typeof dbUser.tokenVersion === 'number' ? dbUser.tokenVersion : 0;
      if (tokenVersion !== currentVersion) {
        return next(new Error('Authentication error: session revoked'));
      }

      socket.authUser = {
        _id: String(dbUser._id),
        fullName: dbUser.fullName,
        email: dbUser.email,
        profileImage: dbUser.profileImage,
        role: dbUser.role,
      };
      return next();
    } catch (err) {
      return next(new Error('Authentication error: invalid token'));
    }
  });

  const getBoardState = (meetingId) => {
    if (!whiteboardState[meetingId]) {
      whiteboardState[meetingId] = { strokes: [], undoStacks: {}, initialized: false };
    }
    return whiteboardState[meetingId];
  };

  const getUserUndoStack = (board, userId) => {
    if (!board.undoStacks[userId]) {
      board.undoStacks[userId] = [];
    }
    return board.undoStacks[userId];
  };

  const serializeBoardState = (board) => ({
    strokes: board.strokes,
    initialized: board.initialized,
  });

  const isMeetingHost = async (meetingId, userId) => {
    if (typeof meetingId !== 'string' || !meetingId || !userId) return false;
    if (mongoose.connection.readyState !== 1) {
      return process.env.NODE_ENV !== 'production';
    }
    try {
      const meetingDb = await Meeting.findOne({ meetingId }).select('host');
      if (!meetingDb) return false;
      return meetingDb.host.toString() === String(userId);
    } catch (err) {
      console.error('Error checking meeting host:', err);
      return false;
    }
  };

  const isSocketInRoom = (targetSocketId, meetingId) => {
    if (!targetSocketId || !meetingId) return false;
    const s = io.sockets.sockets.get(targetSocketId);
    return Boolean(s && s.meetingId === meetingId && s.rooms && s.rooms.has(meetingId));
  };

  const cancelEmptyRoomEnd = (meetingId) => {
    if (emptyRoomTimers[meetingId]) {
      clearTimeout(emptyRoomTimers[meetingId]);
      delete emptyRoomTimers[meetingId];
    }
  };

  const scheduleEmptyRoomEnd = (meetingId) => {
    if (!meetingId) return;
    const room = io.sockets.adapter.rooms.get(meetingId);
    if (room && room.size > 0) return;

    cancelEmptyRoomEnd(meetingId);
    emptyRoomTimers[meetingId] = setTimeout(async () => {
      delete emptyRoomTimers[meetingId];
      const currentRoom = io.sockets.adapter.rooms.get(meetingId);
      if (currentRoom && currentRoom.size > 0) return;

      try {
        const meetingDb = await Meeting.findOne({ meetingId }).select('endTime');
        if (!meetingDb || meetingDb.endTime) return;
        await Meeting.updateOne(
          { meetingId },
          { $set: { endTime: new Date(Date.now() - 31 * 1000) } }
        );
        console.log(`Auto-ended empty meeting room after 1m: ${meetingId}`);
      } catch (err) {
        console.error('Error auto-ending empty meeting:', err);
      }

      delete activePolls[meetingId];
      delete waitingRooms[meetingId];
      delete whiteboardState[meetingId];
      delete transcriptLogs[meetingId];
    }, EMPTY_ROOM_END_MS);
  };

  const emitBlockedUsersToHost = async (meetingId) => {
    try {
      const updated = await Meeting.findOne({ meetingId })
        .select('host blockedUsers')
        .populate('blockedUsers', 'fullName email profileImage');
      if (!updated) return;

      const hostId = updated.host.toString();
      const clients = io.sockets.adapter.rooms.get(meetingId);
      if (clients) {
        clients.forEach((clientSocketId) => {
          const clientSocket = io.sockets.sockets.get(clientSocketId);
          if (clientSocket && clientSocket.authUser && String(clientSocket.authUser._id) === hostId) {
            io.to(clientSocketId).emit('blocked-users-updated', updated.blockedUsers || []);
          }
        });
      }
    } catch (err) {
      console.error('Error broadcasting blocked users list:', err);
    }
  };

  const ensureAuthorizedRoom = async (socket, payloadMeetingId) => {
    const roomId = socket.meetingId || payloadMeetingId;
    if (!roomId) return null;

    const access = await verifyMeetingAccess(roomId, socket.authUser._id);
    if (!access.allowed) return null;

    if (socket.meetingId !== roomId) {
      socket.meetingId = roomId;
      socket.join(roomId);
    }
    return roomId;
  };

  io.on('connection', (socket) => {
    const authUser = socket.authUser;
    const authUserId = String(authUser._id);
    socket.user = authUser;
    console.log(`Socket connected: ${socket.id} (${authUser.fullName})`);

    // Join a meeting room (strictly verified against DB approval & block list)
    socket.on('join-room', async ({ meetingId, audioMuted, videoMuted } = {}) => {
      if (typeof meetingId !== 'string' || !meetingId.trim() || meetingId.length > 64) return;

      if (mongoose.connection.readyState === 1) {
        try {
          const meetingDb = await Meeting.findOne({ meetingId }).select('host approvedUsers blockedUsers endTime');
          if (!meetingDb) {
            socket.emit('admittance-blocked', { message: 'Meeting not found.' });
            return;
          }
          if (meetingDb.endTime && Date.now() - new Date(meetingDb.endTime).getTime() > REJOIN_GRACE_MS) {
            socket.emit('admittance-blocked', { message: 'This meeting has ended and can no longer be joined.' });
            return;
          }

          const hostId = meetingDb.host.toString();
          const isHost = hostId === authUserId;
          const isBlocked = (meetingDb.blockedUsers || []).some((id) => id.toString() === authUserId);
          const isApproved = isHost || (meetingDb.approvedUsers || []).some((id) => id.toString() === authUserId);

          if (!isHost && isBlocked) {
            socket.emit('admittance-blocked', { message: 'You have been blocked from joining this meeting by the host.' });
            return;
          }
          if (!isApproved) {
            socket.emit('admittance-rejected');
            return;
          }
        } catch (err) {
          console.error('Error verifying join-room access:', err);
          return;
        }
      }

      socket.meetingId = meetingId;
      socket.user = authUser;
      // Preserve caller's actual mic/cam state (default OFF on join) instead of blindly resetting to false
      socket.audioMuted = audioMuted !== undefined ? Boolean(audioMuted) : true;
      socket.videoMuted = videoMuted !== undefined ? Boolean(videoMuted) : true;
      socket.isRaised = false;

      socket.join(meetingId);
      cancelEmptyRoomEnd(meetingId);
      console.log(`User ${authUser.fullName} (${socket.id}) joined room: ${meetingId}`);

      const clients = io.sockets.adapter.rooms.get(meetingId);
      const otherUsers = [];

      if (clients) {
        clients.forEach((clientSocketId) => {
          if (clientSocketId !== socket.id) {
            const clientSocket = io.sockets.sockets.get(clientSocketId);
            if (clientSocket && clientSocket.authUser) {
              otherUsers.push({
                socketId: clientSocketId,
                user: toPublicUser(clientSocket.authUser),
                audioMuted: clientSocket.audioMuted !== undefined ? Boolean(clientSocket.audioMuted) : true,
                videoMuted: clientSocket.videoMuted !== undefined ? Boolean(clientSocket.videoMuted) : true,
                isRaised: Boolean(clientSocket.isRaised),
              });
            }
          }
        });
      }

      socket.emit('room-users', otherUsers);

      const publicUser = toPublicUser(authUser);
      socket.to(meetingId).emit('user-joined', {
        socketId: socket.id,
        user: publicUser,
        audioMuted: socket.audioMuted,
        videoMuted: socket.videoMuted,
        isRaised: false,
      });

      if (activePolls[meetingId]) {
        socket.emit('sync-polls', activePolls[meetingId]);
      }

      socket.emit('board-sync', serializeBoardState(getBoardState(meetingId)));

      // Sync shared voice transcript (from memory or MongoDB after server restart)
      if (!transcriptLogs[meetingId] && mongoose.connection.readyState === 1) {
        try {
          const meetingDb = await Meeting.findOne({ meetingId }).select('transcript');
          if (meetingDb && Array.isArray(meetingDb.transcript) && meetingDb.transcript.length > 0) {
            transcriptLogs[meetingId] = meetingDb.transcript.slice(-300).map((t) => ({
              speaker: String(t.speaker || 'Participant').slice(0, 80),
              text: String(t.text || '').slice(0, 500),
              timestamp: t.timestamp || new Date().toISOString(),
            }));
          }
        } catch (err) {
          console.error('Error loading transcript on join-room:', err);
        }
      }
      socket.emit('transcript-sync', transcriptLogs[meetingId] || []);

      // Sync waiting room requests if joining user is the host
      try {
        const isHost = await isMeetingHost(meetingId, authUserId);
        if (isHost && waitingRooms[meetingId] && waitingRooms[meetingId].length > 0) {
          waitingRooms[meetingId].forEach((waiter) => {
            socket.emit('waiting-user-join-request', {
              socketId: waiter.socketId,
              user: waiter.user,
            });
          });
        }
      } catch (err) {
        console.error('Error syncing waiting room requests on join-room:', err);
      }
    });

    // WebRTC Signaling relays (strictly scoped to sockets actually joined in the same room + rate limited)
    const relaySignaling = (eventName, targetSocketId, extra) => {
      if (!isSocketJoined(socket) || typeof targetSocketId !== 'string' || !targetSocketId) return;
      if (!allowSocketEvent(socket, 'webrtc', 90, 10000)) return;
      if (!isSocketInRoom(targetSocketId, socket.meetingId)) return;
      io.to(targetSocketId).emit(eventName, {
        senderSocketId: socket.id,
        ...extra,
      });
    };

    socket.on('webrtc-offer', ({ targetSocketId, offer }) => {
      relaySignaling('webrtc-offer', targetSocketId, { offer });
    });

    socket.on('webrtc-answer', ({ targetSocketId, answer }) => {
      relaySignaling('webrtc-answer', targetSocketId, { answer });
    });

    socket.on('webrtc-candidate', ({ targetSocketId, candidate }) => {
      relaySignaling('webrtc-candidate', targetSocketId, { candidate });
    });

    socket.on('request-video-resync', ({ targetSocketId }) => {
      relaySignaling('request-video-resync', targetSocketId, {});
    });

    // Real-Time Chat Relays (validated, room-verified, rate-limited, length-capped, email stripped)
    socket.on('send-message', (messageData) => {
      if (!isSocketJoined(socket) || !messageData) return;
      if (!allowSocketEvent(socket, 'chat', 30, 60000)) return;
      const text = typeof messageData.message === 'string' ? messageData.message.trim().slice(0, 2000) : '';
      if (!text) return;
      socket.to(socket.meetingId).emit('message-received', {
        _id: typeof messageData._id === 'string' ? messageData._id.slice(0, 64) : undefined,
        meetingId: socket.meetingId,
        timestamp: new Date().toISOString(),
        message: text,
        sender: toPublicUser(authUser),
      });
    });

    // Interactive Whiteboard Draw sync + persistence (server-pinned identity)
    socket.on('request-board-sync', async (payload) => {
      const roomId = await ensureAuthorizedRoom(socket, payload?.meetingId);
      if (!roomId) return;
      socket.emit('board-sync', serializeBoardState(getBoardState(roomId)));
    });

    socket.on('draw', async (drawData) => {
      if (!allowSocketEvent(socket, 'draw', 160, 2000)) return;
      const roomId = await ensureAuthorizedRoom(socket, drawData?.meetingId);
      if (!roomId || !drawData) return;

      const board = getBoardState(roomId);
      board.initialized = true;

      // Always trust server-authenticated identity, never client payload
      const ownerId = authUserId;
      const ownerName = authUser.fullName;

      if (drawData.type === 'start-draw') {
        const strokeId = drawData.strokeId || `${ownerId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        board.strokes.push({
          id: strokeId,
          ownerId,
          segments: [],
        });
        if (board.strokes.length > 300) {
          board.strokes.shift();
        }
        const userStack = getUserUndoStack(board, ownerId);
        userStack.push({ kind: 'stroke', strokeId });
        if (userStack.length > 50) {
          userStack.shift();
        }
        socket.to(roomId).emit('draw', { type: 'start-draw', strokeId, ownerId, ownerName });
        return;
      }

      let targetStroke = null;
      if (drawData.strokeId) {
        targetStroke = board.strokes.find((s) => s.id === drawData.strokeId && String(s.ownerId) === ownerId);
      }
      if (!targetStroke) {
        for (let i = board.strokes.length - 1; i >= 0; i--) {
          if (String(board.strokes[i].ownerId) === ownerId) {
            targetStroke = board.strokes[i];
            break;
          }
        }
      }
      if (!targetStroke) {
        const fallbackId = drawData.strokeId || `${ownerId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        targetStroke = { id: fallbackId, ownerId, segments: [] };
        board.strokes.push(targetStroke);
      }

      const nx0 = Number(drawData.x0);
      const ny0 = Number(drawData.y0);
      const nx1 = Number(drawData.x1);
      const ny1 = Number(drawData.y1);
      const cleanSegment = {
        type: String(drawData.type || 'pencil').slice(0, 24),
        x0: Number.isFinite(nx0) ? nx0 : 0,
        y0: Number.isFinite(ny0) ? ny0 : 0,
        x1: Number.isFinite(nx1) ? nx1 : 0,
        y1: Number.isFinite(ny1) ? ny1 : 0,
        strokeColor: String(drawData.strokeColor || '#8b5cf6').slice(0, 24),
        size: Math.min(48, Math.max(1, Number(drawData.size) || 4)),
        strokeId: targetStroke.id,
        ownerId,
        ownerName,
      };
      if (targetStroke.segments.length >= 2000) return;
      targetStroke.segments.push(cleanSegment);

      socket.to(roomId).emit('draw', cleanSegment);
    });

    socket.on('clear-board', async (payload) => {
      const roomId = await ensureAuthorizedRoom(socket, payload?.meetingId);
      if (!roomId) return;

      const board = getBoardState(roomId);
      board.initialized = true;
      const clearAllRequested = Boolean(payload?.clearAll);

      if (clearAllRequested) {
        const hostAllowed = await isMeetingHost(roomId, authUserId);
        if (!hostAllowed) {
          socket.emit('board-sync', serializeBoardState(board));
          return;
        }
        if (board.strokes.length > 0) {
          const hostStack = getUserUndoStack(board, authUserId);
          hostStack.push({ kind: 'clear-all', strokes: [...board.strokes] });
          if (hostStack.length > 50) hostStack.shift();

          const strokesByOwner = {};
          board.strokes.forEach((s) => {
            const owner = String(s.ownerId || '');
            if (!owner || owner === authUserId) return;
            if (!strokesByOwner[owner]) strokesByOwner[owner] = [];
            strokesByOwner[owner].push(s);
          });
          Object.entries(strokesByOwner).forEach(([ownerId, ownerStrokes]) => {
            const ownerStack = getUserUndoStack(board, ownerId);
            ownerStack.push({ kind: 'clear-mine', strokes: ownerStrokes });
            if (ownerStack.length > 50) ownerStack.shift();
          });
        }
        board.strokes = [];
        io.to(roomId).emit('clear-board', { clearAll: true, byUserId: authUserId });
      } else {
        const removedMine = board.strokes.filter((s) => String(s.ownerId) === authUserId);
        if (removedMine.length > 0) {
          const userStack = getUserUndoStack(board, authUserId);
          userStack.push({ kind: 'clear-mine', strokes: removedMine });
          if (userStack.length > 50) userStack.shift();
        }
        board.strokes = board.strokes.filter((s) => String(s.ownerId) !== authUserId);
        io.to(roomId).emit('clear-board', { clearAll: false, ownerId: authUserId });
      }
    });

    socket.on('undo-board', async (payload) => {
      const roomId = await ensureAuthorizedRoom(socket, payload?.meetingId);
      if (!roomId) return;

      const board = getBoardState(roomId);
      board.initialized = true;
      const userStack = getUserUndoStack(board, authUserId);
      const latestAction = userStack.length > 0 ? userStack[userStack.length - 1] : null;

      if (latestAction && latestAction.kind === 'move') {
        userStack.pop();
        const target = board.strokes.find((s) => s.id === latestAction.strokeId);
        if (target && Array.isArray(latestAction.prevSegments)) {
          target.segments = latestAction.prevSegments;
          io.to(roomId).emit('stroke-moved', {
            strokeId: target.id,
            segments: target.segments,
            ownerId: authUserId,
          });
        }
        return;
      }

      if (latestAction && (latestAction.kind === 'clear-mine' || latestAction.kind === 'clear-all')) {
        if (latestAction.kind === 'clear-all') {
          const hostAllowed = await isMeetingHost(roomId, authUserId);
          if (!hostAllowed) return;
        }
        userStack.pop();
        const existingIds = new Set(board.strokes.map((s) => s.id));
        const restored = latestAction.strokes.filter((s) => s && !existingIds.has(s.id));
        board.strokes.push(...restored);
        io.to(roomId).emit('board-sync', serializeBoardState(board));
        return;
      }

      let removeIdx = -1;
      if (payload?.strokeId) {
        removeIdx = board.strokes.findIndex(
          (s) => s.id === payload.strokeId && String(s.ownerId) === authUserId
        );
      } else {
        for (let i = board.strokes.length - 1; i >= 0; i--) {
          if (String(board.strokes[i].ownerId) === authUserId) {
            removeIdx = i;
            break;
          }
        }
      }

      if (removeIdx !== -1) {
        const [removed] = board.strokes.splice(removeIdx, 1);
        for (let i = userStack.length - 1; i >= 0; i--) {
          if (userStack[i].kind === 'stroke' && userStack[i].strokeId === removed.id) {
            userStack.splice(i, 1);
            break;
          }
        }
        socket.to(roomId).emit('undo-board', { strokeId: removed.id, ownerId: authUserId });
      }
    });

    // Move/reposition an existing shape or stroke (owner or host)
    socket.on('move-stroke', async (payload) => {
      const roomId = await ensureAuthorizedRoom(socket, payload?.meetingId);
      if (!roomId || !payload?.strokeId || !Array.isArray(payload?.segments) || payload.segments.length > 2000) return;

      const board = getBoardState(roomId);
      board.initialized = true;
      const target = board.strokes.find((s) => s.id === payload.strokeId);
      if (!target) return;

      const isOwner = String(target.ownerId) === authUserId;
      if (!isOwner) {
        const hostAllowed = await isMeetingHost(roomId, authUserId);
        if (!hostAllowed) return;
      }

      const sanitizedSegments = payload.segments.map((seg) => {
        if (!seg || typeof seg !== 'object') return null;
        const sx0 = Number(seg.x0);
        const sy0 = Number(seg.y0);
        const sx1 = Number(seg.x1);
        const sy1 = Number(seg.y1);
        return {
          type: String(seg.type || 'pencil').slice(0, 24),
          x0: Number.isFinite(sx0) ? sx0 : 0,
          y0: Number.isFinite(sy0) ? sy0 : 0,
          x1: Number.isFinite(sx1) ? sx1 : 0,
          y1: Number.isFinite(sy1) ? sy1 : 0,
          strokeColor: String(seg.strokeColor || '#8b5cf6').slice(0, 24),
          size: Math.min(48, Math.max(1, Number(seg.size) || 4)),
          strokeId: target.id,
          ownerId: String(target.ownerId),
          ownerName: authUser.fullName,
        };
      }).filter(Boolean);
      if (sanitizedSegments.length === 0) return;

      if (payload.commit && Array.isArray(payload.prevSegments) && payload.prevSegments.length <= 2000) {
        const userStack = getUserUndoStack(board, authUserId);
        userStack.push({
          kind: 'move',
          strokeId: target.id,
          prevSegments: target.segments,
        });
        if (userStack.length > 50) userStack.shift();
      }

      target.segments = sanitizedSegments;
      socket.to(roomId).emit('stroke-moved', {
        strokeId: target.id,
        segments: target.segments,
        ownerId: authUserId,
      });
    });

    // File Upload sync notice (DB-verified so attackers cannot spoof fake links/files)
    socket.on('file-uploaded', async (fileData) => {
      if (!isSocketJoined(socket) || !fileData) return;
      if (mongoose.connection.readyState === 1) {
        const fileId = typeof fileData._id === 'string' ? fileData._id : '';
        if (!isValidObjectId(fileId)) return;
        try {
          const fileRecord = await File.findOne({ _id: fileId, meetingId: socket.meetingId })
            .populate('uploadedBy', 'fullName profileImage');
          if (!fileRecord) return;
          socket.to(socket.meetingId).emit('file-received', fileRecord);
        } catch (err) {
          console.error('Error verifying file-uploaded event:', err);
        }
        return;
      }
      if (process.env.NODE_ENV !== 'production') {
        socket.to(socket.meetingId).emit('file-received', fileData);
      }
    });

    // Hand Raising sync
    socket.on('toggle-hand-raise', (isRaised) => {
      if (!isSocketJoined(socket)) return;
      socket.isRaised = Boolean(isRaised);
      socket.to(socket.meetingId).emit('hand-raised-status', {
        socketId: socket.id,
        isRaised: socket.isRaised,
      });
    });

    // Mute/Camera toggle broadcast
    socket.on('toggle-mute', ({ trackType, isMuted } = {}) => {
      if (!isSocketJoined(socket)) return;
      if (trackType !== 'audio' && trackType !== 'video') return;
      if (trackType === 'audio') socket.audioMuted = Boolean(isMuted);
      else socket.videoMuted = Boolean(isMuted);
      socket.to(socket.meetingId).emit('mute-status-changed', {
        socketId: socket.id,
        trackType,
        isMuted: Boolean(isMuted),
      });
    });

    // Live Voice-to-Text transcript entry (room-verified, rate-limited, server-pinned speaker)
    socket.on('transcript-entry', async ({ text } = {}) => {
      if (!isSocketJoined(socket)) return;
      if (!allowSocketEvent(socket, 'transcript', 25, 60000)) return;
      const cleanText = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
      if (cleanText.length < 2) return;
      const roomId = socket.meetingId;
      const entry = {
        speaker: String(authUser.fullName || 'Participant').slice(0, 80),
        text: cleanText,
        timestamp: new Date().toISOString(),
      };
      if (!transcriptLogs[roomId]) transcriptLogs[roomId] = [];
      transcriptLogs[roomId].push(entry);
      if (transcriptLogs[roomId].length > 300) {
        transcriptLogs[roomId].shift();
      }
      io.to(roomId).emit('transcript-updated', entry);

      if (mongoose.connection.readyState === 1) {
        try {
          await Meeting.updateOne(
            { meetingId: roomId },
            { $push: { transcript: { $each: [entry], $slice: -300 } } }
          );
        } catch (err) {
          console.error('Error persisting transcript entry:', err);
        }
      }
    });

    // Emoji reactions
    socket.on('send-emoji', (emoji) => {
      if (!isSocketJoined(socket) || typeof emoji !== 'string') return;
      if (!allowSocketEvent(socket, 'emoji', 20, 10000)) return;
      const clean = emoji.trim().slice(0, 8);
      if (!clean) return;
      io.to(socket.meetingId).emit('emoji-received', {
        socketId: socket.id,
        emoji: clean,
      });
    });

    // Polls controls (strict host verification for create/delete)
    socket.on('request-polls-sync', async (payload) => {
      const meetingId = await ensureAuthorizedRoom(socket, payload?.meetingId);
      if (!meetingId) return;
      socket.emit('sync-polls', activePolls[meetingId] || []);
    });

    socket.on('create-poll', async (pollData) => {
      const meetingId = await ensureAuthorizedRoom(socket, pollData?.meetingId);
      if (!meetingId) return;

      const hostAllowed = await isMeetingHost(meetingId, authUserId);
      if (!hostAllowed) return;

      if (!activePolls[meetingId]) activePolls[meetingId] = [];
      if (activePolls[meetingId].length >= 20) return;

      const options = Array.isArray(pollData?.options)
        ? pollData.options.slice(0, 8).map((opt) => ({ text: String(opt).trim().slice(0, 120), votes: [] })).filter((o) => o.text)
        : [];
      const question = String(pollData?.question || '').trim().slice(0, 200);
      if (!question || options.length < 2) return;

      const newPoll = {
        id: Date.now().toString(),
        question,
        options,
        creatorSocketId: socket.id,
        creatorId: authUserId,
        creatorName: authUser.fullName,
      };

      activePolls[meetingId].unshift(newPoll);
      io.to(meetingId).emit('poll-created', newPoll);
    });

    socket.on('cast-vote', async ({ pollId, optionIndex, meetingId: payloadMeetingId } = {}) => {
      const meetingId = await ensureAuthorizedRoom(socket, payloadMeetingId);
      if (!meetingId || !activePolls[meetingId]) return;
      if (!Number.isInteger(optionIndex) || optionIndex < 0) return;

      const poll = activePolls[meetingId].find((p) => p.id === pollId);
      if (poll && poll.options[optionIndex]) {
        poll.options.forEach((opt) => {
          opt.votes = opt.votes.filter((id) => id !== authUserId);
        });
        poll.options[optionIndex].votes.push(authUserId);
        io.to(meetingId).emit('poll-updated', poll);
      }
    });

    socket.on('delete-poll', async ({ pollId, meetingId: payloadMeetingId }) => {
      const meetingId = await ensureAuthorizedRoom(socket, payloadMeetingId);
      if (!meetingId || !activePolls[meetingId]) return;

      const hostAllowed = await isMeetingHost(meetingId, authUserId);
      if (!hostAllowed) return;

      activePolls[meetingId] = activePolls[meetingId].filter((p) => p.id !== pollId);
      io.to(meetingId).emit('poll-deleted', { pollId });
    });

    // Waiting Room requests (NEVER sets socket.meetingId so unapproved users cannot access the room!)
    socket.on('request-admittance', async ({ meetingId } = {}) => {
      if (!allowSocketEvent(socket, 'admit', 6, 60000)) return;
      if (typeof meetingId !== 'string' || !meetingId.trim() || meetingId.length > 64) return;
      if (mongoose.connection.readyState !== 1) {
        if (process.env.NODE_ENV === 'production') {
          socket.emit('admittance-blocked', { message: 'Service temporarily unavailable.' });
          return;
        }
      }
      socket.waitingMeetingId = meetingId;
      const publicUser = toPublicUser(authUser);

      try {
        const meetingDb = await Meeting.findOne({ meetingId }).select('host approvedUsers blockedUsers endTime');
        if (meetingDb) {
          const hostId = meetingDb.host.toString();
          if (meetingDb.endTime && Date.now() - new Date(meetingDb.endTime).getTime() > REJOIN_GRACE_MS) {
            socket.emit('admittance-blocked', {
              message: 'This meeting has ended and can no longer be joined.',
            });
            return;
          }

          const isBlocked = (meetingDb.blockedUsers || []).some((id) => id.toString() === authUserId);
          const isApproved =
            authUserId === hostId ||
            (meetingDb.approvedUsers || []).some((id) => id.toString() === authUserId);

          if (isBlocked) {
            socket.emit('admittance-blocked', {
              message: 'You have been blocked from joining this meeting by the host.',
            });
            return;
          }

          if (isApproved) {
            socket.emit('admittance-approved');
            return;
          }

          console.log(`User ${authUser.fullName} requesting admittance to room ${meetingId}`);
          if (!waitingRooms[meetingId]) waitingRooms[meetingId] = [];
          if (!waitingRooms[meetingId].some((w) => w.socketId === socket.id)) {
            if (waitingRooms[meetingId].length >= 50) return;
            waitingRooms[meetingId].push({ socketId: socket.id, user: publicUser });
          }

          const clients = io.sockets.adapter.rooms.get(meetingId);
          if (clients) {
            clients.forEach((clientSocketId) => {
              const clientSocket = io.sockets.sockets.get(clientSocketId);
              if (clientSocket && clientSocket.authUser && String(clientSocket.authUser._id) === hostId) {
                io.to(clientSocketId).emit('waiting-user-join-request', {
                  socketId: socket.id,
                  user: publicUser,
                });
              }
            });
          }
          return;
        }
      } catch (err) {
        console.error('Error checking meeting admittance rules:', err);
      }
    });

    socket.on('approve-user', async ({ guestSocketId, meetingId: payloadMeetingId } = {}) => {
      const meetingId = isSocketJoined(socket) ? socket.meetingId : (typeof payloadMeetingId === 'string' ? payloadMeetingId : '');
      if (!meetingId || !guestSocketId) return;

      const hostAllowed = await isMeetingHost(meetingId, authUserId);
      if (!hostAllowed) return;

      // Ensure the target guest is actually waiting for THIS meeting room
      const entry = (waitingRooms[meetingId] || []).find((item) => item.socketId === guestSocketId);
      if (!entry && !isSocketInRoom(guestSocketId, meetingId)) return;

      let guestUserId = entry?.user?._id ? String(entry.user._id) : null;
      if (waitingRooms[meetingId]) {
        waitingRooms[meetingId] = waitingRooms[meetingId].filter((item) => item.socketId !== guestSocketId);
      }
      if (!guestUserId) {
        const guestSocket = io.sockets.sockets.get(guestSocketId);
        if (guestSocket?.authUser?._id && guestSocket.waitingMeetingId === meetingId) {
          guestUserId = String(guestSocket.authUser._id);
        }
      }

      if (guestUserId && isValidObjectId(guestUserId)) {
        try {
          await Meeting.updateOne(
            { meetingId },
            {
              $addToSet: { approvedUsers: guestUserId, participants: guestUserId },
              $pull: { blockedUsers: guestUserId },
            }
          );
          await emitBlockedUsersToHost(meetingId);
          logSecurityEvent('meeting.user_approved', { actorId: authUserId, targetId: guestUserId, meetingId });
        } catch (err) {
          console.error('Error saving approved user:', err);
        }
      }

      io.to(guestSocketId).emit('admittance-approved');
    });

    socket.on('reject-user', async ({ guestSocketId, meetingId: payloadMeetingId } = {}) => {
      const meetingId = isSocketJoined(socket) ? socket.meetingId : (typeof payloadMeetingId === 'string' ? payloadMeetingId : '');
      if (!meetingId || !guestSocketId) return;

      const hostAllowed = await isMeetingHost(meetingId, authUserId);
      if (!hostAllowed) return;

      const inWaiting = (waitingRooms[meetingId] || []).some((item) => item.socketId === guestSocketId);
      if (!inWaiting && !isSocketInRoom(guestSocketId, meetingId)) return;

      if (waitingRooms[meetingId]) {
        waitingRooms[meetingId] = waitingRooms[meetingId].filter((item) => item.socketId !== guestSocketId);
      }
      io.to(guestSocketId).emit('admittance-rejected');
    });

    socket.on('restrict-participant', async ({ targetSocketId, targetUserId, meetingId: payloadMeetingId } = {}) => {
      const meetingId = isSocketJoined(socket) ? socket.meetingId : (typeof payloadMeetingId === 'string' ? payloadMeetingId : '');
      if (!meetingId) return;

      const hostAllowed = await isMeetingHost(meetingId, authUserId);
      if (!hostAllowed) return;

      let userIdToRestrict = isValidObjectId(targetUserId) ? targetUserId : null;
      if (!userIdToRestrict && targetSocketId && isSocketInRoom(targetSocketId, meetingId)) {
        const targetSocket = io.sockets.sockets.get(targetSocketId);
        if (targetSocket?.authUser?._id) userIdToRestrict = String(targetSocket.authUser._id);
      }
      if (userIdToRestrict === authUserId) return;

      if (userIdToRestrict && isValidObjectId(userIdToRestrict)) {
        try {
          await Meeting.updateOne({ meetingId }, { $pull: { approvedUsers: userIdToRestrict } });
        } catch (err) {
          console.error('Error restricting user:', err);
        }
      }

      if (targetSocketId && isSocketInRoom(targetSocketId, meetingId)) {
        io.to(targetSocketId).emit('restricted-command', {
          message: 'The host restricted your access. You will need permission to rejoin this meeting.',
        });
        setTimeout(() => forceEjectSocket(targetSocketId, meetingId), 150);
      }
    });

    socket.on('block-participant', async ({ targetSocketId, targetUserId, meetingId: payloadMeetingId } = {}) => {
      const meetingId = isSocketJoined(socket) ? socket.meetingId : (typeof payloadMeetingId === 'string' ? payloadMeetingId : '');
      if (!meetingId) return;

      const hostAllowed = await isMeetingHost(meetingId, authUserId);
      if (!hostAllowed) return;

      const inSameRoom = targetSocketId ? isSocketInRoom(targetSocketId, meetingId) : false;
      let userIdToBlock = isValidObjectId(targetUserId) ? targetUserId : null;
      if (!userIdToBlock && inSameRoom) {
        const targetSocket = io.sockets.sockets.get(targetSocketId);
        if (targetSocket?.authUser?._id) userIdToBlock = String(targetSocket.authUser._id);
      }
      if (userIdToBlock === authUserId) return;

      if (waitingRooms[meetingId]) {
        waitingRooms[meetingId] = waitingRooms[meetingId].filter(
          (item) => item.socketId !== targetSocketId && String(item.user?._id) !== String(userIdToBlock)
        );
      }

      if (userIdToBlock && isValidObjectId(userIdToBlock)) {
        try {
          await Meeting.updateOne(
            { meetingId },
            {
              $addToSet: { blockedUsers: userIdToBlock },
              $pull: { approvedUsers: userIdToBlock },
            }
          );
          await emitBlockedUsersToHost(meetingId);
          logSecurityEvent('meeting.user_blocked', { actorId: authUserId, targetId: userIdToBlock, meetingId });
        } catch (err) {
          console.error('Error blocking user:', err);
        }
      }

      if (targetSocketId && inSameRoom) {
        io.to(targetSocketId).emit('blocked-command', {
          message: 'You have been blocked from this meeting by the host.',
        });
        setTimeout(() => forceEjectSocket(targetSocketId, meetingId), 150);
      }
    });

    socket.on('unblock-participant', async ({ targetUserId, meetingId: payloadMeetingId } = {}) => {
      const meetingId = isSocketJoined(socket) ? socket.meetingId : (typeof payloadMeetingId === 'string' ? payloadMeetingId : '');
      if (!meetingId || !isValidObjectId(targetUserId)) return;

      const hostAllowed = await isMeetingHost(meetingId, authUserId);
      if (!hostAllowed) return;

      try {
        await Meeting.updateOne({ meetingId }, { $pull: { blockedUsers: targetUserId } });
        await emitBlockedUsersToHost(meetingId);
        logSecurityEvent('meeting.user_unblocked', { actorId: authUserId, targetId: targetUserId, meetingId });
      } catch (err) {
        console.error('Error unblocking user:', err);
      }
    });

    // Moderator Controls (strictly host-only AND scoped to same joined meeting room!)
    socket.on('mute-participant', async ({ targetSocketId, trackType, muteState } = {}) => {
      if (!isSocketJoined(socket) || !isSocketInRoom(targetSocketId, socket.meetingId)) return;
      const hostAllowed = await isMeetingHost(socket.meetingId, authUserId);
      if (!hostAllowed) return;
      io.to(targetSocketId).emit('mute-command', { trackType: trackType === 'video' ? 'video' : 'audio', muteState: Boolean(muteState) });
    });

    socket.on('remove-participant', async ({ targetSocketId } = {}) => {
      if (!isSocketJoined(socket) || !isSocketInRoom(targetSocketId, socket.meetingId)) return;
      const hostAllowed = await isMeetingHost(socket.meetingId, authUserId);
      if (!hostAllowed) return;
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket && targetSocket.authUser && String(targetSocket.authUser._id) === authUserId) return;
      const roomId = socket.meetingId;
      logSecurityEvent('meeting.user_kicked', {
        actorId: authUserId,
        targetId: targetSocket?.authUser?._id || '',
        meetingId: roomId,
      });
      io.to(targetSocketId).emit('kick-command');
      // Force-eject server-side too so a modified client cannot remain in the room
      setTimeout(() => forceEjectSocket(targetSocketId, roomId), 150);
    });

    // End meeting for everyone handler (strictly host-only)
    socket.on('end-meeting', async (payload) => {
      const meetingId = isSocketJoined(socket) ? socket.meetingId : (typeof payload?.meetingId === 'string' ? payload.meetingId : '');
      if (!meetingId) return;

      const hostAllowed = await isMeetingHost(meetingId, authUserId);
      if (!hostAllowed) return;

      try {
        await Meeting.updateOne({ meetingId }, { $set: { endTime: new Date() } });
      } catch (err) {
        console.error('Error setting endTime on end-meeting:', err);
      }

      console.log(`Host ended meeting room: ${meetingId}`);
      cancelEmptyRoomEnd(meetingId);
      io.to(meetingId).emit('meeting-ended');
      delete activePolls[meetingId];
      delete waitingRooms[meetingId];
      delete whiteboardState[meetingId];
      delete transcriptLogs[meetingId];
    });

    socket.on('leave-room', () => {
      const waitId = socket.waitingMeetingId;
      if (waitId && waitingRooms[waitId]) {
        waitingRooms[waitId] = waitingRooms[waitId].filter((item) => item.socketId !== socket.id);
        socket.waitingMeetingId = null;
      }

      if (!isSocketJoined(socket)) return;
      const meetingId = socket.meetingId;

      socket.leave(meetingId);
      socket.to(meetingId).emit('user-left', {
        socketId: socket.id,
        user: toPublicUser(authUser),
      });

      if (waitingRooms[meetingId]) {
        waitingRooms[meetingId] = waitingRooms[meetingId].filter((item) => item.socketId !== socket.id);
      }

      socket.meetingId = null;
      scheduleEmptyRoomEnd(meetingId);
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
      const waitId = socket.waitingMeetingId;
      if (waitId && waitingRooms[waitId]) {
        waitingRooms[waitId] = waitingRooms[waitId].filter((item) => item.socketId !== socket.id);
      }

      const meetingId = socket.meetingId;
      if (meetingId) {
        socket.to(meetingId).emit('user-left', {
          socketId: socket.id,
          user: toPublicUser(authUser),
        });

        if (waitingRooms[meetingId]) {
          waitingRooms[meetingId] = waitingRooms[meetingId].filter((item) => item.socketId !== socket.id);
        }

        scheduleEmptyRoomEnd(meetingId);
      }
    });
  });
};
