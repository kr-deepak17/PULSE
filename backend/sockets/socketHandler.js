const Meeting = require('../models/Meeting');

module.exports = (io) => {
  // Store active polls in memory per meeting
  // Structure: { meetingId: [ { id, question, options: [{text, votes: []}], creatorSocketId } ] }
  const activePolls = {};

  // Store users waiting for admittance
  // Structure: { meetingId: [ { socketId, user } ] }
  const waitingRooms = {};

  // Store whiteboard stroke history + per-user undo snapshots in memory per meeting
  // Structure: { meetingId: { strokes: [ { id, ownerId, segments } ], undoStacks: { [userId]: [ { kind, strokes } ] }, initialized: boolean } }
  const whiteboardState = {};

  // Auto-end timers for empty rooms (ends meeting after 1 minute with no participants)
  const emptyRoomTimers = {};
  const EMPTY_ROOM_END_MS = 60 * 1000; // 1 minute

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
        // Mark ended immediately once the 1-minute empty grace window passes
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
    }, EMPTY_ROOM_END_MS);
  };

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
    if (!meetingId || !userId) return false;
    try {
      const meetingDb = await Meeting.findOne({ meetingId }).select('host');
      if (!meetingDb) return false;
      return meetingDb.host.toString() === userId.toString();
    } catch (err) {
      console.error('Error checking meeting host:', err);
      return false;
    }
  };

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Join a meeting room (direct entry or after host approves)
    socket.on('join-room', async ({ meetingId, user }) => {
      socket.meetingId = meetingId;
      socket.user = user;
      socket.audioMuted = false;
      socket.videoMuted = false;
      socket.isRaised = false;

      // Join the socket.io room channel
      socket.join(meetingId);
      cancelEmptyRoomEnd(meetingId);
      console.log(`User ${user.fullName} (${socket.id}) joined room: ${meetingId}`);

      // Retrieve all other sockets in this room to establish WebRTC peer mesh
      const clients = io.sockets.adapter.rooms.get(meetingId);
      const otherUsers = [];

      if (clients) {
        clients.forEach((clientSocketId) => {
          if (clientSocketId !== socket.id) {
            const clientSocket = io.sockets.sockets.get(clientSocketId);
            if (clientSocket && clientSocket.user) {
              otherUsers.push({
                socketId: clientSocketId,
                user: clientSocket.user,
                audioMuted: clientSocket.audioMuted || false,
                videoMuted: clientSocket.videoMuted || false,
                isRaised: clientSocket.isRaised || false,
              });
            }
          }
        });
      }

      // Send the list of existing participants back to the joiner
      socket.emit('room-users', otherUsers);

      // Broadcast join event to all existing peers in the meeting
      socket.to(meetingId).emit('user-joined', {
        socketId: socket.id,
        user: socket.user,
        audioMuted: socket.audioMuted || false,
        videoMuted: socket.videoMuted || false,
        isRaised: socket.isRaised || false,
      });

      // Synchronize existing polls for this room to the joining user
      if (activePolls[meetingId]) {
        socket.emit('sync-polls', activePolls[meetingId]);
      }

      // Synchronize existing whiteboard state for this room to the joining user
      socket.emit('board-sync', serializeBoardState(getBoardState(meetingId)));

      // Check if this joining user is the host
      try {
        const meetingDb = await Meeting.findOne({ meetingId });
        if (meetingDb && meetingDb.host.toString() === user._id.toString()) {
          // Send all currently waiting requests in the waiting room to this host
          if (waitingRooms[meetingId] && waitingRooms[meetingId].length > 0) {
            waitingRooms[meetingId].forEach((waiter) => {
              socket.emit('waiting-user-join-request', {
                socketId: waiter.socketId,
                user: waiter.user,
              });
            });
          }
        }
      } catch (err) {
        console.error('Error syncing waiting room requests on join-room:', err);
      }
    });

    // WebRTC Signaling relays
    socket.on('webrtc-offer', ({ targetSocketId, offer }) => {
      io.to(targetSocketId).emit('webrtc-offer', {
        senderSocketId: socket.id,
        offer,
      });
    });

    socket.on('webrtc-answer', ({ targetSocketId, answer }) => {
      io.to(targetSocketId).emit('webrtc-answer', {
        senderSocketId: socket.id,
        answer,
      });
    });

    socket.on('webrtc-candidate', ({ targetSocketId, candidate }) => {
      io.to(targetSocketId).emit('webrtc-candidate', {
        senderSocketId: socket.id,
        candidate,
      });
    });

    // Real-Time Chat Relays
    socket.on('send-message', (messageData) => {
      if (socket.meetingId) {
        socket.to(socket.meetingId).emit('message-received', messageData);
      }
    });

    // Interactive Whiteboard Draw sync + persistence
    socket.on('request-board-sync', (payload) => {
      const roomId = socket.meetingId || payload?.meetingId;
      if (roomId) {
        if (!socket.meetingId) {
          socket.meetingId = roomId;
          socket.join(roomId);
        }
        socket.emit('board-sync', serializeBoardState(getBoardState(roomId)));
      }
    });

    socket.on('draw', (drawData) => {
      const roomId = socket.meetingId || drawData?.meetingId;
      if (roomId) {
        if (!socket.meetingId) {
          socket.meetingId = roomId;
          socket.join(roomId);
        }
        const board = getBoardState(roomId);
        board.initialized = true;

        const ownerId = String(socket.user?._id || drawData?.ownerId || 'anon');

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
          socket.to(roomId).emit('draw', { ...drawData, strokeId, ownerId });
          return;
        }

        let targetStroke = null;
        if (drawData.strokeId) {
          targetStroke = board.strokes.find((s) => s.id === drawData.strokeId);
        }
        if (!targetStroke) {
          for (let i = board.strokes.length - 1; i >= 0; i--) {
            if (board.strokes[i].ownerId === ownerId) {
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

        const { meetingId: _m, ...cleanSegment } = drawData;
        cleanSegment.strokeId = targetStroke.id;
        cleanSegment.ownerId = ownerId;
        targetStroke.segments.push(cleanSegment);

        socket.to(roomId).emit('draw', cleanSegment);
      }
    });

    socket.on('clear-board', async (payload) => {
      const roomId = socket.meetingId || payload?.meetingId;
      if (!roomId) return;
      if (!socket.meetingId) {
        socket.meetingId = roomId;
        socket.join(roomId);
      }

      const board = getBoardState(roomId);
      board.initialized = true;
      const requesterId = String(socket.user?._id || payload?.userId || '');
      const clearAllRequested = Boolean(payload?.clearAll);

      if (clearAllRequested) {
        const hostAllowed = await isMeetingHost(roomId, requesterId);
        if (!hostAllowed) {
          socket.emit('board-sync', serializeBoardState(board));
          return;
        }
        if (board.strokes.length > 0) {
          // Host can undo the entire board back
          const hostStack = getUserUndoStack(board, requesterId);
          hostStack.push({ kind: 'clear-all', strokes: [...board.strokes] });
          if (hostStack.length > 50) {
            hostStack.shift();
          }

          // Each attendee can also undo to restore their own cleared strokes
          const strokesByOwner = {};
          board.strokes.forEach((s) => {
            const owner = String(s.ownerId || '');
            if (!owner || owner === requesterId) return;
            if (!strokesByOwner[owner]) {
              strokesByOwner[owner] = [];
            }
            strokesByOwner[owner].push(s);
          });
          Object.entries(strokesByOwner).forEach(([ownerId, ownerStrokes]) => {
            const ownerStack = getUserUndoStack(board, ownerId);
            ownerStack.push({ kind: 'clear-mine', strokes: ownerStrokes });
            if (ownerStack.length > 50) {
              ownerStack.shift();
            }
          });
        }
        board.strokes = [];
        io.to(roomId).emit('clear-board', { clearAll: true, byUserId: requesterId });
      } else {
        if (!requesterId) return;
        const removedMine = board.strokes.filter((s) => String(s.ownerId) === requesterId);
        if (removedMine.length > 0) {
          const userStack = getUserUndoStack(board, requesterId);
          userStack.push({ kind: 'clear-mine', strokes: removedMine });
          if (userStack.length > 50) {
            userStack.shift();
          }
        }
        board.strokes = board.strokes.filter((s) => String(s.ownerId) !== requesterId);
        io.to(roomId).emit('clear-board', { clearAll: false, ownerId: requesterId });
      }
    });

    socket.on('undo-board', async (payload) => {
      const roomId = socket.meetingId || payload?.meetingId;
      if (!roomId) return;
      if (!socket.meetingId) {
        socket.meetingId = roomId;
        socket.join(roomId);
      }

      const board = getBoardState(roomId);
      board.initialized = true;
      const requesterId = String(socket.user?._id || payload?.userId || '');
      if (!requesterId) return;

      const userStack = getUserUndoStack(board, requesterId);
      const latestAction = userStack.length > 0 ? userStack[userStack.length - 1] : null;

      // If requester explicitly asked to undo a move
      if (latestAction && latestAction.kind === 'move') {
        userStack.pop();
        const target = board.strokes.find((s) => s.id === latestAction.strokeId);
        if (target && Array.isArray(latestAction.prevSegments)) {
          target.segments = latestAction.prevSegments;
          io.to(roomId).emit('stroke-moved', {
            strokeId: target.id,
            segments: target.segments,
            ownerId: requesterId,
          });
        }
        return;
      }

      // If requester explicitly asked to undo a clear, or their latest action on stack is a clear
      if (latestAction && (latestAction.kind === 'clear-mine' || latestAction.kind === 'clear-all')) {
        if (latestAction.kind === 'clear-all') {
          const hostAllowed = await isMeetingHost(roomId, requesterId);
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
          (s) => s.id === payload.strokeId && String(s.ownerId) === requesterId
        );
      }
      if (removeIdx === -1) {
        for (let i = board.strokes.length - 1; i >= 0; i--) {
          if (String(board.strokes[i].ownerId) === requesterId) {
            removeIdx = i;
            break;
          }
        }
      }

      if (removeIdx !== -1) {
        const [removed] = board.strokes.splice(removeIdx, 1);
        // Remove matching entry from user undo stack if present
        for (let i = userStack.length - 1; i >= 0; i--) {
          if (userStack[i].kind === 'stroke' && userStack[i].strokeId === removed.id) {
            userStack.splice(i, 1);
            break;
          }
        }
        io.to(roomId).emit('undo-board', { strokeId: removed.id, ownerId: requesterId });
      }
    });

    // Move/reposition an existing shape or stroke (owner or host)
    socket.on('move-stroke', async (payload) => {
      const roomId = socket.meetingId || payload?.meetingId;
      if (!roomId || !payload?.strokeId || !Array.isArray(payload?.segments)) return;
      if (!socket.meetingId) {
        socket.meetingId = roomId;
        socket.join(roomId);
      }

      const board = getBoardState(roomId);
      board.initialized = true;
      const requesterId = String(socket.user?._id || payload?.userId || '');
      const target = board.strokes.find((s) => s.id === payload.strokeId);
      if (!target) return;

      const isOwner = requesterId && String(target.ownerId) === requesterId;
      if (!isOwner) {
        const hostAllowed = await isMeetingHost(roomId, requesterId);
        if (!hostAllowed) return;
      }

      if (payload.commit && Array.isArray(payload.prevSegments) && requesterId) {
        const userStack = getUserUndoStack(board, requesterId);
        userStack.push({
          kind: 'move',
          strokeId: target.id,
          prevSegments: payload.prevSegments,
        });
        if (userStack.length > 50) {
          userStack.shift();
        }
      }

      target.segments = payload.segments;
      socket.to(roomId).emit('stroke-moved', {
        strokeId: target.id,
        segments: target.segments,
        ownerId: requesterId,
      });
    });

    // File Upload sync notice
    socket.on('file-uploaded', (fileData) => {
      if (socket.meetingId) {
        socket.to(socket.meetingId).emit('file-received', fileData);
      }
    });

    // Hand Raising sync
    socket.on('toggle-hand-raise', (isRaised) => {
      if (socket.meetingId) {
        socket.isRaised = isRaised;
        socket.to(socket.meetingId).emit('hand-raised-status', {
          socketId: socket.id,
          isRaised,
        });
      }
    });

    // Mute/Camera toggle broadcast
    socket.on('toggle-mute', ({ trackType, isMuted }) => {
      if (socket.meetingId) {
        if (trackType === 'audio') {
          socket.audioMuted = isMuted;
        } else if (trackType === 'video') {
          socket.videoMuted = isMuted;
        }
        socket.to(socket.meetingId).emit('mute-status-changed', {
          socketId: socket.id,
          trackType,
          isMuted,
        });
      }
    });

    // Emoji reactions
    socket.on('send-emoji', (emoji) => {
      if (socket.meetingId) {
        io.to(socket.meetingId).emit('emoji-received', {
          socketId: socket.id,
          emoji,
        });
      }
    });

    // Polls controls
    socket.on('request-polls-sync', (payload) => {
      const meetingId = socket.meetingId || payload?.meetingId;
      if (!meetingId) return;
      if (!socket.meetingId) {
        socket.meetingId = meetingId;
        socket.join(meetingId);
      }
      socket.emit('sync-polls', activePolls[meetingId] || []);
    });

    socket.on('create-poll', (pollData) => {
      const meetingId = socket.meetingId || pollData?.meetingId;
      if (!meetingId) return;
      if (!socket.meetingId) {
        socket.meetingId = meetingId;
        socket.join(meetingId);
      }

      if (!activePolls[meetingId]) {
        activePolls[meetingId] = [];
      }

      const newPoll = {
        id: Date.now().toString(),
        question: pollData.question,
        options: pollData.options.map(opt => ({ text: opt, votes: [] })),
        creatorSocketId: socket.id,
        creatorId: String(pollData.creatorId || socket.user?._id || ''),
        creatorName: pollData.creatorName || socket.user?.fullName || 'Someone',
      };

      activePolls[meetingId].unshift(newPoll);
      io.to(meetingId).emit('poll-created', newPoll);
    });

    socket.on('cast-vote', ({ pollId, optionIndex, userId, meetingId: payloadMeetingId }) => {
      const meetingId = socket.meetingId || payloadMeetingId;
      if (!meetingId || !activePolls[meetingId]) return;

      const poll = activePolls[meetingId].find(p => p.id === pollId);
      if (poll && poll.options[optionIndex]) {
        // Remove vote from other options if user already voted (single choice poll)
        poll.options.forEach(opt => {
          opt.votes = opt.votes.filter(id => id !== userId);
        });
        // Add vote
        poll.options[optionIndex].votes.push(userId);
        io.to(meetingId).emit('poll-updated', poll);
      }
    });

    socket.on('delete-poll', ({ pollId, meetingId: payloadMeetingId }) => {
      const meetingId = socket.meetingId || payloadMeetingId;
      if (!meetingId || !activePolls[meetingId]) return;

      activePolls[meetingId] = activePolls[meetingId].filter(p => p.id !== pollId);
      io.to(meetingId).emit('poll-deleted', { pollId });
    });

    // Waiting Room requests (respects remembered approval & block list)
    socket.on('request-admittance', async ({ meetingId, user }) => {
      if (!meetingId || !user) return;
      socket.meetingId = meetingId;
      socket.user = user;

      const userIdStr = user._id ? String(user._id) : '';

      try {
        const meetingDb = await Meeting.findOne({ meetingId });
        if (meetingDb) {
          const hostId = meetingDb.host.toString();
          const REJOIN_GRACE_MS = 30 * 1000;
          if (meetingDb.endTime && Date.now() - new Date(meetingDb.endTime).getTime() > REJOIN_GRACE_MS) {
            socket.emit('admittance-blocked', {
              message: 'This meeting has ended and can no longer be joined.',
            });
            return;
          }
          const isBlocked = (meetingDb.blockedUsers || []).some((id) => id.toString() === userIdStr);
          const isApproved =
            userIdStr === hostId ||
            (meetingDb.approvedUsers || []).some((id) => id.toString() === userIdStr);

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

          console.log(`User ${user.fullName} requesting admittance to room ${meetingId}`);
          if (!waitingRooms[meetingId]) {
            waitingRooms[meetingId] = [];
          }
          // Avoid duplicate waiting entry for same socket
          if (!waitingRooms[meetingId].some((w) => w.socketId === socket.id)) {
            waitingRooms[meetingId].push({ socketId: socket.id, user });
          }

          // Alert active host socket(s) in the room
          const clients = io.sockets.adapter.rooms.get(meetingId);
          if (clients) {
            clients.forEach((clientSocketId) => {
              const clientSocket = io.sockets.sockets.get(clientSocketId);
              if (clientSocket && clientSocket.user && clientSocket.user._id.toString() === hostId) {
                io.to(clientSocketId).emit('waiting-user-join-request', {
                  socketId: socket.id,
                  user,
                });
              }
            });
          }
          return;
        }
      } catch (err) {
        console.error('Error checking meeting admittance rules:', err);
      }

      if (!waitingRooms[meetingId]) {
        waitingRooms[meetingId] = [];
      }
      if (!waitingRooms[meetingId].some((w) => w.socketId === socket.id)) {
        waitingRooms[meetingId].push({ socketId: socket.id, user });
      }
    });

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
            if (clientSocket && clientSocket.user && clientSocket.user._id.toString() === hostId) {
              io.to(clientSocketId).emit('blocked-users-updated', updated.blockedUsers || []);
            }
          });
        }
      } catch (err) {
        console.error('Error broadcasting blocked users list:', err);
      }
    };

    socket.on('approve-user', async ({ guestSocketId, meetingId: payloadMeetingId }) => {
      const meetingId = socket.meetingId || payloadMeetingId;
      if (!meetingId) return;

      const requesterId = socket.user?._id ? String(socket.user._id) : '';
      const hostAllowed = await isMeetingHost(meetingId, requesterId);
      if (!hostAllowed) return;

      let guestUserId = null;
      if (waitingRooms[meetingId]) {
        const entry = waitingRooms[meetingId].find((item) => item.socketId === guestSocketId);
        if (entry?.user?._id) {
          guestUserId = String(entry.user._id);
        }
        waitingRooms[meetingId] = waitingRooms[meetingId].filter(
          (item) => item.socketId !== guestSocketId
        );
      }
      if (!guestUserId) {
        const guestSocket = io.sockets.sockets.get(guestSocketId);
        if (guestSocket?.user?._id) {
          guestUserId = String(guestSocket.user._id);
        }
      }

      // Persist approval in DB so user won't need permission again for this meeting
      if (guestUserId) {
        try {
          await Meeting.updateOne(
            { meetingId },
            {
              $addToSet: { approvedUsers: guestUserId },
              $pull: { blockedUsers: guestUserId },
            }
          );
          await emitBlockedUsersToHost(meetingId);
        } catch (err) {
          console.error('Error saving approved user:', err);
        }
      }

      io.to(guestSocketId).emit('admittance-approved');
    });

    socket.on('reject-user', ({ guestSocketId, meetingId: payloadMeetingId }) => {
      const meetingId = socket.meetingId || payloadMeetingId;
      if (waitingRooms[meetingId]) {
        waitingRooms[meetingId] = waitingRooms[meetingId].filter(
          item => item.socketId !== guestSocketId
        );
      }
      io.to(guestSocketId).emit('admittance-rejected');
    });

    // Host Action: Restrict participant (revoke remembered permission -> must ask again)
    socket.on('restrict-participant', async ({ targetSocketId, targetUserId, meetingId: payloadMeetingId }) => {
      const meetingId = socket.meetingId || payloadMeetingId;
      if (!meetingId) return;

      const requesterId = socket.user?._id ? String(socket.user._id) : '';
      const hostAllowed = await isMeetingHost(meetingId, requesterId);
      if (!hostAllowed) return;

      let userIdToRestrict = targetUserId ? String(targetUserId) : null;
      if (!userIdToRestrict && targetSocketId) {
        const targetSocket = io.sockets.sockets.get(targetSocketId);
        if (targetSocket?.user?._id) {
          userIdToRestrict = String(targetSocket.user._id);
        }
      }

      if (userIdToRestrict) {
        try {
          await Meeting.updateOne(
            { meetingId },
            { $pull: { approvedUsers: userIdToRestrict } }
          );
        } catch (err) {
          console.error('Error restricting user:', err);
        }
      }

      if (targetSocketId) {
        io.to(targetSocketId).emit('restricted-command', {
          message: 'The host restricted your access. You will need permission to rejoin this meeting.',
        });
      }
    });

    // Host Action: Block participant permanently from this meeting
    socket.on('block-participant', async ({ targetSocketId, targetUserId, meetingId: payloadMeetingId }) => {
      const meetingId = socket.meetingId || payloadMeetingId;
      if (!meetingId) return;

      const requesterId = socket.user?._id ? String(socket.user._id) : '';
      const hostAllowed = await isMeetingHost(meetingId, requesterId);
      if (!hostAllowed) return;

      let userIdToBlock = targetUserId ? String(targetUserId) : null;
      if (!userIdToBlock && targetSocketId) {
        const targetSocket = io.sockets.sockets.get(targetSocketId);
        if (targetSocket?.user?._id) {
          userIdToBlock = String(targetSocket.user._id);
        }
      }

      if (waitingRooms[meetingId]) {
        waitingRooms[meetingId] = waitingRooms[meetingId].filter(
          (item) => item.socketId !== targetSocketId && String(item.user?._id) !== String(userIdToBlock)
        );
      }

      if (userIdToBlock) {
        try {
          await Meeting.updateOne(
            { meetingId },
            {
              $addToSet: { blockedUsers: userIdToBlock },
              $pull: { approvedUsers: userIdToBlock },
            }
          );
          await emitBlockedUsersToHost(meetingId);
        } catch (err) {
          console.error('Error blocking user:', err);
        }
      }

      if (targetSocketId) {
        io.to(targetSocketId).emit('blocked-command', {
          message: 'You have been blocked from this meeting by the host.',
        });
      }
    });

    // Host Action: Unblock user (they will still need permission to join again)
    socket.on('unblock-participant', async ({ targetUserId, meetingId: payloadMeetingId }) => {
      const meetingId = socket.meetingId || payloadMeetingId;
      if (!meetingId || !targetUserId) return;

      const requesterId = socket.user?._id ? String(socket.user._id) : '';
      const hostAllowed = await isMeetingHost(meetingId, requesterId);
      if (!hostAllowed) return;

      try {
        await Meeting.updateOne(
          { meetingId },
          { $pull: { blockedUsers: String(targetUserId) } }
        );
        await emitBlockedUsersToHost(meetingId);
      } catch (err) {
        console.error('Error unblocking user:', err);
      }
    });

    // Moderator Controls
    socket.on('mute-participant', ({ targetSocketId, trackType, muteState }) => {
      io.to(targetSocketId).emit('mute-command', { trackType, muteState });
    });

    socket.on('remove-participant', ({ targetSocketId }) => {
      io.to(targetSocketId).emit('kick-command');
    });

    // End meeting for everyone handler (Host action)
    socket.on('end-meeting', async (payload) => {
      const meetingId = socket.meetingId || payload?.meetingId;
      if (!meetingId) return;

      const requesterId = socket.user?._id ? String(socket.user._id) : '';
      const hostAllowed = requesterId ? await isMeetingHost(meetingId, requesterId) : true;
      if (!hostAllowed) return;

      try {
        await Meeting.updateOne(
          { meetingId },
          { $set: { endTime: new Date() } }
        );
      } catch (err) {
        console.error('Error setting endTime on end-meeting:', err);
      }

      console.log(`Host ended meeting room: ${meetingId}`);
      cancelEmptyRoomEnd(meetingId);
      io.to(meetingId).emit('meeting-ended');
      delete activePolls[meetingId];
      delete waitingRooms[meetingId];
      delete whiteboardState[meetingId];
    });

    // Explicit leave-room handler (e.g. "Just Leave" without closing tab)
    socket.on('leave-room', (payload) => {
      const meetingId = socket.meetingId || payload?.meetingId;
      if (!meetingId) return;

      socket.leave(meetingId);
      socket.to(meetingId).emit('user-left', {
        socketId: socket.id,
        user: socket.user,
      });

      if (waitingRooms[meetingId]) {
        waitingRooms[meetingId] = waitingRooms[meetingId].filter(
          (item) => item.socketId !== socket.id
        );
      }

      socket.meetingId = null;
      scheduleEmptyRoomEnd(meetingId);
    });

    // Client disconnection handler
    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
      const meetingId = socket.meetingId;

      if (meetingId) {
        // Broadcast user departure to room peers
        socket.to(meetingId).emit('user-left', {
          socketId: socket.id,
          user: socket.user,
        });

        // Clean up waiting room entry
        if (waitingRooms[meetingId]) {
          waitingRooms[meetingId] = waitingRooms[meetingId].filter(
            item => item.socketId !== socket.id
          );
        }

        // Start 1-minute auto-end countdown if room is now empty
        scheduleEmptyRoomEnd(meetingId);
      }
    });
  });
};
