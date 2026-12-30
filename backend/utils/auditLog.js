/**
 * Structured security audit logger.
 * Emits single-line JSON entries without passwords, tokens, emails, or raw PII.
 */
const maskIp = (ip = '') => {
  const s = String(ip || '').trim();
  if (!s) return 'unknown';
  if (s.includes(':')) {
    // Keep only first 2 IPv6 groups
    const parts = s.split(':');
    return `${parts.slice(0, 2).join(':')}:****`;
  }
  const octets = s.split('.');
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.x.x`;
  }
  return 'masked';
};

const logSecurityEvent = (event, { actorId = '', targetId = '', meetingId = '', ip = '', outcome = 'ok', reason = '' } = {}) => {
  const entry = {
    ts: new Date().toISOString(),
    event: String(event || 'unknown').slice(0, 64),
    outcome: String(outcome).slice(0, 24),
  };
  if (actorId) entry.actorId = String(actorId).slice(0, 40);
  if (targetId) entry.targetId = String(targetId).slice(0, 40);
  if (meetingId) entry.meetingId = String(meetingId).slice(0, 64);
  if (ip) entry.ip = maskIp(ip);
  if (reason) entry.reason = String(reason).slice(0, 64);

  console.info(`[AUDIT] ${JSON.stringify(entry)}`);
};

module.exports = { logSecurityEvent, maskIp };
