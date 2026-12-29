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
  embedded = false,
}) => {
  const { user } = useAuth();

  if (!active) return null;

  return (
    <div className={`${embedded ? 'w-full h-full bg-transparent' : 'w-80 h-full bg-white dark:bg-[#17191E] border-l border-[#E6E7E5] dark:border-white/10'} flex flex-col justify-between text-[#111315] dark:text-[#F4F5F3]`}>
      {/* Header */}
      {!embedded && (
        <div className="p-4 border-b border-[#ECEDEB] dark:border-white/10">
          <p className="text-[11px] uppercase tracking-wider text-[#5F6E68] dark:text-[#9CB0A8] font-bold">Roster</p>
          <h3 className="text-sm font-extrabold tracking-tight mt-0.5">
            Participants ({participants.length})
          </h3>
          <p className="text-xs text-[#70747B] dark:text-[#9AA0A8] mt-0.5">Manage meeting room members &amp; access</p>
        </div>
      )}

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#ECEEEA] dark:divide-white/[0.07]">
        {participants.map((p) => {
          const isParticipantMe = p.user._id === user?._id;
          const isParticipantHost = p.user._id === hostId;

          return (
            <div
              key={p.socketId}
              className="flex flex-col gap-2.5 p-3.5 hover:bg-[#FAF9FF] dark:hover:bg-white/[0.03] transition"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={p.user.profileImage}
                      alt={p.user.fullName}
                      className="w-9 h-9 rounded-full object-cover border border-[#E4E1F4] dark:border-white/15"
                    />
                    {p.isRaised && (
                      <span className="absolute -top-1.5 -right-1 text-sm animate-bounce-slow">
                        ✋
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-[#2B1C50] dark:text-white flex items-center gap-1.5 truncate">
                      <span className="truncate">{p.user.fullName}</span>
                      {isParticipantMe && (
                        <span className="text-[9px] uppercase tracking-wider bg-[#EFF0FF] text-[#625DF5] dark:bg-[#625DF5]/25 dark:text-[#C5C2FF] px-1.5 py-0.5 rounded-full shrink-0 font-bold">
                          You
                        </span>
                      )}
                      {isParticipantHost && (
                        <Star className="w-3 h-3 fill-[#625DF5] text-[#625DF5] dark:fill-[#A5A1FF] dark:text-[#A5A1FF] shrink-0" />
                      )}
                    </span>
                    <span className="text-[10px] font-medium text-[#5A5472] dark:text-[#9A93B8] mt-0.5">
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
                      className={`p-1.5 rounded-full border transition ${
                        pinnedSocketId === p.socketId
                          ? 'bg-[#625DF5] border-[#625DF5] text-white'
                          : 'border-[#E4E1F4] dark:border-white/10 bg-[#FAF9FF] dark:bg-[#150D29] text-[#5A5472] dark:text-[#B8B2D4] hover:border-[#625DF5]/60 hover:text-[#625DF5]'
                      }`}
                    >
                      {pinnedSocketId === p.socketId ? (
                        <PinOff className="w-3.5 h-3.5" />
                      ) : (
                        <Pin className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-full border border-[#E4E1F4] dark:border-white/10 bg-[#FAF9FF] dark:bg-[#150D29] text-[#5A5472] dark:text-[#B8B2D4]">
                    {p.audioMuted ? (
                      <MicOff className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                    ) : (
                      <Mic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {p.videoMuted ? (
                      <VideoOff className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                    ) : (
                      <Video className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </div>
                </div>
              </div>

              {/* Host Controls */}
              {isHost && !isParticipantMe && (
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => onMuteParticipant(p.socketId, 'audio', !p.audioMuted)}
                    className="flex items-center justify-center gap-1 py-1.5 rounded-full bg-[#FAF9FF] dark:bg-[#150D29] border border-[#E4E1F4] dark:border-white/10 hover:border-[#625DF5]/40 text-[#2B1C50] dark:text-white transition"
                    title={p.audioMuted ? 'Unmute Peer' : 'Mute Peer'}
                  >
                    {p.audioMuted ? <Mic className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <MicOff className="w-3 h-3 text-rose-500 dark:text-rose-400" />}
                    {p.audioMuted ? 'Unmute' : 'Mute'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onKickParticipant && onKickParticipant(p.socketId, p.user.fullName)}
                    className="flex items-center justify-center gap-1 py-1.5 rounded-full bg-[#FBE8E4]/70 dark:bg-rose-500/15 border border-[#F5D0C8] dark:border-rose-500/25 hover:bg-rose-500 text-rose-600 dark:text-rose-300 hover:text-white transition"
                    title="Kick out immediately (they can request to rejoin)"
                  >
                    <UserX className="w-3 h-3" />
                    Kick Out
                  </button>

                  <button
                    type="button"
                    onClick={() => onRestrictParticipant(p.socketId, p.user._id, p.user.fullName)}
                    className="flex items-center justify-center gap-1 py-1.5 rounded-full bg-[#EFF0FF] dark:bg-[#625DF5]/15 border border-[#D7D4FB] dark:border-[#625DF5]/30 hover:bg-[#625DF5] text-[#625DF5] dark:text-[#C5C2FF] hover:text-white transition"
                    title="Restrict: require host permission again to rejoin"
                  >
                    <Lock className="w-3 h-3" />
                    Restrict
                  </button>

                  <button
                    type="button"
                    onClick={() => onBlockParticipant(p.socketId, p.user._id, p.user.fullName)}
                    className="flex items-center justify-center gap-1 py-1.5 rounded-full bg-[#FBE8E4]/70 dark:bg-red-500/15 border border-[#F5D0C8] dark:border-red-500/25 hover:bg-red-500 text-red-600 dark:text-red-300 hover:text-white transition"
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
          <div className="p-3.5 space-y-2 bg-[#FBE8E4]/40 dark:bg-rose-950/20">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <Ban className="w-3 h-3" />
              Blocked ({blockedUsers.length})
            </h4>
            {blockedUsers.map((bu) => (
              <div
                key={bu._id}
                className="flex items-center justify-between gap-2 p-2 rounded-2xl bg-white dark:bg-[#150D29] border border-[#F5D0C8] dark:border-rose-500/25"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={bu.profileImage}
                    alt={bu.fullName}
                    className="w-7 h-7 rounded-full object-cover border border-[#F5D0C8] shrink-0"
                  />
                  <span className="text-xs font-semibold text-[#2B1C50] dark:text-white truncate">{bu.fullName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onUnblockParticipant(bu._id)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F4EC] dark:bg-emerald-500/15 hover:bg-emerald-500 text-emerald-700 dark:text-emerald-300 hover:text-white text-[10px] font-bold transition shrink-0"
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

export default React.memo(ParticipantsList);
