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
      aria-label="PULSE official promo video"
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-[#150D29]/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 animate-fade-slide"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl rounded-[28px] overflow-hidden border border-white/15 bg-[#1F143B] shadow-[0_32px_90px_rgba(0,0,0,0.6)]"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-white">
            <span className="w-2.5 h-2.5 rounded-full bg-[#625DF5] shadow-[0_0_0_4px_rgba(98,93,245,0.28)]" />
            <span>PULSE — Official 60s Film</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video"
            className="w-8 h-8 rounded-full border border-white/15 text-white hover:bg-white/10 transition flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#625DF5]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 16:9 Native HTML5 Player */}
        <div className="relative aspect-video bg-black">
          <video
            ref={videoRef}
            src="/pulse-promo.mp4?v=4"
            poster="/pulse-promo-poster.jpg?v=4"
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
