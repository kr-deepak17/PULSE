import React from 'react';
import { ShieldCheck, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const WaitingRoom = ({ active, meetingId, hostName }) => {
  const navigate = useNavigate();

  if (!active) return null;

  return (
    <div className="fixed inset-0 bg-[#eef1fa] dark:bg-[#050811] flex flex-col items-center justify-center text-[#1a1932] dark:text-white z-50 p-6 overflow-hidden transition-colors duration-500">
      {/* Subtle architectural hairline grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.06] dark:opacity-[0.045]"
        style={{
          backgroundImage:
            'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full bg-indigo-400/20 dark:bg-amber-400/10 blur-[120px] animate-pulse-slow"
      />

      <div className="relative max-w-md w-full rounded-2xl border border-[#1a1932]/15 dark:border-white/10 bg-white/90 dark:bg-[#090d1a]/85 backdrop-blur-xl p-8 sm:p-10 space-y-7 animate-fade-in shadow-xl dark:shadow-none">
        <div className="flex items-center justify-between border-b border-[#1a1932]/12 dark:border-white/10 pb-4">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#3d3969] dark:text-amber-400 font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3d3969] dark:bg-amber-400 animate-ping" />
            Lobby // Awaiting Admittance
          </div>
          <ShieldCheck className="w-4 h-4 text-[#3d3969] dark:text-amber-400" />
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-black tracking-tight text-[#1a1932] dark:text-white">Waiting for host.</h2>
          <p className="text-[#585c7e] dark:text-slate-400 text-xs leading-relaxed">
            Meeting room code{' '}
            <span className="font-mono font-bold text-[#3d3969] dark:text-amber-300 border-b border-[#3d3969]/40 dark:border-amber-400/40 pb-0.5 select-all">
              {meetingId}
            </span>{' '}
            requires host approval before stream connection.
          </p>
          <p className="font-mono text-[10px] uppercase tracking-widest text-[#6c7094] dark:text-slate-500 pt-1">
            Host: <span className="text-[#1a1932] dark:text-slate-200 font-bold">{hostName || 'Organizer'}</span>
          </p>
        </div>

        {/* Orbital spinner */}
        <div className="flex items-center gap-4 border-y border-[#1a1932]/10 dark:border-white/[0.08] py-4">
          <div className="relative w-8 h-8 shrink-0">
            <div className="absolute inset-0 rounded-full border border-[#1a1932]/15 dark:border-white/10" />
            <div className="absolute inset-0 rounded-full border-t-2 border-[#3d3969] dark:border-amber-400 animate-spin" />
            <div className="absolute inset-1.5 rounded-full border-b border-indigo-400 dark:border-sky-400/70 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.6s' }} />
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#585c7e] dark:text-slate-400">
            <p className="text-[#1a1932] dark:text-white font-bold">Hold on the line</p>
            <p className="text-[#6c7094] dark:text-slate-500 mt-0.5">Waiting for host to let you in...</p>
          </div>
        </div>

        <button
          onClick={() => navigate('/dashboard')}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500 text-red-600 dark:text-red-300 hover:text-white text-[11px] font-mono uppercase tracking-[0.18em] font-bold transition-all duration-200"
        >
          <LogOut className="w-3.5 h-3.5" />
          Leave Queue
        </button>
      </div>
    </div>
  );
};

export default WaitingRoom;
