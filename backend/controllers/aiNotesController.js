const mongoose = require('mongoose');
const Message = require('../models/Message');
const File = require('../models/File');
const Meeting = require('../models/Meeting');
const { verifyMeetingAccess } = require('../utils/meetingAccess');

const ACTION_REGEX = /\b(todo|to-do|action|need to|will |should |must |fix|send|share|check|update|deploy|finish|complete|deadline|tomorrow|tonight|friday|monday|krna|karna|bhej|dekh|bana|krde|karde)\b/i;
const DECISION_REGEX = /\b(decided|agreed|final|approved|confirmed|done|ship|go with|let's do|fixed)\b/i;

const cleanLine = (str = '') => String(str).replace(/\s+/g, ' ').trim();

const formatPollSummary = (polls = []) => {
  if (!Array.isArray(polls) || polls.length === 0) return [];
  return polls.slice(0, 6).map((poll) => {
    const options = Array.isArray(poll.options) ? poll.options : [];
    const total = options.reduce((sum, opt) => sum + (opt.votes?.length || opt.voteCount || 0), 0);
    const ranked = options
      .map((opt) => {
        const count = opt.votes?.length || opt.voteCount || 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return `${opt.text} (${pct}%)`;
      })
      .join(' · ');
    return `${cleanLine(poll.question)} → ${ranked || 'No votes yet'} [${total} vote${total === 1 ? '' : 's'}]`;
  });
};

const buildLocalSummary = ({
  meetingId,
  messages,
  files,
  polls,
  captions,
  participants,
  screenText,
  hasImage,
  captureSource,
  geminiNote,
}) => {
  const lines = [];
  const today = new Date().toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  lines.push(`PULSE Meeting Notes (${meetingId})`);
  lines.push(`Generated: ${today}`);
  if (participants.length > 0) {
    lines.push(`Participants: ${participants.slice(0, 12).join(', ')}`);
  }
  lines.push('');

  // On-screen / pasted notes
  const cleanedScreenText = cleanLine(screenText);
  if (cleanedScreenText) {
    const rawBullets = String(screenText)
      .split(/\n+|(?<=[.!?])\s+/)
      .map((s) => cleanLine(s).replace(/^[-•*]\s*/, ''))
      .filter((s) => s.length >= 4)
      .slice(0, 8);
    lines.push('Screen / Notes Summary:');
    rawBullets.forEach((b) => lines.push(`• ${b}`));
    lines.push('');
  }

  // Captions
  if (captions.length > 0) {
    lines.push('Spoken Highlights (Captions):');
    captions.slice(-8).forEach((c) => lines.push(`• ${cleanLine(c)}`));
    lines.push('');
  }

  // Chat takeaways
  const uniqueMsgs = [];
  const seen = new Set();
  for (const m of messages) {
    const text = cleanLine(m.message);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueMsgs.push({
      sender: m.sender?.fullName || 'Participant',
      text,
    });
  }

  if (uniqueMsgs.length > 0) {
    lines.push('Key Chat Points:');
    uniqueMsgs.slice(-10).forEach((m) => lines.push(`• ${m.sender}: ${m.text}`));
    lines.push('');
  }

  // Decisions & Action Items extracted from chat + pasted screen text
  const allCandidates = [
    ...uniqueMsgs.map((m) => `${m.sender}: ${m.text}`),
    ...(cleanedScreenText ? String(screenText).split(/\n+/).map(cleanLine).filter(Boolean) : []),
    ...captions.map(cleanLine).filter(Boolean),
  ];

  const decisions = allCandidates.filter((t) => DECISION_REGEX.test(t)).slice(-4);
  const actions = allCandidates.filter((t) => ACTION_REGEX.test(t)).slice(-5);

  if (decisions.length > 0) {
    lines.push('Decisions:');
    decisions.forEach((d) => lines.push(`• ${d}`));
    lines.push('');
  }

  if (actions.length > 0) {
    lines.push('Action Items:');
    actions.forEach((a) => lines.push(`• ${a}`));
    lines.push('');
  }

  // Polls
  const pollLines = formatPollSummary(polls);
  if (pollLines.length > 0) {
    lines.push('Poll Results:');
    pollLines.forEach((p) => lines.push(`• ${p}`));
    lines.push('');
  }

  // Shared Files
  if (files.length > 0) {
    lines.push('Shared Files:');
    files.slice(0, 8).forEach((f) => lines.push(`• ${f.fileName}`));
    lines.push('');
  }

  // Empty fallback guidance
  if (
    !cleanedScreenText &&
    captions.length === 0 &&
    uniqueMsgs.length === 0 &&
    pollLines.length === 0 &&
    files.length === 0
  ) {
    lines.push('No chat messages, polls, captions, or pasted screen text found yet.');
    lines.push('• Draw on the Whiteboard, send chat messages, create a poll, or paste text from screen above to summarize.');
    lines.push('');
  }

  if (hasImage) {
    lines.push(`Snapshot Captured: ${captureSource === 'screen' ? 'Shared Screen' : 'Whiteboard Canvas'}`);
  }
  if (geminiNote) {
    lines.push(`Note: ${geminiNote}`);
  }

  return lines.join('\n').trim();
};

const callGeminiVision = async ({ apiKey, promptText, imageDataUrl }) => {
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  const parts = [{ text: promptText }];

  if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
    const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i);
    if (match) {
      parts.push({
        inline_data: {
          mime_type: match[1].toLowerCase(),
          data: match[2],
        },
      });
    }
  }

  let lastError = null;
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 700,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        lastError = new Error(`Gemini ${model} returned ${response.status}: ${errBody.slice(0, 140)}`);
        if (response.status === 404) continue;
        break;
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
      if (text) return { text, model };
      lastError = new Error('Gemini returned empty text');
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Gemini request failed');
};

