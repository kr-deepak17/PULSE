import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import { ArrowLeft, Bell, BellOff, CheckCircle2, Calendar, FileText, MessageSquare, ShieldAlert, Sun, Moon } from 'lucide-react';

const Notifications = () => {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      const res = await axios.get('/api/notifications');
      if (res.data.success) {
        setNotifications(res.data.notifications);
      }
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const handleMarkAsRead = async (id) => {
    try {
      const res = await axios.put(`/api/notifications/${id}`);
      if (res.data.success) {
        setNotifications((prev) => 
          prev.map((notif) => (notif._id === id ? { ...notif, isRead: true } : notif))
        );
      }
    } catch (err) {
      console.error('Error marking notification read:', err);
    }
  };

  const getIcon = (type) => {
    switch (type) {
      case 'invite':
        return <Calendar className="w-4.5 h-4.5 text-primary-400" />;
      case 'file':
        return <FileText className="w-4.5 h-4.5 text-emerald-400" />;
      case 'message':
        return <MessageSquare className="w-4.5 h-4.5 text-indigo-400" />;
      default:
        return <ShieldAlert className="w-4.5 h-4.5 text-amber-400" />;
    }
  };

  return (
    <div className="min-h-screen relative text-[#2B1C50] dark:text-[#F4F3FF] flex flex-col selection:bg-[#625DF5] selection:text-white overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      {/* Clean Loom Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E4E1F4] dark:border-white/10 bg-white/85 dark:bg-[#150D29]/85 backdrop-blur-xl transition-colors duration-700">
        <div className="max-w-5xl mx-auto w-full px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="pulse-btn-ghost px-3.5 py-2 text-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Workspace</span>
          </button>

          <span className="text-xs font-bold tracking-wider uppercase text-[#5A5472] dark:text-[#B8B2D4]">
            Notifications Inbox
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 rounded-full border border-[#E4E1F4] dark:border-white/15 bg-white dark:bg-[#1F143B] text-[#625DF5] dark:text-[#A5A1FF] hover:border-[#625DF5] transition flex items-center justify-center"
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Loom Inbox Card */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-5 sm:px-8 py-10 space-y-6 animate-fade-slide">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] border border-[#D7D4FB] dark:border-[#625DF5]/35 text-xs font-bold text-[#625DF5] dark:text-[#C5C2FF]">
              <Bell className="w-3.5 h-3.5" />
              Activity Stream
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-none text-[#2B1C50] dark:text-white">
              Notifications
            </h1>
          </div>
          <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#2B1C50] text-white text-xs font-bold tracking-wider">
            {String(notifications.filter((n) => !n.isRead).length).padStart(2, '0')} UNREAD
          </span>
        </div>

        <div className="loom-card p-6 sm:p-8">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-[#5A5472] dark:text-[#B8B2D4] text-xs gap-3">
              <div className="w-6 h-6 border-2 border-t-[#625DF5] border-transparent rounded-full animate-spin" />
              <span>Loading inbox...</span>
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] mx-auto flex items-center justify-center">
                <BellOff className="w-6 h-6 text-[#625DF5] dark:text-[#A5A1FF]" />
              </div>
              <p className="text-sm font-bold text-[#2B1C50] dark:text-white">Your inbox is clear.</p>
              <p className="text-xs text-[#5A5472] dark:text-[#B8B2D4]">
                Meeting invites, file shares, and alerts appear here live.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((notif) => {
                const dateStr = new Date(notif.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' });
                const timeStr = new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                return (
                  <div
                    key={notif._id}
                    className={`relative overflow-hidden py-4 px-5 rounded-2xl flex items-center justify-between gap-4 border transition ${
                      notif.isRead
                        ? 'opacity-65 border-[#E4E1F4] dark:border-white/[0.08] bg-[#FAF9FF] dark:bg-white/[0.02]'
                        : 'border-[#D7D4FB] dark:border-[#625DF5]/35 bg-[#EFF0FF]/70 dark:bg-[#2B1C50]/70'
                    }`}
                  >
                    {!notif.isRead && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-0 bottom-0 w-1 bg-[#625DF5]"
                      />
                    )}
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="relative shrink-0">
                        {notif.sender ? (
                          <img
                            src={notif.sender.profileImage}
                            alt={notif.sender.fullName}
                            className="w-10 h-10 rounded-full object-cover border-2 border-white dark:border-white/15 shadow-sm"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-white dark:bg-[#1F143B] border border-[#E4E1F4] dark:border-white/15 flex items-center justify-center">
                            {getIcon(notif.type)}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs sm:text-sm font-semibold leading-snug max-w-xl text-[#2B1C50] dark:text-white">
                          {notif.message}
                        </p>
                        <span className="text-xs text-[#5A5472] dark:text-[#B8B2D4]">
                          {dateStr} · {timeStr}
                        </span>
                      </div>
                    </div>

                    {!notif.isRead && (
                      <button
                        onClick={() => handleMarkAsRead(notif._id)}
                        className="pulse-btn-primary px-3.5 py-2 text-xs shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Read
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <p className="text-xs text-[#5A5472] dark:text-[#9A93B8]">
          System logs auto-prune after 30 days.
        </p>
      </main>
    </div>
  );
};

export default Notifications;
