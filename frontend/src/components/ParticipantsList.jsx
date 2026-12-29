import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Mic, MicOff, Video, VideoOff, Star, Lock, Ban, ShieldCheck, Pin, PinOff, UserX } from 'lucide-react';

const ParticipantsList = ({
  participants,
  blockedUsers = [],
  isHost,
  hostId,
  pinnedSocketId,
  onTogglePin,
  onMuteParticipant,
  onKickParticipant,
  onRestrictParticipant,
  onBlockParticipant,
  onUnblockParticipant,
  active,
}) => {
  const { user } = useAuth();

  if (!active) return null;

  return (
    <div className="w-80 h-full bg-white dark:bg-[#070b16] border-l border-[#1a1932]/12 dark:border-white/[0.08] flex flex-col justify-between text-[#1a1932] dark:text-white transition-colors duration-300">
      {/* Header */}
      <div className="p-4 border-b border-[#1a1932]/12 dark:border-white/[0.08]">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#3d3969] dark:text-amber-400 font-bold">02 // Roster</p>
        <h3 className="text-sm font-bold tracking-tight text-[#1a1932] dark:text-white mt-0.5">
          Participants ({participants.length})
        </h3>
        <p className="text-[11px] text-[#5e6284] dark:text-slate-500 mt-0.5">Manage meeting room members &amp; access</p>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#1a1932]/[0.08] dark:divide-white/[0.06]">
        {participants.map((p) => {
          const isParticipantMe = p.user._id === user?._id;
          const isParticipantHost = p.user._id === hostId;

          return (
            <div
              key={p.socketId}
              className="flex flex-col gap-2.5 p-3.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.025] transition"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={p.user.profileImage}
                      alt={p.user.fullName}
                      className="w-9 h-9 rounded-lg object-cover border border-[#1a1932]/15 dark:border-white/15"
                    />
                    {p.isRaised && (
                      <span className="absolute -top-1.5 -right-1 text-sm animate-bounce-slow">
                        ✋
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-[#1a1932] dark:text-white flex items-center gap-1.5 truncate">
                      <span className="truncate">{p.user.fullName}</span>
                      {isParticipantMe && (
                        <span className="font-mono text-[8px] uppercase tracking-wider bg-[#3d3969]/10 border border-[#3d3969]/30 text-[#3d3969] dark:bg-amber-400/15 dark:border-amber-400/40 dark:text-amber-300 px-1 py-0.5 rounded shrink-0">
                          You
                        </span>
                      )}
                      {isParticipantHost && (
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0" />
                      )}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-[#5e6284] dark:text-slate-500 mt-0.5">
                      {isParticipantHost ? 'Host' : 'Attendee'}
                    </span>
                  </div>
                </div>

                {/* Audio/Video Indicators & Pin */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {onTogglePin && (
                    <button
                      type="button"
                      onClick={() => onTogglePin(p.socketId)}
                      aria-label={pinnedSocketId === p.socketId ? `Unpin ${p.user.fullName}` : `Pin ${p.user.fullName}`}
                      title={pinnedSocketId === p.socketId ? 'Unpin member' : 'Pin member'}
                      className={`p-1.5 rounded-lg border transition ${
                        pinnedSocketId === p.socketId
                          ? 'bg-amber-400 border-amber-400 text-slate-950'
                          : 'border-[#1a1932]/10 dark:border-white/[0.08] bg-[#f4f6fc] dark:bg-[#050811] text-[#5e6284] dark:text-slate-400 hover:border-amber-400/60 hover:text-amber-500 dark:hover:text-amber-300'
                      }`}
                    >
                      {pinnedSocketId === p.socketId ? (
                        <PinOff className="w-3.5 h-3.5" />
                      ) : (
                        <Pin className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  <div className="flex items-center gap-1.5 p-1 rounded-lg border border-[#1a1932]/10 dark:border-white/[0.08] bg-[#f4f6fc] dark:bg-[#050811] text-[#5e6284] dark:text-slate-400">
                    {p.audioMuted ? (
                      <MicOff className="w-3.5 h-3.5 text-red-500 dark:text-red-400" />
                    ) : (
                      <Mic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {p.videoMuted ? (
                      <VideoOff className="w-3.5 h-3.5 text-red-500 dark:text-red-400" />
                    ) : (
                      <Video className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </div>
                </div>
              </div>

              {/* Host Controls */}
              {isHost && !isParticipantMe && (
                <div className="grid grid-cols-2 gap-px rounded-lg overflow-hidden bg-[#1a1932]/10 dark:bg-white/[0.08] border border-[#1a1932]/10 dark:border-white/[0.08] font-mono text-[9px] uppercase tracking-wider font-bold">
                  <button
                    type="button"
                    onClick={() => onMuteParticipant(p.socketId, 'audio', !p.audioMuted)}
                    className="flex items-center justify-center gap-1 py-1.5 bg-[#f4f6fc] dark:bg-[#050811] hover:bg-white dark:hover:bg-white/[0.06] text-[#1a1932] dark:text-slate-300 transition"
                    title={p.audioMuted ? 'Unmute Peer' : 'Mute Peer'}
                  >
                    {p.audioMuted ? <Mic className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <MicOff className="w-3 h-3 text-red-500 dark:text-red-400" />}
                    {p.audioMuted ? 'Unmute' : 'Mute'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onKickParticipant && onKickParticipant(p.socketId, p.user.fullName)}
                    className="flex items-center justify-center gap-1 py-1.5 bg-[#f4f6fc] dark:bg-[#050811] hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition"
                    title="Kick out immediately (they can request to rejoin)"
                  >
                    <UserX className="w-3 h-3" />
                    Kick Out
                  </button>

                  <button
                    type="button"
                    onClick={() => onRestrictParticipant(p.socketId, p.user._id, p.user.fullName)}
                    className="flex items-center justify-center gap-1 py-1.5 bg-[#f4f6fc] dark:bg-[#050811] hover:bg-amber-400/20 text-amber-700 dark:text-amber-300 transition"
                    title="Restrict: require host permission again to rejoin"
                  >
                    <Lock className="w-3 h-3" />
                    Restrict
                  </button>

                  <button
                    type="button"
                    onClick={() => onBlockParticipant(p.socketId, p.user._id, p.user.fullName)}
                    className="flex items-center justify-center gap-1 py-1.5 bg-[#f4f6fc] dark:bg-[#050811] hover:bg-red-500/20 text-red-600 dark:text-red-400 transition"
                    title="Block: cannot join this meeting again"
                  >
                    <Ban className="w-3 h-3" />
                    Block
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {/* Blocked Users Section (Host Only) */}
        {isHost && blockedUsers.length > 0 && (
          <div className="p-3.5 space-y-2 bg-red-500/[0.05] dark:bg-red-950/10">
            <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <Ban className="w-3 h-3" />
              Blocked ({blockedUsers.length})
            </h4>
            {blockedUsers.map((bu) => (
              <div
                key={bu._id}
                className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-[#050811] border border-red-500/25"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={bu.profileImage}
                    alt={bu.fullName}
                    className="w-7 h-7 rounded-lg object-cover border border-red-500/30 shrink-0"
                  />
                  <span className="text-[11px] font-medium text-[#1a1932] dark:text-slate-300 truncate">{bu.fullName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onUnblockParticipant(bu._id)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-700 dark:text-emerald-300 hover:text-white dark:hover:text-slate-950 font-mono text-[9px] uppercase tracking-wider font-bold transition shrink-0"
                  title="Unblock user (they will need permission again to join)"
                >
                  <ShieldCheck className="w-3 h-3" />
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ParticipantsList;
