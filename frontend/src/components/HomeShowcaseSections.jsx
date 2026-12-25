import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Monitor,
  PhoneOff,
  ArrowUpRight,
  Check,
  X,
  PenTool,
  Download,
} from 'lucide-react';

// Lightweight IntersectionObserver scroll-reveal hook
const useScrollReveal = (threshold = 0.14) => {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);

  return [ref, visible];
};

const TABS = [
  {
    id: 'video',
    num: '01',
    label: 'HD Video Call',
    caption: 'Crystal-clear HD video calls · Screen share · Reactions · Zero 60-min cutoff.',
  },
  {
    id: 'canvas',
    num: '02',
    label: 'Collaborative Canvas',
    caption: 'Grab & drag shapes · 1-step per-user undo · Live drawer indicator · Persisted.',
  },
  {
    id: 'polls',
    num: '03',
    label: 'Live Polls',
    caption: 'Launch instant voting inside the meeting room · Pulsing alerts · Synced across reconnects.',
  },
  {
    id: 'files',
    num: '04',
    label: 'File Sharing',
    caption: 'PDFs, decks, images & video · Exact original format download · Strict upload guard.',
  },
  {
    id: 'guard',
    num: '05',
    label: 'Host Guard',
    caption: 'Approve once · One-click Restrict, Block & Unblock · Private host-controlled access.',
  },
];

const DEMO_PARTICIPANTS = [
  {
    name: 'Deepak',
    role: 'HOST',
    img: 'https://images.unsplash.com/photo-1507591064344-4c6ce005b128?w=760&h=480&fit=crop&crop=faces&auto=format&q=80',
  },
  {
    name: 'Ashok',
    role: 'LIVE',
    img: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=760&h=420&fit=crop&crop=faces&auto=format&q=80',
  },
  {
    name: 'Krishna',
    role: 'LIVE',
    img: 'https://images.unsplash.com/photo-1556157382-97eda2d62296?w=760&h=420&fit=crop&crop=faces&auto=format&q=80',
  },
  {
    name: 'Nikhil',
    role: 'LIVE',
    img: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=760&h=420&fit=crop&crop=faces&auto=format&q=80',
  },
];

const COMPARE_ROWS = [
  { num: '01', feature: 'Group call duration', meet: '60-minute cutoff', pulse: 'No timer cutoff' },
  { num: '02', feature: 'Live whiteboard', meet: 'Jamboard discontinued', pulse: 'Collaborative canvas + per-user undo' },
  { num: '03', feature: 'Polls & alerts', meet: 'Paid add-on / extra tab', pulse: 'Built-in polls + unread beacon' },
  { num: '04', feature: 'File sharing', meet: '"Request access" links', pulse: 'Direct original-format download' },
  { num: '05', feature: 'Entry moderation', meet: 'Re-admit every rejoin', pulse: 'Approve once · Restrict · Block' },
];

const STATS = [
  { value: '∞', label: 'Group call minutes', sub: 'No forced 60-min disconnect' },
  { value: '05', label: 'Tools in one meeting room', sub: 'Video · Canvas · Polls · Files · Guard' },
  { value: '00', label: 'Extensions required', sub: 'Runs natively in any browser' },
];

const MARQUEE_ITEMS = [
  'MEET TOGETHER.',
  'LIVE ON PULSE!',
  'HD VIDEO CALLS',
  'COLLABORATIVE CANVAS',
  'LIVE POLLS',
  'ZERO 60-MIN LIMIT',
  'DIRECT FILE SHARE',
];

