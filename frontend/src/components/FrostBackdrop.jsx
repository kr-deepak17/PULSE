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
      {/* Base Atmospheric Loom Gradient */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          isDark ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          background:
            'radial-gradient(circle at 84% 14%, rgba(98, 93, 245, 0.14) 0%, transparent 44%), radial-gradient(circle at 12% 84%, rgba(215, 212, 251, 0.55) 0%, transparent 48%), linear-gradient(145deg, #FFFFFF 0%, #F7F6FE 52%, #EFF0FF 100%)',
        }}
      />
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          isDark ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 82% 16%, rgba(98, 93, 245, 0.22) 0%, transparent 44%), radial-gradient(circle at 14% 84%, rgba(43, 28, 80, 0.55) 0%, transparent 52%), linear-gradient(145deg, #150D29 0%, #1C1236 55%, #2B1C50 100%)',
        }}
      />

      {/* Subtle lavender drafting grid */}
      <div
        className="absolute inset-0 opacity-[0.35] dark:opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(98,93,245,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(98,93,245,0.10) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      {/* Slow drifting ambient blurple & blush orbs */}
      <div className="absolute -top-28 right-[12%] w-[420px] h-[420px] rounded-full bg-[#625DF5]/12 dark:bg-[#625DF5]/18 blur-[130px] animate-ambient-drift" />
      <div className="absolute bottom-[-80px] left-[8%] w-[460px] h-[460px] rounded-full bg-[#D7D4FB]/50 dark:bg-[#2B1C50]/60 blur-[140px] animate-ambient-drift" />
    </div>
  );
};

export default FrostBackdrop;
