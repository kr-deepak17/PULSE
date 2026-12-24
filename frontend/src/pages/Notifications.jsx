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
    <div className="min-h-screen relative text-[#262544] dark:text-slate-100 flex flex-col selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#11172a] overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop subtle />

      {/* Top Floating Pill Header */}
      <div className="sticky top-0 z-30 px-4 sm:px-6 pt-3 sm:pt-4">
        <header className="frost-pill max-w-4xl mx-auto w-full px-3 sm:px-4 py-2 rounded-full flex items-center justify-between gap-2">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold text-[#262544] dark:text-white hover:bg-white/80 dark:hover:bg-white/10 transition flex-shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </button>

          <span className="text-xs font-bold tracking-wider uppercase text-[#5e6284] dark:text-slate-300">
            Notifications
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 flex-shrink-0 ${
              isDark
                ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40 shadow-[0_0_14px_rgba(251,191,36,0.35)] hover:bg-amber-400/30'
                : 'text-[#4a4c73] hover:bg-white/80'
            }`}
            title={isDark ? 'Switch to Day' : 'Switch to Night'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>
      </div>

      {/* Main Inbox */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-8">
        <div className="frost-card p-6 sm:p-8 rounded-[30px] min-h-[450px] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[#262544]/10 dark:border-white/10">
              <h2 className="text-sm font-bold tracking-wider text-[#232240] dark:text-white uppercase flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#3d3969] dark:text-amber-300" />
                Messages &amp; Invites
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#eceffd] dark:bg-amber-400/15 text-[10px] text-[#3d3969] dark:text-amber-200 font-bold">
                {notifications.filter((n) => !n.isRead).length} Unread
              </span>
            </div>

            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center text-[#6f7293] dark:text-slate-400 text-xs gap-3">
                <div className="w-7 h-7 border-2 border-t-[#3d3969] dark:border-t-amber-400 border-r-transparent border-b-[#3d3969] dark:border-b-amber-400 border-l-transparent rounded-full animate-spin" />
                <p>Loading inbox messages...</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center text-[#6f7293] dark:text-slate-400 text-center space-y-3">
                <div className="p-3.5 bg-[#eceffd] dark:bg-white/10 border border-white dark:border-white/10 rounded-2xl text-[#6f7293] dark:text-slate-400">
                  <BellOff className="w-7 h-7" />
                </div>
                <p className="text-xs font-bold text-[#232240] dark:text-white">Your inbox is completely clear.</p>
                <p className="text-[10px] text-[#6f7293] dark:text-slate-400 max-w-xs">
                  When users invite you to meetings or share files, details appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#262544]/10 dark:divide-white/10 mt-2">
                {notifications.map((notif) => {
                  const dateStr = new Date(notif.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' });
                  const timeStr = new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                  return (
                    <div
                      key={notif._id}
                      className={`py-4 flex items-center justify-between gap-4 px-3 rounded-2xl transition ${
                        notif.isRead
                          ? 'opacity-60'
                          : 'bg-[#eceffd]/70 dark:bg-amber-400/10'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="relative shrink-0">
                          {notif.sender ? (
                            <img
                              src={notif.sender.profileImage}
                              alt={notif.sender.fullName}
                              className="w-10 h-10 rounded-full object-cover border-2 border-white dark:border-white/20"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-[#eceffd] dark:bg-white/10 border border-white dark:border-white/15 flex items-center justify-center">
                              {getIcon(notif.type)}
                            </div>
                          )}
                          <span className="absolute -bottom-1 -right-1 p-1 bg-white dark:bg-[#0d152a] border border-[#dce2f2] dark:border-white/15 rounded-full flex items-center justify-center scale-90">
                            {getIcon(notif.type)}
                          </span>
                        </div>

                        <div className="flex flex-col">
                          <p className="text-xs text-[#232240] dark:text-slate-100 font-medium leading-normal max-w-md">
                            {notif.message}
                          </p>
                          <span className="text-[10px] text-[#6f7293] dark:text-slate-400 font-mono mt-1">
                            {dateStr} &bull; {timeStr}
                          </span>
                        </div>
                      </div>

                      {!notif.isRead && (
                        <button
                          onClick={() => handleMarkAsRead(notif._id)}
                          className="p-2 bg-white dark:bg-white/10 hover:bg-[#3d3969] dark:hover:bg-amber-400 border border-[#dce2f2] dark:border-white/15 text-[#3d3969] dark:text-amber-300 hover:text-white dark:hover:text-[#11172a] rounded-full transition"
                          title="Mark as Read"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="text-[10px] text-[#6f7293] dark:text-slate-400 pt-6 border-t border-[#262544]/10 dark:border-white/10 text-center">
            System notification logs are automatically pruned after 30 days.
          </div>
        </div>
      </main>
    </div>
  );
};

export default Notifications;
