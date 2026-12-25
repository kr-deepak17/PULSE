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
    <div className="w-80 h-full bg-[#070b16] border-l border-white/[0.08] flex flex-col justify-between text-white transition-all duration-300">
      {/* Header */}
      <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-400">03 // Live</p>
          <h3 className="text-sm font-bold tracking-tight text-white mt-0.5">Interactive Polls</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">Real-time room votes</p>
        </div>
        {isHost && !showCreate && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-mono text-[10px] uppercase tracking-wider font-bold transition shrink-0"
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
          <form onSubmit={handleCreatePollSubmit} className="space-y-3 bg-[#050811] p-3.5 border border-amber-400/30 animate-fade-in">
            <h4 className="font-mono text-[10px] uppercase tracking-[0.2em] font-bold text-amber-400">Draft New Poll</h4>
            <div>
              <label className="font-mono text-[9px] uppercase tracking-wider text-slate-500">Poll Question</label>
              <input
                type="text"
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="What is your feedback on...?"
                className="w-full mt-1 px-2.5 py-2 bg-[#070b16] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400 placeholder-slate-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-[9px] uppercase tracking-wider text-slate-500">Choices</label>
              {options.map((option, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    required
                    value={option}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 px-2.5 py-1.5 bg-[#070b16] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400 placeholder-slate-600"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="p-1.5 text-red-400 hover:bg-red-500/15 border border-transparent hover:border-red-500/30 transition"
                    >
                      <Trash className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={handleAddOption}
                className="font-mono text-[10px] uppercase tracking-wider text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 mt-1"
              >
                <Plus className="w-3 h-3" /> Add choice
              </button>
            </div>

            <div className="flex gap-2 pt-2 border-t border-white/[0.08] font-mono text-[10px] uppercase tracking-wider font-bold">
              <button
                type="submit"
                className="flex-1 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 transition"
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
                className="px-3 py-2 border border-white/15 hover:bg-white/[0.05] text-slate-300 transition"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {/* List of active/completed polls */}
        {polls.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 font-mono text-[10px] uppercase tracking-[0.2em] text-center">
            <BarChart2 className="w-7 h-7 text-slate-700 mb-3" />
            <p>No active polls</p>
            <p className="mt-1.5 text-slate-600">Create one to engage room</p>
          </div>
        ) : (
          polls.map((poll) => {
            const totalVotes = poll.options.reduce((sum, opt) => sum + opt.votes.length, 0);

            return (
              <div key={poll.id} className="bg-[#050811] border border-white/[0.08] p-3.5 space-y-3">
                <h4 className="text-xs font-bold text-white leading-snug">{poll.question}</h4>

                <div className="space-y-1.5">
                  {poll.options.map((opt, idx) => {
                    const hasVoted = opt.votes.includes(user?._id);
                    const percentage = totalVotes === 0 ? 0 : Math.round((opt.votes.length / totalVotes) * 100);

                    return (
                      <div key={idx} className="relative flex flex-col gap-1">
                        <button
                          onClick={() => handleVote(poll.id, idx)}
                          className={`w-full flex items-center justify-between text-left px-3 py-2.5 border text-xs relative overflow-hidden transition ${
                            hasVoted
                              ? 'border-amber-400 text-amber-200 font-semibold'
                              : 'border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div
                            className={`absolute left-0 top-0 bottom-0 transition-all duration-500 ${
                              hasVoted ? 'bg-amber-400/20' : 'bg-white/[0.05]'
                            }`}
                            style={{ width: `${percentage}%` }}
                          />
                          <span className="relative z-10 flex items-center gap-2 min-w-0">
                            {hasVoted && <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            <span className="truncate">{opt.text}</span>
                          </span>
                          <span className="relative z-10 font-mono text-[10px] font-bold text-slate-300 shrink-0 ml-2">
                            {percentage}%
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="font-mono text-[9px] uppercase tracking-wider text-slate-500 flex items-center justify-between pt-2 border-t border-white/[0.06]">
                  <span>{totalVotes} vote{totalVotes === 1 ? '' : 's'}</span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => handleRemovePoll(poll.id)}
                      className="flex items-center gap-1 px-2 py-1 border border-red-500/30 bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white font-bold transition"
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

export default PollSystem;
