import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import InstallPwaBanner from '../components/InstallPwaBanner';
import { 
  Video, Plus, Keyboard, History, Bell, LogOut, Sun, Moon, 
  VideoOff, Calendar, Award, AlertCircle, ArrowUpRight,
  Copy, Check, X, Link2, ExternalLink, Clock
} from 'lucide-react';

const Dashboard = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  
  const [meetings, setMeetings] = useState([]);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [joinId, setJoinId] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [loadingAction, setLoadingAction] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [createdMeeting, setCreatedMeeting] = useState(null);
  const [copied, setCopied] = useState(false);
  const [time, setTime] = useState(new Date());

  // Clock tick effect
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  };
  const formatDate = (date) => {
    return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  };
  const getGreeting = () => {
    const hour = time.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  // Fetch past meeting logs
  useEffect(() => {
    const fetchMeetings = async () => {
      try {
        const res = await axios.get('/api/meetings');
        if (res.data.success) {
          setMeetings(res.data.meetings);
        }
      } catch (err) {
        console.error('Failed to load meeting history:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMeetings();

    const fetchUnreadNotifications = async () => {
      try {
        const res = await axios.get('/api/notifications');
        if (res.data.success && Array.isArray(res.data.notifications)) {
          setHasUnreadNotifications(res.data.notifications.some((n) => !n.isRead));
        }
      } catch {
        // Ignore transient notification fetch errors
      }
    };
    fetchUnreadNotifications();

    // Refresh silently every 10s so auto-ended meetings switch to Ended live
    const pollInterval = setInterval(async () => {
      try {
        const res = await axios.get('/api/meetings');
        if (res.data.success) {
          setMeetings(res.data.meetings);
        }
      } catch {
        // Ignore transient background refresh errors
      }
    }, 10000);

    return () => clearInterval(pollInterval);
  }, []);

  const handleCreateMeeting = async (isInstant = true) => {
    setLoadingAction(true);
    setErrorMessage('');
    try {
      const res = await axios.post('/api/meetings/create');
      if (res.data.success) {
        const meetingId = res.data.meeting.meetingId;
        const inviteUrl = window.location.origin + `/meeting/${meetingId}`;
        
        if (isInstant) {
          navigate(`/meeting/${meetingId}?instant=true`);
        } else {
          setCreatedMeeting({ meetingId, inviteUrl });
          setShowShareModal(true);
          
          // Refresh list
          try {
            const histRes = await axios.get('/api/meetings');
            if (histRes.data.success) {
              setMeetings(histRes.data.meetings);
            }
          } catch (e) {
            console.error(e);
          }
        }
      }
    } catch (err) {
      setErrorMessage('Failed to create meeting room. Try again.');
      console.error(err);
    } finally {
      setLoadingAction(false);
    }
  };

  const handleJoinMeetingSubmit = (e) => {
    e.preventDefault();
    if (!joinId.trim()) return;

    // Sanitize input
    const cleanId = joinId.trim().toLowerCase();
    navigate(`/meeting/${cleanId}`);
  };

  // Metrics computation
  const totalMeetingsCount = meetings.length;
  const hostedMeetingsCount = meetings.filter(m => m.host?._id === user?._id).length;
  const joinedMeetingsCount = totalMeetingsCount - hostedMeetingsCount;

  return (
    <div className="min-h-screen relative text-[#262544] dark:text-slate-100 flex flex-col selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#11172a] overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop subtle />

      {/* Top Floating Pill Header */}
      <div className="sticky top-0 z-30 px-4 sm:px-6 pt-3 sm:pt-4">
        <header className="frost-pill max-w-7xl mx-auto w-full px-3 sm:px-4 py-2 rounded-full flex items-center justify-between gap-2">
          <Link to="/" className="flex items-center gap-2.5 flex-shrink-0 pl-1">
            <div className="w-8 h-8 rounded-full bg-[#3d3969] dark:bg-gradient-to-br dark:from-amber-300 dark:to-amber-500 text-white dark:text-[#11172a] flex items-center justify-center shadow-sm transition-colors duration-500">
              <Video className="w-4 h-4" />
            </div>
            <span className="text-sm font-extrabold tracking-tight text-[#232240] dark:text-white">
              PULSE
            </span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            {/* Notifications bell */}
            <Link
              to="/notifications"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#4a4c73] dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 transition relative flex-shrink-0"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {hasUnreadNotifications && (
                <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.9)]" />
              )}
            </Link>

            {/* Theme toggle */}
            <button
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

            {/* User profile pill */}
            <Link
              to="/profile"
              className="flex items-center gap-2 p-1 pr-2.5 sm:pr-3 bg-white/80 dark:bg-white/10 border border-white/70 dark:border-white/15 rounded-full hover:bg-white dark:hover:bg-white/20 transition flex-shrink-0 shadow-sm"
            >
              <img
                src={user?.profileImage}
                alt="User"
                className="w-7 h-7 rounded-full object-cover border border-white dark:border-white/20 flex-shrink-0"
              />
              <span className="text-xs font-semibold text-[#262544] dark:text-white hidden sm:inline">
                {user?.fullName?.split(' ')[0]}
              </span>
            </Link>

            {/* Logout */}
            <button
              onClick={logout}
              className="w-9 h-9 rounded-full flex items-center justify-center text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition flex-shrink-0"
              title="Log Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>
      </div>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-7 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Side (lg:col-span-2): Welcome Banner, Start Meeting Console, Stats */}
        <div className="lg:col-span-2 space-y-6">
          {/* Welcome Banner & Live Clock */}
          <div className="frost-card p-6 sm:p-7 rounded-[30px] flex flex-col md:flex-row justify-between items-start md:items-center gap-5">
            <div className="space-y-1">
              <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#5b5691] dark:text-amber-300">
                Workspace
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#232240] dark:text-white">
                {getGreeting()}, {user?.fullName || 'User'}!
              </h1>
              <p className="text-xs text-[#646787] dark:text-slate-300">
                Ready to connect? Host or join a secure meeting room in seconds.
              </p>
            </div>

            {/* Live Clock Badge */}
            <div className="flex items-center gap-3 bg-[#f3f5fc] dark:bg-[#070c1a]/75 border border-[#dce2f2] dark:border-white/15 px-4 py-2.5 rounded-2xl shadow-sm shrink-0">
              <Clock className="w-4 h-4 text-[#3d3969] dark:text-amber-300 animate-pulse" />
              <div className="flex flex-col text-left">
                <span className="text-sm font-mono font-bold tracking-tight text-[#232240] dark:text-white">
                  {formatTime(time)}
                </span>
                <span className="text-[10px] font-semibold text-[#6f7293] dark:text-slate-400">
                  {formatDate(time)}
                </span>
              </div>
            </div>
          </div>

          {/* Start Meeting Console */}
          <div className="frost-card p-6 sm:p-8 rounded-[30px] space-y-7">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#232240] dark:text-white">Start Meeting</h2>
              <p className="text-xs text-[#646787] dark:text-slate-400">
                Create a new meeting room or jump straight into an existing session.
              </p>
            </div>

            {errorMessage && (
              <div className="p-3 bg-red-50/90 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-2xl flex items-center gap-2 text-xs text-red-600 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
              {/* Host a Meeting */}
              <div className="flex flex-col justify-between space-y-6 md:pr-8 md:border-r md:border-[#262544]/10 md:dark:border-white/10">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#eceffd] dark:bg-amber-400/15 border border-white dark:border-amber-300/25 text-[#3d3969] dark:text-amber-300 flex items-center justify-center shadow-sm">
                    <Video className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-[#232240] dark:text-white uppercase tracking-wider">Host a Meeting</h3>
                    <p className="text-[11px] text-[#646787] dark:text-slate-400 leading-relaxed">
                      Instantly launch a live room, or create a shareable invite link for later.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCreateMeeting(true)}
                    disabled={loadingAction}
                    className="w-full py-3 bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#11172a] rounded-full font-bold shadow-lg dark:shadow-[0_10px_24px_rgba(251,191,36,0.25)] transition-all duration-200 text-xs flex items-center justify-center gap-1.5 active:scale-[0.99] disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    {loadingAction ? 'Initializing...' : 'Start Instant Meeting'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateMeeting(false)}
                    disabled={loadingAction}
                    className="w-full py-3 bg-[#f3f5fc] hover:bg-[#e5e9f8] dark:bg-white/10 dark:hover:bg-white/15 text-[#262544] dark:text-white rounded-full font-semibold transition text-xs flex items-center justify-center gap-1.5 border border-[#dce2f2] dark:border-white/15 disabled:opacity-60"
                  >
                    <Link2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Create Link for Later
                  </button>
                </div>
              </div>

              {/* Join via Code */}
              <div className="flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#eceffd] dark:bg-indigo-400/15 border border-white dark:border-indigo-300/25 text-[#3d3969] dark:text-indigo-300 flex items-center justify-center shadow-sm">
                    <Keyboard className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-[#232240] dark:text-white uppercase tracking-wider">Join via Code</h3>
                    <p className="text-[11px] text-[#646787] dark:text-slate-400 leading-relaxed">
                      Enter a meeting code provided by your host to join the room instantly.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleJoinMeetingSubmit} className="space-y-2.5 pt-1">
                  <div className="relative">
                    <Keyboard className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8286a6] dark:text-slate-400" />
                    <input
                      type="text"
                      required
                      value={joinId}
                      onChange={(e) => setJoinId(e.target.value)}
                      placeholder="Enter ID (abc-defg-hij)"
                      className="w-full pl-11 pr-4 py-3 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 text-xs text-[#262544] dark:text-white rounded-full focus:outline-none focus:ring-2 focus:ring-[#3d3969]/25 dark:focus:ring-amber-400/30 focus:border-[#3d3969] dark:focus:border-amber-400/60 transition placeholder-[#8286a6] dark:placeholder-slate-400 font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 bg-[#3d3969]/95 hover:bg-[#2c2854] dark:bg-white/15 dark:hover:bg-amber-400 text-white dark:hover:text-[#11172a] border border-transparent dark:border-white/20 rounded-full font-bold shadow-md transition-all duration-200 text-xs flex items-center justify-center gap-1.5 active:scale-[0.99]"
                  >
                    Join Room
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-3 gap-4">
            {[
              { count: totalMeetingsCount, label: 'Meetings', color: 'text-[#3d3969] dark:text-amber-300', icon: <History className="w-4 h-4" /> },
              { count: hostedMeetingsCount, label: 'Hosted', color: 'text-emerald-600 dark:text-emerald-400', icon: <Award className="w-4 h-4" /> },
              { count: joinedMeetingsCount, label: 'Joined', color: 'text-indigo-600 dark:text-indigo-300', icon: <Calendar className="w-4 h-4" /> },
            ].map((m, idx) => (
              <div
                key={idx}
                className="frost-card p-5 rounded-[26px] flex flex-col items-center justify-center text-center hover:-translate-y-0.5 transition duration-300"
              >
                <div className={`w-10 h-10 rounded-2xl bg-[#eceffd] dark:bg-white/10 border border-white dark:border-white/10 flex items-center justify-center mb-2.5 ${m.color} shadow-sm`}>
                  {m.icon}
                </div>
                <span className="text-xl font-extrabold tracking-tight text-[#232240] dark:text-white">{m.count}</span>
                <span className="text-[10px] font-bold text-[#6f7293] dark:text-slate-400 uppercase tracking-wider mt-0.5">{m.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Side (lg:col-span-1): Meeting History */}
        <div className="lg:col-span-1">
          <div className="frost-card p-5 sm:p-6 rounded-[30px] min-h-[500px] flex flex-col">
            <div className="flex items-center justify-between pb-3.5 border-b border-[#262544]/10 dark:border-white/10">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold tracking-wider text-[#232240] dark:text-white uppercase">Meeting History</h3>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
              </div>
              <span className="text-[9px] text-[#6f7293] dark:text-slate-400 italic font-medium">Syncing live</span>
            </div>

            {loading ? (
              <div className="py-24 flex flex-col items-center justify-center text-[#6f7293] dark:text-slate-400 text-xs gap-3">
                <div className="w-7 h-7 border-2 border-t-[#3d3969] dark:border-t-amber-400 border-r-transparent border-b-[#3d3969] dark:border-b-amber-400 border-l-transparent rounded-full animate-spin" />
                <p className="font-medium animate-pulse">Syncing logs...</p>
              </div>
            ) : meetings.length === 0 ? (
              <div className="py-24 flex flex-col items-center justify-center text-[#6f7293] dark:text-slate-400 text-center space-y-4 px-2">
                <div className="p-3.5 bg-[#eceffd] dark:bg-white/10 border border-white dark:border-white/10 rounded-2xl text-[#6f7293] dark:text-slate-400">
                  <VideoOff className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#232240] dark:text-white">No meetings recorded</p>
                  <p className="text-[10px] text-[#6f7293] dark:text-slate-400 max-w-[200px] mx-auto leading-relaxed">
                    Start or join a video call to record your activity log.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#262544]/10 dark:divide-white/10 mt-2 max-h-[460px] overflow-y-auto pr-1">
                {meetings.map((m) => {
                  const isHost = m.host?._id === user?._id;
                  const dateStr = new Date(m.startTime).toLocaleDateString([], { month: 'short', day: 'numeric' });
                  const timeStr = new Date(m.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  const nowMs = time.getTime();
                  const REJOIN_GRACE_MS = 30 * 1000;
                  const endTimeMs = m.endTime ? new Date(m.endTime).getTime() : null;
                  const rejoinSecondsLeft = endTimeMs
                    ? Math.max(0, Math.ceil((endTimeMs + REJOIN_GRACE_MS - nowMs) / 1000))
                    : 0;
                  const isExpired24h = nowMs - new Date(m.startTime || m.createdAt).getTime() > 24 * 60 * 60 * 1000;
                  const isRejoinWindow = Boolean(endTimeMs && rejoinSecondsLeft > 0 && !isExpired24h);
                  const isEnded = isExpired24h || Boolean(endTimeMs && rejoinSecondsLeft === 0);

                  return (
                    <div
                      key={m._id}
                      className="py-3 flex items-center justify-between hover:bg-white/60 dark:hover:bg-white/5 px-2 rounded-2xl transition duration-200"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                            isEnded
                              ? 'bg-slate-200/70 dark:bg-white/5 text-slate-400 dark:text-slate-500'
                              : isHost
                              ? 'bg-emerald-100/90 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[#eceffd] dark:bg-amber-400/20 text-[#3d3969] dark:text-amber-300'
                          }`}
                        >
                          <Video className="w-3.5 h-3.5" />
                        </div>

                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-mono font-bold text-[#232240] dark:text-white truncate">
                              {m.meetingId}
                            </span>
                            {isEnded ? (
                              <span className="px-1.5 py-0.5 text-[8px] font-bold bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-full">
                                Ended
                              </span>
                            ) : isRejoinWindow ? (
                              <span className="px-1.5 py-0.5 text-[8px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-400/40 rounded-full font-mono">
                                Closing {rejoinSecondsLeft}s
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 text-[8px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-400/30 rounded-full">
                                Active
                              </span>
                            )}
                          </div>
                          <span className="text-[9px] text-[#6f7293] dark:text-slate-400 truncate">
                            {isHost ? 'Hosted by you' : `By ${m.host?.fullName || 'Guest'}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0 text-right">
                        <div className="flex flex-col">
                          <span className="text-[10px] text-[#262544] dark:text-slate-200 font-bold">{dateStr}</span>
                          <span className="text-[8px] text-[#6f7293] dark:text-slate-400 font-mono">{timeStr}</span>
                        </div>
                        {isEnded ? (
                          <button
                            disabled
                            title="This meeting has ended"
                            className="w-7 h-7 rounded-full bg-slate-200/60 dark:bg-white/5 text-slate-400 dark:text-slate-600 flex items-center justify-center cursor-not-allowed"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => navigate(`/meeting/${m.meetingId}`)}
                            title="Rejoin meeting"
                            className="w-7 h-7 rounded-full bg-white dark:bg-amber-400/20 hover:bg-[#3d3969] dark:hover:bg-amber-400 text-[#262544] dark:text-amber-300 hover:text-white dark:hover:text-[#11172a] border border-[#dce2f2] dark:border-amber-300/30 flex items-center justify-center transition shadow-sm"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Share Modal */}
      {showShareModal && createdMeeting && (
        <div className="fixed inset-0 bg-[#080d1a]/65 backdrop-blur-md z-50 flex items-center justify-center p-6 animate-fade-in">
          <div className="max-w-md w-full frost-card rounded-[32px] p-6 sm:p-7 relative flex flex-col">
            <button
              type="button"
              onClick={() => setShowShareModal(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-[#f3f5fc] dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-[#dce2f2] dark:border-white/15 flex items-center justify-center text-[#4a4c73] dark:text-slate-200 transition"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-sm font-bold tracking-wider text-[#232240] dark:text-white uppercase mb-4 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#3d3969] dark:text-amber-300" />
              Meeting Created
            </h3>

            <div className="space-y-4 text-xs">
              <p className="text-[#646787] dark:text-slate-300">
                Here's your meeting link. Copy and share it with anyone you want to invite.
              </p>

              <div className="p-4 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 rounded-2xl space-y-1.5">
                <span className="text-[10px] font-bold text-[#6f7293] dark:text-slate-400 uppercase tracking-wider block">
                  Meeting Link
                </span>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-[#232240] dark:text-slate-200 truncate select-all">
                    {createdMeeting.inviteUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdMeeting.inviteUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="p-1.5 hover:bg-white dark:hover:bg-white/10 rounded-lg text-[#4a4c73] dark:text-slate-200 transition shrink-0"
                    title="Copy Meeting Link"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[10px] font-bold text-[#6f7293] dark:text-slate-400 uppercase tracking-wider block">
                  Quick Share
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Join my PULSE video call:\n${createdMeeting.inviteUrl}\nMeeting ID: ${createdMeeting.meetingId}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-400/30 rounded-full text-center font-semibold text-emerald-700 dark:text-emerald-300 transition flex items-center justify-center"
                  >
                    WhatsApp
                  </a>
                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(createdMeeting.inviteUrl)}&text=${encodeURIComponent('Join my PULSE video call!')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 border border-sky-200 dark:border-sky-400/30 rounded-full text-center font-semibold text-sky-700 dark:text-sky-300 transition flex items-center justify-center"
                  >
                    Telegram
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.share) {
                        navigator.share({
                          title: 'PULSE Conference',
                          text: `Join my PULSE video call:\nDirect Link: ${createdMeeting.inviteUrl}\nMeeting ID: ${createdMeeting.meetingId}`,
                          url: createdMeeting.inviteUrl,
                        }).catch((err) => console.log('Error sharing:', err));
                      } else {
                        const text = `Join my PULSE video call:\nDirect Link: ${createdMeeting.inviteUrl}\nMeeting ID: ${createdMeeting.meetingId}`;
                        navigator.clipboard.writeText(text);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }
                    }}
                    className="py-2.5 px-3 bg-[#f3f5fc] dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-[#dce2f2] dark:border-white/15 rounded-full text-center font-semibold text-[#262544] dark:text-slate-200 transition flex items-center justify-center"
                  >
                    {navigator.share ? 'Share' : copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowShareModal(false)}
                  className="flex-1 py-3 bg-[#f3f5fc] dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 text-[#262544] dark:text-slate-200 rounded-full font-semibold transition border border-[#dce2f2] dark:border-white/15"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowShareModal(false);
                    navigate(`/meeting/${createdMeeting.meetingId}`);
                  }}
                  className="flex-1 py-3 bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#11172a] rounded-full font-semibold transition flex items-center justify-center gap-1.5 shadow-lg"
                >
                  Join Meeting
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <InstallPwaBanner />
    </div>
  );
};

export default Dashboard;
