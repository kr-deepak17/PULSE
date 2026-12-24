import React, { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  Video,
  MessageSquare,
  Clipboard,
  BarChart2,
  Home as HomeIcon,
  ArrowRight,
  Settings,
  Sun,
  Moon,
  FileText,
  Lock,
  Keyboard,
  Plus,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
} from 'lucide-react';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const Home = () => {
  const navigate = useNavigate();
  const { token } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [roomCode, setRoomCode] = useState('');
  const [topRoomCode, setTopRoomCode] = useState('');
  const [creatingMeeting, setCreatingMeeting] = useState(false);

  // Mini Calendar State
  const today = useMemo(() => new Date(), []);
  const [calMonth, setCalMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(() => today);

  const calendarCells = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const cells = [];
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      cells.push({
        date: new Date(year, month - 1, prevMonthDays - i),
        inMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        date: new Date(year, month, d),
        inMonth: true,
      });
    }
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      cells.push({
        date: new Date(year, month + 1, d),
        inMonth: false,
      });
    }
    return cells;
  }, [calMonth]);

  const isSameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const joinByCode = (raw) => {
    const cleaned = raw.trim();
    if (!token) {
      navigate('/login');
      return;
    }
    if (cleaned) {
      const code = cleaned.includes('/meeting/')
        ? cleaned.split('/meeting/')[1].split(/[?#]/)[0]
        : cleaned;
      navigate(`/meeting/${code}`);
    } else {
      navigate('/dashboard');
    }
  };

  const handleQuickJoin = (e) => {
    e.preventDefault();
    joinByCode(roomCode);
  };

  const handleTopJoin = (e) => {
    e.preventDefault();
    if (!topRoomCode.trim()) return;
    joinByCode(topRoomCode);
  };

  const handleNewMeeting = async () => {
    if (!token) {
      navigate('/login');
      return;
    }
    if (creatingMeeting) return;
    setCreatingMeeting(true);
    try {
      const res = await axios.post('/api/meetings/create');
      if (res.data?.success && res.data.meeting?.meetingId) {
        navigate(`/meeting/${res.data.meeting.meetingId}?instant=true`);
      } else {
        navigate('/dashboard');
      }
    } catch {
      navigate('/dashboard');
    } finally {
      setCreatingMeeting(false);
    }
  };

  const scrollToFeatures = () => {
    const el = document.getElementById('pulse-features');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#dfe5f5] dark:bg-[#080d1a] text-[#262544] dark:text-slate-100 flex flex-col selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#11172a] overflow-x-hidden transition-colors duration-700">
      {/* Full-bleed Twilight / Night Hero Canvas */}
      <div className="relative min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-8 overflow-hidden">
        {/* Background Artwork — Day / Night Pixel-Aligned Cross-Fade */}
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/pulse-hero.jpg')" }}
        />
        <div
          className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-700 ease-in-out ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ backgroundImage: "url('/pulse-hero-night.jpg')" }}
        />

        {/* Day Atmospheric Vignette */}
        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background:
              'linear-gradient(120deg, rgba(114, 128, 176, 0.56) 0%, rgba(124, 134, 180, 0.28) 45%, rgba(44, 46, 78, 0.22) 100%)',
          }}
        />
        {/* Night Atmospheric Vignette (keeps starry sky & warm house glow vivid) */}
        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'linear-gradient(120deg, rgba(6, 12, 26, 0.62) 0%, rgba(9, 17, 36, 0.22) 48%, rgba(8, 13, 26, 0.14) 100%)',
          }}
        />

        {/* Day Horizon Fade */}
        <div
          className={`absolute inset-x-0 bottom-0 h-44 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background:
              'linear-gradient(to top, rgba(223, 229, 245, 0.92) 0%, rgba(223, 229, 245, 0.25) 60%, transparent 100%)',
          }}
        />
        {/* Night Horizon Fade */}
        <div
          className={`absolute inset-x-0 bottom-0 h-48 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'linear-gradient(to top, rgba(8, 13, 26, 0.95) 0%, rgba(8, 13, 26, 0.35) 58%, transparent 100%)',
          }}
        />

        {/* Top Floating Pill Navigation */}
        <header className="relative z-20 max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
          {/* Left Brand Pill */}
          <Link
            to="/"
            className="frost-pill px-4 py-2.5 rounded-full flex items-center gap-2.5 text-[#262544] dark:text-white hover:bg-white dark:hover:bg-[#101a33]/80 transition shrink-0"
          >
            <span className="w-7 h-7 rounded-full bg-[#3d3969] dark:bg-gradient-to-br dark:from-amber-300 dark:to-amber-500 text-white dark:text-[#11172a] flex items-center justify-center shadow-sm transition-colors duration-500">
              <Video className="w-3.5 h-3.5" />
            </span>
            <span className="text-sm font-extrabold tracking-tight">PULSE</span>
          </Link>

          {/* Center Frosted Meeting Pill + Separate Matching New Pill */}
          <div className="hidden md:flex items-stretch gap-2.5">
            <form
              onSubmit={handleTopJoin}
              className="frost-pill px-3 py-1.5 rounded-full flex items-center gap-1"
            >
              <div className="px-3.5 py-1.5 rounded-full flex items-center gap-2.5 min-w-0">
                <Keyboard className="w-4 h-4 text-[#5b5691] dark:text-amber-300 shrink-0" />
                <div className="text-left leading-tight min-w-0">
                  <div className="text-[9px] font-medium text-[#6f7293] dark:text-slate-400">
                    Meeting
                  </div>
                  <input
                    type="text"
                    value={topRoomCode}
                    onChange={(e) => setTopRoomCode(e.target.value)}
                    placeholder="Enter a code or link"
                    className="w-36 lg:w-44 bg-transparent text-xs font-semibold text-[#2e2c52] dark:text-white placeholder-[#6f7293]/80 dark:placeholder-slate-400 focus:outline-none leading-tight"
                  />
                </div>
              </div>

              <span className="w-px h-6 bg-[#262544]/10 dark:bg-white/15 shrink-0" />

              <button
                type="submit"
                disabled={!topRoomCode.trim()}
                className={`px-4 py-1.5 rounded-full flex items-center gap-2 text-xs font-semibold transition shrink-0 ${
                  topRoomCode.trim()
                    ? 'text-[#2e2c52] dark:text-white hover:bg-white/70 dark:hover:bg-white/10 cursor-pointer'
                    : 'text-[#6f7293]/60 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                <ArrowRight className={`w-3.5 h-3.5 ${topRoomCode.trim() ? 'text-[#5b5691] dark:text-amber-300' : ''}`} />
                <div className="text-left leading-tight">
                  <div className="text-[9px] font-medium text-[#6f7293] dark:text-slate-400">Enter</div>
                  <div>Join</div>
                </div>
              </button>
            </form>

            <button
              type="button"
              onClick={handleNewMeeting}
              disabled={creatingMeeting}
              className="frost-pill px-5 py-1.5 rounded-full flex items-center gap-2 text-xs font-semibold text-[#2e2c52] dark:text-slate-100 hover:bg-white dark:hover:bg-white/15 transition shrink-0 disabled:opacity-60"
              title="Start a new instant meeting"
            >
              {creatingMeeting ? (
                <span className="w-3.5 h-3.5 border-2 border-t-transparent border-current rounded-full animate-spin" />
              ) : (
                <span className="relative flex items-center justify-center text-[#5b5691] dark:text-amber-300">
                  <Video className="w-3.5 h-3.5" />
                  <Plus className="w-2 h-2 stroke-[3] -ml-1 -mt-2 rounded-full" />
                </span>
              )}
              <div className="text-left leading-tight">
                <div className="text-[9px] font-medium text-[#6f7293] dark:text-slate-400">Instant</div>
                <div>New</div>
              </div>
            </button>
          </div>

          {/* Right Auth Pill */}
          <div className="frost-pill p-1.5 rounded-full flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="lg:hidden w-8 h-8 rounded-full flex items-center justify-center text-[#4a4c73] dark:text-amber-300 hover:bg-white/80 dark:hover:bg-white/10 transition"
              title={isDark ? 'Switch to Day' : 'Switch to Night'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {token ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 rounded-full bg-[#3d3969] hover:bg-[#2f2b57] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#11172a] text-xs font-semibold transition flex items-center gap-1.5 shadow-sm"
              >
                Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3.5 py-2 rounded-full text-xs font-semibold text-[#2e2c52] dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-full bg-white hover:bg-[#3d3969] hover:text-white dark:bg-amber-400 dark:hover:bg-amber-300 text-[#262544] dark:text-[#11172a] text-xs font-semibold transition flex items-center gap-1.5 shadow-sm"
                >
                  Join Free
                  <ArrowRight className="w-3.5 h-3.5 text-amber-500 dark:text-[#11172a]" />
                </Link>
              </>
            )}
          </div>
        </header>

        {/* Main Hero Composition */}
        <div className="relative z-10 max-w-7xl mx-auto w-full flex-1 flex items-center py-8">
          {/* Left Floating Vertical Icon Rail */}
          <aside className="hidden lg:flex flex-col items-center gap-2 frost-pill py-3 px-2 rounded-full mr-8 self-center">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="w-10 h-10 rounded-full bg-white dark:bg-white/15 text-[#262544] dark:text-white shadow-md flex items-center justify-center transition"
              title="Home"
            >
              <HomeIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate(token ? '/dashboard' : '/login')}
              className="w-10 h-10 rounded-full text-[#4a4c73] dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10 flex items-center justify-center transition"
              title="Meetings"
            >
              <Video className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={scrollToFeatures}
              className="w-10 h-10 rounded-full text-[#4a4c73] dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10 flex items-center justify-center transition"
              title="Whiteboard"
            >
              <Clipboard className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={scrollToFeatures}
              className="w-10 h-10 rounded-full text-[#4a4c73] dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10 flex items-center justify-center transition"
              title="Polls"
            >
              <BarChart2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={scrollToFeatures}
              className="w-10 h-10 rounded-full text-[#4a4c73] dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10 flex items-center justify-center transition"
              title="Shared Files"
            >
              <FileText className="w-4 h-4" />
            </button>
            <span className="w-6 h-px bg-[#262544]/10 dark:bg-white/15 my-1" />
            <button
              type="button"
              onClick={() => navigate(token ? '/profile' : '/login')}
              className="w-10 h-10 rounded-full text-[#4a4c73] dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10 flex items-center justify-center transition"
              title="Profile & Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
                isDark
                  ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40 shadow-[0_0_18px_rgba(251,191,36,0.35)] hover:bg-amber-400/30'
                  : 'text-[#4a4c73] hover:bg-white/80'
              }`}
              title={isDark ? 'Switch to Day' : 'Switch to Night'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </aside>

          {/* Hero Text + Floating Cards */}
          <div className="flex-1 flex flex-col justify-between gap-10 lg:min-h-[72vh] py-4">
            {/* Upper-Left Headline */}
            <div className="max-w-2xl space-y-4 pt-4 lg:pt-8">
              <div className="flex items-center gap-3 text-[11px] font-bold tracking-[0.22em] text-white/90 dark:text-amber-200/90 uppercase drop-shadow-sm transition-colors duration-500">
                <span>Real-Time Collaboration</span>
                <span className="w-12 h-px bg-white/60 dark:bg-amber-300/50 transition-colors duration-500" />
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.1] drop-shadow-[0_4px_24px_rgba(32,34,64,0.3)] dark:drop-shadow-[0_6px_28px_rgba(0,0,0,0.55)]">
                GOOGLE MEET?
                <br />
                CHECK YOUR{' '}
                <span className="text-amber-300 dark:text-amber-400 dark:drop-shadow-[0_0_24px_rgba(251,191,36,0.35)]">
                  PULSE!
                </span>
              </h1>

              <p className="text-white/90 dark:text-slate-200/90 text-sm sm:text-base leading-relaxed max-w-md drop-shadow-sm transition-colors duration-500">
                Crystal-clear video calls, synced whiteboards, live polls, and secure file sharing crafted in one calm workspace.
              </p>
            </div>

            {/* Bottom Floating Dual Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:flex lg:items-end lg:justify-between gap-5 pt-4">
              {/* Bottom-Left Solid Frosted Card */}
              <div className="frost-card rounded-[30px] p-6 sm:p-7 w-full lg:max-w-[360px] space-y-5">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-[#232240] dark:text-white leading-tight transition-colors duration-500">
                    Start Your
                    <br />
                    Live Meeting
                  </h2>
                </div>

                <form
                  onSubmit={handleQuickJoin}
                  className="flex items-center gap-2 bg-[#f3f5fc] dark:bg-[#070c1a]/80 border border-[#dce2f2] dark:border-white/15 rounded-full p-1.5 pl-4 transition-colors duration-500"
                >
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="Enter meeting code..."
                    className="flex-1 min-w-0 bg-transparent text-xs text-[#262544] dark:text-white placeholder-[#8286a6] dark:placeholder-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-9 h-9 rounded-full bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#11172a] flex items-center justify-center transition shadow-md shrink-0"
                    title="Join or Start Meeting"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex -space-x-2">
                    <img
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80"
                      alt="Member"
                      className="w-10 h-10 rounded-xl object-cover border-2 border-white dark:border-[#18223d] shadow-sm transition-colors duration-500"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80"
                      alt="Member"
                      className="w-10 h-10 rounded-xl object-cover border-2 border-white dark:border-[#18223d] shadow-sm transition-colors duration-500"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80"
                      alt="Member"
                      className="w-10 h-10 rounded-xl object-cover border-2 border-white dark:border-[#18223d] shadow-sm transition-colors duration-500"
                    />
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold text-[#232240] dark:text-white leading-none transition-colors duration-500">
                      HD P2P
                    </div>
                    <div className="text-[11px] font-medium text-[#6f7293] dark:text-slate-300 mt-0.5 transition-colors duration-500">
                      Synced &amp; Secured
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom-Right Translucent Glass Mini Calendar Card (exact original card size) */}
              <div className="frost-card-tinted rounded-[30px] p-5 w-full lg:w-[330px] lg:h-[228px] text-white flex flex-col justify-between shrink-0">
                {/* Month Header */}
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/20 dark:border-amber-200/20">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white text-[#262544] dark:bg-amber-400 dark:text-[#11172a] shadow-[0_0_10px_rgba(255,255,255,0.45)] dark:shadow-[0_0_12px_rgba(251,191,36,0.5)]">
                    <CalendarIcon className="w-3 h-3" />
                    <h3 className="text-[11px] font-bold tracking-tight leading-none">
                      {calMonth.toLocaleDateString([], { month: 'long', year: 'numeric' })}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                      }
                      className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
                      title="Previous month"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                      }
                      className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
                      title="Next month"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Weekday Strip */}
                <div className="grid grid-cols-7 text-center pt-1">
                  {WEEKDAYS.map((day, idx) => (
                    <span
                      key={idx}
                      className="text-[9px] font-bold text-white/65 dark:text-amber-100/60 leading-none"
                    >
                      {day}
                    </span>
                  ))}
                </div>

                {/* Compact Days Grid */}
                <div className="grid grid-cols-7 gap-y-0.5 text-center flex-1 content-center">
                  {calendarCells.map(({ date, inMonth }, idx) => {
                    const isToday = isSameDay(date, today);
                    const isSelected = isSameDay(date, selectedDate);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedDate(date);
                          if (!inMonth) {
                            setCalMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                          }
                        }}
                        className={`h-[22px] w-[22px] mx-auto rounded-full text-[10px] font-semibold leading-none transition flex items-center justify-center ${
                          isToday
                            ? 'bg-white text-[#262544] dark:bg-amber-400 dark:text-[#11172a] font-bold shadow-[0_0_10px_rgba(255,255,255,0.45)] dark:shadow-[0_0_12px_rgba(251,191,36,0.5)]'
                            : isSelected
                            ? 'bg-white/25 ring-1 ring-white/60 dark:ring-amber-300/60 text-white'
                            : inMonth
                            ? 'text-white/90 hover:bg-white/15'
                            : 'text-white/35 hover:bg-white/10'
                        }`}
                      >
                        {date.getDate()}
                      </button>
                    );
                  })}
                </div>

                {/* Compact Selected Date Footer */}
                <div className="flex items-center justify-between pt-1.5 border-t border-white/20 dark:border-amber-200/20 text-[10px]">
                  <span className="font-semibold text-white/85 dark:text-amber-100/85">
                    {isSameDay(selectedDate, today) ? 'Today • ' : ''}
                    {selectedDate.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
                  </span>
                  {!isSameDay(calMonth, new Date(today.getFullYear(), today.getMonth(), 1)) ||
                  !isSameDay(selectedDate, today) ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                        setSelectedDate(today);
                      }}
                      className="text-[10px] font-bold text-white dark:text-amber-300 hover:underline"
                    >
                      Today
                    </button>
                  ) : (
                    <span className="text-[10px] font-semibold text-white/60 dark:text-amber-200/70">
                      No events
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Matching Soft Frosted Features Section */}
      <section
        id="pulse-features"
        className="relative py-20 px-6 bg-gradient-to-b from-[#dfe5f5] via-[#ebeef9] to-[#dce2f4] dark:from-[#080d1a] dark:via-[#0d152a] dark:to-[#090f1f] transition-colors duration-700"
      >
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-xl mx-auto space-y-2.5 mb-14">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/75 dark:bg-amber-400/15 border border-white dark:border-amber-300/30 text-[10px] font-bold tracking-widest uppercase text-[#4c4880] dark:text-amber-200 transition-colors duration-500">
              Built for Teams
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#232240] dark:text-white transition-colors duration-500">
              Everything You Need to Connect
            </h2>
            <p className="text-sm text-[#5e6284] dark:text-slate-400 transition-colors duration-500">
              One serene, secure space for live video, collaborative sketching, voting, and file sharing.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: <Video className="w-5 h-5 text-[#3d3969] dark:text-amber-300" />,
                title: 'HD Peer-to-Peer Calls',
                desc: 'Low-latency WebRTC video & audio with host mute, restrict, and block moderation.',
              },
              {
                icon: <Clipboard className="w-5 h-5 text-[#3d3969] dark:text-amber-300" />,
                title: 'Shared Moveable Canvas',
                desc: 'Draw, move shapes, undo per user, see who is drawing live, and keep boards persisted.',
              },
              {
                icon: <MessageSquare className="w-5 h-5 text-[#3d3969] dark:text-amber-300" />,
                title: 'Chat, Polls & Cloud Files',
                desc: 'Real-time chat, persistent polls with alerts, and secure Cloudinary file sharing.',
              },
              {
                icon: <Lock className="w-5 h-5 text-[#3d3969] dark:text-amber-300" />,
                title: 'Hardened Security',
                desc: 'JWT-authenticated sockets, waiting room approvals, upload filtering, and rate limiting.',
              },
            ].map((feat, idx) => (
              <div
                key={idx}
                className="frost-card rounded-[26px] p-6 hover:-translate-y-1 transition duration-300"
              >
                <div className="w-11 h-11 rounded-2xl bg-[#eceffd] dark:bg-amber-400/10 border border-white dark:border-amber-300/20 flex items-center justify-center mb-4 shadow-sm transition-colors duration-500">
                  {feat.icon}
                </div>
                <h3 className="text-sm font-bold text-[#232240] dark:text-white mb-1.5 transition-colors duration-500">
                  {feat.title}
                </h3>
                <p className="text-xs text-[#646787] dark:text-slate-400 leading-relaxed transition-colors duration-500">
                  {feat.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="py-7 px-6 bg-[#d6ddf0] dark:bg-[#070b16] border-t border-white/60 dark:border-white/10 text-center text-xs font-medium text-[#5a5e80] dark:text-slate-400 transition-colors duration-700">
        <p>&copy; {new Date().getFullYear()} PULSE. All rights reserved. Built by Deepak Kumar.</p>
      </footer>
    </div>
  );
};

export default Home;
