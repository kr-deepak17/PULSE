import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const PromoVideoModal = ({ open, onClose }) => {
  const videoRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Ensure playback starts cleanly when modal opens
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PULSE 60-second promo video"
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-[#050914]/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 animate-fade-slide"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl rounded-2xl overflow-hidden border border-white/15 bg-[#070c18] shadow-2xl"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-100">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>PULSE — Official 60s Film</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video"
            className="w-8 h-8 rounded-full border border-white/15 text-slate-100 hover:bg-white/10 transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 16:9 Native HTML5 Player */}
        <div className="relative aspect-video bg-black">
          <video
            ref={videoRef}
            src="/pulse-promo.mp4"
            poster="/pulse-promo-poster.jpg"
            controls
            autoPlay
            playsInline
            preload="metadata"
            className="w-full h-full object-contain"
          >
            Your browser does not support video playback.
          </video>
        </div>
      </div>
    </div>
  );
};

export default PromoVideoModal;
