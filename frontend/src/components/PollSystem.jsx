import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { Plus, Trash, CheckCircle2, BarChart2 } from 'lucide-react';

const PollSystem = ({ active, isHost, meetingId: propMeetingId }) => {
  const { id: paramMeetingId } = useParams();
  const meetingId = propMeetingId || paramMeetingId;
  const { socket } = useSocket();
  const { user } = useAuth();
  const storageKey = `pulse-polls-${meetingId || 'default'}`;

  const savePollsLocally = (list) => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  };

  const loadPollsLocally = () => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore malformed storage data
    }
    return [];
  };

  const [polls, setPolls] = useState(() => loadPollsLocally());
  const [showCreate, setShowCreate] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);

  // Keep local sessionStorage aligned whenever polls change
  useEffect(() => {
    savePollsLocally(polls);
  }, [polls, storageKey]);

  // Reload cached polls immediately if meeting changes or panel reopens
  useEffect(() => {
    if (!active) return;
    const cached = loadPollsLocally();
    if (cached.length > 0) {
      setPolls(cached);
    }
  }, [active, storageKey]);

  // Handle socket sync
  useEffect(() => {
    if (!socket) return;

    const onPollCreated = (newPoll) => {
      setPolls((prev) => {
        if (prev.some((p) => p.id === newPoll.id)) return prev;
        return [newPoll, ...prev];
      });
    };

    const onPollUpdated = (updatedPoll) => {
      setPolls((prev) => prev.map((p) => (p.id === updatedPoll.id ? updatedPoll : p)));
    };

    const onPollDeleted = ({ pollId }) => {
      setPolls((prev) => prev.filter((p) => p.id !== pollId));
    };

    const onSyncPolls = (syncedPolls) => {
      if (Array.isArray(syncedPolls)) {
        setPolls(syncedPolls);
      }
    };

    socket.on('poll-created', onPollCreated);
    socket.on('poll-updated', onPollUpdated);
    socket.on('poll-deleted', onPollDeleted);
    socket.on('sync-polls', onSyncPolls);

    socket.emit('request-polls-sync', { meetingId });

    return () => {
      socket.off('poll-created', onPollCreated);
      socket.off('poll-updated', onPollUpdated);
      socket.off('poll-deleted', onPollDeleted);
      socket.off('sync-polls', onSyncPolls);
    };
  }, [socket, meetingId, active]);

  const handleAddOption = () => {
    setOptions((prev) => [...prev, '']);
  };

  const handleOptionChange = (index, value) => {
    setOptions((prev) => {
      const copy = [...prev];
      copy[index] = value;
      return copy;
    });
  };

  const handleRemoveOption = (index) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreatePollSubmit = (e) => {
    e.preventDefault();
    if (!question.trim()) return;
    
    const filteredOptions = options.filter(opt => opt.trim() !== '');
    if (filteredOptions.length < 2) return;

    if (socket) {
      socket.emit('create-poll', {
        question: question.trim(),
        options: filteredOptions,
        meetingId,
        creatorName: user?.fullName || 'Someone',
        creatorId: user?._id || '',
      });
    }

    setQuestion('');
    setOptions(['', '']);
    setShowCreate(false);
  };

  const handleVote = (pollId, optionIndex) => {
    if (socket) {
      socket.emit('cast-vote', {
        pollId,
        optionIndex,
        userId: user?._id,
        meetingId,
      });
    }
  };

  const handleRemovePoll = (pollId) => {
    if (!window.confirm('Are you sure you want to remove this poll?')) return;
    setPolls((prev) => prev.filter((p) => p.id !== pollId));
    if (socket) {
      socket.emit('delete-poll', { pollId, meetingId });
    }
  };

  if (!active) return null;

  return (
    <div className="w-80 h-full bg-white dark:bg-[#1F143B] border-l border-[#E4E1F4] dark:border-white/10 flex flex-col justify-between text-[#2B1C50] dark:text-white transition-colors duration-300">
      {/* Header */}
      <div className="p-4 border-b border-[#E4E1F4] dark:border-white/10 flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[#625DF5] dark:text-[#A5A1FF] font-bold">Live Polls</p>
          <h3 className="text-sm font-extrabold tracking-tight text-[#2B1C50] dark:text-white mt-0.5">Interactive Polls</h3>
          <p className="text-xs text-[#5A5472] dark:text-[#B8B2D4] mt-0.5">Real-time meeting room votes</p>
        </div>
        {isHost && !showCreate && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#625DF5] hover:bg-[#514BE0] text-white text-xs font-bold transition shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        )}
      </div>

      {/* Main Container */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Creator panel overlay */}
        {showCreate ? (
          <form onSubmit={handleCreatePollSubmit} className="space-y-3 rounded-2xl bg-[#EFF0FF] dark:bg-[#2B1C50] p-4 border border-[#D7D4FB] dark:border-[#625DF5]/35 animate-fade-in">
            <h4 className="text-xs uppercase tracking-wider font-bold text-[#625DF5] dark:text-[#C5C2FF]">Draft New Poll</h4>
            <div>
              <label className="text-[11px] font-semibold text-[#5A5472] dark:text-[#B8B2D4]">Poll Question</label>
              <input
                type="text"
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="What is your feedback on...?"
                className="loom-input mt-1 px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[#5A5472] dark:text-[#B8B2D4]">Choices</label>
              {options.map((option, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    required
                    value={option}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    placeholder={`Option ${idx + 1}`}
                    className="loom-input flex-1 px-3 py-1.5 text-xs"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="p-1.5 rounded-full text-rose-500 hover:bg-rose-500/15 transition"
                    >
                      <Trash className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={handleAddOption}
                className="text-xs text-[#625DF5] dark:text-[#C5C2FF] hover:opacity-80 font-bold flex items-center gap-1 mt-1"
              >
                <Plus className="w-3 h-3" /> Add choice
              </button>
            </div>

            <div className="flex gap-2 pt-2 border-t border-[#D7D4FB] dark:border-white/10 text-xs font-bold">
              <button
                type="submit"
                className="flex-1 py-2 rounded-full bg-[#625DF5] hover:bg-[#514BE0] text-white transition"
              >
                Launch
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setQuestion('');
                  setOptions(['', '']);
                }}
                className="px-4 py-2 rounded-full bg-white dark:bg-white/10 text-[#2B1C50] dark:text-white transition"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {/* List of active/completed polls */}
        {polls.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[#5A5472] dark:text-[#9A93B8] text-xs text-center">
            <BarChart2 className="w-7 h-7 text-[#625DF5]/40 mb-3" />
            <p className="font-bold">No active polls</p>
            <p className="mt-1 opacity-75">Create one to engage attendees</p>
          </div>
        ) : (
          polls.map((poll) => {
            const totalVotes = poll.options.reduce((sum, opt) => sum + opt.votes.length, 0);

            return (
              <div key={poll.id} className="rounded-2xl bg-[#FAF9FF] dark:bg-[#150D29] border border-[#E4E1F4] dark:border-white/10 p-4 space-y-3">
                <h4 className="text-xs font-bold text-[#2B1C50] dark:text-white leading-snug">{poll.question}</h4>

                <div className="space-y-1.5">
                  {poll.options.map((opt, idx) => {
                    const hasVoted = opt.votes.includes(user?._id);
                    const percentage = totalVotes === 0 ? 0 : Math.round((opt.votes.length / totalVotes) * 100);

                    return (
                      <div key={idx} className="relative flex flex-col gap-1">
                        <button
                          onClick={() => handleVote(poll.id, idx)}
                          className={`w-full flex items-center justify-between text-left px-3 py-2.5 rounded-xl border text-xs relative overflow-hidden transition ${
                            hasVoted
                              ? 'border-[#625DF5] text-[#2B1C50] dark:text-white font-bold'
                              : 'border-[#E4E1F4] text-[#2B1C50] hover:border-[#625DF5]/40 dark:border-white/10 dark:text-[#D7D4FB]'
                          }`}
                        >
                          <div
                            className={`absolute left-0 top-0 bottom-0 transition-all duration-500 ${
                              hasVoted ? 'bg-[#625DF5]/18 dark:bg-[#625DF5]/35' : 'bg-[#EFF0FF] dark:bg-white/[0.06]'
                            }`}
                            style={{ width: `${percentage}%` }}
                          />
                          <span className="relative z-10 flex items-center gap-2 min-w-0">
                            {hasVoted && <CheckCircle2 className="w-3.5 h-3.5 text-[#625DF5] dark:text-[#A5A1FF] shrink-0" />}
                            <span className="truncate">{opt.text}</span>
                          </span>
                          <span className="relative z-10 text-xs font-bold text-[#5A5472] dark:text-[#D7D4FB] shrink-0 ml-2 tabular-nums">
                            {percentage}%
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="text-[11px] font-medium text-[#5A5472] dark:text-[#9A93B8] flex items-center justify-between pt-2 border-t border-[#E4E1F4] dark:border-white/10">
                  <span>{totalVotes} vote{totalVotes === 1 ? '' : 's'}</span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => handleRemovePoll(poll.id)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FBE8E4] dark:bg-rose-500/15 hover:bg-rose-500 text-rose-600 dark:text-rose-300 hover:text-white text-[10px] font-bold transition"
                    >
                      <Trash className="w-3 h-3" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default React.memo(PollSystem);
