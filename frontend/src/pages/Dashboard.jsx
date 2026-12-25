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
    <div className="min-h-screen relative text-[#1a1932] dark:text-slate-100 flex flex-col selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#0c1324] overflow-x-hidden transition-colors duration-700">
      <FrostBackdrop />

      {/* Sharp Architectural Top Command Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1a1932]/12 dark:border-white/10 bg-[#e7eaf6]/80 dark:bg-[#070c18]/80 backdrop-blur-xl transition-colors duration-700">
        <div className="max-w-7xl mx-auto w-full px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 flex-shrink-0 group">
            <span className="w-8 h-8 rounded-lg bg-[#3d3969] dark:bg-amber-400 text-white dark:text-[#0c1324] flex items-center justify-center transition-transform group-hover:scale-105">
              <Video className="w-4 h-4" />
            </span>
            <span className="text-sm font-black tracking-[0.12em] uppercase">PULSE</span>
            <span className="hidden sm:inline font-mono text-[10px] tracking-[0.2em] text-[#5e6284] dark:text-slate-400 pl-3 border-l border-[#1a1932]/15 dark:border-white/15">
              WORKSPACE
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">
            <Link
              to="/notifications"
              className="relative px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#4a4c73] dark:text-slate-300 hover:text-[#1a1932] dark:hover:text-white transition flex items-center gap-1.5"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="hidden md:inline">Inbox</span>
              {hasUnreadNotifications && (
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
              )}
            </Link>

            <button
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

            <Link
              to="/profile"
              className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-lg border border-[#1a1932]/15 dark:border-white/15 hover:border-[#3d3969] dark:hover:border-amber-400/60 transition"
            >
              <img
                src={user?.profileImage}
                alt="User"
                className="w-6 h-6 rounded-md object-cover"
              />
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider hidden sm:inline">
                {user?.fullName?.split(' ')[0]}
              </span>
            </Link>

            <button
              onClick={logout}
              className="px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition flex items-center gap-1.5"
              title="Log Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Exit</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Editorial Open Workspace */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-5 sm:px-8 py-10 flex flex-col gap-10 animate-fade-slide">
        {/* Hero Greeting + Live Telemetry Clock Strip */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#1a1932]/15 dark:border-white/15">
          <div className="space-y-2">
            <div className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#4f4b86] dark:text-amber-300 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              01 / Live Command Desk
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] leading-[1.05]">
              {getGreeting()},{' '}
              <span className="text-[#3d3969] dark:text-amber-400">
                {user?.fullName?.split(' ')[0] || 'User'}.
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-[#585c7e] dark:text-slate-400">
              Start a private meeting room or jump straight in with a meeting code.
            </p>
          </div>

          <div className="flex items-center gap-4 font-mono border-l-2 border-[#3d3969] dark:border-amber-400 pl-4 py-1 shrink-0">
            <Clock className="w-4 h-4 text-[#3d3969] dark:text-amber-400 animate-pulse" />
            <div>
              <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums leading-none">
                {formatTime(time)}
              </div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-[#5e6284] dark:text-slate-400 mt-1">
                {formatDate(time)}
              </div>
            </div>
          </div>
        </section>

        {/* Open 2-Part Split: Actions + Live History Ledger */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left 7 cols: Host/Join Console + Open Metric Strip */}
          <div className="lg:col-span-7 space-y-10">
            {errorMessage && (
              <div className="p-3.5 rounded-xl border border-rose-500/50 bg-rose-500/10 flex items-center gap-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Softly curved hairline Action Console */}
            <div className="grid grid-cols-1 md:grid-cols-2 rounded-2xl overflow-hidden border border-[#1a1932]/15 dark:border-white/15 bg-white/55 dark:bg-[#091022]/70 backdrop-blur-md divide-y md:divide-y-0 md:divide-x divide-[#1a1932]/15 dark:divide-white/15">
              {/* Host a Meeting */}
              <div className="p-7 flex flex-col justify-between gap-8">
                <div className="space-y-3">
                  <div className="font-mono text-[10px] font-bold tracking-[0.22em] uppercase text-[#4f4b86] dark:text-amber-300">
                    01 / Start Meeting Room
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">Host Instant Call</h2>
                  <p className="text-xs text-[#585c7e] dark:text-slate-400 leading-relaxed">
                    Start a live meeting room with canvas, polls, and direct file share — zero 60-min limit.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => handleCreateMeeting(true)}
                    disabled={loadingAction}
                    className="w-full py-3.5 rounded-xl bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#0c1324] font-mono text-xs font-bold uppercase tracking-wider transition flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    {loadingAction ? 'Initializing...' : 'Start Meeting Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateMeeting(false)}
                    disabled={loadingAction}
                    className="w-full py-3 rounded-xl border border-[#1a1932]/20 dark:border-white/15 hover:border-[#3d3969] dark:hover:border-amber-400 font-mono text-[11px] font-bold uppercase tracking-wider transition flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Link2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Create Link for Later
                  </button>
                </div>
              </div>

              {/* Join via Code */}
              <div className="p-7 flex flex-col justify-between gap-8">
                <div className="space-y-3">
                  <div className="font-mono text-[10px] font-bold tracking-[0.22em] uppercase text-[#4f4b86] dark:text-sky-300">
                    02 / Enter Code
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight">Join Meeting Room</h2>
                  <p className="text-xs text-[#585c7e] dark:text-slate-400 leading-relaxed">
                    Paste your meeting code or room link to drop right into the waiting room or call.
                  </p>
                </div>

                <form onSubmit={handleJoinMeetingSubmit} className="space-y-3">
                  <div className="relative">
                    <Keyboard className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6c7094] dark:text-slate-400" />
                    <input
                      type="text"
                      required
                      value={joinId}
                      onChange={(e) => setJoinId(e.target.value)}
                      placeholder="abc-defg-hij"
                      className="w-full pl-11 pr-3 py-3.5 bg-transparent border-b-2 border-[#1a1932]/25 dark:border-white/25 focus:border-[#3d3969] dark:focus:border-amber-400 text-xs font-mono font-bold focus:outline-none transition placeholder-[#8286a6] dark:placeholder-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl bg-[#1a1932] hover:bg-[#3d3969] dark:bg-white/10 dark:hover:bg-amber-400 text-white dark:hover:text-[#0c1324] font-mono text-xs font-bold uppercase tracking-wider transition flex items-center justify-center gap-2"
                  >
                    Enter Meeting Room
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>

            {/* Open Hairline Metric Strip (NO puffy rounded cards!) */}
            <div className="grid grid-cols-3 border-y border-[#1a1932]/15 dark:border-white/15 divide-x divide-[#1a1932]/15 dark:divide-white/15">
              {[
                { count: totalMeetingsCount, label: 'Total Calls', accent: 'text-[#3d3969] dark:text-amber-400' },
                { count: hostedMeetingsCount, label: 'Hosted', accent: 'text-emerald-600 dark:text-emerald-400' },
                { count: joinedMeetingsCount, label: 'Joined', accent: 'text-indigo-600 dark:text-sky-400' },
              ].map((m) => (
                <div key={m.label} className="py-6 px-4 sm:px-6 space-y-1">
                  <div className={`font-mono text-3xl sm:text-4xl font-bold tracking-tight tabular-nums ${m.accent}`}>
                    {String(m.count).padStart(2, '0')}
                  </div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#5e6284] dark:text-slate-400">
                    {m.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right 5 cols: Crisp Architectural Meeting History Ledger */}
          <div className="lg:col-span-5 lg:border-l lg:border-[#1a1932]/15 lg:dark:border-white/15 lg:pl-8">
            <div className="flex items-center justify-between pb-4 border-b border-[#1a1932]/15 dark:border-white/15">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em]">
                  Activity Ledger
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#5e6284] dark:text-slate-400">
                Live Sync
              </span>
            </div>

            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center text-[#5e6284] dark:text-slate-400 font-mono text-[11px] uppercase tracking-widest gap-3">
                <div className="w-6 h-6 border-2 border-t-[#3d3969] dark:border-t-amber-400 border-transparent rounded-full animate-spin" />
                <span>Syncing logs...</span>
              </div>
            ) : meetings.length === 0 ? (
              <div className="py-20 text-center space-y-3">
                <VideoOff className="w-6 h-6 mx-auto text-[#6c7094] dark:text-slate-500" />
                <p className="text-xs font-bold">No meetings recorded yet</p>
                <p className="text-[11px] text-[#5e6284] dark:text-slate-400">
                  Start or join a session to populate your ledger.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#1a1932]/10 dark:divide-white/10 max-h-[460px] overflow-y-auto pr-1">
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
                      className="py-4 rounded-xl flex items-center justify-between gap-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.03] px-2 -mx-2 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold truncate">{m.meetingId}</span>
                          {isEnded ? (
                            <span className="font-mono text-[9px] font-bold uppercase text-rose-500">
                              [ENDED]
                            </span>
                          ) : isRejoinWindow ? (
                            <span className="font-mono text-[9px] font-bold uppercase text-amber-500 tabular-nums">
                              [{rejoinSecondsLeft}s]
                            </span>
                          ) : (
                            <span className="font-mono text-[9px] font-bold uppercase text-emerald-500">
                              [ACTIVE]
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#5e6284] dark:text-slate-400 truncate">
                          {isHost ? 'Hosted by you' : `Host: ${m.host?.fullName || 'Guest'}`} · {dateStr} {timeStr}
                        </div>
                      </div>

                      {isEnded ? (
                        <span className="font-mono text-[10px] text-[#8286a6] dark:text-slate-600 px-2">—</span>
                      ) : (
                        <button
                          onClick={() => navigate(`/meeting/${m.meetingId}`)}
                          title="Rejoin meeting"
                          className="font-mono text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-lg border border-[#1a1932]/20 dark:border-amber-400/40 text-[#3d3969] dark:text-amber-300 hover:bg-[#3d3969] dark:hover:bg-amber-400 hover:text-white dark:hover:text-[#0c1324] transition flex items-center gap-1 shrink-0"
                        >
                          Join
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Sharp Editorial Share Modal */}
      {showShareModal && createdMeeting && (
        <div className="fixed inset-0 bg-[#050914]/75 backdrop-blur-md z-50 flex items-center justify-center p-6 animate-fade-slide">
          <div className="max-w-md w-full rounded-2xl border border-[#1a1932]/20 dark:border-white/20 bg-white dark:bg-[#091022] p-7 relative space-y-5 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowShareModal(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-lg border border-[#1a1932]/15 dark:border-white/15 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#3d3969] dark:text-amber-400">
                Meeting Room Ready
              </div>
              <h3 className="text-xl font-bold tracking-tight">Meeting Link Created</h3>
            </div>

            <div className="p-4 rounded-xl bg-[#f3f5fc] dark:bg-[#050914] border border-[#1a1932]/15 dark:border-white/15 flex items-center justify-between gap-3">
              <span className="text-[11px] font-mono truncate select-all">{createdMeeting.inviteUrl}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdMeeting.inviteUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="p-1.5 hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
                title="Copy Meeting Link"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Join my PULSE video call:\n${createdMeeting.inviteUrl}\nMeeting ID: ${createdMeeting.meetingId}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 text-center transition"
              >
                WhatsApp
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(createdMeeting.inviteUrl)}&text=${encodeURIComponent('Join my PULSE video call!')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 rounded-lg border border-sky-500/40 text-sky-700 dark:text-sky-300 hover:bg-sky-500/15 text-center transition"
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
                className="py-2.5 rounded-lg border border-[#1a1932]/20 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 transition"
              >
                {navigator.share ? 'Share' : copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="flex-1 py-3 rounded-xl border border-[#1a1932]/20 dark:border-white/15 font-mono text-[11px] font-bold uppercase tracking-wider hover:bg-black/5 dark:hover:bg-white/10 transition"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShareModal(false);
                  navigate(`/meeting/${createdMeeting.meetingId}`);
                }}
                className="flex-1 py-3 rounded-xl bg-[#3d3969] dark:bg-amber-400 text-white dark:text-[#0c1324] font-mono text-[11px] font-bold uppercase tracking-wider transition flex items-center justify-center gap-1.5"
              >
                Join Now
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      <InstallPwaBanner />
    </div>
  );
};

export default Dashboard;