// @desc    Generate concise AI meeting notes from whiteboard/screen snapshot, chat, polls, files & captions
// @route   POST /api/meetings/:id/ai-notes
// @access  Private
const generateMeetingNotes = async (req, res) => {
  try {
    const meetingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!meetingId || meetingId.length > 64) {
      return res.status(400).json({ success: false, message: 'Invalid meeting ID' });
    }
    const {
      canvasImage = '',
      captureSource = 'whiteboard',
      screenText = '',
      captions = [],
      polls = [],
      participants = [],
    } = req.body || {};

    const safeCanvasImage =
      typeof canvasImage === 'string' && canvasImage.length <= 1500000 ? canvasImage : '';
    const safeScreenText = typeof screenText === 'string' ? screenText.slice(0, 4000) : '';
    const safeCaptureSource = captureSource === 'screen' ? 'screen' : 'whiteboard';
    const safePolls = Array.isArray(polls) ? polls.slice(0, 10) : [];

    const access = await verifyMeetingAccess(meetingId, req.user._id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    let messages = [];
    let files = [];
    let meetingInfo = null;

    if (mongoose.connection.readyState === 1) {
      [messages, files, meetingInfo] = await Promise.all([
        Message.find({ meetingId })
          .populate('sender', 'fullName')
          .sort({ timestamp: 1 })
          .limit(60),
        File.find({ meetingId })
          .sort({ uploadedAt: -1 })
          .limit(20),
        Meeting.findOne({ meetingId }).populate('host', 'fullName'),
      ]);
    }

    const cleanParticipants = Array.isArray(participants)
      ? [...new Set(participants.slice(0, 30).map(cleanLine).filter(Boolean))]
      : [];
    const cleanCaptions = Array.isArray(captions)
      ? captions.map(cleanLine).filter(Boolean).slice(-20)
      : [];
    const hasImage = Boolean(safeCanvasImage && safeCanvasImage.startsWith('data:image/'));

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (apiKey) {
      const chatBlock = messages.length
        ? messages.map((m) => `- ${m.sender?.fullName || 'User'}: ${cleanLine(m.message)}`).join('\n')
        : '(none)';
      const fileBlock = files.length ? files.map((f) => `- ${f.fileName}`).join('\n') : '(none)';
      const pollLines = formatPollSummary(safePolls);
      const pollBlock = pollLines.length ? pollLines.map((p) => `- ${p}`).join('\n') : '(none)';
      const captionBlock = cleanCaptions.length ? cleanCaptions.map((c) => `- ${c}`).join('\n') : '(none)';

      const promptText = [
        'You are PULSE AI Note-Taker inside a live video meeting.',
        'Generate very SHORT, crisp, scannable plain-text bullet notes (no markdown tables, keep under 180 words).',
        hasImage
          ? `Read ALL text, labels, diagrams, or handwritten notes visible in the attached ${safeCaptureSource === 'screen' ? 'shared screen' : 'whiteboard'} image first.`
          : 'No screenshot was attached.',
        'Include only sections that have real info:',
        '1. Quick Summary (1-2 lines)',
        '2. On-Screen / Whiteboard Notes (short bullets)',
        '3. Key Points & Poll Decisions (short bullets)',
        '4. Action Items (who does what, if mentioned)',
        '',
        `Meeting ID: ${meetingId}`,
        `Host: ${meetingInfo?.host?.fullName || 'Host'}`,
        `Participants: ${cleanParticipants.join(', ') || 'Active users'}`,
        safeScreenText ? `User-pasted screen text:\n${safeScreenText.slice(0, 3000)}` : '',
        `Chat messages:\n${chatBlock}`,
        `Polls:\n${pollBlock}`,
        `Shared files:\n${fileBlock}`,
        `Live captions:\n${captionBlock}`,
      ].filter(Boolean).join('\n\n');

      try {
        const result = await callGeminiVision({
          apiKey,
          promptText,
          imageDataUrl: hasImage ? safeCanvasImage : '',
        });

        return res.json({
          success: true,
          source: 'gemini',
          model: result.model,
          capturedImage: hasImage,
          captureSource: hasImage ? safeCaptureSource : null,
          notes: result.text,
        });
      } catch (aiErr) {
        console.warn('Gemini AI Notes fallback triggered:', aiErr?.code || aiErr?.message);
        const fallbackNotes = buildLocalSummary({
          meetingId,
          messages,
          files,
          polls: safePolls,
          captions: cleanCaptions,
          participants: cleanParticipants,
          screenText: safeScreenText,
          hasImage,
          captureSource: safeCaptureSource,
          geminiNote: 'Gemini API could not be reached on this network — showing smart summary of meeting data.',
        });

        return res.json({
          success: true,
          source: 'local',
          capturedImage: hasImage,
          captureSource: hasImage ? safeCaptureSource : null,
          notes: fallbackNotes,
        });
      }
    }

    // No GEMINI_API_KEY configured yet: real smart summary (zero mock names)
    const localNotes = buildLocalSummary({
      meetingId,
      messages,
      files,
      polls: safePolls,
      captions: cleanCaptions,
      participants: cleanParticipants,
      screenText: safeScreenText,
      hasImage,
      captureSource: safeCaptureSource,
      geminiNote: hasImage
        ? 'Add GEMINI_API_KEY in backend/.env to enable AI OCR reading of handwritten/drawn whiteboard & screen text.'
        : 'Add GEMINI_API_KEY in backend/.env for full Gemini AI rewriting.',
    });

    return res.json({
      success: true,
      source: 'local',
      capturedImage: hasImage,
      captureSource: hasImage ? safeCaptureSource : null,
      notes: localNotes,
    });
  } catch (error) {
    console.error('AI Notes error:', error);
    return res.status(500).json({ success: false, message: 'Failed to generate AI notes' });
  }
};

module.exports = { generateMeetingNotes };
