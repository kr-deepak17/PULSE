import React, { useState, useEffect } from 'react';
import { Download, X, Smartphone, Share, PlusSquare } from 'lucide-react';

const InstallPwaBanner = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // Check if already running in standalone PWA mode
    const inStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (inStandalone) {
      setIsStandalone(true);
      return;
    }

    // Detect iOS
    const userAgent = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(iosDevice);

    // Listen for beforeinstallprompt event (Android / Desktop Chrome / Edge)
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowBanner(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Show banner for iOS if not already dismissed in this session
    if (iosDevice && !sessionStorage.getItem('pwa_banner_dismissed')) {
      setShowBanner(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    // Show install prompt
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`[PWA] User response to install prompt: ${outcome}`);

    setDeferredPrompt(null);
    setShowBanner(false);
  };

  const handleDismiss = () => {
    setShowBanner(false);
    sessionStorage.setItem('pwa_banner_dismissed', 'true');
  };

  if (isStandalone || !showBanner) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md bg-white dark:bg-[#1F143B] border border-[#E4E1F4] dark:border-white/15 p-4 rounded-3xl shadow-[0_24px_60px_rgba(43,28,80,0.16)] z-50 text-[#2B1C50] dark:text-white backdrop-blur-lg">
      <button
        onClick={handleDismiss}
        className="absolute top-3 right-3 p-1 rounded-full text-[#8E87AB] hover:text-[#2B1C50] dark:hover:text-white transition"
        title="Close"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex items-start gap-3.5">
        <img
          src="/pwa-192x192.png"
          alt="PULSE Logo"
          className="w-12 h-12 rounded-2xl border border-[#D7D4FB] dark:border-white/15 object-cover shrink-0 shadow-sm"
        />

        <div className="flex-1 min-w-0 pr-4">
          <div className="flex items-center gap-1.5">
            <h4 className="text-xs font-extrabold text-[#2B1C50] dark:text-white tracking-tight">Install PULSE App</h4>
            <span className="px-2 py-0.5 text-[9px] font-bold bg-[#EFF0FF] dark:bg-[#2B1C50] text-[#625DF5] dark:text-[#C5C2FF] rounded-full">
              PWA
            </span>
          </div>

          <p className="text-[11px] text-[#5A5472] dark:text-[#B8B2D4] mt-1 leading-snug">
            {isIOS
              ? "Install PULSE on your iPhone/iPad: tap the Share icon below and select 'Add to Home Screen'."
              : "Get the fast, full-screen mobile app experience on your phone."}
          </p>

          {!isIOS ? (
            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={handleInstallClick}
                className="pulse-btn-primary px-4 py-2 text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
              <button
                onClick={handleDismiss}
                className="pulse-btn-ghost px-3 py-2 text-xs"
              >
                Not now
              </button>
            </div>
          ) : (
            <div className="mt-2.5 p-2 bg-[#F7F6FE] dark:bg-[#150D29] rounded-xl text-[10px] text-[#5A5472] dark:text-[#C5BFE2] flex items-center gap-2">
              <Share className="w-3.5 h-3.5 text-[#625DF5] shrink-0" />
              <span>Tap <strong>Share</strong> &gt; <strong>Add to Home Screen</strong></span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InstallPwaBanner;
