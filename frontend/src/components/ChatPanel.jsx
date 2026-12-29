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
    <div className="w-80 h-full bg-white dark:bg-[#1F143B] border-l border-[#E4E1F4] dark:border-white/10 flex flex-col justify-between text-[#2B1C50] dark:text-white transition-colors duration-300">
      {/* Header */}
      <div className="p-4 border-b border-[#E4E1F4] dark:border-white/10">
        <p className="text-[11px] uppercase tracking-wider text-[#625DF5] dark:text-[#A5A1FF] font-bold">Comms</p>
        <h3 className="text-sm font-extrabold tracking-tight text-[#2B1C50] dark:text-white mt-0.5">Meeting Chat</h3>
        <p className="text-xs text-[#5A5472] dark:text-[#B8B2D4] mt-0.5">Synced &amp; encrypted in real time</p>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[#5A5472] dark:text-[#9A93B8] text-xs text-center">
            <p className="font-bold">No messages yet</p>
            <p className="mt-1 opacity-75">Type below to start chatting</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.sender._id === user?._id;
            return (
              <div key={msg._id || index} className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}>
                <img
                  src={msg.sender.profileImage}
                  alt={msg.sender.fullName}
                  className="w-7 h-7 rounded-full object-cover border border-[#E4E1F4] dark:border-white/15 shrink-0"
                />
                <div className={`max-w-[76%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-[10px] font-bold text-[#5A5472] dark:text-[#B8B2D4]">
                      {isMe ? 'You' : msg.sender.fullName}
                    </span>
                    <span className="text-[10px] text-[#8E87AB] dark:text-[#7E769F]">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className={`px-3.5 py-2 rounded-2xl text-xs leading-relaxed ${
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
      <div className="px-3 py-1.5 bg-[#FAF9FF] dark:bg-[#150D29] flex items-center justify-around gap-1 border-t border-[#E4E1F4] dark:border-white/10">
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
      <form onSubmit={handleSend} className="p-3 bg-white dark:bg-[#1F143B] border-t border-[#E4E1F4] dark:border-white/10 flex items-center gap-2">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Message peers..."
          className="loom-input flex-1 px-3.5 py-2 rounded-full text-xs"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          className="p-2.5 rounded-full bg-[#625DF5] hover:bg-[#514BE0] disabled:opacity-40 text-white transition"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};

export default ChatPanel;
