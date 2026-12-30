/**
 * Optional Cloudflare Turnstile server-side verification helper.
 * - When TURNSTILE_SECRET_KEY is configured, fails CLOSED (requires valid token).
 * - When TURNSTILE_SECRET_KEY is not yet configured, skips gracefully so existing
 *   environments keep working until keys are added in Render/Vercel.
 */
const verifyTurnstile = async (token, remoteIp = '') => {
  const secret = (process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) {
    return { ok: true, skipped: true };
  }

  const cleanToken = typeof token === 'string' ? token.trim() : '';
  if (!cleanToken) {
    return { ok: false, message: 'Please complete the bot verification check.' };
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', cleanToken);
    if (remoteIp) {
      form.set('remoteip', String(remoteIp));
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return { ok: false, message: 'Bot verification service unavailable. Please try again.' };
    }

    const data = await res.json();
    if (data && data.success === true) {
      return { ok: true, skipped: false };
    }
    return { ok: false, message: 'Bot verification failed. Please retry.' };
  } catch {
    return { ok: false, message: 'Bot verification timed out. Please try again.' };
  }
};

module.exports = { verifyTurnstile };
