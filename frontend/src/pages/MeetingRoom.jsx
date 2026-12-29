import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import ParticipantsList from '../components/ParticipantsList';
import ChatPanel from '../components/ChatPanel';
import Whiteboard from '../components/Whiteboard';
import PollSystem from '../components/PollSystem';
import WaitingRoom from '../components/WaitingRoom';
import MeetingRecapModal from '../components/MeetingRecapModal';
import { 
  Mic, MicOff, Video, VideoOff, Monitor, X, Share2, Clipboard, 
  MessageSquare, Users, BarChart2, Smile, ArrowLeft, ShieldAlert,
  Download, Upload, Play, Pause, Sparkles, SmilePlus, HelpCircle,
  Copy, Check, UserPlus, Disc, Sun, Moon, Pin, PinOff, Zap, RefreshCw, Radio, FileText
} from 'lucide-react';

const MeetingRoom = () => {
  const { id: meetingId } = useParams();
  const navigate = useNavigate();
  const { socket } = useSocket();
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  // Meeting states
  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState('');
  
  // Invite & Copy states
  const [copied, setCopied] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [showAskAiModal, setShowAskAiModal] = useState(false);

  const handleCopyLink = () => {
    const inviteUrl = window.location.origin + `/meeting/${meetingId}`;
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const togglePin = (socketId) => {
    setPinnedSocketId((prev) => (prev === socketId ? null : socketId));
  };
  
  // Media tracks states (default OFF on join)
  const [localStream, setLocalStream] = useState(null);
  const [micMuted, setMicMuted] = useState(true);
  const [cameraOff, setCameraOff] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [blurBackground, setBlurBackground] = useState(false);

  // Recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const mediaRecorderRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const recordingStreamRef = useRef(null);
  const recordingIntervalRef = useRef(null);
  const audioContextRef = useRef(null);

  // Panels visibility
  const [activePanel, setActivePanel] = useState('chat'); // 'chat', 'participants', 'polls', 'none'
  const [whiteboardActive, setWhiteboardActive] = useState(false);
  const [pipCollapsed, setPipCollapsed] = useState(false);
  const [pinnedSocketId, setPinnedSocketId] = useState(null); // null | 'local' | peer.socketId
  const [hasUnreadWhiteboard, setHasUnreadWhiteboard] = useState(false);
  const [hasUnreadPoll, setHasUnreadPoll] = useState(false);
  const [pollToast, setPollToast] = useState(null);
  const whiteboardActiveRef = useRef(false);
  const activePanelRef = useRef('chat');
  const pollToastTimerRef = useRef(null);
  const seenPollIdsRef = useRef(new Set());
  const latestPollsRef = useRef([]);

  useEffect(() => {
    whiteboardActiveRef.current = whiteboardActive;
    if (whiteboardActive) {
      setHasUnreadWhiteboard(false);
    }
  }, [whiteboardActive]);

  useEffect(() => {
    activePanelRef.current = activePanel;
    if (activePanel === 'polls') {
      latestPollsRef.current.forEach((p) => {
        if (p?.id) seenPollIdsRef.current.add(p.id);
      });
      setHasUnreadPoll(false);
      setPollToast(null);
    }
  }, [activePanel]);

  // WebRTC mesh state: peers list
  // Structure: { socketId, user, stream, isRaised, audioMuted, videoMuted, activeEmoji }
  const [peers, setPeers] = useState([]);
  const peerConnections = useRef({}); // maps socketId -> RTCPeerConnection
  const pendingCandidatesRef = useRef({}); // queues ICE candidates arriving before remoteDescription
  const remoteStreamsRef = useRef({}); // maps socketId -> MediaStream (fallback when event.streams[0] is missing)
  const localVideoRef = useRef(null);
  const localScreenStreamRef = useRef(null);
  const screenMixAudioCtxRef = useRef(null);
  const screenMixAudioTrackRef = useRef(null);
  const screenMicGainRef = useRef(null);
  const localStreamRef = useRef(null);
  const micMutedRef = useRef(true);
  const cameraOffRef = useRef(true);
  const screenSharingRef = useRef(false);
  useEffect(() => { micMutedRef.current = micMuted; }, [micMuted]);
  useEffect(() => { cameraOffRef.current = cameraOff; }, [cameraOff]);
  useEffect(() => { screenSharingRef.current = screenSharing; }, [screenSharing]);

  // Boost Opus SDP to studio HD quality (48kHz, stereo, 128kbps, FEC on, DTX off)
  const enhanceOpusSdp = (sdp) => {
    if (typeof sdp !== 'string') return sdp;
    const lines = sdp.split('\r\n');
    const opusLine = lines.find((l) => /^a=rtpmap:\d+\s+opus\/48000/i.test(l));
    if (!opusLine) return sdp;
    const pt = opusLine.match(/^a=rtpmap:(\d+)/)?.[1];
    if (!pt) return sdp;
    const fmtpPrefix = `a=fmtp:${pt} `;
    const desired = {
      stereo: '1',
      'sprop-stereo': '1',
      maxaveragebitrate: '128000',
      maxplaybackrate: '48000',
      usedtx: '0',
      useinbandfec: '1',
      cbr: '0',
    };
    const idx = lines.findIndex((l) => l.startsWith(fmtpPrefix));
    if (idx !== -1) {
      const existing = lines[idx].slice(fmtpPrefix.length).split(';').map((s) => s.trim()).filter(Boolean);
      const map = new Map();
      for (const pair of existing) {
        const [k, v] = pair.split('=');
        if (k) map.set(k.trim(), (v ?? '').trim());
      }
      for (const [k, v] of Object.entries(desired)) map.set(k, v);
      lines[idx] = `${fmtpPrefix}${Array.from(map.entries()).map(([k, v]) => `${k}=${v}`).join(';')}`;
    } else {
      const rtpIdx = lines.indexOf(opusLine);
      lines.splice(rtpIdx + 1, 0, `${fmtpPrefix}${Object.entries(desired).map(([k, v]) => `${k}=${v}`).join(';')}`);
    }
    return lines.join('\r\n');
  };
  const [mediaReady, setMediaReady] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const hasJoinedRoomRef = useRef(false);
  const remoteVideoRefs = useRef({});

  // Waiting Room state
  const [inWaitingRoom, setInWaitingRoom] = useState(false);
  const [joinRequests, setJoinRequests] = useState([]); // List of users requesting to join (host view)
  const [blockedUsers, setBlockedUsers] = useState([]);

  // Hand raise and emoji triggers
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState([]);

  // File sharing states
  const [files, setFiles] = useState([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Advanced features: AI Notes & Captions
  const [aiNotes, setAiNotes] = useState('');
  const [aiNotesMeta, setAiNotesMeta] = useState(null);
  const [aiNotesInput, setAiNotesInput] = useState('');
  const [aiNotesCopied, setAiNotesCopied] = useState(false);
  const [showAiNotesModal, setShowAiNotesModal] = useState(false);
  const [generatingNotes, setGeneratingNotes] = useState(false);
  // Late-Joiner "Catch Me Up" states
  const [showCatchUpModal, setShowCatchUpModal] = useState(false);
  const [catchUpLoading, setCatchUpLoading] = useState(false);
  const [catchUpData, setCatchUpData] = useState(null);
  const [catchUpCopied, setCatchUpCopied] = useState(false);
  const [showLateJoinerBanner, setShowLateJoinerBanner] = useState(false);
  const [lateJoinerMins, setLateJoinerMins] = useState(0);
  const lateJoinerCheckedRef = useRef(false);
  const [showCatchUpTranscript, setShowCatchUpTranscript] = useState(false);
  // Shared live voice-to-text transcript (from Web Speech API across all participants)
  const [sharedTranscript, setSharedTranscript] = useState([]);
  const sharedTranscriptRef = useRef([]);
  const speechRecRef = useRef(null);
  const speechWantedRef = useRef(false);
  // Audio Recording -> AI Transcribe + Summarize (Option 2 in bottom dock)
  const [isAudioRecapping, setIsAudioRecapping] = useState(false);
  const [audioRecapDuration, setAudioRecapDuration] = useState(0);
  const [audioRecapLoading, setAudioRecapLoading] = useState(false);
  const [audioRecapResult, setAudioRecapResult] = useState(null);
  const [showAudioRecapModal, setShowAudioRecapModal] = useState(false);
  const [audioRecapCopied, setAudioRecapCopied] = useState(false);
  const [audioRecapTab, setAudioRecapTab] = useState('summary'); // 'summary' | 'transcript' | 'ask'
  const [audioRecapQuestion, setAudioRecapQuestion] = useState('');
  const [audioRecapQa, setAudioRecapQa] = useState([]);
  const [audioRecapAsking, setAudioRecapAsking] = useState(false);
  const audioRecapRecorderRef = useRef(null);
  const audioRecapChunksRef = useRef([]);
  const audioRecapCtxRef = useRef(null);
  const audioRecapTimerRef = useRef(null);
  const [liveCaptions, setLiveCaptions] = useState([]);
  const [captionsActive, setCaptionsActive] = useState(false);

  // Meeting Timer
  const [timer, setTimer] = useState(0);

  // Free unlimited STUN baseline; short-lived Cloudflare TURN credentials are fetched from our protected backend
  const DEFAULT_STUN_SERVERS = [
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ];

  const rtcConfigRef = useRef({
    iceServers: DEFAULT_STUN_SERVERS,
    iceCandidatePoolSize: 6,
  });

  const fetchIceServers = async () => {
    try {
      const res = await axios.get(`/api/meetings/${meetingId}/ice-servers`, { timeout: 6000 });
      if (res.data?.success && Array.isArray(res.data.iceServers) && res.data.iceServers.length > 0) {
        rtcConfigRef.current = {
          iceServers: res.data.iceServers,
          iceCandidatePoolSize: 6,
        };
        console.info('[PULSE-RTC] ICE provider:', res.data.provider, 'servers:', res.data.iceServers.length);
      }
    } catch (err) {
      console.warn('[PULSE-RTC] Falling back to STUN-only ICE servers:', err?.message);
    }
  };

  // Fetch meeting profile from DB
  useEffect(() => {
    const fetchMeetingDetails = async () => {
      try {
        const res = await axios.get(`/api/meetings/${meetingId}`);
        if (res.data.success) {
          setMeeting(res.data.meeting);
          setBlockedUsers(res.data.meeting.blockedUsers || []);

          // Decide if user needs to wait in Waiting Room
          // Rule: Host or previously approved attendee enters immediately; others wait for approval.
          const isUserHost = res.data.meeting.host._id === user?._id;
          const isAlreadyApproved = isUserHost || Boolean(res.data.isApproved);
          if (!isAlreadyApproved) {
            setInWaitingRoom(true);
          } else {
            // Host or approved user joins directly, initialize WebRTC & Socket
            initMeetingRoom();

            // Auto open invite modal if it was created as an instant meeting
            if (isUserHost) {
              const queryParams = new URLSearchParams(window.location.search);
              if (queryParams.get('instant') === 'true') {
                setShowInviteModal(true);
              }
            }
          }
        }
      } catch (err) {
        const msg = err.response?.data?.message || 'Failed to verify meeting credentials.';
        setErrorText(msg);
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchMeetingDetails();

    return () => {
      // Cleanups
      closeAllConnections();
    };
  }, [meetingId]);

  // Handle meeting timer
  useEffect(() => {
    if (inWaitingRoom || loading) return;
    const interval = setInterval(() => {
      setTimer((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [inWaitingRoom, loading]);

  // Sync files list for this meeting
  const fetchFiles = async () => {
    try {
      const res = await axios.get(`/api/files/${meetingId}`);
      if (res.data.success) {
        setFiles(res.data.files);
      }
    } catch (err) {
      console.error('Failed to load shared files list', err);
    }
  };

  useEffect(() => {
    if (!inWaitingRoom && meeting) {
      fetchFiles();
      // Show smart "Catch Me Up" banner once for late joiners when meeting started >= 2 min ago
      if (!lateJoinerCheckedRef.current) {
        lateJoinerCheckedRef.current = true;
        const startMs = new Date(meeting.startTime || meeting.createdAt || Date.now()).getTime();
        const minsAgo = Math.floor((Date.now() - startMs) / 60000);
        if (minsAgo >= 2) {
          setLateJoinerMins(minsAgo);
          setShowLateJoinerBanner(true);
        }
      }
    }
  }, [inWaitingRoom, meeting]);

  // Initialize Media Devices: join with BOTH camera & mic OFF by default
  const initMeetingRoom = async () => {
    if (localStreamRef.current && localStreamRef.current.getTracks().some((t) => t.readyState === 'live')) {
      console.log('Meeting room already initialized with active tracks.');
      return;
    }

    try {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
      }

      // Grab mic track only (keep camera hardware completely OFF on join) and mute it immediately
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            sampleRate: 48000,
            channelCount: 1,
          },
          video: false,
        });
      } catch (firstErr) {
        console.warn('Primary audio getUserMedia failed, retrying basic audio:', firstErr?.name);
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }

      stream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });

      micMutedRef.current = true;
      cameraOffRef.current = true;
      setMicMuted(true);
      setCameraOff(true);
      setLocalStream(stream);
      localStreamRef.current = stream;
    } catch (err) {
      console.warn('Unable to grab microphone feed. Initializing stream-less participation.', err);
      micMutedRef.current = true;
      cameraOffRef.current = true;
      setMicMuted(true);
      setCameraOff(true);
      localStreamRef.current = null;
      setLocalStream(null);
    } finally {
      // Fetch short-lived Cloudflare TURN credentials before emitting join-room so first offer/answer includes relay!
      await fetchIceServers();
      // Mark media step complete so the dedicated join-room effect ALWAYS emits join-room once socket is ready
      setMediaReady(true);
    }
  };

  // Dedicated join-room emitter: guarantees WebRTC signaling starts even when socket finishes connecting AFTER media setup
  useEffect(() => {
    if (!socket || !meeting || inWaitingRoom || !mediaReady) return;

    const emitJoinRoom = () => {
      if (socket.connected) {
        hasJoinedRoomRef.current = true;
        socket.emit('join-room', {
          meetingId,
          audioMuted: micMutedRef.current,
          videoMuted: cameraOffRef.current && !screenSharingRef.current,
        });
      }
    };

    emitJoinRoom();
    socket.on('connect', emitJoinRoom);

    return () => {
      socket.off('connect', emitJoinRoom);
    };
  }, [socket, meeting, inWaitingRoom, mediaReady, meetingId]);

  // Self-healing video watchdog: if a connected peer says camera is ON but we still have no live frames, request resync
  const resyncSentRef = useRef({});
  useEffect(() => {
    if (!socket || inWaitingRoom) return;
    const interval = setInterval(() => {
      peers.forEach((peer) => {
        if (peer.videoMuted) {
          delete resyncSentRef.current[peer.socketId];
          return;
        }
        const isConnected = peer.iceState === 'connected' || peer.iceState === 'completed';
        if (!isConnected) return;
        const el = remoteVideoRefs.current[peer.socketId];
        const hasFrames = Boolean(el && el.videoWidth > 0 && el.videoHeight > 0);
        if (hasFrames) {
          delete resyncSentRef.current[peer.socketId];
          return;
        }
        const lastSent = resyncSentRef.current[peer.socketId] || 0;
        if (Date.now() - lastSent > 4000) {
          resyncSentRef.current[peer.socketId] = Date.now();
          console.info('[PULSE-RTC] No video frames from', peer.socketId, '— requesting resync');
          socket.emit('request-video-resync', { targetSocketId: peer.socketId });
        }
      });
    }, 2500);
    return () => clearInterval(interval);
  }, [socket, peers, inWaitingRoom]);

  // Mobile autoplay unlock: tapping anywhere replays any blocked remote media elements
  useEffect(() => {
    const unlockMedia = () => {
      const els = Object.values(remoteVideoRefs.current).filter(Boolean);
      if (els.length === 0) return;
      let stillBlocked = false;
      els.forEach((el) => {
        if (el.paused) {
          el.play().catch(() => {
            stillBlocked = true;
          });
        }
      });
      if (!stillBlocked) setAutoplayBlocked(false);
    };
    window.addEventListener('pointerdown', unlockMedia, { passive: true });
    return () => window.removeEventListener('pointerdown', unlockMedia);
  }, []);

  // Re-attach local stream to localVideoRef when layout changes, stream updates, or camera status toggles
  useEffect(() => {
    if (localVideoRef.current && (localStream || localScreenStreamRef.current)) {
      localVideoRef.current.srcObject = screenSharing ? localScreenStreamRef.current : localStream;
    }
  }, [whiteboardActive, pinnedSocketId, localStream, screenSharing, cameraOff]);

  // Close all streams and RTC Connections
  const closeAllConnections = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
    }
    if (localScreenStreamRef.current) {
      localScreenStreamRef.current.getTracks().forEach((track) => track.stop());
      localScreenStreamRef.current = null;
    }
    if (screenMixAudioCtxRef.current && screenMixAudioCtxRef.current.state !== 'closed') {
      try { screenMixAudioCtxRef.current.close(); } catch {}
      screenMixAudioCtxRef.current = null;
      screenMixAudioTrackRef.current = null;
      screenMicGainRef.current = null;
    }
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
    }
    if (audioRecapTimerRef.current) {
      clearInterval(audioRecapTimerRef.current);
      audioRecapTimerRef.current = null;
    }
    if (audioRecapRecorderRef.current && audioRecapRecorderRef.current.state !== 'inactive') {
      try { audioRecapRecorderRef.current.stop(); } catch {}
    }
    if (audioRecapCtxRef.current && audioRecapCtxRef.current.state !== 'closed') {
      try { audioRecapCtxRef.current.close(); } catch {}
      audioRecapCtxRef.current = null;
    }
    if (speechRecRef.current) {
      speechWantedRef.current = false;
      try { speechRecRef.current.stop(); } catch {}
      speechRecRef.current = null;
    }
    Object.keys(peerConnections.current).forEach((id) => {
      peerConnections.current[id].close();
    });
    peerConnections.current = {};
    pendingCandidatesRef.current = {};
    remoteStreamsRef.current = {};
    remoteVideoRefs.current = {};
    setPeers([]);
    setPinnedSocketId(null);
    setMediaReady(false);
  };

  // Socket.io WebRTC signal listeners
  useEffect(() => {
    if (!socket) return;

    // Handle other users lists (mesh initiator)
    socket.on('room-users', async (usersList) => {
      console.log('Existing users in room:', usersList);
      setPeers((prev) => {
        const updated = [...prev];
        usersList.forEach((u) => {
          const existingIdx = updated.findIndex((p) => p.socketId === u.socketId);
          if (existingIdx === -1) {
            updated.push({
              socketId: u.socketId,
              user: u.user,
              stream: null,
              isRaised: Boolean(u.isRaised),
              audioMuted: u.audioMuted !== undefined ? Boolean(u.audioMuted) : true,
              videoMuted: u.videoMuted !== undefined ? Boolean(u.videoMuted) : true,
            });
          } else {
            updated[existingIdx] = {
              ...updated[existingIdx],
              isRaised: Boolean(u.isRaised),
              audioMuted: u.audioMuted !== undefined ? Boolean(u.audioMuted) : updated[existingIdx].audioMuted,
              videoMuted: u.videoMuted !== undefined ? Boolean(u.videoMuted) : updated[existingIdx].videoMuted,
            };
          }
        });
        return updated;
      });
      for (const u of usersList) {
        await createPeerConnection(u.socketId, u.user, true);
      }
    });

    // Handle newly joined peer
    socket.on('user-joined', ({ socketId, user: joinedUser, audioMuted, videoMuted, isRaised }) => {
      console.log('New peer joined:', joinedUser.fullName);
      setPeers((prev) => {
        if (prev.some((p) => p.socketId === socketId)) return prev;
        return [
          ...prev,
          {
            socketId,
            user: joinedUser,
            stream: null,
            isRaised: Boolean(isRaised),
            audioMuted: audioMuted !== undefined ? Boolean(audioMuted) : true,
            videoMuted: videoMuted !== undefined ? Boolean(videoMuted) : true,
          },
        ];
      });
    });

    const flushPendingCandidates = async (peerSocketId, pc) => {
      const queued = pendingCandidatesRef.current[peerSocketId];
      if (!Array.isArray(queued) || queued.length === 0) return;
      delete pendingCandidatesRef.current[peerSocketId];
      for (const cand of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch (err) {
          console.warn('Failed to add queued ICE candidate:', err?.message);
        }
      }
    };

    // Handle RTC Offer (spec-correct Unified Plan: setRemoteDescription FIRST, then attach local tracks to matched transceivers!)
    socket.on('webrtc-offer', async ({ senderSocketId, offer }) => {
      try {
        const pc = await createPeerConnection(senderSocketId, null, false);
        if (pc.signalingState !== 'stable') {
          try {
            await pc.setLocalDescription({ type: 'rollback' });
          } catch (rbErr) {
            console.warn('Offer rollback warning:', rbErr?.message);
          }
        }
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await attachLocalTracksToAnswerer(pc);
        await flushPendingCandidates(senderSocketId, pc);
        const rawAnswer = await pc.createAnswer();
        const hdAnswer = { type: rawAnswer.type, sdp: enhanceOpusSdp(rawAnswer.sdp) };
        await pc.setLocalDescription(hdAnswer);
        socket.emit('webrtc-answer', { targetSocketId: senderSocketId, answer: hdAnswer });
      } catch (err) {
        console.error('Error handling WebRTC offer:', err);
      }
    });

    // Handle RTC Answer
    socket.on('webrtc-answer', async ({ senderSocketId, answer }) => {
      try {
        const pc = peerConnections.current[senderSocketId];
        if (pc && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
          await flushPendingCandidates(senderSocketId, pc);
        }
      } catch (err) {
        console.error('Error handling WebRTC answer:', err);
      }
    });

    // Peer asked us to re-send our live camera/screen-share video track
    socket.on('request-video-resync', async ({ senderSocketId }) => {
      if (!senderSocketId) return;
      const pc = peerConnections.current[senderSocketId];
      if (!pc || pc.signalingState === 'closed') return;
      const { videoTrack, videoStream } = getCurrentOutboundTracks();
      const isVideoOn = Boolean(videoTrack);
      console.info('[PULSE-RTC] video-resync requested by', senderSocketId, 'isVideoOn:', isVideoOn);

      socket.emit('toggle-mute', { trackType: 'video', isMuted: !isVideoOn });
      socket.emit('toggle-mute', { trackType: 'audio', isMuted: micMutedRef.current });

      if (isVideoOn) {
        try {
          const videoTransceiver = pc.getTransceivers().find(
            (t) => t.receiver?.track?.kind === 'video' || t.sender?.track?.kind === 'video'
          );
          if (videoTransceiver) {
            videoTransceiver.direction = 'sendrecv';
            await videoTransceiver.sender.replaceTrack(videoTrack);
            if (typeof videoTransceiver.sender.setStreams === 'function' && videoStream) {
              videoTransceiver.sender.setStreams(videoStream);
            }
          } else {
            pc.addTrack(videoTrack, videoStream || new MediaStream([videoTrack]));
          }
          if (pc.signalingState === 'stable') {
            const rawOffer = await pc.createOffer();
            const hdOffer = { type: rawOffer.type, sdp: enhanceOpusSdp(rawOffer.sdp) };
            await pc.setLocalDescription(hdOffer);
            socket.emit('webrtc-offer', { targetSocketId: senderSocketId, offer: hdOffer });
          }
        } catch (err) {
          console.warn('[PULSE-RTC] video-resync error:', err?.message);
        }
      }
    });

    // Handle Ice Candidates (queue if remoteDescription isn't set yet!)
    socket.on('webrtc-candidate', async ({ senderSocketId, candidate }) => {
      if (!candidate || !candidate.candidate) return;
      const pc = peerConnections.current[senderSocketId];
      if (pc && pc.remoteDescription && pc.remoteDescription.type) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn('Failed to add ICE candidate:', err?.message);
        }
      } else {
        if (!pendingCandidatesRef.current[senderSocketId]) {
          pendingCandidatesRef.current[senderSocketId] = [];
        }
        pendingCandidatesRef.current[senderSocketId].push(candidate);
      }
    });

    // Handle Peer Departure
    socket.on('user-left', ({ socketId }) => {
      console.log('Peer disconnected:', socketId);
      if (peerConnections.current[socketId]) {
        peerConnections.current[socketId].close();
        delete peerConnections.current[socketId];
      }
      delete pendingCandidatesRef.current[socketId];
      delete remoteStreamsRef.current[socketId];
      setPeers((prev) => prev.filter((p) => p.socketId !== socketId));
      setPinnedSocketId((prev) => (prev === socketId ? null : prev));
    });

    // Sync hand raises
    socket.on('hand-raised-status', ({ socketId, isRaised }) => {
      setPeers((prev) =>
        prev.map((p) => (p.socketId === socketId ? { ...p, isRaised } : p))
      );
    });

    // Shared live voice transcript sync
    socket.on('transcript-sync', (list) => {
      if (Array.isArray(list)) {
        sharedTranscriptRef.current = list;
        setSharedTranscript(list);
      }
    });

    socket.on('transcript-updated', (entry) => {
      if (!entry || !entry.text) return;
      setSharedTranscript((prev) => {
        const next = [...prev, entry].slice(-300);
        sharedTranscriptRef.current = next;
        return next;
      });
    });

    // Sync mute status
    socket.on('mute-status-changed', ({ socketId, trackType, isMuted }) => {
      setPeers((prev) =>
        prev.map((p) => {
          if (p.socketId === socketId) {
            if (trackType === 'audio') {
              return { ...p, audioMuted: isMuted };
            } else if (trackType === 'video') {
              return { ...p, videoMuted: isMuted };
            }
          }
          return p;
        })
      );
    });

    // Emoji floats
    socket.on('emoji-received', ({ socketId, emoji }) => {
      const id = Date.now() + Math.random();
      setFloatingEmojis((prev) => [...prev, { id, emoji, socketId }]);
      setTimeout(() => {
        setFloatingEmojis((prev) => prev.filter((e) => e.id !== id));
      }, 3000);
    });

    // File received notices
    socket.on('file-received', (file) => {
      setFiles((prev) => [file, ...prev]);
    });

    // Waiting room alerts (Host view)
    socket.on('waiting-user-join-request', ({ socketId, user: applicant }) => {
      setJoinRequests((prev) => [...prev, { socketId, user: applicant }]);
    });

    // Waiting room approval callback (Guest view)
    socket.on('admittance-approved', () => {
      setInWaitingRoom(false);
      initMeetingRoom();
    });

    socket.on('admittance-rejected', () => {
      alert('The meeting host declined your request to join.');
      navigate('/dashboard');
    });

    socket.on('admittance-blocked', ({ message }) => {
      alert(message || 'You have been blocked from joining this meeting by the host.');
      navigate('/dashboard');
    });

    socket.on('restricted-command', ({ message }) => {
      alert(message || 'The host restricted your access. You will need permission to rejoin.');
      closeAllConnections();
      navigate('/dashboard');
    });

    socket.on('blocked-command', ({ message }) => {
      alert(message || 'You have been blocked from this meeting by the host.');
      closeAllConnections();
      navigate('/dashboard');
    });

    socket.on('blocked-users-updated', (updatedList) => {
      if (Array.isArray(updatedList)) {
        setBlockedUsers(updatedList);
      }
    });

    // Moderator Commands (muteState: true = mute, false = unmute)
    socket.on('mute-command', ({ trackType, muteState }) => {
      if (trackType === 'audio') {
        toggleMic(!muteState);
      }
    });

    socket.on('kick-command', () => {
      alert('You have been removed from this meeting by the host.');
      closeAllConnections();
      navigate('/dashboard');
    });

    socket.on('meeting-ended', () => {
      alert('The host has ended this meeting for everyone.');
      closeAllConnections();
      navigate('/dashboard');
    });

    return () => {
      socket.off('room-users');
      socket.off('user-joined');
      socket.off('webrtc-offer');
      socket.off('webrtc-answer');
      socket.off('request-video-resync');
      socket.off('webrtc-candidate');
      socket.off('user-left');
      socket.off('hand-raised-status');
      socket.off('transcript-sync');
      socket.off('transcript-updated');
      socket.off('mute-status-changed');
      socket.off('emoji-received');
      socket.off('file-received');
      socket.off('waiting-user-join-request');
      socket.off('admittance-approved');
      socket.off('admittance-rejected');
      socket.off('admittance-blocked');
      socket.off('restricted-command');
      socket.off('blocked-command');
      socket.off('blocked-users-updated');
      socket.off('mute-command');
      socket.off('kick-command');
      socket.off('meeting-ended');
    };
  }, [socket, inWaitingRoom]);

  // Dedicated Poll toast + Poll/Canvas unread light listeners (survives reconnects & independent of localStream)
  useEffect(() => {
    if (!socket || inWaitingRoom || !meetingId) return;

    const myId = user?._id ? String(user._id) : '';

    const onPollCreatedNotice = (newPoll) => {
      if (!newPoll) return;
      if (!latestPollsRef.current.some((p) => p.id === newPoll.id)) {
        latestPollsRef.current = [newPoll, ...latestPollsRef.current];
      }

      const isCreator =
        (newPoll?.creatorId && myId && String(newPoll.creatorId) === myId) ||
        (newPoll?.creatorSocketId && newPoll.creatorSocketId === socket.id);

      if (isCreator) {
        if (newPoll.id) seenPollIdsRef.current.add(newPoll.id);
        return;
      }

      if (activePanelRef.current === 'polls') {
        if (newPoll.id) seenPollIdsRef.current.add(newPoll.id);
        setHasUnreadPoll(false);
        return;
      }

      setHasUnreadPoll(true);
      const creatorName = newPoll?.creatorName || 'Someone';
      setPollToast({
        id: newPoll?.id || Date.now().toString(),
        message: `${creatorName} created a poll`,
        question: newPoll?.question || '',
      });

      if (pollToastTimerRef.current) {
        clearTimeout(pollToastTimerRef.current);
      }
      pollToastTimerRef.current = setTimeout(() => {
        setPollToast(null);
      }, 6000);
    };

    const onSyncPollsNotice = (syncedPolls) => {
      if (!Array.isArray(syncedPolls)) return;
      latestPollsRef.current = syncedPolls;

      if (activePanelRef.current === 'polls') {
        syncedPolls.forEach((p) => {
          if (p?.id) seenPollIdsRef.current.add(p.id);
        });
        setHasUnreadPoll(false);
        return;
      }

      const hasUnseen = syncedPolls.some((p) => {
        if (!p?.id) return false;
        const isCreator = p?.creatorId && myId && String(p.creatorId) === myId;
        return !isCreator && !seenPollIdsRef.current.has(p.id);
      });
      setHasUnreadPoll(hasUnseen);
    };

    const onPollDeletedNotice = ({ pollId }) => {
      latestPollsRef.current = latestPollsRef.current.filter((p) => p.id !== pollId);
      seenPollIdsRef.current.delete(pollId);

      const hasUnseen = latestPollsRef.current.some((p) => {
        const isCreator = p?.creatorId && myId && String(p.creatorId) === myId;
        return !isCreator && !seenPollIdsRef.current.has(p.id);
      });
      setHasUnreadPoll(hasUnseen);
    };

    // Canvas edited unread light indicator (no toast message)
    const markWhiteboardUnread = (editorId) => {
      if (editorId && myId && String(editorId) === myId) return;
      if (!whiteboardActiveRef.current) {
        setHasUnreadWhiteboard(true);
      }
    };

    const onBoardDrawNotice = (payload) => {
      if (!payload || payload.type === 'start-draw') return;
      markWhiteboardUnread(payload.ownerId);
    };

    const onBoardClearNotice = (payload) => {
      const editorId = payload?.clearAll ? payload?.byUserId : payload?.ownerId;
      markWhiteboardUnread(editorId);
    };

    const onBoardUndoNotice = (payload) => {
      markWhiteboardUnread(payload?.ownerId);
    };

    const onBoardMoveNotice = (payload) => {
      markWhiteboardUnread(payload?.ownerId);
    };

    socket.on('poll-created', onPollCreatedNotice);
    socket.on('sync-polls', onSyncPollsNotice);
    socket.on('poll-deleted', onPollDeletedNotice);
    socket.on('draw', onBoardDrawNotice);
    socket.on('stroke-moved', onBoardMoveNotice);
    socket.on('clear-board', onBoardClearNotice);
    socket.on('undo-board', onBoardUndoNotice);

    // Ensure room membership & pull existing active polls on mount/reconnect
    socket.emit('request-polls-sync', { meetingId });
    socket.emit('request-board-sync', { meetingId });

    return () => {
      socket.off('poll-created', onPollCreatedNotice);
      socket.off('sync-polls', onSyncPollsNotice);
      socket.off('poll-deleted', onPollDeletedNotice);
      socket.off('draw', onBoardDrawNotice);
      socket.off('stroke-moved', onBoardMoveNotice);
      socket.off('clear-board', onBoardClearNotice);
      socket.off('undo-board', onBoardUndoNotice);
      if (pollToastTimerRef.current) {
        clearTimeout(pollToastTimerRef.current);
      }
    };
  }, [socket, inWaitingRoom, meetingId, user?._id]);

  // Leave / End Meeting helpers
  const handleLeaveMeeting = () => {
    if (socket) {
      socket.emit('leave-room', { meetingId });
    }
    closeAllConnections();
    navigate('/dashboard');
  };

  const handleEndMeetingForAll = async () => {
    try {
      await axios.delete(`/api/meetings/${meetingId}`);
    } catch (err) {
      console.error('Failed to end meeting in database:', err);
    }
    if (socket) {
      socket.emit('end-meeting', { meetingId });
    }
    closeAllConnections();
    navigate('/dashboard');
  };

  // Helper: get currently active outbound tracks + streams (uses live refs so late joiners always see host video/screen share)
  const getCurrentOutboundTracks = () => {
    const activeLocalStream = localStreamRef.current;
    let videoTrack = null;
    let videoStream = null;
    if (screenSharingRef.current && localScreenStreamRef.current) {
      const st = localScreenStreamRef.current.getVideoTracks()[0];
      if (st && st.readyState === 'live') {
        videoTrack = st;
        videoStream = localScreenStreamRef.current;
      }
    } else if (!cameraOffRef.current && activeLocalStream) {
      const ct = activeLocalStream.getVideoTracks()[0];
      if (ct && ct.readyState === 'live') {
        videoTrack = ct;
        videoStream = activeLocalStream;
      }
    }

    let audioTrack = null;
    let audioStream = null;
    if (screenMixAudioTrackRef.current && screenMixAudioTrackRef.current.readyState === 'live') {
      audioTrack = screenMixAudioTrackRef.current;
      audioStream = localScreenStreamRef.current || new MediaStream([audioTrack]);
    } else if (activeLocalStream) {
      const at = activeLocalStream.getAudioTracks()[0];
      if (at && at.readyState === 'live') {
        at.enabled = !micMutedRef.current;
        audioTrack = at;
        audioStream = activeLocalStream;
      }
    }
    return { videoTrack, videoStream, audioTrack, audioStream };
  };

  // Answerer track binding: called AFTER setRemoteDescription(offer) so transceiver mids ALWAYS match cleanly
  const attachLocalTracksToAnswerer = async (pc) => {
    const { videoTrack, videoStream, audioTrack, audioStream } = getCurrentOutboundTracks();
    const transceivers = pc.getTransceivers();

    const videoTransceiver = transceivers.find(
      (t) => t.receiver?.track?.kind === 'video' || t.sender?.track?.kind === 'video'
    );
    if (videoTransceiver) {
      videoTransceiver.direction = 'sendrecv';
      await videoTransceiver.sender.replaceTrack(videoTrack || null);
      if (videoTrack && typeof videoTransceiver.sender.setStreams === 'function' && videoStream) {
        videoTransceiver.sender.setStreams(videoStream);
      }
    } else if (videoTrack) {
      pc.addTrack(videoTrack, videoStream || new MediaStream([videoTrack]));
    }

    const audioTransceiver = transceivers.find(
      (t) => t.receiver?.track?.kind === 'audio' || t.sender?.track?.kind === 'audio'
    );
    if (audioTransceiver) {
      audioTransceiver.direction = 'sendrecv';
      await audioTransceiver.sender.replaceTrack(audioTrack || null);
      if (audioTrack && typeof audioTransceiver.sender.setStreams === 'function' && audioStream) {
        audioTransceiver.sender.setStreams(audioStream);
      }
    } else if (audioTrack) {
      pc.addTrack(audioTrack, audioStream || new MediaStream([audioTrack]));
    }
  };

  // Create WebRTC connection
  const createPeerConnection = async (peerSocketId, peerUserInfo, isInitiator) => {
    const existing = peerConnections.current[peerSocketId];
    if (existing && existing.connectionState !== 'closed' && existing.iceConnectionState !== 'failed') {
      return existing;
    }
    if (existing) {
      try { existing.close(); } catch {}
      delete peerConnections.current[peerSocketId];
    }

    const pc = new RTCPeerConnection(rtcConfigRef.current);
    peerConnections.current[peerSocketId] = pc;

    // ONLY the offerer pre-adds tracks/transceivers.
    // The answerer binds its tracks AFTER setRemoteDescription(offer) in attachLocalTracksToAnswerer(pc)
    // so video/audio mids never collide or become inactive!
    if (isInitiator) {
      const { videoTrack, videoStream, audioTrack, audioStream } = getCurrentOutboundTracks();
      if (videoTrack) {
        pc.addTrack(videoTrack, videoStream || new MediaStream([videoTrack]));
      } else {
        pc.addTransceiver('video', { direction: 'sendrecv' });
      }
      if (audioTrack) {
        pc.addTrack(audioTrack, audioStream || new MediaStream([audioTrack]));
      } else {
        pc.addTransceiver('audio', { direction: 'sendrecv' });
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('webrtc-candidate', {
          targetSocketId: peerSocketId,
          candidate: event.candidate,
        });
      }
    };

    pc.onicecandidateerror = (event) => {
      if (event.errorCode === 401 || event.errorCode === 403) {
        console.error('TURN auth error:', event.errorCode, event.errorText, event.url);
        setPeers((prev) =>
          prev.map((p) => (p.socketId === peerSocketId ? { ...p, turnError: `TURN ${event.errorCode}` } : p))
        );
      }
    };

    const triggerIceRestart = async () => {
      if (!socket || pc.signalingState !== 'stable') return;
      try {
        pc.restartIce?.();
        const rawOffer = await pc.createOffer({ iceRestart: true });
        const hdOffer = { type: rawOffer.type, sdp: enhanceOpusSdp(rawOffer.sdp) };
        await pc.setLocalDescription(hdOffer);
        socket.emit('webrtc-offer', { targetSocketId: peerSocketId, offer: hdOffer });
      } catch (err) {
        console.warn('ICE restart error:', err?.message);
      }
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      console.info(`[PULSE-RTC] ICE state [${peerSocketId}]:`, state);
      setPeers((prev) =>
        prev.map((p) =>
          p.socketId === peerSocketId
            ? { ...p, iceState: state, ...(state === 'connected' || state === 'completed' ? { turnError: null } : {}) }
            : p
        )
      );
      if (state === 'connected' || state === 'completed') {
        // Re-sync actual live mic/cam state and confirm outbound video track is attached
        const { videoTrack, videoStream } = getCurrentOutboundTracks();
        if (socket) {
          socket.emit('toggle-mute', { trackType: 'audio', isMuted: micMutedRef.current });
          socket.emit('toggle-mute', { trackType: 'video', isMuted: !videoTrack });
        }
        if (videoTrack) {
          const vTrans = pc.getTransceivers().find(
            (t) => t.receiver?.track?.kind === 'video' || t.sender?.track?.kind === 'video'
          );
          if (vTrans && vTrans.sender.track !== videoTrack) {
            vTrans.direction = 'sendrecv';
            vTrans.sender.replaceTrack(videoTrack).then(() => {
              if (typeof vTrans.sender.setStreams === 'function' && videoStream) {
                vTrans.sender.setStreams(videoStream);
              }
            }).catch(() => {});
          }
        }
      } else if (state === 'failed') {
        triggerIceRestart();
      } else if (state === 'disconnected') {
        setTimeout(() => {
          if (pc.iceConnectionState === 'disconnected') {
            triggerIceRestart();
          }
        }, 3000);
      }
    };

    pc.ontrack = (event) => {
      console.info('[PULSE-RTC] ontrack:', peerSocketId, event.track?.kind, 'muted:', event.track?.muted, 'streams:', event.streams?.length || 0);
      // CRITICAL: Merge into ONE persistent MediaStream per peer (NEVER overwrite, so audio never wipes out video!)
      if (!remoteStreamsRef.current[peerSocketId]) {
        remoteStreamsRef.current[peerSocketId] = new MediaStream();
      }
      const mergedStream = remoteStreamsRef.current[peerSocketId];
      mergedStream.getTracks().forEach((t) => {
        if (t.kind === event.track.kind && t.id !== event.track.id) {
          mergedStream.removeTrack(t);
        }
      });
      if (!mergedStream.getTracks().some((t) => t.id === event.track.id)) {
        mergedStream.addTrack(event.track);
      }

      const refreshPeerStream = () => {
        const freshStream = new MediaStream(mergedStream.getTracks());
        const aCount = freshStream.getAudioTracks().length;
        const vCount = freshStream.getVideoTracks().length;
        const hasLiveVideo = freshStream.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted);
        setPeers((prev) => {
          const index = prev.findIndex((p) => p.socketId === peerSocketId);
          if (index > -1) {
            const updated = [...prev];
            updated[index] = {
              ...updated[index],
              stream: freshStream,
              trackInfo: `A:${aCount} V:${vCount}`,
              hasLiveVideo,
            };
            return updated;
          }
          return [
            ...prev,
            {
              socketId: peerSocketId,
              user: peerUserInfo || { fullName: 'External Peer', profileImage: '' },
              stream: freshStream,
              trackInfo: `A:${aCount} V:${vCount}`,
              hasLiveVideo,
              isRaised: false,
              audioMuted: true,
              videoMuted: true,
            },
          ];
        });

        const el = remoteVideoRefs.current[peerSocketId];
        if (el) {
          el.srcObject = freshStream;
          el.play().catch(() => setAutoplayBlocked(true));
        }
      };

      // Mobile browsers often deliver video tracks muted until the first keyframe arrives
      event.track.onunmute = refreshPeerStream;
      event.track.onmute = refreshPeerStream;
      refreshPeerStream();
    };

    if (isInitiator) {
      const rawOffer = await pc.createOffer();
      const hdOffer = { type: rawOffer.type, sdp: enhanceOpusSdp(rawOffer.sdp) };
      await pc.setLocalDescription(hdOffer);
      socket.emit('webrtc-offer', { targetSocketId: peerSocketId, offer: hdOffer });
    }

    return pc;
  };

  // Mic Toggle Action (handles stream-less join cleanly too!)
  const toggleMic = async (forcedEnabled = null) => {
    const activeStream = localStreamRef.current;
    let audioTrack = activeStream ? activeStream.getAudioTracks().find((t) => t.readyState === 'live') : null;

    const wantEnabled = forcedEnabled !== null ? Boolean(forcedEnabled) : micMutedRef.current;

    if (wantEnabled && !audioTrack) {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            sampleRate: 48000,
            channelCount: 1,
          },
          video: false,
        });
        audioTrack = micStream.getAudioTracks()[0];
        if (!audioTrack) return;

        let nextStream = activeStream;
        if (!nextStream) {
          nextStream = new MediaStream();
          localStreamRef.current = nextStream;
        }
        nextStream.getAudioTracks().forEach((t) => {
          t.stop();
          nextStream.removeTrack(t);
        });
        nextStream.addTrack(audioTrack);
        setLocalStream(new MediaStream(nextStream.getTracks()));
        if (!screenMixAudioTrackRef.current) {
          replaceAudioTrack(audioTrack, true);
        }
      } catch (err) {
        console.error('Failed to start microphone:', err);
        alert('Could not access microphone. Please allow microphone permission in your browser.');
        return;
      }
    }

    if (audioTrack) {
      audioTrack.enabled = wantEnabled;
    }
    if (screenMicGainRef.current) {
      screenMicGainRef.current.gain.value = wantEnabled ? 1 : 0;
    }

    const isMuted = !wantEnabled;
    micMutedRef.current = isMuted;
    setMicMuted(isMuted);
    if (socket) {
      socket.emit('toggle-mute', { trackType: 'audio', isMuted });
    }
  };

  // Camera Toggle Action (works even when joining with camera OFF / no initial stream!)
  const toggleCamera = async () => {
    if (cameraOffRef.current) {
      // Turn camera ON
      try {
        let camStream = null;
        try {
          camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        } catch (firstErr) {
          camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        const newTrack = camStream.getVideoTracks()[0];
        if (!newTrack) return;

        let nextStream = localStreamRef.current;
        if (!nextStream) {
          nextStream = new MediaStream();
          localStreamRef.current = nextStream;
        }

        // Remove existing video tracks from localStream and stop them
        nextStream.getVideoTracks().forEach((track) => {
          track.stop();
          nextStream.removeTrack(track);
        });

        nextStream.addTrack(newTrack);
        const updatedLocalStream = new MediaStream(nextStream.getTracks());
        localStreamRef.current = updatedLocalStream;
        setLocalStream(updatedLocalStream);

        cameraOffRef.current = false;
        setCameraOff(false);

        if (!screenSharingRef.current) {
          replaceVideoTrack(newTrack, true);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = updatedLocalStream;
          }
        }

        if (socket) {
          socket.emit('toggle-mute', { trackType: 'video', isMuted: false });
        }
      } catch (err) {
        console.error('Failed to start camera:', err);
        alert('Could not access camera. Please allow camera permission in your browser.');
      }
    } else {
      // Turn camera OFF
      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((track) => {
          track.stop(); // Stops camera hardware (green light OFF)
          localStreamRef.current.removeTrack(track);
        });
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      }

      cameraOffRef.current = true;
      setCameraOff(true);

      if (!screenSharingRef.current) {
        replaceVideoTrack(null, false);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = null;
        }
      }

      if (socket) {
        socket.emit('toggle-mute', { trackType: 'video', isMuted: true });
      }
    }
  };

  const replaceAudioTrack = (newTrack, forceRenegotiate = false) => {
    Object.entries(peerConnections.current).forEach(async ([peerSocketId, pc]) => {
      try {
        const transceiver = pc.getTransceivers().find(
          (t) => t.receiver?.track?.kind === 'audio' || t.sender?.track?.kind === 'audio'
        );
        let needsOffer = forceRenegotiate;
        if (transceiver && transceiver.sender) {
          await transceiver.sender.replaceTrack(newTrack);
          if (newTrack && typeof transceiver.sender.setStreams === 'function') {
            const stream = localStreamRef.current;
            if (stream) transceiver.sender.setStreams(stream);
          }
          if (newTrack && transceiver.direction !== 'sendrecv') {
            transceiver.direction = 'sendrecv';
            needsOffer = true;
          }
        } else if (newTrack) {
          pc.addTrack(newTrack, localStreamRef.current || new MediaStream([newTrack]));
          needsOffer = true;
        }
        if (needsOffer && socket && pc.signalingState === 'stable') {
          const rawOffer = await pc.createOffer();
          const hdOffer = { type: rawOffer.type, sdp: enhanceOpusSdp(rawOffer.sdp) };
          await pc.setLocalDescription(hdOffer);
          socket.emit('webrtc-offer', { targetSocketId: peerSocketId, offer: hdOffer });
        }
      } catch (err) {
        console.warn('replaceAudioTrack error:', err?.message);
      }
    });
  };

  const stopScreenShareAudioMix = () => {
    if (screenMixAudioCtxRef.current && screenMixAudioCtxRef.current.state !== 'closed') {
      try { screenMixAudioCtxRef.current.close(); } catch {}
    }
    screenMixAudioCtxRef.current = null;
    screenMixAudioTrackRef.current = null;
    screenMicGainRef.current = null;

    const origAudioTrack = localStreamRef.current?.getAudioTracks?.()[0] || null;
    replaceAudioTrack(origAudioTrack);
  };

  // Screen Sharing toggle (with Tab/System Audio mixing!)
  const toggleScreenSharing = async () => {
    if (screenSharing) {
      // Stop sharing
      if (localScreenStreamRef.current) {
        localScreenStreamRef.current.getTracks().forEach((t) => t.stop());
        localScreenStreamRef.current = null;
      }
      stopScreenShareAudioMix();
      screenSharingRef.current = false;
      setScreenSharing(false);
      restoreCameraStream();
    } else {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        alert('Screen sharing is not supported in this mobile browser. Please share your screen from a laptop or desktop browser (Chrome, Edge, Firefox, Safari).');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: 'always' },
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            sampleRate: 48000,
            channelCount: 2,
          },
        });
        const screenTrack = stream.getVideoTracks()[0];
        if (!screenTrack) return;
        localScreenStreamRef.current = stream;

        // Mix tab/system audio + mic audio in HD stereo if user checked "Share tab/system audio"
        const screenAudioTrack = stream.getAudioTracks()[0];
        if (screenAudioTrack) {
          try {
            const mixCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
            if (mixCtx.state === 'suspended') await mixCtx.resume();
            const dest = mixCtx.createMediaStreamDestination();

            const screenSrc = mixCtx.createMediaStreamSource(new MediaStream([screenAudioTrack]));
            const screenGain = mixCtx.createGain();
            screenGain.gain.value = 0.95;
            screenSrc.connect(screenGain);
            screenGain.connect(dest);

            const micTrack = localStreamRef.current?.getAudioTracks?.()[0];
            if (micTrack && micTrack.readyState === 'live') {
              const micSrc = mixCtx.createMediaStreamSource(new MediaStream([micTrack]));
              const micGain = mixCtx.createGain();
              micGain.gain.value = micTrack.enabled ? 1 : 0;
              micSrc.connect(micGain);
              micGain.connect(dest);
              screenMicGainRef.current = micGain;
            }

            const mixedTrack = dest.stream.getAudioTracks()[0];
            if (mixedTrack) {
              screenMixAudioCtxRef.current = mixCtx;
              screenMixAudioTrackRef.current = mixedTrack;
              replaceAudioTrack(mixedTrack);
            }
          } catch (mixErr) {
            console.warn('Audio mix fallback to screen audio only:', mixErr?.message);
            replaceAudioTrack(screenAudioTrack);
          }
        }

        // Listen to screen share stop button inside browser banner
        screenTrack.onended = () => {
          localScreenStreamRef.current = null;
          stopScreenShareAudioMix();
          screenSharingRef.current = false;
          setScreenSharing(false);
          restoreCameraStream();
        };

        // Replace local video track on all peer connections (renegotiate so remote peers ALWAYS decode immediately!)
        replaceVideoTrack(screenTrack, true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        screenSharingRef.current = true;
        setScreenSharing(true);

        // CRITICAL: tell remote peers video is ON even if host camera was turned off!
        if (socket) {
          socket.emit('toggle-mute', { trackType: 'video', isMuted: false });
        }
      } catch (err) {
        if (err?.name !== 'NotAllowedError') {
          console.error('Screen sharing canceled/failed:', err);
          alert('Could not start screen sharing. Please try again.');
        }
      }
    }
  };

  const replaceVideoTrack = (newTrack, forceRenegotiate = false) => {
    Object.entries(peerConnections.current).forEach(async ([peerSocketId, pc]) => {
      try {
        const transceiver = pc.getTransceivers().find(
          (t) => t.receiver?.track?.kind === 'video' || t.sender?.track?.kind === 'video'
        );
        let needsOffer = forceRenegotiate;
        if (transceiver && transceiver.sender) {
          await transceiver.sender.replaceTrack(newTrack);
          if (newTrack && typeof transceiver.sender.setStreams === 'function') {
            const vStream = screenSharingRef.current ? localScreenStreamRef.current : localStreamRef.current;
            if (vStream) transceiver.sender.setStreams(vStream);
          }
          if (newTrack && transceiver.direction !== 'sendrecv') {
            transceiver.direction = 'sendrecv';
            needsOffer = true;
          }
        } else if (newTrack) {
          pc.addTrack(newTrack, localScreenStreamRef.current || localStreamRef.current || new MediaStream([newTrack]));
          needsOffer = true;
        }
        if (needsOffer && socket && pc.signalingState === 'stable') {
          const rawOffer = await pc.createOffer();
          const hdOffer = { type: rawOffer.type, sdp: enhanceOpusSdp(rawOffer.sdp) };
          await pc.setLocalDescription(hdOffer);
          socket.emit('webrtc-offer', { targetSocketId: peerSocketId, offer: hdOffer });
        }
      } catch (err) {
        console.warn('replaceVideoTrack error:', err?.message);
      }
    });
  };

  const restoreCameraStream = () => {
    const activeLocal = localStreamRef.current;
    const isCamOff = cameraOffRef.current;
    const originalTrack = activeLocal ? activeLocal.getVideoTracks()[0] : null;
    if (originalTrack && !isCamOff && originalTrack.readyState === 'live') {
      replaceVideoTrack(originalTrack, true);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = activeLocal;
      }
      if (socket) {
        socket.emit('toggle-mute', { trackType: 'video', isMuted: false });
      }
    } else {
      replaceVideoTrack(null);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      if (socket) {
        socket.emit('toggle-mute', { trackType: 'video', isMuted: true });
      }
    }
  };

  // Recording Actions
  const startRecording = async () => {
    const proceed = window.confirm(
      "To record the meeting:\n1. Choose 'Chrome Tab' or 'This Tab' in the next browser prompt.\n2. Select this meeting tab.\n3. Make sure to check/tick 'Share tab audio' at the bottom left so everyone's voices are recorded.\n\nClick OK to start recording."
    );
    if (!proceed) return;

    try {
      // Capture tab or screen audio/video
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });

      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = audioContext;
      const dest = audioContext.createMediaStreamDestination();

      let hasAudio = false;

      // 1. Add screen audio source if present
      if (displayStream.getAudioTracks().length > 0) {
        const screenAudioSource = audioContext.createMediaStreamSource(displayStream);
        screenAudioSource.connect(dest);
        hasAudio = true;
      }

      // 2. Add local microphone audio source if present and not muted
      if (localStream && localStream.getAudioTracks().length > 0 && !micMuted) {
        const micAudioSource = audioContext.createMediaStreamSource(localStream);
        micAudioSource.connect(dest);
        hasAudio = true;
      }

      // Mix display video track + audio tracks
      const tracks = [displayStream.getVideoTracks()[0]];
      if (hasAudio) {
        tracks.push(dest.stream.getAudioTracks()[0]);
      } else {
        if (displayStream.getAudioTracks().length > 0) {
          tracks.push(displayStream.getAudioTracks()[0]);
        } else if (localStream && localStream.getAudioTracks().length > 0 && !micMuted) {
          tracks.push(localStream.getAudioTracks()[0]);
        }
      }

      const combinedStream = new MediaStream(tracks);
      recordingStreamRef.current = displayStream;

      // Setup MediaRecorder
      recordingChunksRef.current = [];
      const options = { mimeType: 'video/webm;codecs=vp9,opus' };
      let recorder;
      try {
        recorder = new MediaRecorder(combinedStream, options);
      } catch (e) {
        try {
          recorder = new MediaRecorder(combinedStream, { mimeType: 'video/webm' });
        } catch (e2) {
          recorder = new MediaRecorder(combinedStream);
        }
      }

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordingChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        document.body.appendChild(a);
        a.style = 'display: none';
        a.href = url;
        a.download = `PULSE_Meeting_${meetingId}_${new Date().toISOString().slice(0, 10)}.webm`;
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        
        displayStream.getTracks().forEach((track) => track.stop());
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
          audioContextRef.current.close();
        }
        
        setIsRecording(false);
        setRecordingDuration(0);
      };

      displayStream.getVideoTracks()[0].onended = () => {
        stopRecording();
      };

      recorder.start(1000);
      setIsRecording(true);
      setRecordingDuration(0);

      recordingIntervalRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);

    } catch (err) {
      console.error('Failed to start recording:', err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
  };

  // Hand Raise emit
  const handleRaiseHandClick = () => {
    const newState = !isHandRaised;
    setIsHandRaised(newState);
    if (socket) {
      socket.emit('toggle-hand-raise', newState);
    }
  };

  // Emoji Click trigger
  const handleSendEmoji = (emoji) => {
    if (socket) {
      socket.emit('send-emoji', emoji);
    }
  };

  // Host Action: Mute attendee
  const handleHostMute = (targetSocketId, trackType, muteState) => {
    if (socket) {
      socket.emit('mute-participant', { targetSocketId, trackType, muteState });
    }
  };

  // Authenticated file download (sends Bearer token & saves exact original filename)
  const handleDownloadFile = async (file) => {
    try {
      const url = file._id ? `/api/files/download/${file._id}` : file.fileUrl;
      const res = await axios.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', file.fileName || 'download');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to download file.');
    }
  };

  // Host Action: Immediately kick attendee out of the live call (can still request to rejoin)
  const handleHostKick = (targetSocketId, fullName) => {
    if (!window.confirm(`Kick ${fullName} out of this meeting right now? They can request to rejoin later.`)) return;
    if (socket) {
      socket.emit('remove-participant', { targetSocketId });
    }
  };

  // Host Action: Restrict attendee (revokes remembered approval -> must request again)
  const handleHostRestrict = (targetSocketId, targetUserId, fullName) => {
    if (!window.confirm(`Restrict ${fullName}? They will need your permission again to rejoin this meeting.`)) return;
    if (socket) {
      socket.emit('restrict-participant', { targetSocketId, targetUserId, meetingId });
    }
  };

  // Host Action: Block attendee (cannot rejoin this meeting until unblocked)
  const handleHostBlock = (targetSocketId, targetUserId, fullName) => {
    if (!window.confirm(`Block ${fullName}? They will NOT be able to join this meeting again.`)) return;
    if (socket) {
      socket.emit('block-participant', { targetSocketId, targetUserId, meetingId });
      setJoinRequests((prev) => prev.filter((item) => item.socketId !== targetSocketId));
    }
  };

  // Host Action: Unblock user (still requires permission to join again)
  const handleHostUnblock = (targetUserId) => {
    if (socket) {
      socket.emit('unblock-participant', { targetUserId, meetingId });
    }
  };

  // Host Action: Approve wait room attendee (persisted so no repeat approval needed)
  const handleApproveAdmittance = (guestSocketId) => {
    if (socket) {
      socket.emit('approve-user', { guestSocketId, meetingId });
      setJoinRequests((prev) => prev.filter((item) => item.socketId !== guestSocketId));
    }
  };

  const handleRejectAdmittance = (guestSocketId) => {
    if (socket) {
      socket.emit('reject-user', { guestSocketId, meetingId });
      setJoinRequests((prev) => prev.filter((item) => item.socketId !== guestSocketId));
    }
  };

  // Waiting Room request emitter (Guest side)
  useEffect(() => {
    if (inWaitingRoom && socket && meeting) {
      socket.emit('request-admittance', {
        meetingId,
        user,
      });
    }
  }, [inWaitingRoom, socket, meeting]);

  // File Upload flow
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('meetingId', meetingId);

    try {
      const res = await axios.post('/api/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        const fileRecord = res.data.file;
        setFiles((prev) => [fileRecord, ...prev]);

        // Broadcast file notice via Socket
        if (socket) {
          socket.emit('file-uploaded', fileRecord);
        }
      }
    } catch (err) {
      console.error('File upload failed:', err);
      alert('Error uploading document file.');
    } finally {
      setUploadingFile(false);
    }
  };

  // Capture whiteboard canvas or active screen share as a compact JPEG for AI Vision notes
  const captureScreenSnapshot = () => {
    try {
      // Priority 1: Active whiteboard canvas (if visible and non-empty)
      const wbCanvas = document.querySelector('.whiteboard-canvas');
      if (wbCanvas && wbCanvas.width > 0 && wbCanvas.height > 0 && whiteboardActiveRef.current) {
        const probe = document.createElement('canvas');
        probe.width = 64;
        probe.height = 64;
        const pCtx = probe.getContext('2d');
        pCtx.drawImage(wbCanvas, 0, 0, 64, 64);
        const px = pCtx.getImageData(0, 0, 64, 64).data;
        let hasInk = false;
        for (let i = 3; i < px.length; i += 4) {
          if (px[i] > 10) {
            hasInk = true;
            break;
          }
        }
        if (hasInk) {
          const maxW = 1024;
          const scale = Math.min(1, maxW / wbCanvas.width);
          const out = document.createElement('canvas');
          out.width = Math.max(1, Math.round(wbCanvas.width * scale));
          out.height = Math.max(1, Math.round(wbCanvas.height * scale));
          const oCtx = out.getContext('2d');
          oCtx.fillStyle = '#0f172a';
          oCtx.fillRect(0, 0, out.width, out.height);
          oCtx.drawImage(wbCanvas, 0, 0, out.width, out.height);
          return { dataUrl: out.toDataURL('image/jpeg', 0.72), source: 'whiteboard' };
        }
      }

      // Priority 2: Active shared screen video frame
      if (localScreenStreamRef.current && localVideoRef.current && localVideoRef.current.videoWidth > 0) {
        const video = localVideoRef.current;
        const maxW = 1024;
        const scale = Math.min(1, maxW / video.videoWidth);
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(video.videoWidth * scale));
        out.height = Math.max(1, Math.round(video.videoHeight * scale));
        out.getContext('2d').drawImage(video, 0, 0, out.width, out.height);
        return { dataUrl: out.toDataURL('image/jpeg', 0.72), source: 'screen' };
      }

      // Priority 3: Whiteboard even if closed, as long as it has strokes drawn
      if (wbCanvas && wbCanvas.width > 0 && wbCanvas.height > 0) {
        const probe = document.createElement('canvas');
        probe.width = 64;
        probe.height = 64;
        const pCtx = probe.getContext('2d');
        pCtx.drawImage(wbCanvas, 0, 0, 64, 64);
        const px = pCtx.getImageData(0, 0, 64, 64).data;
        let hasInk = false;
        for (let i = 3; i < px.length; i += 4) {
          if (px[i] > 10) {
            hasInk = true;
            break;
          }
        }
        if (hasInk) {
          const maxW = 1024;
          const scale = Math.min(1, maxW / wbCanvas.width);
          const out = document.createElement('canvas');
          out.width = Math.max(1, Math.round(wbCanvas.width * scale));
          out.height = Math.max(1, Math.round(wbCanvas.height * scale));
          const oCtx = out.getContext('2d');
          oCtx.fillStyle = '#0f172a';
          oCtx.fillRect(0, 0, out.width, out.height);
          oCtx.drawImage(wbCanvas, 0, 0, out.width, out.height);
          return { dataUrl: out.toDataURL('image/jpeg', 0.72), source: 'whiteboard' };
        }
      }
    } catch (e) {
      console.warn('Could not capture canvas/screen snapshot:', e);
    }
    return { dataUrl: '', source: '' };
  };

  // Real AI Meeting Notes generator (Gemini Vision + smart meeting fallback)
  const generateAINotes = async (customText = aiNotesInput) => {
    setGeneratingNotes(true);
    setShowAiNotesModal(true);
    setAiNotesCopied(false);

    try {
      const snap = captureScreenSnapshot();
      const participantNames = [
        user?.fullName,
        ...peers.map((p) => p?.user?.fullName),
      ].filter(Boolean);

      const res = await axios.post(`/api/meetings/${meetingId}/ai-notes`, {
        canvasImage: snap.dataUrl,
        captureSource: snap.source || 'whiteboard',
        screenText: customText || '',
        captions: liveCaptions,
        polls: latestPollsRef.current || [],
        participants: participantNames,
      });

      if (res.data?.success) {
        setAiNotes(res.data.notes);
        setAiNotesMeta({
          source: res.data.source,
          model: res.data.model,
          capturedImage: res.data.capturedImage,
          captureSource: res.data.captureSource,
        });
      } else {
        setAiNotes('Could not generate notes. Please try again.');
      }
    } catch (err) {
      console.error('AI Notes generation error:', err);
      setAiNotes(err.response?.data?.message || 'Error generating AI notes. Please try again.');
      setAiNotesMeta(null);
    } finally {
      setGeneratingNotes(false);
    }
  };

  const handleCopyAiNotes = () => {
    if (!aiNotes) return;
    navigator.clipboard.writeText(aiNotes);
    setAiNotesCopied(true);
    setTimeout(() => setAiNotesCopied(false), 2000);
  };

  // Automatic Live Voice-to-Text engine (runs whenever mic is ON in Chrome/Edge/supported browsers)
  useEffect(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || !socket || inWaitingRoom || micMuted) {
      speechWantedRef.current = false;
      if (speechRecRef.current) {
        try { speechRecRef.current.stop(); } catch {}
        speechRecRef.current = null;
      }
      return;
    }

    speechWantedRef.current = true;
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-IN'; // Understands Indian English + Hinglish naturally

    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal && result[0]?.transcript) {
          const phrase = result[0].transcript.trim();
          if (phrase.length >= 2 && socket.connected) {
            socket.emit('transcript-entry', { text: phrase });
          }
        }
      }
    };

    rec.onerror = (err) => {
      if (err?.error === 'not-allowed' || err?.error === 'service-not-allowed') {
        speechWantedRef.current = false;
      }
    };

    rec.onend = () => {
      if (speechWantedRef.current && !micMutedRef.current) {
        setTimeout(() => {
          if (speechWantedRef.current && !micMutedRef.current) {
            try { rec.start(); } catch {}
          }
        }, 400);
      }
    };

    try {
      rec.start();
      speechRecRef.current = rec;
    } catch {}

    return () => {
      speechWantedRef.current = false;
      try { rec.stop(); } catch {}
      speechRecRef.current = null;
    };
  }, [socket, inWaitingRoom, micMuted]);

  // One-Click "Catch Me Up" AI briefing for late joiners (or meeting-end summary)
  const handleCatchMeUp = async () => {
    setShowLateJoinerBanner(false);
    setShowEndModal(false);
    setShowCatchUpTranscript(false);
    setShowCatchUpModal(true);
    setCatchUpLoading(true);
    setCatchUpCopied(false);

    try {
      const participantNames = [
        user?.fullName,
        ...peers.map((p) => p?.user?.fullName),
      ].filter(Boolean);

      const res = await axios.post(`/api/meetings/${meetingId}/ai-notes`, {
        mode: 'catchup',
        captions: liveCaptions,
        transcript: sharedTranscriptRef.current || [],
        polls: latestPollsRef.current || [],
        participants: participantNames,
      });

      if (res.data?.success) {
        setCatchUpData({
          source: res.data.source,
          notes: res.data.notes,
          transcript: Array.isArray(res.data.transcript) ? res.data.transcript : [],
          stats: res.data.stats || {},
          sections: res.data.sections || {},
        });
      } else {
        setCatchUpData({ source: 'local', notes: 'Could not load briefing. Try again.', transcript: [], stats: {}, sections: {} });
      }
    } catch (err) {
      setCatchUpData({
        source: 'local',
        notes: err.response?.data?.message || 'Could not generate Catch Me Up right now.',
        transcript: [],
        stats: {},
        sections: {},
      });
    } finally {
      setCatchUpLoading(false);
    }
  };

  const handleCopyCatchUp = () => {
    if (!catchUpData?.notes) return;
    navigator.clipboard.writeText(catchUpData.notes);
    setCatchUpCopied(true);
    setTimeout(() => setCatchUpCopied(false), 2000);
  };

  const handleDownloadCatchUp = () => {
    if (!catchUpData?.notes) return;
    const parts = [catchUpData.notes];
    if (Array.isArray(catchUpData.transcript) && catchUpData.transcript.length > 0) {
      parts.push('\n\n--- Full Voice Transcript ---\n' + catchUpData.transcript.join('\n'));
    }
    const blob = new Blob([parts.join('')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PULSE-summary-${meetingId}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Option 2: Record call audio (local mic + remote peers mixed) -> AI Transcribe & Summarize
  const stopAudioRecap = () => {
    if (audioRecapTimerRef.current) {
      clearInterval(audioRecapTimerRef.current);
      audioRecapTimerRef.current = null;
    }
    if (audioRecapRecorderRef.current && audioRecapRecorderRef.current.state !== 'inactive') {
      try { audioRecapRecorderRef.current.stop(); } catch {}
    }
    setIsAudioRecapping(false);
  };

  const startAudioRecap = async () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      const dest = audioCtx.createMediaStreamDestination();
      let sourceCount = 0;

      // Include local mic if live (or grab a temporary mic stream if user joined muted/no track)
      let tempMicStream = null;
      const localAudio = localStreamRef.current?.getAudioTracks?.().find((t) => t.readyState === 'live');
      if (localAudio) {
        const src = audioCtx.createMediaStreamSource(new MediaStream([localAudio]));
        src.connect(dest);
        sourceCount++;
      } else {
        try {
          tempMicStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          const tTrack = tempMicStream.getAudioTracks()[0];
          if (tTrack) {
            const src = audioCtx.createMediaStreamSource(new MediaStream([tTrack]));
            src.connect(dest);
            sourceCount++;
          }
        } catch {}
      }

      // Mix all remote participants' live audio tracks
      Object.values(remoteStreamsRef.current || {}).forEach((stream) => {
        const rTracks = stream?.getAudioTracks?.().filter((t) => t.readyState === 'live') || [];
        if (rTracks.length > 0) {
          try {
            const rSrc = audioCtx.createMediaStreamSource(new MediaStream([rTracks[0]]));
            rSrc.connect(dest);
            sourceCount++;
          } catch {}
        }
      });

      if (sourceCount === 0) {
        try { audioCtx.close(); } catch {}
        alert('No audio source available. Please allow microphone permission to record voice summary.');
        return;
      }

      audioRecapCtxRef.current = audioCtx;
      audioRecapChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const recorder = mimeType ? new MediaRecorder(dest.stream, { mimeType }) : new MediaRecorder(dest.stream);
      audioRecapRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioRecapChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (tempMicStream) {
          tempMicStream.getTracks().forEach((t) => t.stop());
        }
        if (audioRecapCtxRef.current && audioRecapCtxRef.current.state !== 'closed') {
          try { audioRecapCtxRef.current.close(); } catch {}
          audioRecapCtxRef.current = null;
        }
        const blob = new Blob(audioRecapChunksRef.current, { type: mimeType || 'audio/webm' });
        audioRecapChunksRef.current = [];
        if (blob.size < 400) return;

        setShowAudioRecapModal(true);
        setAudioRecapLoading(true);
        setAudioRecapTab('summary');
        setAudioRecapCopied(false);
        setAudioRecapQa([]);
        setAudioRecapQuestion('');

        try {
          const fd = new FormData();
          fd.append('audio', blob, `pulse-voice-${Date.now()}.webm`);
          const res = await axios.post(`/api/meetings/${meetingId}/transcribe-summarize`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 60000,
          });
          if (res.data?.success) {
            setAudioRecapResult({
              ok: true,
              recapId: res.data.recapId || null,
              saved: Boolean(res.data.saved),
              transcript: res.data.transcript || '',
              summary: res.data.summary || '',
            });
          } else {
            setAudioRecapResult({
              ok: false,
              summary: res.data?.message || 'Could not transcribe recording.',
              transcript: '',
            });
          }
        } catch (err) {
          setAudioRecapResult({
            ok: false,
            needsKey: Boolean(err.response?.data?.needsKey),
            summary: err.response?.data?.message || 'Failed to transcribe and summarize audio.',
            transcript: '',
          });
        } finally {
          setAudioRecapLoading(false);
        }
      };

      recorder.start(1000);
      setIsAudioRecapping(true);
      setAudioRecapDuration(0);
      audioRecapTimerRef.current = setInterval(() => {
        setAudioRecapDuration((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Failed to start voice summary recording:', err);
      alert('Could not start voice recording. Please allow microphone access.');
    }
  };

  const handleCopyAudioRecap = () => {
    const content = audioRecapTab === 'transcript' ? audioRecapResult?.transcript : audioRecapResult?.summary;
    if (!content) return;
    navigator.clipboard.writeText(content);
    setAudioRecapCopied(true);
    setTimeout(() => setAudioRecapCopied(false), 2000);
  };

  const handleAskAudioRecap = async (e) => {
    e.preventDefault();
    const q = audioRecapQuestion.trim();
    if (!q || audioRecapAsking) return;
    setAudioRecapQuestion('');
    setAudioRecapAsking(true);
    setAudioRecapQa((prev) => [...prev, { q, a: '', loading: true }]);
    try {
      const res = await axios.post(`/api/meetings/${meetingId}/ask-recap`, {
        question: q,
        recapId: audioRecapResult?.recapId || undefined,
        summary: audioRecapResult?.summary || '',
        transcript: audioRecapResult?.transcript || '',
      });
      const ans = res.data?.answer || res.data?.message || 'No answer returned.';
      setAudioRecapQa((prev) =>
        prev.map((item, idx) => (idx === prev.length - 1 ? { ...item, a: ans, loading: false } : item))
      );
    } catch (err) {
      setAudioRecapQa((prev) =>
        prev.map((item, idx) =>
          idx === prev.length - 1
            ? { ...item, a: err.response?.data?.message || 'Could not answer right now.', loading: false }
            : item
        )
      );
    } finally {
      setAudioRecapAsking(false);
    }
  };

  const handleDownloadAudioRecap = () => {
    if (!audioRecapResult) return;
    const text = `PULSE Voice Summary (${meetingId})\n\n${audioRecapResult.summary || ''}\n\n--- Full Transcript ---\n${audioRecapResult.transcript || '(empty)'}`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PULSE-voice-recap-${meetingId}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAiNotes = () => {
    if (!aiNotes) return;
    const blob = new Blob([aiNotes], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PULSE-notes-${meetingId}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Speech Recognition Captions toggle
  const toggleCaptions = () => {
    setCaptionsActive(!captionsActive);
    if (!captionsActive) {
      // Mock captions addition every few seconds
      const sampleCaptions = [
        "Welcome to PULSE collaboration platform.",
        "Please feel free to share your whiteboard sketches.",
        "Let's review the sprint board next."
      ];
      let i = 0;
      const interval = setInterval(() => {
        if (!captionsActive) {
          const userStr = peers[0]?.user?.fullName || 'Colleague';
          setLiveCaptions((prev) => [...prev, `${userStr}: "${sampleCaptions[i % sampleCaptions.length]}"`].slice(-2));
          i++;
        }
      }, 5000);
      localStream.captionInterval = interval;
    } else {
      clearInterval(localStream.captionInterval);
      setLiveCaptions([]);
    }
  };

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F6FE] dark:bg-[#150D29] flex flex-col items-center justify-center text-[#2B1C50] dark:text-white relative overflow-hidden transition-colors duration-500">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-[0.05] dark:opacity-[0.045]"
          style={{
            backgroundImage:
              'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 rounded-full border border-[#2B1C50]/15 dark:border-white/10" />
          <div className="absolute inset-0 rounded-full border-t-2 border-[#625DF5] dark:border-[#625DF5] animate-spin" />
          <div
            className="absolute inset-2 rounded-full border-b-2 border-indigo-400 dark:border-sky-400/70 animate-spin"
            style={{ animationDirection: 'reverse', animationDuration: '1.4s' }}
          />
        </div>
        <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.26em] text-[#5A5472] dark:text-slate-400">
          Preparing your meeting room...
        </p>
      </div>
    );
  }

  if (errorText) {
    return (
      <div className="min-h-screen bg-[#F7F6FE] dark:bg-[#150D29] flex flex-col items-center justify-center text-[#2B1C50] dark:text-white p-6 relative overflow-hidden transition-colors duration-500">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-[0.05] dark:opacity-[0.045]"
          style={{
            backgroundImage:
              'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />
        <div className="relative max-w-md w-full rounded-2xl border border-red-500/30 bg-white/95 dark:bg-[#1F143B]/90 p-8 space-y-5 shadow-xl dark:shadow-none">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-red-500 dark:text-red-400 font-bold">
            <ShieldAlert className="w-4 h-4" />
            Access Terminated
          </div>
          <h2 className="text-2xl font-black tracking-tight text-[#2B1C50] dark:text-white">Meeting room unavailable.</h2>
          <p className="text-xs text-[#585c7e] dark:text-slate-400 leading-relaxed">{errorText}</p>
          <button
            onClick={() => navigate('/dashboard')}
            className="px-5 py-2.5 rounded-xl bg-[#625DF5] hover:bg-[#514BE0] dark:bg-[#625DF5] dark:hover:bg-[#514BE0] text-white dark:text-white font-mono text-[11px] font-bold uppercase tracking-[0.16em] transition"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Waiting Room holds page
  if (inWaitingRoom) {
    return (
      <WaitingRoom
        active={inWaitingRoom}
        meetingId={meetingId}
        hostName={meeting?.host?.fullName}
      />
    );
  }

  const isCurrentUserHost = meeting?.host?._id === user?._id;

  return (
    <div className="h-screen bg-[#F7F6FE] dark:bg-[#150D29] text-[#2B1C50] dark:text-white flex flex-col justify-between overflow-hidden selection:bg-[#625DF5] dark:selection:bg-[#625DF5] selection:text-white dark:selection:text-white relative transition-colors duration-300">
      {/* Subtle architectural grid behind video stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.045] dark:opacity-[0.035]"
        style={{
          backgroundImage:
            'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      {/* Top Architectural Command Header */}
      <header className="relative px-4 py-2.5 bg-white/95 dark:bg-[#1F143B]/95 border-b border-[#2B1C50]/12 dark:border-white/[0.08] flex items-center justify-between gap-3 text-xs z-20 shrink-0 transition-colors duration-150">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#625DF5] dark:text-[#A5A1FF] font-bold hidden sm:inline">
                  PULSE //
                </span>
                <span className="font-mono font-bold text-xs tracking-wider text-[#2B1C50] dark:text-white select-all truncate">
                  {meetingId}
                </span>
                <button
                  onClick={handleCopyLink}
                  className="p-1 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[#5A5472] dark:text-slate-400 hover:text-[#625DF5] dark:hover:text-[#C5C2FF] transition shrink-0"
                  title="Copy Join Link"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#5A5472] dark:text-slate-500 mt-0.5 flex items-center gap-2">
                <span>{peers.length + 1} Connected</span>
                {isCurrentUserHost && (
                  <span className="text-[#625DF5] dark:text-[#A5A1FF]/90 font-bold border-l border-[#2B1C50]/15 dark:border-white/10 pl-2">Host</span>
                )}
              </span>
            </div>
          </div>

          {/* Meeting Timer */}
          <div className="flex items-center gap-2 border-l border-[#2B1C50]/15 dark:border-white/10 pl-4 font-mono text-[11px] tracking-widest text-[#2B1C50] dark:text-slate-200 font-semibold">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
            </span>
            <span>{formatTimer(timer)}</span>
          </div>
        </div>

        {/* Right Telemetry Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className={`p-2 rounded-lg border transition-all duration-200 flex items-center justify-center ${
              isDark
                ? 'border-[#625DF5]/35 text-[#C5C2FF] hover:bg-[#625DF5]/15'
                : 'border-[#2B1C50]/15 text-[#625DF5] hover:bg-[#625DF5]/10'
            }`}
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleCatchMeUp}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#625DF5]/50 bg-[#625DF5]/15 hover:bg-[#625DF5] text-[#625DF5] dark:text-[#C5C2FF] hover:text-white dark:hover:text-white transition font-mono text-[10px] uppercase tracking-[0.14em] font-bold"
            title="AI Catch Me Up — quick recap of what happened so far"
          >
            <Zap className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Catch Up</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAskAiModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#625DF5]/50 bg-[#EFF0FF] dark:bg-[#2B1C50] hover:bg-[#625DF5] text-[#625DF5] dark:text-[#C5C2FF] hover:text-white dark:hover:text-white transition font-mono text-[10px] uppercase tracking-[0.14em] font-bold"
            title="Ask AI — view saved summaries, full transcript, download, or ask questions"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>

          <button
            onClick={isRecording ? stopRecording : startRecording}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition font-mono text-[10px] uppercase tracking-[0.16em] font-bold ${
              isRecording
                ? 'bg-red-600 text-white border-red-400 animate-pulse'
                : 'bg-transparent border-[#2B1C50]/15 dark:border-white/15 hover:border-red-500/60 text-[#2B1C50] dark:text-slate-300 hover:text-red-600 dark:hover:text-white'
            }`}
            title={isRecording ? 'Stop Recording' : 'Record Meeting'}
          >
            <Disc className={`w-3.5 h-3.5 ${isRecording ? 'text-white animate-spin' : 'text-red-500'}`} />
            {isRecording ? `REC ${formatTimer(recordingDuration)}` : 'Record'}
          </button>

          <button
            onClick={() => setShowInviteModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#625DF5] hover:bg-[#514BE0] dark:bg-[#625DF5] dark:hover:bg-[#514BE0] text-white dark:text-white transition font-mono text-[10px] uppercase tracking-[0.16em] font-bold"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Invite
          </button>
        </div>
      </header>

      {/* Floating waiting notifications for Host */}
      {isCurrentUserHost && joinRequests.length > 0 && (
        <div className="fixed top-16 right-4 max-w-sm w-full rounded-2xl bg-[#1F143B]/95 backdrop-blur-xl border border-[#625DF5]/40 p-4 z-40 shadow-[0_24px_80px_rgba(0,0,0,0.65)] animate-fade-in">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/[0.08]">
            <h4 className="font-mono text-[10px] uppercase tracking-[0.2em] font-bold text-[#A5A1FF] flex items-center gap-2">
              <ShieldAlert className="w-3.5 h-3.5" />
              Waiting Room ({joinRequests.length})
            </h4>
            <span className="w-1.5 h-1.5 rounded-full bg-[#625DF5] animate-ping" />
          </div>
          {joinRequests.map((req) => (
            <div key={req.socketId} className="flex items-center justify-between gap-3 py-2.5 border-b border-white/[0.06] last:border-b-0">
              <span className="text-xs font-medium text-white truncate">{req.user.fullName}</span>
              <div className="flex items-center gap-1 shrink-0 font-mono text-[9px] uppercase tracking-wider font-bold">
                <button
                  onClick={() => handleApproveAdmittance(req.socketId)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 border border-emerald-500/50 text-emerald-300 hover:text-white transition"
                >
                  Admit
                </button>
                <button
                  onClick={() => handleRejectAdmittance(req.socketId)}
                  className="px-2.5 py-1 rounded-lg bg-[#625DF5]/20 hover:bg-[#625DF5] border border-[#625DF5]/50 text-[#C5C2FF] hover:text-white transition"
                >
                  Deny
                </button>
                <button
                  onClick={() => handleHostBlock(req.socketId, req.user?._id, req.user?.fullName)}
                  className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500 border border-red-500/50 text-red-300 hover:text-white transition"
                >
                  Block
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Center Layout: Main stream feeds + Sidebar Panels */}
      <div className="flex-1 flex overflow-hidden min-h-0 relative z-10">
        <div className="flex-1 p-3 sm:p-4 flex flex-col items-center justify-center min-h-0 overflow-hidden relative">

          {/* Main Display: Whiteboard overlay or Video grids */}
          {(() => {
            const effectivePinnedId =
              pinnedSocketId === 'local' || peers.some((p) => p.socketId === pinnedSocketId)
                ? pinnedSocketId
                : null;
            const pinnedPeer =
              effectivePinnedId && effectivePinnedId !== 'local'
                ? peers.find((p) => p.socketId === effectivePinnedId)
                : null;

            const renderPinButton = (id, label, compact = false) => {
              const isPinned = effectivePinnedId === id;
              return (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePin(id);
                  }}
                  aria-label={isPinned ? `Unpin ${label}` : `Pin ${label}`}
                  title={isPinned ? `Unpin ${label}` : `Pin ${label}`}
                  className={`${compact ? 'p-1' : 'p-1.5'} rounded-lg border transition-colors flex items-center justify-center active:scale-95 ${
                    isPinned
                      ? 'bg-[#625DF5] border-[#A5A1FF] text-white shadow-sm'
                      : 'bg-[#150D29]/85 border-white/15 text-slate-200 hover:border-[#625DF5]/70 hover:text-[#C5C2FF]'
                  }`}
                >
                  {isPinned ? (
                    <PinOff className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                  ) : (
                    <Pin className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                  )}
                </button>
              );
            };

            const renderLocalTile = (variant) => {
              const isCompact = variant === 'sidebar' || variant === 'strip';
              const isSpotlight = variant === 'spotlight';
              const isPinned = effectivePinnedId === 'local';
              const sizeClass =
                variant === 'sidebar'
                  ? 'aspect-video rounded-xl shrink-0'
                  : variant === 'strip'
                  ? 'aspect-video w-40 sm:w-48 lg:w-full rounded-xl shrink-0'
                  : isSpotlight || variant === 'solo' || (variant === 'grid' && peers.length <= 5)
                  ? 'w-full h-full max-h-full min-h-0 rounded-2xl'
                  : 'aspect-video w-full rounded-2xl';
              const borderClass = isHandRaised || isPinned
                ? isCompact
                  ? 'border-[#625DF5] shadow-[0_0_24px_rgba(98,93,245,0.22)]'
                  : 'border-[#625DF5] ring-1 ring-inset ring-[#625DF5] shadow-[inset_0_0_40px_rgba(98,93,245,0.16)]'
                : isCompact
                ? 'border-white/[0.08]'
                : 'border-white/[0.1]';

              return (
                <div
                  key={`${variant}-local-frame`}
                  className={`peer-video-container group ${sizeClass} bg-[#1F143B] border overflow-hidden relative transition-colors duration-150 ${borderClass}`}
                >
                  {!cameraOff || screenSharing ? (
                    <video
                      key={`${variant}-local-video`}
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full ${screenSharing ? 'object-contain bg-black' : 'object-cover transform scale-x-[-1]'} transition-transform duration-500 ${
                        !screenSharing && blurBackground ? 'blur-md scale-105' : ''
                      }`}
                    />
                  ) : (
                    <div className={`w-full h-full flex flex-col items-center justify-center bg-[#1F143B] text-center relative ${isCompact ? 'p-2 space-y-1.5' : 'space-y-3'}`}>
                      {isCompact ? (
                        <img
                          src={user?.profileImage}
                          alt={user?.fullName}
                          className="w-9 h-9 rounded-full border border-white/15 object-cover"
                        />
                      ) : (
                        <div className="relative">
                          <span className="absolute -inset-2 border border-white/10" />
                          <img
                            src={user?.profileImage}
                            alt={user?.fullName}
                            className="w-16 h-16 rounded-xl object-cover border border-white/20"
                          />
                        </div>
                      )}
                      <span className={`font-mono uppercase text-slate-400 truncate ${isCompact ? 'text-[9px] tracking-widest max-w-full' : 'text-[10px] tracking-[0.2em] max-w-[80%]'}`}>
                        {user?.fullName}
                      </span>
                    </div>
                  )}

                  {!isCompact && (
                    <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 border-t border-l border-white/25 group-hover:border-[#625DF5] transition-colors" />
                  )}

                  {isPinned && !isCompact && (
                    <div className="absolute top-3 left-3 z-20 px-2 py-0.5 rounded-md bg-[#625DF5] text-white font-mono text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
                      <Pin className="w-2.5 h-2.5" />
                      Pinned
                    </div>
                  )}

                  <div className={`absolute ${isCompact ? 'bottom-2 left-2 px-2 py-0.5 text-[9px] gap-1.5' : 'bottom-3 left-3 rounded-lg px-2.5 py-1 text-[10px] gap-2'} bg-[#150D29]/90 border border-white/10 font-mono uppercase tracking-wider flex items-center`}>
                    {isCurrentUserHost && (
                      <span className={`text-[#A5A1FF] font-bold ${isCompact ? '' : 'border-r border-white/15 pr-2'}`}>HOST</span>
                    )}
                    <span className="text-white truncate max-w-[180px]">{user?.fullName} (You)</span>
                  </div>

                  <div className={`absolute ${isCompact ? 'top-2 right-2 gap-1' : 'top-3 right-3 gap-1.5'} z-20 flex items-center`}>
                    {renderPinButton('local', user?.fullName || 'You', isCompact)}
                    {micMuted && (
                      <MicOff className={`${isCompact ? 'w-4 h-4 p-0.5' : 'w-5 h-5 p-1'} text-red-400 bg-[#150D29]/85 border border-red-500/40 rounded`} />
                    )}
                    {cameraOff && (
                      <VideoOff className={`${isCompact ? 'w-4 h-4 p-0.5' : 'w-5 h-5 p-1'} text-red-400 bg-[#150D29]/85 border border-red-500/40 rounded`} />
                    )}
                    {isHandRaised && (
                      <span className={`${isCompact ? 'text-xs px-1' : 'text-sm px-1.5 py-0.5 animate-pulse'} bg-[#625DF5]/20 border border-[#625DF5]/70 rounded`}>✋</span>
                    )}
                  </div>

                  <span
                    className={`pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] transition-all duration-300 ${
                      !micMuted
                        ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)] opacity-85'
                        : 'opacity-0'
                    }`}
                  />

                  {floatingEmojis.filter((e) => e.socketId === 'local').map((e) => (
                    <span key={e.id} className={`absolute inset-0 flex items-center justify-center ${isCompact ? 'text-3xl' : 'text-5xl'} animate-bounce-slow pointer-events-none`}>
                      {e.emoji}
                    </span>
                  ))}
                </div>
              );
            };

            const renderRemoteTile = (peer, variant) => {
              const isCompact = variant === 'sidebar' || variant === 'strip';
              const isSpotlight = variant === 'spotlight';
              const isPeerHost = peer.user._id === meeting?.host?._id;
              const isPinned = effectivePinnedId === peer.socketId;
              const sizeClass =
                variant === 'sidebar'
                  ? 'aspect-video rounded-xl shrink-0'
                  : variant === 'strip'
                  ? 'aspect-video w-40 sm:w-48 lg:w-full rounded-xl shrink-0'
                  : isSpotlight || (variant === 'grid' && peers.length <= 5)
                  ? 'w-full h-full max-h-full min-h-0 rounded-2xl'
                  : 'aspect-video w-full rounded-2xl';
              const borderClass = peer.isRaised || isPinned
                ? isCompact
                  ? 'border-[#625DF5] shadow-[0_0_24px_rgba(98,93,245,0.22)]'
                  : 'border-[#625DF5] ring-1 ring-inset ring-[#625DF5] shadow-[inset_0_0_40px_rgba(98,93,245,0.16)]'
                : isCompact
                ? 'border-white/[0.08]'
                : 'border-white/[0.1]';
              const showStatus =
                peer.turnError ||
                peer.iceState === 'failed' ||
                peer.iceState === 'disconnected' ||
                peer.iceState === 'checking' ||
                !peer.stream;

              return (
                <div
                  key={`${variant}-${peer.socketId}`}
                  className={`peer-video-container group ${sizeClass} bg-[#1F143B] border overflow-hidden relative transition-colors duration-150 ${borderClass}`}
                >
                  {peer.stream && (
                    <video
                      key={`${variant}-video-${peer.socketId}`}
                      ref={(el) => {
                        if (el) {
                          remoteVideoRefs.current[peer.socketId] = el;
                          if (el.srcObject !== peer.stream) {
                            el.srcObject = peer.stream;
                            el.play().catch(() => setAutoplayBlocked(true));
                          }
                        }
                      }}
                      autoPlay
                      playsInline
                      webkit-playsinline="true"
                      className={peer.videoMuted ? 'hidden' : `w-full h-full ${isSpotlight ? 'object-contain bg-black' : 'object-cover'}`}
                    />
                  )}
                  {showStatus && (
                    <div
                      className={`absolute ${isCompact ? 'top-2 left-2 px-1.5 py-0.5 text-[10px]' : 'top-3 left-3 px-2.5 py-1 text-xs'} z-20 rounded-lg text-white font-semibold ${
                        peer.turnError || peer.iceState === 'failed'
                          ? 'bg-rose-500/90'
                          : peer.iceState === 'disconnected'
                          ? 'bg-amber-500/90 text-[#11172a]'
                          : 'bg-[#150D29]/85 border border-white/15'
                      }`}
                    >
                      {peer.turnError
                        ? `${peer.turnError} · Check credentials`
                        : peer.iceState === 'failed'
                        ? isCompact ? 'Network blocked' : 'Network blocked · TURN needed'
                        : peer.iceState === 'disconnected'
                        ? 'Reconnecting...'
                        : `Connecting...${!isCompact && peer.trackInfo ? ` (${peer.trackInfo})` : ''}`}
                    </div>
                  )}
                  {!showStatus && isPinned && !isCompact && (
                    <div className="absolute top-3 left-3 z-20 px-2 py-0.5 rounded-md bg-[#625DF5] text-white font-mono text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
                      <Pin className="w-2.5 h-2.5" />
                      Pinned
                    </div>
                  )}
                  {autoplayBlocked && peer.stream && (
                    <button
                      type="button"
                      onClick={() => {
                        const el = remoteVideoRefs.current[peer.socketId];
                        if (el) el.play().then(() => setAutoplayBlocked(false)).catch(() => {});
                      }}
                      className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 text-white text-xs font-bold"
                    >
                      Tap to enable audio &amp; video
                    </button>
                  )}
                  {(!peer.stream || peer.videoMuted) && (
                    <div className={`w-full h-full flex flex-col items-center justify-center bg-[#1F143B] text-center ${isCompact ? 'p-2 space-y-1.5' : 'space-y-3'}`}>
                      {isCompact ? (
                        <img
                          src={peer.user.profileImage}
                          alt={peer.user.fullName}
                          className="w-9 h-9 rounded-full border border-white/15 object-cover"
                        />
                      ) : (
                        <div className="relative">
                          <span className="absolute -inset-2 border border-white/10" />
                          <img
                            src={peer.user.profileImage}
                            alt={peer.user.fullName}
                            className="w-16 h-16 rounded-xl object-cover border border-white/20"
                          />
                        </div>
                      )}
                      <span className={`font-mono uppercase text-slate-400 truncate ${isCompact ? 'text-[9px] tracking-widest max-w-full' : 'text-[10px] tracking-[0.2em] max-w-[80%]'}`}>
                        {peer.user.fullName}
                      </span>
                    </div>
                  )}

                  {!isCompact && (
                    <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 border-t border-l border-white/25 group-hover:border-[#625DF5] transition-colors" />
                  )}

                  <div className={`absolute ${isCompact ? 'bottom-2 left-2 px-2 py-0.5 text-[9px] gap-1.5' : 'bottom-3 left-3 rounded-lg px-2.5 py-1 text-[10px] gap-2'} bg-[#150D29]/90 border border-white/10 font-mono uppercase tracking-wider flex items-center`}>
                    {isPeerHost && (
                      <span className={`text-[#A5A1FF] font-bold ${isCompact ? '' : 'border-r border-white/15 pr-2'}`}>HOST</span>
                    )}
                    <span className="text-white truncate max-w-[180px]">{peer.user.fullName}</span>
                  </div>

                  <div className={`absolute ${isCompact ? 'top-2 right-2 gap-1' : 'top-3 right-3 gap-1.5'} z-20 flex items-center`}>
                    {renderPinButton(peer.socketId, peer.user.fullName, isCompact)}
                    {peer.audioMuted && (
                      <MicOff className={`${isCompact ? 'w-4 h-4 p-0.5' : 'w-5 h-5 p-1'} text-red-400 bg-[#150D29]/85 border border-red-500/40 rounded`} />
                    )}
                    {peer.isRaised && (
                      <span className={`${isCompact ? 'text-xs px-1' : 'text-sm px-1.5 py-0.5 animate-pulse'} bg-[#625DF5]/20 border border-[#625DF5]/70 rounded`}>✋</span>
                    )}
                  </div>

                  <span
                    className={`pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] transition-all duration-300 ${
                      !peer.audioMuted
                        ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)] opacity-85'
                        : 'opacity-0'
                    }`}
                  />

                  {floatingEmojis.filter((e) => e.socketId === peer.socketId).map((e) => (
                    <div key={e.id} className={`absolute inset-0 flex items-center justify-center ${isCompact ? 'text-3xl' : 'text-5xl'} animate-pulse pointer-events-none`}>
                      {e.emoji}
                    </div>
                  ))}
                </div>
              );
            };

            const sidebarPeers = pinnedPeer
              ? [pinnedPeer, ...peers.filter((p) => p.socketId !== pinnedPeer.socketId)]
              : peers;

            return (
              <>
                <div className={whiteboardActive ? 'w-full h-full relative overflow-hidden min-h-0' : 'hidden'}>
                  {/* Full-Stage Collaborative Whiteboard Canvas */}
                  <div className="w-full h-full relative">
                    <Whiteboard active={whiteboardActive} meetingId={meetingId} isHost={isCurrentUserHost} />
                  </div>

                  {/* Minimized Floating Video PiP — Bottom-Right Corner */}
                  {whiteboardActive && (
                    <div
                      className={`absolute bottom-[74px] sm:bottom-4 right-3 sm:right-4 z-30 flex flex-col gap-2 transition-all duration-200 ${
                        pipCollapsed
                          ? 'w-auto'
                          : 'w-44 sm:w-52 rounded-2xl bg-[#150D29]/95 border border-white/15 p-2 shadow-[0_20px_60px_rgba(21,13,41,0.65)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPipCollapsed((prev) => !prev)}
                        className={`flex items-center justify-between gap-2 text-[10px] font-bold text-white transition-colors duration-150 ${
                          pipCollapsed
                            ? 'px-3.5 py-2 rounded-full bg-[#1F143B]/95 border border-[#625DF5]/60 shadow-[0_12px_32px_rgba(21,13,41,0.55)] hover:bg-[#625DF5]'
                            : 'px-1.5 py-0.5 rounded-lg hover:bg-white/10 text-[#D7D4FB]'
                        }`}
                        title={pipCollapsed ? 'Show camera tiles' : 'Minimize camera tiles'}
                        aria-expanded={!pipCollapsed}
                      >
                        <span className="flex items-center gap-1.5">
                          <Video className="w-3 h-3 text-[#A5A1FF]" />
                          <span>{pipCollapsed ? `Cameras (${peers.length + 1})` : `Video · ${peers.length + 1}`}</span>
                        </span>
                        <span className="text-xs leading-none opacity-80">{pipCollapsed ? '+' : '−'}</span>
                      </button>

                      {/* Keep video elements mounted even when collapsed so audio/streams stay alive */}
                      <div
                        className={
                          pipCollapsed
                            ? 'w-0 h-0 overflow-hidden opacity-0 pointer-events-none'
                            : 'flex flex-col gap-2 max-h-[42vh] overflow-y-auto pr-0.5 scrollbar-thin'
                        }
                      >
                        {effectivePinnedId === 'local' ? (
                          <>
                            {renderLocalTile('sidebar')}
                            {sidebarPeers.map((peer) => renderRemoteTile(peer, 'sidebar'))}
                          </>
                        ) : pinnedPeer ? (
                          <>
                            {renderRemoteTile(pinnedPeer, 'sidebar')}
                            {renderLocalTile('sidebar')}
                            {peers.filter((p) => p.socketId !== pinnedPeer.socketId).map((peer) => renderRemoteTile(peer, 'sidebar'))}
                          </>
                        ) : (
                          <>
                            {renderLocalTile('sidebar')}
                            {peers.map((peer) => renderRemoteTile(peer, 'sidebar'))}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {!whiteboardActive && effectivePinnedId && (
                  <div className="w-full h-full max-w-7xl flex flex-col lg:flex-row gap-3 min-h-0 overflow-hidden">
                    <div className="flex-1 min-w-0 min-h-0 flex items-center justify-center">
                      {effectivePinnedId === 'local'
                        ? renderLocalTile('spotlight')
                        : pinnedPeer
                        ? renderRemoteTile(pinnedPeer, 'spotlight')
                        : null}
                    </div>

                    {(effectivePinnedId !== 'local' || peers.length > 0) && (
                      <div className="w-full lg:w-64 shrink-0 flex flex-row lg:flex-col gap-2.5 overflow-auto max-h-[18vh] lg:max-h-full pr-1 scrollbar-thin">
                        {effectivePinnedId !== 'local' && renderLocalTile('strip')}
                        {peers
                          .filter((p) => p.socketId !== effectivePinnedId)
                          .map((peer) => renderRemoteTile(peer, 'strip'))}
                      </div>
                    )}
                  </div>
                )}

                {!whiteboardActive && !effectivePinnedId && (
                  <div
                    className={
                      peers.length === 0
                        ? 'w-full h-full max-w-6xl min-h-0 flex items-center justify-center overflow-hidden'
                        : peers.length === 1
                        ? 'w-full h-full max-w-7xl min-h-0 grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-3 overflow-hidden'
                        : peers.length <= 3
                        ? 'w-full h-full max-w-7xl min-h-0 grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-3 overflow-hidden'
                        : peers.length <= 5
                        ? 'w-full h-full max-w-7xl min-h-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr gap-3 overflow-hidden'
                        : 'w-full h-full max-w-7xl min-h-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 content-start gap-3 overflow-y-auto'
                    }
                  >
                    {renderLocalTile(peers.length === 0 ? 'solo' : 'grid')}
                    {peers.map((peer) => renderRemoteTile(peer, 'grid'))}
                  </div>
                )}
              </>
            );
          })()}

          {/* Subtitles/Captions Overlay */}
          {captionsActive && liveCaptions.length > 0 && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 max-w-lg w-full bg-[#150D29]/92 border border-white/15 px-4 py-3 flex flex-col gap-1 text-center backdrop-blur-xl shadow-2xl">
              {liveCaptions.map((cap, idx) => (
                <p key={idx} className="caption-bubble font-mono text-[11px] text-slate-200 leading-relaxed">
                  {cap}
                </p>
              ))}
            </div>
          )}

          {/* Late Joiner Floating Catch-Me-Up Prompt */}
          {showLateJoinerBanner && !showCatchUpModal && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 max-w-md w-[92%] rounded-2xl bg-white/95 dark:bg-[#1F143B]/95 border border-[#625DF5]/50 shadow-[0_24px_80px_rgba(0,0,0,0.35)] backdrop-blur-xl px-4 py-3 flex items-center gap-3 animate-fade-in">
              <div className="w-8 h-8 rounded-lg border border-[#625DF5]/40 bg-[#625DF5]/15 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4 text-amber-500 dark:text-[#A5A1FF]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] font-bold text-amber-600 dark:text-[#A5A1FF] truncate">
                  Joined late · {lateJoinerMins}m in
                </p>
                <p className="text-xs text-[#2B1C50] dark:text-slate-200 truncate mt-0.5">
                  Want an instant AI recap of what you missed?
                </p>
              </div>
              <button
                type="button"
                onClick={handleCatchMeUp}
                className="px-3 py-1.5 rounded-lg bg-[#625DF5] hover:bg-[#514BE0] text-white font-mono text-[10px] uppercase tracking-wider font-bold transition shrink-0"
              >
                Catch Me Up
              </button>
              <button
                type="button"
                onClick={() => setShowLateJoinerBanner(false)}
                className="text-[#5A5472] dark:text-slate-500 hover:text-[#2B1C50] dark:hover:text-white transition shrink-0"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Poll Created Toast Notification */}
          {pollToast && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 max-w-md w-[92%] rounded-2xl bg-white/95 dark:bg-[#1F143B]/95 border border-[#625DF5]/30 dark:border-[#625DF5]/50 shadow-[0_24px_80px_rgba(0,0,0,0.35)] dark:shadow-[0_24px_80px_rgba(0,0,0,0.7)] backdrop-blur-xl px-4 py-3 flex items-center gap-3 animate-fade-in">
              <div className="w-8 h-8 rounded-lg border border-[#625DF5]/25 dark:border-[#625DF5]/40 bg-[#625DF5]/10 dark:bg-[#625DF5]/10 flex items-center justify-center shrink-0">
                <BarChart2 className="w-4 h-4 text-[#625DF5] dark:text-[#A5A1FF]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] font-bold text-[#625DF5] dark:text-[#A5A1FF] truncate">
                  {pollToast.message}
                </p>
                {pollToast.question && (
                  <p className="text-xs text-[#2B1C50] dark:text-slate-200 truncate mt-0.5">{pollToast.question}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setActivePanel('polls');
                  setHasUnreadPoll(false);
                  setPollToast(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#625DF5] hover:bg-[#514BE0] dark:bg-[#625DF5] dark:hover:bg-[#514BE0] text-white dark:text-white font-mono text-[10px] uppercase tracking-wider font-bold transition shrink-0"
              >
                Vote
              </button>
              <button
                type="button"
                onClick={() => setPollToast(null)}
                className="text-[#5A5472] dark:text-slate-500 hover:text-[#2B1C50] dark:hover:text-white transition shrink-0"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Sidebar panels */}
        {activePanel !== 'none' && (
          <div className={`${
            whiteboardActive
              ? 'absolute right-0 top-0 bottom-0 z-30 shadow-2xl h-full bg-white dark:bg-[#1F143B] border-l border-[#2B1C50]/12 dark:border-white/[0.08] animate-slide-in'
              : 'relative shrink-0 h-full'
          }`}>
            {activePanel === 'chat' && <ChatPanel meetingId={meetingId} active={activePanel === 'chat'} />}

            {activePanel === 'participants' && (
              <ParticipantsList
                participants={[{ socketId: 'local', user, isRaised: isHandRaised, audioMuted: micMuted, videoMuted: cameraOff }, ...peers]}
                blockedUsers={blockedUsers}
                isHost={isCurrentUserHost}
                hostId={meeting?.host?._id}
                pinnedSocketId={pinnedSocketId}
                onTogglePin={togglePin}
                onMuteParticipant={handleHostMute}
                onKickParticipant={handleHostKick}
                onRestrictParticipant={handleHostRestrict}
                onBlockParticipant={handleHostBlock}
                onUnblockParticipant={handleHostUnblock}
                active={activePanel === 'participants'}
              />
            )}

            {activePanel === 'polls' && <PollSystem active={activePanel === 'polls'} isHost={isCurrentUserHost} meetingId={meetingId} />}

            {activePanel === 'files' && (
              <div className="w-80 h-full bg-white dark:bg-[#1F143B] border-l border-[#2B1C50]/12 dark:border-white/[0.08] flex flex-col justify-between text-[#2B1C50] dark:text-white transition-colors duration-300">
                <div className="p-4 border-b border-[#2B1C50]/12 dark:border-white/[0.08]">
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#625DF5] dark:text-[#A5A1FF] font-bold">04 // Vault</p>
                  <h3 className="text-sm font-bold tracking-tight text-[#2B1C50] dark:text-white mt-0.5">Shared Files</h3>
                  <p className="text-[11px] text-[#5A5472] dark:text-slate-500 mt-0.5">Exact original format preserved</p>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#2B1C50]/[0.08] dark:divide-white/[0.06]">
                  {files.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-[#5A5472] dark:text-slate-500 font-mono text-[10px] uppercase tracking-[0.2em]">
                      <p>No files shared yet</p>
                    </div>
                  ) : (
                    files.map((file) => (
                      <div key={file._id} className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition">
                        <div className="min-w-0 flex flex-col">
                          <span className="text-xs text-[#2B1C50] dark:text-slate-100 truncate font-medium">{file.fileName}</span>
                          <span className="font-mono text-[9px] uppercase tracking-wider text-[#5A5472] dark:text-slate-500 mt-1">
                            By {file.uploadedBy?.fullName || 'Attendee'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadFile(file)}
                          className="p-2 rounded-lg border border-[#2B1C50]/12 dark:border-white/10 hover:border-[#625DF5] dark:hover:border-[#625DF5]/60 hover:bg-[#625DF5]/10 dark:hover:bg-[#625DF5]/10 text-[#625DF5] dark:text-[#A5A1FF] transition shrink-0"
                          title={`Download ${file.fileName}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-3 border-t border-[#2B1C50]/12 dark:border-white/[0.08]">
                  <label className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#625DF5] hover:bg-[#514BE0] dark:bg-[#625DF5] dark:hover:bg-[#514BE0] text-white dark:text-white font-mono text-[11px] uppercase tracking-[0.16em] font-bold cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingFile ? 'Uploading...' : 'Share File'}
                    <input
                      type="file"
                      onChange={handleFileUpload}
                      disabled={uploadingFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Catch Me Up Modal (Late Joiner Mode) */}
      {showCatchUpModal && (
        <div className="fixed inset-0 bg-[#150D29]/85 backdrop-blur-md z-50 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full rounded-2xl bg-[#1F143B] border border-[#625DF5]/35 p-5 sm:p-6 relative flex flex-col max-h-[85vh] overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.75)] space-y-4 text-white">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-mono text-xs font-bold tracking-[0.18em] text-white uppercase flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#A5A1FF]" />
                  Catch Me Up
                </h3>
                {catchUpData?.source && (
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[9px] uppercase tracking-wider font-bold border ${
                      catchUpData.source === 'gemini'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#625DF5]/15 border-[#625DF5]/40 text-[#C5C2FF]'
                    }`}
                  >
                    {catchUpData.source === 'gemini' ? 'PULSE AI' : 'Smart Recap'}
                  </span>
                )}
                {typeof catchUpData?.stats?.startedMinsAgo === 'number' && (
                  <span className="px-2 py-0.5 rounded font-mono text-[9px] uppercase tracking-wider bg-white/[0.06] border border-white/10 text-slate-300">
                    {catchUpData.stats.startedMinsAgo > 0 ? `${catchUpData.stats.startedMinsAgo}m elapsed` : 'Just started'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowCatchUpModal(false)}
                className="p-1.5 rounded-lg border border-white/10 hover:border-[#625DF5]/50 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {catchUpLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
                <Zap className="w-7 h-7 text-[#A5A1FF] animate-pulse" />
                <p className="font-mono text-[11px] uppercase tracking-[0.16em]">Catching you up on the meeting...</p>
              </div>
            ) : (
              <>
                {catchUpData?.stats && (
                  <div className="grid grid-cols-5 gap-2 text-center">
                    <div className="rounded-xl bg-white/[0.04] border border-[#625DF5]/25 py-2">
                      <p className="text-sm font-bold text-[#C5C2FF]">{catchUpData.stats.voiceCount ?? 0}</p>
                      <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Voice</p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] py-2">
                      <p className="text-sm font-bold text-white">{catchUpData.stats.messageCount ?? 0}</p>
                      <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Chat</p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] py-2">
                      <p className="text-sm font-bold text-white">{catchUpData.stats.pollCount ?? 0}</p>
                      <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Polls</p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] py-2">
                      <p className="text-sm font-bold text-white">{catchUpData.stats.fileCount ?? 0}</p>
                      <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Files</p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] py-2">
                      <p className="text-sm font-bold text-white">{catchUpData.stats.participantCount ?? peers.length + 1}</p>
                      <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">In Call</p>
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto rounded-xl bg-[#150D29] border border-white/[0.08] p-4 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap font-sans">
                  {showCatchUpTranscript
                    ? (catchUpData?.transcript?.length > 0
                        ? catchUpData.transcript.join('\n')
                        : 'No spoken transcript captured yet. Unmute your mic in Chrome/Edge to capture speech automatically!')
                    : (catchUpData?.notes || 'Nothing to summarize yet.')}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowCatchUpTranscript((v) => !v)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 hover:border-[#625DF5]/50 text-slate-200 hover:text-[#C5C2FF] font-mono text-[10px] uppercase tracking-wider font-bold transition"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {showCatchUpTranscript ? 'Show Summary' : `Transcript (${catchUpData?.transcript?.length ?? 0})`}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCatchMeUp}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 hover:border-[#625DF5]/50 text-slate-200 hover:text-[#C5C2FF] font-mono text-[10px] uppercase tracking-wider font-bold transition"
                      title="Refresh recap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCatchUp}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 hover:border-[#625DF5]/50 text-slate-200 hover:text-[#C5C2FF] font-mono text-[10px] uppercase tracking-wider font-bold transition"
                      title="Download summary + transcript"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyCatchUp}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#625DF5] hover:bg-[#514BE0] text-white font-mono text-[10px] uppercase tracking-wider font-bold transition"
                    >
                      {catchUpCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {catchUpCopied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Saved Summary, Full Transcript & Ask AI Modal (same as Meeting History!) */}
      <MeetingRecapModal
        meetingId={showAskAiModal ? meetingId : null}
        defaultTab="ask"
        onClose={() => setShowAskAiModal(false)}
      />

      {/* Audio Recording -> AI Transcribe & Summarize Modal */}
      {showAudioRecapModal && (
        <div className="fixed inset-0 bg-[#150D29]/85 backdrop-blur-md z-50 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full rounded-2xl bg-[#1F143B] border border-indigo-400/40 p-5 sm:p-6 relative flex flex-col max-h-[85vh] overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.75)] space-y-4 text-white">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-mono text-xs font-bold tracking-[0.18em] text-white uppercase flex items-center gap-2">
                  <Radio className="w-4 h-4 text-[#A5A1FF]" />
                  Voice AI Recap
                </h3>
                {audioRecapResult?.saved && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[9px] uppercase tracking-wider font-bold text-emerald-300">
                    Saved
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowAudioRecapModal(false)}
                className="p-1.5 rounded-lg border border-white/10 hover:border-[#625DF5]/50 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {audioRecapLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
                <Radio className="w-8 h-8 text-[#A5A1FF] animate-pulse" />
                <p className="font-mono text-[11px] uppercase tracking-[0.16em]">Transcribing &amp; summarizing voice...</p>
              </div>
            ) : (
              <>
                {audioRecapResult?.ok && (
                  <div className="flex gap-2 font-mono text-[10px] uppercase tracking-wider font-bold">
                    <button
                      type="button"
                      onClick={() => setAudioRecapTab('summary')}
                      className={`px-3 py-1.5 rounded-full border transition ${
                        audioRecapTab === 'summary'
                          ? 'bg-[#625DF5] border-[#625DF5] text-white'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      AI Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudioRecapTab('transcript')}
                      className={`px-3 py-1.5 rounded-full border transition ${
                        audioRecapTab === 'transcript'
                          ? 'bg-[#625DF5] border-[#625DF5] text-white'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      Full Transcript
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudioRecapTab('ask')}
                      className={`px-3 py-1.5 rounded-full border transition flex items-center gap-1 ${
                        audioRecapTab === 'ask'
                          ? 'bg-[#625DF5] border-[#625DF5] text-white'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      Ask AI
                    </button>
                  </div>
                )}

                {audioRecapTab === 'ask' && audioRecapResult?.ok ? (
                  <div className="flex-1 flex flex-col gap-3 min-h-[180px] overflow-hidden">
                    <div className="flex-1 overflow-y-auto rounded-xl bg-[#150D29] border border-white/[0.08] p-3.5 space-y-3">
                      {audioRecapQa.length === 0 ? (
                        <p className="text-xs text-[#9A93B8] text-center py-6">
                          Ask anything about this meeting — answered strictly from its summary &amp; full voice transcript.
                        </p>
                      ) : (
                        audioRecapQa.map((item, idx) => (
                          <div key={idx} className="space-y-1.5">
                            <div className="ml-auto max-w-[85%] rounded-2xl bg-[#625DF5] px-3 py-2 text-xs text-white w-fit">
                              {item.q}
                            </div>
                            <div className="max-w-[92%] rounded-2xl bg-[#2B1C50] border border-white/10 px-3 py-2 text-xs text-slate-100 whitespace-pre-wrap leading-relaxed">
                              {item.loading ? 'Thinking from transcript...' : item.a}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    <form onSubmit={handleAskAudioRecap} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={audioRecapQuestion}
                        onChange={(e) => setAudioRecapQuestion(e.target.value)}
                        placeholder="Ask e.g. deadline kya decide hui?"
                        className="flex-1 px-3.5 py-2 rounded-full bg-[#150D29] border border-white/15 text-xs text-white placeholder-[#8E87AB] focus:outline-none focus:border-[#625DF5]"
                      />
                      <button
                        type="submit"
                        disabled={!audioRecapQuestion.trim() || audioRecapAsking}
                        className="px-4 py-2 rounded-full bg-[#625DF5] hover:bg-[#514BE0] disabled:opacity-50 text-xs font-bold text-white transition shrink-0"
                      >
                        Ask
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto rounded-xl bg-[#150D29] border border-white/[0.08] p-4 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap font-sans">
                    {audioRecapTab === 'transcript'
                      ? (audioRecapResult?.transcript || 'No transcript text returned.')
                      : (audioRecapResult?.summary || 'No summary returned.')}
                  </div>
                )}

                {audioRecapResult?.ok && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-[#9A93B8]">
                      Stored in Meeting History until deleted
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadAudioRecap}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-full border border-white/15 hover:border-[#625DF5]/50 text-slate-200 hover:text-[#C5C2FF] font-mono text-[10px] uppercase tracking-wider font-bold transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyAudioRecap}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#625DF5] hover:bg-[#514BE0] text-white font-mono text-[10px] uppercase tracking-wider font-bold transition"
                      >
                        {audioRecapCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {audioRecapCopied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* AI Notes Drawer panel overlay */}
      {showAiNotesModal && (
        <div className="fixed inset-0 bg-[#150D29]/85 backdrop-blur-md z-50 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-xl w-full bg-[#1F143B] border border-white/15 p-5 sm:p-6 relative flex flex-col max-h-[85vh] overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.75)] space-y-4">
            <span className="absolute -top-px -left-px w-4 h-4 border-t-2 border-l-2 border-[#625DF5]" />
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-mono text-xs font-bold tracking-[0.18em] text-white uppercase flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#A5A1FF]" />
                  AI Summary Notes
                </h3>
                {aiNotesMeta && (
                  <span
                    className={`px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider font-bold border ${
                      aiNotesMeta.source === 'gemini'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#625DF5]/15 border-[#625DF5]/40 text-[#C5C2FF]'
                    }`}
                  >
                    {aiNotesMeta.source === 'gemini' ? 'PULSE AI' : 'Smart Summary'}
                  </span>
                )}
                {aiNotesMeta?.capturedImage && (
                  <span className="px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider font-bold bg-indigo-500/15 border border-indigo-500/40 text-indigo-300">
                    {aiNotesMeta.captureSource === 'screen' ? 'Screen captured' : 'Canvas captured'}
                  </span>
                )}
              </div>
              <button
                onClick={() => setShowAiNotesModal(false)}
                className="p-1.5 border border-white/10 hover:border-[#625DF5]/50 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={aiNotesInput}
                onChange={(e) => setAiNotesInput(e.target.value)}
                placeholder="Paste text written on screen / notes here for short AI bullet summary (optional)..."
                className="flex-1 px-3 py-2 bg-[#150D29] border border-white/10 focus:border-[#625DF5] text-xs text-slate-200 placeholder-slate-500 focus:outline-none resize-none"
              />
              <button
                type="button"
                onClick={() => generateAINotes(aiNotesInput)}
                disabled={generatingNotes}
                className="px-4 py-2 bg-[#625DF5] hover:bg-[#514BE0] disabled:opacity-50 text-white font-mono text-[10px] uppercase tracking-[0.16em] font-bold transition shrink-0 flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {generatingNotes ? 'Summarizing...' : 'Summarize'}
              </button>
            </div>

            {generatingNotes ? (
              <div className="flex-1 min-h-[160px] flex flex-col items-center justify-center gap-3 bg-[#150D29] border border-white/[0.06] p-6 text-slate-400 font-mono text-[10px] uppercase tracking-[0.2em]">
                <div className="w-7 h-7 border-2 border-t-amber-400 border-white/10 rounded-full animate-spin" />
                <span>Reading screen/canvas, chat &amp; polls...</span>
              </div>
            ) : (
              <pre className="flex-1 min-h-[140px] overflow-y-auto p-4 bg-[#150D29] border border-white/[0.08] text-xs text-slate-200 font-mono leading-relaxed whitespace-pre-wrap select-text">
                {aiNotes}
              </pre>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyAiNotes}
                disabled={!aiNotes || generatingNotes}
                className="px-3.5 py-2 border border-white/15 hover:border-[#625DF5]/50 disabled:opacity-40 text-slate-200 font-mono text-[10px] uppercase tracking-wider font-bold transition flex items-center gap-1.5"
              >
                {aiNotesCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {aiNotesCopied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadAiNotes}
                disabled={!aiNotes || generatingNotes}
                className="px-3.5 py-2 border border-white/15 hover:border-[#625DF5]/50 disabled:opacity-40 text-slate-200 font-mono text-[10px] uppercase tracking-wider font-bold transition flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download .txt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Sharp Command Dock */}
      <footer className="relative px-4 py-3 bg-white/95 dark:bg-[#1F143B]/95 border-t border-[#2B1C50]/12 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 z-20 shrink-0 select-none transition-colors duration-150">
        {/* Left Side: Workspace Tool Rail */}
        <div className="flex items-center rounded-xl overflow-hidden border border-[#2B1C50]/12 dark:border-white/10 divide-x divide-[#2B1C50]/12 dark:divide-white/10">
          <button
            onClick={() => setActivePanel(activePanel === 'participants' ? 'none' : 'participants')}
            className={`px-3 py-2 transition flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider ${
              activePanel === 'participants'
                ? 'bg-[#625DF5] dark:bg-[#625DF5] text-white dark:text-white font-bold'
                : 'text-[#5A5472] dark:text-slate-400 hover:text-[#2B1C50] dark:hover:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
            }`}
            title="Participants List"
          >
            <Users className="w-4 h-4" />
            <span className="hidden xl:inline">{peers.length + 1}</span>
          </button>

          <button
            onClick={() => {
              const next = activePanel === 'polls' ? 'none' : 'polls';
              setActivePanel(next);
              if (next === 'polls') {
                setHasUnreadPoll(false);
                setPollToast(null);
              }
            }}
            className={`relative px-3 py-2 transition ${
              activePanel === 'polls'
                ? 'bg-[#625DF5] dark:bg-[#625DF5] text-white dark:text-white font-bold'
                : 'text-[#5A5472] dark:text-slate-400 hover:text-[#2B1C50] dark:hover:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
            }`}
            title="Polls Panel"
          >
            <BarChart2 className="w-4 h-4" />
            {hasUnreadPoll && activePanel !== 'polls' && (
              <span
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white dark:ring-[#1F143B] animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.95)]"
                aria-label="New poll created"
              />
            )}
          </button>

          <button
            type="button"
            onClick={isAudioRecapping ? stopAudioRecap : startAudioRecap}
            className={`px-3 py-2 transition flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider font-bold ${
              isAudioRecapping
                ? 'bg-rose-600 text-white animate-pulse'
                : 'text-[#5A5472] dark:text-slate-400 hover:text-[#2B1C50] dark:hover:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
            }`}
            title={isAudioRecapping ? 'Stop Voice Recording & Generate AI Summary' : 'Record Voice & Summarize with AI'}
          >
            <Radio className="w-4 h-4" />
            <span className="hidden xl:inline">{isAudioRecapping ? `AI ${formatTimer(audioRecapDuration)}` : 'Voice AI'}</span>
          </button>

          <button
            onClick={() => setActivePanel(activePanel === 'files' ? 'none' : 'files')}
            className={`px-3 py-2 transition ${
              activePanel === 'files'
                ? 'bg-[#625DF5] dark:bg-[#625DF5] text-white dark:text-white font-bold'
                : 'text-[#5A5472] dark:text-slate-400 hover:text-[#2B1C50] dark:hover:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
            }`}
            title="Shared Files"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Audio/Video/Screen/Board Toggles */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => toggleMic()}
            className={`p-3 rounded-xl border transition-all duration-200 ${
              micMuted
                ? 'bg-red-600 border-red-400 text-white shadow-[0_0_20px_rgba(220,38,38,0.4)]'
                : 'bg-[#FAF9FF] hover:bg-[#EFF0FF] border-[#2B1C50]/15 text-[#2B1C50] dark:bg-[#2B1C50] dark:hover:bg-white/[0.06] dark:border-white/15 dark:hover:border-white/30 dark:text-white'
            }`}
            title={micMuted ? 'Unmute Microphone' : 'Mute Microphone'}
          >
            {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            onClick={toggleCamera}
            className={`p-3 rounded-xl border transition-all duration-200 ${
              cameraOff
                ? 'bg-red-600 border-red-400 text-white shadow-[0_0_20px_rgba(220,38,38,0.4)]'
                : 'bg-[#FAF9FF] hover:bg-[#EFF0FF] border-[#2B1C50]/15 text-[#2B1C50] dark:bg-[#2B1C50] dark:hover:bg-white/[0.06] dark:border-white/15 dark:hover:border-white/30 dark:text-white'
            }`}
            title={cameraOff ? 'Enable Camera' : 'Disable Camera'}
          >
            {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
          </button>

          <button
            onClick={toggleScreenSharing}
            className={`p-3 rounded-xl border transition-all duration-200 ${
              screenSharing
                ? 'bg-[#625DF5] border-[#625DF5] text-white dark:bg-[#625DF5] dark:border-[#A5A1FF] dark:text-white shadow-[0_0_22px_rgba(98,93,245,0.28)] dark:shadow-[0_0_22px_rgba(98,93,245,0.35)]'
                : 'bg-[#FAF9FF] hover:bg-[#EFF0FF] border-[#2B1C50]/15 text-[#2B1C50] dark:bg-[#2B1C50] dark:hover:bg-white/[0.06] dark:border-white/15 dark:hover:border-[#625DF5]/50 dark:text-white'
            }`}
            title="Share Screen"
          >
            <Monitor className="w-5 h-5" />
          </button>

          <button
            onClick={() => {
              const nextState = !whiteboardActive;
              setWhiteboardActive(nextState);
              if (nextState) {
                setActivePanel('none');
                setHasUnreadWhiteboard(false);
              }
            }}
            className={`relative p-3 rounded-xl border transition-all duration-200 ${
              whiteboardActive
                ? 'bg-[#625DF5] border-[#625DF5] text-white dark:bg-[#625DF5] dark:border-[#A5A1FF] dark:text-white shadow-[0_0_22px_rgba(98,93,245,0.28)] dark:shadow-[0_0_22px_rgba(98,93,245,0.35)]'
                : 'bg-[#FAF9FF] hover:bg-[#EFF0FF] border-[#2B1C50]/15 text-[#2B1C50] dark:bg-[#2B1C50] dark:hover:bg-white/[0.06] dark:border-white/15 dark:hover:border-[#625DF5]/50 dark:text-white'
            }`}
            title="Interactive Whiteboard"
          >
            <Clipboard className="w-5 h-5" />
            {hasUnreadWhiteboard && !whiteboardActive && (
              <span
                className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#FAF9FF] dark:ring-[#2B1C50] animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.95)]"
                aria-label="Whiteboard updated"
              />
            )}
          </button>
        </div>

        {/* Right: Chat, Raise hand, Reactions & End Call */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActivePanel(activePanel === 'chat' ? 'none' : 'chat')}
            className={`px-3 py-2.5 rounded-xl font-mono text-[10px] uppercase tracking-[0.16em] font-bold border transition flex items-center gap-1.5 ${
              activePanel === 'chat'
                ? 'bg-[#625DF5] text-white border-[#625DF5] dark:bg-[#625DF5] dark:text-white dark:border-[#A5A1FF]'
                : 'bg-transparent border-[#2B1C50]/15 dark:border-white/15 text-[#5A5472] dark:text-slate-300 hover:border-[#625DF5] dark:hover:border-[#625DF5]/50 hover:text-[#2B1C50] dark:hover:text-white'
            }`}
            title="Chat Panel"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Chat
          </button>

          <button
            onClick={handleRaiseHandClick}
            className={`px-2.5 py-2 rounded-xl border transition ${
              isHandRaised
                ? 'bg-[#625DF5]/20 border-[#625DF5] dark:border-[#625DF5] text-[#625DF5] dark:text-[#C5C2FF]'
                : 'bg-transparent border-[#2B1C50]/15 dark:border-white/15 text-[#5A5472] dark:text-slate-400 hover:text-[#2B1C50] dark:hover:text-white hover:border-[#2B1C50]/30 dark:hover:border-white/30'
            }`}
            title="Raise Hand"
          >
            ✋
          </button>

          <div className="relative group p-2.5 rounded-xl border bg-transparent border-[#2B1C50]/15 dark:border-white/15 text-[#5A5472] dark:text-slate-400 hover:text-[#2B1C50] dark:hover:text-white hover:border-[#2B1C50]/30 dark:hover:border-white/30 transition cursor-pointer">
            <SmilePlus className="w-4 h-4" />
            <div className="absolute bottom-12 right-0 rounded-xl bg-white dark:bg-[#1F143B] border border-[#2B1C50]/15 dark:border-white/15 p-1.5 shadow-2xl gap-1 hidden group-hover:flex items-center animate-fade-in z-30">
              {['❤️', '🎉', '👏', '😂', '🔥', '😮'].map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => handleSendEmoji(emoji)}
                  className="p-1.5 hover:scale-125 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] rounded-lg transition text-base"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => {
              if (isCurrentUserHost) {
                setShowEndModal(true);
              } else {
                handleLeaveMeeting();
              }
            }}
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 border border-red-400/60 text-white font-mono text-[10px] uppercase tracking-[0.16em] font-bold transition flex items-center gap-2 shadow-[0_0_20px_rgba(220,38,38,0.28)]"
          >
            <VideoOff className="w-3.5 h-3.5" />
            End Call
          </button>
        </div>
      </footer>

      {/* Invite Modal overlay */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-[#150D29]/85 backdrop-blur-md z-50 flex items-center justify-center p-6 animate-fade-in text-white">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#1F143B] border border-[#2B1C50]/15 dark:border-white/15 p-6 relative flex flex-col shadow-[0_32px_90px_rgba(0,0,0,0.45)] text-[#2B1C50] dark:text-white">
            <button
              onClick={() => setShowInviteModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg border border-[#2B1C50]/15 dark:border-white/10 hover:border-[#625DF5] dark:hover:border-[#625DF5]/50 text-[#5A5472] dark:text-slate-400 hover:text-[#2B1C50] dark:hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="font-mono text-xs font-bold tracking-[0.2em] text-[#625DF5] dark:text-[#A5A1FF] uppercase mb-4 flex items-center gap-2">
              <UserPlus className="w-4 h-4" />
              Invite Participants
            </h3>

            <div className="space-y-4 text-xs">
              <p className="text-[#585c7e] dark:text-slate-400">Share the room code or link below to invite peers into this PULSE session.</p>

              {/* Meeting Code Box */}
              <div className="p-4 rounded-xl bg-[#FAF9FF] dark:bg-[#150D29] border border-[#2B1C50]/12 dark:border-white/10 space-y-1.5">
                <span className="font-mono text-[9px] font-bold text-[#5A5472] dark:text-slate-500 uppercase tracking-[0.2em] block">Meeting ID</span>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-mono font-bold text-[#2B1C50] dark:text-white tracking-wider select-all">{meetingId}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(meetingId);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="p-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[#5A5472] dark:text-slate-400 hover:text-[#625DF5] dark:hover:text-[#C5C2FF] transition"
                    title="Copy Meeting ID"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Direct URL Box */}
              <div className="p-4 rounded-xl bg-[#FAF9FF] dark:bg-[#150D29] border border-[#2B1C50]/12 dark:border-white/10 space-y-1.5">
                <span className="font-mono text-[9px] font-bold text-[#5A5472] dark:text-slate-500 uppercase tracking-[0.2em] block">Direct Join URL</span>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[11px] font-mono text-[#5A5472] dark:text-slate-300 truncate select-all">{window.location.origin + `/meeting/${meetingId}`}</span>
                  <button
                    onClick={handleCopyLink}
                    className="p-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[#5A5472] dark:text-slate-400 hover:text-[#625DF5] dark:hover:text-[#C5C2FF] transition"
                    title="Copy Join URL"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Quick Share Buttons */}
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[9px] font-bold text-[#5A5472] dark:text-slate-500 uppercase tracking-[0.2em] block text-left">Quick Share</span>
                <div className="grid grid-cols-3 gap-px rounded-xl overflow-hidden bg-[#2B1C50]/12 dark:bg-white/10 border border-[#2B1C50]/12 dark:border-white/10 font-mono text-[10px] uppercase tracking-wider font-bold">
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Join my PULSE video call:\n${window.location.origin}/meeting/${meetingId}\nMeeting ID: ${meetingId}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-2 bg-[#FAF9FF] dark:bg-[#1F143B] hover:bg-emerald-500/15 text-center text-emerald-600 dark:text-emerald-400 transition flex items-center justify-center"
                  >
                    WhatsApp
                  </a>

                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(window.location.origin + `/meeting/${meetingId}`)}&text=${encodeURIComponent(`Join my PULSE video call!`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-2 bg-[#FAF9FF] dark:bg-[#1F143B] hover:bg-sky-500/15 text-center text-sky-600 dark:text-sky-400 transition flex items-center justify-center"
                  >
                    Telegram
                  </a>

                  <button
                    onClick={() => {
                      const inviteUrl = window.location.origin + `/meeting/${meetingId}`;
                      if (navigator.share) {
                        navigator.share({
                          title: 'PULSE Conference',
                          text: `Join my PULSE video call:\nDirect Link: ${inviteUrl}\nMeeting ID: ${meetingId}`,
                          url: inviteUrl
                        }).catch(err => console.log('Error sharing:', err));
                      } else {
                        const text = `Join my PULSE video call:\nDirect Link: ${inviteUrl}\nMeeting ID: ${meetingId}`;
                        navigator.clipboard.writeText(text);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }
                    }}
                    className="py-2.5 px-2 bg-[#FAF9FF] dark:bg-[#1F143B] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-center text-[#2B1C50] dark:text-slate-300 transition flex items-center justify-center"
                  >
                    {navigator.share ? 'Share' : (copied ? 'Copied' : 'Copy')}
                  </button>
                </div>
              </div>

              <button
                onClick={() => {
                  const text = `Join my PULSE video call:\nDirect Link: ${window.location.origin}/meeting/${meetingId}\nMeeting ID: ${meetingId}`;
                  navigator.clipboard.writeText(text);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="w-full py-3 rounded-xl bg-[#625DF5] hover:bg-[#514BE0] dark:bg-[#625DF5] dark:hover:bg-[#514BE0] text-white dark:text-white font-mono text-[11px] uppercase tracking-[0.16em] font-bold transition flex items-center justify-center gap-2"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" />
                    Invitation Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy Full Invitation Info
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Host End Meeting Confirmation Modal */}
      {showEndModal && (
        <div className="fixed inset-0 bg-[#150D29]/85 backdrop-blur-md z-50 flex items-center justify-center p-6 animate-fade-in text-white">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#1F143B] border border-red-500/35 p-6 relative flex flex-col shadow-[0_32px_90px_rgba(0,0,0,0.45)] space-y-5 text-[#2B1C50] dark:text-white">
            <button
              onClick={() => setShowEndModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg border border-[#2B1C50]/15 dark:border-white/10 hover:border-red-400/50 text-[#5A5472] dark:text-slate-400 hover:text-[#2B1C50] dark:hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-500/15 text-red-500 dark:text-red-400 border border-red-500/40 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-red-500 dark:text-red-400 font-bold">Host Action</p>
                <h3 className="text-lg font-black tracking-tight text-[#2B1C50] dark:text-white mt-0.5">End call?</h3>
                <p className="text-xs text-[#585c7e] dark:text-slate-400 mt-1">End this session for all participants or step out quietly.</p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1 font-mono text-[11px] uppercase tracking-[0.14em] font-bold">
              <button
                type="button"
                onClick={handleCatchMeUp}
                className="w-full py-3 rounded-xl bg-[#625DF5] hover:bg-[#514BE0] text-white transition flex items-center justify-center gap-2"
              >
                <Zap className="w-4 h-4" />
                Get Voice + Chat Summary First
              </button>

              <button
                onClick={handleEndMeetingForAll}
                className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white transition flex items-center justify-center gap-2"
              >
                <VideoOff className="w-4 h-4" />
                End Meeting for Everyone
              </button>

              <button
                onClick={handleLeaveMeeting}
                className="w-full py-3 rounded-xl bg-[#FAF9FF] hover:bg-[#EFF0FF] dark:bg-transparent dark:hover:bg-white/[0.06] border border-[#2B1C50]/15 dark:border-white/15 text-[#2B1C50] dark:text-slate-200 transition flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Just Leave
              </button>

              <button
                onClick={() => setShowEndModal(false)}
                className="w-full py-2 text-[10px] text-[#5A5472] dark:text-slate-500 hover:text-[#2B1C50] dark:hover:text-white transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingRoom;
