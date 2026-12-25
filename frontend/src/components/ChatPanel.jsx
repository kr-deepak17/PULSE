import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { Send, Smile, Paperclip } from 'lucide-react';

const ChatPanel = ({ meetingId, active }) => {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const { socket } = useSocket();
  const { user } = useAuth();
  const messagesEndRef = useRef(null);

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

  // Listen to new real-time messages
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg) => {
      setMessages((prev) => [...prev, msg]);
    };

    socket.on('message-received', handleNewMessage);

    return () => {
      socket.off('message-received', handleNewMessage);
    };
  }, [socket]);

  // Auto scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, active]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const messagePayload = {
      meetingId,
      message: inputText.trim(),
    };

    try {
      const res = await axios.post('/api/messages', messagePayload);
      if (res.data.success) {
        const savedMsg = res.data.message;
        setMessages((prev) => [...prev, savedMsg]);
        setInputText('');

        // Emit message to room via socket
        if (socket) {
          socket.emit('send-message', savedMsg);
        }
      }
    } catch (err) {
      console.error('Failed to post message:', err);
    }
  };

  const handleEmojiClick = (emoji) => {
    setInputText((prev) => prev + emoji);
  };

  if (!active) return null;

  return (
    <div className="w-80 h-full bg-[#070b16] border-l border-white/[0.08] flex flex-col justify-between text-white transition-all duration-300">
      {/* Header */}
      <div className="p-4 border-b border-white/[0.08]">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-400">01 // Comms</p>
        <h3 className="text-sm font-bold tracking-tight text-white mt-0.5">Meeting Chat</h3>
        <p className="text-[11px] text-slate-500 mt-0.5">Synced &amp; encrypted in real time</p>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 font-mono text-[10px] uppercase tracking-[0.2em] text-center">
            <p>No messages yet</p>
            <p className="mt-1.5 text-slate-600">Type below to start chatting</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.sender._id === user?._id;
            return (
              <div key={msg._id || index} className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}>
                <img
                  src={msg.sender.profileImage}
                  alt={msg.sender.fullName}
                  className="w-7 h-7 object-cover border border-white/15 shrink-0"
                />
                <div className={`max-w-[76%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="font-mono text-[9px] uppercase tracking-wider font-bold text-slate-400">
                      {isMe ? 'You' : msg.sender.fullName}
                    </span>
                    <span className="text-[9px] text-slate-600 font-mono">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className={`px-3 py-2 text-xs leading-relaxed border ${
                    isMe
                      ? 'bg-amber-400/15 border-amber-400/40 text-amber-50'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-200'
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
      <div className="px-3 py-1.5 bg-[#050811] flex items-center justify-around gap-1 border-t border-white/[0.08]">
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

      {/* Input section */}
      <form onSubmit={handleSend} className="p-3 bg-[#070b16] border-t border-white/[0.08] flex items-center gap-2">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Message peers..."
          className="flex-1 px-3 py-2 bg-[#050811] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400 placeholder-slate-600 transition"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          className="p-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 transition"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

export default ChatPanel;
