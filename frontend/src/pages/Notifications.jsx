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
    <div className="min-h-screen relative text-[#1a1932] dark:text-slate-100 flex flex-col selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#0c1324] overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      {/* Sharp Architectural Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1a1932]/12 dark:border-white/10 bg-[#e7eaf6]/80 dark:bg-[#070c18]/80 backdrop-blur-xl transition-colors duration-700">
        <div className="max-w-5xl mx-auto w-full px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#3d3969] dark:text-amber-300 hover:opacity-80 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Workspace</span>
          </button>

          <span className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#5e6284] dark:text-slate-400">
            Notifications / Inbox
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            className={`w-9 h-9 rounded-lg border transition-all duration-300 flex items-center justify-center ${
              isDark
                ? 'border-amber-400/40 text-amber-300 hover:bg-amber-400/15'
                : 'border-[#1a1932]/15 text-[#3d3969] hover:bg-white/60'
            }`}
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Open Inbox Ledger */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-5 sm:px-8 py-12 space-y-8 animate-fade-slide">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1a1932]/15 dark:border-white/15">
          <div className="space-y-1.5">
            <div className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#4f4b86] dark:text-amber-300 flex items-center gap-2">
              <Bell className="w-3.5 h-3.5" />
              Activity Stream
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] leading-none">
              Notifications
            </h1>
          </div>
          <span className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#3d3969] dark:text-amber-400">
            {String(notifications.filter((n) => !n.isRead).length).padStart(2, '0')} UNREAD
          </span>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-[#5e6284] dark:text-slate-400 font-mono text-[11px] uppercase tracking-widest gap-3">
            <div className="w-6 h-6 border-2 border-t-[#3d3969] dark:border-t-amber-400 border-transparent rounded-full animate-spin" />
            <span>Loading inbox...</span>
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-24 text-center space-y-3 border-b border-[#1a1932]/12 dark:border-white/12">
            <BellOff className="w-7 h-7 mx-auto text-[#6c7094] dark:text-slate-500" />
            <p className="text-sm font-bold">Your inbox is clear.</p>
            <p className="text-xs text-[#5e6284] dark:text-slate-400">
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
                  className={`relative overflow-hidden py-4 px-5 rounded-xl flex items-center justify-between gap-4 border transition ${
                    notif.isRead
                      ? 'opacity-55 border-[#1a1932]/10 dark:border-white/[0.08] bg-transparent'
                      : 'border-[#3d3969]/25 dark:border-amber-400/25 bg-black/[0.025] dark:bg-amber-400/[0.04]'
                  }`}
                >
                  {!notif.isRead && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-0 bottom-0 w-1 bg-[#3d3969] dark:bg-amber-400"
                    />
                  )}
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative shrink-0">
                      {notif.sender ? (
                        <img
                          src={notif.sender.profileImage}
                          alt={notif.sender.fullName}
                          className="w-10 h-10 rounded-xl object-cover border border-[#1a1932]/20 dark:border-white/20"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl border border-[#1a1932]/15 dark:border-white/15 flex items-center justify-center">
                          {getIcon(notif.type)}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <p className="text-xs sm:text-sm font-semibold leading-snug max-w-xl">
                        {notif.message}
                      </p>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#5e6284] dark:text-slate-400">
                        {dateStr} · {timeStr}
                      </span>
                    </div>
                  </div>

                  {!notif.isRead && (
                    <button
                      onClick={() => handleMarkAsRead(notif._id)}
                      className="font-mono text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-lg border border-[#1a1932]/20 dark:border-amber-400/40 text-[#3d3969] dark:text-amber-300 hover:bg-[#3d3969] dark:hover:bg-amber-400 hover:text-white dark:hover:text-[#0c1324] transition flex items-center gap-1.5 shrink-0"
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

        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#5e6284] dark:text-slate-500">
          System logs auto-prune after 30 days
        </p>
      </main>
    </div>
  );
};

export default Notifications;
