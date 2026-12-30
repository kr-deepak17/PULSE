import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import FrostBackdrop from '../components/FrostBackdrop';
import InstallPwaBanner from '../components/InstallPwaBanner';
import MeetingRecapModal from '../components/MeetingRecapModal';
import { 
  Video, Plus, Keyboard, History, Bell, LogOut, Sun, Moon, 
  VideoOff, Calendar, Award, AlertCircle, ArrowUpRight,
  Copy, Check, X, Link2, ExternalLink, Clock, FileText
} from 'lucide-react';

const Dashboard = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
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
  const [recapMeetingId, setRecapMeetingId] = useState(null);
  const [time, setTime] = useState(new Date());

  // Automatically open saved Summary modal right after leaving/ending a call (strict meeting ID validation)
  useEffect(() => {
    const autoRecap = searchParams.get('openRecap');
    if (autoRecap && /^[a-z0-9-]{3,64}$/i.test(autoRecap)) {
      setRecapMeetingId(autoRecap);
    }
  }, [searchParams]);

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

    // Refresh silently every 30s ONLY while tab is visible (saves Render/Atlas resources)
    const refreshMeetings = async () => {
      if (document.hidden) return;
      try {
        const res = await axios.get('/api/meetings');
        if (res.data.success) {
          setMeetings(res.data.meetings);
        }
      } catch {
        // Ignore transient background refresh errors
      }
    };

    const pollInterval = setInterval(refreshMeetings, 30000);
    const handleVisibilityChange = () => {
      if (!document.hidden) refreshMeetings();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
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
    <div className="min-h-screen relative text-[#2B1C50] dark:text-[#F4F3FF] flex flex-col selection:bg-[#625DF5] selection:text-white overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      {/* Clean Loom Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E4E1F4] dark:border-white/10 bg-white/85 dark:bg-[#150D29]/85 backdrop-blur-xl transition-colors duration-700">
        <div className="max-w-7xl mx-auto w-full px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 flex-shrink-0 group">
            <span className="w-8 h-8 rounded-full bg-[#625DF5] text-white flex items-center justify-center shadow-[0_0_0_3px_rgba(98,93,245,0.18)] transition-transform group-hover:scale-105">
              <Video className="w-4 h-4" />
            </span>
            <span className="text-[15px] font-extrabold tracking-tight">PULSE</span>
            <span className="hidden sm:inline text-xs font-semibold text-[#5A5472] dark:text-[#B8B2D4] pl-3 border-l border-[#E4E1F4] dark:border-white/15">
              Workspace
            </span>
          </Link>

          <div className="flex items-center gap-2 flex-shrink-0">
            <Link
              to="/notifications"
              className="relative h-9 px-3.5 rounded-full border border-[#E4E1F4] dark:border-white/12 bg-white dark:bg-[#1F143B] hover:border-[#625DF5] text-xs font-semibold text-[#2B1C50] dark:text-white transition flex items-center gap-1.5"
              title="Notifications"
            >
              <Bell className="w-4 h-4 text-[#625DF5] dark:text-[#A5A1FF]" />
              <span className="hidden md:inline">Inbox</span>
              {hasUnreadNotifications && (
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-full border border-[#E4E1F4] dark:border-white/12 bg-white dark:bg-[#1F143B] hover:border-[#625DF5] text-[#625DF5] dark:text-[#A5A1FF] transition flex items-center justify-center"
              title={isDark ? 'Switch to Day' : 'Switch to Night'}
              aria-label={isDark ? 'Switch to Day' : 'Switch to Night'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/profile"
              className="h-9 pl-1.5 pr-3.5 rounded-full border border-[#E4E1F4] dark:border-white/12 bg-white dark:bg-[#1F143B] hover:border-[#625DF5] text-xs font-semibold text-[#2B1C50] dark:text-white transition flex items-center gap-2"
            >
              <img
                src={user?.profileImage}
                alt="User"
                className="w-6 h-6 rounded-full object-cover"
              />
              <span className="hidden sm:inline">
                {user?.fullName?.split(' ')[0]}
              </span>
            </Link>

            <button
              type="button"
              onClick={logout}
              className="h-9 px-3.5 rounded-full border border-[#F5D0C8] dark:border-rose-500/25 bg-[#FBE8E4]/70 dark:bg-rose-500/10 hover:bg-[#FBE8E4] dark:hover:bg-rose-500/20 text-xs font-semibold text-rose-600 dark:text-rose-300 transition flex items-center gap-1.5"
              title="Log Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Exit</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Loom Workspace Layout */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-5 sm:px-8 py-10 flex flex-col gap-8 animate-fade-slide">
        {/* Hero Greeting + Subtle Clock Pill */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] border border-[#D7D4FB] dark:border-[#625DF5]/35 text-xs font-semibold text-[#625DF5] dark:text-[#C5C2FF]">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Live Workspace
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.05] text-[#2B1C50] dark:text-white">
              {getGreeting()},{' '}
              <span className="text-[#625DF5] dark:text-[#9F9BFF]">
                {user?.fullName?.split(' ')[0] || 'User'}.
              </span>
            </h1>
            <p className="text-sm text-[#5A5472] dark:text-[#B8B2D4]">
              Start a private meeting room or jump straight in with a meeting code.
            </p>
          </div>

          <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#1F143B] border border-[#E4E1F4] dark:border-white/10 shadow-sm shrink-0">
            <Clock className="w-4 h-4 text-[#625DF5] dark:text-[#A5A1FF]" />
            <div>
              <div className="text-sm font-bold tabular-nums leading-tight text-[#2B1C50] dark:text-white">
                {formatTime(time)}
              </div>
              <div className="text-xs text-[#5A5472] dark:text-[#B8B2D4]">
                {formatDate(time)}
              </div>
            </div>
          </div>
        </section>

        {/* Action Cards + Live Activity Ledger */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left 7 cols: Host & Join Loom Cards */}
          <div className="lg:col-span-7 space-y-6">
            {errorMessage && (
              <div className="p-3.5 rounded-2xl border border-[#F5D0C8] dark:border-rose-500/40 bg-[#FBE8E4] dark:bg-rose-500/15 flex items-center gap-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Host a Meeting */}
              <div className="loom-card p-7 flex flex-col justify-between gap-7">
                <div className="space-y-3">
                  <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] text-xs font-bold text-[#625DF5] dark:text-[#C5C2FF]">
                    01 · Instant Room
                  </div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
                    Host Instant Call
                  </h2>
                  <p className="text-sm text-[#5A5472] dark:text-[#B8B2D4] leading-relaxed">
                    Start a live meeting room with canvas, polls, Voice AI, and direct file share — no 60-min limit.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => handleCreateMeeting(true)}
                    disabled={loadingAction}
                    className="pulse-btn-primary w-full h-11 text-sm"
                  >
                    <Plus className="w-4 h-4" />
                    {loadingAction ? 'Initializing...' : 'Start Meeting Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateMeeting(false)}
                    disabled={loadingAction}
                    className="pulse-btn-ghost w-full h-11 text-xs border border-[#D7D4FB] dark:border-white/10"
                  >
                    <Link2 className="w-4 h-4" />
                    Create Link for Later
                  </button>
                </div>
              </div>

              {/* Join via Code */}
              <div className="rounded-[28px] p-7 bg-[#EFF0FF] dark:bg-[#2B1C50] border border-[#D7D4FB] dark:border-[#625DF5]/25 shadow-[0_20px_54px_rgba(43,28,80,0.08)] flex flex-col justify-between gap-7">
                <div className="space-y-3">
                  <div className="inline-flex items-center px-3 py-1 rounded-full bg-white dark:bg-[#1F143B] text-xs font-bold text-[#625DF5] dark:text-[#C5C2FF]">
                    02 · Enter Code
                  </div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
                    Join Meeting Room
                  </h2>
                  <p className="text-sm text-[#5A5472] dark:text-[#C5BFE2] leading-relaxed">
                    Paste your meeting code or link to enter the waiting room or active call.
                  </p>
                </div>

                <form onSubmit={handleJoinMeetingSubmit} className="space-y-2.5">
                  <div className="relative">
                    <Keyboard className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#625DF5] dark:text-[#A5A1FF]" />
                    <input
                      type="text"
                      required
                      value={joinId}
                      onChange={(e) => setJoinId(e.target.value)}
                      placeholder="abc-defg-hij"
                      aria-label="Meeting code"
                      className="loom-input h-11 pl-11 pr-4 rounded-full text-sm font-medium"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full h-11 rounded-full bg-[#2B1C50] hover:bg-[#1F143B] dark:bg-[#625DF5] dark:hover:bg-[#514BE0] text-white text-sm font-semibold transition flex items-center justify-center gap-2 shadow-sm"
                  >
                    Enter Meeting Room
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>

            {/* Deep Plum Loom Metric Strip */}
            <section className="rounded-[28px] bg-[#2B1C50] text-white px-7 py-6 grid grid-cols-3 divide-x divide-white/15 shadow-[0_24px_60px_rgba(43,28,80,0.2)]">
              {[
                { count: totalMeetingsCount, label: 'Total Calls', accent: 'text-white' },
                { count: hostedMeetingsCount, label: 'Hosted', accent: 'text-[#A5A1FF]' },
                { count: joinedMeetingsCount, label: 'Joined', accent: 'text-[#6EE7B7]' },
              ].map((m) => (
                <div key={m.label} className="px-4 first:pl-0 last:pr-0 space-y-0.5 text-center sm:text-left">
                  <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${m.accent}`}>
                    {String(m.count).padStart(2, '0')}
                  </div>
                  <div className="text-xs font-semibold text-white/70">
                    {m.label}
                  </div>
                </div>
              ))}
            </section>
          </div>

          {/* Right 5 cols: Crisp White Activity Ledger Card */}
          <div className="lg:col-span-5 loom-card p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E1F4] dark:border-white/10">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#625DF5] dark:text-[#A5A1FF]" />
                <span className="text-sm font-bold text-[#2B1C50] dark:text-white">
                  Activity Ledger
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <span className="text-xs font-semibold text-[#5A5472] dark:text-[#B8B2D4]">
                Live Sync
              </span>
            </div>

            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center text-[#5A5472] dark:text-[#B8B2D4] text-xs gap-3">
                <div className="w-6 h-6 border-2 border-t-[#625DF5] border-transparent rounded-full animate-spin" />
                <span>Syncing logs...</span>
              </div>
            ) : meetings.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <VideoOff className="w-6 h-6 mx-auto text-[#8E87AB]" />
                <p className="text-sm font-bold text-[#2B1C50] dark:text-white">No meetings recorded yet</p>
                <p className="text-xs text-[#5A5472] dark:text-[#B8B2D4]">
                  Start or join a session to populate your ledger.
                </p>
              </div>
            ) : (
              <div className="max-h-[430px] overflow-y-auto space-y-1.5 pr-1">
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
                      className="py-3 px-3.5 rounded-2xl bg-[#FAF9FF] dark:bg-white/[0.03] border border-[#E4E1F4]/70 dark:border-white/[0.06] flex items-center justify-between gap-3 hover:border-[#625DF5]/40 transition"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-bold text-[#2B1C50] dark:text-white truncate tabular-nums">
                          {m.meetingId}
                        </div>
                        <div className="text-xs text-[#5A5472] dark:text-[#B8B2D4] truncate">
                          {isHost ? 'Hosted by you' : `Host: ${m.host?.fullName || 'Guest'}`} · {dateStr} {timeStr}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {(m.recapCount > 0 || m.hasTranscript) && (
                          <button
                            type="button"
                            onClick={() => setRecapMeetingId(m.meetingId)}
                            title="View saved AI Summary, Full Transcript, Download & Ask AI"
                            className="h-8 px-3 rounded-full bg-[#EFF0FF] dark:bg-[#625DF5]/20 hover:bg-[#625DF5] text-[#625DF5] dark:text-[#C5C2FF] hover:text-white text-xs font-semibold transition flex items-center gap-1.5"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Summary</span>
                            {m.recapCount > 1 && <span className="text-[10px] opacity-80">({m.recapCount})</span>}
                          </button>
                        )}

                        {isEnded ? (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FBE8E4] dark:bg-rose-500/15 text-rose-600 dark:text-rose-300">
                            Ended
                          </span>
                        ) : isRejoinWindow ? (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#EFF0FF] dark:bg-[#625DF5]/20 text-[#625DF5] dark:text-[#C5C2FF] tabular-nums">
                            {rejoinSecondsLeft}s left
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#E6F4EC] dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            Active
                          </span>
                        )}

                        {!isEnded && (
                          <button
                            type="button"
                            onClick={() => navigate(`/meeting/${m.meetingId}`)}
                            title="Rejoin meeting"
                            className="h-8 px-3 rounded-full bg-[#625DF5] hover:bg-[#514BE0] text-xs font-semibold text-white transition flex items-center gap-1"
                          >
                            Join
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

      {/* Loom Share Modal */}
      {showShareModal && createdMeeting && (
        <div className="fixed inset-0 bg-[#150D29]/75 backdrop-blur-md z-50 flex items-center justify-center p-6 animate-fade-slide">
          <div className="max-w-md w-full loom-card p-7 relative space-y-5">
            <button
              type="button"
              onClick={() => setShowShareModal(false)}
              className="pulse-btn-icon absolute top-5 right-5 w-8 h-8 border border-[#E4E1F4] dark:border-white/15"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <div className="text-xs font-bold text-[#625DF5] dark:text-[#A5A1FF]">
                Meeting Room Ready
              </div>
              <h3 className="text-xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
                Meeting Link Created
              </h3>
            </div>

            <div className="p-3.5 pl-4 rounded-2xl bg-[#F7F6FE] dark:bg-[#150D29] border border-[#E4E1F4] dark:border-white/15 flex items-center justify-between gap-3">
              <span className="text-xs font-medium truncate select-all text-[#2B1C50] dark:text-white">
                {createdMeeting.inviteUrl}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdMeeting.inviteUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="pulse-btn-icon p-2 shrink-0"
                title="Copy Meeting Link"
                aria-label="Copy Meeting Link"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Join my PULSE video call:\n${createdMeeting.inviteUrl}\nMeeting ID: ${createdMeeting.meetingId}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 rounded-full bg-[#E6F4EC] dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:opacity-90 text-center transition"
              >
                WhatsApp
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(createdMeeting.inviteUrl)}&text=${encodeURIComponent('Join my PULSE video call!')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 rounded-full bg-[#E5F1FD] dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:opacity-90 text-center transition"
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
                    }).catch(() => {});
                  } else {
                    navigator.clipboard.writeText(`Join my PULSE video call:\n${createdMeeting.inviteUrl}\nMeeting ID: ${createdMeeting.meetingId}`);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }
                }}
                className="pulse-btn-ghost py-2.5"
              >
                {navigator.share ? 'Share' : copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="pulse-btn-ghost flex-1 py-3 text-xs"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShareModal(false);
                  navigate(`/meeting/${createdMeeting.meetingId}`);
                }}
                className="pulse-btn-primary flex-1 py-3 text-xs"
              >
                Join Now
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      <MeetingRecapModal
        meetingId={recapMeetingId}
        onClose={() => {
          setRecapMeetingId(null);
          if (searchParams.get('openRecap')) {
            setSearchParams({}, { replace: true });
          }
        }}
        onRecapDeleted={(id, remainingCount) => {
          setMeetings((prev) =>
            prev.map((item) => (item.meetingId === id ? { ...item, recapCount: remainingCount } : item))
          );
        }}
      />
      <InstallPwaBanner />
    </div>
  );
};

export default Dashboard;
