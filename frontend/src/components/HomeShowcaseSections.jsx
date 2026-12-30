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
  Play,
  Sparkles,
  FileText,
  MessageSquare,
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
    id: 'ai',
    num: '05',
    label: 'AI Recap & Q&A',
    caption: 'Voice-to-text transcript · Auto-saved meeting summaries · Ask AI anything from your call.',
  },
];

const DEMO_PARTICIPANTS = [
  {
    name: 'Karan',
    role: 'HOST',
    img: '/demo-karan.jpg?v=3',
    pos: '50% 24%',
  },
  {
    name: 'Orry',
    role: 'LIVE',
    img: '/demo-orry.jpg?v=3',
    pos: '50% 24%',
  },
  {
    name: 'Samay',
    role: 'LIVE',
    img: '/demo-samay.jpg?v=3',
    pos: '50% 24%',
  },
  {
    name: 'Anaya',
    role: 'LIVE',
    img: '/demo-anaya.jpg?v=3',
    pos: '50% 24%',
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
  { value: '05', label: 'Tools in one meeting room', sub: 'Video · Canvas · Polls · Files · AI' },
  { value: '00', label: 'Extensions required', sub: 'Runs natively in any browser' },
];

const MARQUEE_ITEMS = [
  'Meet Together.',
  'Live on PULSE!',
  'HD Video Calls',
  'Collaborative Canvas',
  'Live Polls',
  'No 60-Min Limit',
  'Direct File Share',
];

const HomeShowcaseSections = ({ token, onWatchFilm }) => {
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
  const [aiDemoTab, setAiDemoTab] = useState('summary'); // 'summary' | 'transcript' | 'ask'
  const [aiDemoQ, setAiDemoQ] = useState(0);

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
      sheenRef.current.style.background = `radial-gradient(520px circle at ${(nx * 100).toFixed(1)}% ${(ny * 100).toFixed(1)}%, rgba(98,93,245,0.12), transparent 60%)`;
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
          PAGE 2: STICKY SCROLL-STEPPED LOOM STAGE (Steps 01 → 05 on scroll!)
          ==================================================================== */}
      <section
        id="pulse-features"
        ref={trackRef}
        style={{ height: `${TABS.length * 55}vh` }}
        className="relative bg-[#F7F6FE] dark:bg-[#191030] text-[#2B1C50] dark:text-[#F4F3FF] transition-colors duration-700"
      >
        <div
          className="sticky top-0 h-screen flex flex-col justify-center py-6 sm:py-8 px-5 sm:px-8 lg:px-12 overflow-hidden"
          style={{ willChange: 'transform' }}
        >
          {/* Soft Loom lavender & blush radial wash */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-90 dark:opacity-100"
            style={{
              background:
                'radial-gradient(640px circle at 88% 18%, rgba(98,93,245,0.12), transparent 60%), radial-gradient(520px circle at 10% 88%, rgba(215,212,251,0.35), transparent 60%)',
            }}
          />

          <div
            ref={sec2Ref}
            className={`relative z-10 max-w-7xl mx-auto w-full space-y-5 lg:space-y-6 reveal-section ${
              sec2Visible ? 'is-visible' : ''
            }`}
          >
            {/* Editorial Header */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] border border-[#D7D4FB] dark:border-[#625DF5]/35 text-xs font-semibold text-[#625DF5] dark:text-[#C5C2FF]">
                  <span>01 · Inside the Meeting Room</span>
                  <span className="opacity-40">·</span>
                  <span>
                    Step {currentTab.num} of 0{TABS.length}
                  </span>
                </div>
                <h2 className="text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] text-[#2B1C50] dark:text-white">
                  Everything lives{' '}
                  <span className="text-[#625DF5] dark:text-[#9F9BFF]">on screen.</span>
                </h2>
              </div>
              <p className="text-sm text-[#5A5472] dark:text-[#B8B2D4] max-w-md leading-relaxed font-medium">
                {currentTab.caption}
              </p>
            </div>

            {/* Clean Loom Hairline Tab Strip with GPU-composited scaleX progress! */}
            <div
              role="tablist"
              aria-label="PULSE feature tour"
              className="relative border-b border-[#E4E1F4] dark:border-white/15 flex items-center gap-6 sm:gap-10 overflow-x-auto no-scrollbar"
            >
              <span
                ref={masterBarRef}
                aria-hidden="true"
                className="pointer-events-none hidden sm:block absolute left-0 right-0 bottom-[-1px] h-[2px] bg-[#625DF5]/25 origin-left"
                style={{ transform: 'scaleX(0)', willChange: 'transform' }}
              />
              {TABS.map((tab, idx) => {
                const active = idx === activeTab;
                const passed = idx < activeTab;
                return (
                  <button
                    key={tab.id}
                    id={`tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    aria-controls={`panel-${tab.id}`}
                    onClick={() => scrollToTab(idx)}
                    className={`relative rounded-none pb-3 pt-1 whitespace-nowrap inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#625DF5] ${
                      active
                        ? 'text-[#2B1C50] dark:text-white'
                        : passed
                        ? 'text-[#625DF5] dark:text-[#A5A1FF]'
                        : 'text-[#5A5472] dark:text-[#9A93B8] hover:text-[#2B1C50] dark:hover:text-white'
                    }`}
                  >
                    <span
                      className={`text-xs font-bold ${
                        active || passed ? 'text-[#625DF5] dark:text-[#A5A1FF]' : ''
                      }`}
                    >
                      {tab.num}
                    </span>
                    <span className="text-sm font-bold tracking-tight">
                      {tab.label}
                    </span>

                    <span className="absolute left-0 right-0 bottom-[-1px] h-[2.5px] overflow-hidden rounded-full">
                      <span
                        ref={(el) => {
                          barRefs.current[idx] = el;
                        }}
                        className="block w-full h-full bg-[#625DF5] origin-left"
                        style={{ transform: 'scaleX(0)', willChange: 'transform' }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Crisp Loom Rounded-[28px] 3D Perspective Live Viewport */}
            <div
              ref={stageRef}
              onMouseMove={handleStageMove}
              onMouseLeave={handleStageLeave}
              style={{
                transform: 'perspective(1500px) rotateX(0deg) rotateY(0deg)',
                willChange: 'transform',
              }}
              className="relative w-full h-[58vh] min-h-[400px] max-h-[540px] rounded-[28px] border border-[#E4E1F4] dark:border-white/12 bg-white dark:bg-[#1F143B] shadow-[0_28px_72px_rgba(43,28,80,0.10)] dark:shadow-[0_28px_80px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden"
            >
            <div
              ref={sheenRef}
              className="pointer-events-none absolute inset-0 z-30 opacity-60 dark:opacity-45"
            />

            {/* Minimal Loom browser-window top bar */}
            <div className="relative z-20 flex items-center justify-between px-5 sm:px-7 py-3 bg-[#FAF9FF] dark:bg-[#18102F] border-b border-[#E4E1F4] dark:border-white/10 text-xs font-semibold text-[#5A5472] dark:text-[#B8B2D4] shrink-0">
              <div className="flex items-center gap-3">
                <span className="hidden sm:flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B6B]/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFD166]/85" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#06D6A0]/80" />
                </span>
                <span>Meeting Room · {currentTab.label}</span>
              </div>
              <span className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Sync
              </span>
            </div>

            {/* Stacked GPU-composited Scene Deck */}
            <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
              {/* PANEL 01: VIDEO */}
              <div
                id="panel-video"
                role="tabpanel"
                aria-labelledby="tab-video"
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
                  <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 grid-rows-4 sm:grid-rows-2 gap-1.5 p-2 bg-[#F4F3FF] dark:bg-[#150D29]">
                    {DEMO_PARTICIPANTS.map((person, idx) => {
                      const speaking = idx === activeSpeaker && !(idx === 0 && demoMuted);
                      const camOff = idx === 0 && demoCamOff;
                      return (
                        <div
                          key={person.name}
                          className={`relative min-h-0 rounded-2xl bg-[#1F143B] overflow-hidden group transition-all ${
                            speaking ? 'ring-2 ring-[#625DF5]' : ''
                          }`}
                        >
                          {camOff ? (
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#1F143B] text-white">
                              <span className="w-12 h-12 rounded-full bg-[#625DF5] flex items-center justify-center text-lg font-bold">
                                KJ
                              </span>
                              <span className="text-xs font-medium text-[#C5BFE2]">
                                Camera Off
                              </span>
                            </div>
                          ) : (
                            <>
                              <img
                                src={person.img}
                                alt={person.name}
                                style={{ objectPosition: person.pos || '50% 25%' }}
                                className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#150D29]/75 via-transparent to-[#150D29]/15" />
                            </>
                          )}

                          {/* Active speaker indicator bar */}
                          <div
                            className={`absolute inset-x-0 bottom-0 h-[3px] transition-all duration-300 ${
                              speaking ? 'bg-[#625DF5] opacity-100' : 'opacity-0'
                            }`}
                          />

                          {/* Top-left participant pill */}
                          <div className="absolute top-3 left-3 flex items-center gap-2 text-xs font-semibold text-white bg-[#150D29]/65 px-3 py-1 rounded-full backdrop-blur-md">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                speaking ? 'bg-emerald-400 animate-pulse' : 'bg-white/50'
                              }`}
                            />
                            {person.name}
                            <span className={person.role === 'HOST' ? 'text-[#C5C2FF]' : 'text-white/75'}>
                              · {person.role === 'HOST' ? 'Host' : 'Live'}
                            </span>
                          </div>

                          {idx === 0 && demoHand && (
                            <div className="absolute top-3 right-3 text-xs font-bold px-2.5 py-1 rounded-full bg-[#625DF5] text-white shadow-md">
                              Hand Raised
                            </div>
                          )}

                          <div className="absolute bottom-3 right-3 w-7 h-7 rounded-full bg-[#150D29]/65 backdrop-blur-md flex items-center justify-center text-white">
                            {idx === 0 && demoMuted ? (
                              <MicOff className="w-3.5 h-3.5 text-rose-400" />
                            ) : (
                              <Mic className="w-3.5 h-3.5 text-white" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Clean Loom control strip */}
                  <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-3 bg-white dark:bg-[#1F143B] border-t border-[#E4E1F4] dark:border-white/10">
                    <span className="text-xs font-medium text-[#5A5472] dark:text-[#B8B2D4]">
                      4 People · HD Video Call · Interactive Demo
                    </span>
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setDemoMuted((m) => !m)}
                        className={`pulse-btn-ghost px-3 py-1.5 ${
                          demoMuted ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' : ''
                        }`}
                      >
                        {demoMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        {demoMuted ? 'Unmute' : 'Mute'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDemoCamOff((c) => !c)}
                        className={`pulse-btn-ghost px-3 py-1.5 ${
                          demoCamOff ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' : ''
                        }`}
                      >
                        {demoCamOff ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                        {demoCamOff ? 'Cam On' : 'Cam Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDemoHand((h) => !h)}
                        className={`pulse-btn-ghost px-3 py-1.5 ${
                          demoHand ? 'bg-[#625DF5] text-white dark:bg-[#625DF5] dark:text-white' : ''
                        }`}
                      >
                        {demoHand ? 'Lower Hand' : 'Raise Hand'}
                      </button>
                      <span className="hidden sm:flex items-center gap-1.5 text-xs text-[#5A5472] dark:text-[#B8B2D4] px-2">
                        <Monitor className="w-4 h-4" /> Share
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 px-2 font-bold">
                        <PhoneOff className="w-4 h-4" /> End
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* PANEL 02: CANVAS */}
              <div
                id="panel-canvas"
                role="tabpanel"
                aria-labelledby="tab-canvas"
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
                <div className="relative flex-1 min-h-0 bg-[#FAF9FF] dark:bg-[#150D29] overflow-hidden">
                  <div
                    className="absolute inset-0 opacity-65 dark:opacity-25"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(98,93,245,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(98,93,245,0.12) 1px, transparent 1px)',
                      backgroundSize: '42px 42px',
                    }}
                  />

                  <svg viewBox="0 0 900 420" preserveAspectRatio="xMidYMid meet" className="relative z-10 w-full h-full">
                    <path
                      pathLength="1"
                      d="M 80 310 C 190 95, 340 360, 480 185 S 710 90, 825 235"
                      fill="none"
                      stroke="#625DF5"
                      strokeWidth="5"
                      strokeLinecap="round"
                      className="animate-draw-line"
                    />

                    <g className="animate-drag-circle">
                      <rect
                        x="230"
                        y="110"
                        width="136"
                        height="136"
                        fill="none"
                        stroke="#625DF5"
                        strokeWidth="1.8"
                        strokeDasharray="6 5"
                        rx="12"
                      />
                      <circle
                        cx="298"
                        cy="178"
                        r="50"
                        fill="rgba(98, 93, 245, 0.16)"
                        stroke="#625DF5"
                        strokeWidth="4"
                      />
                    </g>

                    <rect
                      x="595"
                      y="225"
                      width="190"
                      height="96"
                      rx="18"
                      fill="rgba(239, 240, 255, 0.9)"
                      stroke="#625DF5"
                      strokeWidth="3"
                    />
                    <text
                      x="690"
                      y="279"
                      textAnchor="middle"
                      fontSize="18"
                      fontWeight="700"
                      className="fill-[#2B1C50]"
                    >
                      Architecture Flow
                    </text>
                  </svg>

                  <div className="absolute bottom-5 left-5 text-xs font-medium text-[#5A5472] dark:text-[#B8B2D4]">
                    Select &amp; Move · 1-Step Undo · Synced Across Reloads
                  </div>
                  <div className="absolute bottom-5 right-5 flex items-center gap-2 text-xs font-bold px-3.5 py-1.5 rounded-full border border-[#D7D4FB] dark:border-[#625DF5]/40 bg-white dark:bg-[#2B1C50] text-[#625DF5] dark:text-[#C5C2FF] shadow-sm">
                    <PenTool className="w-3.5 h-3.5" />
                    Deepak is drawing...
                  </div>
                </div>
              </div>

              {/* PANEL 03: POLLS */}
              <div
                id="panel-polls"
                role="tabpanel"
                aria-labelledby="tab-polls"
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
                <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 gap-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h3 className="text-2xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
                      Which meeting experience feels faster?
                    </h3>
                    <span className="text-xs font-semibold flex items-center gap-2 px-3 py-1 rounded-full bg-[#FBE8E4] dark:bg-rose-500/20 text-rose-600 dark:text-rose-300">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                      Click any row to vote
                    </span>
                  </div>

                  <div className="space-y-3">
                    {[
                      { label: 'PULSE — all-in-one meeting room', bar: 'bg-[#625DF5]' },
                      { label: 'Google Meet + 4 extra tabs', bar: 'bg-[#C5C2DF] dark:bg-white/25' },
                      { label: 'Desktop video apps', bar: 'bg-[#A5A1FF] dark:bg-[#625DF5]/60' },
                    ].map((opt, idx) => {
                      const pct = totalVotes > 0 ? Math.round((pollVotes[idx] / totalVotes) * 100) : 0;
                      const picked = pollChoice === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleVote(idx)}
                          className={`w-full rounded-2xl p-4 flex flex-col gap-2.5 text-left border transition-all ${
                            picked
                              ? 'bg-[#EFF0FF] dark:bg-[#2B1C50] border-[#625DF5]/50 shadow-sm'
                              : 'bg-[#FAF9FF] dark:bg-white/[0.03] border-[#E4E1F4] dark:border-white/10 hover:border-[#625DF5]/35'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-4">
                            <span className="text-base font-bold text-[#2B1C50] dark:text-white flex items-center gap-2">
                              {picked && (
                                <Check className="w-4 h-4 text-[#625DF5] dark:text-[#A5A1FF]" />
                              )}
                              {opt.label}
                            </span>
                            <span className="text-2xl font-extrabold tracking-tight tabular-nums text-[#2B1C50] dark:text-white">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#E4E1F4] dark:bg-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ease-out ${opt.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-xs font-medium text-[#5A5472] dark:text-[#B8B2D4]">
                    {totalVotes} Live Votes · Synced across all participants
                  </div>
                </div>
              </div>

              {/* PANEL 04: FILES */}
              <div
                id="panel-files"
                role="tabpanel"
                aria-labelledby="tab-files"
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
                <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 gap-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h3 className="text-2xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">
                      Shared meeting ledger
                    </h3>
                    <span className="text-xs px-3 py-1 rounded-full bg-[#E6F4EC] dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold">
                      Unsafe Files Blocked
                    </span>
                  </div>

                  <div className="divide-y divide-[#E4E1F4] dark:divide-white/10 rounded-2xl border border-[#E4E1F4] dark:border-white/10 bg-[#FAF9FF] dark:bg-[#150D29]/60 overflow-hidden">
                    {[
                      { name: 'Q4_Product_Deck.pdf', type: 'PDF', size: '2.4 MB', state: 'Exact Format' },
                      { name: 'PULSE_Launch_Reel.mp4', type: 'MP4', size: '7.8 MB', state: 'Ready' },
                      { name: 'Sprint_Notes.docx', type: 'DOCX', size: '380 KB', state: 'Uploading' },
                    ].map((f) => (
                      <div
                        key={f.name}
                        className="px-5 py-4 grid grid-cols-12 items-center gap-3 hover:bg-[#EFF0FF]/60 dark:hover:bg-white/[0.03] transition"
                      >
                        <span className="col-span-2 sm:col-span-1 text-[11px] font-bold px-2 py-1 rounded-lg bg-[#EFF0FF] dark:bg-[#625DF5]/20 text-[#625DF5] dark:text-[#C5C2FF] text-center">
                          {f.type}
                        </span>
                        <div className="col-span-6 sm:col-span-6">
                          <div className="text-sm sm:text-base font-bold text-[#2B1C50] dark:text-white truncate">{f.name}</div>
                          {f.state === 'Uploading' && (
                            <div className="h-1.5 w-full rounded-full bg-[#E4E1F4] dark:bg-white/10 mt-2 overflow-hidden">
                              <div className="h-full rounded-full bg-[#625DF5] animate-progress-loop" />
                            </div>
                          )}
                        </div>
                        <span className="col-span-2 text-xs text-[#5A5472] dark:text-[#B8B2D4] hidden sm:block">
                          {f.size}
                        </span>
                        <span className="col-span-4 sm:col-span-3 flex items-center justify-end gap-2 text-xs font-bold">
                          <span className={f.state === 'Uploading' ? 'text-[#625DF5] dark:text-[#A5A1FF]' : 'text-emerald-600 dark:text-emerald-400'}>
                            {f.state}
                          </span>
                          <Download className="w-3.5 h-3.5 text-[#5A5472] dark:text-[#B8B2D4]" />
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="text-xs font-medium text-[#5A5472] dark:text-[#B8B2D4]">
                    Private Secure Download · Original Filename Preserved
                  </div>
                </div>
              </div>

              {/* PANEL 05: AI RECAP & Q&A */}
              <div
                id="panel-ai"
                role="tabpanel"
                aria-labelledby="tab-ai"
                aria-hidden={activeTab !== 4}
                style={{ willChange: 'transform, opacity' }}
                className={`absolute inset-0 flex flex-col transition-[opacity,transform] duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeTab === 4
                    ? 'opacity-100 translate-y-0 scale-100 z-10'
                    : 'opacity-0 translate-y-7 scale-[0.985] pointer-events-none z-0'
                }`}
              >
                <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 gap-5 min-h-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-[#EFF0FF] dark:bg-[#625DF5]/25 text-[#625DF5] dark:text-[#C5C2FF] flex items-center justify-center">
                        <Sparkles className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white leading-tight">
                          Voice AI Recap &amp; Ask AI
                        </h3>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#EFF0FF] dark:bg-white/[0.06] border border-[#D7D4FB] dark:border-white/10">
                      {[
                        { id: 'summary', label: 'Summary', Icon: FileText },
                        { id: 'transcript', label: 'Transcript', Icon: Mic },
                        { id: 'ask', label: 'Ask AI', Icon: MessageSquare },
                      ].map(({ id, label, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setAiDemoTab(id)}
                          className={`inline-flex items-center gap-1.5 rounded-full text-xs font-semibold px-3.5 py-1.5 transition ${
                            aiDemoTab === id
                              ? 'bg-[#625DF5] text-white shadow-sm'
                              : 'text-[#5A5472] dark:text-[#B8B2D4] hover:text-[#2B1C50] dark:hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-[#E4E1F4] dark:border-white/10 bg-[#FAF9FF] dark:bg-[#150D29]/65 p-5 sm:p-6">
                    {aiDemoTab === 'summary' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                        <div className="space-y-2.5">
                          <div className="text-xs font-bold uppercase tracking-wider text-[#625DF5] dark:text-[#A5A1FF]">
                            Quick Summary
                          </div>
                          <p className="text-[#433B5E] dark:text-[#D5D0EA] leading-relaxed">
                            Team finalized the launch checklist, agreed on shipping the new mobile layout Friday, and assigned recap notes to stay saved until manually deleted.
                          </p>
                          <div className="pt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                            <span className="px-2.5 py-1 rounded-full bg-[#E6F4EC] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                              Auto-saved after call
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-[#EFF0FF] text-[#625DF5] dark:bg-[#625DF5]/20 dark:text-[#C5C2FF]">
                              Download .txt
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            Action Items
                          </div>
                          <ul className="space-y-2 text-xs sm:text-sm text-[#433B5E] dark:text-[#D5D0EA]">
                            <li className="flex items-start gap-2">
                              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              <span><strong>Karan:</strong> Share final launch deck before 5 PM.</span>
                            </li>
                            <li className="flex items-start gap-2">
                              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              <span><strong>Samay:</strong> Push UI polish &amp; test on mobile.</span>
                            </li>
                            <li className="flex items-start gap-2">
                              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              <span><strong>Anaya:</strong> Review poll results &amp; share invite links.</span>
                            </li>
                          </ul>
                        </div>
                      </div>
                    )}

                    {aiDemoTab === 'transcript' && (
                      <div className="space-y-3 text-xs sm:text-sm">
                        {[
                          { t: '00:12', name: 'Karan', msg: 'Let’s lock Friday for the rollout and keep the summary saved in Workspace.' },
                          { t: '00:28', name: 'Orry', msg: 'Poll is already live — looks like mobile layout wins by a huge margin.' },
                          { t: '00:44', name: 'Samay', msg: 'Done, I’ll finish the mobile test pass tonight and upload the report.' },
                          { t: '01:02', name: 'Anaya', msg: 'Perfect! I’ll send the recap and links right after this call wraps up.' },
                        ].map((row) => (
                          <div key={row.t} className="flex items-start gap-3">
                            <span className="text-[11px] font-bold tabular-nums text-[#8E87AB] dark:text-[#9A93B8] pt-0.5 shrink-0">
                              {row.t}
                            </span>
                            <p className="text-[#433B5E] dark:text-[#D5D0EA]">
                              <strong className="text-[#2B1C50] dark:text-white">{row.name}:</strong> {row.msg}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {aiDemoTab === 'ask' && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                          {[
                            { q: 'What did we decide?', a: 'The team agreed to launch on Friday, go with the new mobile layout, and keep the meeting summary auto-saved until manually deleted.' },
                            { q: 'Who owns the next steps?', a: 'Karan shares the launch deck by 5 PM, Samay tests on mobile tonight, and Anaya shares poll results & invite links.' },
                            { q: 'Any pending files?', a: 'Samay will upload the mobile test report after finishing tonight’s pass.' },
                          ].map((item, idx) => (
                            <button
                              key={item.q}
                              type="button"
                              onClick={() => setAiDemoQ(idx)}
                              className={`rounded-full text-xs font-semibold px-3.5 py-1.5 border transition ${
                                aiDemoQ === idx
                                  ? 'bg-[#EFF0FF] dark:bg-[#625DF5]/25 border-[#625DF5] text-[#625DF5] dark:text-[#C5C2FF]'
                                  : 'bg-white dark:bg-white/5 border-[#E4E1F4] dark:border-white/10 text-[#5A5472] dark:text-[#B8B2D4]'
                              }`}
                            >
                              {item.q}
                            </button>
                          ))}
                        </div>

                        <div className="rounded-xl bg-white dark:bg-[#1F143B] border border-[#E4E1F4] dark:border-white/10 p-4 space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#625DF5] dark:text-[#A5A1FF]">
                            PULSE AI · Grounded in transcript
                          </div>
                          <p className="text-sm text-[#2B1C50] dark:text-[#F4F3FF] leading-relaxed">
                            {[
                              'The team agreed to launch on Friday, go with the new mobile layout, and keep the meeting summary auto-saved until manually deleted.',
                              'Karan shares the launch deck by 5 PM, Samay tests on mobile tonight, and Anaya shares poll results & invite links.',
                              'Samay will upload the mobile test report after finishing tonight’s pass.',
                            ][aiDemoQ]}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="text-xs font-medium text-[#5A5472] dark:text-[#B8B2D4]">
                    Only 1 person needs to record · Saved for everyone · Manual delete only
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          PAGE 3: LOOM DEEP PLUM STATS + WHITE COMPARISON + PASTEL BANDS + FILM
          ==================================================================== */}
      <section
        id="pulse-compare"
        className="relative flex flex-col justify-between pt-20 overflow-hidden bg-[#FFFFFF] dark:bg-[#150D29] text-[#2B1C50] dark:text-[#F4F3FF] transition-colors duration-700"
      >
        <div className="max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 space-y-20 pb-20">
          {/* Iconic Loom Deep Plum Stats Card (#2B1C50) */}
          <div
            ref={statsRef}
            className={`rounded-[32px] bg-[#2B1C50] text-white px-8 sm:px-12 py-12 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/15 shadow-[0_28px_72px_rgba(43,28,80,0.22)] reveal-section ${
              statsVisible ? 'is-visible' : ''
            }`}
          >
            {STATS.map((s) => (
              <div key={s.label} className="py-6 md:py-0 md:px-10 first:md:pl-0 last:md:pr-0 space-y-2 text-center md:text-left">
                <div className="text-6xl font-extrabold tracking-tight text-white leading-none">
                  {s.value}
                </div>
                <div className="text-base font-bold pt-2 text-[#D7D4FB]">{s.label}</div>
                <div className="text-sm text-white/65">{s.sub}</div>
              </div>
            ))}
          </div>

          {/* Clean Loom Comparison Table Card */}
          <div
            ref={sec3Ref}
            className={`space-y-8 reveal-section ${sec3Visible ? 'is-visible' : ''}`}
          >
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#EFF0FF] dark:bg-[#2B1C50] border border-[#D7D4FB] dark:border-[#625DF5]/35 text-xs font-semibold text-[#625DF5] dark:text-[#C5C2FF]">
                02 · Google Meet vs. PULSE
              </div>
              <h2 className="text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] text-[#2B1C50] dark:text-white">
                Stop paying for{' '}
                <span className="text-[#625DF5] dark:text-[#9F9BFF]">4 extra tabs.</span>
              </h2>
              <p className="text-sm text-[#5A5472] dark:text-[#B8B2D4] font-medium">
                Direct feature comparison across the tools teams actually need in every call.
              </p>
            </div>

            <div className="loom-card overflow-hidden">
              <div className="hidden sm:grid grid-cols-12 gap-4 py-4 px-6 text-xs font-bold uppercase tracking-wider text-[#5A5472] dark:text-[#B8B2D4] bg-[#FAF9FF] dark:bg-[#18102F] border-b border-[#E4E1F4] dark:border-white/10">
                <div className="col-span-4">Feature</div>
                <div className="col-span-4">Google Meet</div>
                <div className="col-span-4 text-[#625DF5] dark:text-[#A5A1FF]">PULSE</div>
              </div>

              <div className="divide-y divide-[#E4E1F4] dark:divide-white/10">
                {COMPARE_ROWS.map((row) => (
                  <div
                    key={row.num}
                    className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-4 py-5 px-6 hover:bg-[#F7F6FE] dark:hover:bg-white/[0.03] transition"
                  >
                    <div className="sm:col-span-4 text-base font-bold text-[#2B1C50] dark:text-white">
                      {row.feature}
                    </div>
                    <div className="sm:col-span-4 text-sm text-[#5A5472] dark:text-[#9A93B8] flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#FBE8E4] dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                        <X className="w-3 h-3" />
                      </span>
                      <span className="line-through decoration-rose-400/60">{row.meet}</span>
                    </div>
                    <div className="sm:col-span-4 text-sm font-bold text-[#2B1C50] dark:text-white flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#E6F4EC] dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                      <span>{row.pulse}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Signature Loom Pastel 3-Pillar Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-[28px] p-7 bg-[#EFF0FF] dark:bg-[#2B1C50] border border-[#D7D4FB] dark:border-[#625DF5]/25 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#625DF5] dark:text-[#C5C2FF]">Async &amp; Live</div>
              <h3 className="text-xl font-extrabold text-[#2B1C50] dark:text-white">Built for focused rooms</h3>
              <p className="text-sm text-[#5A5472] dark:text-[#C5BFE2] leading-relaxed">
                Start calls with mic and camera off by default, pin speakers, and share HD screens with audio.
              </p>
            </div>
            <div className="rounded-[28px] p-7 bg-[#FBE8E4] dark:bg-[#331E36] border border-[#F5D0C8] dark:border-rose-400/20 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#C2415E] dark:text-rose-300">Smart Recap</div>
              <h3 className="text-xl font-extrabold text-[#2B1C50] dark:text-white">Catch Me Up &amp; Voice AI</h3>
              <p className="text-sm text-[#5A5472] dark:text-[#E2C8D0] leading-relaxed">
                Late joiners catch up in seconds with live voice transcripts, polls, files, and AI call summaries.
              </p>
            </div>
            <div className="rounded-[28px] p-7 bg-[#E6F4EC] dark:bg-[#192D30] border border-[#C6E8D5] dark:border-emerald-400/20 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Host Guard</div>
              <h3 className="text-xl font-extrabold text-[#2B1C50] dark:text-white">Private &amp; host-controlled</h3>
              <p className="text-sm text-[#5A5472] dark:text-[#BFE0D4] leading-relaxed">
                Approve once, kick out instantaneously, restrict, or block anyone from your room in one click.
              </p>
            </div>
          </div>

          {/* Clickable 60-Second Promo Film Showcase — Loom Dark Plum Media Band */}
          <div
            id="pulse-film"
            className="rounded-[36px] bg-[#2B1C50] text-white px-6 sm:px-12 py-14 space-y-8 shadow-[0_32px_80px_rgba(43,28,80,0.24)]"
          >
            <div className="space-y-3 text-center max-w-2xl mx-auto">
              <div className="inline-flex items-center px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-[#D7D4FB]">
                03 · Product Film
              </div>
              <h2 className="text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] text-white">
                See PULSE in{' '}
                <span className="text-[#A5A1FF]">60 seconds.</span>
              </h2>
              <p className="text-sm sm:text-base text-white/70">
                Click anywhere on the preview to watch the full promo film with sound.
              </p>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={onWatchFilm}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onWatchFilm?.();
                }
              }}
              aria-label="Play 60-second PULSE promo film"
              className="group relative block w-full max-w-4xl mx-auto aspect-video rounded-[24px] overflow-hidden border border-white/15 bg-[#150D29] shadow-[0_24px_60px_rgba(0,0,0,0.45)] cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#625DF5]/60 text-left"
            >
              <img
                src="/pulse-promo-poster.jpg"
                alt="PULSE Collaborative Canvas preview from the 60-second product film"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#150D29]/80 via-[#150D29]/20 to-transparent transition-opacity duration-300 group-hover:opacity-90" />

              <span className="absolute inset-0 flex items-center justify-center">
                <span className="w-20 h-20 rounded-full bg-[#625DF5] text-white shadow-[0_0_0_10px_rgba(98,93,245,0.28),0_20px_48px_rgba(0,0,0,0.4)] flex items-center justify-center transition-transform duration-300 group-hover:scale-110">
                  <Play className="w-8 h-8 fill-current ml-1" />
                </span>
              </span>

              <span className="absolute bottom-5 left-5 right-5 flex items-center justify-between gap-4 text-xs font-semibold text-white">
                <span className="px-3.5 py-1.5 rounded-full bg-[#150D29]/75 border border-white/15 backdrop-blur-md">
                  PULSE Official Film · 01:00
                </span>
                <span className="px-3.5 py-1.5 rounded-full bg-[#625DF5] text-white shadow-sm">
                  Click to Play
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Full-Bleed Kinetic Marquee Band */}
        <div className="relative py-7 border-y border-[#E4E1F4] dark:border-white/10 bg-[#FAF9FF] dark:bg-[#191030] overflow-hidden select-none">
          <div className="animate-marquee items-center gap-12">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
              <span
                key={idx}
                className={`text-4xl lg:text-5xl font-extrabold tracking-tight whitespace-nowrap pr-12 ${
                  idx % 2 === 1
                    ? 'text-[#625DF5] dark:text-[#9F9BFF]'
                    : 'text-[#D7D4FB] dark:text-white/20'
                }`}
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* Signature Loom Floating White CTA Card inside Deep Plum Band + Clean Footer */}
        <div className="bg-[#2B1C50] pt-16 pb-10 px-5 sm:px-8 lg:px-12">
          <div
            ref={ctaRef}
            className={`max-w-6xl mx-auto rounded-[32px] bg-white dark:bg-[#1F143B] border border-white/10 px-8 sm:px-14 py-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8 shadow-[0_28px_72px_rgba(0,0,0,0.3)] reveal-section ${
              ctaVisible ? 'is-visible' : ''
            }`}
          >
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#625DF5] dark:text-[#A5A1FF]">
                Ready When You Are
              </div>
              <h3 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] text-[#2B1C50] dark:text-white leading-[1.06]">
                PULSE works{' '}
                <span className="text-[#625DF5] dark:text-[#9F9BFF]">wherever you do.</span>
              </h3>
              <p className="text-sm sm:text-base text-[#5A5472] dark:text-[#B8B2D4]">
                Google Meet? Check your PULSE — unlimited rooms, zero downloads.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate(token ? '/dashboard' : '/register')}
                className="pulse-btn-primary h-12 px-8"
              >
                {token ? 'Open Workspace' : 'Start Free Meeting'}
                <ArrowUpRight className="w-4 h-4" />
              </button>
              {!token && (
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="pulse-btn-ghost h-12 px-6 text-sm"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>

          <footer className="max-w-6xl mx-auto pt-10 mt-10 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/70">
            <div className="flex items-center gap-2 font-bold text-white">
              <span className="w-6 h-6 rounded-full bg-[#625DF5] flex items-center justify-center">
                <Video className="w-3.5 h-3.5" />
              </span>
              <span>PULSE</span>
              <span className="font-normal text-white/55">· &copy; {new Date().getFullYear()}</span>
            </div>
            <div className="flex items-center gap-4">
              <a href="/privacy" className="hover:text-white transition">Privacy Policy</a>
              <a href="/terms" className="hover:text-white transition">Terms</a>
              <span>Built by Deepak Kumar</span>
            </div>
          </footer>
        </div>
      </section>
    </>
  );
};

export default HomeShowcaseSections;
