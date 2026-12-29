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
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#150D29] text-[#2B1C50] dark:text-[#F4F3FF] flex flex-col selection:bg-[#625DF5] selection:text-white overflow-x-clip transition-colors duration-700">
      <PulseIntroLoader onComplete={() => setIntroDone(true)} />

      {/* Full-bleed Loom Lavender / Deep Plum Hero Canvas */}
      <div className="relative min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-8 overflow-hidden">
        {/* Smooth Loom Day Soft Lavender Gradient */}
        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background:
              'radial-gradient(circle at 76% 42%, rgba(98, 93, 245, 0.16) 0%, rgba(215, 212, 251, 0.42) 34%, transparent 66%), radial-gradient(circle at 14% 18%, rgba(251, 232, 228, 0.65) 0%, transparent 45%), linear-gradient(155deg, #FFFFFF 0%, #F4F3FF 52%, #E8E5FD 100%)',
          }}
        />
        {/* Smooth Loom Night Deep Plum Gradient */}
        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(circle at 76% 44%, rgba(98, 93, 245, 0.28) 0%, rgba(43, 28, 80, 0.45) 38%, transparent 68%), linear-gradient(145deg, #150D29 0%, #1E133A 50%, #2B1C50 100%)',
          }}
        />

        {/* Subtle Global Horizon Fade */}
        <div
          className={`absolute inset-x-0 bottom-0 h-40 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background:
              'linear-gradient(to top, rgba(247, 246, 254, 0.96) 0%, rgba(247, 246, 254, 0.35) 60%, transparent 100%)',
          }}
        />
        <div
          className={`absolute inset-x-0 bottom-0 h-44 pointer-events-none transition-opacity duration-700 ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'linear-gradient(to top, rgba(21, 13, 41, 0.96) 0%, rgba(21, 13, 41, 0.4) 58%, transparent 100%)',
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
            className="frost-pill h-11 sm:h-12 px-3 sm:px-4 rounded-full flex items-center gap-2 sm:gap-2.5 text-[#2B1C50] dark:text-white hover:bg-white dark:hover:bg-[#2B1C50] transition shrink-0"
          >
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#625DF5] text-white flex items-center justify-center shadow-[0_0_0_3px_rgba(98,93,245,0.18)]">
              <Video className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
            <span className="text-sm sm:text-[15px] font-bold tracking-tight">PULSE</span>
          </Link>

          {/* Center Frosted Meeting Pill + Matching Height New Pill */}
          <div className="hidden md:flex items-center gap-2.5">
            <form
              onSubmit={handleTopJoin}
              className="frost-pill h-12 px-2 pl-4 rounded-full flex items-center gap-1.5"
            >
              <Keyboard className="w-4 h-4 text-[#625DF5] dark:text-[#A5A1FF] shrink-0" />
              <input
                type="text"
                value={topRoomCode}
                onChange={(e) => setTopRoomCode(e.target.value)}
                placeholder="Enter meeting code or link"
                aria-label="Meeting code or link"
                className="w-40 lg:w-48 bg-transparent text-sm font-medium text-[#2B1C50] dark:text-white placeholder-[#8E87AB] dark:placeholder-[#9A93B8] focus:outline-none px-1.5"
              />

              <span className="w-px h-5 bg-[#E4E1F4] dark:bg-white/15 shrink-0" />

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
              className="pulse-btn-ghost h-12 px-5 text-xs shrink-0 border border-[#D7D4FB] dark:border-white/10"
              title="Start a new instant meeting"
            >
              {creatingMeeting ? (
                <span className="w-4 h-4 border-2 border-t-transparent border-current rounded-full animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>New Meeting</span>
            </button>
          </div>

          {/* Right Auth Pill */}
          <div className="frost-pill h-11 sm:h-12 p-1 sm:p-1.5 rounded-full flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="lg:hidden pulse-btn-icon w-8 h-8 sm:w-9 sm:h-9"
              title={isDark ? 'Switch to Day' : 'Switch to Night'}
              aria-label={isDark ? 'Switch to Day' : 'Switch to Night'}
            >
              {isDark ? <Sun className="w-4 h-4 text-[#A5A1FF]" /> : <Moon className="w-4 h-4" />}
            </button>
            {token ? (
              <Link
                to="/dashboard"
                className="pulse-btn-primary h-8 sm:h-9 px-3 sm:px-4 text-xs"
              >
                Dashboard
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 hidden sm:inline" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="pulse-btn-ghost h-8 sm:h-9 px-2.5 sm:px-4 whitespace-nowrap"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="pulse-btn-primary h-8 sm:h-9 px-3 sm:px-4 text-xs whitespace-nowrap"
                >
                  <span>Join Free</span>
                  <ArrowRight className="w-4 h-4 hidden sm:inline" />
                </Link>
              </>
            )}
          </div>
        </header>

        {/* Main Hero Composition */}
        <div className="relative z-10 max-w-7xl mx-auto w-full flex-1 flex items-center py-6 pointer-events-none min-w-0">
          {/* Left Floating Vertical Icon Rail with generous spacing & persistent labels */}
          <aside
            aria-label="Section navigation"
            className="hidden lg:flex flex-col items-center gap-2 frost-pill py-3 px-2 rounded-3xl mr-8 self-center pointer-events-auto"
          >
            {/* Top 5 Navigation Buttons with shared animated sliding active pill */}
            <div className="relative flex flex-col items-center gap-2">
              <span
                aria-hidden="true"
                style={{
                  transform: `translateY(${activeRail * 60}px)`,
                  transition: 'transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
                className="pointer-events-none absolute top-0 left-0 w-16 h-[52px] rounded-2xl bg-[#EFF0FF] dark:bg-[#625DF5]/25 ring-1 ring-[#D7D4FB] dark:ring-[#625DF5]/45 shadow-sm"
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
                    className={`pulse-btn-icon relative z-10 w-16 h-[52px] rounded-2xl flex-col gap-0.5 text-xs hover:bg-transparent ${
                      isActive
                        ? 'text-[#625DF5] dark:text-[#C5C2FF]'
                        : 'text-[#5A5472] dark:text-[#A9A2C8]'
                    }`}
                    aria-label={item.label}
                    aria-current={isActive ? 'location' : undefined}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[11px] font-semibold leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <span className="w-8 h-px bg-[#E4E1F4] dark:bg-white/15 my-1" />

            {/* Settings button */}
            <button
              type="button"
              onClick={() => navigate(token ? '/profile' : '/login')}
              className="pulse-btn-icon w-16 h-[52px] rounded-2xl flex-col gap-0.5 text-xs"
              aria-label="Profile & Settings"
            >
              <Settings className="w-4 h-4" />
              <span className="text-[11px] font-semibold leading-none">Prefs</span>
            </button>

            {/* Day / Night toggle */}
            <button
              type="button"
              onClick={handleThemeToggle}
              className={`pulse-btn-icon w-16 h-[52px] rounded-2xl flex-col gap-0.5 text-xs ${
                isDark
                  ? 'bg-[#625DF5]/20 text-[#C5C2FF] ring-1 ring-[#625DF5]/40'
                  : 'text-[#5A5472]'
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
              <span className="text-[11px] font-semibold leading-none">{isDark ? 'Day' : 'Night'}</span>
            </button>
          </aside>

          {/* Hero Text + Floating Cards */}
          <div className="flex-1 min-w-0 flex flex-col justify-between gap-10 lg:min-h-[72vh] py-4">
            {/* Upper-Left Headline */}
            <div
              className={`max-w-2xl space-y-5 pt-4 lg:pt-8 transition-all duration-700 delay-100 ease-out ${
                introDone ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-7'
              }`}
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] border border-[#D7D4FB] dark:border-[#625DF5]/35 text-xs font-semibold text-[#625DF5] dark:text-[#C5C2FF] shadow-sm">
                <span className="w-2 h-2 rounded-full bg-[#625DF5] animate-pulse" />
                <span>Real-Time Video &amp; Collaboration</span>
              </div>

              <h1 className="text-[40px] sm:text-5xl lg:text-[64px] font-extrabold tracking-[-0.035em] text-[#2B1C50] dark:text-white leading-[1.03]">
                Meet Together.
                <br />
                Live on{' '}
                <span className="text-[#625DF5] dark:text-[#9F9BFF]">
                  PULSE!
                </span>
              </h1>

              <p className="text-[#5A5472] dark:text-[#C5BFE2] text-base lg:text-lg leading-relaxed max-w-md font-medium">
                Crystal-clear video calls, collaborative canvas, live polls, and secure file sharing crafted in one calm workspace.
              </p>
            </div>

            {/* Bottom Floating Dual Cards */}
            <div
              className={`grid grid-cols-1 md:grid-cols-2 lg:flex lg:items-end lg:justify-between gap-5 pt-4 transition-all duration-700 delay-200 ease-out ${
                introDone ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
              }`}
            >
              {/* Bottom-Left Solid Loom Card */}
              <div className="frost-card rounded-[28px] p-6 sm:p-7 w-full lg:max-w-[376px] space-y-5 pointer-events-auto">
                <div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white leading-tight">
                    Start Your
                    <br />
                    Live Meeting
                  </h2>
                </div>

                <form
                  onSubmit={handleQuickJoin}
                  className="flex items-center gap-2 bg-[#F7F6FE] dark:bg-[#150D29] border border-[#E4E1F4] dark:border-white/15 rounded-full p-1.5 pl-4 focus-within:border-[#625DF5] focus-within:ring-4 focus-within:ring-[#625DF5]/12 transition-all"
                >
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="Enter meeting code..."
                    aria-label="Enter meeting code"
                    className="flex-1 min-w-0 bg-transparent text-sm text-[#2B1C50] dark:text-white placeholder-[#8E87AB] dark:placeholder-[#8E87AB] focus:outline-none"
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
                  <div className="flex -space-x-2.5">
                    <img
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80"
                      alt="Team member"
                      className="w-10 h-10 rounded-full object-cover border-2 border-white dark:border-[#1F143B] shadow-sm"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80"
                      alt="Team member"
                      className="w-10 h-10 rounded-full object-cover border-2 border-white dark:border-[#1F143B] shadow-sm"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80"
                      alt="Team member"
                      className="w-10 h-10 rounded-full object-cover border-2 border-white dark:border-[#1F143B] shadow-sm"
                    />
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold text-[#2B1C50] dark:text-white leading-none">
                      HD Video
                    </div>
                    <div className="text-xs font-medium text-[#5A5472] dark:text-[#B8B2D4] mt-1">
                      Synced &amp; Secured
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom-Right Soft Lavender Mini Calendar Card */}
              <div className="frost-card-tinted rounded-[28px] p-5 w-full lg:w-[330px] text-[#2B1C50] dark:text-white flex flex-col gap-2 shrink-0 pointer-events-auto">
                {/* Month Header */}
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D7D4FB] dark:border-white/15">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#625DF5] text-white shadow-[0_4px_14px_rgba(98,93,245,0.28)]">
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
                      className="text-xs font-semibold text-[#5A5472] dark:text-[#B8B2D4] leading-none py-0.5"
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
                            ? 'bg-[#625DF5] text-white font-bold shadow-[0_4px_12px_rgba(98,93,245,0.3)]'
                            : isSelected
                            ? 'bg-[#625DF5]/18 dark:bg-white/20 text-[#2B1C50] dark:text-white'
                            : inMonth
                            ? 'text-[#2B1C50] dark:text-white hover:bg-[#625DF5]/12 dark:hover:bg-white/10'
                            : 'text-[#8E87AB]/55 dark:text-[#7E769F] hover:bg-[#625DF5]/10 dark:hover:bg-white/10'
                        }`}
                      >
                        {date.getDate()}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Date Footer */}
                <div className="flex items-center justify-between pt-2 border-t border-[#D7D4FB] dark:border-white/15 text-xs">
                  <span className="font-semibold text-[#625DF5] dark:text-[#C5C2FF]">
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
                      className="pulse-btn-ghost px-2.5 py-0.5 text-[#625DF5] dark:text-[#C5C2FF]"
                    >
                      Today
                    </button>
                  ) : (
                    <span className="font-medium text-[#5A5472] dark:text-[#B8B2D4]">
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
