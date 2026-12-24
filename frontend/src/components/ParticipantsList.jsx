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
    <div className="w-80 h-full bg-slate-900 border-l border-slate-800 flex flex-col justify-between text-white transition-all duration-300">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 bg-slate-900/50">
        <h3 className="text-sm font-semibold tracking-wider text-slate-200">
          Participants ({participants.length})
        </h3>
        <p className="text-xs text-slate-500">Manage meeting members and access</p>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {participants.map((p) => {
          const isParticipantMe = p.user._id === user?._id;
          const isParticipantHost = p.user._id === hostId;

          return (
            <div
              key={p.socketId}
              className="flex flex-col gap-2 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 transition"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={p.user.profileImage}
                      alt={p.user.fullName}
                      className="w-9 h-9 rounded-full object-cover border border-slate-700 shadow-md"
                    />
                    {p.isRaised && (
                      <span className="absolute -top-1.5 -right-1 text-base animate-bounce-slow">
                        ✋
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 truncate">
                      <span className="truncate">{p.user.fullName}</span>
                      {isParticipantMe && (
                        <span className="text-[9px] bg-primary-600/30 text-primary-300 px-1.5 py-0.5 rounded-full shrink-0">
                          (You)
                        </span>
                      )}
                      {isParticipantHost && (
                        <Star className="w-3.5 h-3.5 fill-yellow-500 text-yellow-500 shrink-0" />
                      )}
                    </span>
                    <span className="text-[10px] text-slate-500 italic">
                      {isParticipantHost ? 'Meeting Host' : 'Attendee'}
                    </span>
                  </div>
                </div>

                {/* Audio/Video Indicators */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-900 rounded-lg text-slate-400 shrink-0">
                  {p.audioMuted ? (
                    <MicOff className="w-3.5 h-3.5 text-red-500" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-green-500" />
                  )}
                  {p.videoMuted ? (
                    <VideoOff className="w-3.5 h-3.5 text-red-500" />
                  ) : (
                    <Video className="w-3.5 h-3.5 text-green-500" />
                  )}
                </div>
              </div>

              {/* Host Controls */}
              {isHost && !isParticipantMe && (
                <div className="flex items-center gap-1.5 pt-1.5 border-t border-slate-800/70">
                  {/* Remote Mute button */}
                  <button
                    type="button"
                    onClick={() => onMuteParticipant(p.socketId, 'audio', !p.audioMuted)}
                    className="flex-1 flex items-center justify-center gap-1 py-1 bg-slate-850 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white rounded-lg text-[10px] font-semibold transition"
                    title={p.audioMuted ? 'Unmute Peer' : 'Mute Peer'}
                  >
                    {p.audioMuted ? <Mic className="w-3 h-3 text-green-400" /> : <MicOff className="w-3 h-3 text-red-400" />}
                    {p.audioMuted ? 'Unmute' : 'Mute'}
                  </button>

                  {/* Restrict button (requires permission again to rejoin) */}
                  <button
                    type="button"
                    onClick={() => onRestrictParticipant(p.socketId, p.user._id, p.user.fullName)}
                    className="flex-1 flex items-center justify-center gap-1 py-1 bg-amber-950/40 hover:bg-amber-900 border border-amber-900/70 text-amber-300 hover:text-white rounded-lg text-[10px] font-semibold transition"
                    title="Restrict: require host permission again to rejoin"
                  >
                    <Lock className="w-3 h-3" />
                    Restrict
                  </button>

                  {/* Block button (permanently blocked from this meeting) */}
                  <button
                    type="button"
                    onClick={() => onBlockParticipant(p.socketId, p.user._id, p.user.fullName)}
                    className="flex-1 flex items-center justify-center gap-1 py-1 bg-red-950/40 hover:bg-red-900 border border-red-900/70 text-red-400 hover:text-white rounded-lg text-[10px] font-semibold transition"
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
          <div className="pt-3 mt-3 border-t border-slate-800 space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
              <Ban className="w-3.5 h-3.5" />
              Blocked ({blockedUsers.length})
            </h4>
            {blockedUsers.map((bu) => (
              <div
                key={bu._id}
                className="flex items-center justify-between gap-2 p-2 rounded-xl bg-red-950/20 border border-red-900/40"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={bu.profileImage}
                    alt={bu.fullName}
                    className="w-7 h-7 rounded-full object-cover border border-red-900/50 shrink-0"
                  />
                  <span className="text-[11px] font-medium text-slate-300 truncate">{bu.fullName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onUnblockParticipant(bu._id)}
                  className="flex items-center gap-1 px-2 py-1 bg-slate-850 hover:bg-emerald-900 border border-slate-700 hover:border-emerald-700 text-emerald-400 hover:text-white rounded-lg text-[10px] font-semibold transition shrink-0"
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
