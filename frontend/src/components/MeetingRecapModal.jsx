import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { X, Download, Copy, Check, Trash2, Sparkles, FileText, Send, Radio } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const MeetingRecapModal = ({ meetingId, defaultTab = 'summary', onClose, onRecapDeleted }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recaps, setRecaps] = useState([]);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [tab, setTab] = useState(defaultTab); // 'summary' | 'transcript' | 'ask'
  const [copied, setCopied] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [question, setQuestion] = useState('');
  const [qaList, setQaList] = useState([]);
  const [asking, setAsking] = useState(false);

  const loadRecaps = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get(`/api/meetings/${meetingId}/recaps`);
      if (res.data?.success) {
        const list = res.data.recaps || [];
        setRecaps(list);
        setLiveTranscript(res.data.liveTranscript || '');
        setIsHost(Boolean(res.data.isHost));
        setSelectedId((prev) => (prev && list.some((r) => r._id === prev) ? prev : list[0]?._id || null));
      } else {
        setError(res.data?.message || 'Failed to load saved summaries.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load saved summaries.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (meetingId) {
      loadRecaps();
      setQaList([]);
      setQuestion('');
      setTab(defaultTab);
    }
  }, [meetingId, defaultTab]);

  const activeRecap = recaps.find((r) => r._id === selectedId) || null;
  const displayTranscript = activeRecap?.transcript || liveTranscript || '';
  const displaySummary = activeRecap?.summary || '';
  const canDelete = Boolean(
    activeRecap && (isHost || (user?._id && activeRecap.createdById === String(user._id)))
  );

  const handleDownload = () => {
    if (!activeRecap && !liveTranscript) return;
    const label = activeRecap?.label || 'Meeting Transcript';
    const createdStr = activeRecap?.createdAt ? new Date(activeRecap.createdAt).toLocaleString() : new Date().toLocaleString();
    const content = [
      `PULSE ${label} — ${meetingId}`,
      `Saved: ${createdStr}`,
      '',
      '=== AI SUMMARY ===',
      displaySummary || '(No summary saved)',
      '',
      '=== FULL VOICE TRANSCRIPT ===',
      displayTranscript || '(No transcript text saved)',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PULSE-summary-${meetingId}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopy = () => {
    const content = tab === 'transcript' ? displayTranscript : displaySummary;
    if (!content) return;
    navigator.clipboard.writeText(content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDelete = async () => {
    if (!activeRecap || deletingId) return;
    if (!window.confirm('Delete this saved summary & transcript permanently?')) return;
    setDeletingId(activeRecap._id);
    try {
      const res = await axios.delete(`/api/meetings/${meetingId}/recaps/${activeRecap._id}`);
      if (res.data?.success) {
        const next = recaps.filter((r) => r._id !== activeRecap._id);
        setRecaps(next);
        setSelectedId(next[0]?._id || null);
        onRecapDeleted?.(meetingId, next.length);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Could not delete summary.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleAsk = async (e) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setQuestion('');
    setAsking(true);
    setQaList((prev) => [...prev, { q, a: '', loading: true }]);
    try {
      const res = await axios.post(`/api/meetings/${meetingId}/ask-recap`, {
        question: q,
        recapId: activeRecap?._id || undefined,
      });
      const ans = res.data?.answer || res.data?.message || 'No answer returned.';
      setQaList((prev) =>
        prev.map((item, idx) => (idx === prev.length - 1 ? { ...item, a: ans, loading: false } : item))
      );
    } catch (err) {
      setQaList((prev) =>
        prev.map((item, idx) =>
          idx === prev.length - 1
            ? { ...item, a: err.response?.data?.message || 'Could not answer right now.', loading: false }
            : item
        )
      );
    } finally {
      setAsking(false);
    }
  };

  if (!meetingId) return null;

  return (
    <div
      className="fixed inset-0 bg-[#150D29]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-slide"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[86vh] loom-card p-6 sm:p-7 flex flex-col gap-4 overflow-hidden text-[#2B1C50] dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E1F4] dark:border-white/10 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-[#625DF5] dark:text-[#A5A1FF]">
              <FileText className="w-3.5 h-3.5" />
              <span>Saved Meeting Summary</span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold tracking-tight truncate mt-0.5 tabular-nums">
              {meetingId}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pulse-btn-icon w-8 h-8 border border-[#E4E1F4] dark:border-white/15 shrink-0"
            aria-label="Close summary modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-[#5A5472] dark:text-[#B8B2D4]">
            <Radio className="w-7 h-7 text-[#625DF5] animate-pulse" />
            <span>Loading saved summary &amp; transcript...</span>
          </div>
        ) : error ? (
          <div className="py-12 text-center text-xs font-semibold text-rose-600 dark:text-rose-300">
            {error}
          </div>
        ) : recaps.length === 0 && !liveTranscript ? (
          <div className="py-14 text-center space-y-2">
            <FileText className="w-7 h-7 mx-auto text-[#8E87AB]" />
            <p className="text-sm font-bold">No summary saved yet</p>
            <p className="text-xs text-[#5A5472] dark:text-[#B8B2D4]">
              Use <strong>Voice AI</strong> or <strong>AI Notes</strong> inside the meeting to save one permanently.
            </p>
          </div>
        ) : (
          <>
            {/* Multiple recaps selector */}
            {recaps.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0">
                {recaps.map((r, idx) => (
                  <button
                    key={r._id}
                    type="button"
                    onClick={() => {
                      setSelectedId(r._id);
                      setQaList([]);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition shrink-0 ${
                      r._id === selectedId
                        ? 'bg-[#2B1C50] text-white dark:bg-[#625DF5]'
                        : 'bg-[#EFF0FF] text-[#625DF5] dark:bg-white/10 dark:text-[#D7D4FB]'
                    }`}
                  >
                    {r.label} #{recaps.length - idx} · {new Date(r.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                  </button>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => setTab('summary')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  tab === 'summary'
                    ? 'bg-[#625DF5] text-white shadow-sm'
                    : 'bg-[#EFF0FF] dark:bg-white/10 text-[#625DF5] dark:text-[#D7D4FB]'
                }`}
              >
                Summary
              </button>
              <button
                type="button"
                onClick={() => setTab('transcript')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  tab === 'transcript'
                    ? 'bg-[#625DF5] text-white shadow-sm'
                    : 'bg-[#EFF0FF] dark:bg-white/10 text-[#625DF5] dark:text-[#D7D4FB]'
                }`}
              >
                Full Transcript
              </button>
              <button
                type="button"
                onClick={() => setTab('ask')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
                  tab === 'ask'
                    ? 'bg-[#625DF5] text-white shadow-sm'
                    : 'bg-[#EFF0FF] dark:bg-white/10 text-[#625DF5] dark:text-[#D7D4FB]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Ask AI
              </button>
            </div>

            {/* Body */}
            {tab === 'ask' ? (
              <div className="flex-1 min-h-[220px] flex flex-col gap-3 overflow-hidden">
                <div className="flex-1 overflow-y-auto rounded-2xl bg-[#FAF9FF] dark:bg-[#150D29] border border-[#E4E1F4] dark:border-white/10 p-4 space-y-3">
                  {qaList.length === 0 ? (
                    <p className="text-xs text-[#5A5472] dark:text-[#9A93B8] text-center py-8">
                      Ask anything about this meeting — AI answers strictly from its saved summary &amp; full voice transcript.
                    </p>
                  ) : (
                    qaList.map((item, idx) => (
                      <div key={idx} className="space-y-1.5">
                        <div className="ml-auto max-w-[82%] rounded-2xl bg-[#625DF5] px-3.5 py-2 text-xs text-white w-fit">
                          {item.q}
                        </div>
                        <div className="max-w-[92%] rounded-2xl bg-white dark:bg-[#2B1C50] border border-[#E4E1F4] dark:border-white/10 px-3.5 py-2 text-xs text-[#2B1C50] dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                          {item.loading ? 'Thinking from transcript...' : item.a}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleAsk} className="flex items-center gap-2 shrink-0">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask e.g. action items ya deadline kya thi?"
                    className="loom-input flex-1 px-4 py-2.5 rounded-full text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!question.trim() || asking}
                    className="pulse-btn-primary px-4 py-2.5 text-xs shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Ask
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex-1 min-h-[180px] overflow-y-auto rounded-2xl bg-[#FAF9FF] dark:bg-[#150D29] border border-[#E4E1F4] dark:border-white/10 p-4 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                {tab === 'transcript'
                  ? (displayTranscript || 'No transcript text recorded for this summary.')
                  : (displaySummary || 'No summary saved yet — check the Full Transcript tab.')}
              </div>
            )}

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4E1F4] dark:border-white/10 shrink-0">
              <div className="text-[11px] text-[#5A5472] dark:text-[#9A93B8]">
                {activeRecap?.createdAt
                  ? `Saved ${new Date(activeRecap.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · Kept until deleted`
                  : 'Kept until manually deleted'}
              </div>
              <div className="flex items-center gap-2">
                {canDelete && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deletingId === activeRecap?._id}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#FBE8E4] dark:bg-rose-500/15 hover:bg-rose-500 text-rose-600 dark:text-rose-300 hover:text-white text-xs font-bold transition disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
                {tab !== 'ask' && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="pulse-btn-ghost px-3 py-2 text-xs"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownload}
                  className="pulse-btn-primary px-4 py-2 text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default MeetingRecapModal;
