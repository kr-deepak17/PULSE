import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { Send, Smile, Paperclip } from 'lucide-react';

const ChatPanel = ({ meetingId, active, embedded = false }) => {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [sendError, setSendError] = useState('');
  const { socket } = useSocket();
  const { user } = useAuth();
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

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
    <div className={`${embedded ? 'w-full h-full bg-transparent' : 'w-80 h-full bg-white dark:bg-[#17191E] border-l border-[#E6E7E5] dark:border-white/10'} flex flex-col justify-between text-[#111315] dark:text-[#F4F5F3]`}>
      {/* Header (hidden when embedded inside Bento switcher card) */}
      {!embedded && (
        <div className="p-4 border-b border-[#ECEDEB] dark:border-white/10">
          <p className="text-[11px] uppercase tracking-wider text-[#5F6E68] dark:text-[#9CB0A8] font-bold">Comms</p>
          <h3 className="text-sm font-extrabold tracking-tight mt-0.5">Meeting Chat</h3>
          <p className="text-xs text-[#70747B] dark:text-[#9AA0A8] mt-0.5">Synced &amp; encrypted in real time</p>
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[#7A7E85] dark:text-[#8E949C] text-xs text-center">
            <p className="font-semibold">No messages yet</p>
            <p className="mt-1 opacity-75">Type below to start chatting</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.sender._id === user?._id;
            return (
              <div key={msg._id || index} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 transition-opacity ${
                    msg.pending ? 'opacity-65' : 'opacity-100'
                  } ${
                    isMe
                      ? 'bg-[#DCE5E1] text-[#111315] dark:bg-[#243630] dark:text-[#EAF3EF]'
                      : 'bg-[#F4F4F2] text-[#111315] dark:bg-[#22252C] dark:text-[#F1F2F0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 mb-0.5">
                    <span className="text-[10px] font-semibold text-[#5E6562] dark:text-[#A4ADA9]">
                      {isMe ? 'You' : msg.sender.fullName}
                    </span>
                    <span className="text-[10px] text-[#7F848A] dark:text-[#858B94] tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed break-words">{msg.message}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Emoji Picker helper bar */}
      <div className="px-3 py-1 bg-[#F7F7F5] dark:bg-[#1D2026] flex items-center justify-around gap-1 border-t border-[#ECEEEA] dark:border-white/[0.08]">
        {['👍', '🔥', '👏', '😂', '🎉', '❤️', '🙌'].map((emoji) => (
          <button
            key={emoji}
            onClick={() => handleEmojiClick(emoji)}
            className="hover:scale-125 transition-transform text-xs p-1"
          >
            {emoji}
          </button>
        ))}
      </div>

      {sendError && (
        <div className="px-3 py-1.5 bg-[#F9E4E2] dark:bg-rose-950/60 text-[#A84840] dark:text-rose-300 text-[11px] font-medium border-t border-[#ECC8C4] dark:border-rose-800/40">
          {sendError}
        </div>
      )}

      {/* Input section */}
      <form onSubmit={handleSend} className="p-2.5 bg-white dark:bg-[#17191E] border-t border-[#ECEEEA] dark:border-white/[0.08] flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={inputText}
          onChange={(e) => {
            setInputText(e.target.value);
            if (sendError) setSendError('');
          }}
          placeholder="Message room..."
          className="flex-1 px-3.5 py-2 rounded-full bg-[#F4F4F2] dark:bg-[#22252C] border border-transparent focus:border-[#0B0C0E]/25 dark:focus:border-white/25 text-xs text-[#111315] dark:text-white placeholder-[#7F848A] focus:outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          className="p-2.5 rounded-full bg-[#0B0C0E] hover:bg-[#23252A] dark:bg-[#DCE5E1] dark:hover:bg-white dark:text-[#0B0C0E] disabled:opacity-35 text-white active:scale-95 transition-transform"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};

export default React.memo(ChatPanel);
