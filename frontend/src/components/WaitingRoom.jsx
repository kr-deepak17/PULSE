import React from 'react';
import { ShieldCheck, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const WaitingRoom = ({ active, meetingId, hostName }) => {
  const navigate = useNavigate();

  if (!active) return null;

  return (
    <div className="fixed inset-0 bg-[#050811] flex flex-col items-center justify-center text-white z-50 p-6 overflow-hidden">
      {/* Subtle architectural hairline grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full bg-amber-400/10 blur-[120px] animate-pulse-slow"
      />

      <div className="relative max-w-md w-full border border-white/10 bg-[#090d1a]/85 backdrop-blur-xl p-8 sm:p-10 space-y-7 animate-fade-in">
        {/* Corner hairlines */}
        <span className="absolute -top-px -left-px w-4 h-4 border-t-2 border-l-2 border-amber-400" />
        <span className="absolute -bottom-px -right-px w-4 h-4 border-b-2 border-r-2 border-amber-400" />

        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-amber-400">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
            Lobby // Awaiting Admittance
          </div>
          <ShieldCheck className="w-4 h-4 text-amber-400" />
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-black tracking-tight text-white">Waiting for host.</h2>
          <p className="text-slate-400 text-xs leading-relaxed">
            Room code{' '}
            <span className="font-mono font-bold text-amber-300 border-b border-amber-400/40 pb-0.5 select-all">
              {meetingId}
            </span>{' '}
            requires host approval before stream connection.
          </p>
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500 pt-1">
            Host: <span className="text-slate-200">{hostName || 'Organizer'}</span>
          </p>
        </div>

        {/* Orbital spinner */}
        <div className="flex items-center gap-4 border-y border-white/[0.08] py-4">
          <div className="relative w-8 h-8 shrink-0">
            <div className="absolute inset-0 rounded-full border border-white/10" />
            <div className="absolute inset-0 rounded-full border-t-2 border-amber-400 animate-spin" />
            <div className="absolute inset-1.5 rounded-full border-b border-sky-400/70 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.6s' }} />
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">
            <p className="text-white">Hold on the line</p>
            <p className="text-slate-500 mt-0.5">Socket handshake standing by...</p>
          </div>
        </div>

        <button
          onClick={() => navigate('/dashboard')}
          className="w-full flex items-center justify-center gap-2 py-3 border border-red-500/40 bg-red-500/10 hover:bg-red-500 text-red-300 hover:text-white text-[11px] font-mono uppercase tracking-[0.18em] font-bold transition-all duration-200"
        >
          <LogOut className="w-3.5 h-3.5" />
          Leave Queue
        </button>
      </div>
    </div>
  );
};

export default WaitingRoom;
