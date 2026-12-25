import React from 'react';
import { useTheme } from '../context/ThemeContext';

/**
 * Cohesive Day Twilight ↔ Starry Midnight atmospheric backdrop with subtle
 * architectural drafting grid and softly drifting ambient light orbs.
 * Matches the editorial 3D theme of Home.jsx across Login, Register, Dashboard, Profile & Notifications.
 */
const FrostBackdrop = () => {
  const { isDark } = useTheme();

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none transition-colors duration-700">
      {/* Base Atmospheric Gradient */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          isDark ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          background:
            'radial-gradient(circle at 82% 18%, rgba(255, 224, 196, 0.34) 0%, transparent 45%), radial-gradient(circle at 12% 85%, rgba(129, 140, 248, 0.25) 0%, transparent 50%), linear-gradient(135deg, #d7def2 0%, #e7eaf6 52%, #cfd8ee 100%)',
        }}
      />
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          isDark ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 82% 16%, rgba(251, 191, 36, 0.11) 0%, transparent 42%), radial-gradient(circle at 14% 82%, rgba(56, 189, 248, 0.09) 0%, transparent 48%), linear-gradient(135deg, #050914 0%, #091124 55%, #0d1630 100%)',
        }}
      />

      {/* Subtle architectural hairline grid */}
      <div
        className="absolute inset-0 opacity-[0.28] dark:opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(99,102,241,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.16) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      {/* Slow drifting ambient light orbs */}
      <div className="absolute -top-28 right-[12%] w-[420px] h-[420px] rounded-full bg-amber-300/20 dark:bg-amber-400/10 blur-[130px] animate-ambient-drift" />
      <div className="absolute bottom-[-80px] left-[8%] w-[460px] h-[460px] rounded-full bg-indigo-400/20 dark:bg-sky-500/10 blur-[140px] animate-ambient-drift" />
    </div>
  );
};

export default FrostBackdrop;