const HomeShowcaseSections = ({ token }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(0);
  const trackRef = useRef(null);
  const masterBarRef = useRef(null);
  const barRefs = useRef([]);

  // Live 3D mouse-tilt via direct DOM transform (ZERO React re-renders!)
  const stageRef = useRef(null);
  const sheenRef = useRef(null);

  // Interactive demo states
  const [demoMuted, setDemoMuted] = useState(false);
  const [demoCamOff, setDemoCamOff] = useState(false);
  const [demoHand, setDemoHand] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState(0);

  const [pollChoice, setPollChoice] = useState(0);
  const [pollVotes, setPollVotes] = useState([28, 7, 3]);
  const [guestStatus, setGuestStatus] = useState('approved'); // 'approved' | 'restricted' | 'blocked'

  const [sec2Ref, sec2Visible] = useScrollReveal(0.05);
  const [statsRef, statsVisible] = useScrollReveal(0.15);
  const [sec3Ref, sec3Visible] = useScrollReveal(0.12);
  const [ctaRef, ctaVisible] = useScrollReveal(0.15);

  useEffect(() => {
    const sp = setInterval(() => {
      setActiveSpeaker((prev) => (prev + 1) % DEMO_PARTICIPANTS.length);
    }, 2300);
    return () => clearInterval(sp);
  }, []);

  // Ultra-smooth GPU scroll stepping: ZERO React re-renders per scroll frame!
  // Only calls setActiveTab when the integer tab boundary (0..4) actually crosses.
  useEffect(() => {
    let rafId = null;

    const updateFromScroll = () => {
      rafId = null;
      const el = trackRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const totalScrollable = rect.height - window.innerHeight;
      if (totalScrollable <= 0) return;

      const clamped = Math.max(0, Math.min(1, -rect.top / totalScrollable));
      const scaled = clamped * TABS.length;
      const nextTab = Math.min(TABS.length - 1, Math.floor(scaled));

      // Update continuous master hairline directly on GPU compositor
      if (masterBarRef.current) {
        masterBarRef.current.style.transform = `scaleX(${clamped.toFixed(4)})`;
      }

      // Update each individual tab underline directly on GPU compositor
      for (let i = 0; i < TABS.length; i++) {
        const bar = barRefs.current[i];
        if (!bar) continue;
        const fill =
          i < nextTab
            ? 1
            : i > nextTab
            ? 0
            : nextTab === TABS.length - 1 && clamped >= 0.99
            ? 1
            : Math.max(0, Math.min(1, scaled - i));
        bar.style.transform = `scaleX(${fill.toFixed(4)})`;
      }

      setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateFromScroll);
      }
    };

    updateFromScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const scrollToTab = (idx) => {
    const el = trackRef.current;
    if (!el) {
      setActiveTab(idx);
      return;
    }
    const totalScrollable = el.offsetHeight - window.innerHeight;
    if (totalScrollable <= 0) {
      setActiveTab(idx);
      return;
    }
    const sectionTop = el.getBoundingClientRect().top + window.scrollY;
    const target = sectionTop + ((idx + 0.12) / TABS.length) * totalScrollable;
    window.scrollTo({ top: target, behavior: 'smooth' });
  };

  const handleStageMove = (e) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - ny) * 4.5;
    const ry = (nx - 0.5) * 5.5;
    el.style.transition = 'transform 0.12s cubic-bezier(0.22,1,0.36,1)';
    el.style.transform = `perspective(1500px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    if (sheenRef.current) {
      sheenRef.current.style.background = `radial-gradient(520px circle at ${(nx * 100).toFixed(1)}% ${(ny * 100).toFixed(1)}%, rgba(251,191,36,0.12), transparent 60%)`;
    }
  };

  const handleStageLeave = () => {
    if (stageRef.current) {
      stageRef.current.style.transition = 'transform 0.55s cubic-bezier(0.22,1,0.36,1)';
      stageRef.current.style.transform = 'perspective(1500px) rotateX(0deg) rotateY(0deg)';
    }
  };

  const handleVote = (idx) => {
    if (idx === pollChoice) return;
    setPollVotes((prev) => {
      const next = [...prev];
      next[pollChoice] = Math.max(0, next[pollChoice] - 1);
      next[idx] += 1;
      return next;
    });
    setPollChoice(idx);
  };

  const totalVotes = pollVotes.reduce((a, b) => a + b, 0);
  const currentTab = TABS[activeTab];

  return (
    <>
      {/* ====================================================================
          PAGE 2: STICKY SCROLL-STEPPED 3D STAGE (Steps 01 → 05 on scroll!)
          ==================================================================== */}
      <section
        id="pulse-features"
        ref={trackRef}
        style={{ height: `${TABS.length * 95}vh` }}
        className="relative bg-[#ebeef8] dark:bg-[#070c18] text-[#1a1932] dark:text-white transition-colors duration-700"
      >
        {/* Pinned Viewport (zero blur animation cost for locked 60/120fps) */}
        <div
          className="sticky top-0 h-screen flex flex-col justify-center py-6 sm:py-10 px-5 sm:px-8 lg:px-12 overflow-hidden"
          style={{ willChange: 'transform' }}
        >
          {/* Static soft radial glow (10x cheaper than animated CSS blur!) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-80 dark:opacity-100"
            style={{
              background:
                'radial-gradient(640px circle at 88% 18%, rgba(99,102,241,0.12), transparent 60%), radial-gradient(520px circle at 10% 88%, rgba(251,191,36,0.09), transparent 60%)',
            }}
          />

          <div
            ref={sec2Ref}
            className={`relative z-10 max-w-7xl mx-auto w-full space-y-6 lg:space-y-8 reveal-section ${
              sec2Visible ? 'is-visible' : ''
            }`}
          >
            {/* Editorial Monumental Header */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#4f4b86] dark:text-amber-300 flex items-center gap-3">
                  <span>01 / Inside the Meeting Room</span>
                  <span className="text-[#1a1932]/30 dark:text-white/25">·</span>
                  <span className="text-[#3d3969] dark:text-amber-400">
                    {currentTab.num} / 0{TABS.length}{' '}
                    {activeTab < TABS.length - 1 ? '— SCROLL TO STEP ↓' : '— SCROLL TO CONTINUE ↓'}
                  </span>
                </div>
                <h2 className="text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.035em] leading-[1.02]">
                  Everything lives{' '}
                  <span className="text-[#3d3969] dark:text-amber-400">on screen.</span>
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-[#585c7e] dark:text-slate-400 max-w-md leading-relaxed transition-opacity duration-300">
                {currentTab.caption}
              </p>
            </div>

            {/* Sharp Full-Width Hairline Tab Strip with GPU-composited scaleX progress! */}
            <div className="relative border-b border-[#1a1932]/15 dark:border-white/15 flex items-center gap-6 sm:gap-10 overflow-x-auto no-scrollbar">
              {/* Continuous master hairline sliding smoothly with scroll */}
              <span
                ref={masterBarRef}
                className="pointer-events-none hidden sm:block absolute left-0 right-0 bottom-[-1px] h-[1px] bg-[#3d3969]/35 dark:bg-amber-400/35 origin-left"
                style={{ transform: 'scaleX(0)', willChange: 'transform' }}
              />
              {TABS.map((tab, idx) => {
                const active = idx === activeTab;
                const passed = idx < activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => scrollToTab(idx)}
                    className={`relative pb-3.5 pt-1 whitespace-nowrap flex items-baseline gap-2 transition-colors duration-300 cursor-pointer ${
                      active
                        ? 'text-[#1a1932] dark:text-white'
                        : passed
                        ? 'text-[#3d3969]/75 dark:text-amber-300/75 hover:text-[#1a1932] dark:hover:text-white'
                        : 'text-[#6c7094] dark:text-slate-500 hover:text-[#1a1932] dark:hover:text-slate-200'
                    }`}
                  >
                    <span
                      className={`font-mono text-[10px] font-bold transition-colors duration-300 ${
                        active || passed ? 'text-[#3d3969] dark:text-amber-400' : 'opacity-70'
                      }`}
                    >
                      {tab.num}
                    </span>
                    <span className="text-xs sm:text-sm font-bold tracking-tight">
                      {tab.label}
                    </span>

                    {/* Direct-DOM GPU progress bar (NO width reflow, NO React re-renders!) */}
                    <span className="absolute left-0 right-0 bottom-[-1px] h-[2px] overflow-hidden">
                      <span
                        ref={(el) => {
                          barRefs.current[idx] = el;
                        }}
                        className="block w-full h-full bg-[#3d3969] dark:bg-amber-400 origin-left"
                        style={{ transform: 'scaleX(0)', willChange: 'transform' }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Borderless 3D Perspective Live Viewport (NO backdrop-blur lag!) */}
            <div
              ref={stageRef}
              onMouseMove={handleStageMove}
              onMouseLeave={handleStageLeave}
              style={{
                transform: 'perspective(1500px) rotateX(0deg) rotateY(0deg)',
                willChange: 'transform',
              }}
              className="relative w-full h-[58vh] min-h-[400px] max-h-[560px] rounded-2xl border border-[#1a1932]/15 dark:border-white/15 bg-white/95 dark:bg-[#091022] flex flex-col overflow-hidden"
            >
            {/* Dynamic cursor light sheen across the 3D plane (direct DOM ref!) */}
            <div
              ref={sheenRef}
              className="pointer-events-none absolute inset-0 z-30 opacity-60 dark:opacity-45"
            />

            {/* Minimal top telemetry bar */}
            <div className="relative z-20 flex items-center justify-between px-5 sm:px-7 py-3 border-b border-[#1a1932]/10 dark:border-white/10 font-mono text-[10px] tracking-[0.14em] uppercase text-[#5e6284] dark:text-slate-400 shrink-0">
              <span>PULSE://ROOM/{currentTab.id.toUpperCase()}</span>
              <span className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                <span className="w-1.5 h-1.5 bg-emerald-500 animate-pulse" />
                Live Sync
              </span>
            </div>

            {/* Stacked GPU-composited Scene Deck: ALL 5 panels stay mounted & cross-glide smoothly! */}
            <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
              {/* PANEL 01: VIDEO */}
              <div
                aria-hidden={activeTab !== 0}
                style={{ willChange: 'transform, opacity' }}
                className={`absolute inset-0 flex flex-col transition-[opacity,transform] duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeTab === 0
                    ? 'opacity-100 translate-y-0 scale-100 z-10'
                    : activeTab > 0
                    ? 'opacity-0 -translate-y-7 scale-[0.985] pointer-events-none z-0'
                    : 'opacity-0 translate-y-7 scale-[0.985] pointer-events-none z-0'
                }`}
              >
                <div className="flex-1 min-h-0 flex flex-col">
                  {/* Edge-to-edge 2x2 Video Wall (separated purely by 1px hairline!) */}
                  <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 grid-rows-4 sm:grid-rows-2 gap-px bg-[#1a1932]/15 dark:bg-white/12">
                    {DEMO_PARTICIPANTS.map((person, idx) => {
                      const speaking = idx === activeSpeaker && !(idx === 0 && demoMuted);
                      const camOff = idx === 0 && demoCamOff;
                      return (
                        <div
                          key={person.name}
                          className="relative min-h-0 bg-[#0e1528] overflow-hidden group"
                        >
                          {camOff ? (
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0c1324] text-slate-300">
                              <span className="font-mono text-2xl font-bold text-amber-400 tracking-widest">
                                DK
                              </span>
                              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
                                Camera Disabled
                              </span>
                            </div>
                          ) : (
                            <>
                              <img
                                src={person.img}
                                alt={person.name}
                                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/15" />
                            </>
                          )}

                          {/* Active speaker laser bar along bottom edge */}
                          <div
                            className={`absolute inset-x-0 bottom-0 h-[3px] transition-all duration-300 ${
                              speaking ? 'bg-emerald-400 opacity-100' : 'opacity-0'
                            }`}
                          />

                          {/* Top-left corner monospace label */}
                          <div className="absolute top-3 left-3 flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] uppercase text-white/95 bg-black/55 px-2.5 py-1 backdrop-blur-sm">
                            <span
                              className={`w-1.5 h-1.5 ${
                                speaking ? 'bg-emerald-400 animate-pulse' : 'bg-white/40'
                              }`}
                            />
                            {person.name}
                            <span className={person.role === 'HOST' ? 'text-amber-300' : 'text-white/55'}>
                              / {person.role}
                            </span>
                          </div>

                          {/* Raised hand tag */}
                          {idx === 0 && demoHand && (
                            <div className="absolute top-3 right-3 font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 bg-amber-400 text-[#0c1324]">
                              Hand Raised
                            </div>
                          )}

                          {/* Bottom-right mute icon */}
                          <div className="absolute bottom-3 right-3 w-7 h-7 bg-black/55 backdrop-blur-sm flex items-center justify-center text-white">
                            {idx === 0 && demoMuted ? (
                              <MicOff className="w-3.5 h-3.5 text-rose-400" />
                            ) : (
                              <Mic className="w-3.5 h-3.5 text-white/90" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Razor-sharp underline control strip */}
                  <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-3.5 border-t border-[#1a1932]/10 dark:border-white/10">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#5e6284] dark:text-slate-400">
                      04 People · HD Video Call · Interactive Demo →
                    </span>
                    <div className="flex items-center gap-5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setDemoMuted((m) => !m)}
                        className={`flex items-center gap-1.5 pb-0.5 border-b transition ${
                          demoMuted
                            ? 'text-rose-500 border-rose-500'
                            : 'text-[#1a1932] dark:text-white border-transparent hover:border-current'
                        }`}
                      >
                        {demoMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        {demoMuted ? 'Unmute' : 'Mute'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDemoCamOff((c) => !c)}
                        className={`flex items-center gap-1.5 pb-0.5 border-b transition ${
                          demoCamOff
                            ? 'text-rose-500 border-rose-500'
                            : 'text-[#1a1932] dark:text-white border-transparent hover:border-current'
                        }`}
                      >
                        {demoCamOff ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                        {demoCamOff ? 'Cam On' : 'Cam Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDemoHand((h) => !h)}
                        className={`flex items-center gap-1.5 pb-0.5 border-b transition ${
                          demoHand
                            ? 'text-amber-600 dark:text-amber-400 border-amber-400'
                            : 'text-[#1a1932] dark:text-white border-transparent hover:border-current'
                        }`}
                      >
                        ✋ {demoHand ? 'Lower' : 'Raise'}
                      </button>
                      <span className="hidden sm:flex items-center gap-1.5 text-[#5e6284] dark:text-slate-400">
                        <Monitor className="w-3.5 h-3.5" /> Share
                      </span>
                      <span className="flex items-center gap-1.5 text-rose-500">
                        <PhoneOff className="w-3.5 h-3.5" /> End
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* PANEL 02: CANVAS */}
              <div
                aria-hidden={activeTab !== 1}
                style={{ willChange: 'transform, opacity' }}
                className={`absolute inset-0 flex flex-col transition-[opacity,transform] duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeTab === 1
                    ? 'opacity-100 translate-y-0 scale-100 z-10'
                    : activeTab > 1
                    ? 'opacity-0 -translate-y-7 scale-[0.985] pointer-events-none z-0'
                    : 'opacity-0 translate-y-7 scale-[0.985] pointer-events-none z-0'
                }`}
              >
                <div className="relative flex-1 min-h-0 bg-[#f4f5fb] dark:bg-[#060b16] overflow-hidden">
                  {/* Architectural drafting grid */}
                  <div
                    className="absolute inset-0 opacity-50 dark:opacity-25"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(99,102,241,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.16) 1px, transparent 1px)',
                      backgroundSize: '42px 42px',
                    }}
                  />

                  <svg viewBox="0 0 900 420" preserveAspectRatio="xMidYMid meet" className="relative z-10 w-full h-full">
                    <path
                      pathLength="1"
                      d="M 80 310 C 190 95, 340 360, 480 185 S 710 90, 825 235"
                      fill="none"
                      stroke="#8b5cf6"
                      strokeWidth="5"
                      strokeLinecap="round"
                      className="animate-draw-line"
                    />

                    {/* Moveable shape with dashed selection frame */}
                    <g className="animate-drag-circle">
                      <rect
                        x="230"
                        y="110"
                        width="136"
                        height="136"
                        fill="none"
                        stroke="#3b82f6"
                        strokeWidth="1.8"
                        strokeDasharray="6 5"
                      />
                      <circle
                        cx="298"
                        cy="178"
                        r="50"
                        fill="rgba(251, 191, 36, 0.2)"
                        stroke="#f59e0b"
                        strokeWidth="4"
                      />
                    </g>

                    {/* Architectural node box */}
                    <rect
                      x="595"
                      y="225"
                      width="190"
                      height="96"
                      fill="rgba(99, 102, 241, 0.14)"
                      stroke="#6366f1"
                      strokeWidth="3"
                    />
                    <text
                      x="690"
                      y="279"
                      textAnchor="middle"
                      fontSize="18"
                      fontWeight="700"
                      className="fill-[#1a1932] dark:fill-slate-100"
                    >
                      Architecture Flow
                    </text>
                  </svg>

                  {/* Sharp corner live indicators */}
                  <div className="absolute bottom-5 left-5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#5e6284] dark:text-slate-400">
                    Select &amp; Move · 1-Step Undo · Synced Across Reloads
                  </div>
                  <div className="absolute bottom-5 right-5 flex items-center gap-2 font-mono text-[11px] font-bold px-3 py-1.5 rounded-lg border border-[#1a1932]/15 dark:border-amber-400/40 bg-white/90 dark:bg-[#0b1224]/95 text-[#1a1932] dark:text-amber-300">
                    <PenTool className="w-3.5 h-3.5" />
                    Deepak is drawing...
                  </div>
                </div>
              </div>

              {/* PANEL 03: POLLS */}
              <div
                aria-hidden={activeTab !== 2}
                style={{ willChange: 'transform, opacity' }}
                className={`absolute inset-0 flex flex-col transition-[opacity,transform] duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeTab === 2
                    ? 'opacity-100 translate-y-0 scale-100 z-10'
                    : activeTab > 2
                    ? 'opacity-0 -translate-y-7 scale-[0.985] pointer-events-none z-0'
                    : 'opacity-0 translate-y-7 scale-[0.985] pointer-events-none z-0'
                }`}
              >
                <div className="flex-1 flex flex-col justify-between p-7 sm:p-12 gap-8">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">
                      Which meeting experience feels faster?
                    </h3>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] flex items-center gap-2 text-rose-600 dark:text-amber-300">
                      <span className="w-2 h-2 bg-rose-500 animate-pulse" />
                      Click any row to vote
                    </span>
                  </div>

                  {/* Swiss giant-numeral hairline poll rows */}
                  <div className="divide-y divide-[#1a1932]/12 dark:divide-white/12 border-y border-[#1a1932]/12 dark:border-white/12">
                    {[
                      { label: 'PULSE — all-in-one meeting room', bar: 'bg-[#3d3969] dark:bg-amber-400' },
                      { label: 'Google Meet + 4 extra tabs', bar: 'bg-slate-400 dark:bg-slate-500' },
                      { label: 'Desktop video apps', bar: 'bg-indigo-400 dark:bg-indigo-500' },
                    ].map((opt, idx) => {
                      const pct = totalVotes > 0 ? Math.round((pollVotes[idx] / totalVotes) * 100) : 0;
                      const picked = pollChoice === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleVote(idx)}
                          className="w-full py-6 text-left group transition"
                        >
                          <div className="flex items-baseline justify-between gap-4 mb-3">
                            <span className="text-sm sm:text-base font-bold flex items-center gap-2.5 group-hover:translate-x-1 transition-transform">
                              {picked && (
                                <Check className="w-4 h-4 text-[#3d3969] dark:text-amber-400" />
                              )}
                              {opt.label}
                            </span>
                            <span className="font-mono text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-[3px] w-full bg-[#1a1932]/10 dark:bg-white/10">
                            <div
                              className={`h-full transition-all duration-500 ease-out ${opt.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5e6284] dark:text-slate-400">
                    {totalVotes} Live Votes · Persisted on Server &amp; Clients
                  </div>
                </div>
              </div>

              {/* PANEL 04: FILES */}
              <div
                aria-hidden={activeTab !== 3}
                style={{ willChange: 'transform, opacity' }}
                className={`absolute inset-0 flex flex-col transition-[opacity,transform] duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeTab === 3
                    ? 'opacity-100 translate-y-0 scale-100 z-10'
                    : activeTab > 3
                    ? 'opacity-0 -translate-y-7 scale-[0.985] pointer-events-none z-0'
                    : 'opacity-0 translate-y-7 scale-[0.985] pointer-events-none z-0'
                }`}
              >
                <div className="flex-1 flex flex-col justify-between p-7 sm:p-12 gap-8">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">
                      Shared meeting ledger
                    </h3>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400 font-bold">
                      Unsafe Files Blocked
                    </span>
                  </div>

                  <div className="divide-y divide-[#1a1932]/12 dark:divide-white/12 border-y border-[#1a1932]/12 dark:border-white/12">
                    {[
                      { name: 'Q4_Product_Deck.pdf', type: 'PDF', size: '2.4 MB', state: 'EXACT FORMAT' },
                      { name: 'PULSE_Launch_Reel.mp4', type: 'MP4', size: '7.8 MB', state: 'CLOUD READY' },
                      { name: 'Sprint_Notes.docx', type: 'DOCX', size: '380 KB', state: 'UPLOADING' },
                    ].map((f) => (
                      <div
                        key={f.name}
                        className="py-5 grid grid-cols-12 items-center gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition"
                      >
                        <span className="col-span-2 sm:col-span-1 font-mono text-[11px] font-bold text-[#3d3969] dark:text-amber-400">
                          {f.type}
                        </span>
                        <div className="col-span-6 sm:col-span-6">
                          <div className="text-sm sm:text-base font-bold truncate">{f.name}</div>
                          {f.state === 'UPLOADING' && (
                            <div className="h-[2px] w-full bg-[#1a1932]/10 dark:bg-white/10 mt-2">
                              <div className="h-full bg-[#3d3969] dark:bg-amber-400 animate-progress-loop" />
                            </div>
                          )}
                        </div>
                        <span className="col-span-2 font-mono text-xs text-[#5e6284] dark:text-slate-400 hidden sm:block">
                          {f.size}
                        </span>
                        <span className="col-span-4 sm:col-span-3 flex items-center justify-end gap-2 font-mono text-[10px] font-bold tracking-wider">
                          <span className={f.state === 'UPLOADING' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                            {f.state}
                          </span>
                          <Download className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5e6284] dark:text-slate-400">
                    Private Secure Download · Original Filename Preserved
                  </div>
                </div>
              </div>

              {/* PANEL 05: HOST GUARD */}
              <div
                aria-hidden={activeTab !== 4}
                style={{ willChange: 'transform, opacity' }}
                className={`absolute inset-0 flex flex-col transition-[opacity,transform] duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeTab === 4
                    ? 'opacity-100 translate-y-0 scale-100 z-10'
                    : 'opacity-0 translate-y-7 scale-[0.985] pointer-events-none z-0'
                }`}
              >
                <div className="flex-1 flex flex-col justify-between p-7 sm:p-12 gap-8">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">
                      Meeting room access &amp; host controls
                    </h3>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#5e6284] dark:text-slate-400">
                      Click Allow / Restrict / Block
                    </span>
                  </div>

                  <div className="divide-y divide-[#1a1932]/12 dark:divide-white/12 border-y border-[#1a1932]/12 dark:border-white/12">
                    <div className="py-5 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-base font-bold">Deepak Kumar</div>
                        <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#5e6284] dark:text-slate-400">
                          Verified Host · Meeting Owner
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#3d3969] dark:text-amber-400">
                        [ HOST ]
                      </span>
                    </div>

                    <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                      <div>
                        <div className="text-base font-bold flex items-center gap-3">
                          Krishna
                          <span
                            className={`font-mono text-[10px] font-bold uppercase tracking-[0.14em] ${
                              guestStatus === 'approved'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : guestStatus === 'restricted'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {guestStatus === 'approved'
                              ? '— APPROVED ONCE'
                              : guestStatus === 'restricted'
                              ? '— REQUIRES APPROVAL'
                              : '— BLOCKED'}
                          </span>
                        </div>
                        <div className="text-xs text-[#5e6284] dark:text-slate-400 mt-1">
                          {guestStatus === 'approved'
                            ? 'Can rejoin this meeting directly without waiting again.'
                            : guestStatus === 'restricted'
                            ? 'Approval revoked — must request host entry next time.'
                            : 'Permanently barred from re-entering until host unblocks.'}
                        </div>
                      </div>

                      <div className="flex items-center gap-5 font-mono text-xs font-bold uppercase tracking-wider shrink-0">
                        <button
                          type="button"
                          onClick={() => setGuestStatus('approved')}
                          className={`pb-1 border-b-2 transition ${
                            guestStatus === 'approved'
                              ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400'
                              : 'border-transparent text-[#6c7094] dark:text-slate-500 hover:text-emerald-500'
                          }`}
                        >
                          Allow
                        </button>
                        <button
                          type="button"
                          onClick={() => setGuestStatus('restricted')}
                          className={`pb-1 border-b-2 transition ${
                            guestStatus === 'restricted'
                              ? 'border-amber-400 text-amber-600 dark:text-amber-400'
                              : 'border-transparent text-[#6c7094] dark:text-slate-500 hover:text-amber-400'
                          }`}
                        >
                          Restrict
                        </button>
                        <button
                          type="button"
                          onClick={() => setGuestStatus('blocked')}
                          className={`pb-1 border-b-2 transition ${
                            guestStatus === 'blocked'
                              ? 'border-rose-500 text-rose-600 dark:text-rose-400'
                              : 'border-transparent text-[#6c7094] dark:text-slate-500 hover:text-rose-500'
                          }`}
                        >
                          Block
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5e6284] dark:text-slate-400">
                    Private Accounts · Host Controls · Safe Uploads · Always Protected
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          PAGE 3: SWISS METRIC STRIP + LEDGER COMPARISON + KINETIC MARQUEE CTA
          ==================================================================== */}
      <section
        id="pulse-compare"
        className="relative min-h-screen flex flex-col justify-between py-24 pb-10 overflow-hidden bg-[#e3e7f5] dark:bg-[#050914] text-[#1a1932] dark:text-white transition-colors duration-700"
      >
        {/* Subtle top hairline */}
        <div className="max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 space-y-24">
          {/* Oversized Metric Strip (open layout, vertical hairlines only) */}
          <div
            ref={statsRef}
            className={`grid grid-cols-1 md:grid-cols-3 border-y border-[#1a1932]/15 dark:border-white/15 divide-y md:divide-y-0 md:divide-x divide-[#1a1932]/15 dark:divide-white/15 reveal-section ${
              statsVisible ? 'is-visible' : ''
            }`}
          >
            {STATS.map((s) => (
              <div key={s.label} className="py-10 md:px-10 first:md:pl-0 last:md:pr-0 space-y-2">
                <div className="text-6xl sm:text-7xl font-bold tracking-[-0.05em] text-[#3d3969] dark:text-amber-400 leading-none">
                  {s.value}
                </div>
                <div className="text-sm font-bold pt-2">{s.label}</div>
                <div className="text-xs text-[#5e6284] dark:text-slate-400">{s.sub}</div>
              </div>
            ))}
          </div>

          {/* Open Hairline Comparison Ledger (NO rounded outer card!) */}
          <div
            ref={sec3Ref}
            className={`space-y-10 reveal-section ${sec3Visible ? 'is-visible' : ''}`}
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-3">
                <div className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#4f4b86] dark:text-amber-300">
                  02 / Google Meet vs. PULSE
                </div>
                <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.02]">
                  Stop paying for{' '}
                  <span className="text-[#3d3969] dark:text-amber-400">4 extra tabs.</span>
                </h2>
              </div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5e6284] dark:text-slate-400">
                Direct Feature Comparison
              </p>
            </div>

            <div className="border-t border-[#1a1932]/20 dark:border-white/20">
              {COMPARE_ROWS.map((row) => (
                <div
                  key={row.num}
                  className="grid grid-cols-12 items-center gap-4 py-6 border-b border-[#1a1932]/12 dark:border-white/12 hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition px-2"
                >
                  <span className="col-span-2 sm:col-span-1 font-mono text-[11px] font-bold text-[#6c7094] dark:text-slate-500">
                    {row.num}
                  </span>
                  <div className="col-span-10 sm:col-span-4 text-sm sm:text-base font-bold">
                    {row.feature}
                  </div>
                  <div className="col-span-6 sm:col-span-3 text-xs sm:text-sm text-[#6c7094] dark:text-slate-500 flex items-center gap-2">
                    <X className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span className="line-through decoration-rose-400/60">{row.meet}</span>
                  </div>
                  <div className="col-span-6 sm:col-span-4 text-xs sm:text-sm font-bold text-[#1a1932] dark:text-amber-300 flex items-center gap-2 sm:justify-end">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{row.pulse}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Full-Bleed Kinetic Marquee Band */}
        <div className="relative my-20 py-6 border-y border-[#1a1932]/12 dark:border-white/12 overflow-hidden select-none">
          <div className="animate-marquee items-center gap-12">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
              <span
                key={idx}
                className={`text-4xl sm:text-6xl font-bold tracking-[-0.04em] whitespace-nowrap pr-12 ${
                  idx % 2 === 1
                    ? 'text-[#3d3969] dark:text-amber-400'
                    : 'text-[#1a1932]/20 dark:text-white/20'
                }`}
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* Sharp Editorial Closing CTA */}
        <div
          ref={ctaRef}
          className={`max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 pb-12 flex flex-col lg:flex-row lg:items-end justify-between gap-8 reveal-section ${
            ctaVisible ? 'is-visible' : ''
          }`}
        >
          <div className="space-y-3">
            <div className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#4f4b86] dark:text-amber-300">
              Ready When You Are
            </div>
            <h3 className="text-4xl sm:text-6xl font-bold tracking-[-0.04em] leading-[1]">
              GOOGLE MEET?
              <br />
              CHECK YOUR <span className="text-[#3d3969] dark:text-amber-400">PULSE!</span>
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-6 shrink-0">
            <button
              type="button"
              onClick={() => navigate(token ? '/dashboard' : '/register')}
              className="group px-8 py-4 rounded-full bg-[#3d3969] hover:bg-[#2c2854] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-[#0c1324] text-sm font-bold transition flex items-center gap-2 hover:scale-[1.03]"
            >
              {token ? 'Open Workspace' : 'Start Free Meeting'}
              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
            {!token && (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="pb-1 border-b-2 border-[#1a1932]/40 dark:border-white/40 hover:border-[#3d3969] dark:hover:border-amber-400 text-sm font-bold transition"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Razor-Clean Single-Line Footer */}
        <footer className="max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 pt-8 border-t border-[#1a1932]/12 dark:border-white/12 flex flex-col sm:flex-row items-center justify-between gap-2 font-mono text-[11px] text-[#5e6284] dark:text-slate-400">
          <span>&copy; {new Date().getFullYear()} PULSE</span>
          <span>Built by Deepak Kumar</span>
        </footer>
      </section>
    </>
  );
};

export default HomeShowcaseSections;
