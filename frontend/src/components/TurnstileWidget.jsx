import React, { useEffect, useRef } from 'react';

const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

/**
 * Renders Cloudflare Turnstile ONLY when VITE_TURNSTILE_SITE_KEY is configured.
 * Leaves login/signup forms completely unobstructed when keys are not yet added.
 */
const TurnstileWidget = ({ onVerify, onExpire, theme = 'auto' }) => {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);

  useEffect(() => {
    if (!SITE_KEY) return undefined;

    let cancelled = false;
    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current !== null) return;
      try {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          theme,
          callback: (token) => onVerify && onVerify(token),
          'expired-callback': () => onExpire && onExpire(),
          'error-callback': () => onExpire && onExpire(),
        });
      } catch {
        // Ignore transient widget mount errors
      }
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      const existingScript = document.getElementById('cf-turnstile-script');
      if (!existingScript) {
        const script = document.createElement('script');
        script.id = 'cf-turnstile-script';
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = renderWidget;
        document.head.appendChild(script);
      } else {
        existingScript.addEventListener('load', renderWidget, { once: true });
      }
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {}
        widgetIdRef.current = null;
      }
    };
  }, [theme]);

  if (!SITE_KEY) return null;

  return <div ref={containerRef} className="flex justify-center my-1 min-h-[65px]" />;
};

export const isTurnstileEnabled = Boolean(SITE_KEY);
export default TurnstileWidget;
