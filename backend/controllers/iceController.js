const { verifyMeetingAccess } = require('../utils/meetingAccess');

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/^["']|["']$/g, '') : '');

const FREE_STUN_SERVERS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

const buildStaticTurnServers = () => {
  const rawTurn = clean(process.env.TURN_URL);
  const username = clean(process.env.TURN_USERNAME);
  const credential = clean(process.env.TURN_CREDENTIAL);
  if (!rawTurn || !username || !credential) return [];

  const urlSet = new Set();
  for (const item of rawTurn.split(',').map(clean).filter(Boolean)) {
    const normalized = /^turns?:/i.test(item) ? item : `turn:${item}`;
    urlSet.add(normalized);
    // Keep ExpressTURN / standard custom port with both UDP & TCP
    const match = normalized.match(/^(turns?):([^:/?]+)(?::(\d+))?/i);
    if (match && match[2]) {
      const host = match[2];
      const port = match[3] || '3478';
      urlSet.add(`turn:${host}:${port}`);
      urlSet.add(`turn:${host}:${port}?transport=tcp`);
      if (host.includes('metered.ca')) {
        urlSet.add(`turn:${host}:80`);
        urlSet.add(`turn:${host}:80?transport=tcp`);
        urlSet.add(`turn:${host}:443`);
        urlSet.add(`turns:${host}:443?transport=tcp`);
      } else {
        urlSet.add(`turns:${host}:443?transport=tcp`);
      }
    }
  }
  return Array.from(urlSet).map((url) => ({ urls: url, username, credential }));
};

// @desc    Generate short-lived TURN/ICE server credentials for an approved meeting member
// @route   GET /api/meetings/:id/ice-servers
// @access  Private (approved meeting members only)
const getIceServers = async (req, res) => {
  try {
    const meetingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!meetingId || meetingId.length > 64) {
      return res.status(400).json({ success: false, message: 'Invalid meeting ID' });
    }

    const access = await verifyMeetingAccess(meetingId, req.user._id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    // Priority 1: Cloudflare Realtime TURN (1 TB/month free, short-lived ephemeral credentials)
    const cfKeyId = clean(process.env.CLOUDFLARE_TURN_KEY_ID);
    const cfApiToken = clean(process.env.CLOUDFLARE_TURN_API_TOKEN);

    if (cfKeyId && cfApiToken) {
      try {
        const cfRes = await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfKeyId)}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfApiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ttl: 7200 }), // 2-hour short-lived token
            signal: AbortSignal.timeout(8000),
          }
        );

        if (cfRes.ok) {
          const data = await cfRes.json();
          const cfServers = Array.isArray(data?.iceServers)
            ? data.iceServers
            : data?.iceServers
            ? [data.iceServers]
            : [];
          if (cfServers.length > 0) {
            return res.json({
              success: true,
              provider: 'cloudflare',
              iceServers: [...FREE_STUN_SERVERS, ...cfServers],
            });
          }
        } else {
          const errText = await cfRes.text().catch(() => '');
          console.warn('Cloudflare TURN credentials request failed:', cfRes.status, errText.slice(0, 140));
        }
      } catch (cfErr) {
        console.warn('Cloudflare TURN request error:', cfErr?.message);
      }
    }

    // Priority 2: Optional static backend TURN env vars (never exposed in client bundle)
    const staticTurn = buildStaticTurnServers();
    if (staticTurn.length > 0) {
      return res.json({
        success: true,
        provider: 'turn',
        iceServers: [...FREE_STUN_SERVERS, ...staticTurn],
      });
    }

    // Fallback: free unlimited STUN servers
    return res.json({
      success: true,
      provider: 'stun-only',
      iceServers: FREE_STUN_SERVERS,
    });
  } catch (error) {
    console.error('ICE servers endpoint error:', error);
    return res.json({
      success: true,
      provider: 'stun-only',
      iceServers: FREE_STUN_SERVERS,
    });
  }
};

module.exports = { getIceServers };
