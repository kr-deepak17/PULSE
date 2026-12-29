import React from 'react';
import { ShieldCheck, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const WaitingRoom = ({ active, meetingId, hostName }) => {
  const navigate = useNavigate();

  if (!active) return null;

  return (
    <div className="fixed inset-0 bg-[#F7F6FE] dark:bg-[#150D29] flex flex-col items-center justify-center text-[#2B1C50] dark:text-white z-50 p-6 overflow-hidden transition-colors duration-500">
      {/* Subtle lavender drafting grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.07] dark:opacity-[0.05]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #625DF5 1px, transparent 1px), linear-gradient(to bottom, #625DF5 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full bg-[#625DF5]/15 blur-[120px] animate-pulse-slow"
      />

      <div className="relative max-w-md w-full loom-card p-8 sm:p-10 space-y-7 animate-fade-in">
        <div className="flex items-center justify-between border-b border-[#E4E1F4] dark:border-white/10 pb-4">
          <div className="flex items-center gap-2 text-xs font-bold text-[#625DF5] dark:text-[#A5A1FF]">
            <span className="w-2 h-2 rounded-full bg-[#625DF5] animate-ping" />
            Lobby · Awaiting Admittance
          </div>
          <ShieldCheck className="w-4 h-4 text-[#625DF5] dark:text-[#A5A1FF]" />
        </div>

        <div className="space-y-3">
          <h2 className="text-3xl font-extrabold tracking-tight text-[#2B1C50] dark:text-white">Waiting for host.</h2>
          <p className="text-[#5A5472] dark:text-[#B8B2D4] text-sm leading-relaxed">
            Meeting room code{' '}
            <span className="font-mono font-bold text-[#625DF5] dark:text-[#C5C2FF] bg-[#EFF0FF] dark:bg-[#2B1C50] px-2 py-0.5 rounded-lg select-all">
              {meetingId}
            </span>{' '}
            requires host approval before stream connection.
          </p>
          <p className="text-xs text-[#5A5472] dark:text-[#9A93B8] pt-1">
            Host: <span className="text-[#2B1C50] dark:text-white font-bold">{hostName || 'Organizer'}</span>
          </p>
        </div>

        {/* Orbital spinner */}
        <div className="flex items-center gap-4 border-y border-[#E4E1F4] dark:border-white/10 py-4">
          <div className="relative w-9 h-9 shrink-0">
            <div className="absolute inset-0 rounded-full border-2 border-[#EFF0FF] dark:border-white/10" />
            <div className="absolute inset-0 rounded-full border-t-2 border-[#625DF5] animate-spin" />
            <div className="absolute inset-1.5 rounded-full border-b-2 border-[#A5A1FF] animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.6s' }} />
          </div>
          <div className="text-xs text-[#5A5472] dark:text-[#B8B2D4]">
            <p className="text-[#2B1C50] dark:text-white font-bold">Hold on the line</p>
            <p className="mt-0.5">Waiting for host to let you in...</p>
          </div>
        </div>

        <button
          onClick={() => navigate('/dashboard')}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-full border border-[#F5D0C8] dark:border-rose-500/40 bg-[#FBE8E4] dark:bg-rose-500/15 hover:bg-rose-500 text-rose-600 dark:text-rose-300 hover:text-white text-xs font-bold transition-all duration-200"
        >
          <LogOut className="w-3.5 h-3.5" />
          Leave Queue
        </button>
      </div>
    </div>
  );
};

export default WaitingRoom;
