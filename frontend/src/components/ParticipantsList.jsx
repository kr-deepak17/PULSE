import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Mic, MicOff, Video, VideoOff, Star, Lock, Ban, ShieldCheck } from 'lucide-react';

const ParticipantsList = ({
  participants,
  blockedUsers = [],
  isHost,
  hostId,
  onMuteParticipant,
  onRestrictParticipant,
  onBlockParticipant,
  onUnblockParticipant,
  active,
}) => {
  const { user } = useAuth();

  if (!active) return null;

  return (
    <div className="w-80 h-full bg-[#070b16] border-l border-white/[0.08] flex flex-col justify-between text-white transition-all duration-300">
      {/* Header */}
      <div className="p-4 border-b border-white/[0.08]">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-400">02 // Roster</p>
        <h3 className="text-sm font-bold tracking-tight text-white mt-0.5">
          Participants ({participants.length})
        </h3>
        <p className="text-[11px] text-slate-500 mt-0.5">Manage room members &amp; guard</p>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
        {participants.map((p) => {
          const isParticipantMe = p.user._id === user?._id;
          const isParticipantHost = p.user._id === hostId;

          return (
            <div
              key={p.socketId}
              className="flex flex-col gap-2.5 p-3.5 hover:bg-white/[0.025] transition"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={p.user.profileImage}
                      alt={p.user.fullName}
                      className="w-9 h-9 object-cover border border-white/15"
                    />
                    {p.isRaised && (
                      <span className="absolute -top-1.5 -right-1 text-sm animate-bounce-slow">
                        ✋
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5 truncate">
                      <span className="truncate">{p.user.fullName}</span>
                      {isParticipantMe && (
                        <span className="font-mono text-[8px] uppercase tracking-wider bg-amber-400/15 border border-amber-400/40 text-amber-300 px-1 py-0.5 shrink-0">
                          You
                        </span>
                      )}
                      {isParticipantHost && (
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                      )}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500 mt-0.5">
                      {isParticipantHost ? 'Host' : 'Attendee'}
                    </span>
                  </div>
                </div>

                {/* Audio/Video Indicators */}
                <div className="flex items-center gap-1.5 p-1 border border-white/[0.08] bg-[#050811] text-slate-400 shrink-0">
                  {p.audioMuted ? (
                    <MicOff className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  {p.videoMuted ? (
                    <VideoOff className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Video className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </div>
              </div>

              {/* Host Controls */}
              {isHost && !isParticipantMe && (
                <div className="flex items-center gap-px bg-white/[0.08] border border-white/[0.08] font-mono text-[9px] uppercase tracking-wider font-bold">
                  <button
                    type="button"
                    onClick={() => onMuteParticipant(p.socketId, 'audio', !p.audioMuted)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-[#050811] hover:bg-white/[0.06] text-slate-300 hover:text-white transition"
                    title={p.audioMuted ? 'Unmute Peer' : 'Mute Peer'}
                  >
                    {p.audioMuted ? <Mic className="w-3 h-3 text-emerald-400" /> : <MicOff className="w-3 h-3 text-red-400" />}
                    {p.audioMuted ? 'Unmute' : 'Mute'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onRestrictParticipant(p.socketId, p.user._id, p.user.fullName)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-[#050811] hover:bg-amber-400/15 text-amber-300 transition"
                    title="Restrict: require host permission again to rejoin"
                  >
                    <Lock className="w-3 h-3" />
                    Restrict
                  </button>

                  <button
                    type="button"
                    onClick={() => onBlockParticipant(p.socketId, p.user._id, p.user.fullName)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-[#050811] hover:bg-red-500/20 text-red-400 transition"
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
          <div className="p-3.5 space-y-2 bg-red-950/10">
            <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-red-400 flex items-center gap-1.5">
              <Ban className="w-3 h-3" />
              Blocked ({blockedUsers.length})
            </h4>
            {blockedUsers.map((bu) => (
              <div
                key={bu._id}
                className="flex items-center justify-between gap-2 p-2 bg-[#050811] border border-red-500/25"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={bu.profileImage}
                    alt={bu.fullName}
                    className="w-7 h-7 object-cover border border-red-500/30 shrink-0"
                  />
                  <span className="text-[11px] font-medium text-slate-300 truncate">{bu.fullName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onUnblockParticipant(bu._id)}
                  className="flex items-center gap-1 px-2 py-1 border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 font-mono text-[9px] uppercase tracking-wider font-bold transition shrink-0"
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
