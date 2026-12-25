import React, { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import InteractiveGlobe from '../components/InteractiveGlobe';
import HomeShowcaseSections from '../components/HomeShowcaseSections';
import PulseIntroLoader from '../components/PulseIntroLoader';
import PromoVideoModal from '../components/PromoVideoModal';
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
  const [introDone, setIntroDone] = useState(false);
  const [showFilm, setShowFilm] = useState(false);
  const [activeRail, setActiveRail] = useState(0);
  const [themeSpin, setThemeSpin] = useState(false);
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

  const scrollToFeatureStep = (stepIdx) => {
    const el = document.getElementById('pulse-features');
    if (!el) return;
    const totalScrollable = el.offsetHeight - window.innerHeight;
    if (totalScrollable <= 0) {
      el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const sectionTop = el.getBoundingClientRect().top + window.scrollY;
    const target = sectionTop + ((stepIdx + 0.12) / 5) * totalScrollable;
    window.scrollTo({ top: target, behavior: 'smooth' });
  };

  const handleThemeToggle = () => {
    setThemeSpin(true);
    toggleTheme();
    setTimeout(() => setThemeSpin(false), 500);
  };

  return (
    <div className="min-h-screen bg-[#dfe5f5] dark:bg-[#080d1a] text-[#1a1932] dark:text-slate-100 flex flex-col selection:bg-[#3d3969] dark:selection:bg-amber-400 selection:text-white dark:selection:text-[#11172a] overflow-x-clip transition-colors duration-700">
      <PulseIntroLoader onComplete={() => setIntroDone(true)} />

      {/* Full-bleed Twilight / Night Hero Canvas */}
      <div className="relative min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-8 overflow-hidden">
        {/* Smooth Day Twilight Sky Gradient */}
        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background:
              'radial-gradient(circle at 74% 48%, rgba(255, 224, 198, 0.36) 0%, rgba(146, 158, 218, 0.16) 36%, transparent 65%), linear-gradient(128deg, #6272b5 0%, #8696cf 46%, #cdd6ee 100%)',
          }}
        />
        {/* Smooth Starry Midnight Navy Sky Gradient */}
        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(circle at 74% 48%, rgba(251, 191, 36, 0.14) 0%, rgba(67, 56, 202, 0.18) 38%, transparent 68%), linear-gradient(128deg, #060b18 0%, #0d1730 50%, #152344 100%)',
          }}
        />

        {/* Subtle Global Horizon Fade */}
        <div
          className={`absolute inset-x-0 bottom-0 h-44 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background:
              'linear-gradient(to top, rgba(223, 229, 245, 0.92) 0%, rgba(223, 229, 245, 0.25) 60%, transparent 100%)',
          }}
        />
        <div
          className={`absolute inset-x-0 bottom-0 h-48 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'linear-gradient(to top, rgba(8, 13, 26, 0.95) 0%, rgba(8, 13, 26, 0.35) 58%, transparent 100%)',
          }}
        />

        {/* Interactive 3D Rotating Globe with Laptop Hub Nodes (drag to spin in place!) */}
        <div
          data-pulse-globe
          className={`hidden md:block absolute right-0 lg:right-[1%] xl:right-[3%] top-[47%] -translate-y-1/2 w-[54vw] max-w-[680px] h-[54vw] max-h-[680px] z-[5] transition-opacity duration-700 ease-out ${
            introDone ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <InteractiveGlobe className="w-full h-full" />
        </div>

        {/* Top Floating Pill Navigation */}
        <header
          className={`relative z-20 max-w-7xl mx-auto w-full flex items-center justify-between gap-3 transition-all duration-700 ease-out ${
            introDone ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-5'
          }`}
        >
          {/* Left Brand Pill */}
          <Link
            to="/"
            className="frost-pill h-12 px-4 rounded-full flex items-center gap-2.5 text-[#1a1932] dark:text-slate-100 hover:bg-white dark:hover:bg-[#101a33]/80 transition shrink-0"
          >
            <span className="w-7 h-7 rounded-full bg-[#3d3969] dark:bg-amber-400 text-white dark:text-[#11172a] flex items-center justify-center shadow-sm transition-colors duration-500">
              <Video className="w-4 h-4" />
            </span>
            <span className="text-sm font-bold tracking-tight">PULSE</span>
          </Link>

          {/* Center Frosted Meeting Pill + Matching Height New Pill */}
          <div className="hidden md:flex items-center gap-2.5">
            <form
              onSubmit={handleTopJoin}
              className="frost-pill h-12 px-2 pl-4 rounded-full flex items-center gap-1.5"
            >
              <Keyboard className="w-4 h-4 text-[#3d3969] dark:text-amber-400 shrink-0" />
              <input
                type="text"
                value={topRoomCode}
                onChange={(e) => setTopRoomCode(e.target.value)}
                placeholder="Enter meeting code or link"
                aria-label="Meeting code or link"
                className="w-40 lg:w-48 bg-transparent text-sm font-medium text-[#1a1932] dark:text-slate-100 placeholder-[#585c7e] dark:placeholder-slate-400 focus:outline-none px-1.5"
              />

              <span className="w-px h-5 bg-[#1a1932]/15 dark:bg-white/15 shrink-0" />

              <button
                type="submit"
                disabled={!topRoomCode.trim()}
                className="pulse-btn-primary h-9 px-4 text-xs shrink-0"
              >
                <span>Join</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={handleNewMeeting}
              disabled={creatingMeeting}
              className="frost-pill pulse-btn-ghost h-12 px-5 shrink-0"
              title="Start a new instant meeting"
            >
              {creatingMeeting ? (
                <span className="w-4 h-4 border-2 border-t-transparent border-current rounded-full animate-spin" />
              ) : (
                <Plus className="w-4 h-4 text-[#3d3969] dark:text-amber-400" />
              )}
              <span>New Meeting</span>
            </button>
          </div>

          {/* Right Auth Pill */}
          <div className="frost-pill h-12 p-1.5 rounded-full flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="lg:hidden pulse-btn-icon w-9 h-9"
              title={isDark ? 'Switch to Day' : 'Switch to Night'}
              aria-label={isDark ? 'Switch to Day' : 'Switch to Night'}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            {token ? (
              <Link
                to="/dashboard"
                className="pulse-btn-primary h-9 px-4 text-xs"
              >
                Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="pulse-btn-ghost h-9 px-3.5"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="pulse-btn-primary h-9 px-4 text-xs"
                >
                  Join Free
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </header>

        {/* Main Hero Composition */}
        <div className="relative z-10 max-w-7xl mx-auto w-full flex-1 flex items-center py-6 pointer-events-none">
          {/* Left Floating Vertical Icon Rail with generous spacing & persistent labels */}
          <aside
            aria-label="Section navigation"
            className="hidden lg:flex flex-col items-center gap-2 frost-pill py-3 px-2 rounded-2xl mr-8 self-center pointer-events-auto"
          >
            {/* Top 5 Navigation Buttons with shared animated sliding active pill */}
            <div className="relative flex flex-col items-center gap-2">
              <span
                aria-hidden="true"
                style={{
                  transform: `translateY(${activeRail * 60}px)`,
                  transition: 'transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
                className="pointer-events-none absolute top-0 left-0 w-16 h-[52px] rounded-full bg-white dark:bg-amber-400/20 dark:ring-1 dark:ring-amber-300/45 shadow-sm"
              />

              {[
                {
                  label: 'Home',
                  icon: HomeIcon,
                  action: () => {
                    setActiveRail(0);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  },
                },
                {
                  label: 'Video',
                  icon: Video,
                  action: () => {
                    setActiveRail(1);
                    setTimeout(() => scrollToFeatureStep(0), 110);
                  },
                },
                {
                  label: 'Canvas',
                  icon: Clipboard,
                  action: () => {
                    setActiveRail(2);
                    setTimeout(() => scrollToFeatureStep(1), 110);
                  },
                },
                {
                  label: 'Polls',
                  icon: BarChart2,
                  action: () => {
                    setActiveRail(3);
                    setTimeout(() => scrollToFeatureStep(2), 110);
                  },
                },
                {
                  label: 'Files',
                  icon: FileText,
                  action: () => {
                    setActiveRail(4);
                    setTimeout(() => scrollToFeatureStep(3), 110);
                  },
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                const isActive = activeRail === idx;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.action}
                    className={`pulse-btn-icon relative z-10 w-16 h-[52px] flex-col gap-0.5 text-xs ${
                      isActive
                        ? 'text-[#1a1932] dark:text-amber-400'
                        : 'text-[#585c7e] dark:text-slate-400'
                    }`}
                    aria-label={item.label}
                    aria-current={isActive ? 'location' : undefined}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-xs font-semibold leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <span className="w-8 h-px bg-[#1a1932]/12 dark:bg-white/15 my-1" />

            {/* Settings button */}
            <button
              type="button"
              onClick={() => navigate(token ? '/profile' : '/login')}
              className="pulse-btn-icon w-16 h-[52px] flex-col gap-0.5 text-xs"
              aria-label="Profile & Settings"
            >
              <Settings className="w-4 h-4" />
              <span className="text-xs font-semibold leading-none">Prefs</span>
            </button>

            {/* Day / Night toggle */}
            <button
              type="button"
              onClick={handleThemeToggle}
              className={`pulse-btn-icon w-16 h-[52px] flex-col gap-0.5 text-xs ${
                isDark
                  ? 'bg-amber-400/20 text-amber-400 dark:text-amber-400 ring-1 ring-amber-300/40'
                  : 'text-[#585c7e]'
              }`}
              aria-label={isDark ? 'Switch to Day' : 'Switch to Night'}
            >
              <span
                className={`inline-flex transition-transform duration-500 ${
                  themeSpin ? 'rotate-[360deg] scale-110' : 'rotate-0 scale-100'
                }`}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </span>
              <span className="text-xs font-semibold leading-none">{isDark ? 'Day' : 'Night'}</span>
            </button>
          </aside>

          {/* Hero Text + Floating Cards */}
          <div className="flex-1 flex flex-col justify-between gap-10 lg:min-h-[72vh] py-4">
            {/* Upper-Left Headline */}
            <div
              className={`max-w-2xl space-y-4 pt-4 lg:pt-8 transition-all duration-700 delay-100 ease-out ${
                introDone ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-7'
              }`}
            >
              <div className="flex items-center gap-3 text-xs font-semibold tracking-wider text-white dark:text-amber-400 drop-shadow-sm transition-colors duration-500">
                <span>Real-Time Collaboration</span>
                <span className="w-12 h-px bg-white/60 dark:bg-amber-400/50 transition-colors duration-500" />
              </div>

              <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.08] drop-shadow-[0_4px_24px_rgba(32,34,64,0.3)] dark:drop-shadow-[0_6px_28px_rgba(0,0,0,0.55)]">
                Meet Together.
                <br />
                Live on{' '}
                <span className="text-amber-300 dark:text-amber-400">
                  PULSE!
                </span>
              </h1>

              <p className="text-white dark:text-slate-200 text-base leading-relaxed max-w-md drop-shadow-sm transition-colors duration-500">
                Crystal-clear video calls, collaborative canvas, live polls, and secure file sharing crafted in one calm workspace.
              </p>
            </div>

            {/* Bottom Floating Dual Cards */}
            <div
              className={`grid grid-cols-1 md:grid-cols-2 lg:flex lg:items-end lg:justify-between gap-5 pt-4 transition-all duration-700 delay-200 ease-out ${
                introDone ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
              }`}
            >
              {/* Bottom-Left Solid Frosted Card */}
              <div className="frost-card rounded-2xl p-6 sm:p-7 w-full lg:max-w-[360px] space-y-5 pointer-events-auto">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-[#1a1932] dark:text-slate-100 leading-tight transition-colors duration-500">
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
                    aria-label="Enter meeting code"
                    className="flex-1 min-w-0 bg-transparent text-sm text-[#1a1932] dark:text-slate-100 placeholder-[#585c7e] dark:placeholder-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="pulse-btn-primary h-9 px-4 text-xs shrink-0"
                    title="Join or Start Meeting"
                  >
                    <span>Join</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex -space-x-2">
                    <img
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80"
                      alt="Team member"
                      className="w-10 h-10 rounded-lg object-cover border-2 border-white dark:border-[#18223d] shadow-sm transition-colors duration-500"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80"
                      alt="Team member"
                      className="w-10 h-10 rounded-lg object-cover border-2 border-white dark:border-[#18223d] shadow-sm transition-colors duration-500"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80"
                      alt="Team member"
                      className="w-10 h-10 rounded-lg object-cover border-2 border-white dark:border-[#18223d] shadow-sm transition-colors duration-500"
                    />
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-[#1a1932] dark:text-slate-100 leading-none transition-colors duration-500">
                      HD Video
                    </div>
                    <div className="text-xs font-medium text-[#585c7e] dark:text-slate-400 mt-1 transition-colors duration-500">
                      Synced &amp; Secured
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom-Right Translucent Glass Mini Calendar Card (calmed density, preserved yellow theme) */}
              <div className="frost-card-tinted rounded-2xl p-4 w-full lg:w-[330px] text-[#1a1932] dark:text-slate-100 flex flex-col gap-2 shrink-0 pointer-events-auto">
                {/* Month Header */}
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1a1932]/10 dark:border-white/15">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#3d3969] text-white dark:bg-amber-400 dark:text-[#11172a] shadow-sm">
                    <CalendarIcon className="w-3.5 h-3.5" />
                    <h3 className="text-xs font-bold tracking-tight leading-none">
                      {calMonth.toLocaleDateString([], { month: 'long', year: 'numeric' })}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                      }
                      className="pulse-btn-icon w-7 h-7"
                      title="Previous month"
                      aria-label="Previous month"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                      }
                      className="pulse-btn-icon w-7 h-7"
                      title="Next month"
                      aria-label="Next month"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Weekday Strip */}
                <div className="grid grid-cols-7 text-center">
                  {WEEKDAYS.map((day, idx) => (
                    <span
                      key={idx}
                      className="text-xs font-semibold text-[#585c7e] dark:text-slate-400 leading-none py-0.5"
                    >
                      {day}
                    </span>
                  ))}
                </div>

                {/* Clean Days Grid */}
                <div className="grid grid-cols-7 gap-y-0.5 text-center">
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
                        aria-label={date.toDateString()}
                        aria-pressed={isSelected}
                        className={`pulse-btn-day ${
                          isToday
                            ? 'bg-[#3d3969] text-white dark:bg-amber-400 dark:text-[#11172a] font-bold shadow-sm'
                            : isSelected
                            ? 'bg-[#3d3969]/15 dark:bg-white/20 text-[#1a1932] dark:text-slate-100'
                            : inMonth
                            ? 'text-[#1a1932] dark:text-slate-100 hover:bg-[#1a1932]/10 dark:hover:bg-white/10'
                            : 'text-[#585c7e]/50 dark:text-slate-500 hover:bg-[#1a1932]/10 dark:hover:bg-white/10'
                        }`}
                      >
                        {date.getDate()}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Date Footer */}
                <div className="flex items-center justify-between pt-2 border-t border-[#1a1932]/10 dark:border-white/15 text-xs">
                  <span className="font-semibold text-[#3d3969] dark:text-amber-400">
                    {isSameDay(selectedDate, today) ? 'Today · ' : ''}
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
                      className="pulse-btn-ghost px-2 py-0.5 text-[#3d3969] dark:text-amber-400"
                    >
                      Today
                    </button>
                  ) : (
                    <span className="font-medium text-[#585c7e] dark:text-slate-400">
                      No events
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <HomeShowcaseSections token={token} onWatchFilm={() => setShowFilm(true)} />
      <PromoVideoModal open={showFilm} onClose={() => setShowFilm(false)} />
    </div>
  );
};

export default Home;
