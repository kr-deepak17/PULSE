import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { Send, Smile, Paperclip } from 'lucide-react';

const DEFAULT_CHAT_WIDTH = 320;
const MIN_CHAT_WIDTH = 260;
const CHAT_WIDTH_STORAGE_KEY = 'pulse_chat_width';

const getMaxChatWidth = () => {
  if (typeof window === 'undefined') return 640;
  return Math.max(DEFAULT_CHAT_WIDTH, Math.min(680, Math.floor(window.innerWidth * 0.6)));
};

const clampChatWidth = (w) => {
  const num = Number(w);
  if (!Number.isFinite(num)) return DEFAULT_CHAT_WIDTH;
  return Math.round(Math.min(getMaxChatWidth(), Math.max(MIN_CHAT_WIDTH, num)));
};

const ChatPanel = ({ meetingId, active }) => {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [sendError, setSendError] = useState('');
  const [panelWidth, setPanelWidth] = useState(() => {
    try {
      const saved = window.localStorage.getItem(CHAT_WIDTH_STORAGE_KEY);
      return saved ? clampChatWidth(saved) : DEFAULT_CHAT_WIDTH;
    } catch {
      return DEFAULT_CHAT_WIDTH;
    }
  });
  const [isResizing, setIsResizing] = useState(false);
  const { socket } = useSocket();
  const { user } = useAuth();
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const dragStateRef = useRef(null);

  // Clamp width if viewport shrinks
  useEffect(() => {
    const handleWindowResize = () => {
      setPanelWidth((prev) => clampChatWidth(prev));
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  // Drag-to-resize listeners on the left edge
  useEffect(() => {
    if (!isResizing) return;

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (e) => {
      if (!dragStateRef.current) return;
      const deltaX = dragStateRef.current.startX - e.clientX;
      const nextWidth = clampChatWidth(dragStateRef.current.startWidth + deltaX);
      setPanelWidth(nextWidth);
    };

    const stopResizing = () => {
      dragStateRef.current = null;
      setIsResizing(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopResizing);
    window.addEventListener('pointercancel', stopResizing);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopResizing);
      window.removeEventListener('pointercancel', stopResizing);
    };
  }, [isResizing]);

  // Persist preferred width after drag ends
  useEffect(() => {
    if (isResizing) return;
    try {
      window.localStorage.setItem(CHAT_WIDTH_STORAGE_KEY, String(panelWidth));
    } catch {
      // Ignore storage errors (private mode / quota)
    }
  }, [panelWidth, isResizing]);

  const handleResizeStart = (e) => {
    e.preventDefault();
    dragStateRef.current = { startX: e.clientX, startWidth: panelWidth };
    setIsResizing(true);
  };

  const handleResizeReset = () => {
    setPanelWidth(clampChatWidth(DEFAULT_CHAT_WIDTH));
  };

  // Fetch past messages
  useEffect(() => {
    if (!meetingId) return;

    const fetchMessages = async () => {
      try {
        const res = await axios.get(`/api/messages/${meetingId}`);
        if (res.data.success) {
          setMessages(res.data.messages);
        }
      } catch (err) {
        console.error('Error fetching chat history:', err);
      }
    };

    fetchMessages();
  }, [meetingId]);

  // Listen to new real-time messages (duplicate-safe)
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg) => {
      if (!msg) return;
      setMessages((prev) => {
        if (msg._id && prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, msg];
      });
    };

    socket.on('message-received', handleNewMessage);

    return () => {
      socket.off('message-received', handleNewMessage);
    };
  }, [socket]);

  // Instant snap to bottom on new message (no queued smooth-scroll lag)
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages.length, active]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg = {
      _id: tempId,
      meetingId,
      message: text,
      sender: {
        _id: user?._id,
        fullName: user?.fullName || 'You',
        profileImage: user?.profileImage,
      },
      timestamp: new Date().toISOString(),
      pending: true,
    };

    // Instant 0ms optimistic render & clear input immediately
    setSendError('');
    setMessages((prev) => [...prev, optimisticMsg]);
    setInputText('');
    inputRef.current?.focus();

    try {
      const res = await axios.post('/api/messages', { meetingId, message: text });
      if (res.data?.success && res.data.message) {
        const savedMsg = res.data.message;
        setMessages((prev) =>
          prev.map((m) => (m._id === tempId ? savedMsg : m))
        );

        // Emit message to other peers in room via socket
        if (socket) {
          socket.emit('send-message', savedMsg);
        }
      } else {
        throw new Error('Send failed');
      }
    } catch (err) {
      console.error('Failed to post message:', err);
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      setInputText((prev) => prev || text);
      setSendError('Could not send message. Please try again.');
    }
  };

  const handleEmojiClick = (emoji) => {
    setInputText((prev) => prev + emoji);
  };

  if (!active) return null;

  return (
    <div
      style={{ width: `${panelWidth}px` }}
      className={`relative max-w-full min-w-0 h-full bg-white dark:bg-[#1F143B] border-l border-[#E4E1F4] dark:border-white/10 flex flex-col justify-between text-[#2B1C50] dark:text-white ${
        isResizing ? 'transition-none select-none' : 'transition-colors duration-300'
      }`}
    >
      {/* Left-edge drag handle to resize chat panel */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize chat panel"
        title="Drag to resize chat (double-click to reset)"
        onPointerDown={handleResizeStart}
        onDoubleClick={handleResizeReset}
        className="group absolute left-0 top-0 bottom-0 w-3 -translate-x-1/2 z-30 cursor-ew-resize touch-none flex items-center justify-center"
      >
        <div
          className={`w-1 h-14 rounded-full transition-all duration-150 ${
            isResizing
              ? 'bg-[#625DF5] opacity-100 scale-y-110 shadow-[0_0_10px_rgba(98,93,245,0.65)]'
              : 'bg-[#625DF5]/65 opacity-0 group-hover:opacity-100'
          }`}
        />
      </div>

      {/* Header */}
      <div className="shrink-0 p-4 border-b border-[#E4E1F4] dark:border-white/10">
        <p className="text-[11px] uppercase tracking-wider text-[#625DF5] dark:text-[#A5A1FF] font-bold">Comms</p>
        <h3 className="text-sm font-extrabold tracking-tight text-[#2B1C50] dark:text-white mt-0.5">Meeting Chat</h3>
        <p className="text-xs text-[#5A5472] dark:text-[#B8B2D4] mt-0.5">Synced &amp; encrypted in real time</p>
      </div>

      {/* Messages area */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[#5A5472] dark:text-[#9A93B8] text-xs text-center">
            <p className="font-bold">No messages yet</p>
            <p className="mt-1 opacity-75">Type below to start chatting</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.sender._id === user?._id;
            return (
              <div key={msg._id || index} className={`flex items-start gap-2.5 min-w-0 ${isMe ? 'flex-row-reverse' : ''}`}>
                <img
                  src={msg.sender.profileImage}
                  alt={msg.sender.fullName}
                  className="w-7 h-7 rounded-full object-cover border border-[#E4E1F4] dark:border-white/15 shrink-0"
                />
                <div className={`min-w-0 max-w-[78%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                  <div className="flex items-center gap-1.5 mb-1 max-w-full">
                    <span className="text-[10px] font-bold text-[#5A5472] dark:text-[#B8B2D4] truncate">
                      {isMe ? 'You' : msg.sender.fullName}
                    </span>
                    <span className="text-[10px] text-[#8E87AB] dark:text-[#7E769F] shrink-0">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className={`max-w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere] px-3.5 py-2 rounded-2xl text-xs leading-relaxed transition-opacity ${
                    msg.pending ? 'opacity-70' : 'opacity-100'
                  } ${
                    isMe
                      ? 'bg-[#625DF5] text-white'
                      : 'bg-[#EFF0FF] text-[#2B1C50] dark:bg-[#2B1C50] dark:text-white'
                  }`}>
                    {msg.message}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Emoji Picker helper bar */}
      <div className="shrink-0 px-3 py-1.5 bg-[#FAF9FF] dark:bg-[#150D29] flex items-center justify-around gap-1 border-t border-[#E4E1F4] dark:border-white/10">
        {['👍', '🔥', '👏', '😂', '🎉', '❤️', '🙌'].map((emoji) => (
          <button
            key={emoji}
            onClick={() => handleEmojiClick(emoji)}
            className="hover:scale-125 transition text-xs p-1"
          >
            {emoji}
          </button>
        ))}
      </div>

      {sendError && (
        <div className="shrink-0 px-3 py-1.5 bg-[#FBE8E4] dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[11px] font-medium border-t border-[#F5D0C8] dark:border-rose-800/40">
          {sendError}
        </div>
      )}

      {/* Input section */}
      <form onSubmit={handleSend} className="shrink-0 min-w-0 p-3 bg-white dark:bg-[#1F143B] border-t border-[#E4E1F4] dark:border-white/10 flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={inputText}
          onChange={(e) => {
            setInputText(e.target.value);
            if (sendError) setSendError('');
          }}
          placeholder="Message peers..."
          className="loom-input min-w-0 flex-1 px-3.5 py-2 rounded-full text-xs"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          className="shrink-0 p-2.5 rounded-full bg-[#625DF5] hover:bg-[#514BE0] active:scale-95 disabled:opacity-40 text-white transition-transform"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};

export default React.memo(ChatPanel);
